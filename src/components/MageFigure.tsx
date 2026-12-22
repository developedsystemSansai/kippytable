"use client";
import { useEffect, useState } from "react";
import type { MageClass } from "@/lib/mage";
import Mascot from "./Mascot";
import WizardAnim from "./WizardAnim";

/**
 * A mage class on screen.
 *  fire / frost / storm  the Wizard Powers animation (real spell animations)
 *  night                 the Interactive Mage poses (idle / cast / ult) moved by CSS
 *  light                 Kippy as the healer
 * `cast` and `hurt` are counters: bump one to play it.
 */
export default function MageFigure({ cls, cast = 0, hurt = 0, power }: { cls: MageClass; cast?: number; hurt?: number; power?: MageClass }) {
  const [shake, setShake] = useState(false);
  const [pose, setPose] = useState<"idle" | "cast" | "ult">("idle");

  useEffect(() => {
    if (!hurt) return;
    setShake(true);
    const t = setTimeout(() => setShake(false), 420);
    return () => clearTimeout(t);
  }, [hurt]);

  useEffect(() => {
    if (!cast || cls !== "night") return;
    setPose(cast % 2 ? "cast" : "ult");
    const t = setTimeout(() => setPose("idle"), 760);
    return () => clearTimeout(t);
  }, [cast, cls]);

  return (
    <div className="mage-fig" data-cls={cls} data-shake={shake}>
      {cast > 0 && <span className="burst" key={cast} aria-hidden />}
      {(cls === "fire" || cls === "frost" || cls === "storm") && <WizardAnim power={power === "fire" || power === "frost" || power === "storm" ? power : cls} cast={cast} />}
      {cls === "night" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="night" src={`/kippy/game/night-${pose}.webp`} alt="" width={220} height={196} draggable={false} />
      )}
      {cls === "light" && <div className="light"><Mascot pose={cast % 2 ? "love" : "cheer"} size={150} /></div>}
    </div>
  );
}
