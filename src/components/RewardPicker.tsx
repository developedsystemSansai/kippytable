"use client";
import { useState } from "react";
import { gamePick } from "@/lib/data";
import { RULES } from "@/lib/mage";
import type { GameState } from "@/lib/types";
import SkillCard from "./SkillCard";

/** Choose 1 of the offered cards for the collection (or skip for coins). */
export default function RewardPicker({ runId, offer, onState }: { runId: string; offer: string[]; onState: (s: GameState) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function pick(i: number) {
    setBusy(true);
    setError(null);
    try {
      const s = await gamePick(runId, i);
      setDone(i === -1 ? "skip" : offer[i]);
      onState(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "error");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="hint" role="status">{done === "skip" ? `รับผลึกเวท +${RULES.skipCoins} แล้ว` : "เพิ่มการ์ดเข้าสำรับแล้ว ใช้ได้ตั้งแต่การต่อสู้ครั้งหน้า"}</p>;
  return (
    <div className="g-reward">
      <p><strong>เลือกการ์ดใหม่ 1 ใบเข้าสำรับ</strong></p>
      <div className="g-reward-row">
        {offer.map((id, i) => <SkillCard key={id} id={id} size="lg" disabled={busy} onClick={() => pick(i)} />)}
      </div>
      <button className="btn-line" disabled={busy} onClick={() => pick(-1)}>ข้าม (รับผลึกเวท +{RULES.skipCoins})</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
