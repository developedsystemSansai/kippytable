// A greedy heuristic player used to measure how hard each stage is (not shipped to players).
import { CARDS, levelOf, nextIntent, canPlay, play, endTurn, newBattle, resultOf, rewardPool, ELEMENTS, boonOffer, BOONS } from "../src/lib/mage.ts";

const BOON_PRIORITY = ["heart", "aegis", "conqueror", "keen", "overflow", "torch"];

function incoming(s) {
  const it = nextIntent(s);
  if (s.eFreeze) return 0;
  const hit = (n) => { const x = n + s.eStr; return s.eWeak ? Math.floor(x / 2) : x; };
  if (it[0] === "atk") return hit(it[1]);
  if (it[0] === "multi") return hit(it[1]) * it[2];
  return 0;
}

function utility(s, id, inc) {
  const def = CARDS[id];
  const lv = levelOf(s.levels, id);
  const danger = inc >= s.hp + s.shield - 4 ? 3 : 1; // about to die: defence matters a lot
  let u = 0;
  for (const fx of def.fx) {
    const v = fx.v ? fx.v[lv - 1] : 0;
    switch (fx.op) {
      case "dmg": {
        let per = v + s.flat;
        if (fx.bonus && ((fx.bonus.if === "burn" && s.eBurn > 0) || (fx.bonus.if === "freeze" && s.eFreeze))) per += fx.bonus.v[lv - 1];
        const total = per * (fx.times ?? 1);
        u += total >= s.eHp + s.eShield ? 100 + total : total * (s.eShield > 0 && (fx.times ?? 1) > 1 ? 1.1 : 1);
        break;
      }
      case "shield": u += Math.min(v + s.shieldAdd, Math.max(0, inc - s.shield)) * 1.1 * danger + 0.15 * v; break;
      case "heal": u += Math.min(v, s.maxHp - s.hp) * 0.8 * (s.hp < s.maxHp * 0.5 ? 1.5 : 1); break;
      case "burn": u += (v + s.burnAdd) * 1.6; break;
      case "freeze": u += inc * 0.9 * danger + 2; break;
      case "weak": u += inc * 0.5 * danger; break;
      case "draw": u += s.hand.length < 4 ? 3 * v : 1; break;
      case "mana": u += 3.5; break;
    }
  }
  return u / Math.max(def.cost, 0.6);
}

export function botPlay(cfg) {
  const offer = boonOffer(cfg.seed);
  let pick = 0;
  let best = 99;
  offer.forEach((b, i) => { const p = BOON_PRIORITY.indexOf(BOONS[b].id); if (p < best) { best = p; pick = i; } });
  const s = newBattle({ ...cfg, pick });
  let guard = 0;
  while (s.outcome === "" && guard++ < 500) {
    const inc = incoming(s);
    let bestSlot = -1; let bestU = 0.5;
    for (let i = 0; i < s.hand.length; i++) {
      if (!canPlay(s, i)) continue;
      const u = utility(s, s.hand[i], inc);
      if (u > bestU) { bestU = u; bestSlot = i; }
    }
    if (bestSlot >= 0) play(s, bestSlot); else endTurn(s);
  }
  return { s, res: resultOf(s) };
}

/** A progression snapshot: every card at `level`, plus the first `extras` cards of the class pool owned. */
export function scenario(level, extras, cls) {
  const owned = rewardPool(cls).slice(0, extras);
  const levels = {};
  for (const c of Object.keys(CARDS)) levels[c] = level;
  return { levels, owned };
}

export function winRate(stage, level, extras, n = 300, classes = ELEMENTS) {
  let wins = 0; let hp = 0; let turns = 0;
  for (let i = 0; i < n; i++) {
    const cls = classes[i % classes.length];
    const { levels, owned } = scenario(level, extras, cls);
    const seed = 1 + ((i * 7919 + stage * 104729) % 2147483000);
    const { res } = botPlay({ cls, stage, seed, levels, owned });
    if (res.win) { wins++; hp += res.hp / res.maxHp; turns += res.turns; }
  }
  return { rate: wins / n, hp: wins ? hp / wins : 0, turns: wins ? turns / wins : 0 };
}
