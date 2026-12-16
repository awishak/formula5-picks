// Read-only: the final player table's top 12 and each one's team and teammate.
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
const all = async (t, cols) => { let out = [], from = 0; for (;;) { const { data, error } = await sb.from(t).select(cols).range(from, from + 999); if (error) throw error; out = out.concat(data); if (data.length < 1000) break; from += 1000; } return out; };
const { buildPlayerTable } = await import("/Users/ishak/Projects/formula5-picks/src/playerTable.js");
const [teams, races, scores, schedule, players] = await Promise.all([all("teams", "*"), all("races", "*"), all("scores", "*"), all("schedule", "*"), all("players", "id,name,photo_url,nation")]);
const rows = buildPlayerTable({ teams, races, scores, schedule, players });
const tn = Object.fromEntries(teams.map(t => [t.id, t]));
const placeOf = Object.fromEntries(rows.map((r, i) => [r.id, i + 1]));
rows.slice(0, 12).forEach((r, i) => {
  const mate = rows.find(x => x.teamId === r.teamId && x.id !== r.id);
  const t = tn[r.teamId] || {};
  console.log(`P${i + 1}\t${r.name}\t${r.pts}\t${t.name}\t${t.division_h2 || t.division}\tmate: ${mate ? `${mate.name} P${placeOf[mate.id]} ${mate.pts}` : "none"}`);
});
const byTeam = {};
rows.slice(0, 12).forEach(r => { (byTeam[r.teamId] = byTeam[r.teamId] || []).push(r.name); });
console.log("teams with two of the top 12:", Object.entries(byTeam).filter(([, v]) => v.length > 1).map(([k, v]) => `${tn[k].name}: ${v.join(" + ")}`));
console.log("teams with a top 12 player:", Object.keys(byTeam).length, "of", teams.length);
const behind = rows.slice(0, 12).filter(r => { const m = rows.find(x => x.teamId === r.teamId && x.id !== r.id); return m && placeOf[m.id] < placeOf[r.id]; });
console.log("top 12 players who finished behind their teammate:", behind.map(r => r.name));
