// Read only: digs through the season for odd facts and prints them.
//   node --env-file=.env.local scripts/nuggets.mjs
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
const [players, teams, races, scores, schedule] = await Promise.all([
  all("players", "id", "id,name"), all("teams"), all("races", "round"), all("scores"), all("schedule"),
]);
const db = { players, teams, races, schedule, scores };
const roundOf = Object.fromEntries(races.map(r => [r.id, r.round]));
const raceName = Object.fromEntries(races.map(r => [r.round, r.name || r.race_name || r.short_name || `Round ${r.round}`]));
const H = t => console.log(`\n=== ${t}`);
const scored = [...new Set(scores.map(s => roundOf[s.race_id]))].filter(Boolean).sort((a, b) => a - b);
const LAST = scored[scored.length - 1];
console.log("score columns:", Object.keys(scores[0]).join(", "));
console.log("race columns:", Object.keys(races[0]).join(", "));
console.log("rounds scored:", scored.join(" "));

const season = buildTeamTable(db);
const PR = buildPlayerTable(db);
console.log("team row keys:", Object.keys(season[0]).join(", "));
console.log("team week keys:", Object.keys(season[0].weeks[0]).join(", "));
console.log("player row keys:", Object.keys(PR[0]).join(", "));
const tName = Object.fromEntries(season.map(t => [t.id, t.name]));

H("Team places through the second half, each division: lowest place, and the finish");
for (const div of ["championship", "second"]) {
  const placeAt = {};
  for (const r of scored.filter(x => x >= FIRST_H2_ROUND)) {
    buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: r }).filter(x => x.division === div)
      .forEach((x, i) => { (placeAt[x.id] = placeAt[x.id] || []).push([r, i + 1, x.pts]); });
  }
  for (const [id, run] of Object.entries(placeAt)) {
    const worst = run.reduce((a, x) => (x[1] >= a[1] ? x : a)), best = run.reduce((a, x) => (x[1] < a[1] ? x : a)), fin = run[run.length - 1];
    const mid = run[Math.floor(run.length / 2) - 1];
    console.log(`${div.padEnd(12)} ${tName[id].padEnd(30)} places ${run.map(x => x[1]).join(",")}  mid r${mid[0]}:${mid[1]}  worst ${worst[1]} (r${worst[0]})  best ${best[1]} (r${best[0]})  fin ${fin[1]}`);
  }
}

H("First half table against second half: record and average");
const h1 = buildTeamTable(db, { fromRound: 1, toRound: FIRST_H2_ROUND - 1 }), h2 = buildTeamTable(db, { fromRound: FIRST_H2_ROUND });
for (const t of season) {
  const a = h1.find(x => x.id === t.id), b = h2.find(x => x.id === t.id);
  console.log(`${t.name.padEnd(30)} H1 ${a.division.padEnd(12)} ${a.w}-${a.l}-${a.d} avg ${a.avg} pts ${a.pts} | H2 ${b.division.padEnd(12)} ${b.w}-${b.l}-${b.d} avg ${b.avg} pts ${b.pts} | season ${t.w}-${t.l}-${t.d} avg ${t.avg}`);
}

H("Every matchup: the extremes");
const games = [];
for (const t of season) for (const w of t.weeks) games.push({ team: t.name, id: t.id, ...w });
const g = games.filter(x => x.score != null);
const show = x => `r${x.round} ${raceName[x.round]}: ${x.team} ${x.score} v ${x.oppScore != null ? x.oppScore : "?"} ${x.oppName || tName[x.oppId] || x.opp || ""} won=${x.won}`;
console.log("sample week:", JSON.stringify(season[0].weeks[0]));
[...g].sort((a, b) => b.score - a.score).slice(0, 6).forEach(x => console.log("HIGH ", show(x)));
[...g].sort((a, b) => a.score - b.score).slice(0, 6).forEach(x => console.log("LOW  ", show(x)));
[...g].filter(x => x.won === false).sort((a, b) => b.score - a.score).slice(0, 5).forEach(x => console.log("HIGH IN A LOSS ", show(x)));
[...g].filter(x => x.won === true).sort((a, b) => a.score - b.score).slice(0, 5).forEach(x => console.log("LOW IN A WIN ", show(x)));

H("Streaks");
for (const t of season) {
  const ws = [...t.weeks].sort((a, b) => a.round - b.round);
  let bw = 0, bl = 0, cw = 0, cl = 0, ws_ = 0, ls_ = 0;
  for (const w of ws) {
    if (w.won === true) { cw++; cl = 0; } else if (w.won === false) { cl++; cw = 0; } else { cw = 0; cl = 0; }
    if (cw > bw) { bw = cw; ws_ = w.round; } if (cl > bl) { bl = cl; ls_ = w.round; }
  }
  console.log(`${t.name.padEnd(30)} best win run ${bw} (ending r${ws_})  worst losing run ${bl} (ending r${ls_})  form ${ws.map(w => (w.won === true ? "W" : w.won === false ? "L" : "D")).join("")}`);
}

H("Players: weekly scores");
const ids = Object.keys(PR[0].byRace).sort((a, b) => roundOf[a] - roundOf[b]);
const weeks = [];
for (const p of PR) for (const id of ids) if (p.byRace[id] != null) weeks.push({ name: p.name, round: roundOf[id], pts: p.byRace[id], place: p.placeByRace ? p.placeByRace[id] : null });
[...weeks].sort((a, b) => b.pts - a.pts).slice(0, 8).forEach(x => console.log("HIGH", x.name, `r${x.round} ${raceName[x.round]}`, x.pts));
[...weeks].sort((a, b) => a.pts - b.pts).slice(0, 8).forEach(x => console.log("LOW ", x.name, `r${x.round} ${raceName[x.round]}`, x.pts));
for (const r of scored) {
  const w = weeks.filter(x => x.round === r).map(x => x.pts);
  console.log(`r${r} ${String(raceName[r]).padEnd(18)} avg ${(w.reduce((a, b) => a + b, 0) / w.length).toFixed(1)} high ${Math.max(...w)} low ${Math.min(...w)} n ${w.length} winners ${weeks.filter(x => x.round === r && x.pts === Math.max(...w)).map(x => x.name).join(", ")}`);
}

H("Players: totals, weekly wins, range");
for (const p of PR) {
  const v = ids.map(id => p.byRace[id]).filter(x => x != null);
  const sd = Math.sqrt(v.reduce((a, x) => a + (x - p.pts / v.length) ** 2, 0) / v.length);
  console.log(`${String(PR.indexOf(p) + 1).padStart(2)} ${p.name.padEnd(22)} ${p.pts} races ${v.length} p1 ${p.p1} p2 ${p.p2} p3 ${p.p3} top10 ${p.top10} best ${Math.max(...v)} worst ${Math.min(...v)} sd ${sd.toFixed(1)} team ${p.teamName}`);
}

H("Players: place in the standings after every race");
const cum = Object.fromEntries(PR.map(p => [p.id, 0])), runs = Object.fromEntries(PR.map(p => [p.id, []])), leaders = [];
for (const id of ids) {
  PR.forEach(p => { cum[p.id] += p.byRace[id] || 0; });
  const order = [...PR].sort((a, b) => cum[b.id] - cum[a.id]);
  order.forEach((p, i) => runs[p.id].push(1 + order.filter(q => cum[q.id] > cum[p.id]).length));
  leaders.push(`r${roundOf[id]} ${order[0].name} +${cum[order[0].id] - cum[order[1].id]}`);
}
console.log(leaders.join(" | "));
for (const p of PR) {
  const r = runs[p.id];
  console.log(`${p.name.padEnd(22)} ${r.join(",")}  worst ${Math.max(...r)} best ${Math.min(...r)} fin ${r[r.length - 1]}  after r${FIRST_H2_ROUND - 1}: ${r[ids.findIndex(id => roundOf[id] === FIRST_H2_ROUND - 1)]}`);
}

H("Teammates: gap, and races level");
for (const t of season) {
  const two = PR.filter(p => p.teamId === t.id);
  if (two.length !== 2) continue;
  const [a, b] = two, both = ids.filter(id => a.byRace[id] != null && b.byRace[id] != null);
  console.log(`${t.name.padEnd(30)} ${a.name} ${a.pts} / ${b.name} ${b.pts} gap ${Math.abs(a.pts - b.pts)} level in ${both.filter(id => a.byRace[id] === b.byRace[id]).length} of ${both.length}`);
}
