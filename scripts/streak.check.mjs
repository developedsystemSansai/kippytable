// Unit test for the check-in streak helpers. Run: node scripts/streak.check.mjs
import assert from "node:assert/strict";
import { weekCells, nextMilestone, streakStatus } from "../src/lib/streak.ts";
// 2026-11-27 is a Friday -> week Sun 22 .. Sat 28
let w = weekCells("2026-11-27", ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"]);
assert.deepEqual(w.map(c => c.date), ["2026-11-22","2026-11-23","2026-11-24","2026-11-25","2026-11-26","2026-11-27","2026-11-28"]);
assert.deepEqual(w.map(c => c.run), ["none","none","start","mid","mid","end","none"]);
assert.equal(w.filter(c => c.today).length, 1); assert.equal(w[5].today, true);
assert.deepEqual(w.map(c => c.future), [false,false,false,false,false,false,true]);
// Sunday today, month boundary, solo day
w = weekCells("2026-11-29", ["2026-11-29"]);
assert.equal(w[0].date, "2026-11-29"); assert.equal(w[0].run, "solo"); assert.equal(w[6].date, "2026-12-05");
w = weekCells("2026-03-01", []); assert.equal(w[0].date, "2026-03-01");
w = weekCells("2026-12-31", []); assert.equal(w[6].date, "2027-01-02");
assert.equal(nextMilestone(0), 3); assert.equal(nextMilestone(3), 7); assert.equal(nextMilestone(364), 365); assert.equal(nextMilestone(365), null);
assert.equal(streakStatus({checked_today:true,current:1,best:1,total:1}), "done");
assert.equal(streakStatus({checked_today:false,current:2,best:2,total:2}), "alive");
assert.equal(streakStatus({checked_today:false,current:0,best:5,total:9}), "broken");
assert.equal(streakStatus({checked_today:false,current:0,best:0,total:0}), "first");
console.log("streak helpers: all assertions passed");
