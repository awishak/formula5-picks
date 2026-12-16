// Read-only: the second-half races in both divisions, week by week, as data to
// hand Hedra for an overhead view of all 12 cars (Andrew, 2026-12-16: "i want
// to feed hedra the second half champ div race and the second div race. data
// by week. so that it can make an overhead view of the race of all 12 cars").
//
//   node --env-file=.env.local scripts/hedra-race-data.mjs
//
// A place after a race is the table rebuilt to that round by teamTable.js,
// tiebreaks included, the same way the season deck does it. Writes
// docs/hedra/<division>.json, <division>.csv and <division>.md.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { buildTeamTable, FIRST_H2_ROUND } = await import(join(root, "src/teamTable.js"));
const { codeOf, shortOf } = await import(join(root, "src/teams.js"));
const { default: colors } = await import(join(root, "src/teamColors.json"), { with: { type: "json" } });

const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
// One request returns 1,000 rows at most, so every table is read in pages.
const all = async (t, cols = "*") => {
  let out = [], from = 0;
  for (;;) {
    const { data, error } = await sb.from(t).select(cols).range(from, from + 999);
    if (error) throw error;
    out = out.concat(data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return out;
};
const [teams, races, scores, schedule, players] = await Promise.all(
  [all("teams"), all("races"), all("scores"), all("schedule"), all("players", "id,name")]);
const db = { teams, races, scores, schedule, players };

const final = buildTeamTable(db, { fromRound: FIRST_H2_ROUND });
const scored = new Set(scores.map(s => s.race_id));
const rounds = races.filter(r => r.round >= FIRST_H2_ROUND && scored.has(r.id)).map(r => r.round).sort((a, b) => a - b);
const raceOf = Object.fromEntries(races.map(r => [r.round, r]));
const colorOf = id => { const c = colors[id]; return typeof c === "string" ? c : (c && (c.color || c.hex)) || ""; };

const out = join(root, "docs/hedra");
mkdirSync(out, { recursive: true });

for (const division of [...new Set(final.map(r => r.division))]) {
  const field = final.filter(r => r.division === division);
  const cars = field.map((r, i) => ({ team: r.name, short: shortOf(r.name), code: codeOf(r.name), color: colorOf(r.id), finalPlace: i + 1, finalPoints: r.pts }));
  const weeks = rounds.map((round, w) => {
    const table = buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: round }).filter(r => r.division === division);
    const lead = table[0].pts;
    return {
      week: w + 1, round, race: (raceOf[round] || {}).name || `Round ${round}`,
      order: table.map((r, i) => ({ place: i + 1, team: r.name, code: codeOf(r.name), points: r.pts, behindLeader: lead - r.pts })),
    };
  });
  // What each team scored that week: this week's total less last week's.
  weeks.forEach((wk, i) => wk.order.forEach(o => {
    const before = i ? weeks[i - 1].order.find(x => x.team === o.team) : null;
    o.gained = o.points - (before ? before.points : 0);
    o.placeBefore = before ? before.place : null;
  }));
  const slug = division.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  writeFileSync(join(out, `${slug}.json`), JSON.stringify({ division, weeks: weeks.length, cars, race: weeks }, null, 2));
  const csv = ["week,round,race,place,team,code,points,points_this_week,points_behind_leader,place_last_week"];
  weeks.forEach(wk => wk.order.forEach(o => csv.push([wk.week, wk.round, `"${wk.race}"`, o.place, `"${o.team}"`, o.code, o.points, o.gained, o.behindLeader, o.placeBefore ?? ""].join(","))));
  writeFileSync(join(out, `${slug}.csv`), csv.join("\n") + "\n");

  const md = [`# ${division === "championship" ? "Championship Division" : "Second Division"}: the second half, week by week`, "",
    `${cars.length} cars, ${weeks.length} weeks (races ${rounds[0]} to ${rounds[rounds.length - 1]}). Championship points after each race; the order is the standings after that race.`, "",
    "## The cars", "", "| Car | Code | Colour | Finished | Points |", "|---|---|---|---|---|",
    ...cars.map(c => `| ${c.team} | ${c.code} | ${c.color} | P${c.finalPlace} | ${c.finalPoints} |`), "",
    "## Place after each week", "",
    `| Car | ${weeks.map(w => `W${w.week}`).join(" | ")} |`, `|---|${weeks.map(() => "---").join("|")}|`,
    ...cars.map(c => `| ${c.short} | ${weeks.map(w => w.order.find(o => o.team === c.team).place).join(" | ")} |`), "",
    "## Points after each week", "",
    `| Car | ${weeks.map(w => `W${w.week}`).join(" | ")} |`, `|---|${weeks.map(() => "---").join("|")}|`,
    ...cars.map(c => `| ${c.short} | ${weeks.map(w => w.order.find(o => o.team === c.team).points).join(" | ")} |`), "",
    "## The running order, week by week", "",
    ...weeks.flatMap(w => [`**Week ${w.week}, ${w.race} (race ${w.round}):** ` + w.order.map(o => `${o.place}. ${shortOf(o.team)} ${o.points}`).join(", "), ""]),
  ];
  writeFileSync(join(out, `${slug}.md`), md.join("\n"));
  console.log(`${division}: ${cars.length} cars, ${weeks.length} weeks -> docs/hedra/${slug}.{json,csv,md}`);
  console.log("  final: " + cars.map(c => `${c.finalPlace}. ${c.short} ${c.finalPoints}`).join(", "));
}
