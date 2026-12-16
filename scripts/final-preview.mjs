// The last race, played 40,000 times before it happens. Writes
// src/finalPreview.json, which src/FinalPreview.jsx draws as three decks: the
// race for the Championship Division, promotion and relegation, and Harold.
//
//   node scripts/final-quali.mjs                                  the grid, once qualifying is over
//   node --env-file=.env.local scripts/final-preview.mjs          reads the live league, writes the json
//
// Read only: nothing is written to the database.
//
// What is known the night before: the table, the round 23 matchups, every
// pick (the deadline has gone) and the grid. What is not: the race and the
// stop. So the race is drawn from the grid and the stop from this season's
// stops, each pick is scored by Admin's rules, the week's championship points
// go out by teamTable.js's chain, and the tables are read at the end.
//
// The race model, fitted here on this season: a driver's finishing place among
// the classified cars is a straight line on where he qualified that day and
// where he has qualified all year, plus noise the size of what the line
// misses. Retirements are separate: each driver's own rate this season, pulled
// most of the way to the field's.
//
// A player with no picks in gets Fernolo's hand, drawn fresh in every run,
// because that is what has happened to every missed week since round 12.
import { readFileSync, writeFileSync } from "node:fs";
import { buildTeamTable, FIRST_H2_ROUND } from "../src/teamTable.js";
import { buildPlayerTable, RACE_LABEL } from "../src/playerTable.js";
import { buildPlayerCard } from "../src/playerCard.js";
import { boxBoxLine, boxBoxSide, needlePoints } from "../src/pitStop.js";
import { canonicalName, TEAM_BY_NAME as CAR_OF } from "../src/drivers.js";
import { shortOf, codeOf } from "../src/teams.js";

const SIMS = Number(process.env.SIMS || 40000);
const ROUND = 23;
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

const [players, teams, races, scores, schedule, picks, results] = await Promise.all([
  all("players", "id", "id,name,photo_url,nation"), all("teams"), all("races", "round"), all("scores"),
  all("schedule"), all("picks"), all("results", "race_id"),
]);
const db = { players, teams, races, scores, schedule };
const race = races.find(r => r.round === ROUND);
const roundOf = Object.fromEntries(races.map(r => [r.id, r.round]));
const nameOf = Object.fromEntries(players.map(p => [p.id, p.name]));
const scoredRounds = new Set(scores.map(s => roundOf[s.race_id]));
if (scoredRounds.has(ROUND)) { console.log(`Round ${ROUND} is scored. Nothing to preview.`); process.exit(0); }

/* ------------------------------------------------------------ the grid */
const quali = JSON.parse(readFileSync(new URL("./final-quali.json", import.meta.url), "utf8"));
const C = n => canonicalName(n === "Kimi Antonelli" ? "Andrea Kimi Antonelli" : n === "Alexander Albon" ? "Alex Albon" : n) || n;
const sessions = Object.values(quali.sessions).filter(s => s.order.length).sort((a, b) => new Date(a.date) - new Date(b.date));
if (sessions.length !== ROUND) throw new Error(`expected ${ROUND} qualifying sessions with an order, found ${sessions.length}`);
// OpenF1 writes "RT" for a driver who set no time. He starts at the back.
sessions.forEach(s => s.order.forEach(o => { if (!Number.isFinite(o.pos)) o.pos = s.order.length; }));
const gridOf = sessions.map(s => Object.fromEntries(s.order.map(o => [C(o.name), o.pos])));   // [round - 1] -> { driver: place }
const today = sessions[ROUND - 1];
const GRID = today.order.map(o => ({ name: C(o.name), pos: o.pos, team: o.team, best: o.best }));
const DRIVERS = GRID.map(g => g.name);
const D = DRIVERS.length;
const dIdx = Object.fromEntries(DRIVERS.map((n, i) => [n, i]));

// Where a driver has qualified all year, leaving out the round in question.
const formOf = (name, skip) => {
  const v = gridOf.map((g, i) => (i === skip ? null : g[name])).filter(x => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 16;
};

/* ------------------------------------------------------------ the fit */
// Rounds 13 on hold the classified cars only, so a driver missing from one
// retired. Round 12 lists all 22 and cannot say who did.
const fitRounds = results.map(r => ({ round: roundOf[r.race_id], order: (r.finishing_order || []).map(C) }))
  .filter(r => r.round >= 13 && r.round < ROUND && r.order.length >= 10).sort((a, b) => a.round - b.round);
const X = [], Y = [];
const starts = {}, outs = {};
fitRounds.forEach(({ round, order }) => {
  const g = gridOf[round - 1];
  Object.keys(g).forEach(n => { starts[n] = (starts[n] || 0) + 1; if (!order.includes(n)) outs[n] = (outs[n] || 0) + 1; });
  order.forEach((n, i) => { if (g[n] != null) { X.push([g[n], formOf(n, round - 1)]); Y.push(i + 1); } });
});
// Two-variable least squares.
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const mx0 = mean(X.map(x => x[0])), mx1 = mean(X.map(x => x[1])), my = mean(Y);
let s00 = 0, s01 = 0, s11 = 0, s0y = 0, s1y = 0;
X.forEach((x, i) => { const a = x[0] - mx0, b = x[1] - mx1, y = Y[i] - my; s00 += a * a; s01 += a * b; s11 += b * b; s0y += a * y; s1y += b * y; });
const det = s00 * s11 - s01 * s01;
const A = (s0y * s11 - s1y * s01) / det, B = (s1y * s00 - s0y * s01) / det;
const resid = X.map((x, i) => Y[i] - my - A * (x[0] - mx0) - B * (x[1] - mx1));
const SIGMA = Math.sqrt(resid.reduce((a, r) => a + r * r, 0) / (resid.length - 3));
const totStarts = Object.values(starts).reduce((a, b) => a + b, 0), totOuts = Object.values(outs).reduce((a, b) => a + b, 0);
const P_OUT = totOuts / totStarts, SHRINK = 20;
const pOut = DRIVERS.map(n => ((outs[n] || 0) + SHRINK * P_OUT) / ((starts[n] || 0) + SHRINK));
const base = DRIVERS.map((n, i) => A * GRID[i].pos + B * formOf(n, ROUND - 1));
console.log(`fit on ${fitRounds.length} races, ${X.length} finishes: place = ${A.toFixed(2)} x grid + ${B.toFixed(2)} x season grid, noise ${SIGMA.toFixed(2)}; retirements ${(P_OUT * 100).toFixed(1)}%`);

/* ------------------------------------------------------------ the stop */
// This season's scored first stops, all teams. A stop is drawn from them with
// a few hundredths either way.
const STOPS = results.filter(r => roundOf[r.race_id] < ROUND && r.pit_stop_time != null).map(r => Number(r.pit_stop_time)).sort((a, b) => a - b);
const P_NO_STOP = 0.02;

/* ------------------------------------------------------------ the league */
const h2 = buildTeamTable(db, { fromRound: FIRST_H2_ROUND });
const playerRows = buildPlayerTable(db);
// Champ points after each second-half race, for the line charts: the table
// built again for every round it has, so the lines are the table's own sums.
const RUN_ROUNDS = [...new Set(scores.map(s => roundOf[s.race_id]))].filter(r => r >= FIRST_H2_ROUND && r < ROUND).sort((a, b) => a - b);
const runOf = Object.fromEntries(h2.map(r => [r.id, []]));
for (const R of RUN_ROUNDS) {
  const at = buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: R });
  for (const r of at) runOf[r.id].push(r.pts);
}
for (const r of h2) if (runOf[r.id][runOf[r.id].length - 1] !== r.pts) throw new Error(`${r.name}: points by week end on ${runOf[r.id].slice(-1)} and the table says ${r.pts}`);
const fixtures = schedule.filter(m => m.race_id === race.id);
if (fixtures.length !== 12) throw new Error(`round ${ROUND} has ${fixtures.length} matchups drawn`);
const pickOf = Object.fromEntries(picks.filter(p => p.race_id === race.id).map(p => [p.player_id, p]));
const TOP_POOL = (race.top_drivers || []).map(C), MID_POOL = (race.mid_drivers || []).map(C);
const P = players.length, pIdx = Object.fromEntries(players.map((p, i) => [p.id, i]));
const T = h2.length, tIdx = Object.fromEntries(h2.map((r, i) => [r.id, i]));
const divOf = h2.map(r => r.division);
const hand = players.map(p => {
  const k = pickOf[p.id];
  if (!k) return null;
  const order = (k.finishing_order || []).map(C).map(n => dIdx[n]);
  const best = parseInt(String(k.best_finish || "").replace(/[^0-9]/g, ""), 10);
  return { order, top: dIdx[C(k.top_pick)], best: Number.isFinite(best) ? best : null,
    pit: k.pit_guess == null || k.pit_guess === "" ? null : Number(k.pit_guess), at: k.submitted_at || "9", auto: !!k.auto };
});
const noPick = players.filter((p, i) => !hand[i]).map(p => p.name);
console.log(`no picks in: ${noPick.join(", ") || "nobody"}`);

const F1 = [0, 25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const WIN_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0];
const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const flipOf = h2.map(r => hashStr(r.id + race.id));
const WEEKLY = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

// mulberry32, seeded, so the same table and picks give the same numbers.
let seed = 20261206;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const fernolo = () => {
  const order = shuffle([...shuffle(TOP_POOL).slice(0, 1), ...shuffle(MID_POOL).slice(0, 4)]).map(n => dIdx[n]);
  return { order, top: order[0], best: Math.floor(rnd() * 10) + 1, pit: Math.round((1.5 + rnd() * 3) * 10) / 10, at: "8", auto: true };
};

const teamOfPlayer = new Array(P).fill(-1);
h2.forEach((r, ti) => { [r.p1Id, r.p2Id].forEach(id => { if (pIdx[id] != null) teamOfPlayer[pIdx[id]] = ti; }); });
const fx = fixtures.map(m => ({ over: tIdx[m.home_team_id], under: tIdx[m.away_team_id] }));
const seat = h2.map(r => [pIdx[r.p1Id], pIdx[r.p2Id]]);
const seasonSum = h2.map(r => r.avgRaw * r.played), seasonN = h2.map(r => r.played);
const rowOfPlayer = Object.fromEntries(playerRows.map(r => [r.id, r]));

/* ------------------------------------------------------------ the runs */
const TITLE = ["TNT", "CAR", "EBR"].map(c => h2.findIndex(r => r.code === c));
const iRus = dIdx["George Russell"], iVer = dIdx["Max Verstappen"];
const out = {
  place: h2.map(() => new Array(12).fill(0)), win: new Array(T).fill(0), draw: new Array(T).fill(0),
  box: new Array(T).fill(0), boxLose: new Array(T).fill(0), score: new Array(T).fill(0), weekPts: new Array(T).fill(0),
  up: new Array(T).fill(0), swap: 0,
  pFirst: new Array(P).fill(0), pTop3: new Array(P).fill(0), pTop12: new Array(P).fill(0), pWeek: new Array(P).fill(0), pScore: new Array(P).fill(0),
  dWin: new Array(D).fill(0), dPod: new Array(D).fill(0), dPts: new Array(D).fill(0), dOut: new Array(D).fill(0), dTop10: new Array(D).fill(0), dPlace: new Array(D).fill(0),
  rusAhead: 0, verAhead: 0,
  stopUnder: {},
};
// Kept a run at a time for the questions asked afterwards.
const posLog = new Int8Array(SIMS * D), champLog = new Int8Array(SIMS), resLog = new Int8Array(SIMS * 3), boxLog = new Int8Array(SIMS * 3);
const stopLog = new Float32Array(SIMS), ptsLog = new Int16Array(SIMS * 3), weekRankLog = new Int8Array(SIMS * 3);
const upLog = new Uint8Array(SIMS * T), wonLog = new Int8Array(SIMS * T);

const pos = new Int8Array(D), lat = new Float64Array(D), idx = Array.from({ length: D }, (_, i) => i);
const part = new Float64Array(P), tot = new Float64Array(P), orderB = new Int8Array(P), midP = new Float64Array(P), needle = new Int8Array(P);
const tScore = new Float64Array(T), tOpp = new Float64Array(T), tBox = new Int8Array(T), tWon = new Int8Array(T), tOrd = new Float64Array(T), tMid = new Float64Array(T), tBest = new Float64Array(T), tPts = new Float64Array(T);
const sim = new Array(P);

for (let it = 0; it < SIMS; it++) {
  // The race.
  for (let i = 0; i < D; i++) lat[i] = rnd() < pOut[i] ? 1e6 + rnd() : base[i] + SIGMA * gauss();
  idx.sort((a, b) => lat[a] - lat[b]);
  for (let k = 0; k < D; k++) pos[idx[k]] = lat[idx[k]] >= 1e6 ? -1 : k + 1;
  for (let i = 0; i < D; i++) {
    posLog[it * D + i] = pos[i];
    if (pos[i] === 1) out.dWin[i]++;
    if (pos[i] > 0 && pos[i] <= 3) out.dPod[i]++;
    if (pos[i] > 0 && pos[i] <= 10) out.dTop10[i]++;
    if (pos[i] < 0) out.dOut[i]++; else out.dPlace[i] += pos[i];
    out.dPts[i] += pos[i] < 0 ? -1 : (F1[pos[i]] || 0);
  }
  const rk = i => (pos[i] < 0 ? 99 : pos[i]);
  if (rk(iRus) < rk(iVer)) out.rusAhead++; else if (rk(iVer) < rk(iRus)) out.verAhead++;
  // The stop.
  const stop = rnd() < P_NO_STOP ? null : Math.max(1.6, Math.round((STOPS[Math.floor(rnd() * STOPS.length)] + 0.06 * gauss()) * 100) / 100);
  stopLog[it] = stop == null ? -1 : stop;

  // Every hand, by Admin's rules.
  for (let p = 0; p < P; p++) {
    const h = hand[p] || fernolo();
    sim[p] = h;
    let sum = 0, mid = 0, bestPos = 99;
    for (let k = 0; k < h.order.length; k++) {
      const d = h.order[k], v = pos[d] < 0 ? -1 : (F1[pos[d]] || 0);
      sum += v; if (d !== h.top) mid += v;
      if (pos[d] > 0 && pos[d] < bestPos) bestPos = pos[d];
    }
    // The order bonus: the five in the order they finished, retirements last
    // and interchangeable.
    let ok = true, lastPos = 0, seenOut = false;
    for (let k = 0; k < h.order.length; k++) {
      const q = pos[h.order[k]];
      if (q < 0) { seenOut = true; continue; }
      if (seenOut || q < lastPos) { ok = false; break; }
      lastPos = q;
    }
    const ob = ok ? 6 : 0, bf = h.best != null && h.best === bestPos ? 3 : 0;
    orderB[p] = ob; midP[p] = mid;
    part[p] = sum + ob + bf;
    needle[p] = h.pit != null && stop != null ? needlePoints(h.pit, stop) : 0;
    tot[p] = part[p] + needle[p];
  }
  // The weekly top ten, on the rules page's chain.
  const ranked = Array.from({ length: P }, (_, i) => i).sort((a, b) =>
    (tot[b] - tot[a]) || (part[b] - part[a]) || (orderB[b] - orderB[a]) || (sim[a].at < sim[b].at ? -1 : sim[a].at > sim[b].at ? 1 : 0));
  for (let k = 0; k < WEEKLY.length; k++) tot[ranked[k]] += WEEKLY[k];
  out.pWeek[ranked[0]]++;
  for (let p = 0; p < P; p++) out.pScore[p] += tot[p];

  // The team game.
  for (const m of fx) {
    const four = [...seat[m.over], ...seat[m.under]];
    const line = boxBoxLine(four.map(p => sim[p].pit));
    const side = stop == null ? null : boxBoxSide(stop, line);
    const ob = side === "OVER" ? 5 : side === "UNDER" ? -1 : 0, ub = side === "UNDER" ? 5 : side === "OVER" ? -1 : 0;
    const a = m.over, b = m.under;
    tScore[a] = part[seat[a][0]] + part[seat[a][1]] + ob; tScore[b] = part[seat[b][0]] + part[seat[b][1]] + ub;
    tOpp[a] = tScore[b]; tOpp[b] = tScore[a];
    tBox[a] = ob > 0 ? 1 : 0; tBox[b] = ub > 0 ? 1 : 0;
    if (ob > 0) out.box[a]++; if (ub > 0) out.box[b]++;
    if (ob < 0) out.boxLose[a]++; if (ub < 0) out.boxLose[b]++;
    [a, b].forEach(t => {
      tWon[t] = tScore[t] > tOpp[t] ? 1 : tScore[t] < tOpp[t] ? -1 : 0;
      tOrd[t] = orderB[seat[t][0]] + orderB[seat[t][1]];
      tMid[t] = midP[seat[t][0]] + midP[seat[t][1]];
      tBest[t] = Math.max(part[seat[t][0]], part[seat[t][1]]);
      out.score[t] += tScore[t];
      if (tWon[t] > 0) out.win[t]++; else if (tWon[t] === 0) out.draw[t]++;
      wonLog[it * T + t] = tWon[t];
    });
  }
  const final = {};
  for (const div of ["championship", "second"]) {
    const inDiv = []; for (let t = 0; t < T; t++) if (divOf[t] === div) inDiv.push(t);
    const rest = (a, b) => ((tScore[b] - tOpp[b]) - (tScore[a] - tOpp[a])) || (tOrd[b] - tOrd[a]) || (tMid[b] - tMid[a]) || (tBest[b] - tBest[a]) || (flipOf[a] - flipOf[b]);
    const onWin = (a, b) => (tScore[b] - tScore[a]) || (tBox[a] - tBox[b]) || rest(a, b);
    const onDraw = (a, b) => (tBox[b] - tBox[a]) || rest(a, b);
    const week = [...inDiv.filter(t => tWon[t] > 0).sort(onWin), ...inDiv.filter(t => tWon[t] === 0).sort(onDraw), ...inDiv.filter(t => tWon[t] < 0).sort(onWin)];
    week.forEach((t, k) => { tPts[t] = h2[t].pts + WIN_TABLE[k]; out.weekPts[t] += WIN_TABLE[k];
      const j = TITLE.indexOf(t); if (j >= 0) { ptsLog[it * 3 + j] = WIN_TABLE[k]; weekRankLog[it * 3 + j] = k + 1; } });
    const avg = t => (seasonSum[t] + tScore[t]) / (seasonN[t] + 1);
    const table = inDiv.slice().sort((a, b) => (tPts[b] - tPts[a]) || ((h2[b].w + (tWon[b] > 0)) - (h2[a].w + (tWon[a] > 0))) || (avg(b) - avg(a)) || h2[a].name.localeCompare(h2[b].name));
    table.forEach((t, k) => { out.place[t][k]++; });
    final[div] = { table, avg };
  }
  const c = final.championship, s = final.second;
  const swap = s.avg(s.table[4]) > c.avg(c.table[7]);
  if (swap) out.swap++;
  c.table.forEach((t, k) => { if (k < 7 || (k === 7 && !swap)) { out.up[t]++; upLog[it * T + t] = 1; } });
  s.table.forEach((t, k) => { if (k < 4 || (k === 4 && swap)) { out.up[t]++; upLog[it * T + t] = 1; } });
  champLog[it] = TITLE.indexOf(c.table[0]);
  TITLE.forEach((t, j) => { resLog[it * 3 + j] = tWon[t]; boxLog[it * 3 + j] = tBox[t] ? 1 : (stop == null ? 0 : (tScore[t] - part[seat[t][0]] - part[seat[t][1]] < 0 ? -1 : 0)); });

  // The individual game: season points a race, everyone on the same races.
  const final48 = playerRows.map(r => ({ id: r.id, v: (r.pts + tot[pIdx[r.id]]) / (r.races + 1) })).sort((a, b) => b.v - a.v);
  out.pFirst[pIdx[final48[0].id]]++;
  for (let k = 0; k < 12; k++) { out.pTop12[pIdx[final48[k].id]]++; if (k < 3) out.pTop3[pIdx[final48[k].id]]++; }
}

/* ------------------------------------------------------------ reading the runs */
const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
const frac = n => r3(n / SIMS);
const teamOut = h2.map((r, t) => {
  const m = fx.find(x => x.over === t || x.under === t), opp = m.over === t ? m.under : m.over;
  const four = [...seat[m.over], ...seat[m.under]];
  const known = four.every(p => hand[p]);
  return {
    id: r.id, code: r.code, name: r.name, short: r.short, logo: r.logo, division: r.division,
    place: h2.filter(x => x.division === r.division).findIndex(x => x.id === r.id) + 1,
    pts: r.pts, w: r.w, l: r.l, d: r.d, avg: r2(r.avgRaw), run: runOf[r.id],
    opp: h2[opp].code, over: m.over === t,
    line: known ? boxBoxLine(four.map(p => hand[p].pit)) : null,
    pWin: frac(out.win[t]), pDraw: frac(out.draw[t]), pBox: frac(out.box[t]), pBoxLose: frac(out.boxLose[t]),
    expScore: r1(out.score[t] / SIMS), expPts: r1(out.weekPts[t] / SIMS),
    dist: out.place[t].map(frac), title: frac(out.place[t][0]), stays: frac(out.up[t]),
    // The same chance once the team has won its matchup, and once it has lost.
    staysIfWin: (() => { let n = 0, k = 0; for (let it = 0; it < SIMS; it++) if (wonLog[it * T + t] > 0) { n++; k += upLog[it * T + t]; } return n ? r3(k / n) : null; })(),
    staysIfLose: (() => { let n = 0, k = 0; for (let it = 0; it < SIMS; it++) if (wonLog[it * T + t] < 0) { n++; k += upLog[it * T + t]; } return n ? r3(k / n) : null; })(),
    players: seat[t].map(p => ({ name: players[p].name, photo: players[p].photo_url || null, picked: !!hand[p],
      order: hand[p] ? hand[p].order.map(d => DRIVERS[d]) : null, top: hand[p] ? DRIVERS[hand[p].top] : null,
      best: hand[p] ? hand[p].best : null, pit: hand[p] ? hand[p].pit : null })),
  };
});
function r2(v) { return Math.round(v * 100) / 100; }

// The true best and worst place with one round left and the matchups known,
// the same search as lastRoundPlace in src/finishRange.js, which cannot be
// imported here because it reads its json without an import attribute.
const asc = (a, b) => a - b;
const kept = (caps, vals) => { let n = 0, j = 0; for (let i = 0; i < caps.length && j < vals.length; i++) if (vals[j] <= caps[i]) { n++; j++; } return n; };
const raised = (needs, vals) => { let n = 0, j = 0; for (let i = 0; i < needs.length; i++) { while (j < vals.length && vals[j] < needs[i]) j++; if (j < vals.length) { n++; j++; } } return n; };
const WINV = [25, 18, 15, 12, 10, 8], LOSEV = [6, 4, 2, 1, 0, 0];
function lastRoundPlace(div, pairs, Tm, best) {
  const N = div.length, mine = pairs.find(p => p[0] === Tm || p[1] === Tm), opp = mine[0] === Tm ? mine[1] : mine[0];
  const rest = pairs.filter(p => p !== mine);
  const finalT = div[Tm].pts + (best ? 25 : 0), finalW = div[Tm].w + (best ? 1 : 0);
  let o = best ? N : 0;
  for (let mask = 0; mask < (1 << rest.length); mask++) {
    const winners = [], losers = [];
    rest.forEach((p, k) => { const a = (mask >> k) & 1; winners.push(p[a]); losers.push(p[1 - a]); });
    if (best) {
      losers.push(opp);
      const cap = (i, won) => (finalT - div[i].pts) - (div[i].w + won > finalW ? 1 : 0);
      const k = kept(winners.map(i => cap(i, 1)).sort(asc), WINV.slice(1).sort(asc)) + kept(losers.map(i => cap(i, 0)).sort(asc), LOSEV.slice().sort(asc));
      o = Math.min(o, N - 1 - k);
    } else {
      winners.push(opp);
      const need = (i, won) => (finalT - div[i].pts) + (div[i].w + won < finalW ? 1 : 0);
      const k = raised(winners.map(i => need(i, 1)).sort(asc), WINV.slice().sort(asc)) + raised(losers.map(i => need(i, 0)).sort(asc), LOSEV.slice(0, 5).sort(asc));
      o = Math.max(o, k);
    }
  }
  return o + 1;
}
for (const div of ["championship", "second"]) {
  const rows = h2.filter(r => r.division === div);
  const pairs = fx.filter(m => divOf[m.over] === div).map(m => [rows.findIndex(r => r.id === h2[m.over].id), rows.findIndex(r => r.id === h2[m.under].id)]);
  rows.forEach((r, i) => { const o = teamOut[tIdx[r.id]]; o.best = lastRoundPlace(rows, pairs, i, true); o.worst = lastRoundPlace(rows, pairs, i, false); });
}

/* ---- the title race, asked a question at a time */
const count = test => { const n = [0, 0, 0]; let tot_ = 0; for (let it = 0; it < SIMS; it++) if (test(it)) { tot_++; if (champLog[it] >= 0) n[champLog[it]]++; } return { p: frac(tot_), title: n.map(v => (tot_ ? r3(v / tot_) : 0)) }; };
const rkAt = (it, d) => { const q = posLog[it * D + d]; return q < 0 ? 99 : q; };
const title = {
  teams: TITLE.map(t => h2[t].code),
  rusAhead: count(it => rkAt(it, iRus) < rkAt(it, iVer)),
  verAhead: count(it => rkAt(it, iVer) < rkAt(it, iRus)),
  // TNT and Cal Aggie differ by one driver.
  linAhead: count(it => rkAt(it, dIdx["Arvid Lindblad"]) < rkAt(it, dIdx["Pierre Gasly"])),
  // The what-if card: the title given who finishes ahead in each of the two
  // pairs. R or V, then L or G; a dash is a pair left open.
  what: (() => {
    const iL = dIdx["Arvid Lindblad"], iG = dIdx["Pierre Gasly"];
    const a = { R: it => rkAt(it, iRus) < rkAt(it, iVer), V: it => rkAt(it, iVer) < rkAt(it, iRus), "-": () => true };
    const b = { L: it => rkAt(it, iL) < rkAt(it, iG), G: it => rkAt(it, iG) < rkAt(it, iL), "-": () => true };
    const o = {};
    for (const x of Object.keys(a)) for (const y of Object.keys(b)) o[x + y] = count(it => a[x](it) && b[y](it));
    return o;
  })(),
  gasAhead: count(it => rkAt(it, dIdx["Pierre Gasly"]) < rkAt(it, dIdx["Arvid Lindblad"])),
  // Each team's chance given its own matchup.
  ifWin: TITLE.map((t, j) => { const c = count(it => resLog[it * 3 + j] > 0); return { p: c.p, title: c.title[j] }; }),
  ifLose: TITLE.map((t, j) => { const c = count(it => resLog[it * 3 + j] < 0); return { p: c.p, title: c.title[j] }; }),
  ifBox: TITLE.map((t, j) => { const c = count(it => boxLog[it * 3 + j] > 0); return { p: c.p, title: c.title[j] }; }),
  ifNoBox: TITLE.map((t, j) => { const c = count(it => boxLog[it * 3 + j] <= 0); return { p: c.p, title: c.title[j] }; }),
  // The eight ways the three matchups can fall, the likeliest first.
  combos: (() => {
    const m = {};
    for (let it = 0; it < SIMS; it++) {
      const k = [0, 1, 2].map(j => (resLog[it * 3 + j] > 0 ? "W" : resLog[it * 3 + j] < 0 ? "L" : "D")).join("");
      (m[k] = m[k] || { n: 0, t: [0, 0, 0] }).n++; if (champLog[it] >= 0) m[k].t[champLog[it]]++;
    }
    return Object.entries(m).map(([k, v]) => ({ key: k, p: frac(v.n), title: v.t.map(x => r3(x / v.n)) })).sort((a, b) => b.p - a.p);
  })(),
  // Championship points the three take from the week, when each wins it all.
  champWeek: TITLE.map((t, j) => { let s = 0, n = 0; for (let it = 0; it < SIMS; it++) if (champLog[it] === j) { s += ptsLog[it * 3 + j]; n++; } return n ? r1(s / n) : null; }),
};
// Who each of the three is cheering for: the team's chance when a driver has
// a better race than his own middle run, against when he has a worse one.
const medPos = DRIVERS.map((n, d) => { const v = []; for (let it = 0; it < SIMS; it += 7) v.push(rkAt(it, d)); v.sort(asc); return v[Math.floor(v.length / 2)]; });
title.cheer = TITLE.map((t, j) => DRIVERS.map((n, d) => {
  let gn = 0, gt = 0, bn = 0, bt = 0;
  for (let it = 0; it < SIMS; it++) { const q = rkAt(it, d); if (q < medPos[d]) { gn++; if (champLog[it] === j) gt++; } else if (q > medPos[d]) { bn++; if (champLog[it] === j) bt++; } }
  return { driver: n, good: gn ? r3(gt / gn) : null, bad: bn ? r3(bt / bn) : null, lift: gn && bn ? r3(gt / gn - bt / bn) : 0 };
}).sort((a, b) => b.lift - a.lift));
// The stop against each line.
title.stop = TITLE.map(t => { const o = teamOut[t]; return { code: o.code, line: o.line, pBox: o.pBox, pBoxLose: o.pBoxLose }; });

/* ---- up and down: the same question for every team near a line */
const cheerFor = (t, test) => DRIVERS.map((n, d) => {
  let gn = 0, gt = 0, bn = 0, bt = 0;
  for (let it = 0; it < SIMS; it++) { const q = rkAt(it, d), hit = test(it); if (q < medPos[d]) { gn++; if (hit) gt++; } else if (q > medPos[d]) { bn++; if (hit) bt++; } }
  return { driver: n, lift: gn && bn ? r3(gt / gn - bt / bn) : 0 };
}).sort((a, b) => b.lift - a.lift);
const upCheer = {};
teamOut.forEach((o, t) => { if (o.stays > 0.005 && o.stays < 0.995) upCheer[o.code] = cheerFor(t, it => upLog[it * T + t] === 1).filter(x => Math.abs(x.lift) >= 0.03).slice(0, 8); });

/* ---- drivers */
const drivers = GRID.map((g, d) => ({
  name: g.name, grid: g.pos, team: CAR_OF[g.name] || g.team, lap: g.best,
  pool: TOP_POOL.includes(g.name) ? "top" : MID_POOL.includes(g.name) ? "mid" : null,
  pWin: frac(out.dWin[d]), pPodium: frac(out.dPod[d]), pTop10: frac(out.dTop10[d]), pOut: frac(out.dOut[d]),
  expPts: r1(out.dPts[d] / SIMS), expPlace: r1(out.dPlace[d] / Math.max(1, SIMS - out.dOut[d])),
  heldBy: players.filter((p, i) => hand[i] && hand[i].order.includes(d)).length,
  topBy: players.filter((p, i) => hand[i] && hand[i].top === d).length,
}));

/* ---- the individual game and Harold */
const lead = playerRows[0];
const playersOut = playerRows.map((r, i) => {
  const p = pIdx[r.id];
  return { id: r.id, name: r.name, photo: r.photo || null, team: r.teamName ? shortOf(r.teamName) : null, teamCode: r.teamCode || null,
    place: i + 1, pts: r.pts, races: r.races, avg: r.avg, behind: lead.pts - r.pts,
    pFirst: frac(out.pFirst[p]), pTop3: frac(out.pTop3[p]), pTop12: frac(out.pTop12[p]), pWeek: frac(out.pWeek[p]), expWeek: r1(out.pScore[p] / SIMS) };
});
// The most a chaser can make up on the leader tomorrow, the picks being what
// they are: each driver only the chaser holds at his best and each only the
// leader holds retired, then every bonus going one way.
const leadHand = hand[pIdx[lead.id]];
const maxGain = r => {
  const h = hand[pIdx[r.id]];
  if (!h || !leadHand) return 104 + 5;
  const mine = h.order.filter(d => !leadHand.order.includes(d)).length;
  const best = [25, 18, 15, 12, 10].slice(0, mine).reduce((a, b) => a + b, 0) + mine;   // theirs score, his each lose a point
  return best + 6 + 3 + 5 + 10;   // the order bonus, the best finish, the needle and the week's ten, all to the chaser and none to him
};
const chasers = playerRows.slice(1, 8).map(r => {
  const h = hand[pIdx[r.id]];
  return { name: r.name, photo: r.photo || null, behind: lead.pts - r.pts, maxGain: maxGain(r),
    same: h && leadHand ? h.order.filter(d => leadHand.order.includes(d)).length : null,
    order: h ? h.order.map(d => DRIVERS[d]) : null };
});
const clinched = playerRows.slice(1).every(r => maxGain(r) < lead.pts - r.pts);

const totalOf = s => (s.top_pick_pts || 0) + (s.midfield_pts || 0) + (s.order_bonus || 0) + (s.best_finish_bonus || 0) + (s.pit_individual_pts || 0) + (s.weekly_bonus_pts || 0);
const scoredList = [...scoredRounds].sort(asc);
const byRound = scoredList.map(rd => {
  const rid = races.find(r => r.round === rd).id;
  const wk = scores.filter(s => s.race_id === rid).map(s => ({ pid: s.player_id, v: totalOf(s), s }));
  return { rd, rid, wk, avg: mean(wk.map(x => x.v)), top: Math.max(...wk.map(x => x.v)) };
});
const CATS = [["top_pick_pts", "Top pick"], ["midfield_pts", "Midfield"], ["order_bonus", "Order bonus"], ["best_finish_bonus", "Best finish"], ["pit_individual_pts", "The Needle"], ["weekly_bonus_pts", "Weekly top 10"]];
function seasonOf(name) {
  const me = players.find(p => p.name === name);
  const cum = {}; players.forEach(p => { cum[p.id] = 0; });
  const weeks = byRound.map(({ rd, wk, avg, top }) => {
    wk.forEach(x => { cum[x.pid] += x.v; });
    const mine = wk.find(x => x.pid === me.id);
    const place = mine ? wk.filter(x => x.v > mine.v).length + 1 : null;
    const table = Object.entries(cum).sort((a, b) => b[1] - a[1]);
    const at = table.findIndex(x => x[0] === me.id) + 1;
    const other = table[at === 1 ? 1 : 0];
    return { round: rd, name: RACE_LABEL[rd] || races.find(r => r.round === rd).race_name.replace(/\s*Grand Prix$/, ""), score: mine ? mine.v : null, place, avg: r1(avg), top,
      total: cum[me.id], tablePlace: at, gap: cum[me.id] - other[1], rival: nameOf[other[0]] };
  });
  const sums = pid => Object.fromEntries(CATS.map(([k]) => [k, scores.filter(s => s.player_id === pid).reduce((a, s) => a + (s[k] || 0), 0)]));
  const mineSums = sums(me.id), allSums = players.map(p => sums(p.id));
  const cats = CATS.map(([k, label]) => ({ key: k, label, pts: mineSums[k], avg: r1(mean(allSums.map(s => s[k]))),
    rank: allSums.filter(s => s[k] > mineSums[k]).length + 1 }));
  const myPicks = picks.filter(p => p.player_id === me.id && scoredRounds.has(roundOf[p.race_id]));
  const tally = list => Object.entries(list.reduce((m, n) => { m[n] = (m[n] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([driver, n]) => ({ driver, n }));
  const myScores = scores.filter(s => s.player_id === me.id);
  return { weeks, cats,
    tops: tally(myPicks.map(p => C(p.top_pick))),
    mids: tally(myPicks.flatMap(p => (p.finishing_order || []).map(C).filter(d => d !== C(p.top_pick)))),
    orders: myScores.filter(s => (s.order_bonus || 0) > 0).length,
    bestHits: myScores.filter(s => (s.best_finish_bonus || 0) > 0).length,
    needleAvg: r2(mean(myScores.map(s => s.pit_individual_pts || 0))),
    autos: myPicks.filter(p => p.auto).length,
    leagueOrders: r1(mean(players.map(p => scores.filter(s => s.player_id === p.id && (s.order_bonus || 0) > 0).length))),
    leagueBestHits: r1(mean(players.map(p => scores.filter(s => s.player_id === p.id && (s.best_finish_bonus || 0) > 0).length))),
  };
}
const card = buildPlayerCard(db, lead.name);
const leadTeam = teamOut.find(t => t.players.some(p => p.name === lead.name));
const mateRow = playerRows.find(r => r.name === leadTeam.players.find(p => p.name !== lead.name).name);
const harold = {
  name: lead.name, photo: lead.photo || null, pts: lead.pts, avg: lead.avg, races: lead.races,
  wins: lead.p1, seconds: lead.p2, thirds: lead.p3, top10: lead.top10,
  clinched, chasers, season: seasonOf(lead.name),
  style: card.style || null, slogan: card.slogan || null,
  career: (card.career.seasons || []).map(s => ({ year: s.year, place: s.place, pts: s.pts, wins: s.wins, podiums: s.podiums, ppr: s.ppr, champion: !!s.champion, live: !!s.live })),
  titles: card.career.titles || [],
  team: { code: leadTeam.code, name: leadTeam.name, short: leadTeam.short, logo: leadTeam.logo, pts: leadTeam.pts, place: leadTeam.place,
    w: leadTeam.w, l: leadTeam.l, division: leadTeam.division,
    lead: leadTeam.pts - h2.filter(r => r.division === leadTeam.division)[1].pts,
    mate: { name: mateRow.name, photo: mateRow.photo || null, place: playerRows.indexOf(mateRow) + 1, pts: mateRow.pts } },
  tomorrow: { order: leadHand ? leadHand.order.map(d => DRIVERS[d]) : null, best: leadHand ? leadHand.best : null, pit: leadHand ? leadHand.pit : null },
};

const json = {
  built: new Date().toISOString(), rounds: RUN_ROUNDS, round: ROUND, race: race.race_name, sims: SIMS,
  question: race.pit_stop_question,
  model: { a: r2(A), b: r2(B), sigma: r2(SIGMA), pOut: r3(P_OUT), races: fitRounds.length },
  stops: STOPS, noPick,
  pRusAhead: frac(out.rusAhead), pVerAhead: frac(out.verAhead),
  drivers, teams: teamOut, swap: frac(out.swap), title, upCheer, players: playersOut, harold,
};
writeFileSync(new URL("../src/finalPreview.json", import.meta.url), JSON.stringify(json, null, 1));

/* ------------------------------------------------------------ a look */
const pc = v => `${(v * 100).toFixed(1)}%`.padStart(6);
console.log("\ndrivers            grid  win   podium  top10  out   pts");
drivers.forEach(d => console.log(d.name.padEnd(24), String(d.grid).padStart(2), pc(d.pWin), pc(d.pPodium), pc(d.pTop10), pc(d.pOut), String(d.expPts).padStart(5), d.pool || ""));
console.log(`\nRussell ahead of Verstappen ${pc(json.pRusAhead)}, Verstappen ahead ${pc(json.pVerAhead)}`);
for (const div of ["championship", "second"]) {
  console.log(`\n${div}            pts  win   box   title  stays  best-worst  line  exp`);
  teamOut.filter(t => t.division === div).forEach(t => console.log(t.code, t.short.padEnd(14), String(t.pts).padStart(3), pc(t.pWin), pc(t.pBox), pc(t.title), pc(t.stays), `${t.best}-${t.worst}`.padStart(6), String(t.line).padStart(5), t.expScore,
    t.dist.map(v => Math.round(v * 100)).join(" ")));
}
console.log(`swap, 5th up for 8th: ${pc(json.swap)}`);
console.log("\ntitle", JSON.stringify(title, null, 0).slice(0, 2400));
console.log("\nplayers");
playersOut.slice(0, 8).forEach(p => console.log(p.name.padEnd(22), p.pts, pc(p.pFirst), pc(p.pTop3), pc(p.pWeek), p.expWeek));
console.log("clinched:", clinched, JSON.stringify(chasers.map(c => [c.name, c.behind, c.maxGain, c.same])));
console.log("\nwrote src/finalPreview.json");
