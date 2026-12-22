-- Admins can top up their own plays for today, as often as they like (+5 per press). Run after 20261224000000_tarot_blessing.sql.
begin;

create table if not exists public.game_energy_grants (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null,
  amount  integer not null default 0,
  primary key (user_id, day)
);
alter table public.game_energy_grants enable row level security;
revoke all on public.game_energy_grants from anon, authenticated;

create or replace function public.game_state_json(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d         jsonb := public.game_data();
  today     date := (now() at time zone 'Asia/Bangkok')::date;
  gp        public.game_profiles%rowtype;
  v_bonus   boolean;
  v_tarot   boolean;
  v_allow   integer;
  v_extra   integer;
  v_admin   boolean;
  v_used    integer;
  v_stages  jsonb;
  v_classes jsonb;
  v_stars   integer;
  v_cards   jsonb;
  v_owned   jsonb;
  v_reward  jsonb;
begin
  select * into gp from public.game_profiles where user_id = p_uid;
  select exists (select 1 from public.streaks s where s.user_id = p_uid and s.last_day = today) into v_bonus;
  select exists (select 1 from public.game_blessings g where g.user_id = p_uid and g.day = today) into v_tarot;
  select coalesce((select e.amount from public.game_energy_grants e where e.user_id = p_uid and e.day = today), 0) into v_extra;
  select coalesce((select p.is_admin from public.profiles p where p.id = p_uid), false) into v_admin;
  v_allow := (d -> 'rules' ->> 'energyBase')::integer + case when v_bonus then (d -> 'rules' ->> 'energyCheckinBonus')::integer else 0 end + case when v_tarot then 2 else 0 end + v_extra;
  select count(*) into v_used from public.game_runs r
   where r.user_id = p_uid and (r.started_at at time zone 'Asia/Bangkok')::date = today;
  select coalesce(jsonb_agg(jsonb_build_object('stage', b.stage, 'stars', b.stars, 'best', b.best_score) order by b.stage), '[]'::jsonb),
         coalesce(sum(b.stars), 0)
    into v_stages, v_stars
    from public.game_stage_best b where b.user_id = p_uid;
  select coalesce(jsonb_agg(jsonb_build_object('class', c.class, 'xp', c.xp, 'runs', c.runs, 'clears', c.clears) order by c.class), '[]'::jsonb)
    into v_classes
    from public.game_class_stats c where c.user_id = p_uid;
  select coalesce(jsonb_object_agg(g.card, g.level), '{}'::jsonb) into v_cards from public.game_cards g where g.user_id = p_uid;
  select coalesce(jsonb_agg(g.card order by g.card), '[]'::jsonb) into v_owned
    from public.game_cards g
   where g.user_id = p_uid
     and (g.card in (select jsonb_array_elements_text(cv -> 'extras') from jsonb_each(d -> 'classes') as t(k, cv))
          or g.card in (select jsonb_array_elements_text(d -> 'neutral')));
  select jsonb_build_object('run_id', r.id, 'class', r.class, 'stage', r.stage, 'offer', to_jsonb(r.reward)) into v_reward
    from public.game_runs r
   where r.user_id = p_uid and r.status = 'done' and r.passed and not r.claimed and cardinality(r.reward) > 0
   order by r.finished_at desc limit 1;
  return jsonb_build_object(
    'today',   today,
    'energy',  jsonb_build_object('allowance', v_allow, 'used', v_used, 'left', greatest(v_allow - v_used, 0), 'bonus', v_bonus, 'tarot', v_tarot, 'admin', v_admin),
    'profile', jsonb_build_object('total_score', coalesce(gp.total_score, 0), 'cleared', coalesce(gp.cleared, 0),
                                  'runs', coalesce(gp.runs, 0), 'best_run', coalesce(gp.best_run, 0), 'stars', v_stars,
                                  'coins', coalesce(gp.coins, 0)),
    'stages',  v_stages,
    'classes', v_classes,
    'cards',   v_cards,
    'owned',   v_owned,
    'reward',  v_reward
  );
end $$;

create or replace function public.game_admin_energy() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.game_energy_grants as g (user_id, day, amount)
  values (auth.uid(), (now() at time zone 'Asia/Bangkok')::date, 5)
  on conflict (user_id, day) do update set amount = g.amount + 5;
  return public.game_state_json(auth.uid());
end $$;

revoke all on function public.game_state_json(uuid) from public, anon, authenticated;
revoke all on function public.game_admin_energy() from public, anon;
grant execute on function public.game_admin_energy() to authenticated;

commit;
