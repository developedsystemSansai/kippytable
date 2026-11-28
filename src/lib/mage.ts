// Mage Quest rules: stages, classes, deterministic wave generator and scoring.
// Pure (no imports, no React) so it can be unit-tested with plain Node. Every number here is mirrored in
// supabase/migrations/20261127000000_mage_quest.sql, which is the one that counts: the server recomputes
// hearts, stars and score from the reaction times, this file only previews and drives the UI.

export type Element = "fire" | "frost" | "storm" | "light" | "night";
export type MageClass = Element; // a class is named after its element

export const ELEMENTS: readonly Element[] = ["fire", "frost", "storm", "light", "night"];
export const STAGE_COUNT = 15;
export const ENERGY_BASE = 3;
export const ENERGY_CHECKIN_BONUS = 2;
export const MIN_MS_PER_RUNE = 250;

// ------------------------------------------------------------------ stages
export type StageCfg = {
  stage: number;
  chapter: 1 | 2 | 3;
  index: number; // 1..5 inside the chapter
  boss: boolean;
  waves: number;
  len: number; // runes per wave
  limitMs: number; // time per wave
  perRuneMs: number;
  elems: Element[]; // elements that can appear
};

const WAVES = [5, 5, 6, 6, 8, 6, 7, 7, 8, 10, 7, 8, 8, 9, 12];
const LEN = [1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4];

export function stageCfg(stage: number): StageCfg {
  if (!Number.isInteger(stage) || stage < 1 || stage > STAGE_COUNT) throw new RangeError(`stage ${stage}`);
  const perRuneMs = 1800 - 70 * (stage - 1);
  const chapter = (Math.floor((stage - 1) / 5) + 1) as 1 | 2 | 3;
  const index = ((stage - 1) % 5) + 1;
  return {
    stage, chapter, index, boss: index === 5,
    waves: WAVES[stage - 1], len: LEN[stage - 1],
    limitMs: LEN[stage - 1] * perRuneMs + 800, perRuneMs,
    elems: ELEMENTS.slice(0, 2 + chapter),
  };
}

export const CHAPTERS = [
  { id: 1, name: "ป่าหมอก", blurb: "เงาหมอกเริ่มคืบคลาน" },
  { id: 2, name: "ถ้ำผลึก", blurb: "แสงสะท้อนหลอกตา" },
  { id: 3, name: "หอคอยพายุ", blurb: "ยอดหอคอยที่ฟ้าคำราม" },
] as const;

export const ENEMY_NAMES = [
  "เงาหมอก", "หิ่งห้อยหลง", "รากไม้เฝ้ายาม", "หมาป่าหมอก", "จอมหมอกแห่งป่า",
  "ค้างคาวผลึก", "เงาสะท้อน", "หินร้องเพลง", "ผีเสื้อแก้ว", "ราชาผลึก",
  "เมฆดำ", "ฟ้าผ่านิ่ง", "ยามหอคอย", "พายุจิ๋ว", "เจ้าหอคอยพายุ",
];

// ------------------------------------------------------------------ classes
export type ClassCfg = { hearts: number; timePct: number; speedPct: number; scorePct: number; heal: boolean };

export function classCfg(c: MageClass): ClassCfg {
  return {
    hearts: c === "night" ? 4 : 3,
    timePct: c === "frost" ? 125 : 100,
    speedPct: c === "storm" ? 150 : 100,
    scorePct: c === "fire" ? 115 : 100,
    heal: c === "light",
  };
}

export const ELEMENT_NAME: Record<Element, string> = { fire: "ไฟ", frost: "น้ำแข็ง", storm: "สายฟ้า", light: "แสง", night: "ราตรี" };

export const CLASS_INFO: Record<MageClass, { name: string; perk: string }> = {
  fire: { name: "นักเวทย์เพลิง", perk: "คะแนนรวม +15%" },
  frost: { name: "นักเวทย์น้ำแข็ง", perk: "เวลาต่อคลื่น +25%" },
  storm: { name: "นักเวทย์สายฟ้า", perk: "โบนัสความเร็ว ×1.5" },
  night: { name: "จอมเวทย์ราตรี", perk: "หัวใจเริ่มต้น 4 ดวง" },
  light: { name: "นักเวทย์แสง", perk: "ชนะติดกัน 4 คลื่น ฟื้นหัวใจ 1 ดวง" },
};

export const LEVEL_TITLES = ["ศิษย์เวทย์", "เด็กฝึกเวท", "นักเวทย์", "จอมเวทย์", "อาร์คเมจ"];
/** Class level from the xp it earned (xp = score). 1..5. */
export function classLevel(xp: number): number {
  return Math.min(LEVEL_TITLES.length, 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 400)));
}
/** xp where the next level starts, or null at the top level. */
export function nextLevelXp(xp: number): number | null {
  const lv = classLevel(xp);
  return lv >= LEVEL_TITLES.length ? null : lv * lv * 400;
}

// ------------------------------------------------------------------ generator (deterministic per seed)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The rune sequences of a run. Every sequence is solvable by entering it in order; waves of 2+ runes are never one repeated rune. */
export function makeWaves(seed: number, stage: number): Element[][] {
  const cfg = stageCfg(stage);
  const rnd = mulberry32(seed ^ (stage * 0x9e3779b1));
  const waves: Element[][] = [];
  let prevKey = "";
  for (let w = 0; w < cfg.waves; w++) {
    let seq: Element[] = [];
    for (let tries = 0; tries < 20; tries++) {
      seq = Array.from({ length: cfg.len }, () => cfg.elems[Math.floor(rnd() * cfg.elems.length)]);
      const allSame = cfg.len > 1 && seq.every((e) => e === seq[0]);
      if (!allSame && seq.join() !== prevKey) break;
    }
    prevKey = seq.join();
    waves.push(seq);
  }
  return waves;
}

/** Rough difficulty number used by the content check: runes to enter, scaled by how little time each gets. */
export function difficulty(stage: number): number {
  const c = stageCfg(stage);
  return Math.round(c.waves * c.len * (2000 / c.perRuneMs) * 10) / 10;
}

// ------------------------------------------------------------------ scoring (same arithmetic as the server)
export type RunResult = {
  valid: boolean;
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  score: number;
  misses: number;
  heartsLeft: number;
};

/**
 * reactions: per wave played, ms the wave took, or -1 for a miss. Integer arithmetic with floor division,
 * exactly like the SQL, so a preview never disagrees with the saved result.
 */
export function scoreRun(stage: number, cls: MageClass, reactions: number[]): RunResult {
  const sc = stageCfg(stage);
  const cc = classCfg(cls);
  const bad: RunResult = { valid: false, passed: false, stars: 0, score: 0, misses: 0, heartsLeft: 0 };
  const n = reactions.length;
  if (n < 1 || n > sc.waves) return bad;
  const limit = Math.floor((sc.limitMs * cc.timePct) / 100);
  let hearts = cc.hearts;
  let misses = 0;
  let run = 0;
  let score = 0;
  for (const raw of reactions) {
    if (!Number.isInteger(raw) || raw < -1 || raw > limit) return bad;
    if (hearts <= 0) return bad;
    if (raw === -1) {
      hearts--; misses++; run = 0;
    } else {
      const rt = Math.max(raw, sc.len * MIN_MS_PER_RUNE);
      const base = 100 * sc.len;
      let bonus = Math.floor((base * (limit - rt)) / limit);
      bonus = Math.floor((bonus * cc.speedPct) / 100);
      score += base + bonus;
      run++;
      if (cc.heal && run % 4 === 0 && hearts < cc.hearts) hearts++;
    }
  }
  if (hearts > 0 && n < sc.waves) return bad;
  const passed = hearts > 0;
  let stars: RunResult["stars"] = 0;
  if (passed) {
    score += 200 + 50 * stage;
    if (misses === 0) score += 300;
    stars = misses === 0 ? 3 : misses === 1 ? 2 : 1;
  }
  score = Math.floor((score * cc.scorePct) / 100);
  return { valid: true, passed, stars, score, misses, heartsLeft: hearts };
}

/** Time allowed for one wave for this class (frost gets more). */
export function waveLimitMs(stage: number, cls: MageClass): number {
  return Math.floor((stageCfg(stage).limitMs * classCfg(cls).timePct) / 100);
}

/** Points one cleared wave is worth (what the score preview adds while you play; stage bonuses come at the end). */
export function waveScore(stage: number, cls: MageClass, ms: number): number {
  const sc = stageCfg(stage);
  const cc = classCfg(cls);
  const limit = waveLimitMs(stage, cls);
  const rt = Math.min(Math.max(ms, sc.len * MIN_MS_PER_RUNE), limit);
  const base = 100 * sc.len;
  const bonus = Math.floor((Math.floor((base * (limit - rt)) / limit) * cc.speedPct) / 100);
  return Math.floor(((base + bonus) * cc.scorePct) / 100);
}
