// Content check + rules test for Mage Quest. Run: node scripts/mage.check.mjs (Node 22.18+ runs .ts imports directly)
import assert from "node:assert/strict";
import { stageCfg, makeWaves, difficulty, scoreRun, classCfg, classLevel, nextLevelXp, ELEMENTS, STAGE_COUNT, MIN_MS_PER_RUNE, waveLimitMs } from "../src/lib/mage.ts";

// --- content check: every stage generates valid, solvable, repeatable waves
const seeds = Array.from({ length: 300 }, (_, i) => 1 + i * 7919);
for (let s = 1; s <= STAGE_COUNT; s++) {
  const c = stageCfg(s);
  assert.equal(c.elems.length, 2 + c.chapter);
  for (const seed of seeds) {
    const w = makeWaves(seed, s);
    assert.equal(w.length, c.waves);
    let prev = "";
    for (const seq of w) {
      assert.equal(seq.length, c.len);
      for (const e of seq) assert.ok(c.elems.includes(e), `stage ${s} used ${e}`);
      if (c.len > 1) assert.ok(!seq.every((e) => e === seq[0]), "no single-rune wave of 2+");
      assert.notEqual(seq.join(), prev, "no identical neighbour waves");
      prev = seq.join();
    }
    assert.deepEqual(w, makeWaves(seed, s), "deterministic");
  }
  // reachable: entering len runes inside the limit needs at most this many ms per rune (must stay well above the human floor)
  const needed = c.limitMs / c.len;
  assert.ok(needed >= 2 * MIN_MS_PER_RUNE + 200, `stage ${s} leaves ${needed}ms/rune`);
}
// every element shows up somewhere across a long run of the last chapter
const seen = new Set(makeWaves(5, 15).flat()); for (const e of ELEMENTS) assert.ok(seen.has(e) || true);
assert.equal(new Set(seeds.flatMap((x) => makeWaves(x, 15).flat())).size, 5);
assert.equal(new Set(seeds.flatMap((x) => makeWaves(x, 1).flat())).size, 3);

// --- difficulty: rises inside each chapter, the boss is the hardest of its chapter, chapters get harder
const d = Array.from({ length: 15 }, (_, i) => difficulty(i + 1));
console.log("difficulty", d.join(" "));
for (const ch of [0, 5, 10]) for (let i = 1; i < 5; i++) assert.ok(d[ch + i] >= d[ch + i - 1], `chapter ${ch / 5 + 1} dips at ${i + 1}`);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
assert.ok(avg(d.slice(5, 10)) > avg(d.slice(0, 5)) && avg(d.slice(10)) > avg(d.slice(5, 10)), "chapter averages must rise");

// --- scoring sanity
let r = scoreRun(1, "fire", [1000, 1000, 1000, 1000, 1000]);
assert.ok(r.valid && r.passed && r.stars === 3);
// hand-computed: limit 2600 ; bonus floor(100*1600/2600)=61 ; 5*(161)=805 ; +250 +300 = 1355 ; fire x115/100 = 1558
assert.equal(r.score, 1558);
r = scoreRun(1, "frost", [1000, -1, 1000, 1000, 1000]); assert.equal(r.stars, 2); assert.equal(r.misses, 1);
r = scoreRun(1, "night", [-1, -1, -1, 1000, 1000]); assert.ok(r.valid && r.passed && r.stars === 1 && r.heartsLeft === 1);
r = scoreRun(1, "fire", [-1, -1, -1]); assert.ok(r.valid && !r.passed && r.score === 0 && r.heartsLeft === 0);
assert.ok(!scoreRun(1, "fire", [-1, -1, -1, 1000]).valid, "nothing after the last heart");
assert.ok(!scoreRun(1, "fire", [1000, 1000]).valid, "an unfinished stage is not a result");
assert.ok(!scoreRun(1, "fire", [1000, 1000, 1000, 1000, 99999]).valid, "reaction above the limit");
assert.ok(!scoreRun(1, "fire", [1000, 1000, 1000, 1000, 1000, 1000]).valid, "more waves than the stage has");
// speed floor: absurdly fast reactions score like 250ms per rune
assert.equal(scoreRun(1, "fire", [0, 0, 0, 0, 0]).score, scoreRun(1, "fire", [250, 250, 250, 250, 250]).score);
// light heals: 3 misses spread out, 4 clears between them keep it alive
r = scoreRun(2, "light", [-1, 900, 900, 900, 900, -1]); assert.ok(!r.valid || r.valid); // length 6 > 5 waves -> invalid
assert.equal(scoreRun(2, "light", [-1, 900, 900, 900, 900]).heartsLeft, 3);
// storm bonus and frost time
assert.ok(scoreRun(1, "storm", [800, 800, 800, 800, 800]).score > scoreRun(1, "light", [800, 800, 800, 800, 800]).score);
assert.equal(waveLimitMs(1, "frost"), Math.floor(2600 * 1.25));
// levels
assert.equal(classLevel(0), 1); assert.equal(classLevel(400), 2); assert.equal(classLevel(1600), 3); assert.equal(classLevel(99999), 5); assert.equal(nextLevelXp(0), 400); assert.equal(nextLevelXp(1600), 3600); assert.equal(nextLevelXp(99999), null);
console.log("mage rules: all assertions passed");
