"use client";
import { useEffect, useState } from "react";
import { getMe, getStreak } from "@/lib/data";
import { startLineLogin } from "@/lib/supabase";
import type { Me, StreakState } from "@/lib/types";
import { STREAK_AUTO_PROMPT, takePromptSlot } from "@/lib/streak";
import Logo from "./Logo";
import Mascot from "./Mascot";
import KIcon from "./KIcon";
import type { IconName } from "@/lib/art";
import ScheduleTab from "./ScheduleTab";
import GroupsTab from "./GroupsTab";
import IncomeTab from "./IncomeTab";
import MeTab from "./MeTab";
import FortuneTab from "./FortuneTab";
import { preloadFortuneArt } from "./FortuneLoader";
import ThemeToggle from "./ThemeToggle";
import StreakChip from "./StreakChip";
import StreakSheet from "./StreakSheet";

type TabId = "schedule" | "groups" | "income" | "fortune" | "me";
const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "schedule", label: "ตารางเวร", icon: "calendar-clock" },
  { id: "groups", label: "กลุ่ม", icon: "group" },
  { id: "income", label: "รายได้", icon: "wallet" },
  { id: "fortune", label: "ดวง", icon: "star" },
  { id: "me", label: "ฉัน", icon: "profile" },
];

const TAB_IDS = TABS.map((t) => t.id);
const isTab = (v: string | null): v is TabId => !!v && (TAB_IDS as string[]).includes(v);

export default function AppShell() {
  const [tab, setTab] = useState<TabId>("schedule");
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [streak, setStreak] = useState<StreakState | null>(null);
  const [streakOpen, setStreakOpen] = useState(false);

  // Rich-menu buttons open /?tab=income etc.: honour it once on load.
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("tab");
    if (isTab(t)) setTab(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(preloadFortuneArt, 4000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const user = await getMe(); // throws "not_logged_in" when there is no Supabase session
        if (!cancelled) setMe(user);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "error";
        if (msg === "not_logged_in") setNeedLogin(true);
        else setError(msg);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Check-in streak: load once signed in; open the sheet on the first visit of each day until checked in.
  useEffect(() => {
    if (!me) return;
    let off = false;
    getStreak().then((s) => {
      if (off || !s) return;
      setStreak(s);
      if (STREAK_AUTO_PROMPT && !s.checked_today && takePromptSlot(s.today)) setStreakOpen(true);
    }).catch(() => { /* optional feature: never block the app */ });
    return () => { off = true; };
  }, [me]);

  if (needLogin) {
    return (
      <main className="splash">
        <Mascot pose="hello" size={120} />
        <Logo size={30} markless />
        <p className="muted">เข้าสู่ระบบเพื่อดูตารางเวรของคุณ</p>
        <button className="btn" onClick={() => startLineLogin()}>เข้าสู่ระบบด้วย LINE</button>
      </main>
    );
  }
  if (error) {
    return (
      <main className="splash">
        <Mascot pose="think" size={120} />
        <p role="alert">เปิด Kippy ไม่สำเร็จ</p>
        <p className="muted">{error}</p>
        <button className="btn" onClick={() => location.reload()}>ลองอีกครั้ง</button>
      </main>
    );
  }
  if (!me) {
    return (
      <main className="splash">
        <Mascot pose="run" size={112} />
        <Logo size={30} markless />
        <p className="muted">กำลังเปิด…</p>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Logo size={22} />
          <div className="topbar-right">
            {streak && <StreakChip streak={streak} onOpen={() => setStreakOpen(true)} />}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <div className="app-content">
        <div key={tab} className="tab-view">
          {tab === "schedule" && <ScheduleTab />}
          {tab === "groups" && <GroupsTab />}
          {tab === "income" && <IncomeTab />}
          {tab === "fortune" && <FortuneTab />}
          {tab === "me" && <MeTab me={me} />}
        </div>
      </div>
      {streak && streakOpen && <StreakSheet streak={streak} onChange={setStreak} onClose={() => setStreakOpen(false)} />}
      <nav className="app-tabs" aria-label="เมนูหลัก">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>
            <KIcon name={t.icon} size={28} />
            {t.label}
          </button>
        ))}
      </nav>
    </main>
  );
}
