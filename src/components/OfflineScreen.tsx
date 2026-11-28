"use client";
import { useState } from "react";
import Lonely404 from "./Lonely404";

/** Full-screen "connection lost" page. `onBack` runs once the connection is really back. */
export default function OfflineScreen({ onBack }: { onBack: () => void }) {
  const [checking, setChecking] = useState(false);
  const [still, setStill] = useState(false);

  async function retry() {
    setChecking(true);
    setStill(false);
    try {
      const r = await fetch("/manifest.webmanifest", { cache: "no-store" });
      if (r.ok) { onBack(); return; }
    } catch { /* still offline */ }
    setStill(true);
    setChecking(false);
  }

  return (
    <main className="splash offline" role="alert">
      <Lonely404 variant="offline" />
      <p><strong>หลุดเชื่อมต่อ</strong></p>
      <p className="muted">ยังไม่มีสัญญาณอินเทอร์เน็ต ตรวจสอบ Wi-Fi หรือสัญญาณมือถือ แล้วลองใหม่</p>
      <button className="btn" onClick={retry} disabled={checking}>{checking ? "กำลังตรวจสอบ…" : "ลองเชื่อมต่อใหม่"}</button>
      {still && <p className="error">ยังเชื่อมต่อไม่ได้ ลองอีกครั้งในอีกสักครู่</p>}
    </main>
  );
}
