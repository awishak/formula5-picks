// Every 2026 qualifying order off OpenF1, cached to scripts/final-quali.json.
// scripts/final-preview.mjs reads it: the last entry is the grid for the last
// race, and the ones before it are what the race model is fitted on.
//
//   node scripts/final-quali.mjs
//
// One request a session with a pause between, because OpenF1 answers 429.
import { writeFileSync, existsSync, readFileSync } from "node:fs";

const API = "https://api.openf1.org/v1";
const OUT = new URL("./final-quali.json", import.meta.url);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = async (path, tries = 6) => {
  let last;
  for (let i = 0; i < tries; i++) {
    const r = await fetch(`${API}/${path}`);
    if (r.ok) return r.json();
    if (r.status === 404) return [];
    last = new Error(`OpenF1 ${path} -> ${r.status}`);
    if (r.status !== 429 && r.status < 500) throw last;
    await sleep(Math.min(8000, 1500 * 2 ** i));
  }
  throw last;
};
const titled = s => (s || "").split(" ").map(w => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).join(" ");

const cache = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { sessions: {} };
const all = await get("sessions?year=2026");
const quali = all.filter(s => s.session_name === "Qualifying").sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
const races = all.filter(s => s.session_name === "Race");
console.log(`${quali.length} qualifying sessions`);

for (const s of quali) {
  if (new Date(s.date_end) > new Date()) continue;
  if (cache.sessions[s.session_key]?.order?.length) continue;
  await sleep(1200);
  const rows = await get(`session_result?session_key=${s.session_key}`);
  await sleep(1200);
  const drivers = await get(`drivers?session_key=${s.session_key}`);
  const by = Object.fromEntries(drivers.map(d => [d.driver_number, d]));
  const order = rows.filter(r => r.position != null).sort((a, b) => a.position - b.position).map(r => ({
    pos: r.position, number: r.driver_number,
    name: titled(by[r.driver_number]?.full_name || String(r.driver_number)),
    team: by[r.driver_number]?.team_name || "",
    best: (r.duration || []).filter(v => v != null).slice(-1)[0] ?? null,
  }));
  const race = races.find(x => x.meeting_key === s.meeting_key);
  cache.sessions[s.session_key] = {
    meeting: s.meeting_key, country: s.country_name, location: s.location, date: s.date_start,
    raceKey: race ? race.session_key : null, order,
  };
  console.log(`  ${s.country_name.padEnd(24)} ${order.length} drivers, pole ${order[0]?.name}`);
  writeFileSync(OUT, JSON.stringify(cache, null, 1));
}
writeFileSync(OUT, JSON.stringify(cache, null, 1));
console.log("wrote scripts/final-quali.json");
