-- Mage Quest v2: skill-card battles. Replaces the rune game of 20261127000000_mage_quest.sql (kept in history).
--
-- Honesty without a game server: game_start() hands out a run id + seed; the client plays the fight locally and
-- sends ONLY its log of actions (boon pick, then card slots / -1 = end turn). game_finish() REPLAYS that log with
-- the same rules and the same seeded shuffle (game_sim below mirrors src/lib/mage.ts) and decides the outcome,
-- score, stars and coins itself. An illegal action, actions after the fight ended, a fight that never ended, a log
-- faster than 250 ms per action or older than 30 min is rejected. Card levels, unlocked cards and coins live only here.
-- Tables are closed to direct access (RLS on, no policies, no grants); the app calls the RPCs only.
--
-- Depends on 20261126000000_login_streak.sql (a check-in today = +2 plays). Safe to run whether or not
-- 20261127000000_mage_quest.sql was applied first.

begin;

alter table public.game_profiles add column if not exists coins integer not null default 0 check (coins >= 0);
alter table public.game_runs add column if not exists boon integer;
alter table public.game_runs add column if not exists reward text[];
alter table public.game_runs add column if not exists claimed boolean not null default false;
alter table public.game_runs add column if not exists coins integer;

create table if not exists public.game_cards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  card    text not null,
  level   integer not null default 1 check (level between 1 and 3),
  primary key (user_id, card)
);
alter table public.game_cards enable row level security;
revoke all on public.game_cards from anon, authenticated;

drop function if exists public.game_stage_cfg(integer);
drop function if exists public.game_class_cfg(text);

-- ---------------------------------------------------------------- data (generated: node scripts/sync-game-sql.mjs)
-- BEGIN game_data
create or replace function public.game_data() returns jsonb language sql immutable set search_path = '' as $f$
select $json${"cards":{"strike":{"name":"ลูกเวท","el":null,"cost":1,"fx":[{"op":"dmg","v":[6,8,10]}]},"guard":{"name":"โล่เวท","el":null,"cost":1,"fx":[{"op":"shield","v":[5,7,9]}]},"fireball":{"name":"ลูกไฟ","el":"fire","cost":1,"fx":[{"op":"dmg","v":[5,7,9]},{"op":"burn","v":[2,2,3]}]},"ignite":{"name":"จุดไฟ","el":"fire","cost":1,"fx":[{"op":"burn","v":[4,5,6]}]},"inferno":{"name":"เพลิงกาฬ","el":"fire","cost":2,"fx":[{"op":"dmg","v":[8,10,13],"bonus":{"if":"burn","v":[6,8,10]}}]},"meteor":{"name":"อุกกาบาต","el":"fire","cost":3,"fx":[{"op":"dmg","v":[18,24,30]}]},"ashen":{"name":"เกราะเถ้า","el":"fire","cost":1,"fx":[{"op":"shield","v":[5,7,9]},{"op":"burn","v":[1,2,3]}]},"frostbolt":{"name":"ธนูน้ำแข็ง","el":"frost","cost":1,"fx":[{"op":"dmg","v":[5,7,9]},{"op":"weak"}]},"icewall":{"name":"กำแพงน้ำแข็ง","el":"frost","cost":1,"fx":[{"op":"shield","v":[8,11,14]}]},"freeze":{"name":"แช่แข็ง","el":"frost","cost":2,"fx":[{"op":"dmg","v":[4,6,8]},{"op":"freeze"}]},"shatter":{"name":"ทุบผลึก","el":"frost","cost":2,"fx":[{"op":"dmg","v":[8,10,12],"bonus":{"if":"freeze","v":[8,10,12]}}]},"blizzard":{"name":"พายุหิมะ","el":"frost","cost":3,"fx":[{"op":"dmg","v":[8,10,12]},{"op":"shield","v":[8,10,12]},{"op":"weak"}]},"spark":{"name":"ประกายไฟฟ้า","el":"storm","cost":0,"fx":[{"op":"dmg","v":[3,4,5]}]},"zap":{"name":"ฟ้าผ่าคู่","el":"storm","cost":1,"fx":[{"op":"dmg","v":[4,5,6],"times":2}]},"thunder":{"name":"อัสนีบาต","el":"storm","cost":2,"fx":[{"op":"dmg","v":[12,15,19]}]},"chain":{"name":"สายฟ้าลูกโซ่","el":"storm","cost":1,"fx":[{"op":"dmg","v":[3,4,5],"times":3}]},"tempest":{"name":"พายุฟ้าคะนอง","el":"storm","cost":3,"fx":[{"op":"dmg","v":[5,6,7],"times":4}]},"drain":{"name":"ดูดพลัง","el":"night","cost":1,"fx":[{"op":"dmg","v":[5,7,9]},{"op":"heal","v":[3,4,5]}]},"hex":{"name":"คำสาป","el":"night","cost":1,"fx":[{"op":"weak"},{"op":"burn","v":[2,3,4]}]},"void":{"name":"หลุมว่างเปล่า","el":"night","cost":2,"fx":[{"op":"dmg","v":[9,12,15]},{"op":"shield","v":[4,6,8]}]},"shadowstep":{"name":"ก้าวเงา","el":"night","cost":0,"fx":[{"op":"draw","v":[2,2,3]}]},"eclipse":{"name":"สุริยุปราคา","el":"night","cost":3,"fx":[{"op":"dmg","v":[14,18,22]},{"op":"heal","v":[6,8,10]}]},"mend":{"name":"สมานแผล","el":"light","cost":1,"fx":[{"op":"heal","v":[7,10,13]}]},"bless":{"name":"พรแสง","el":"light","cost":1,"fx":[{"op":"shield","v":[4,6,8]},{"op":"heal","v":[3,4,5]}]},"smite":{"name":"แสงพิพากษา","el":"light","cost":2,"fx":[{"op":"dmg","v":[10,13,16]},{"op":"heal","v":[2,3,4]}]},"halo":{"name":"วงแหวนแสง","el":"light","cost":2,"fx":[{"op":"shield","v":[10,13,16]},{"op":"draw","v":[1,1,2]}]},"radiance":{"name":"รัศมีศักดิ์สิทธิ์","el":"light","cost":3,"fx":[{"op":"dmg","v":[10,13,16]},{"op":"heal","v":[10,13,16]}]},"quickstep":{"name":"ก้าวไว","el":null,"cost":0,"fx":[{"op":"draw","v":[1,1,2]}]},"focus":{"name":"รวบรวมสมาธิ","el":null,"cost":0,"fx":[{"op":"mana","v":[1,1,2]}]},"cleave":{"name":"ฟันกว้าง","el":null,"cost":2,"fx":[{"op":"dmg","v":[9,12,15]}]},"barrier":{"name":"เกราะสะท้อน","el":null,"cost":2,"fx":[{"op":"shield","v":[12,16,20]}]},"rest":{"name":"พักหายใจ","el":null,"cost":1,"fx":[{"op":"heal","v":[5,7,9]}]},"surge":{"name":"คลื่นพลัง","el":null,"cost":1,"fx":[{"op":"dmg","v":[4,5,6]},{"op":"draw","v":[1,1,1]}]},"sigil":{"name":"ตราผนึก","el":null,"cost":2,"fx":[{"op":"dmg","v":[6,8,10]},{"op":"weak"}]},"overload":{"name":"พลังล้นทะลัก","el":null,"cost":3,"fx":[{"op":"dmg","v":[16,21,26]},{"op":"shield","v":[6,8,10]}]}},"classes":{"fire":{"name":"นักเวทย์เพลิง","perk":"burn+1","perkText":"ทุกครั้งที่เผา ติดไฟเพิ่ม +1","hp":50,"deck":["strike","strike","strike","guard","guard","fireball","fireball","ignite","ignite","inferno"],"extras":["meteor","ashen"]},"frost":{"name":"นักเวทย์น้ำแข็ง","perk":"shield+2","perkText":"การ์ดที่ให้เกราะ ได้เกราะเพิ่ม +2","hp":50,"deck":["strike","strike","guard","guard","frostbolt","frostbolt","icewall","icewall","freeze","freeze"],"extras":["shatter","blizzard"]},"storm":{"name":"นักเวทย์สายฟ้า","perk":"hit+1","perkText":"ทุกการโจมตีแรงขึ้น +1 ต่อครั้งที่โดน","hp":50,"deck":["strike","strike","guard","guard","spark","spark","zap","zap","thunder","thunder"],"extras":["chain","tempest"]},"night":{"name":"จอมเวทย์ราตรี","perk":"hp+12","perkText":"พลังชีวิตสูงสุด +12","hp":62,"deck":["strike","strike","guard","guard","drain","drain","hex","hex","void","void"],"extras":["shadowstep","eclipse"]},"light":{"name":"นักเวทย์แสง","perk":"regen2","perkText":"จบเทิร์นฟื้นพลังชีวิต 2","hp":50,"deck":["strike","strike","guard","guard","mend","bless","bless","smite","smite","smite"],"extras":["halo","radiance"]}},"neutral":["quickstep","focus","cleave","barrier","rest","surge","sigil","overload"],"boons":[{"id":"aegis","name":"เกราะเวทตั้งต้น","text":"เริ่มต้นด้วยเกราะ 10"},{"id":"heart","name":"หัวใจแกร่ง","text":"พลังชีวิตสูงสุด +12"},{"id":"overflow","name":"พลังล้น","text":"เทิร์นแรกมานา +2"},{"id":"keen","name":"ตาไว","text":"จั่วการ์ดเพิ่มทุกเทิร์น +1"},{"id":"torch","name":"ไฟติดตัว","text":"ศัตรูเริ่มต้นติดไฟ 5"},{"id":"conqueror","name":"ผู้พิชิต","text":"ทุกการโจมตีแรงขึ้น +2 ต่อครั้งที่โดน"}],"enemies":[{"name":"เงาหมอก","hp":52,"pattern":[["atk",6],["atk",6],["shield",7]]},{"name":"หิ่งห้อยหลง","hp":67,"pattern":[["multi",4,2],["atk",9],["shield",8]]},{"name":"รากไม้เฝ้ายาม","hp":82,"pattern":[["atk",7],["enrage",2],["atk",11]]},{"name":"หมาป่าหมอก","hp":98,"pattern":[["heal",8],["atk",13],["atk",10]]},{"name":"จอมหมอกแห่งป่า","hp":140,"pattern":[["atk",9],["shield",10],["multi",5,3],["enrage",2],["atk",13]]},{"name":"ค้างคาวผลึก","hp":128,"pattern":[["multi",7,2],["atk",13],["shield",12]]},{"name":"เงาสะท้อน","hp":143,"pattern":[["atk",10],["enrage",2],["atk",16]]},{"name":"หินร้องเพลง","hp":159,"pattern":[["heal",11],["atk",18],["atk",14]]},{"name":"ผีเสื้อแก้ว","hp":174,"pattern":[["atk",15],["atk",15],["shield",18]]},{"name":"ราชาผลึก","hp":234,"pattern":[["atk",13],["shield",14],["multi",7,3],["enrage",2],["atk",19]]},{"name":"เมฆดำ","hp":204,"pattern":[["atk",14],["enrage",2],["atk",20]]},{"name":"ฟ้าผ่านิ่ง","hp":220,"pattern":[["heal",14],["atk",23],["atk",18]]},{"name":"ยามหอคอย","hp":235,"pattern":[["atk",19],["atk",19],["shield",23]]},{"name":"พายุจิ๋ว","hp":250,"pattern":[["multi",11,2],["atk",22],["shield",20]]},{"name":"เจ้าหอคอยพายุ","hp":329,"pattern":[["atk",19],["shield",20],["multi",10,3],["enrage",2],["atk",27]]}],"rules":{"handSize":5,"mana":3,"turnCap":12,"shieldDecay":true,"upgradeCost":[80,200],"energyBase":5,"energyCheckinBonus":2,"skipCoins":25}}$json$::jsonb
$f$;
-- END game_data

-- ---------------------------------------------------------------- seeded shuffle / draw (MINSTD, same as the client)
create or replace function public.game_shuffle(p_arr text[], p_rng bigint, out arr text[], out rng bigint)
language plpgsql immutable set search_path = '' as $$
declare i integer; j integer; t text;
begin
  arr := p_arr; rng := p_rng;
  for i in reverse coalesce(cardinality(arr), 0) .. 2 loop
    rng := (rng * 48271) % 2147483647;
    j := (rng % i)::integer + 1;
    t := arr[i]; arr[i] := arr[j]; arr[j] := t;
  end loop;
end $$;

create or replace function public.game_draw(p_draw text[], p_disc text[], p_hand text[], p_n integer, p_cap integer, p_rng bigint,
                                            out draw text[], out disc text[], out hand text[], out rng bigint)
language plpgsql immutable set search_path = '' as $$
declare k integer; sr record;
begin
  draw := p_draw; disc := p_disc; hand := p_hand; rng := p_rng;
  for k in 1 .. p_n loop
    if coalesce(cardinality(hand), 0) >= p_cap then exit; end if;
    if coalesce(cardinality(draw), 0) = 0 then
      if coalesce(cardinality(disc), 0) = 0 then exit; end if;
      select * into sr from public.game_shuffle(disc, rng);
      draw := sr.arr; rng := sr.rng; disc := '{}';
    end if;
    hand := hand || draw[1];
    draw := draw[2:cardinality(draw)];
  end loop;
end $$;

-- ---------------------------------------------------------------- the battle (mirror of newBattle / play / endTurn / replay)
-- p_log = {boon pick 0..2, then card slot (0-based) or -1 for end turn}. Returns {valid:false} for anything illegal.
create or replace function public.game_sim(p_class text, p_stage integer, p_seed integer, p_levels jsonb, p_owned text[], p_log integer[])
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  d      jsonb := public.game_data();
  cl     jsonb := d -> 'classes' -> p_class;
  pat    jsonb := d -> 'enemies' -> (p_stage - 1) -> 'pattern';
  patn   integer := jsonb_array_length(d -> 'enemies' -> (p_stage - 1) -> 'pattern');
  rng    bigint := p_seed;
  draw   text[]; discard text[] := '{}'; hand text[] := '{}'; extras text[];
  hp integer; maxhp integer; shield integer := 0; mana integer := 0;
  e_hp integer; e_max integer; e_shield integer := 0; e_burn integer := 0; e_freeze boolean := false; e_weak boolean := false; e_str integer := 0; ii integer := 0;
  turn integer := 1; plays integer := 0; dealt integer := 0;
  hand_size integer := 5; flat integer := 0; burn_add integer := 0; shield_add integer := 0; regen integer := 0; mana1 integer := 0;
  pick integer; boon text; outcome text := '';
  idx integer; a integer; cid text; def jsonb; fx jsonb; op text; lv integer; cost integer;
  per integer; times integer; kk integer; n integer; rest integer; blocked integer; it jsonb; kind text;
  sr record; dr record; stars integer := 0; score integer; coins integer;
begin
  if cl is null or pat is null or p_log is null or cardinality(p_log) < 2 or cardinality(p_log) > 400 then return '{"valid":false}'::jsonb; end if;
  pick := p_log[1];
  if pick is null or pick < 0 or pick > 2 then return '{"valid":false}'::jsonb; end if;
  boon := d -> 'boons' -> (case pick when 0 then p_seed % 6 when 1 then (p_seed + 2) % 6 else (p_seed + 4) % 6 end) ->> 'id';

  select coalesce(array_agg(c order by c), '{}') into extras
    from (select distinct c from unnest(coalesce(p_owned, '{}')) c
           where c in (select jsonb_array_elements_text(cl -> 'extras') union select jsonb_array_elements_text(d -> 'neutral'))) q;
  draw := array(select jsonb_array_elements_text(cl -> 'deck')) || extras;

  hp := (cl ->> 'hp')::integer; maxhp := hp;
  e_hp := (d -> 'enemies' -> (p_stage - 1) ->> 'hp')::integer; e_max := e_hp;
  case p_class when 'fire' then burn_add := 1; when 'frost' then shield_add := 2; when 'storm' then flat := flat + 1; when 'light' then regen := 2; else null; end case;
  case boon
    when 'aegis' then shield := 10;
    when 'heart' then maxhp := maxhp + 12; hp := hp + 12;
    when 'overflow' then mana1 := 2;
    when 'keen' then hand_size := hand_size + 1;
    when 'torch' then e_burn := 5;
    when 'conqueror' then flat := flat + 2;
    else null;
  end case;

  select * into sr from public.game_shuffle(draw, rng); draw := sr.arr; rng := sr.rng;
  mana := 3 + mana1;
  select * into dr from public.game_draw(draw, discard, hand, hand_size, hand_size, rng);
  draw := dr.draw; discard := dr.disc; hand := dr.hand; rng := dr.rng;

  for idx in 2 .. cardinality(p_log) loop
    if outcome <> '' then return '{"valid":false}'::jsonb; end if;      -- actions after the fight ended
    a := p_log[idx];
    if a is null then return '{"valid":false}'::jsonb; end if;

    if a = -1 then
      -- ---- end of the player's turn
      discard := discard || hand; hand := '{}';
      if regen > 0 then hp := hp + least(regen, maxhp - hp); end if;
      e_shield := 0;
      if e_burn > 0 then
        n := e_burn; dealt := dealt + least(n, greatest(e_hp, 0)); e_hp := e_hp - n; e_burn := e_burn - 1;
        if e_hp <= 0 then outcome := 'win'; continue; end if;
      end if;
      if e_freeze then
        e_freeze := false;
      else
        it := pat -> (ii % patn); ii := ii + 1; kind := it ->> 0;
        if kind = 'atk' then
          n := (it ->> 1)::integer + e_str; if e_weak then n := n / 2; end if;
          blocked := least(shield, n); shield := shield - blocked; hp := hp - (n - blocked);
        elsif kind = 'multi' then
          for kk in 1 .. (it ->> 2)::integer loop
            n := (it ->> 1)::integer + e_str; if e_weak then n := n / 2; end if;
            blocked := least(shield, n); shield := shield - blocked; hp := hp - (n - blocked);
          end loop;
        elsif kind = 'shield' then e_shield := e_shield + (it ->> 1)::integer;
        elsif kind = 'heal' then e_hp := e_hp + least((it ->> 1)::integer, e_max - e_hp);
        elsif kind = 'enrage' then e_str := e_str + (it ->> 1)::integer;
        end if;
        e_weak := false;
      end if;
      if hp <= 0 then outcome := 'lose'; continue; end if;
      turn := turn + 1;
      if turn > 12 then outcome := 'timeout'; continue; end if;
      shield := 0; mana := 3;
      select * into dr from public.game_draw(draw, discard, hand, hand_size, hand_size, rng);
      draw := dr.draw; discard := dr.disc; hand := dr.hand; rng := dr.rng;
    else
      -- ---- play a card
      if a < 0 or a >= coalesce(cardinality(hand), 0) then return '{"valid":false}'::jsonb; end if;
      cid := hand[a + 1]; def := d -> 'cards' -> cid; cost := (def ->> 'cost')::integer;
      if cost > mana then return '{"valid":false}'::jsonb; end if;
      lv := least(3, greatest(1, coalesce((p_levels ->> cid)::integer, 1)));
      mana := mana - cost;
      hand := hand[1:a] || hand[a + 2:cardinality(hand)];
      discard := discard || cid; plays := plays + 1;
      for fx in select value from jsonb_array_elements(def -> 'fx') loop
        op := fx ->> 'op';
        if op = 'dmg' then
          per := (fx -> 'v' ->> (lv - 1))::integer + flat;
          if fx ? 'bonus' then
            if ((fx -> 'bonus' ->> 'if') = 'burn' and e_burn > 0) or ((fx -> 'bonus' ->> 'if') = 'freeze' and e_freeze) then
              per := per + (fx -> 'bonus' -> 'v' ->> (lv - 1))::integer;
            end if;
          end if;
          times := coalesce((fx ->> 'times')::integer, 1);
          for kk in 1 .. times loop
            blocked := least(e_shield, per); e_shield := e_shield - blocked; rest := per - blocked;
            dealt := dealt + least(rest, greatest(e_hp, 0)); e_hp := e_hp - rest;
          end loop;
        elsif op = 'shield' then shield := shield + (fx -> 'v' ->> (lv - 1))::integer + shield_add;
        elsif op = 'heal' then hp := least(maxhp, hp + (fx -> 'v' ->> (lv - 1))::integer);
        elsif op = 'burn' then e_burn := e_burn + (fx -> 'v' ->> (lv - 1))::integer + burn_add;
        elsif op = 'freeze' then e_freeze := true;
        elsif op = 'weak' then e_weak := true;
        elsif op = 'draw' then
          select * into dr from public.game_draw(draw, discard, hand, (fx -> 'v' ->> (lv - 1))::integer, 10, rng);
          draw := dr.draw; discard := dr.disc; hand := dr.hand; rng := dr.rng;
        elsif op = 'mana' then mana := mana + (fx -> 'v' ->> (lv - 1))::integer;
        end if;
      end loop;
      if e_hp <= 0 then outcome := 'win'; end if;
    end if;
  end loop;

  if outcome = '' then return '{"valid":false}'::jsonb; end if;   -- the fight never finished
  if outcome = 'win' then
    stars := case when hp * 100 >= maxhp * 70 then 3 when hp * 100 >= maxhp * 35 then 2 else 1 end;
    score := 300 + 60 * p_stage + hp * 5 + greatest(0, 12 - turn) * 25;
    coins := 40 + 10 * p_stage + 10 * stars;
  else
    score := dealt;
    coins := 5 + 2 * p_stage;
  end if;
  return jsonb_build_object('valid', true, 'outcome', outcome, 'hp', greatest(hp, 0), 'maxhp', maxhp, 'turns', turn,
                            'dealt', dealt, 'plays', plays, 'score', score, 'stars', stars, 'coins', coins);
end $$;

-- ---------------------------------------------------------------- reward offer after a win (same as rewardOffer in mage.ts)
create or replace function public.game_reward_offer(p_class text, p_owned text[], p_seed integer) returns text[]
language plpgsql immutable set search_path = '' as $$
declare
  d jsonb := public.game_data();
  cand text[]; sr record;
begin
  select coalesce(array_agg(c order by c), '{}') into cand
    from (select jsonb_array_elements_text(d -> 'classes' -> p_class -> 'extras') as c
          union select jsonb_array_elements_text(d -> 'neutral')) q
   where c <> all (coalesce(p_owned, '{}'));
  select * into sr from public.game_shuffle(cand, ((p_seed::bigint * 48271) % 2147483647));
  return sr.arr[1:least(3, coalesce(cardinality(sr.arr), 0))];
end $$;

-- ---------------------------------------------------------------- state (internal helper)
create or replace function public.game_state_json(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d         jsonb := public.game_data();
  today     date := (now() at time zone 'Asia/Bangkok')::date;
  gp        public.game_profiles%rowtype;
  v_bonus   boolean;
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
  v_allow := (d -> 'rules' ->> 'energyBase')::integer + case when v_bonus then (d -> 'rules' ->> 'energyCheckinBonus')::integer else 0 end;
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
    'energy',  jsonb_build_object('allowance', v_allow, 'used', v_used, 'left', greatest(v_allow - v_used, 0), 'bonus', v_bonus),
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

  update public.game_runs set status = 'abandoned' where user_id = uid and status = 'open';
  insert into public.game_runs (user_id, class, stage, seed) values (uid, p_class, p_stage, v_seed) returning id into v_id;

  return jsonb_build_object('run_id', v_id, 'class', p_class, 'stage', p_stage, 'seed', v_seed)
         || jsonb_build_object('state', public.game_state_json(uid));
end $$;

-- ---------------------------------------------------------------- finish a run: replay the log
create or replace function public.game_finish(p_run uuid, p_reactions integer[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid        uuid := auth.uid();
  r          public.game_runs%rowtype;
  v_levels   jsonb;
  v_owned    text[];
  v_sim      jsonb;
  v_elapsed  bigint;
  v_win      boolean;
  v_score    integer;
  v_stars    integer;
  v_coins    integer;
  v_prev     integer;
  v_new_best boolean := false;
  v_first    boolean := false;
  v_reward   text[] := '{}';
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kippy.game:' || uid::text, 0));

  select * into r from public.game_runs where id = p_run and user_id = uid for update;
  if not found or r.status <> 'open' then raise exception 'invalid_run'; end if;
  v_elapsed := (extract(epoch from (now() - r.started_at)) * 1000)::bigint;
  if v_elapsed > 30 * 60 * 1000 then raise exception 'run_expired'; end if;
  if p_reactions is null or cardinality(p_reactions) < 2 then raise exception 'invalid_run'; end if;
  if v_elapsed < (cardinality(p_reactions) - 1) * 250 then raise exception 'invalid_run'; end if;   -- faster than a human can tap

  select coalesce(jsonb_object_agg(g.card, g.level), '{}'::jsonb), coalesce(array_agg(g.card), '{}')
    into v_levels, v_owned from public.game_cards g where g.user_id = uid;

  v_sim := public.game_sim(r.class, r.stage, r.seed, v_levels, v_owned, p_reactions);
  if not (v_sim ->> 'valid')::boolean then raise exception 'invalid_run'; end if;

  v_win   := (v_sim ->> 'outcome') = 'win';
  v_score := (v_sim ->> 'score')::integer;
  v_stars := (v_sim ->> 'stars')::integer;
  v_coins := (v_sim ->> 'coins')::integer;

  if v_win then v_reward := public.game_reward_offer(r.class, v_owned, r.seed); end if;

  update public.game_runs
     set status = 'done', finished_at = now(), score = v_score, stars = nullif(v_stars, 0), passed = v_win,
         boon = p_reactions[1], reward = v_reward, claimed = (cardinality(v_reward) = 0), coins = v_coins
   where id = r.id;

  insert into public.game_profiles (user_id, total_score, cleared, runs, best_run, coins)
  values (uid, v_score, case when v_win then r.stage else 0 end, 1, v_score, v_coins)
  on conflict (user_id) do update
     set total_score = public.game_profiles.total_score + excluded.total_score,
         cleared     = greatest(public.game_profiles.cleared, excluded.cleared),
         runs        = public.game_profiles.runs + 1,
         best_run    = greatest(public.game_profiles.best_run, excluded.best_run),
         coins       = public.game_profiles.coins + excluded.coins,
         updated_at  = now();

  insert into public.game_class_stats (user_id, class, xp, runs, clears)
  values (uid, r.class, v_score, 1, case when v_win then 1 else 0 end)
  on conflict (user_id, class) do update
     set xp = public.game_class_stats.xp + excluded.xp,
         runs = public.game_class_stats.runs + 1,
         clears = public.game_class_stats.clears + excluded.clears;

  if v_win then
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
    'win', v_win, 'outcome', v_sim ->> 'outcome', 'stars', v_stars, 'score', v_score, 'coins', v_coins,
    'hp', (v_sim ->> 'hp')::integer, 'maxhp', (v_sim ->> 'maxhp')::integer, 'turns', (v_sim ->> 'turns')::integer,
    'stage', r.stage, 'class', r.class, 'new_best', v_new_best, 'first_clear', v_first, 'reward', to_jsonb(v_reward), 'run_id', r.id));
end $$;

-- ---------------------------------------------------------------- claim the reward card (or skip it for coins)
create or replace function public.game_pick(p_run uuid, p_pick integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r   public.game_runs%rowtype;
  d   jsonb := public.game_data();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kippy.game:' || uid::text, 0));
  select * into r from public.game_runs where id = p_run and user_id = uid for update;
  if not found or r.status <> 'done' or not coalesce(r.passed, false) or r.claimed or cardinality(r.reward) = 0 then raise exception 'invalid_run'; end if;
  if p_pick is null or p_pick < -1 or p_pick >= cardinality(r.reward) then raise exception 'invalid_pick'; end if;
  if p_pick = -1 then
    update public.game_profiles set coins = coins + (d -> 'rules' ->> 'skipCoins')::integer, updated_at = now() where user_id = uid;
  else
    insert into public.game_cards (user_id, card, level) values (uid, r.reward[p_pick + 1], 1) on conflict do nothing;
  end if;
  update public.game_runs set claimed = true where id = r.id;
  return public.game_state_json(uid);
end $$;

-- ---------------------------------------------------------------- upgrade a card with coins
create or replace function public.game_upgrade(p_card text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid     uuid := auth.uid();
  d       jsonb := public.game_data();
  v_lv    integer;
  v_cost  integer;
  v_coins integer;
  v_known boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_card is null or not (d -> 'cards' ? p_card) then raise exception 'invalid_card'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kippy.game:' || uid::text, 0));

  -- a card can be upgraded if it is in some class's starting deck or already unlocked
  select exists (select 1 from jsonb_each(d -> 'classes') as t(k, cv), jsonb_array_elements_text(cv -> 'deck') c where c = p_card)
      or exists (select 1 from public.game_cards g where g.user_id = uid and g.card = p_card) into v_known;
  if not v_known then raise exception 'invalid_card'; end if;

  select coalesce((select level from public.game_cards where user_id = uid and card = p_card), 1) into v_lv;
  if v_lv >= 3 then raise exception 'max_level'; end if;
  v_cost := (d -> 'rules' -> 'upgradeCost' ->> (v_lv - 1))::integer;
  select coalesce((select coins from public.game_profiles where user_id = uid), 0) into v_coins;
  if v_coins < v_cost then raise exception 'not_enough_coins'; end if;

  update public.game_profiles set coins = coins - v_cost, updated_at = now() where user_id = uid;
  insert into public.game_cards (user_id, card, level) values (uid, p_card, v_lv + 1)
  on conflict (user_id, card) do update set level = excluded.level;
  return public.game_state_json(uid);
end $$;

revoke all on function public.game_data(), public.game_shuffle(text[], bigint), public.game_draw(text[], text[], text[], integer, integer, bigint),
  public.game_sim(text, integer, integer, jsonb, text[], integer[]), public.game_reward_offer(text, text[], integer),
  public.game_state_json(uuid) from public, anon, authenticated;
revoke all on function public.game_state(), public.game_start(text, integer), public.game_finish(uuid, integer[]),
  public.game_pick(uuid, integer), public.game_upgrade(text) from public, anon;
grant execute on function public.game_state(), public.game_start(text, integer), public.game_finish(uuid, integer[]),
  public.game_pick(uuid, integer), public.game_upgrade(text) to authenticated;

commit;
