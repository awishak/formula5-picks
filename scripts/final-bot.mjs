// Formula5 Bot's round 23 picks, redone without qualifying (Andrew,
// 2026-12-05: nobody else had the grid when they picked, so the Bot does not
// get it either). The hand comes off the drivers' championship as it stood
// before the weekend: the top-pool driver highest in the standings, the four
// midfield drivers highest in the standings, in standings order. Best finish
// is P2, the guess that hit most often in the first half. The pit guess stays
// at the end of the dial for the side the team holds.
//
//   node --env-file=.env.local scripts/final-bot.mjs          look first
//   node --env-file=.env.local scripts/final-bot.mjs --write  update the row
const BASE = process.env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_ANON_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const get = async path => {
  const r = await fetch(`${BASE}/rest/v1/${path}`, { headers: H });
  if (!r.ok) throw new Error(`${path} -> ${r.status} ${await r.text()}`);
  return r.json();
};
const write = process.argv.includes("--write");

const [race] = await get("races?select=id,top_drivers,mid_drivers&round=eq.23");
const [bot] = await get("players?select=id,name&name=eq.Formula5%20Bot");
const standings = await get("driver_standings?select=driver,position&order=position");
const teams = await get("teams?select=id,name,player1_id,player2_id");
const schedule = await get(`schedule?select=*&race_id=eq.${race.id}`);
const [now] = await get(`picks?select=*&race_id=eq.${race.id}&player_id=eq.${bot.id}`);

const pos = n => (standings.find(s => s.driver === n) || {}).position ?? 99;
const byPos = a => [...a].filter(Boolean).sort((x, y) => pos(x) - pos(y));
const top = byPos(race.top_drivers)[0], mids = byPos(race.mid_drivers).slice(0, 4);
const order = byPos([top, ...mids]);
const mine = teams.find(t => t.player1_id === bot.id || t.player2_id === bot.id);
const over = schedule.some(s => s.home_team_id === mine.id);
const row = { top_pick: top, finishing_order: order, best_finish: "P2", pit_guess: over ? 1.5 : 4.5 };

console.log("was:", now.finishing_order.join(", "), "|", now.best_finish, now.pit_guess);
console.log("now:", order.map(n => `${n} (${pos(n)})`).join(", "), "|", row.best_finish, row.pit_guess, over ? "OVER" : "UNDER");
if (!write) { console.log("nothing written. Add --write."); process.exit(0); }
const r = await fetch(`${BASE}/rest/v1/picks?id=eq.${now.id}`, { method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(row) });
if (!r.ok) throw new Error(`patch -> ${r.status} ${await r.text()}`);
console.log(`updated ${(await r.json()).length} row`);
