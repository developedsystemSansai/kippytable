"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crown, Gem, Gift, Lock, Star, Wrench, X } from "lucide-react";
import { gameStart, getGameState, gameAdminEnergy } from "@/lib/data";
import { track } from "@/lib/analytics";
import {
  CHAPTERS, CLASSES, CLASS_INFO, ELEMENTS, ENEMIES, LEVEL_TITLES, STAGE_COUNT, classLevel, deckFor, intentText, nextLevelXp, stageInfo,
  type MageClass,
} from "@/lib/mage";
import type { GameRun, GameState } from "@/lib/types";
import Mascot from "./Mascot";
import MageBattle from "./MageBattle";
import MageFigure from "./MageFigure";
import RewardPicker from "./RewardPicker";
import { Rune } from "./runes";
import Workshop from "./Workshop";

const CLASS_KEY = "kippy_mage_class";
const isClass = (v: unknown): v is MageClass => typeof v === "string" && (ELEMENTS as readonly string[]).includes(v);

function savedClass(): MageClass {
  try {
    const v = localStorage.getItem(CLASS_KEY);
    if (isClass(v)) return v;
  } catch { /* storage blocked */ }
  return "fire";
}

type Sheet = { kind: "pick"; stage: number } | { kind: "workshop" } | { kind: "result"; s: GameState } | { kind: "reward"; reward: NonNullable<GameState["reward"]> } | null;

export default function GameTab({ onTarot }: { onTarot: () => void }) {
  const [st, setSt] = useState<GameState | null | undefined>(undefined); // undefined = loading, null = not set up on the server
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cls, setCls] = useState<MageClass>("fire");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [battle, setBattle] = useState<{ run: GameRun; cls: MageClass } | null>(null);
  const triedClass = useRef(false);

  const load = useCallback(() => {
    setLoadError(null);
    getGameState().then(setSt).catch((e) => setLoadError(e instanceof Error ? e.message : "error"));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (triedClass.current) return;
    triedClass.current = true;
    setCls(savedClass());
  }, []);

  function pickClass(c: MageClass) {
    setCls(c);
    try { localStorage.setItem(CLASS_KEY, c); } catch { /* ignore */ }
  }

  async function start(stage: number) {
    setStarting(true);
    setStartError(null);
    try {
      const run = await gameStart(cls, stage);
      track("game_start", { stage, cls });
      setSt(run.state);
      setSheet(null);
      setBattle({ run, cls });
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "error");
    } finally {
      setStarting(false);
    }
  }

  const onDone = useCallback((s: GameState) => {
    setSt(s);
    setBattle(null);
    setSheet({ kind: "result", s });
  }, []);

  if (battle && st) {
    // portal: the tab view animates with a transform, which would make `position: fixed` relative to it
    return createPortal(
      <MageBattle run={battle.run} cls={battle.cls} levels={st.cards} owned={st.owned} onQuit={() => { setBattle(null); load(); }} onDone={onDone} />,
      document.body,
    );
  }

  if (loadError) {
    return (
      <section className="game-empty">
        <Mascot pose="think" size={110} />
        <p role="alert"><strong>เปิดเกมไม่สำเร็จ</strong></p>
        <p className="muted">{loadError}</p>
        <button className="btn" onClick={load}>ลองอีกครั้ง</button>
      </section>
    );
  }
  if (st === undefined) return <section className="game-empty"><Mascot pose="run" size={96} /><p className="muted">กำลังเปิดเกม…</p></section>;
  if (st === null) {
    return (
      <section className="game-empty">
        <Mascot pose="sleep" size={110} />
        <p><strong>เกมยังไม่เปิดให้เล่น</strong></p>
        <p className="muted">ผู้ดูแลระบบยังไม่ได้เปิดใช้งานฟีเจอร์นี้</p>
      </section>
    );
  }

  const stars = new Map(st.stages.map((s) => [s.stage, s]));
  const classStat = (c: MageClass) => st.classes.find((x) => x.class === c);
  const cleared = st.profile.cleared;
  const energy = st.energy;
  const lv = classLevel(classStat(cls)?.xp ?? 0);
  const close = () => setSheet(null);

  return (
    <section className="game-tab game">
      <div className="g-hero">
        <div className="g-hero-fig"><MageFigure cls={cls} /></div>
        <div className="g-hero-info">
          <p className="g-kicker">{CLASS_INFO[cls].name} · {LEVEL_TITLES[lv - 1]}</p>
          <p className="g-total">{st.profile.total_score.toLocaleString("th-TH")}</p>
          <p className="g-sub">แต้มสะสม · ดาว {st.profile.stars}/{STAGE_COUNT * 3}</p>
          <p className="g-sub"><Gem size={13} aria-hidden /> {st.profile.coins.toLocaleString("th-TH")} ผลึกเวท</p>
        </div>
      </div>

      {st.reward && (
        <button className="g-pending" onClick={() => st.reward && setSheet({ kind: "reward", reward: st.reward })}>
          <Gift size={20} aria-hidden /> <span><strong>มีการ์ดรางวัลรอรับ</strong><small>จากด่าน {st.reward.stage}</small></span>
        </button>
      )}

      <div className="g-energy">
        <div>
          <strong>พลังเวทวันนี้</strong>
          <span className="orbs" aria-label={`เหลือ ${energy.left} จาก ${energy.allowance}`}>
            {Array.from({ length: Math.min(energy.left, 10) || 1 }, (_, i) => <i key={i} data-on={energy.left > 0} />)}
          </span>
        </div>
        <p className="hint">
          {energy.left === 0 ? "หมดแล้ว กลับมาใหม่พรุ่งนี้" : `เหลือ ${energy.left} ครั้ง · 1 ด่านใช้ 1 ครั้ง`}
          {!energy.bonus && " · เช็กอินรายวันรับเพิ่ม 2 ครั้ง"}
        </p>
        {energy.admin && <button className="btn-line" onClick={() => gameAdminEnergy().then(load).catch((e) => alert(e.message))}>เพิ่มพลังเวทวันนี้ +5 (แอดมิน)</button>}
        {!energy.tarot && <button className="btn g-tarot" onClick={onTarot}>เปิดไพ่ทาโร่วันนี้ รับพลังเวท +2</button>}
        <button className="btn-line" onClick={() => setSheet({ kind: "workshop" })}><Wrench size={16} aria-hidden /> ห้องฝึกสกิล · อัปเกรดการ์ด</button>
      </div>

      {CHAPTERS.map((ch) => (
        <div key={ch.id} className="g-chapter">
          <h2>บท {ch.id} · {ch.name}</h2>
          <p className="muted">{ch.blurb}</p>
          <ol className="g-stages">
            {Array.from({ length: 5 }, (_, i) => (ch.id - 1) * 5 + i + 1).map((n) => {
              const c = stageInfo(n);
              const b = stars.get(n);
              const locked = n > cleared + 1;
              return (
                <li key={n}>
                  <button className="g-node" data-done={!!b} data-next={n === cleared + 1} data-boss={c.boss} disabled={locked}
                    aria-label={`ด่าน ${n} ${ENEMIES[n - 1].name}${locked ? " ยังไม่เปิด" : b ? ` ${b.stars} ดาว` : ""}`}
                    onClick={() => { setStartError(null); setSheet({ kind: "pick", stage: n }); }}>
                    {locked ? <Lock size={18} aria-hidden /> : c.boss ? <Crown size={22} aria-hidden /> : <span>{n}</span>}
                  </button>
                  <span className="g-stars" aria-hidden>
                    {[1, 2, 3].map((k) => <Star key={k} size={11} data-on={!!b && b.stars >= k} fill={b && b.stars >= k ? "currentColor" : "none"} />)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}

      <div className="g-stats">
        <h2>สถิติ</h2>
        <dl className="g-numbers">
          <div><dt>ผ่านด่านสูงสุด</dt><dd>{cleared}/{STAGE_COUNT}</dd></div>
          <div><dt>รอบที่เล่น</dt><dd>{st.profile.runs}</dd></div>
          <div><dt>รอบที่ดีที่สุด</dt><dd>{st.profile.best_run.toLocaleString("th-TH")}</dd></div>
        </dl>
        <ul className="g-classes">
          {ELEMENTS.map((c) => {
            const s = classStat(c);
            const xp = s?.xp ?? 0;
            const level = classLevel(xp);
            const nx = nextLevelXp(xp);
            const from = (level - 1) * (level - 1) * 400;
            return (
              <li key={c}>
                <span className="g-badge" data-cls={c}><Rune e={c} size={20} /></span>
                <div>
                  <p><strong>{CLASS_INFO[c].name}</strong> <span className="muted">Lv.{level} {LEVEL_TITLES[level - 1]}</span></p>
                  <div className="g-xp" aria-hidden><span style={{ width: `${nx ? Math.min(100, ((xp - from) / (nx - from)) * 100) : 100}%` }} /></div>
                  <p className="hint">{xp.toLocaleString("th-TH")} xp{nx ? ` · ถึง Lv.${level + 1} ที่ ${nx.toLocaleString("th-TH")}` : " · สูงสุด"} · ผ่าน {s?.clears ?? 0} ด่าน</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {sheet && createPortal(
        <>
          <div className="backdrop" onClick={close} />
          <div className="sheet game" role="dialog" aria-modal="true" aria-label="เกม">
            {sheet.kind === "pick" && (
              <PrePick stage={sheet.stage} cls={cls} onClass={pickClass} energyLeft={energy.left} starting={starting} error={startError}
                st={st} onStart={() => start(sheet.stage)} onClose={close} />
            )}
            {sheet.kind === "workshop" && <Workshop st={st} cls={cls} onState={setSt} onClose={close} />}
            {sheet.kind === "result" && sheet.s.result && (
              <ResultView s={sheet.s} onState={setSt} onClose={close}
                onNext={(stage) => { setStartError(null); setSheet({ kind: "pick", stage }); }} />
            )}
            {sheet.kind === "reward" && (
              <>
                <div className="streak-head"><h2>การ์ดรางวัลจากด่าน {sheet.reward.stage}</h2><button className="icon-btn" aria-label="ปิด" onClick={close}><X size={20} aria-hidden /></button></div>
                <RewardPicker runId={sheet.reward.run_id} offer={sheet.reward.offer} onState={setSt} />
                <button className="btn-line" onClick={close}>ปิด</button>
              </>
            )}
          </div>
        </>,
        document.body,
      )}
    </section>
  );
}

function PrePick({ stage, cls, onClass, energyLeft, starting, error, st, onStart, onClose }: {
  stage: number; cls: MageClass; onClass: (c: MageClass) => void; energyLeft: number; starting: boolean; error: string | null;
  st: GameState; onStart: () => void; onClose: () => void;
}) {
  const foe = ENEMIES[stage - 1];
  const info = stageInfo(stage);
  const deckSize = deckFor(cls, st.owned).length;
  return (
    <>
      <div className="streak-head">
        <h2>ด่าน {stage} · {foe.name}{info.boss ? " (บอส)" : ""}</h2>
        <button className="icon-btn" aria-label="ปิด" onClick={onClose}><X size={20} aria-hidden /></button>
      </div>
      <p className="muted">ศัตรู {foe.hp} HP · ท่าที่วนซ้ำ: {foe.pattern.map((p) => intentText(p)).join(" → ")}</p>
      <p className="g-how">สู้ด้วยการ์ดสกิล มานา 3 ต่อเทิร์น ดูท่าของศัตรูก่อนแล้วเลือกว่าจะรุกหรือรับ ก่อนเริ่มได้เลือกพร 1 ใน 3</p>
      <div role="radiogroup" aria-label="เลือกอาชีพ" className="g-pick">
        {ELEMENTS.map((e) => {
          const lv = classLevel(st.classes.find((x) => x.class === e)?.xp ?? 0);
          return (
            <button key={e} role="radio" aria-checked={cls === e} data-on={cls === e} className="g-pick-btn" onClick={() => onClass(e)}>
              <span className="g-badge" data-cls={e}><Rune e={e} size={22} /></span>
              <span>{CLASS_INFO[e].name.replace("นักเวทย์", "").replace("จอมเวทย์", "")}</span>
              <small>Lv.{lv}</small>
            </button>
          );
        })}
      </div>
      <p className="g-perk"><strong>{CLASS_INFO[cls].name}</strong> · {CLASS_INFO[cls].perk} · HP {CLASSES[cls].hp} · สำรับ {deckSize} ใบ</p>
      <button className="btn" onClick={onStart} disabled={starting || energyLeft <= 0}>
        {energyLeft <= 0 ? "พลังเวทหมดแล้ว" : starting ? "กำลังเข้าด่าน…" : "เริ่มต่อสู้ (ใช้พลังเวท 1)"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

function ResultView({ s, onState, onClose, onNext }: { s: GameState; onState: (s: GameState) => void; onClose: () => void; onNext: (stage: number) => void }) {
  const r = s.result!;
  const [cur, setCur] = useState(s);
  const [offered] = useState(s.reward && s.reward.run_id === r.run_id ? s.reward : null); // kept so the picker can show its confirmation
  const pending = !!cur.reward && cur.reward.run_id === r.run_id;
  const canNext = r.win && r.stage < STAGE_COUNT && cur.energy.left > 0 && !pending;
  return (
    <>
      <div className="streak-head">
        <h2>{r.win ? "ผ่านด่าน!" : r.outcome === "timeout" ? "หมดเวลา" : "พ่ายแพ้"}</h2>
        <button className="icon-btn" aria-label="ปิด" onClick={onClose}><X size={20} aria-hidden /></button>
      </div>
      <div className="g-res">
        <Mascot pose={r.win ? "cheer" : "think"} size={84} />
        <div className="g-res-stars" aria-label={`${r.stars} ดาว`}>
          {[1, 2, 3].map((k) => <Star key={k} size={32} data-on={r.stars >= k} fill={r.stars >= k ? "currentColor" : "none"} style={{ animationDelay: `${k * 140}ms` }} />)}
        </div>
        <p className="g-res-score">{r.score.toLocaleString("th-TH")}</p>
        <p className="muted">
          {r.win ? `เหลือ HP ${r.hp}/${r.maxhp} · ${r.turns} เทิร์น` : "ครั้งหน้าเอาใหม่ อัปเกรดการ์ดที่ห้องฝึกสกิลแล้วกลับมาสู้"}
          {r.new_best && r.win && " · สถิติใหม่ของด่านนี้"}
        </p>
        <p className="g-gain"><Gem size={16} aria-hidden /> +{r.coins} ผลึกเวท</p>
      </div>
      {offered && <RewardPicker runId={offered.run_id} offer={offered.offer} onState={(n) => { setCur(n); onState(n); }} />}
      {canNext && <button className="btn" onClick={() => onNext(r.stage + 1)}>ด่านถัดไป</button>}
      {!pending && !canNext && cur.energy.left > 0 && <button className="btn" onClick={() => onNext(r.stage)}>{r.win ? "เล่นด่านนี้ซ้ำ" : "ลองอีกครั้ง"}</button>}
      <button className="btn-line" onClick={onClose}>กลับแผนที่</button>
    </>
  );
}
