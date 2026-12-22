// Mage Quest battle engine (turn-based skill cards). Pure and deterministic: the same seed and the same log of
// actions always give the same fight. The server replays the client's log with its own copy of these rules
// (supabase/migrations/20261128000000_mage_cards.sql); this file drives the UI and is checked against it.
import { BOONS, CARDS, CLASSES, ENEMIES, NEUTRAL_POOL, RULES, buildEnemies, type CardDef, type Element, type Fx, type Intent } from "./game-data.ts";

export type { CardDef, Element, Fx, Intent };
export { BOONS, CARDS, CLASSES, ENEMIES, NEUTRAL_POOL, RULES, buildEnemies };
export type MageClass = Element; // a class is named after its element

export const ELEMENTS: readonly Element[] = ["fire", "frost", "storm", "light", "night"];
export const STAGE_COUNT = 15;
export const MAX_LEVEL = 3;
export const ELEMENT_NAME: Record<Element, string> = { fire: "ไฟ", frost: "น้ำแข็ง", storm: "สายฟ้า", light: "แสง", night: "ราตรี" };
export const CLASS_INFO: Record<MageClass, { name: string; perk: string }> = Object.fromEntries(
  ELEMENTS.map((e) => [e, { name: CLASSES[e].name, perk: CLASSES[e].perkText }]),
) as Record<MageClass, { name: string; perk: string }>;

export const CHAPTERS = [
  { id: 1, name: "ป่าหมอก", blurb: "เงาหมอกเริ่มคืบคลาน" },
  { id: 2, name: "ถ้ำผลึก", blurb: "แสงสะท้อนหลอกตา" },
  { id: 3, name: "หอคอยพายุ", blurb: "ยอดหอคอยที่ฟ้าคำราม" },
] as const;

export type StageInfo = { stage: number; chapter: 1 | 2 | 3; index: number; boss: boolean };
export function stageInfo(stage: number): StageInfo {
  if (!Number.isInteger(stage) || stage < 1 || stage > STAGE_COUNT) throw new RangeError(`stage ${stage}`);
  const index = ((stage - 1) % 5) + 1;
  return { stage, chapter: (Math.floor((stage - 1) / 5) + 1) as 1 | 2 | 3, index, boss: index === 5 };
}

export const LEVEL_TITLES = ["ศิษย์เวทย์", "เด็กฝึกเวท", "นักเวทย์", "จอมเวทย์", "อาร์คเมจ"];
/** Class level from the xp it earned (xp = score). 1..5. */
export function classLevel(xp: number): number {
  return Math.min(LEVEL_TITLES.length, 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 400)));
}
export function nextLevelXp(xp: number): number | null {
  const lv = classLevel(xp);
  return lv >= LEVEL_TITLES.length ? null : lv * lv * 400;
}

// ------------------------------------------------------------------ cards
export type Levels = Record<string, number>;
export const levelOf = (levels: Levels, card: string) => Math.min(MAX_LEVEL, Math.max(1, levels[card] ?? 1));
export const upgradeCost = (level: number): number | null => (level >= MAX_LEVEL ? null : RULES.upgradeCost[level - 1]);

/** Cards that can still be won as rewards for this class: its two class extras + the neutral pool. */
export function rewardPool(cls: MageClass): string[] {
  return [...CLASSES[cls].extras, ...NEUTRAL_POOL];
}
/** Deck order must match the server: class deck, then owned extras in alphabetical order. */
export function deckFor(cls: MageClass, owned: string[]): string[] {
  const pool = new Set(rewardPool(cls));
  const extras = owned.filter((c) => pool.has(c)).sort();
  return [...CLASSES[cls].deck, ...extras];
}

const val = (v: number[], lv: number) => v[lv - 1];

/** One short Thai line for a card at a level. */
export function cardText(card: string, level: number): string {
  const def = CARDS[card];
  const parts: string[] = [];
  for (const fx of def.fx) {
    switch (fx.op) {
      case "dmg": {
        const base = val(fx.v, level);
        const t = fx.times ? ` ×${fx.times}` : "";
        parts.push(`ดาเมจ ${base}${t}`);
        if (fx.bonus) parts.push(`+${val(fx.bonus.v, level)} ถ้า${fx.bonus.if === "burn" ? "ติดไฟ" : "แช่แข็ง"}`);
        break;
      }
      case "shield": parts.push(`เกราะ ${val(fx.v, level)}`); break;
      case "heal": parts.push(`ฟื้น ${val(fx.v, level)}`); break;
      case "burn": parts.push(`ติดไฟ ${val(fx.v, level)}`); break;
      case "draw": parts.push(`จั่ว ${val(fx.v, level)}`); break;
      case "mana": parts.push(`มานา +${val(fx.v, level)}`); break;
      case "freeze": parts.push("แช่แข็ง: ศัตรูข้ามตา"); break;
      case "weak": parts.push("อ่อนแรง: โจมตีครึ่งเดียว"); break;
    }
  }
  return parts.join(" · ");
}

export function intentText(i: Intent): string {
  switch (i[0]) {
    case "atk": return `โจมตี ${i[1]}`;
    case "multi": return `โจมตี ${i[1]} × ${i[2]}`;
    case "shield": return `ตั้งโล่ ${i[1]}`;
    case "heal": return `ฟื้น ${i[1]}`;
    case "enrage": return `โกรธ +${i[1]}`;
  }
}

// ------------------------------------------------------------------ rng (MINSTD: every product stays under 2^53, the same in SQL)
const MOD = 2147483647;
const nextRng = (s: number) => (s * 48271) % MOD;

function shuffle(a: string[], rng: number): number {
  for (let i = a.length - 1; i >= 1; i--) {
    rng = nextRng(rng);
    const j = rng % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return rng;
}

/** Boon indexes offered for a seed. */
export function boonOffer(seed: number): number[] {
  return [seed % 6, (seed + 2) % 6, (seed + 4) % 6];
}

/** Reward cards offered after a win (up to 3): the not-yet-owned pool cards, shuffled by the seed. */
export function rewardOffer(cls: MageClass, owned: string[], seed: number): string[] {
  const have = new Set(owned);
  const cand = rewardPool(cls).filter((c) => !have.has(c)).sort();
  shuffle(cand, nextRng(seed));
  return cand.slice(0, 3);
}

// ------------------------------------------------------------------ battle
export type Outcome = "" | "win" | "lose" | "timeout";
export type BState = {
  cls: MageClass; stage: number; boon: string;
  rng: number;
  draw: string[]; discard: string[]; hand: string[];
  hp: number; maxHp: number; shield: number; mana: number;
  eHp: number; eMax: number; eShield: number; eBurn: number; eFreeze: boolean; eWeak: boolean; eStr: number; ii: number;
  turn: number; plays: number; dealt: number;
  handSize: number; flat: number; burnAdd: number; shieldAdd: number; regen: number; mana1: number;
  levels: Levels;
  outcome: Outcome;
  log: number[];
};

/** What happened, for the UI to animate (the engine itself does not need it). */
export type Ev =
  | { t: "hit"; who: "e" | "p"; n: number; blocked: number }
  | { t: "shield"; who: "e" | "p"; n: number }
  | { t: "heal"; who: "e" | "p"; n: number }
  | { t: "burn"; n: number }
  | { t: "burnTick"; n: number }
  | { t: "status"; what: "freeze" | "weak" | "frozen" | "enrage" }
  | { t: "draw"; n: number }
  | { t: "mana"; n: number }
  | { t: "intent"; intent: Intent };

export type BattleCfg = { cls: MageClass; stage: number; seed: number; levels: Levels; owned: string[]; pick: number };

function drawCards(s: BState, n: number, cap: number) {
  for (let k = 0; k < n && s.hand.length < cap; k++) {
    if (s.draw.length === 0) {
      if (s.discard.length === 0) return;
      s.rng = shuffle(s.discard, s.rng);
      s.draw = s.discard;
      s.discard = [];
    }
    s.hand.push(s.draw.shift() as string);
  }
}

function startPlayerTurn(s: BState) {
  if (s.turn > 1) s.shield = 0;
  s.mana = RULES.mana + (s.turn === 1 ? s.mana1 : 0);
  drawCards(s, s.handSize, s.handSize);
}

export function newBattle(cfg: BattleCfg): BState {
  const cls = CLASSES[cfg.cls];
  const boon = BOONS[boonOffer(cfg.seed)[cfg.pick]].id;
  const enemy = ENEMIES[cfg.stage - 1];
  const deck = deckFor(cfg.cls, cfg.owned);
  const s: BState = {
    cls: cfg.cls, stage: cfg.stage, boon,
    rng: cfg.seed, draw: deck, discard: [], hand: [],
    hp: cls.hp, maxHp: cls.hp, shield: 0, mana: 0,
    eHp: enemy.hp, eMax: enemy.hp, eShield: 0, eBurn: 0, eFreeze: false, eWeak: false, eStr: 0, ii: 0,
    turn: 1, plays: 0, dealt: 0,
    handSize: RULES.handSize, flat: 0, burnAdd: 0, shieldAdd: 0, regen: 0, mana1: 0,
    levels: cfg.levels, outcome: "", log: [cfg.pick],
  };
  switch (cfg.cls) {
    case "fire": s.burnAdd = 1; break;
    case "frost": s.shieldAdd = 2; break;
    case "storm": s.flat += 1; break;
    case "light": s.regen = 2; break;
    default: break;
  }
  switch (boon) {
    case "aegis": s.shield = 10; break;
    case "heart": s.maxHp += 12; s.hp += 12; break;
    case "overflow": s.mana1 = 2; break;
    case "keen": s.handSize += 1; break;
    case "torch": s.eBurn = 5; break;
    case "conqueror": s.flat += 2; break;
  }
  s.rng = shuffle(s.draw, s.rng);
  startPlayerTurn(s);
  return s;
}

/** The enemy's next move (what its intent icon shows). */
export function nextIntent(s: BState): Intent {
  const p = ENEMIES[s.stage - 1].pattern;
  return p[s.ii % p.length];
}

function hurtEnemy(s: BState, n: number, ev: Ev[]) {
  const blocked = Math.min(s.eShield, n);
  s.eShield -= blocked;
  const rest = n - blocked;
  s.dealt += Math.min(rest, Math.max(s.eHp, 0));
  s.eHp -= rest;
  ev.push({ t: "hit", who: "e", n: rest, blocked });
}

function hurtPlayer(s: BState, n: number, ev: Ev[]) {
  const blocked = Math.min(s.shield, n);
  s.shield -= blocked;
  const rest = n - blocked;
  s.hp -= rest;
  ev.push({ t: "hit", who: "p", n: rest, blocked });
}

export function canPlay(s: BState, slot: number): boolean {
  return s.outcome === "" && slot >= 0 && slot < s.hand.length && CARDS[s.hand[slot]].cost <= s.mana;
}

/** Play the card in hand slot `slot`. Returns null if it is not a legal move. */
export function play(s: BState, slot: number): Ev[] | null {
  if (!canPlay(s, slot)) return null;
  const ev: Ev[] = [];
  const id = s.hand[slot];
  const def = CARDS[id];
  const lv = levelOf(s.levels, id);
  s.mana -= def.cost;
  s.hand.splice(slot, 1);
  s.discard.push(id);
  s.plays += 1;
  s.log.push(slot);
  for (const fx of def.fx) {
    switch (fx.op) {
      case "dmg": {
        let per = val(fx.v, lv) + s.flat;
        if (fx.bonus && ((fx.bonus.if === "burn" && s.eBurn > 0) || (fx.bonus.if === "freeze" && s.eFreeze))) per += val(fx.bonus.v, lv);
        for (let k = 0; k < (fx.times ?? 1); k++) hurtEnemy(s, per, ev);
        break;
      }
      case "shield": { const n = val(fx.v, lv) + s.shieldAdd; s.shield += n; ev.push({ t: "shield", who: "p", n }); break; }
      case "heal": { const n = val(fx.v, lv); s.hp = Math.min(s.maxHp, s.hp + n); ev.push({ t: "heal", who: "p", n }); break; }
      case "burn": { const n = val(fx.v, lv) + s.burnAdd; s.eBurn += n; ev.push({ t: "burn", n }); break; }
      case "freeze": s.eFreeze = true; ev.push({ t: "status", what: "freeze" }); break;
      case "weak": s.eWeak = true; ev.push({ t: "status", what: "weak" }); break;
      case "draw": { const before = s.hand.length; drawCards(s, val(fx.v, lv), 10); ev.push({ t: "draw", n: s.hand.length - before }); break; }
      case "mana": { const n = val(fx.v, lv); s.mana += n; ev.push({ t: "mana", n }); break; }
    }
  }
  if (s.eHp <= 0) s.outcome = "win";
  return ev;
}

function enemyHit(s: BState, base: number): number {
  const n = base + s.eStr;
  return s.eWeak ? Math.floor(n / 2) : n;
}

/** End the player's turn: the enemy acts, then the next turn starts (unless the fight is over). */
export function endTurn(s: BState): Ev[] {
  const ev: Ev[] = [];
  if (s.outcome !== "") return ev;
  s.log.push(-1);
  s.discard.push(...s.hand);
  s.hand = [];
  if (s.regen > 0) {
    const n = Math.min(s.regen, s.maxHp - s.hp);
    s.hp += n;
    if (n > 0) ev.push({ t: "heal", who: "p", n });
  }
  s.eShield = 0;
  if (s.eBurn > 0) {
    const n = s.eBurn;
    s.dealt += Math.min(n, Math.max(s.eHp, 0));
    s.eHp -= n;
    s.eBurn -= 1;
    ev.push({ t: "burnTick", n });
    if (s.eHp <= 0) { s.outcome = "win"; return ev; }
  }
  if (s.eFreeze) {
    s.eFreeze = false;
    ev.push({ t: "status", what: "frozen" });
  } else {
    const it = nextIntent(s);
    s.ii += 1;
    ev.push({ t: "intent", intent: it });
    switch (it[0]) {
      case "atk": hurtPlayer(s, enemyHit(s, it[1]), ev); break;
      case "multi": for (let k = 0; k < it[2]; k++) hurtPlayer(s, enemyHit(s, it[1]), ev); break;
      case "shield": s.eShield += it[1]; ev.push({ t: "shield", who: "e", n: it[1] }); break;
      case "heal": { const n = Math.min(it[1], s.eMax - s.eHp); s.eHp += n; ev.push({ t: "heal", who: "e", n }); break; }
      case "enrage": s.eStr += it[1]; ev.push({ t: "status", what: "enrage" }); break;
    }
    s.eWeak = false;
  }
  if (s.hp <= 0) { s.outcome = "lose"; return ev; }
  s.turn += 1;
  if (s.turn > RULES.turnCap) { s.outcome = "timeout"; return ev; }
  startPlayerTurn(s);
  return ev;
}

// ------------------------------------------------------------------ results
export type BResult = { win: boolean; outcome: Outcome; hp: number; maxHp: number; turns: number; dealt: number; plays: number; score: number; stars: 0 | 1 | 2 | 3; coins: number };

export function resultOf(s: BState): BResult {
  const win = s.outcome === "win";
  let stars: BResult["stars"] = 0;
  let score = s.dealt;
  if (win) {
    stars = s.hp * 100 >= s.maxHp * 70 ? 3 : s.hp * 100 >= s.maxHp * 35 ? 2 : 1;
    score = 300 + 60 * s.stage + s.hp * 5 + Math.max(0, 12 - s.turn) * 25;
  }
  const coins = win ? 40 + 10 * s.stage + 10 * stars : 5 + 2 * s.stage;
  return { win, outcome: s.outcome, hp: Math.max(0, s.hp), maxHp: s.maxHp, turns: s.turn, dealt: s.dealt, plays: s.plays, score, stars, coins };
}

/** Replay a whole log (what the server does). Returns null when the log is not a legal, finished fight. */
export function replay(cfg: Omit<BattleCfg, "pick">, log: number[]): BResult | null {
  if (log.length < 2 || log.length > 400) return null;
  const pick = log[0];
  if (!Number.isInteger(pick) || pick < 0 || pick > 2) return null;
  const s = newBattle({ ...cfg, pick });
  for (let i = 1; i < log.length; i++) {
    if (s.outcome !== "") return null; // actions after the fight ended
    const a = log[i];
    if (a === -1) endTurn(s);
    else if (!Number.isInteger(a) || play(s, a) === null) return null;
  }
  return s.outcome === "" ? null : resultOf(s);
}
