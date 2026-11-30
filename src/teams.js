// Canonical team identity. Names, short names, three-letter codes.
//
// Single source of truth for anything team-shaped, the same way drivers.js is
// for anything driver-shaped. Three names per team, each with a job:
//
//   name   what the team is called. Matches teams.name in Supabase exactly.
//   short  for tight spots: the promotion board, the division list, fixtures.
//   code   three letters, for URLs (/teams/CAR) and anywhere a name cannot fit.
//
// Two teams also carry a display name, used where the full name is written out
// in a row. Those two are the only ones long enough to need a shorter form.
//
// Codes were set by Andrew on 2026-08-18. They are part of the URL scheme now,
// so changing one breaks a link somebody has.
//
//   color  the team's colour as a line on black, added 2026-11-30 for the
//          title race chart. Read off the car liveries in public/cars (the
//          dominant saturated colour of each top view), then lifted so a navy
//          or a maroon still glows on the Vegas ground, and nudged apart where
//          two teams in one division landed on the same hue: the two blues
//          (HWT royal, JSV azure), the two purples (PEL aubergine, TNT violet)
//          and the two teals (CSC green-teal, CAR cyan). A line is never the
//          only thing that says which team it is; the logo at its end does too.
export const TEAMS = [
  { code: "VAN", name: "Van City Corsa", short: "Van City", color: "#6f8fb8" },
  { code: "XRT", name: "XLIX Racing Team", short: "XLIX Racing", color: "#e0b93a" },
  { code: "TEX", name: "Drivetex", short: "Drivetex", color: "#a9dcf6" },
  { code: "HWT", name: "HomeworkTubes.Com", short: "HomeworkTubes", color: "#3d6cff" },
  { code: "CAR", name: "Cal Aggie Racing", short: "Cal Aggie", color: "#35c6dd" },
  { code: "EBR", name: "East Bay Racing", short: "East Bay", color: "#2fbf5a" },
  { code: "JSV", name: "Juicero Silicon Valley", short: "Juicero SV", color: "#3fa0ff" },
  { code: "CSC", name: "Cascadia Motorsport", short: "Cascadia", color: "#22b89c" },
  { code: "PEL", name: "Peloton Aubergine", short: "Peloton", color: "#d655e6" },
  { code: "COU", name: "Cougar Autosport", short: "Cougar", color: "#ff8c1a" },
  { code: "MEA", name: "Meatballs", short: "Meatballs", color: "#ff3344" },
  { code: "TNT", name: "TNT Roku F5 Team", short: "TNT Roku", color: "#8f6bff" },
  { code: "ECR", name: "El Camino Rapido", short: "El Camino", color: "#e9867a" },
  { code: "STL", name: "Stalloni 1851", short: "Stalloni", color: "#1fb48a" },
  { code: "GAR", name: "Garra Dynamics", short: "Garra", color: "#b8262f" },
  { code: "WLD", name: "Wildcat Motors", short: "Wildcat", color: "#ff9a2e" },
  { code: "TJP", name: "TJ Premium", short: "TJ Premium", color: "#c9733a" },
  { code: "BRO", name: "Bronco SCUderia", short: "Bronco", color: "#d94a5a" },
  { code: "SHO", name: "Shoey Time! w/ Max and Danny", short: "Shoey Time!", display: "Shoey Time!", color: "#52d12c" },
  { code: "MKR", name: "Magic Kingdom Racing", short: "Magic Kingdom", color: "#3f66e8" },
  { code: "LUX", name: "Luxor Motorsport", short: "Luxor", color: "#8fb8d8" },
  { code: "PRS", name: "Prestissimo Veloce", short: "Prestissimo", color: "#7aa86a" },
  { code: "AGS", name: "Aggie Slipstream", short: "AgSlipstream", color: "#5b8fd6" },
  { code: "ISK", name: "Scuderia Iskandaraya", short: "Iskandaraya", display: "Scud. Iskandaraya", color: "#e8c84a" },
];

export const TEAM_BY_CODE = Object.fromEntries(TEAMS.map(t => [t.code, t]));
export const TEAM_BY_NAME = Object.fromEntries(TEAMS.map(t => [t.name, t]));

export const codeOf = (name) => (TEAM_BY_NAME[name] || {}).code || null;
export const shortOf = (name) => (TEAM_BY_NAME[name] || {}).short || name;
// The full name, unless it is one of the two that will not fit written out.
export const displayOf = (name) => {
  const t = TEAM_BY_NAME[name];
  return t ? (t.display || t.name) : name;
};
export const nameOfCode = (code) => (TEAM_BY_CODE[String(code || "").toUpperCase()] || {}).name || null;
// The team's colour on black. Falls back to the dim text so a team not in the
// list is drawn rather than invisible.
export const colorOf = (name) => (TEAM_BY_NAME[name] || {}).color || "#7a7a94";
