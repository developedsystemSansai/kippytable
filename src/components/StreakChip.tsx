"use client";
import { Flame } from "lucide-react";
import type { StreakState } from "@/lib/types";

/** Top-bar button: flame + streak length. Filled once today's check-in is done, with a dot while it is still open. */
export default function StreakChip({ streak, onOpen }: { streak: StreakState; onOpen: () => void }) {
  const lit = streak.checked_today;
  return (
    <button type="button" className="streak-chip" data-lit={lit} onClick={onOpen}
      aria-label={`ไฟติดต่อกัน ${streak.current} วัน ${lit ? "เช็กอินวันนี้แล้ว" : "ยังไม่ได้เช็กอินวันนี้"}`}>
      <Flame size={18} strokeWidth={1.9} aria-hidden />
      <span>{streak.current}</span>
      {!lit && <i className="dot" aria-hidden />}
    </button>
  );
}
