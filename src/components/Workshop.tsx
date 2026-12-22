"use client";
import { useState } from "react";
import { Gem, Lock, X } from "lucide-react";
import { gameUpgrade } from "@/lib/data";
import { CARDS, CLASS_INFO, MAX_LEVEL, deckFor, levelOf, rewardPool, upgradeCost, type MageClass } from "@/lib/mage";
import type { GameState } from "@/lib/types";
import SkillCard from "./SkillCard";

/** Skill workshop: spend crystals to raise card levels (Lv.1-3) for the chosen class's deck. */
export default function Workshop({ st, cls, onState, onClose }: { st: GameState; cls: MageClass; onState: (s: GameState) => void; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deck = deckFor(cls, st.owned);
  const unique = [...new Set(deck)];
  const count = (id: string) => deck.filter((x) => x === id).length;
  const locked = rewardPool(cls).filter((c) => !st.owned.includes(c));

  async function up(id: string) {
    setBusy(id);
    setError(null);
    try { onState(await gameUpgrade(id)); } catch (e) { setError(e instanceof Error ? e.message : "error"); } finally { setBusy(null); }
  }

  return (
    <>
      <div className="streak-head">
        <h2>ห้องฝึกสกิล · {CLASS_INFO[cls].name}</h2>
        <button className="icon-btn" aria-label="ปิด" onClick={onClose}><X size={20} aria-hidden /></button>
      </div>
      <p className="g-coins"><Gem size={18} aria-hidden /> <strong>{st.profile.coins.toLocaleString("th-TH")}</strong> ผลึกเวท <span className="muted">ได้จากการต่อสู้ ชนะได้มากกว่า</span></p>
      <ul className="g-ws">
        {unique.map((id) => {
          const lv = levelOf(st.cards, id);
          const cost = upgradeCost(lv);
          return (
            <li key={id}>
              <SkillCard id={id} level={lv} size="sm" />
              <div>
                <p><strong>{CARDS[id].name}</strong> <span className="muted">×{count(id)} ในสำรับ · Lv.{lv}/{MAX_LEVEL}</span></p>
                {cost === null
                  ? <p className="hint">เลเวลสูงสุดแล้ว</p>
                  : <button className="btn-line" disabled={busy !== null || st.profile.coins < cost} onClick={() => up(id)}>
                      {busy === id ? "กำลังอัปเกรด…" : `อัปเป็น Lv.${lv + 1} · ${cost} ผลึก`}
                    </button>}
              </div>
            </li>
          );
        })}
      </ul>
      {locked.length > 0 && (
        <p className="hint"><Lock size={13} aria-hidden /> ยังมีการ์ดที่ปลดล็อกไม่ได้อีก {locked.length} ใบ ได้จากรางวัลหลังชนะด่าน</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
