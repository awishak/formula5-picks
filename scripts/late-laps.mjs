// What if the last race had ended early? Writes src/lateLaps.json, which the
// deck checker's "last laps" card draws (Andrew, 2026-12-09: "a card about how
// verstappens climb in the last few laps changed who won. calculate everything
// if the race ended with the order on lap 5 laps from the finish, and maybe 10,
// and see when the results would have been different").
//
//   node --env-file=.env --env-file=.env.local scripts/late-laps.mjs
//
// Read only: nothing is written to the database.
//
// The running order at the end of a lap is every driver's last position record
// on OpenF1 before the leader started the next lap. Round 23 is then scored
// again on that order by Admin's rules, the way scripts/final-preview.mjs
// scores a run: driver points, the order bonus, the best finish guess and the
// weekly top ten move; the pit stop does not, so the needle and BOX BOX stay
// as scored. The new rows go through teamTable.js and playerTable.js, so the
// tables and tiebreaks are the app's own. Scoring the real finishing order
// this way has to give back the rows Admin wrote, and the script stops if not.
import { writeFileSync } from "node:fs";
import { buildTeamTable, FIRST_H2_ROUND } from "../src/teamTable.js";
import { buildPlayerTable } from "../src/playerTable.js";
import { canonicalName } from "../src/drivers.js";
// finishRange.js holds the same zones; it imports a json, which node will not take without an attribute.
const ZONES = { second: { up: [1, 2, 3, 4] }, championship: { down: [9, 10, 11, 12] } };

const ROUND = 23, BACK = 15;
const URL_ = process.env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_ANON_KEY;
if (!URL_ || !KEY) { console.error("supabase env missing: run with --env-file=.env --env-file=.env.local"); process.exit(1); }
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
const API = "https://api.openf1.org/v1";
const f1 = async path => {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${API}/${path}`);
    if (r.ok) return r.json();
    if (r.status !== 429) throw new Error(`${path}: ${r.status}`);
    await new Promise(ok => setTimeout(ok, 8000));
  }
  throw new Error(`${path}: rate limited`);
};

const [players, teams, races, scores, schedule, picks, results] = await Promise.all([
  all("players", "id", "id,name,photo_url,nation"), all("teams"), all("races", "round"), all("scores"),
  all("schedule"), all("picks"), all("results", "race_id"),
]);
const race = races.find(r => r.round === ROUND);
const result = results.find(r => r.race_id === race.id);
if (!result) throw new Error(`round ${ROUND} has no result`);
const nameOf = Object.fromEntries(players.map(p => [p.id, p.name]));
const C = n => canonicalName(n === "Kimi Antonelli" ? "Andrea Kimi Antonelli" : n === "Alexander Albon" ? "Alex Albon" : n) || n;

/* ------------------------------------------------------------ the laps */
const sessions = await f1(`sessions?year=${race.season || 2026}&session_name=Race`);
const day = String(race.race_date).slice(0, 10);
const session = sessions.find(s => String(s.date_start).slice(0, 10) === day);
if (!session) throw new Error(`no OpenF1 race session on ${day}`);
const sk = session.session_key;
const [laps, pos, drivers, classified] = [await f1(`laps?session_key=${sk}`), await f1(`position?session_key=${sk}`), await f1(`drivers?session_key=${sk}`), await f1(`session_result?session_key=${sk}`)];
const title = s => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const driverOf = Object.fromEntries(drivers.map(d => [d.driver_number, C(title(d.full_name))]));
const TOTAL = Math.max(...laps.map(l => l.lap_number));
const lastLap = {}; laps.forEach(l => { lastLap[l.driver_number] = Math.max(lastLap[l.driver_number] || 0, l.lap_number); });
const retired = new Set(classified.filter(r => r.dnf || r.dns || r.dsq).map(r => r.driver_number));
const startOf = L => Math.min(...laps.filter(l => l.lap_number === L && l.date_start).map(l => +new Date(l.date_start)));
pos.forEach(p => { p.t = +new Date(p.date); }); pos.sort((a, b) => a.t - b.t);
// The order with L laps run. A driver who had already stopped by then is out,
// as on the day; one who stopped later is still running at that point.
const orderAt = L => {
  const t = L >= TOTAL ? Infinity : startOf(L + 1), at = {};
  for (const p of pos) { if (p.t > t) break; at[p.driver_number] = p.position; }
  return Object.entries(at).filter(([n]) => !(retired.has(Number(n)) && (lastLap[n] || 0) < L)).sort((a, b) => a[1] - b[1]).map(([n]) => driverOf[n]);
};

/* ------------------------------------------------------------ the scoring */
const F1PTS = [0, 25, 18, 15, 12, 10, 8, 6, 4, 2, 1], WEEKLY = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const mine = scores.filter(s => s.race_id === race.id);
const pickOf = Object.fromEntries(picks.filter(p => p.race_id === race.id).map(p => [p.player_id, p]));
function rescore(order) {
  const place = Object.fromEntries(order.map((n, i) => [n, i + 1]));
  const rows = mine.map(s => {
    const k = pickOf[s.player_id];
    if (!k) return { ...s, part: (s.top_pick_pts || 0) + (s.midfield_pts || 0) + (s.order_bonus || 0) + (s.best_finish_bonus || 0), at: "9" };
    const five = (k.finishing_order || []).map(C), top = C(k.top_pick);
    const dp = {}; let topPts = 0, mid = 0, bestPos = 99;
    five.forEach(d => { const q = place[d], v = q ? (F1PTS[q] || 0) : -1; dp[d] = v; if (d === top) topPts += v; else mid += v; if (q && q < bestPos) bestPos = q; });
    let ok = true, last = 0, seenOut = false;
    for (const d of five) { const q = place[d]; if (!q) { seenOut = true; continue; } if (seenOut || q < last) { ok = false; break; } last = q; }
    const guess = parseInt(String(k.best_finish || "").replace(/[^0-9]/g, ""), 10);
    const ob = ok ? 6 : 0, bf = Number.isFinite(guess) && guess === bestPos ? 3 : 0;
    return { ...s, top_pick_pts: topPts, midfield_pts: mid, order_bonus: ob, best_finish_bonus: bf, driver_pts: JSON.stringify(dp),
      part: topPts + mid + ob + bf, at: k.submitted_at || "9" };
  });
  rows.forEach(r => { r.tot = r.part + (r.pit_individual_pts || 0); r.weekly_bonus_pts = 0; });
  rows.slice().sort((a, b) => (b.tot - a.tot) || (b.part - a.part) || ((b.order_bonus || 0) - (a.order_bonus || 0)) || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(0, WEEKLY.length).forEach((r, i) => { r.weekly_bonus_pts = WEEKLY[i]; });
  rows.forEach(r => { r.total_pts = r.tot + r.weekly_bonus_pts; });
  return rows;
}
// The check: the real order has to give back what Admin wrote.
const real = (result.finishing_order || []).map(C);
const FIELDS = ["top_pick_pts", "midfield_pts", "order_bonus", "best_finish_bonus", "weekly_bonus_pts", "total_pts"];
const off = rescore(real).flatMap(r => { const s = mine.find(x => x.id === r.id); return FIELDS.filter(f => (r[f] || 0) !== (s[f] || 0)).map(f => `${nameOf[r.player_id]} ${f}: ${r[f]} here, ${s[f]} scored`); });
if (off.length) { console.error(`the real order does not give back Admin's rows:\n${off.join("\n")}`); process.exit(1); }
console.log(`check passed: the real order gives back all ${mine.length} of Admin's rows`);

/* ------------------------------------------------------------ the tables */
const rest = scores.filter(s => s.race_id !== race.id);
const fixtures = schedule.filter(m => m.race_id === race.id);
function world(order) {
  const rows = rescore(order), db = { players, teams, races, schedule, scores: [...rest, ...rows] };
  const table = buildTeamTable(db, { fromRound: FIRST_H2_ROUND }), playerRows = buildPlayerTable(db);
  const Cd = table.filter(r => r.division === "championship"), Sd = table.filter(r => r.division === "second");
  const swap = Cd[7] && Sd[4] && Sd[4].avgRaw > Cd[7].avgRaw;
  const up = Sd.filter((r, i) => ZONES.second.up.includes(i + 1) || (swap && i === 4)).map(r => r.id);
  const down = Cd.filter((r, i) => ZONES.championship.down.includes(i + 1) || (swap && i === 7)).map(r => r.id);
  const scoreOf = Object.fromEntries(rows.map(r => [r.player_id, r]));
  const weekPlace = Object.fromEntries(rows.slice().sort((a, b) => b.total_pts - a.total_pts).map((r, i, a) => [r.player_id, 1 + a.findIndex(x => x.total_pts === r.total_pts)]));
  const teamWeek = t => { const w = t.weeks.find(x => x.round === ROUND); return w || {}; };
  return {
    order,
    players: Object.fromEntries(playerRows.map((r, i) => [r.name, { place: i + 1, pts: r.pts, week: scoreOf[r.id] ? scoreOf[r.id].total_pts : null, weekPlace: weekPlace[r.id] || null }])),
    teams: Object.fromEntries(table.map(r => { const d = r.division === "championship" ? Cd : Sd, w = teamWeek(r);
      return [r.id, { short: r.short, division: r.division, place: d.indexOf(r) + 1, pts: r.pts, weekPts: w.teamPts ?? null, score: w.score ?? null, opp: w.oppScore ?? null,
        res: w.score == null ? null : w.score > w.oppScore ? "W" : w.score < w.oppScore ? "L" : "D", up: up.includes(r.id), down: down.includes(r.id) }]; })),
    champion: playerRows[0].name, top12: playerRows.slice(0, 12).map(r => r.name),
    title: Cd[0].short, second: Sd[0].short, up: up.map(id => table.find(r => r.id === id).short), down: down.map(id => table.find(r => r.id === id).short),
  };
}
const actual = world(real);
const diff = w => {
  const out = [];
  if (w.champion !== actual.champion) out.push(`player champion ${w.champion} (was ${actual.champion})`);
  if (w.title !== actual.title) out.push(`Championship Division ${w.title} (was ${actual.title})`);
  if (w.second !== actual.second) out.push(`Second Division ${w.second} (was ${actual.second})`);
  const set = (a, b) => a.filter(x => !b.includes(x));
  if (set(w.top12, actual.top12).length) out.push(`top 12 in ${set(w.top12, actual.top12).join(", ")}, out ${set(actual.top12, w.top12).join(", ")}`);
  if (set(w.up, actual.up).length) out.push(`promoted ${set(w.up, actual.up).join(", ")} for ${set(actual.up, w.up).join(", ")}`);
  if (set(w.down, actual.down).length) out.push(`relegated ${set(w.down, actual.down).join(", ")} for ${set(actual.down, w.down).join(", ")}`);
  const flips = Object.keys(w.teams).filter(id => w.teams[id].res !== actual.teams[id].res && w.teams[id].res === "W").map(id => `${w.teams[id].short} beat ${(() => { const m = fixtures.find(x => x.home_team_id === id || x.away_team_id === id); const o = m.home_team_id === id ? m.away_team_id : m.home_team_id; return w.teams[o].short; })()}`);
  const draws = Object.keys(w.teams).filter(id => w.teams[id].res !== actual.teams[id].res && w.teams[id].res === "D").map(id => w.teams[id].short);
  if (flips.length) out.push(`matchups flipped: ${flips.join("; ")}`);
  if (draws.length) out.push(`matchups drawn: ${draws.join(" and ")}`);
  const moved = Object.keys(w.teams).filter(id => w.teams[id].place !== actual.teams[id].place).length;
  const pmoved = Object.keys(w.players).filter(n => w.players[n].place !== actual.players[n].place).length;
  out.push(`${moved} teams and ${pmoved} players in a different place`);
  return out;
};
// What goes in the file: every lap's order and outcomes, and the whole table
// for the finish and for ten and five laps before it.
const slim = w => ({ order: w.order.slice(0, 13), verstappen: w.order.indexOf("Max Verstappen") + 1, champion: w.champion, title: w.title, second: w.second, up: w.up, down: w.down, top12: w.top12 });
const full = w => ({ ...slim(w),
  players: Object.fromEntries(Object.entries(w.players).map(([n, p]) => [n, { place: p.place, pts: p.pts, week: p.week }])),
  teams: Object.fromEntries(Object.entries(w.teams).map(([id, t]) => [id, { short: t.short, division: t.division, place: t.place, pts: t.pts, res: t.res }])) });
const DETAIL = [TOTAL - 10, TOTAL - 5];
const worlds = {};
const out = { round: ROUND, race: race.race_name, total: TOTAL, session: sk, made: new Date().toISOString().slice(0, 10), actual: full(actual), laps: {}, turns: [] };
for (let L = TOTAL - BACK; L < TOTAL; L++) {
  const w = worlds[L] = world(orderAt(L));
  out.laps[L] = DETAIL.includes(L) ? full(w) : slim(w);
  console.log(`\nwith ${L} laps run (${TOTAL - L} from the finish): leader ${w.order[0]}, Verstappen P${out.laps[L].verstappen}\n  ${diff(w).join("\n  ")}`);
}
worlds[TOTAL] = actual;
// The lap each outcome became what it is: the last lap it was something else,
// plus one, with the passes for a points place made on that lap.
const KEYS = { champion: w => w.champion, title: w => w.title, second: w => w.second, up: w => w.up.slice().sort().join("|"), down: w => w.down.slice().sort().join("|"), top12: w => w.top12.slice().sort().join("|") };
const only = (a, b) => a.filter(x => !b.includes(x));
for (const [key, read] of Object.entries(KEYS)) {
  let L = TOTAL - 1; while (L >= TOTAL - BACK && read(worlds[L]) === read(actual)) L--;
  if (L < TOTAL - BACK) continue;
  if (L === TOTAL - BACK) console.log(`${key}: different as far back as the file goes`);
  const was = worlds[L], lap = L + 1, a = was.order, b = worlds[lap].order;
  const passes = b.slice(0, 10).map((d, i) => ({ driver: d, to: i + 1, from: a.indexOf(d) + 1, passed: a[i] })).filter(x => x.from > x.to);
  const list = k => ({ before: only(was[k], actual[k]), after: only(actual[k], was[k]) });
  out.turns.push({ key, lap, passes, ...(key === "up" || key === "down" || key === "top12" ? list(key) : { before: [was[key]], after: [actual[key]] }) });
}
out.turns.sort((x, y) => x.lap - y.lap);
console.log("\nturns:\n" + out.turns.map(t => `  lap ${t.lap} ${t.key}: ${t.before.join(", ")} -> ${t.after.join(", ")} | ${t.passes.map(x => `${x.driver} P${x.from} to P${x.to} past ${x.passed}`).join("; ")}`).join("\n"));
if (process.argv.includes("--dry")) process.exit(0);
writeFileSync(new URL("../src/lateLaps.json", import.meta.url), JSON.stringify(out));
console.log(`\nwrote src/lateLaps.json`);
