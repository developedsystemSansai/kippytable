import Link from "next/link";
import Lonely404 from "@/components/Lonely404";

export default function NotFound() {
  return (
    <main className="splash">
      <Lonely404 />
      <p role="alert"><strong>Kippy หาหน้านี้ไม่เจอ</strong></p>
      <p className="muted">ลิงก์อาจพิมพ์ผิดหรือหน้านี้ถูกย้ายไปแล้ว</p>
      <Link className="btn" href="/">กลับไปตารางเวร</Link>
    </main>
  );
}
