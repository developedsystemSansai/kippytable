/** Stages that use a sprite boss (8 frames per state) instead of the SVG monster. */
const BOSS_ART: Record<number, string> = { 5: "shadow_queen", 8: "fire_demon", 10: "ice_dragon", 13: "skeleton_mage", 15: "lightning_bird" };

/** A small monster drawn in SVG. Chapter picks the look, `boss` adds a crown, `state` plays a CSS reaction. */
export default function Enemy({ stage, chapter, boss, state }: { stage: number; chapter: 1 | 2 | 3; boss: boolean; state: "idle" | "hit" | "attack" | "defeat" }) {
  const art = BOSS_ART[stage];
  if (art) {
    // key restarts the animation whenever the state changes
    return <span key={state} className="enemy boss-sprite" data-state={state} aria-hidden style={{ backgroundImage: `url(/kippy/game/bosses/${art}-${state}.webp)` }} />;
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
