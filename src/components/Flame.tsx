"use client";
import { useEffect, useRef, useState } from "react";

// /public/kippy/streak/flame.svg is cut from the Check-In Stream animation. Its SMIL timeline holds
//   2.0s - 3.0s  the flame growing from a small ember to full size
//   3.0s - 4.0s  one seamless second of the burning flame (the loop)
const SRC = "/kippy/streak/flame.svg";
const EMBER_T = 2.0;
const LOOP_START = 3.0;
const LOOP_END = 3.97;
const REST_T = 3.3; // still frame for reduced motion

let cache: Promise<string> | null = null;
function loadFlame(): Promise<string> {
  cache ??= fetch(SRC).then((r) => {
    if (!r.ok) throw new Error("flame");
    return r.text();
  }).catch((e) => { cache = null; throw e; });
  return cache;
}

/**
 * "lit"   burning (grows from the ember when it changes from ember/out to lit while mounted)
 * "ember" small, waiting for today's check-in
 * "out"   small and grey: the streak was lost
 */
export default function Flame({ state }: { state: "lit" | "ember" | "out" }) {
  const host = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const prev = useRef<typeof state | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadFlame().then((text) => {
      if (!alive || !host.current) return;
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      host.current.replaceChildren(svg);
      svgRef.current = svg;
      setReady(true);
    }).catch(() => { /* decorative: the card works without it */ });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    const before = prev.current;
    prev.current = state;
    if (!ready || !svg || typeof svg.pauseAnimations !== "function") return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (state !== "lit") { svg.pauseAnimations(); svg.setCurrentTime(EMBER_T); return; }
    if (reduce) { svg.pauseAnimations(); svg.setCurrentTime(REST_T); return; }

    const grow = before !== null && before !== "lit";
    svg.setCurrentTime(grow ? EMBER_T : LOOP_START);
    svg.unpauseAnimations();

    let raf = 0;
    const tick = () => {
      const t = svg.getCurrentTime();
      if (t >= LOOP_END) svg.setCurrentTime(LOOP_START + ((t - LOOP_START) % (LOOP_END - LOOP_START)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, state]);

  return <div ref={host} className="flame" data-state={state} data-ready={ready} aria-hidden />;
}
