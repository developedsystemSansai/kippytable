"use client";
import { useEffect, useRef, useState } from "react";

// /public/kippy/game/wizard.svg is cut from the Wizard Powers animation (7 s SMIL timeline):
//   0.0 - 2.0s idle (looped)   2.0 - 3.6s fire   3.6 - 5.2s frost   5.2 - 7.0s storm
const SRC = "/kippy/game/wizard.svg";
const IDLE_END = 1.97;
const SEG = { fire: [2.0, 3.57], frost: [3.6, 5.17], storm: [5.2, 6.97] } as const;
const REST_T = 0.5;

let cache: Promise<string> | null = null;
function loadWizard(): Promise<string> {
  cache ??= fetch(SRC).then((r) => {
    if (!r.ok) throw new Error("wizard");
    return r.text();
  }).catch((e) => { cache = null; throw e; });
  return cache;
}

/** The bearded wizard. Bump `cast` to play the spell of `power`; it returns to the idle loop by itself. */
export default function WizardAnim({ power, cast }: { power: keyof typeof SEG; cast: number }) {
  const host = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const mode = useRef<{ end: number } | null>(null); // null = idle loop
  const lastCast = useRef(cast);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadWizard().then((text) => {
      if (!alive || !host.current) return;
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      host.current.replaceChildren(svg);
      svgRef.current = svg;
      setReady(true);
    }).catch(() => { /* decorative: the game works without it */ });
    return () => { alive = false; };
  }, []);

  // idle loop + return from a spell
  useEffect(() => {
    const svg = svgRef.current;
    if (!ready || !svg || typeof svg.pauseAnimations !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { svg.pauseAnimations(); svg.setCurrentTime(REST_T); return; }
    svg.setCurrentTime(0);
    svg.unpauseAnimations();
    let raf = 0;
    const tick = () => {
      const t = svg.getCurrentTime();
      const m = mode.current;
      if (m) { if (t >= m.end) { mode.current = null; svg.setCurrentTime(0); } }
      else if (t >= IDLE_END) svg.setCurrentTime(t % IDLE_END);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  // spells
  useEffect(() => {
    if (cast === lastCast.current) return;
    lastCast.current = cast;
    const svg = svgRef.current;
    if (!ready || !svg || typeof svg.pauseAnimations !== "function") return;
    const [start, end] = SEG[power];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      svg.setCurrentTime((start + end) / 2);
      const t = setTimeout(() => svg.setCurrentTime(REST_T), 700);
      return () => clearTimeout(t);
    }
    mode.current = { end };
    svg.setCurrentTime(start);
  }, [cast, power, ready]);

  return <div ref={host} className="wizard" data-ready={ready} aria-hidden />;
}
