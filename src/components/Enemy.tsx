import type { CSSProperties } from "react";

/** Stages with painted monsters: [image, element colour]. */
const FOE_ART: Record<number, [string, string]> = {
  5: ["queen_shadow", "#c56bff"], 7: ["echo", "#7d8bff"], 8: ["fire", "#ff7a33"], 9: ["queen_frost", "#7fdcff"], 10: ["dragon", "#5fd4ff"],
  11: ["shaman", "#a45cff"], 12: ["infernal", "#ff5a2a"], 13: ["lich", "#5dff8a"], 15: ["roc", "#ffd84a"],
};

/** A small monster drawn in SVG. Chapter picks the look, `boss` adds a crown, `state` plays a CSS reaction. */
export default function Enemy({ stage, chapter, boss, state }: { stage: number; chapter: 1 | 2 | 3; boss: boolean; state: "idle" | "hit" | "attack" | "defeat" }) {
  const art = FOE_ART[stage];
  if (art) {
    return (
      <span className="enemy foe" data-state={state} aria-hidden style={{ "--fx": art[1] } as CSSProperties}>
        <span className="foe-aura" />
        <img src={`/kippy/game/bosses/${art[0]}.webp`} alt="" draggable={false} />
        {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}
        <span className="foe-ring" /><span className="foe-slash" />
      </span>
    );
  }
  return (
    <svg className="enemy" data-chapter={chapter} data-boss={boss} data-state={state} viewBox="0 0 160 150" aria-hidden>
      <ellipse cx="80" cy="138" rx="46" ry="8" className="e-shadow" />
      <g className="e-body">
        {chapter === 1 && (
          <g className="e-deco">
            <path d="M62 36 q-6-16 6-22 q6 12-6 22z M96 34 q8-16 -4-24 q-8 12 4 24z" />
          </g>
        )}
        {chapter === 2 && (
          <g className="e-deco">
            <path d="M52 44 L60 14 L70 40z M72 38 L82 6 L92 38z M94 40 L104 16 L112 46z" />
          </g>
        )}
        {chapter === 3 && (
          <g className="e-deco">
            <path d="M64 38 L56 22 L66 24 L58 8 M98 38 L106 22 L96 24 L104 8" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        <path className="e-skin" d="M34 118 C26 80 44 40 80 40 C116 40 134 80 126 118 C122 132 100 136 80 136 C60 136 38 132 34 118Z" />
        <circle cx="62" cy="86" r="11" className="e-eye" />
        <circle cx="98" cy="86" r="11" className="e-eye" />
        <circle cx="64" cy="88" r="5" className="e-pupil" />
        <circle cx="96" cy="88" r="5" className="e-pupil" />
        <path d="M66 110 Q80 120 94 110" className="e-mouth" fill="none" strokeWidth="5" strokeLinecap="round" />
        {boss && <path className="e-crown" d="M52 46 L58 24 L70 38 L80 18 L90 38 L102 24 L108 46z" />}
      </g>
    </svg>
  );
}
