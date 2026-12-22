-- Opening a tarot card once a day (Thai date) adds 2 game plays. Run after 20261128000000_mage_cards.sql.
begin;

create table if not exists public.game_blessings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.game_blessings enable row level security;
revoke all on public.game_blessings from anon, authenticated;

create or replace function public.game_state_json(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d         jsonb := public.game_data();
  today     date := (now() at time zone 'Asia/Bangkok')::date;
  gp        public.game_profiles%rowtype;
  v_bonus   boolean;
  v_tarot   boolean;
  v_allow   integer;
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
  v_allow := (d -> 'rules' ->> 'energyBase')::integer + case when v_bonus then (d -> 'rules' ->> 'energyCheckinBonus')::integer else 0 end + case when v_tarot then 2 else 0 end;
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
    'energy',  jsonb_build_object('allowance', v_allow, 'used', v_used, 'left', greatest(v_allow - v_used, 0), 'bonus', v_bonus, 'tarot', v_tarot),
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

create or replace function public.game_bless() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into public.game_blessings (user_id, day) values (auth.uid(), (now() at time zone 'Asia/Bangkok')::date) on conflict do nothing;
  return public.game_state_json(auth.uid());
end $$;

revoke all on function public.game_state_json(uuid) from public, anon, authenticated;
revoke all on function public.game_bless() from public, anon;
grant execute on function public.game_bless() to authenticated;

commit;
