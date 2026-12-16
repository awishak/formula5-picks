// Walks the app the way a person does: in-app taps, not page loads.
//
//   npm run dev            # in another shell
//   node scripts/check-nav.mjs
//
// This exists because every other check missed React #300. A cold load of any
// page renders a consistent set of hooks, so loading each URL in turn proves
// nothing. The bug only appears when activePage changes WITHOUT a remount, and
// the component returns early above a hook. Reloading is not tapping.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFileSync, unlinkSync } from "node:fs";
const run = promisify(execFile);

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.F5_BASE || "http://localhost:5173";
const PLAYER = process.argv[2] || "Andrew Ishak";

// Each walk is a list of button labels to tap in order, from a cold "/".
//
// `gate: true` leaves the week unseen, so the deck opens over the app the way
// it does for somebody who has not closed it yet, and the walk taps its way
// out. That crossing is the whole point of this check: it is where activePage
// changes without a remount. The walks used to open by tapping a "WEEK IN
// REVIEW" button that no longer exists, so every one of them missed the gate,
// logged NOTFOUND, and passed anyway. That is how #300 shipped twice.
const WALKS = [
  // On round 15's deck SKIP lands on the send-off rather than out, so the
  // optional tap after it is what leaves; on the standard deck it is not there.
  { gate: true, taps: ["SKIP", "CONTINUE WITHOUT THE SONG?"] },
  { gate: true, taps: ["SKIP", "CONTINUE WITHOUT THE SONG?", "PLAYERS"] },
  { gate: true, taps: ["SKIP", "CONTINUE WITHOUT THE SONG?", "PLAYERS", "TEAMS", "HOME"] },
  // Into the season deck by the lights, so a card (and its star) renders, then out by Skip.
  { gate: true, taps: ["LIGHTS", "SKIP", "PLAYERS"] },
  // Out of the deck by its own button, which lands on the new home.
  // Round 14 opens on a video with a NEXT, so that tap is optional: a trailing
  // ? taps the button only if it is there. Then card 1 offers the music instead
  // of NEXT, card 2's three presses and card 3 before card 4's button, which
  // reads DONE until the next round's pools are drawn on the Tuesday.
  // Round 15's deck (2026-09-27) opens on a choose-your-own-adventure whose
  // first button is the review (2026-09-28), then five recap cards, the
  // result and a send-off, so it is NEXT seven times and CONTINUE WITHOUT at
  // the end; the standard deck is CONTINUE WITHOUT first and NEXT four times.
  // Optional taps skip what a deck does not have, and the last tap is required
  // on both, so the walk still has to cross the gate to pass.
  // The odds deck (2026-11-24) runs to fifteen cards for a reader with every
  // odd, so the walk carries enough optional NEXTs to reach its last card.
  { gate: true, taps: ["REVIEW THE AZERBAIJAN?", "NEXT?", "CONTINUE WITHOUT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "NEXT?", "CONTINUE WITHOUT THE SONG|MAKE YOUR PICKS|DONE|SKIP"] },
  { taps: ["PLAYERS", "TEAMS", "MORE", "HOME"] },
  { taps: ["TEAMS", "SCHEDULE", "HOME", "PLAYERS"] },
  // Into the Power Rankings from More and back out by the nav.
  { taps: ["MORE", "POWER RANKINGS", "TEAMS", "MORE", "POWER RANKINGS", "HOME"] },
];

const page = walk => `<meta charset="utf-8"><body style="margin:0">
<iframe id="f" style="width:393px;height:820px;border:0"></iframe>
<script>
try{localStorage.setItem("f5_notes_off","1");localStorage.setItem("f1_user",${JSON.stringify(PLAYER)});
for(let r=1;r<40;r++){for(const k of ["f5_week_seen_r"+r+"_"+${JSON.stringify(PLAYER)},"f5_week_seen_r"+r+"v2_"+${JSON.stringify(PLAYER)},"f5_week_seen_r"+r+"v3_"+${JSON.stringify(PLAYER)}]){
${walk.gate ? "localStorage.removeItem(k)" : 'localStorage.setItem(k,"1")'};}}
// The season deck opens on every load through 2026; only the gate walk meets it, and leaves by Skip.
${walk.gate ? 'localStorage.removeItem("f5_season_deck_off")' : 'localStorage.setItem("f5_season_deck_off","1")'};}catch(e){}
const steps=${JSON.stringify(walk.taps)};
const f=document.getElementById("f"); f.src="/";
let i=0;
const tap=()=>{
  if(i>=steps.length) return;
  const d=f.contentDocument;
  const optional=steps[i].endsWith("?");
  const want=optional?steps[i].slice(0,-1):steps[i];
  const bs=[...d.querySelectorAll("button")], re=new RegExp(want,"i");
  // By its words first; a button drawn as a picture (the lights) is found by its aria-label.
  const b=bs.find(x=>re.test(x.textContent))||bs.find(x=>re.test(x.getAttribute("aria-label")||""));
  if(b) b.click(); else if(!optional) console.log("NOTFOUND "+want);
  i++; setTimeout(tap,b||!optional?2200:0);
};
setTimeout(tap,4200);
</script>`;

let failed = 0;
for (const walk of WALKS) {
  const tmp = `public/__nav.html`;
  writeFileSync(tmp, page(walk));
  let out = "";
  try {
    const r = await run(CHROME, ["--headless=new", "--disable-gpu",
      `--virtual-time-budget=${5000 + walk.taps.length * 2600}`,
      "--enable-logging=stderr", "--v=0", `${BASE}/__nav.html`],
      // A hard timeout, because --virtual-time-budget alone does not bound
      // this. Chrome holds virtual time while a network fetch is outstanding,
      // and the app pulls photos and logos off two external CDNs, so one slow
      // image hangs the run rather than failing it.
      { maxBuffer: 40 * 1024 * 1024, timeout: 90000, killSignal: "SIGKILL" });
    out = `${r.stdout}\n${r.stderr}`;
  } catch (e) {
    if (e.killed) { console.log(`  FAIL  ${(walk.gate ? "GATE -> " : "") + walk.taps.join(" -> ")}  (timed out)`); failed++; continue; }
    out = `${e.stdout || ""}\n${e.stderr || ""}`;
  }
  finally { try { unlinkSync(tmp); } catch (e) {} }

  const errs = out.split("\n").filter(l => /CONSOLE.*(Uncaught|Error|Rendered (fewer|more) hooks)/i.test(l));
  const notFound = out.split("\n").filter(l => /NOTFOUND/.test(l));
  const label = (walk.gate ? "GATE -> " : "") + walk.taps.join(" -> ");
  if (errs.length) {
    failed++;
    console.log(`  FAIL  ${label}`);
    console.log(`        ${errs[0].trim().slice(0, 150)}`);
  } else if (notFound.length) {
    failed++;
    console.log(`  FAIL  ${label}  (${notFound[0].trim()})`);
  } else {
    console.log(`  ok    ${label}`);
  }
}
console.log(`\n${failed ? "FAILED" : "OK"}  ${WALKS.length} walks`);
process.exit(failed ? 1 : 0);
