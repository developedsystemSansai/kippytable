"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Heart, X } from "lucide-react";
import { gameFinish } from "@/lib/data";
import { track } from "@/lib/analytics";
import { ELEMENT_NAME, ENEMY_NAMES, classCfg, makeWaves, stageCfg, waveLimitMs, waveScore, type Element, type MageClass } from "@/lib/mage";
import type { GameRun, GameState } from "@/lib/types";
import Enemy from "./Enemy";
import MageFigure from "./MageFigure";
import { Rune } from "./runes";

type Phase = "ready" | "wave" | "gap" | "sending" | "error";
const READY_MS = 1100;
const GAP_MS = 520;

type Props = { run: GameRun; cls: MageClass; onQuit: () => void; onDone: (s: GameState) => void };

export default function MageBattle({ run, cls, onQuit, onDone }: Props) {
  const cfg = useMemo(() => stageCfg(run.stage), [run.stage]);
  const cc = useMemo(() => classCfg(cls), [cls]);
  const waves = useMemo(() => makeWaves(run.seed, run.stage), [run.seed, run.stage]);
  const limit = waveLimitMs(run.stage, cls);

  const [phase, setPhase] = useState<Phase>("ready");
  const [w, setW] = useState(0);
  const [idx, setIdx] = useState(0);
  const [hearts, setHearts] = useState(cc.hearts);
  const [score, setScore] = useState(0);
  const [cast, setCast] = useState(0);
  const [hurt, setHurt] = useState(0);
  const [enemy, setEnemy] = useState<"idle" | "hit" | "attack" | "defeat">("idle");
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reactions = useRef<number[]>([]);
  const heartsRef = useRef(cc.hearts);
  const chain = useRef(0);
  const t0 = useRef(0);
  const barRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<Phase>("ready");
  const wRef = useRef(0);
  const idxRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); }, []);

  const setPh = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  const send = useCallback(async () => {
    setPh("sending");
    setError(null);
    try {
      const state = await gameFinish(run.run_id, reactions.current);
      track("game_finish", { stage: run.stage, cls, passed: state.result?.passed ? 1 : 0, score: state.result?.score ?? 0 });
      onDone(state);
    } catch (e) {
      setError(e instanceof Error ? e.message : "error");
      setPh("error");
    }
  }, [run.run_id, run.stage, cls, onDone]);

  const startWave = useCallback((n: number) => {
    wRef.current = n; idxRef.current = 0;
    setW(n); setIdx(0); setEnemy("idle");
    t0.current = performance.now();
    setPh("wave");
  }, []);

  const endWave = useCallback((failedStage: boolean) => {
    setPh("gap");
    if (failedStage) { setEnemy("attack"); later(send, 900); return; }
    const next = wRef.current + 1;
    if (next >= cfg.waves) { setEnemy("defeat"); later(send, 800); return; }
    later(() => startWave(next), GAP_MS);
  }, [cfg.waves, later, send, startWave]);

  const miss = useCallback(() => {
    reactions.current.push(-1);
    heartsRef.current -= 1;
    chain.current = 0;
    setHearts(heartsRef.current);
    setHurt((h) => h + 1);
    setEnemy("attack");
    endWave(heartsRef.current <= 0);
  }, [endWave]);

  const clear = useCallback(() => {
    const ms = Math.round(performance.now() - t0.current);
    reactions.current.push(ms);
    chain.current += 1;
    if (cc.heal && chain.current % 4 === 0 && heartsRef.current < cc.hearts) {
      heartsRef.current += 1;
      setHearts(heartsRef.current);
    }
    setScore((s) => s + waveScore(run.stage, cls, ms));
    setCast((c) => c + 1);
    setEnemy("hit");
    endWave(false);
  }, [cc.heal, cc.hearts, cls, endWave, run.stage]);

  const press = useCallback((e: Element) => {
    if (phaseRef.current !== "wave") return;
    const seq = waves[wRef.current];
    if (e !== seq[idxRef.current]) { miss(); return; }
    idxRef.current += 1;
    setIdx(idxRef.current);
    if (idxRef.current >= seq.length) clear();
  }, [waves, miss, clear]);

  // intro, then the first wave
  useEffect(() => {
    later(() => startWave(0), READY_MS);
    const ts = timers.current;
    return () => { ts.forEach(clearTimeout); };
  }, [later, startWave]);

  // wave clock: drives the bar and calls a miss when time runs out
  useEffect(() => {
    if (phase !== "wave") return;
    let raf = 0;
    const tick = () => {
      const used = performance.now() - t0.current;
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.max(0, 1 - used / limit)})`;
      if (used >= limit) { miss(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, w, limit, miss]);

  // keyboard: 1..5 press the rune buttons
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const n = Number(ev.key);
      if (n >= 1 && n <= cfg.elems.length) press(cfg.elems[n - 1]);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [cfg.elems, press]);

  const seq = waves[Math.min(w, waves.length - 1)];
  const active = phase === "wave";

  return (
    <div className="game battle" role="dialog" aria-modal="true" aria-label={`ด่าน ${run.stage}`} data-ch={cfg.chapter}>
      <div className="bt-top">
        <button className="bt-x" aria-label="ออกจากด่าน" onClick={() => setConfirmQuit(true)}><X size={20} aria-hidden /></button>
        <div className="bt-title"><strong>ด่าน {run.stage}</strong><span>{ENEMY_NAMES[run.stage - 1]}</span></div>
        <div className="bt-hearts" aria-label={`หัวใจ ${hearts}`}>
          {Array.from({ length: cc.hearts }, (_, i) => <Heart key={i} size={18} data-on={i < hearts} fill={i < hearts ? "currentColor" : "none"} aria-hidden />)}
        </div>
      </div>

      <div className="bt-stats">
        <span>คลื่น {Math.min(w + 1, cfg.waves)}/{cfg.waves}</span>
        <span className="bt-score">{score.toLocaleString("th-TH")}</span>
      </div>

      <div className="bt-enemy">
        <Enemy chapter={cfg.chapter} boss={cfg.boss} state={enemy} />
      </div>

      <div className="bt-seq" aria-live="polite">
        {phase === "ready" ? (
          <p className="bt-ready">เตรียมตัว…</p>
        ) : (
          <>
            <ol className="bt-runes" aria-label="คาถาที่ต้องร่าย">
              {seq.map((e, i) => (
                <li key={`${w}-${i}`} data-state={i < idx ? "done" : i === idx && active ? "now" : "todo"}>
                  {i < idx ? <Check size={22} strokeWidth={3} aria-hidden /> : <Rune e={e} size={26} />}
                  <span className="sr">{ELEMENT_NAME[e]}</span>
                </li>
              ))}
            </ol>
            <div className="bt-bar" aria-hidden><span ref={barRef} /></div>
          </>
        )}
      </div>

      <div className="bt-mage"><MageFigure cls={cls} cast={cast} hurt={hurt} /></div>

      <div className="bt-pad" style={{ gridTemplateColumns: `repeat(${cfg.elems.length}, 1fr)` }}>
        {cfg.elems.map((e, i) => (
          <button key={e} className="bt-rune" disabled={!active}
            aria-label={`${ELEMENT_NAME[e]} (กด ${i + 1})`}
            onPointerDown={(ev) => { ev.preventDefault(); press(e); }}
            onClick={(ev) => { if (ev.detail === 0) press(e); }}>
            <Rune e={e} size={30} />
            <span>{ELEMENT_NAME[e]}</span>
          </button>
        ))}
      </div>

      {(phase === "sending" || phase === "error") && (
        <div className="bt-veil" role="status">
          {phase === "sending" ? <p>กำลังบันทึกผล…</p> : (
            <>
              <p role="alert">บันทึกผลไม่สำเร็จ</p>
              <p className="muted">{error}</p>
              <button className="btn" onClick={send}>ส่งผลอีกครั้ง</button>
            </>
          )}
        </div>
      )}

      {confirmQuit && phase !== "sending" && phase !== "error" && (
        <div className="bt-veil" role="alertdialog" aria-label="ออกจากด่าน">
          <p><strong>ออกจากด่านนี้?</strong></p>
          <p className="muted">พลังเวทที่ใช้ไปแล้วจะไม่คืน และผลรอบนี้จะไม่ถูกบันทึก (เวลายังเดินอยู่)</p>
          <button className="btn" onClick={() => setConfirmQuit(false)}>เล่นต่อ</button>
          <button className="btn-line" onClick={onQuit}>ออก</button>
        </div>
      )}
    </div>
  );
}
