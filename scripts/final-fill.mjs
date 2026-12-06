// Round 23 picks for the players who have none (Andrew, 2026-12-05).
// Formula5 Bot gets the best hand the forecast in src/finalPreview.json can
// name; everybody else gets a random hand the way Fernolo draws one, marked
// auto. Insert only: a player who picked is never touched.
//
//   node --env-file=.env.local scripts/final-fill.mjs          look first
//   node --env-file=.env.local scripts/final-fill.mjs --write  write them
import { readFileSync } from "node:fs";

const BASE = process.env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_ANON_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const get = async path => {
  const r = await fetch(`${BASE}/rest/v1/${path}`, { headers: H });
  if (!r.ok) throw new Error(`${path} -> ${r.status} ${await r.text()}`);
  return r.json();
};
const write = process.argv.includes("--write");
const BOT = "Formula5 Bot";
const data = JSON.parse(readFileSync(new URL("../src/finalPreview.json", import.meta.url)));

const shuffled = a => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

const [race] = await get("races?select=id,round,race_name,top_drivers,mid_drivers&round=eq.23");
const top = (race.top_drivers || []).filter(Boolean), mid = (race.mid_drivers || []).filter(Boolean);
const [players, picks, teams, schedule] = await Promise.all([
  get("players?select=id,name&order=name"),
  get(`picks?select=*&race_id=eq.${race.id}`),
  get("teams?select=id,name,player1_id,player2_id"),
  get(`schedule?select=*&race_id=eq.${race.id}`),
]);
const has = new Set(picks.map(p => p.player_id));
const missing = players.filter(p => !has.has(p.id));
console.log("a pick as a player made it:", JSON.stringify(picks[0]));
console.log("pools:", JSON.stringify({ top, mid }));

const exp = n => (data.drivers.find(d => d.name === n) || {}).expPts ?? -9;
const grid = n => (data.drivers.find(d => d.name === n) || {}).grid ?? 99;
const rows = missing.map(p => {
  if (p.name === BOT) {
    const t = [...top].sort((a, b) => exp(b) - exp(a))[0];
    const m = [...mid].sort((a, b) => exp(b) - exp(a)).slice(0, 4);
    // The order is the order they start in, the likeliest order to finish in.
    const order = [t, ...m].sort((a, b) => grid(a) - grid(b));
    // OVER wants a low line and UNDER a high one, so the guess goes to the end.
    const mine = teams.find(x => x.player1_id === p.id || x.player2_id === p.id);
    const game = schedule.find(s => s.home_team_id === mine.id || s.away_team_id === mine.id);
    const over = game && game.home_team_id === mine.id;
    const best = Math.min(...order.map(grid));
    console.log("bot:", mine.name, over ? "OVER" : "UNDER",
      order.map(n => `${n} P${grid(n)} ${exp(n).toFixed(1)}`).join(", "));
    return { player_id: p.id, race_id: race.id, top_pick: t, finishing_order: order, best_finish: `P${Math.max(1, best)}`,
      pit_guess: over ? 1.5 : 4.5, submitted_at: new Date().toISOString(), auto: false };
  }
  // top_pick is the driver from the top pool, wherever the order puts him.
  const t = shuffled(top)[0];
  const order = shuffled([t, ...shuffled(mid).slice(0, 4)]);
  return { player_id: p.id, race_id: race.id, top_pick: t, finishing_order: order,
    best_finish: `P${Math.floor(Math.random() * 10) + 1}`, pit_guess: Math.round((1.5 + Math.random() * 3.0) * 10) / 10,
    submitted_at: new Date().toISOString(), auto: true };
});
for (const r of rows) console.log(players.find(p => p.id === r.player_id).name, "|", r.finishing_order.join(", "), "|", r.best_finish, r.pit_guess, r.auto ? "auto" : "");

if (!write) { console.log(`\n${rows.length} rows, nothing written. Add --write.`); process.exit(0); }
const r = await fetch(`${BASE}/rest/v1/picks`, { method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(rows) });
if (!r.ok) throw new Error(`insert -> ${r.status} ${await r.text()}`);
console.log(`wrote ${(await r.json()).length} rows`);
