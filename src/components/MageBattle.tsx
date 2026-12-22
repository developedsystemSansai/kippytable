"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flame, Heart, Shield, Snowflake, Sword, Swords, TrendingUp, X, Zap, TrendingDown } from "lucide-react";
import { gameFinish } from "@/lib/data";
import { track } from "@/lib/analytics";
import {
  BOONS, CARDS, ENEMIES, RULES, boonOffer, canPlay, endTurn, intentText, levelOf, newBattle, nextIntent, play, resultOf, stageInfo,
  type BState, type Element, type Ev, type Levels, type MageClass,
} from "@/lib/mage";
import type { GameRun, GameState } from "@/lib/types";
import Enemy, { FOE_ART } from "./Enemy";
import { castSpell, type SpellKind } from "@/lib/battleFx";
import MageFigure from "./MageFigure";
import SkillCard from "./SkillCard";

/** Card art reused for each blessing. */
const BOON_ART: Record<string, string> = { aegis: "barrier", heart: "mend", overflow: "surge", keen: "quickstep", torch: "ignite", conqueror: "overload" };
const art = (id: string) => `/kippy/game/skills/${id}.webp`;

type Float = { id: number; who: "e" | "p"; text: string; kind: "dmg" | "block" | "heal" | "shield" | "burn" | "info" };
type Props = { run: GameRun; cls: MageClass; levels: Levels; owned: string[]; onQuit: () => void; onDone: (s: GameState) => void };

const ENEMY_ACT_MS = 950;

function IntentIcon({ kind }: { kind: string }) {
  switch (kind) {
    case "atk": return <Sword size={20} aria-hidden />;
    case "multi": return <Swords size={20} aria-hidden />;
    case "shield": return <Shield size={20} aria-hidden />;
    case "heal": return <Heart size={20} aria-hidden />;
    default: return <TrendingUp size={20} aria-hidden />;
  }
}

export default function MageBattle({ run, cls, levels, owned, onQuit, onDone }: Props) {
  const info = stageInfo(run.stage);
  const foe = ENEMIES[run.stage - 1];
  const bg = run.stage <= 2 ? "01" : run.stage <= 4 ? "03" : run.stage === 5 || run.stage > 10 ? "05" : "07";
  const scene = { backgroundImage: `linear-gradient(rgba(12,8,36,.35), rgba(12,8,36,.82)), url(/kippy/game/scenes/${bg}.webp)` };
  const offer = useMemo(() => boonOffer(run.seed), [run.seed]);

  const [s, setS] = useState<BState | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [enemy, setEnemy] = useState<"idle" | "hit" | "attack" | "defeat">("idle");
  const [cast, setCast] = useState(0);
  const [fxArt, setFxArt] = useState<{ id: string; self: boolean; key: number } | null>(null);
  const [castEl, setCastEl] = useState<Element | undefined>();
  const [hurt, setHurt] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const [phase, setPhase] = useState<"play" | "sending" | "error">("play");
  const [error, setError] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);

  const fxRef = useRef<HTMLCanvasElement>(null);
  const stopFx = useRef<() => void>(() => {});
  // spell from mage to monster (or back); the screen shakes on impact
  const spell = (kind: SpellKind, from: "me" | "foe", self = false) => {
    const cv = fxRef.current, root = cv?.parentElement;
    if (!cv || !root) return;
    const box = root.getBoundingClientRect();
    cv.width = box.width; cv.height = box.height;
    const mid = (sel: string) => { const r = root.querySelector(sel)!.getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; };
    const me = mid(".bt-mage"), foePt = mid(".bt-enemy");
    stopFx.current();
    stopFx.current = castSpell(cv, kind, from === "me" ? me : foePt, self || from === "foe" ? me : foePt, () => {
      if (!self) root.animate([{ translate: "0 0" }, { translate: "-7px 3px" }, { translate: "6px -3px" }, { translate: "-3px 1px" }, { translate: "0 0" }], 260);
    });
  };
  useEffect(() => () => stopFx.current(), []);

  const busyRef = useRef(false);
  const setBusy = (v: boolean) => { busyRef.current = v; setBusyState(v); };
  const fid = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); }, []);
  useEffect(() => { const ts = timers.current; return () => ts.forEach(clearTimeout); }, []);

  const addFloat = useCallback((f: Omit<Float, "id">) => {
    const id = ++fid.current;
    setFloats((x) => [...x, { ...f, id }]);
    later(() => setFloats((x) => x.filter((y) => y.id !== id)), 1100);
  }, [later]);

  const show = useCallback((ev: Ev[]) => {
    for (const e of ev) {
      if (e.t === "hit") {
        if (e.blocked > 0 && e.n === 0) addFloat({ who: e.who, text: `บล็อก ${e.blocked}`, kind: "block" });
        else addFloat({ who: e.who, text: `-${e.n}`, kind: "dmg" });
      } else if (e.t === "shield") addFloat({ who: e.who, text: `+${e.n} เกราะ`, kind: "shield" });
      else if (e.t === "heal" && e.n > 0) addFloat({ who: e.who, text: `+${e.n}`, kind: "heal" });
      else if (e.t === "burn") addFloat({ who: "e", text: `ไฟ +${e.n}`, kind: "burn" });
      else if (e.t === "burnTick") addFloat({ who: "e", text: `-${e.n}`, kind: "burn" });
      else if (e.t === "status") addFloat({ who: "e", text: e.what === "freeze" ? "แช่แข็ง" : e.what === "weak" ? "อ่อนแรง" : e.what === "frozen" ? "ข้ามตา!" : "โกรธ!", kind: "info" });
    }
  }, [addFloat]);

  const send = useCallback(async (log: number[]) => {
    setPhase("sending");
    setError(null);
    try {
      const state = await gameFinish(run.run_id, log);
      track("game_finish", { stage: run.stage, cls, win: state.result?.win ? 1 : 0, score: state.result?.score ?? 0 });
      onDone(state);
    } catch (e) {
      setError(e instanceof Error ? e.message : "error");
      setPhase("error");
    }
  }, [run.run_id, run.stage, cls, onDone]);

  const finishSoon = useCallback((n: BState) => {
    later(() => send(n.log), n.outcome === "win" ? 1300 : 1100);
  }, [later, send]);

  function chooseBoon(pick: number) {
    setS(newBattle({ cls, stage: run.stage, seed: run.seed, levels, owned, pick }));
  }

  function onPlay(slot: number) {
    if (!s || busyRef.current || s.outcome !== "" || phase !== "play") return;
    const n = structuredClone(s);
    const id = n.hand[slot];
    const ev = play(n, slot);
    if (!ev) return;
    setS(n);
    setCast((c) => c + 1);
    setCastEl(CARDS[id].el ?? undefined);
    show(ev);
    setFxArt((f) => ({ id, key: (f?.key ?? 0) + 1, self: !CARDS[id].fx.some((x) => ["dmg", "burn", "weak", "freeze"].includes(x.op)) }));
    // cards that only protect or refill land on the mage
    spell(CARDS[id].el ?? "arcane", "me", !CARDS[id].fx.some((f) => ["dmg", "burn", "weak", "freeze"].includes(f.op)));
    if (ev.some((e) => e.t === "hit" && e.who === "e")) {
      setEnemy(n.outcome === "win" ? "defeat" : "hit");
      if (n.outcome !== "win") later(() => setEnemy("idle"), 420);
    }
    if (n.outcome !== "") finishSoon(n);
  }

  function onEnd() {
    if (!s || busyRef.current || s.outcome !== "" || phase !== "play") return;
    setBusy(true);
    const n = structuredClone(s);
    const ev = endTurn(n);
    setS(n);
    const it = ev.find((e) => e.t === "intent");
    setBanner(it && it.t === "intent" ? `${foe.name}: ${intentText(it.intent)}` : ev.some((e) => e.t === "status" && e.what === "frozen") ? `${foe.name} ถูกแช่แข็ง ข้ามตา` : null);
    if (ev.some((e) => e.t === "hit" && e.who === "p")) { setEnemy("attack"); later(() => spell(FOE_ART[run.stage]?.spell ?? "arcane", "foe"), 300); setHurt((h) => h + 1); } else if (ev.some((e) => e.t === "burnTick")) setEnemy("hit");
    later(() => show(ev), 260);
    later(() => { setEnemy(n.outcome === "win" ? "defeat" : "idle"); setBanner(null); setBusy(false); }, ENEMY_ACT_MS);
    if (n.outcome !== "") finishSoon(n);
  }

  // keyboard: 1-9 play a card, Enter ends the turn
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Enter") { e.preventDefault(); onEnd(); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= 9) onPlay(n - 1);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });

  // ---- boon pick (before the fight)
  if (!s) {
    return (
      <div className="game battle" role="dialog" aria-modal="true" aria-label="เลือกพร" data-ch={info.chapter} style={scene}>
        <div className="bt-top">
          <button className="bt-x" aria-label="ออกจากด่าน" onClick={onQuit}><X size={20} aria-hidden /></button>
          <div className="bt-title"><strong>ด่าน {run.stage} · {foe.name}</strong><span>เลือกพร 1 อย่างก่อนสู้</span></div>
        </div>
        <ul className="bt-boons">
          {offer.map((b, i) => (
            <li key={b}>
              <button className="bt-boon" onClick={() => chooseBoon(i)}>
                <img src={art(BOON_ART[BOONS[b].id] ?? "focus")} alt="" />
                <strong>{BOONS[b].name}</strong>
                <span>{BOONS[b].text}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="bt-foe-preview">
          <Enemy stage={run.stage} chapter={info.chapter} boss={info.boss} state="idle" />
          <p>ศัตรู {foe.hp} HP · ท่าที่วนซ้ำ: {foe.pattern.map((p) => intentText(p)).join(" → ")}</p>
        </div>
      </div>
    );
  }

  const it = nextIntent(s);
  const maxMana = RULES.mana + (s.turn === 1 ? s.mana1 : 0);
  const ended = s.outcome !== "";
  const res = ended ? resultOf(s) : null;
  const myTurn = !ended && !busy && phase === "play";

  return (
    <div className="game battle" role="dialog" aria-modal="true" aria-label={`ด่าน ${run.stage}`} data-ch={info.chapter} style={scene}>
      <div className="bt-top">
        <button className="bt-x" aria-label="ออกจากด่าน" onClick={() => setConfirmQuit(true)}><X size={20} aria-hidden /></button>
        <div className="bt-title"><strong>ด่าน {run.stage} · {foe.name}</strong><span>เทิร์น {Math.min(s.turn, RULES.turnCap)}/{RULES.turnCap}</span></div>
      </div>

      <div className="bt-foe">
        <div className="bt-intent" data-kind={s.eFreeze ? "freeze" : it[0]} aria-label={`ศัตรูจะ ${s.eFreeze ? "ข้ามตา" : intentText(it)}`}>
          {s.eFreeze ? <Snowflake size={20} aria-hidden /> : <IntentIcon kind={it[0]} />}
          <span>{s.eFreeze ? "แช่แข็ง ข้ามตา" : intentText(it)}</span>
        </div>
        <div className="bt-enemy" data-burn={s.eBurn > 0} data-freeze={s.eFreeze} data-weak={s.eWeak}><Enemy stage={run.stage} chapter={info.chapter} boss={info.boss} state={enemy} /></div>
        <div className="bt-hp" data-who="e" aria-label={`ศัตรู ${Math.max(0, s.eHp)} จาก ${s.eMax}`}>
          <span style={{ width: `${Math.max(0, (s.eHp / s.eMax) * 100)}%` }} />
          <b>{Math.max(0, s.eHp)}/{s.eMax}</b>
          {s.eShield > 0 && <em><Shield size={12} aria-hidden /> {s.eShield}</em>}
        </div>
        <div className="bt-status">
          {s.eBurn > 0 && <span data-k="burn"><Flame size={16} aria-hidden /><b>ติดไฟ {s.eBurn}</b><small>เสียเลือดต่อเทิร์น</small></span>}
          {s.eFreeze && <span data-k="freeze"><Snowflake size={16} aria-hidden /><b>แช่แข็ง</b><small>ข้ามตาถัดไป</small></span>}
          {s.eWeak && <span data-k="weak"><TrendingDown size={16} aria-hidden /><b>อ่อนแรง</b><small>โจมตีเบาลง</small></span>}
          {s.eStr > 0 && <span data-k="str"><Zap size={16} aria-hidden /><b>โกรธ +{s.eStr}</b><small>โจมตีแรงขึ้น</small></span>}
        </div>
        <div className="bt-floats" aria-hidden>{floats.filter((f) => f.who === "e").map((f) => <i key={f.id} data-kind={f.kind}>{f.text}</i>)}</div>
        {banner && <p className="bt-banner" role="status">{banner}</p>}
      </div>

      <div className="bt-me">
        <div className="bt-mage"><MageFigure cls={cls} cast={cast} hurt={hurt} power={castEl} /></div>
        <div className="bt-self">
          <div className="bt-status me">
            {BOONS.some((x) => x.id === s.boon) && <span data-k="boon"><img src={art(BOON_ART[s.boon] ?? "focus")} alt="" /><b>{BOONS.find((x) => x.id === s.boon)?.name}</b></span>}
            {s.shield > 0 && <span data-k="shield"><Shield size={16} aria-hidden /><b>เกราะ {s.shield}</b></span>}
          </div>
          <div className="bt-hp" data-who="p" aria-label={`พลังชีวิต ${s.hp} จาก ${s.maxHp}`}>
            <span style={{ width: `${Math.max(0, (s.hp / s.maxHp) * 100)}%` }} />
            <b>{Math.max(0, s.hp)}/{s.maxHp}</b>
            {s.shield > 0 && <em><Shield size={12} aria-hidden /> {s.shield}</em>}
          </div>
          <div className="bt-mana" aria-label={`มานา ${s.mana} จาก ${maxMana}`}>
            {Array.from({ length: Math.max(maxMana, s.mana) }, (_, i) => <i key={i} data-on={i < s.mana} />)}
            <b>{s.mana}/{maxMana}</b>
          </div>
        </div>
        <div className="bt-floats me" aria-hidden>{floats.filter((f) => f.who === "p").map((f) => <i key={f.id} data-kind={f.kind}>{f.text}</i>)}</div>
      </div>

      <div className="bt-hand" data-n={s.hand.length}>
        {s.hand.map((id, i) => (
          <SkillCard key={`${s.turn}-${i}-${id}`} id={id} level={levelOf(s.levels, id)} disabled={!myTurn || !canPlay(s, i)} onClick={() => onPlay(i)} />
        ))}
        {s.hand.length === 0 && !ended && <p className="bt-empty">ไม่มีการ์ดในมือ</p>}
      </div>

      <div className="bt-actions">
        <span className="bt-pile" aria-label={`กองจั่ว ${s.draw.length}`}>กองจั่ว {s.draw.length}</span>
        <button className="btn" onClick={onEnd} disabled={!myTurn}>จบเทิร์น</button>
        <span className="bt-pile" aria-label={`กองทิ้ง ${s.discard.length}`}>กองทิ้ง {s.discard.length}</span>
      </div>

      {fxArt && <img key={fxArt.key} className="bt-art" data-self={fxArt.self} src={art(fxArt.id)} alt="" aria-hidden onAnimationEnd={() => setFxArt(null)} />}
      <canvas ref={fxRef} className="bt-fx" aria-hidden />

      {ended && phase === "play" && res && (
        <div className="bt-end" role="status" data-win={res.win}>
          <strong>{res.win ? "ชนะ!" : s.outcome === "timeout" ? "หมดเวลา" : "พ่ายแพ้"}</strong>
        </div>
      )}

      {(phase === "sending" || phase === "error") && (
        <div className="bt-veil" role="status">
          {phase === "sending" ? <p>กำลังตรวจผลการต่อสู้…</p> : (
            <>
              <p role="alert">บันทึกผลไม่สำเร็จ</p>
              <p className="muted">{error}</p>
              <button className="btn" onClick={() => send(s.log)}>ส่งผลอีกครั้ง</button>
            </>
          )}
        </div>
      )}

      {confirmQuit && phase === "play" && (
        <div className="bt-veil" role="alertdialog" aria-label="ออกจากด่าน">
          <p><strong>ออกจากด่านนี้?</strong></p>
          <p className="muted">พลังเวทที่ใช้ไปแล้วจะไม่คืน และผลรอบนี้จะไม่ถูกบันทึก</p>
          <button className="btn" onClick={() => setConfirmQuit(false)}>สู้ต่อ</button>
          <button className="btn-line" onClick={onQuit}>ออก</button>
        </div>
      )}
    </div>
  );
}
