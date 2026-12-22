"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { startFoe, type FoeState, type Rig } from "@/lib/battleFx";

export default function Monster({ art, color, rig, state }: { art: string; color: string; rig: Rig; state: FoeState }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const now = useRef(state);
  now.current = state;
  const [still, setStill] = useState(false);
  const src = `/kippy/game/bosses/${art}.webp`;
  useEffect(() => {
    let stop: (() => void) | null = null, gone = false;
    const img = new Image();
    img.onload = () => {
      if (gone || !cv.current) return;
      cv.current.width = cv.current.height = 512;
      stop = startFoe(cv.current, img, color, rig, () => now.current);
      if (!stop) setStill(true);
    };
    img.src = src;
    return () => { gone = true; stop?.(); };
  }, [src, color, rig]);
  return (
    <span className="enemy foe" data-state={state} aria-hidden style={{ "--fx": color } as CSSProperties}>
      <span className="foe-aura" />
      {still ? <img src={src} alt="" /> : <canvas ref={cv} />}
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}
      <span className="foe-ring" /><span className="foe-slash" />
    </span>
  );
}
