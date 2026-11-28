import { Flame, Moon, Snowflake, Sun, Zap } from "lucide-react";
import type { Element } from "@/lib/mage";

const ICONS = { fire: Flame, frost: Snowflake, storm: Zap, light: Sun, night: Moon } as const;

/** One element's glyph. Colour comes from --r-<element> (see .game in globals.css); the shapes differ too, so colour is never the only cue. */
export function Rune({ e, size = 24 }: { e: Element; size?: number }) {
  const Icon = ICONS[e];
  return <Icon size={size} strokeWidth={2.2} style={{ color: `var(--r-${e})` }} aria-hidden />;
}
