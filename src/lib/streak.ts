// Pure helpers for the check-in streak (no imports, so they can be unit-tested with plain Node).
// All dates are "YYYY-MM-DD" strings in Thai time; `today` always comes from the server.
import type { StreakState } from "./types";

/** Show the check-in sheet by itself the first time the app opens each day (until the person checks in). */
export const STREAK_AUTO_PROMPT = true;

export const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365] as const;

export const MILESTONE_NAME: Record<number, string> = {
  3: "จุดไฟติด",
  7: "ครบสัปดาห์",
  14: "สองสัปดาห์",
  30: "ครบเดือน",
  60: "สองเดือน",
  100: "ร้อยวัน",
  200: "สองร้อยวัน",
  365: "ครบปี",
};

/** The next goal above `n` consecutive days, or null once every goal is passed. */
export function nextMilestone(n: number): number | null {
  return MILESTONES.find((m) => m > n) ?? null;
}

export type StreakStatus = "first" | "alive" | "broken" | "done";

export function streakStatus(s: Pick<StreakState, "checked_today" | "current" | "best" | "total">): StreakStatus {
  if (s.checked_today) return "done";
  if (s.current > 0) return "alive";
  return s.total > 0 || s.best > 0 ? "broken" : "first";
}

function parse(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}
function format(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
const DAY = 86_400_000;

export type WeekCell = {
  date: string;
  dow: number; // 0 = Sunday
  day: number; // day of month
  checked: boolean;
  today: boolean;
  future: boolean;
  /** Position inside a run of consecutive checked days in this week (draws the connecting band). */
  run: "none" | "solo" | "start" | "mid" | "end";
};

/** The Sunday-to-Saturday week containing `today`. */
export function weekCells(today: string, checkedDates: string[]): WeekCell[] {
  const checked = new Set(checkedDates);
  const t = parse(today);
  const start = t - new Date(t).getUTCDay() * DAY;
  const cells: WeekCell[] = [];
  for (let i = 0; i < 7; i++) {
    const date = format(start + i * DAY);
    cells.push({ date, dow: i, day: Number(date.slice(8)), checked: checked.has(date), today: date === today, future: date > today, run: "none" });
  }
  cells.forEach((c, i) => {
    if (!c.checked) return;
    const prev = i > 0 && cells[i - 1].checked;
    const next = i < 6 && cells[i + 1].checked;
    c.run = prev && next ? "mid" : next ? "start" : prev ? "end" : "solo";
  });
  return cells;
}

const PROMPT_KEY = "kippy_streak_prompt";

/** True the first time it is asked on a given Thai date (remembered on this device). */
export function takePromptSlot(today: string): boolean {
  try {
    if (localStorage.getItem(PROMPT_KEY) === today) return false;
    localStorage.setItem(PROMPT_KEY, today);
  } catch {
    /* storage blocked (some in-app browsers): showing it again is harmless */
  }
  return true;
}
