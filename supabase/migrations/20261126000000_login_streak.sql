-- Daily check-in streak (เช็กอินรายวัน / ไฟต่อเนื่อง)
--
-- * checkins : one row per user per Thai calendar day (the log the week view is built from)
-- * streaks  : running totals (current / best / total days / last day) so reads never scan the log
--
-- Security model: the SERVER decides what "today" is (Asia/Bangkok). The client never sends a date, so a
-- streak cannot be forged by changing the phone's clock. Both tables are closed to direct access (RLS on,
-- no policies, no grants); the app only calls my_streak() and check_in().

begin;

create table if not exists public.checkins (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.streaks (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak    integer not null default 0 check (best_streak >= 0),
  total_days     integer not null default 0 check (total_days >= 0),
  last_day       date,
  updated_at     timestamptz not null default now()
);

alter table public.checkins enable row level security;
alter table public.streaks  enable row level security;

-- Supabase hands anon/authenticated broad default grants on new tables; the app needs none of them.
revoke all on public.checkins, public.streaks from anon, authenticated;

-- Internal helper: the state the app renders. NOT callable through the API (it takes a user id), only from the
-- two security-definer functions below.
--   current       = streak still alive today (last check-in was today or yesterday), otherwise 0
--   checked_today = already checked in on today's Thai date
--   recent        = check-in dates of the last 14 days (the client draws the current week from it)
create or replace function public.streak_state(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today    date := (now() at time zone 'Asia/Bangkok')::date;
  s        public.streaks%rowtype;
  v_recent jsonb;
begin
  select * into s from public.streaks where user_id = p_uid;
  select coalesce(jsonb_agg(c.day order by c.day), '[]'::jsonb) into v_recent
    from public.checkins c
   where c.user_id = p_uid and c.day between today - 13 and today;
  return jsonb_build_object(
    'today',         today,
    'checked_today', s.last_day is not distinct from today,
    'current',       case when s.last_day >= today - 1 then s.current_streak else 0 end,
    'best',          coalesce(s.best_streak, 0),
    'total',         coalesce(s.total_days, 0),
    'recent',        v_recent
  );
end $$;

create or replace function public.my_streak() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return public.streak_state(auth.uid());
end $$;

-- Checks the caller in for today. Idempotent: a second call on the same Thai day changes nothing and
-- returns newly = false. Returns the same shape as my_streak() plus
--   newly     = this call created today's check-in
--   milestone = the streak length when it just hit 3 / 7 / 14 / 30 / 60 / 100 / 200 / 365, otherwise null
create or replace function public.check_in() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid         uuid := auth.uid();
  today       date := (now() at time zone 'Asia/Bangkok')::date;
  s           public.streaks%rowtype;
  n           integer;
  v_new       integer;
  v_milestone integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;

  -- Double tap / two devices at once: handle one request at a time per user.
  perform pg_advisory_xact_lock(hashtextextended('kippy.check_in:' || uid::text, 0));

  insert into public.checkins (user_id, day) values (uid, today) on conflict do nothing;
  get diagnostics n = row_count;

  if n = 1 then
    select * into s from public.streaks where user_id = uid;
    if not found then
      v_new := 1;
      insert into public.streaks (user_id, current_streak, best_streak, total_days, last_day)
      values (uid, 1, 1, 1, today);
      if v_new in (3, 7, 14, 30, 60, 100, 200, 365) then v_milestone := v_new; end if;
    elsif s.last_day is distinct from today then
      v_new := case when s.last_day = today - 1 then s.current_streak + 1 else 1 end;
      update public.streaks
         set current_streak = v_new,
             best_streak    = greatest(best_streak, v_new),
             total_days     = total_days + 1,
             last_day       = today,
             updated_at     = now()
       where user_id = uid;
      if v_new in (3, 7, 14, 30, 60, 100, 200, 365) then v_milestone := v_new; end if;
    end if;
    -- else: totals already counted today (the log row was missing) - nothing to add, no milestone
  end if;

  return public.streak_state(uid) || jsonb_build_object('newly', n = 1, 'milestone', v_milestone);
end $$;

revoke all on function public.streak_state(uuid) from public, anon, authenticated;
revoke all on function public.my_streak(), public.check_in() from public, anon;
grant execute on function public.my_streak(), public.check_in() to authenticated;

commit;
