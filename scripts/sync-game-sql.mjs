// Copies src/lib/game-data.ts into public.game_data() in the Mage Quest migration (the server replays battles from it).
// Run after editing game-data.ts:  node scripts/sync-game-sql.mjs   (Node 22.18+)
import fs from "node:fs";
import { BOONS, CARDS, CLASSES, ENEMIES, NEUTRAL_POOL, RULES } from "../src/lib/game-data.ts";

const file = new URL("../supabase/migrations/20261128000000_mage_cards.sql", import.meta.url);
const data = { cards: CARDS, classes: CLASSES, neutral: NEUTRAL_POOL, boons: BOONS, enemies: ENEMIES, rules: RULES };
const fn = `create or replace function public.game_data() returns jsonb language sql immutable set search_path = '' as $f$\nselect $json$${JSON.stringify(data)}$json$::jsonb\n$f$;`;
const src = fs.readFileSync(file, "utf8");
const out = src.replace(/-- BEGIN game_data\n[\s\S]*?-- END game_data/, `-- BEGIN game_data\n${fn}\n-- END game_data`);
fs.writeFileSync(file, out);
console.log("game_data synced:", Object.keys(CARDS).length, "cards,", ENEMIES.length, "enemies,", JSON.stringify(data).length, "bytes");
