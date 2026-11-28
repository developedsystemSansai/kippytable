import Mascot from "./Mascot";

/**
 * "Lonely 404": line-art 4-0-4 with Kippy sitting on the zero and an unplugged cable swinging beside it.
 * Redrawn in SVG (the supplied Lonely_404.svg only holds the loose line strokes) so it follows the light/dark theme.
 */
export default function Lonely404({ variant = "notfound" }: { variant?: "notfound" | "offline" }) {
  return (
    <div className="lonely" data-variant={variant} aria-hidden>
      {variant === "offline" ? <SleepyBlob /> : <Mascot pose="peek" size={84} />}
      <svg viewBox="0 0 320 190" width="320" height="190">
        <g className="l-ground"><path d="M8 158 H312" /><path d="M30 170 H74 M130 172 H176 M236 170 H290" /></g>
        <g className="l-digits">
          <path d="M80 44 L26 120 L92 120 M74 44 V156" />
          <ellipse cx="160" cy="100" rx="32" ry="54" />
          <path d="M298 44 L244 120 L310 120 M292 44 V156" />
        </g>
        <g className="l-cable">
          <path className="l-wire" d="M186 66 C230 30 262 96 222 126 C206 138 214 146 206 150" />
          <g className="l-plug"><rect x="198" y="148" width="18" height="10" rx="3" /><path d="M203 148 v-5 M211 148 v-5" /></g>
        </g>
        <g className="l-signal"><path d="M250 22 q20 -14 40 0" /><path d="M258 32 q12 -8 24 0" /><circle cx="270" cy="42" r="3" /><path className="l-slash" d="M246 14 L294 50" /></g>
      </svg>
    </div>
  );
}

/** Drawn in code so the offline page needs no network (an <img> would fail to load while offline). */
function SleepyBlob() {
  return (
    <svg className="l-blob" viewBox="0 0 84 84" width="84" height="84">
      <path d="M12 70 C6 44 20 14 42 14 C64 14 78 44 72 70 C70 76 56 78 42 78 C28 78 14 76 12 70Z" />
      <path className="l-eyes" d="M28 44 q6 5 12 0 M46 44 q6 5 12 0" />
      <path className="l-mouth" d="M38 58 q4 3 8 0" />
      <text x="62" y="20" className="l-z">z</text>
      <text x="70" y="10" className="l-z l-z2">z</text>
    </svg>
  );
}
