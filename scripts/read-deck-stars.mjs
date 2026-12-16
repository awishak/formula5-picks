// Read-only: which cards of the season deck players starred.
// node --env-file=.env.local scripts/read-deck-stars.mjs
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
let rows = [], from = 0;
for (;;) {
  const { data, error } = await sb.from("deck_stars").select("*").eq("season", 2026).order("created_at", { ascending: true }).range(from, from + 999);
  if (error) { console.log(/deck_stars/.test(error.message) || error.code === "PGRST205" ? "The table is not there yet. Paste scripts/deck_stars.sql into Supabase first." : error.message); process.exit(1); }
  rows = rows.concat(data);
  if (data.length < 1000) break;
  from += 1000;
}
if (!rows.length) { console.log("No stars yet."); process.exit(0); }
const byCard = {}, byPlayer = {};
rows.forEach(r => { (byCard[r.card] = byCard[r.card] || []).push(r.player_name); (byPlayer[r.player_name] = byPlayer[r.player_name] || []).push(r.card); });
console.log(`${rows.length} stars from ${Object.keys(byPlayer).length} players\n`);
console.log("By card, most starred first:");
Object.entries(byCard).sort((a, b) => b[1].length - a[1].length).forEach(([card, who]) => console.log(`  ${String(who.length).padStart(2)}  ${card}\n      ${who.join(", ")}`));
console.log("\nBy player:");
Object.entries(byPlayer).sort((a, b) => a[0].localeCompare(b[0])).forEach(([who, cards]) => console.log(`  ${who}: ${cards.join(", ")}`));
