// Read only: checks a few of the odd facts from scripts/nuggets.mjs.
//   node --env-file=.env.local scripts/nuggets-check.mjs
import { buildTeamTable, FIRST_H2_ROUND } from "../src/teamTable.js";
import { buildPlayerTable } from "../src/playerTable.js";
const URL_ = process.env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_ANON_KEY;
async function all(table, order = "id", select = "*") {
  const rows = [];
  for (let page = 0; page < 50; page++) {
    const r = await fetch(`${URL_}/rest/v1/${table}?select=${select}&order=${order}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${page * 1000}-${page * 1000 + 999}` } });
    if (!r.ok) throw new Error(`${table}: ${r.status} ${await r.text()}`);
    const data = await r.json();
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}
const [players, teams, races, scores, schedule] = await Promise.all([all("players", "id", "id,name"), all("teams"), all("races", "round"), all("scores"), all("schedule")]);
const db = { players, teams, races, schedule, scores };
const season = buildTeamTable(db), PR = buildPlayerTable(db);
const tName = Object.fromEntries(season.map(t => [t.id, t.name]));
const roundOf = Object.fromEntries(races.map(r => [r.id, r.round]));
for (const R of [15, 16]) {
  console.log(`\n--- round ${R}: every team's week`);
  for (const t of season) { const w = t.weeks.find(x => x.round === R); if (!w) { console.log(t.name, "no matchup"); continue; } console.log(t.name.padEnd(30), w.score, "v", w.oppScore, tName[w.oppId], JSON.stringify(w.parts), "over", w.over, "won", w.won); }
}
console.log("\n--- score rows, round 15 and 16, six players");
const rid = R => races.find(r => r.round === R).id, pn = Object.fromEntries(players.map(p => [p.id, p.name]));
for (const R of [15, 16]) scores.filter(s => s.race_id === rid(R)).filter(s => ["Ryan Kohli", "Brett Dillon", "Garra", "Francisco Soldavini"].includes(pn[s.player_id])).forEach(s => console.log(R, pn[s.player_id], JSON.stringify({ top: s.top_pick_pts, order: s.order_pts, best: s.best_finish_bonus, pitI: s.pit_individual_pts, pitM: s.pit_matchup_pts, mid: s.midfield_pts, ob: s.order_bonus, drv: s.driver_pts, wk: s.weekly_bonus_pts, total: s.total_pts })));
console.log("\n--- closest matchups and biggest wins");
const games = [];
for (const t of season) for (const w of t.weeks) if (t.id < w.oppId) games.push({ r: w.round, a: t.name, b: tName[w.oppId], sa: w.score, sb: w.oppScore, box: w.decidedByBoxBox });
console.log("draws:", games.filter(g => g.sa === g.sb).length, "one point:", games.filter(g => Math.abs(g.sa - g.sb) === 1).length, "of", games.length, "decided by box box:", games.filter(g => g.box).length);
[...games].sort((x, y) => Math.abs(y.sa - y.sb) - Math.abs(x.sa - x.sb)).slice(0, 5).forEach(g => console.log("BIG", g.r, g.a, g.sa, g.b, g.sb));
console.log("\n--- points for and against, season");
for (const t of season) { const f = t.weeks.reduce((a, w) => a + w.score, 0), ag = t.weeks.reduce((a, w) => a + w.oppScore, 0); console.log(t.name.padEnd(30), `${t.w}-${t.l}-${t.d}`, "for", f, "against", ag, "opp avg", (ag / t.played).toFixed(1)); }
console.log("\n--- week to week swings, players");
const ids = Object.keys(PR[0].byRace).sort((a, b) => roundOf[a] - roundOf[b]);
const sw = [];
for (const p of PR) for (let i = 1; i < ids.length; i++) sw.push({ n: p.name, r: roundOf[ids[i]], d: p.byRace[ids[i]] - p.byRace[ids[i - 1]], from: p.byRace[ids[i - 1]], to: p.byRace[ids[i]], pf: p.placeByRace[ids[i - 1]], pt: p.placeByRace[ids[i]] });
[...sw].sort((a, b) => b.d - a.d).slice(0, 5).forEach(x => console.log("UP", JSON.stringify(x)));
[...sw].sort((a, b) => (b.pf - b.pt) - (a.pf - a.pt)).slice(0, 6).forEach(x => console.log("PLACE UP", JSON.stringify(x)));
[...sw].sort((a, b) => (a.pf - a.pt) - (b.pf - b.pt)).slice(0, 6).forEach(x => console.log("PLACE DOWN", JSON.stringify(x)));
console.log("\n--- weekly winners: how many different players won a week");
const winners = ids.map(id => PR.filter(p => p.placeByRace[id] === 1).map(p => p.name));
console.log(new Set(winners.flat()).size, "different winners in", ids.length, "races;", winners.filter(w => w.length > 1).length, "shared");
console.log("last place weeks:", JSON.stringify(Object.entries(ids.reduce((a, id) => { const low = Math.min(...PR.map(p => p.byRace[id])); PR.filter(p => p.byRace[id] === low).forEach(p => { a[p.name] = (a[p.name] || 0) + 1; }); return a; }, {})).sort((x, y) => y[1] - x[1]).slice(0, 6)));
console.log("won a week and finished last in a week:", PR.filter(p => p.p1 > 0 && ids.some(id => p.byRace[id] === Math.min(...PR.map(q => q.byRace[id])))).map(p => p.name).join(", "));
console.log("COUNT r15 minus3:", PR.filter(p => p.byRace[rid(15)] === -3).length, "r15 at or under 4:", PR.filter(p => p.byRace[rid(15)] <= 4).length, "George r13/r4:", JSON.stringify(PR.find(p => p.name === "Evie Ishak").finishes));
