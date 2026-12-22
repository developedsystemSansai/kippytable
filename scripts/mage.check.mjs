// Content check + rules test for Mage Quest (skill-card battles). Run: node scripts/mage.check.mjs (Node 22.18+)
// 1) data is well formed  2) the engine follows its rules  3) a greedy bot finds the difficulty curve we designed.
import assert from "node:assert/strict";
import {
  BOONS, CARDS, CLASSES, ENEMIES, NEUTRAL_POOL, ELEMENTS, STAGE_COUNT, canPlay, classLevel, deckFor, endTurn, newBattle, nextIntent, nextLevelXp,
  play, replay, resultOf, rewardOffer, rewardPool, boonOffer,
} from "../src/lib/mage.ts";
import { winRate } from "./mage.bot.mjs";

// ---------- 1. data
const starters = new Set(Object.values(CLASSES).flatMap((c) => c.deck));
for (const [id, c] of Object.entries(CARDS)) {
  assert.ok(c.cost >= 0 && c.cost <= 3, `${id} cost`);
  assert.ok(c.fx.length >= 1, `${id} has no effect`);
  for (const fx of c.fx) {
    if (fx.v) {
      assert.equal(fx.v.length, 3, `${id} needs 3 level values`);
      assert.ok(fx.v[0] <= fx.v[1] && fx.v[1] <= fx.v[2], `${id} values must not drop with level`);
    }
    if (fx.op === "dmg" && fx.bonus) assert.equal(fx.bonus.v.length, 3);
  }
}
for (const [el, c] of Object.entries(CLASSES)) {
  assert.equal(c.deck.length, 10, `${el} deck size`);
  for (const id of [...c.deck, ...c.extras]) assert.ok(CARDS[id], `${el}: unknown card ${id}`);
  for (const id of c.extras) assert.ok(!starters.has(id), `${id}: an extra must not also be a starter`);
  assert.equal(rewardPool(el).length, 2 + NEUTRAL_POOL.length);
}
for (const id of NEUTRAL_POOL) assert.ok(CARDS[id] && !starters.has(id));
assert.equal(ENEMIES.length, STAGE_COUNT);
ENEMIES.forEach((e, i) => {
  assert.ok(e.hp > 0 && e.pattern.length >= 3, `enemy ${i + 1}`);
  assert.ok(e.pattern.some((p) => p[0] === "atk" || p[0] === "multi"), `enemy ${i + 1} must attack`);
  if (i % 5 !== 0) assert.ok(i % 5 === 4 || e.hp > ENEMIES[i - 1].hp * (i % 5 === 0 ? 0 : 1) * 0.9, `enemy ${i + 1} hp curve`);
});
assert.equal(BOONS.length, 6);
console.log("data: ok", Object.keys(CARDS).length, "cards,", ENEMIES.length, "enemies");

// ---------- 2. engine rules
const base = { cls: "storm", stage: 1, seed: 4242, levels: {}, owned: [], pick: 1 };
const fresh = (o = {}) => newBattle({ ...base, ...o });
// deterministic and replayable
{
  const a = fresh(); const b = fresh();
  assert.deepEqual(a.hand, b.hand);
  const s = fresh();
  while (s.outcome === "") { const k = s.hand.findIndex((_, i) => canPlay(s, i)); if (k >= 0) play(s, k); else endTurn(s); }
  const r = replay({ cls: "storm", stage: 1, seed: 4242, levels: {}, owned: [] }, s.log);
  assert.deepEqual(r, resultOf(s));
  assert.equal(replay({ cls: "storm", stage: 1, seed: 4242, levels: {}, owned: [] }, [...s.log, 0]), null, "action after the end");
  assert.equal(replay({ cls: "storm", stage: 1, seed: 4242, levels: {}, owned: [] }, s.log.slice(0, 3)), null, "unfinished fight");
  assert.equal(replay({ cls: "storm", stage: 1, seed: 4242, levels: {}, owned: [] }, [9, ...s.log.slice(1)]), null, "bad boon pick");
}
// mana and hand limits
{
  const s = fresh({ pick: 0 });
  assert.equal(s.hand.length, s.handSize);
  assert.ok(!canPlay(s, 99) && !canPlay(s, -1));
  s.mana = 0; s.hand[0] = "thunder"; assert.equal(play(s, 0), null, "cost 2 with 0 mana");
}
// a hand-built scene to check each rule in isolation
function scene(over = {}) {
  const s = newBattle({ cls: "fire", stage: 1, seed: 7, levels: {}, owned: [], pick: 0 });
  Object.assign(s, { hand: [], draw: [], discard: [], eHp: 100, eMax: 100, eShield: 0, eBurn: 0, eFreeze: false, eWeak: false, eStr: 0, mana: 3, shield: 0, hp: 50, maxHp: 50, flat: 0, burnAdd: 0, shieldAdd: 0, regen: 0 }, over);
  return s;
}
{ const s = scene({ hand: ["strike"], eShield: 4 }); play(s, 0); assert.equal(s.eShield, 0); assert.equal(s.eHp, 98, "shield soaks 4 of 6"); }
{ const s = scene({ hand: ["guard"], shieldAdd: 2 }); play(s, 0); assert.equal(s.shield, 7, "guard 5 + frost 2"); }
{ const s = scene({ hand: ["zap"], flat: 1 }); play(s, 0); assert.equal(s.eHp, 100 - 2 * 5, "two hits of 4+1"); }
{ const s = scene({ hand: ["ignite"], burnAdd: 1 }); play(s, 0); assert.equal(s.eBurn, 5);
  s.draw = []; endTurn(s); assert.equal(s.eHp, 95, "burn ticks for its stacks"); assert.equal(s.eBurn, 4, "and fades by 1"); }
{ const s = scene({ hand: ["inferno"], eBurn: 3 }); play(s, 0); assert.equal(s.eHp, 100 - (8 + 6), "inferno bonus on a burning enemy"); }
{ const s = scene({ hand: ["inferno"] }); play(s, 0); assert.equal(s.eHp, 92, "no bonus without burn"); }
{ const s = scene({ hand: ["freeze"] }); play(s, 0); const ii = s.ii; endTurn(s); assert.equal(s.ii, ii, "a frozen enemy does not act"); assert.equal(s.hp, 50); assert.ok(!s.eFreeze); }
{ const s = scene({ hand: ["shatter"], eFreeze: true }); play(s, 0); assert.equal(s.eHp, 100 - 16, "shatter bonus on a frozen enemy"); }
{ const s = scene({ hand: ["frostbolt"] }); play(s, 0); assert.ok(s.eWeak); const e = nextIntent(s); endTurn(s); assert.equal(s.hp, 50 - Math.floor(e[1] / 2), "weak halves the hit"); assert.ok(!s.eWeak); }
{ const s = scene({ hand: ["strike"], regen: 2, hp: 40, eFreeze: true }); endTurn(s); assert.equal(s.hp, 42, "light regen at end of turn (frozen enemy cannot hit back)"); }
{ const s = scene({ hand: ["strike", "strike", "strike", "strike", "strike"], hp: 3, shield: 0 }); const hp0 = s.hp; endTurn(s); assert.equal(s.outcome, "lose"); assert.ok(s.hp <= hp0); }
{ const s = scene({ hand: ["meteor"], mana: 3, eHp: 15 }); play(s, 0); assert.equal(s.outcome, "win"); assert.equal(s.hand.length, 0); }
{ const s = scene({ hand: ["quickstep"], draw: ["strike", "guard"] }); play(s, 0); assert.deepEqual(s.hand, ["strike"], "draw takes the top card"); }
{ const s = scene({ hand: ["focus"] }); play(s, 0); assert.equal(s.mana, 4); }
{ const s = scene({ hand: ["quickstep"], draw: [], discard: ["strike"] }); play(s, 0); assert.ok(s.hand.length === 1, "empty draw pile reshuffles the discard"); }
{ const s = scene({ turn: 12, hand: [] }); s.hp = 500; s.maxHp = 500; endTurn(s); assert.equal(s.outcome, "timeout", "turn cap"); }
// levels change numbers
{ const s = scene({ hand: ["strike"], levels: { strike: 3 } }); play(s, 0); assert.equal(s.eHp, 90); }
// boons
{ const seed = 12345; const ids = boonOffer(seed).map((i) => BOONS[i].id); assert.deepEqual(ids, ["keen", "conqueror", "heart"]);
  assert.equal(newBattle({ ...base, seed, pick: 0 }).hand.length, 6);
  assert.equal(newBattle({ ...base, seed, pick: 2 }).maxHp, 62);
  assert.equal(newBattle({ ...base, seed, pick: 1 }).flat, 3, "storm +1 and conqueror +2"); }
// decks and rewards
assert.deepEqual(deckFor("fire", ["ashen", "barrier", "meteor", "overload", "shatter"]).slice(10), ["ashen", "barrier", "meteor", "overload"], "own extras + neutrals, alphabetical, other classes' extras ignored");
{ const o = rewardOffer("night", ["eclipse"], 999); assert.equal(o.length, 3); assert.ok(!o.includes("eclipse")); assert.equal(new Set(o).size, 3); assert.deepEqual(o, rewardOffer("night", ["eclipse"], 999)); assert.equal(rewardOffer("fire", rewardPool("fire"), 5).length, 0); }
assert.equal(classLevel(0), 1); assert.equal(classLevel(400), 2); assert.equal(classLevel(99999), 5); assert.equal(nextLevelXp(1600), 3600); assert.equal(nextLevelXp(99999), null);
console.log("engine rules: ok");

// ---------- 3. difficulty curve (greedy bot, fixed seeds => deterministic)
const rate = (st, lv, ex) => Math.round(winRate(st, lv, ex, 150).rate * 100);
const row = (lv, ex) => Array.from({ length: STAGE_COUNT }, (_, i) => rate(i + 1, lv, ex));
const L1 = row(1, 0); const L2 = row(2, 3); const L3 = row(3, 6);
console.log("win% starter deck  ", L1.join(" "));
console.log("win% Lv2 + 3 cards ", L2.join(" "));
console.log("win% Lv3 + 6 cards ", L3.join(" "));
assert.ok(L1[0] >= 90 && L1[1] >= 90, "stage 1-2 are a gentle start");
assert.ok(L1[4] <= 80, "the first boss needs more than the starter deck every time");
assert.ok(L1[9] <= 30 && L1[14] <= 5, "late stages need upgrades");
assert.ok(L2.slice(0, 5).every((x, i) => x >= L1[i]) && L3.every((x, i) => x >= L2[i] - 5), "upgrades make the same stage easier");
assert.ok(L2[4] >= 70 && L2[9] <= 60, "Lv2 + 3 cards: fine through the first boss, hard by the second");
assert.ok(L3[4] >= 90 && L3[9] >= 50 && L3[9] <= 90, "Lv3 + 6 cards: second boss is a real fight");
assert.ok(L3[14] >= 10 && L3[14] <= 60, "the final boss is hard but beatable with a full collection");
console.log("difficulty curve: ok");
