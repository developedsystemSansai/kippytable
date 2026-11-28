"use client";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { track } from "@/lib/analytics";
import { checkIn } from "@/lib/data";
import { THAI_WEEKDAYS_SHORT, thaiDateLong } from "@/lib/dates";
import { MILESTONES, MILESTONE_NAME, nextMilestone, streakStatus, weekCells } from "@/lib/streak";
import type { StreakState } from "@/lib/types";
import Flame from "./Flame";
import Mascot from "./Mascot";

type Props = { streak: StreakState; onChange: (s: StreakState) => void; onClose: () => void };

export default function StreakSheet({ streak, onChange, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ milestone: number | null } | null>(null);
  const dlg = useRef<HTMLDivElement>(null);

  // Dialog basics: move focus in, close on Escape.
  useEffect(() => {
    dlg.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  const status = streakStatus(streak);
  const week = weekCells(streak.today, streak.recent);
  const next = nextMilestone(streak.current);
  const flame = status === "done" ? "lit" : status === "broken" ? "out" : "ember";

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const s = await checkIn();
      track("streak_checkin", { streak: s.current });
      setFresh(s.newly ? { milestone: s.milestone ?? null } : null);
      onChange(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "error");
    } finally {
      setBusy(false);
    }
  }

  const headline =
    status === "done" ? "วันนี้เช็กอินแล้ว พรุ่งนี้มาต่อไฟนะ"
    : status === "alive" ? `เช็กอินวันนี้เพื่อต่อไฟเป็น ${streak.current + 1} วัน`
    : status === "broken" ? "ไฟดับแล้ว เริ่มจุดใหม่วันนี้ได้เลย"
    : "เช็กอินทุกวันเพื่อสะสมไฟให้ลุกต่อเนื่อง";

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div ref={dlg} tabIndex={-1} className="sheet streak-sheet" role="dialog" aria-modal="true" aria-label="เช็กอินรายวัน">
        <div className="streak-head">
          <h2>เช็กอินรายวัน</h2>
          <button className="icon-btn" aria-label="ปิด" onClick={onClose}><X size={20} aria-hidden /></button>
        </div>

        <div className="streak-hero">
          <Flame state={flame} />
          <p className="streak-num" key={streak.current}>{streak.current}</p>
          <p className="muted">วันติดต่อกัน</p>
        </div>

        {fresh?.milestone ? (
          <p className="streak-win" role="status">
            <Mascot pose="cheer" size={44} />
            <span><strong>ครบ {fresh.milestone} วันติดต่อกัน</strong><span className="muted">{MILESTONE_NAME[fresh.milestone]}</span></span>
          </p>
        ) : (
          <p className="streak-msg" role="status">{headline}</p>
        )}

        <ol className="week" aria-label="สัปดาห์นี้">
          {week.map((c) => (
            <li key={c.date} data-checked={c.checked} data-today={c.today} data-future={c.future}
              aria-label={`${thaiDateLong(c.date)} ${c.checked ? "เช็กอินแล้ว" : c.today ? "ยังไม่ได้เช็กอิน" : c.future ? "ยังไม่ถึงวัน" : "ไม่ได้เช็กอิน"}`}>
              <span className="wk-d" aria-hidden>{THAI_WEEKDAYS_SHORT[c.dow]}</span>
              <span className="wk-track" data-run={c.run} aria-hidden>
                <span className="wk-dot" data-fresh={fresh !== null && c.today}>
                  {c.checked ? <Check size={17} strokeWidth={3} /> : c.day}
                </span>
              </span>
            </li>
          ))}
        </ol>

        <button className={status === "done" ? "btn quiet" : "btn"} onClick={go} disabled={busy || status === "done"}>
          {status === "done" ? <><Check size={18} strokeWidth={2.5} aria-hidden />&nbsp;เช็กอินวันนี้แล้ว</> : busy ? "กำลังเช็กอิน…" : "เช็กอินวันนี้"}
        </button>
        {error && <p className="error" role="alert">เช็กอินไม่สำเร็จ ลองอีกครั้ง ({error})</p>}

        <div className="goals-wrap">
          <ul className="goals" aria-label="เป้าหมายไฟ (วัน)">
            {MILESTONES.slice(0, 6).map((m) => (
              <li key={m} data-done={streak.best >= m} data-next={m === next}
                aria-label={`${m} วัน ${MILESTONE_NAME[m]} ${streak.best >= m ? "ทำได้แล้ว" : ""}`}>
                <span className="goal-dot">{m}</span>
              </li>
            ))}
          </ul>
          <p className="hint">{next ? `เป้าหมายถัดไป ${next} วัน (${MILESTONE_NAME[next]}) · อีก ${next - streak.current} วัน` : "ครบทุกเป้าหมายแล้ว"}</p>
        </div>

        <dl className="streak-stats">
          <div><dt>ติดต่อกันสูงสุด</dt><dd>{streak.best} วัน</dd></div>
          <div><dt>เช็กอินทั้งหมด</dt><dd>{streak.total} วัน</dd></div>
        </dl>
        <p className="hint">เช็กอินแล้วได้เล่นเกมนักเวทย์เพิ่ม 2 ครั้งในวันนั้น</p>
      </div>
    </>
  );
}
