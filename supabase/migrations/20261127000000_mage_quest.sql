-- Mage Quest (เกมนักเวทย์ผจญภัย): 15 stages, 5 mage classes, accumulating score.
--
-- How it stays honest without a game server:
--   * The server decides the day (Asia/Bangkok), the stage rules, the class perks and the energy (plays per day).
--   * game_start() deducts one play and hands out a run id + seed. game_finish() receives ONLY the reaction times
--     (ms per wave, -1 = missed) and recomputes hearts, stars and score itself with the rules below. It rejects
--     impossible runs (a time under 250 ms per rune, reaction beyond the wave limit, a run that is shorter in real
--     time than the reactions it claims, or an old run).
--   * All tables are closed to direct access (RLS on, no policies, no grants); the app only calls the RPCs.
--   Limit: reaction times are self-reported, so a determined cheater can still claim fast-but-plausible times.
--   The score is a for-fun stat, not a prize; the rules above bound how far it can be pushed.
--
-- Depends on 20261126000000_login_streak.sql (a check-in today gives +2 plays).

begin;

create table if not exists public.game_profiles (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  total_score bigint  not null default 0 check (total_score >= 0),
  cleared     integer not null default 0 check (cleared between 0 and 15),
  runs        integer not null default 0 check (runs >= 0),
  best_run    integer not null default 0 check (best_run >= 0),
  updated_at  timestamptz not null default now()
);

create table if not exists public.game_stage_best (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  stage      integer not null check (stage between 1 and 15),
  stars      integer not null check (stars between 1 and 3),
  best_score integer not null check (best_score >= 0),
  primary key (user_id, stage)
);

create table if not exists public.game_class_stats (
  user_id uuid not null references public.profiles(id) on delete cascade,
  class   text not null check (class in ('fire', 'frost', 'storm', 'night', 'light')),
  xp      bigint  not null default 0 check (xp >= 0),
  runs    integer not null default 0 check (runs >= 0),
  clears  integer not null default 0 check (clears >= 0),
  primary key (user_id, class)
);

create table if not exists public.game_runs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  class       text not null check (class in ('fire', 'frost', 'storm', 'night', 'light')),
  stage       integer not null check (stage between 1 and 15),
  seed        integer not null,
  status      text not null default 'open' check (status in ('open', 'done', 'abandoned')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       integer,
  stars       integer,
  passed      boolean,
  misses      integer
);
create index if not exists game_runs_user_started on public.game_runs (user_id, started_at);

alter table public.game_profiles    enable row level security;
alter table public.game_stage_best  enable row level security;
alter table public.game_class_stats enable row level security;
alter table public.game_runs        enable row level security;
revoke all on public.game_profiles, public.game_stage_best, public.game_class_stats, public.game_runs from anon, authenticated;

-- ---------------------------------------------------------------- rules (mirrored in src/lib/mage.ts)
-- Stage rules. Stages 1-5 / 6-10 / 11-15 are chapters 1-3 (boss on 5, 10, 15).
--   waves    enemies to beat          len       runes to enter per wave
--   limit_ms time allowed per wave    elems     how many elements appear (3, 4, 5)
create or replace function public.game_stage_cfg(p_stage integer, out waves integer, out len integer, out limit_ms integer, out elems integer)
language sql immutable set search_path = '' as $$
  select (array[5,5,6,6,8, 6,7,7,8,10, 7,8,8,9,12])[p_stage],
         (array[1,1,2,2,2, 2,2,3,3,3, 3,3,4,4,4])[p_stage],
         (array[1,1,2,2,2, 2,2,3,3,3, 3,3,4,4,4])[p_stage] * (1800 - 70 * (p_stage - 1)) + 800,
         3 + (p_stage - 1) / 5
$$;

-- Class perks: hearts, time (percent of the wave limit), speed bonus percent, score percent, heal (1 heart per 4 waves in a row).
create or replace function public.game_class_cfg(p_class text, out hearts integer, out time_pct integer, out speed_pct integer, out score_pct integer, out heal boolean)
language sql immutable set search_path = '' as $$
  select case when p_class = 'night' then 4 else 3 end,
         case when p_class = 'frost' then 125 else 100 end,
         case when p_class = 'storm' then 150 else 100 end,
         case when p_class = 'fire'  then 115 else 100 end,
         p_class = 'light'
$$;

-- ---------------------------------------------------------------- state (internal helper, not callable through the API)
create or replace function public.game_state_json(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today     date := (now() at time zone 'Asia/Bangkok')::date;
  gp        public.game_profiles%rowtype;
  v_bonus   boolean;
  v_allow   integer;
  v_used    integer;
  v_stages  jsonb;
  v_classes jsonb;
  v_stars   integer;
begin
  select * into gp from public.game_profiles where user_id = p_uid;
  select exists (select 1 from public.streaks s where s.user_id = p_uid and s.last_day = today) into v_bonus;
  v_allow := 3 + case when v_bonus then 2 else 0 end;
  select count(*) into v_used from public.game_runs r
   where r.user_id = p_uid and (r.started_at at time zone 'Asia/Bangkok')::date = today;
  select coalesce(jsonb_agg(jsonb_build_object('stage', b.stage, 'stars', b.stars, 'best', b.best_score) order by b.stage), '[]'::jsonb),
         coalesce(sum(b.stars), 0)
    into v_stages, v_stars
    from public.game_stage_best b where b.user_id = p_uid;
  select coalesce(jsonb_agg(jsonb_build_object('class', c.class, 'xp', c.xp, 'runs', c.runs, 'clears', c.clears) order by c.class), '[]'::jsonb)
    into v_classes
    from public.game_class_stats c where c.user_id = p_uid;
  return jsonb_build_object(
    'today',   today,
    'energy',  jsonb_build_object('allowance', v_allow, 'used', v_used, 'left', greatest(v_allow - v_used, 0), 'bonus', v_bonus),
    'profile', jsonb_build_object('total_score', coalesce(gp.total_score, 0), 'cleared', coalesce(gp.cleared, 0),
                                  'runs', coalesce(gp.runs, 0), 'best_run', coalesce(gp.best_run, 0), 'stars', v_stars),
    'stages',  v_stages,
    'classes', v_classes
  );
end $$;

create or replace function public.game_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return public.game_state_json(auth.uid());
end $$;

-- ---------------------------------------------------------------- start a run (costs one play)
create or replace function public.game_start(p_class text, p_stage integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid     uuid := auth.uid();
  v_clear integer;
  st      jsonb;
  v_seed  integer := floor(random() * 2147483646)::integer + 1;
  v_id    uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_class is null or p_class not in ('fire', 'frost', 'storm', 'night', 'light') then raise exception 'invalid_class'; end if;
  if p_stage is null or p_stage < 1 or p_stage > 15 then raise exception 'invalid_stage'; end if;

  perform pg_advisory_xact_lock(hashtextextended('kippy.game:' || uid::text, 0));

  select coalesce((select cleared from public.game_profiles where user_id = uid), 0) into v_clear;
  if p_stage > v_clear + 1 then raise exception 'stage_locked'; end if;

  st := public.game_state_json(uid);
  if (st #>> '{energy,left}')::integer <= 0 then raise exception 'no_energy'; end if;

  -- a run that was never finished (app closed) stays spent
  update public.game_runs set status = 'abandoned' where user_id = uid and status = 'open';
  insert into public.game_runs (user_id, class, stage, seed) values (uid, p_class, p_stage, v_seed) returning id into v_id;

  return jsonb_build_object('run_id', v_id, 'class', p_class, 'stage', p_stage, 'seed', v_seed,
                            'hearts', (public.game_class_cfg(p_class)).hearts)
         || jsonb_build_object('state', public.game_state_json(uid));
end $$;

-- ---------------------------------------------------------------- finish a run (server recomputes everything)
-- p_reactions: one entry per wave played, in order. milliseconds the wave took (the last rune landed), or -1 for a miss
-- (wrong rune / out of time). A miss costs a heart; at 0 hearts the stage is lost and nothing may follow.
create or replace function public.game_finish(p_run uuid, p_reactions integer[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid         uuid := auth.uid();
  r           public.game_runs%rowtype;
  sc          record;
  cc          record;
  n           integer;
  i           integer;
  rt          integer;
  v_hearts    integer;
  v_misses    integer := 0;
  v_run       integer := 0;
  v_limit     integer;
  v_base      integer;
  v_bonus     integer;
  v_score     bigint := 0;
  v_sum_rt    bigint := 0;
  v_elapsed   bigint;
  v_passed    boolean;
  v_stars     integer := 0;
  v_prev      integer;
  v_new_best  boolean := false;
  v_first     boolean := false;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kippy.game:' || uid::text, 0));

  select * into r from public.game_runs where id = p_run and user_id = uid for update;
  if not found or r.status <> 'open' then raise exception 'invalid_run'; end if;
  v_elapsed := (extract(epoch from (now() - r.started_at)) * 1000)::bigint;
  if v_elapsed > 20 * 60 * 1000 then raise exception 'run_expired'; end if;

  select * into sc from public.game_stage_cfg(r.stage);
  select * into cc from public.game_class_cfg(r.class);
  n := coalesce(array_length(p_reactions, 1), 0);
  if n < 1 or n > sc.waves then raise exception 'invalid_run'; end if;

  v_limit  := sc.limit_ms * cc.time_pct / 100;
  v_hearts := cc.hearts;
  for i in 1 .. n loop
    rt := p_reactions[i];
    if rt is null or rt < -1 or rt > v_limit then raise exception 'invalid_run'; end if;
    if v_hearts <= 0 then raise exception 'invalid_run'; end if;     -- nothing can happen after the last heart is gone
    if rt = -1 then
      v_hearts := v_hearts - 1; v_misses := v_misses + 1; v_run := 0;
    else
      rt := greatest(rt, sc.len * 250);                              -- nobody enters a rune in under 250 ms
      v_sum_rt := v_sum_rt + rt;
      v_base  := 100 * sc.len;
      v_bonus := v_base * (v_limit - rt) / v_limit;
      v_bonus := v_bonus * cc.speed_pct / 100;
      v_score := v_score + v_base + v_bonus;
      v_run := v_run + 1;
      if cc.heal and v_run % 4 = 0 and v_hearts < cc.hearts then v_hearts := v_hearts + 1; end if;
    end if;
  end loop;

  if v_hearts > 0 and n < sc.waves then raise exception 'invalid_run'; end if;   -- gave up early: not a result
  if v_elapsed * 100 < v_sum_rt * 80 then raise exception 'invalid_run'; end if;  -- shorter than the reactions it claims

  v_passed := v_hearts > 0;
  if v_passed then
    v_score := v_score + 200 + 50 * r.stage;
    if v_misses = 0 then v_score := v_score + 300; end if;
    v_stars := case when v_misses = 0 then 3 when v_misses = 1 then 2 else 1 end;
  end if;
  v_score := v_score * cc.score_pct / 100;

  update public.game_runs
     set status = 'done', finished_at = now(), score = v_score::integer,
         stars = nullif(v_stars, 0), passed = v_passed, misses = v_misses
   where id = r.id;

  insert into public.game_profiles (user_id, total_score, cleared, runs, best_run)
  values (uid, v_score, case when v_passed then r.stage else 0 end, 1, v_score)
  on conflict (user_id) do update
     set total_score = public.game_profiles.total_score + excluded.total_score,
         cleared     = greatest(public.game_profiles.cleared, excluded.cleared),
         runs        = public.game_profiles.runs + 1,
         best_run    = greatest(public.game_profiles.best_run, excluded.best_run),
         updated_at  = now();

  insert into public.game_class_stats (user_id, class, xp, runs, clears)
  values (uid, r.class, v_score, 1, case when v_passed then 1 else 0 end)
  on conflict (user_id, class) do update
     set xp     = public.game_class_stats.xp + excluded.xp,
         runs   = public.game_class_stats.runs + 1,
         clears = public.game_class_stats.clears + excluded.clears;

  if v_passed then
    select b.best_score into v_prev from public.game_stage_best b where b.user_id = uid and b.stage = r.stage;
    v_first    := v_prev is null;
    v_new_best := v_prev is null or v_score > v_prev;
    insert into public.game_stage_best (user_id, stage, stars, best_score)
    values (uid, r.stage, v_stars, v_score)
    on conflict (user_id, stage) do update
       set stars      = greatest(public.game_stage_best.stars, excluded.stars),
           best_score = greatest(public.game_stage_best.best_score, excluded.best_score);
  end if;

  return public.game_state_json(uid) || jsonb_build_object('result', jsonb_build_object(
    'passed', v_passed, 'stars', v_stars, 'score', v_score, 'misses', v_misses, 'hearts_left', v_hearts,
    'stage', r.stage, 'class', r.class, 'new_best', v_new_best, 'first_clear', v_first));
end $$;

revoke all on function public.game_stage_cfg(integer), public.game_class_cfg(text), public.game_state_json(uuid) from public, anon, authenticated;
revoke all on function public.game_state(), public.game_start(text, integer), public.game_finish(uuid, integer[]) from public, anon;
grant execute on function public.game_state(), public.game_start(text, integer), public.game_finish(uuid, integer[]) to authenticated;

commit;
