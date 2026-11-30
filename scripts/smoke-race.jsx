// Renders the title race through react-dom/server and exits non-zero on a
// runtime error or a chart that does not say what it should.
//
// The committed fixture holds one second-half round, so the script also plays
// eight more rounds out of it (every round-12 score row copied onto the next
// race, shuffled by a fixed hash) to prove the chart holds a whole run of lines
// and the table order moves. Nothing in that is real; it only has to render.
import { renderToStaticMarkup } from "react-dom/server";
import fixture from "./weekly-fixture.json";
import { buildRaceChart, tableAt } from "../src/raceChart.js";
import { RaceBoard } from "../src/RacePage.jsx";
import { TEAMS } from "../src/teams.js";

const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function playOut(db, upTo = 21) {
  const r12 = db.races.find(r => r.round === 12);
  const base = db.scores.filter(s => s.race_id === r12.id);
  const scores = [...db.scores];
  const schedule = [...db.schedule];
  for (let round = 13; round <= upTo; round++) {
    const race = db.races.find(r => r.round === round);
    if (!race) continue;
    base.forEach(s => {
      const k = hash(s.player_id + round);
      scores.push({ ...s, id: `${s.id}-${round}`, race_id: race.id,
        top_pick_pts: (k % 26), midfield_pts: ((k >> 5) % 20), order_bonus: (k % 7 === 0 ? 6 : 0),
        best_finish_bonus: (k % 3 === 0 ? 3 : 0), pit_matchup_pts: s.pit_matchup_pts });
    });
    if (!schedule.some(m => m.race_id === race.id)) {
      // Pair the division in a rotating round robin, so every team plays.
      ["championship", "second"].forEach(div => {
        const ids = db.teams.filter(t => (t.division_h2 || t.division) === div).map(t => t.id).sort();
        const rot = [ids[0], ...ids.slice(1).slice((round - 12) % 11), ...ids.slice(1, 1 + (round - 12) % 11)];
        for (let i = 0; i < 6; i++) schedule.push({ race_id: race.id, home_team_id: rot[i], away_team_id: rot[11 - i] });
      });
    }
  }
  return { ...db, scores, schedule };
}

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error("FAIL", msg); } else console.log("ok  ", msg); };

// Every team has a colour, and no two in a division share one.
check(TEAMS.every(t => /^#[0-9a-f]{6}$/.test(t.color)), "every team carries a colour");
check(new Set(TEAMS.map(t => t.color)).size === TEAMS.length, "no two teams share a colour");

const db = { teams: fixture.teams, races: fixture.races, scores: fixture.scores, schedule: fixture.schedule };
const one = buildRaceChart(db);
check(one.rounds.length === 1 && one.rounds[0].round === 12, "fixture gives one scored second-half round");
check(one.teams.length === 12, "twelve teams in the Championship Division");
check(one.teams.every(t => t.series.length === 1), "one point a team");
check(one.teams.reduce((a, t) => a + t.pts, 0) === 101, "round 12 paid 101 champ points");
const html1 = renderToStaticMarkup(<RaceBoard chart={one} myTeamId={one.teams[3].id} />);
check(html1.includes("<svg") && html1.includes("After Round 12"), "one-round chart renders");

const full = buildRaceChart(playOut(db, 21));
check(full.rounds.length === 10, `ten rounds played out (${full.rounds.length})`);
check(full.teams.every(t => t.series.length === 10), "ten points a team");
check(full.teams.every(t => t.series.every((p, i) => i === 0 || p.pts >= t.series[i - 1].pts)), "totals never fall");
check(full.teams.every(t => t.series[9].pts === t.pts), "the last point is the total");
check(full.teams.every((t, i) => i === 0 || t.pts <= full.teams[i - 1].pts), "teams come in table order");
const at15 = tableAt(full, 15);
check(at15.length === 12 && at15.every((t, i) => i === 0 || t.at.place >= at15[i - 1].at.place), "the table after round 15 is in place order");

// Renders differ by who is reading (their row is lit) and by focus.
const a = renderToStaticMarkup(<RaceBoard chart={full} myTeamId={full.teams[0].id} />);
const b = renderToStaticMarkup(<RaceBoard chart={full} myTeamId={full.teams[5].id} />);
const c = renderToStaticMarkup(<RaceBoard chart={full} myTeamId={full.teams[5].id} initialFocus={full.teams[5].id} />);
check(a !== b && b !== c, "renders differ by reader and focus");
check((a.match(/<path /g) || []).length === 24, "twelve lines, each a tube and a bloom");
check(full.teams.every(t => a.includes(t.color)), "every line is in its team's colour");
check(a.includes("Relegated"), "the relegation cut is drawn");
check(a.includes("After Round 21"), "the table opens on the last round");

// No second-half scores at all: the page says so rather than throwing.
const none = buildRaceChart({ ...db, scores: db.scores.filter(s => s.race_id !== db.races.find(r => r.round === 12).id) });
check(none.rounds.length === 0 && renderToStaticMarkup(<RaceBoard chart={none} />).includes("not been scored"), "an unscored half renders a note");

if (fails) { console.error(`${fails} failed`); process.exit(1); }
console.log("smoke:race passed");
