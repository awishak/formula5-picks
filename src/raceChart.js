// The title race, computed. Pure: no React and no Supabase.
//
// One division's championship points after every scored round of the second
// half, one series a team, so a page can draw the race as lines without
// growing a second copy of the scoring rules. The points and the order at each
// round come from buildTeamTable cut to that round, which is exactly what
// /teams would have shown that week, tiebreaks and all.
import { buildTeamTable, FIRST_H2_ROUND } from "./teamTable.js";
import { colorOf, codeOf, shortOf, displayOf } from "./teams.js";

// "Dutch Grand Prix" reads as "Dutch" on a chart that already says Grand Prix.
export const raceShort = (name) => String(name || "").replace(/\s+Grand Prix$/i, "");

// Places share on level points, the way /teams draws them, so the chart and
// the standings never disagree about who is 4th.
const placesOf = (list) => {
  const out = {};
  list.forEach((r, i) => {
    out[r.id] = (i > 0 && list[i - 1].pts === r.pts) ? out[list[i - 1].id] : i + 1;
  });
  return out;
};

/**
 * @param {object} db { teams, races, scores, schedule } straight from Supabase
 * @param {object} opts { division, fromRound }
 * @returns {{ division, rounds, teams, maxPts }}
 *   rounds  [{ round, name, short }] every scored round in the window, in order
 *   teams   [{ id, name, display, short, code, logo, color, pts, place, series }]
 *           in final table order, series one entry a round:
 *           { round, pts (running total), weekPts, place }
 */
export function buildRaceChart(db, { division = "championship", fromRound = FIRST_H2_ROUND } = {}) {
  const races = db.races || [];
  const scored = new Set((db.scores || []).map(s => s.race_id));
  const rounds = races
    .filter(r => r.round >= fromRound && scored.has(r.id))
    .sort((a, b) => a.round - b.round)
    .map(r => ({ round: r.round, name: r.race_name || `Round ${r.round}`, short: raceShort(r.race_name) || `R${r.round}` }));

  // Seeded on first-half scoring average, the same as /teams, so the order on
  // the morning of round 12 is a real one.
  const firstHalf = buildTeamTable(db, { fromRound: 1, toRound: fromRound - 1 });
  const seed = Object.fromEntries(firstHalf.map(r => [r.id, r.avg]));

  // One table a round. 24 teams by a dozen weeks is cheap, and it keeps the
  // place at every round identical to what the standings page showed then.
  const tables = rounds.map(rd => {
    const list = buildTeamTable(db, { fromRound, toRound: rd.round, seed }).filter(r => r.division === division);
    return { round: rd.round, list, place: placesOf(list) };
  });

  const final = tables.length ? tables[tables.length - 1].list
    : buildTeamTable(db, { fromRound, toRound: 99, seed }).filter(r => r.division === division);
  const finalPlace = placesOf(final);

  const teams = final.map(row => {
    let run = 0;
    const series = tables.map(t => {
      const k = t.list.findIndex(x => x.id === row.id);
      const r = k >= 0 ? t.list[k] : null;
      const wk = r ? r.weeks.find(w => w.round === t.round) : null;
      const weekPts = wk ? wk.teamPts : 0;
      run = r ? r.pts : run;
      // order is the row's index in that round's table, so two teams sharing a
      // place still list in the order the standings page had them.
      return { round: t.round, pts: run, weekPts, place: r ? t.place[r.id] : null, order: k };
    });
    return {
      id: row.id,
      name: row.name,
      display: displayOf(row.name),
      short: shortOf(row.name),
      code: codeOf(row.name) || row.code,
      logo: row.logo,
      color: colorOf(row.name),
      p1Id: row.p1Id, p2Id: row.p2Id,
      pts: row.pts,
      place: finalPlace[row.id],
      w: row.w, l: row.l, d: row.d,
      series,
    };
  });

  const maxPts = Math.max(0, ...teams.map(t => t.pts));
  return { division, rounds, teams, maxPts };
}

// The table as it stood after a given round, for the list under the chart.
export function tableAt(chart, round) {
  const i = chart.rounds.findIndex(r => r.round === round);
  if (i < 0) return chart.teams.map(t => ({ ...t, at: { pts: t.pts, place: t.place, weekPts: 0 } }));
  return chart.teams
    .map(t => ({ ...t, at: t.series[i] }))
    .sort((a, b) => a.at.order - b.at.order);
}
