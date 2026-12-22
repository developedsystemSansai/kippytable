// Mage Quest data: cards, classes, boons, enemies. Plain data, no imports, so Node can read it.
// This file is the single source of truth. `node scripts/sync-game-sql.mjs` copies it into the SQL function
// public.game_data() (supabase/migrations/20261128000000_mage_cards.sql), which the server uses to replay battles.

export type Element = "fire" | "frost" | "storm" | "light" | "night";

export type Fx =
  | { op: "dmg"; v: number[]; times?: number; bonus?: { if: "burn" | "freeze"; v: number[] } }
  | { op: "shield" | "heal" | "burn" | "draw" | "mana"; v: number[] }
  | { op: "freeze" | "weak" };

export type CardDef = { name: string; el: Element | null; cost: number; fx: Fx[] };

const d = (v: number[], times?: number, bonus?: { if: "burn" | "freeze"; v: number[] }): Fx => ({ op: "dmg", v, ...(times ? { times } : {}), ...(bonus ? { bonus } : {}) });
const sh = (v: number[]): Fx => ({ op: "shield", v });
const he = (v: number[]): Fx => ({ op: "heal", v });
const bu = (v: number[]): Fx => ({ op: "burn", v });
const dr = (v: number[]): Fx => ({ op: "draw", v });
const ma = (v: number[]): Fx => ({ op: "mana", v });
const FREEZE: Fx = { op: "freeze" };
const WEAK: Fx = { op: "weak" };

// Values are [Lv1, Lv2, Lv3].
export const CARDS: Record<string, CardDef> = {
  // basics (every deck)
  strike: { name: "ลูกเวท", el: null, cost: 1, fx: [d([6, 8, 10])] },
  guard: { name: "โล่เวท", el: null, cost: 1, fx: [sh([5, 7, 9])] },
  // fire
  fireball: { name: "ลูกไฟ", el: "fire", cost: 1, fx: [d([5, 7, 9]), bu([2, 2, 3])] },
  ignite: { name: "จุดไฟ", el: "fire", cost: 1, fx: [bu([4, 5, 6])] },
  inferno: { name: "เพลิงกาฬ", el: "fire", cost: 2, fx: [d([8, 10, 13], 0, { if: "burn", v: [6, 8, 10] })] },
  meteor: { name: "อุกกาบาต", el: "fire", cost: 3, fx: [d([18, 24, 30])] },
  ashen: { name: "เกราะเถ้า", el: "fire", cost: 1, fx: [sh([5, 7, 9]), bu([1, 2, 3])] },
  // frost
  frostbolt: { name: "ธนูน้ำแข็ง", el: "frost", cost: 1, fx: [d([5, 7, 9]), WEAK] },
  icewall: { name: "กำแพงน้ำแข็ง", el: "frost", cost: 1, fx: [sh([8, 11, 14])] },
  freeze: { name: "แช่แข็ง", el: "frost", cost: 2, fx: [d([4, 6, 8]), FREEZE] },
  shatter: { name: "ทุบผลึก", el: "frost", cost: 2, fx: [d([8, 10, 12], 0, { if: "freeze", v: [8, 10, 12] })] },
  blizzard: { name: "พายุหิมะ", el: "frost", cost: 3, fx: [d([8, 10, 12]), sh([8, 10, 12]), WEAK] },
  // storm
  spark: { name: "ประกายไฟฟ้า", el: "storm", cost: 0, fx: [d([3, 4, 5])] },
  zap: { name: "ฟ้าผ่าคู่", el: "storm", cost: 1, fx: [d([4, 5, 6], 2)] },
  thunder: { name: "อัสนีบาต", el: "storm", cost: 2, fx: [d([12, 15, 19])] },
  chain: { name: "สายฟ้าลูกโซ่", el: "storm", cost: 1, fx: [d([3, 4, 5], 3)] },
  tempest: { name: "พายุฟ้าคะนอง", el: "storm", cost: 3, fx: [d([5, 6, 7], 4)] },
  // night
  drain: { name: "ดูดพลัง", el: "night", cost: 1, fx: [d([5, 7, 9]), he([3, 4, 5])] },
  hex: { name: "คำสาป", el: "night", cost: 1, fx: [WEAK, bu([2, 3, 4])] },
  void: { name: "หลุมว่างเปล่า", el: "night", cost: 2, fx: [d([9, 12, 15]), sh([4, 6, 8])] },
  shadowstep: { name: "ก้าวเงา", el: "night", cost: 0, fx: [dr([2, 2, 3])] },
  eclipse: { name: "สุริยุปราคา", el: "night", cost: 3, fx: [d([14, 18, 22]), he([6, 8, 10])] },
  // light
  mend: { name: "สมานแผล", el: "light", cost: 1, fx: [he([7, 10, 13])] },
  bless: { name: "พรแสง", el: "light", cost: 1, fx: [sh([4, 6, 8]), he([3, 4, 5])] },
  smite: { name: "แสงพิพากษา", el: "light", cost: 2, fx: [d([10, 13, 16]), he([2, 3, 4])] },
  halo: { name: "วงแหวนแสง", el: "light", cost: 2, fx: [sh([10, 13, 16]), dr([1, 1, 2])] },
  radiance: { name: "รัศมีศักดิ์สิทธิ์", el: "light", cost: 3, fx: [d([10, 13, 16]), he([10, 13, 16])] },
  // neutral rewards (any class)
  quickstep: { name: "ก้าวไว", el: null, cost: 0, fx: [dr([1, 1, 2])] },
  focus: { name: "รวบรวมสมาธิ", el: null, cost: 0, fx: [ma([1, 1, 2])] },
  cleave: { name: "ฟันกว้าง", el: null, cost: 2, fx: [d([9, 12, 15])] },
  barrier: { name: "เกราะสะท้อน", el: null, cost: 2, fx: [sh([12, 16, 20])] },
  rest: { name: "พักหายใจ", el: null, cost: 1, fx: [he([5, 7, 9])] },
  surge: { name: "คลื่นพลัง", el: null, cost: 1, fx: [d([4, 5, 6]), dr([1, 1, 1])] },
  sigil: { name: "ตราผนึก", el: null, cost: 2, fx: [d([6, 8, 10]), WEAK] },
  overload: { name: "พลังล้นทะลัก", el: null, cost: 3, fx: [d([16, 21, 26]), sh([6, 8, 10])] },
};

export const NEUTRAL_POOL = ["quickstep", "focus", "cleave", "barrier", "rest", "surge", "sigil", "overload"];

export type ClassDef = { name: string; perk: string; perkText: string; hp: number; deck: string[]; extras: string[] };
export const CLASSES: Record<Element, ClassDef> = {
  fire: { name: "นักเวทย์เพลิง", perk: "burn+1", perkText: "ทุกครั้งที่เผา ติดไฟเพิ่ม +1", hp: 50,
    deck: ["strike", "strike", "strike", "guard", "guard", "fireball", "fireball", "ignite", "ignite", "inferno"], extras: ["meteor", "ashen"] },
  frost: { name: "นักเวทย์น้ำแข็ง", perk: "shield+2", perkText: "การ์ดที่ให้เกราะ ได้เกราะเพิ่ม +2", hp: 50,
    deck: ["strike", "strike", "guard", "guard", "frostbolt", "frostbolt", "icewall", "icewall", "freeze", "freeze"], extras: ["shatter", "blizzard"] },
  storm: { name: "นักเวทย์สายฟ้า", perk: "hit+1", perkText: "ทุกการโจมตีแรงขึ้น +1 ต่อครั้งที่โดน", hp: 50,
    deck: ["strike", "strike", "guard", "guard", "spark", "spark", "zap", "zap", "thunder", "thunder"], extras: ["chain", "tempest"] },
  night: { name: "จอมเวทย์ราตรี", perk: "hp+12", perkText: "พลังชีวิตสูงสุด +12", hp: 62,
    deck: ["strike", "strike", "guard", "guard", "drain", "drain", "hex", "hex", "void", "void"], extras: ["shadowstep", "eclipse"] },
  light: { name: "นักเวทย์แสง", perk: "regen2", perkText: "จบเทิร์นฟื้นพลังชีวิต 2", hp: 50,
    deck: ["strike", "strike", "guard", "guard", "mend", "bless", "bless", "smite", "smite", "smite"], extras: ["halo", "radiance"] },
};

export type Boon = { id: string; name: string; text: string };
// offered by seed: boons[seed % 6], boons[(seed + 2) % 6], boons[(seed + 4) % 6]
export const BOONS: Boon[] = [
  { id: "aegis", name: "เกราะเวทตั้งต้น", text: "เริ่มต้นด้วยเกราะ 10" },
  { id: "heart", name: "หัวใจแกร่ง", text: "พลังชีวิตสูงสุด +12" },
  { id: "overflow", name: "พลังล้น", text: "เทิร์นแรกมานา +2" },
  { id: "keen", name: "ตาไว", text: "จั่วการ์ดเพิ่มทุกเทิร์น +1" },
  { id: "torch", name: "ไฟติดตัว", text: "ศัตรูเริ่มต้นติดไฟ 5" },
  { id: "conqueror", name: "ผู้พิชิต", text: "ทุกการโจมตีแรงขึ้น +2 ต่อครั้งที่โดน" },
];

export type Intent = ["atk", number] | ["multi", number, number] | ["shield", number] | ["heal", number] | ["enrage", number];
export type EnemyDef = { name: string; hp: number; pattern: Intent[] };

export const ENEMY_NAMES = [
  "เงาหมอก", "หิ่งห้อยหลง", "รากไม้เฝ้ายาม", "หมาป่าหมอก", "จอมหมอกแห่งป่า",
  "ค้างคาวผลึก", "เงาสะท้อน", "หินร้องเพลง", "ผีเสื้อแก้ว", "ราชาผลึก",
  "เมฆดำ", "ฟ้าผ่านิ่ง", "ยามหอคอย", "พายุจิ๋ว", "เจ้าหอคอยพายุ",
];

// ---- enemies: HP and damage grow with the stage; the attack pattern differs by stage so no two fights play alike.
// a = attack damage of the stage. TUNING was fitted with scripts/mage.check.mjs (greedy bot win rates per stage and deck level).
const TEMPLATES: ((a: number) => Intent[])[] = [
  (a) => [["atk", a], ["atk", a], ["shield", Math.round(a * 1.2)]],
  (a) => [["multi", Math.round(a * 0.55), 2], ["atk", Math.round(a * 1.1)], ["shield", a]],
  (a) => [["atk", Math.round(a * 0.8)], ["enrage", 2], ["atk", Math.round(a * 1.2)]],
  (a) => [["heal", Math.round(a * 0.8)], ["atk", Math.round(a * 1.3)], ["atk", a]],
  (a) => [["atk", Math.round(a * 1.1)], ["shield", Math.round(a * 1.2)], ["multi", Math.round(a * 0.6), 3], ["enrage", 2], ["atk", Math.round(a * 1.6)]],
];
const ORDER = [[0, 1, 2, 3, 4], [1, 2, 3, 0, 4], [2, 3, 0, 1, 4]];

export type Tuning = { hp0: number; hpStep: number; bossHp: number; atk0: number; atkStep: number; bossAtk: number };
export const TUNING: Tuning = { hp0: 52, hpStep: 15.23, bossHp: 1.24, atk0: 6.49, atkStep: 1.07, bossAtk: 0.77 };

export function buildEnemies(t: Tuning = TUNING): EnemyDef[] {
  return Array.from({ length: 15 }, (_, i) => {
    const ch = Math.floor(i / 5);
    const idx = i % 5;
    const boss = idx === 4;
    const a = Math.round((t.atk0 + t.atkStep * i) * (boss ? t.bossAtk : 1));
    const hp = Math.round((t.hp0 + t.hpStep * i) * (boss ? t.bossHp : 1));
    return { name: ENEMY_NAMES[i], hp, pattern: TEMPLATES[ORDER[ch][idx]](a) };
  });
}

export const ENEMIES: EnemyDef[] = buildEnemies();

export const RULES = {
  handSize: 5, mana: 3, turnCap: 12, shieldDecay: true,
  upgradeCost: [80, 200], // Lv1 -> Lv2, Lv2 -> Lv3
  energyBase: 5, energyCheckinBonus: 2,
  skipCoins: 25,
};
