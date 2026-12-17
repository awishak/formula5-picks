// The deck checker for the end of year cards, at /deckcheck. Andrew,
// 2026-12-08: "everyone needs a card set to end the year", "not everyone
// should have the same cards", and "i want to view cards as ... build this as
// what we call a deck checker."
//
// One page, linked from nowhere. Pick any player and every candidate card is
// drawn for them with the league's real numbers, on the graphics the odds deck
// already has. Each card says whether that player would get it if it were
// marked Relevant to player, and carries the three marks (All, Relevant to
// player, No) and a note. The marks are kept in this browser under
// f5_deckcheck_v1; nothing is written to the league.
//
// Nothing here scores anything: the tables are teamTable.js and playerTable.js.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, selectAll } from "./supabaseClient";
import { V, FM, display, numeric, label, body, card, textGlow, edgeGlow, VEGAS_CSS } from "./theme.vegas";
import { buildTeamTable, ordinal, FIRST_H2_ROUND } from "./teamTable";
import { buildPlayerTable } from "./playerTable";
import { ZONES } from "./finishRange";
import { careerOf } from "./history.js";
import { RACE_LABEL } from "./playerTable";
import { codeOf } from "./teams.js";
import { SONGS } from "./songs.js";
import { songSrc, onSong, playSong, pauseSong, primeSong, playSongAt } from "./themeSong.js";
import { FoilTag, PromotedTag, RelegatedTag } from "./Tags.jsx";
import { CHAMPION, SecondsLeft, secondsLeft, PlayVideo } from "./ChampionCard.jsx";
import { Count } from "./Weekly.jsx";
import { FinFace as Face, FinLogo as Logo, FightRows, Duel, DeltaBars, Tile, ScoreBars, FINISH_CSS, zoneTone } from "./FinishPage.jsx";
import Loading from "./Loading.jsx";
import { tone } from "./motion.js";
import LATE from "./lateLaps.json";
// One colour a team, worked out from its logo by scripts/team-colors.sh
// (Andrew, 2026-12-16: "match the line colors to our team colors", and "this
// is simple stuff you should always do"). A line for a team or a player is
// drawn in the team's colour; two lit lines that would share a colour fall
// back to the deck's own hues so they can be told apart.
import TEAM_COLORS from "./teamColors.json";
const teamHues = (ids, spare) => { const used = new Set(); return ids.map((id, i) => {
  let c = TEAM_COLORS[id]; if (!c || used.has(c)) c = spare.find(x => !used.has(x)) || spare[i % spare.length];
  used.add(c); return c; }); };
import { createPortal } from "react-dom";

const LAST_YEAR = 2025;

// Who a player is to Andrew, for his line on their cards (2026-12-08: "more
// reference to who they are in relationship to me where possible"). Only what
// docs/F5_Team_Lore.md states; nobody's relationship is guessed. `file` is the
// plain fact shown in the checker. A player not here gets the general lines
// until Andrew says who they are, in the box under the select.
const REL = {
  "Harold Gutmann": { kind: "colleague", file: "Works at SCU" },
  "Paul Kohli": { kind: "alum", file: "SCU alum" },
  "Alicia Cho": { kind: "student", file: "Former student at SCU" },
  "Maggie Mudge": { kind: "student", file: "Former student at SCU" },
  "Max Reisinger": { kind: "speaking", file: "Former student, Fall 2022 Public Speaking" },
  "Danny Bowers": { kind: "speaking", file: "Former student, Fall 2022 Public Speaking" },
  "Anthony Carnesecca": { kind: "student", file: "Former student at SCU" },
  "Maggie Ball": { kind: "first", file: "Former student, his very first class at SCU, Fall 2012" },
  "Ryan Kohli": { kind: "freshman", file: "SCU freshman" },
  "Francisco Soldavini": { kind: "freshman", file: "SCU freshman, from Argentina" },
  "Jack Civitts": { kind: "scu", file: "Former SCU, moved to Cal Poly" },
  "Scott Schertler": { kind: "scu", file: "Former SCU" },
  "Chris Fondacaro": { kind: "elementary", file: "Friend from elementary school" },
  "Larry Noel": { kind: "elementary", file: "Friend from elementary school" },
  "Sam Bottoms": { kind: "coach", file: "Coached little league together" },
  "Grant Wong": { kind: "coach", file: "Coached little league together" },
  "Evie Ishak": { kind: "daughter", file: "His daughter" },
  "Kevin Coolidge": { kind: "teammate", file: "His teammate on Cal Aggie" },
  "Formula5 Bot": { kind: "bot", file: "The Bot" },
};
// His line on the place card when he knows the player: [finished in the top half, finished in the bottom half].
const REL_LINE = {
  colleague: ["You finished up here, and I'm going to hear about this all year.", "I'll be kind. We don't have to talk about this."],
  alum: ["A Bronco finishing up here looks good.", "This wasn't a great year for this particular Bronco."],
  student: ["This season gets an A from me.", "I'm glad I don't have to grade this season."],
  speaking: ["This is a result worth giving a speech about.", "I won't ask you to stand up and present this result."],
  first: ["You've put up with me for a long time, and this season makes me look good.", "You've put up with me for a long time, so I'll go easy on you."],
  freshman: ["The rest of the league should be worried about you.", "You've got plenty of years ahead of you to fix this."],
  scu: ["You did the Broncos proud.", "The Broncos have had better seasons than this one."],
  elementary: ["I've known you a long time, and this is one of your better efforts.", "I've known you too long to pretend this was a good year."],
  coach: ["That's a good season, Coach.", "We'll get them next time, Coach."],
  daughter: ["I'm proud of you, kid.", "I love you no matter where you finish. This finish is testing me a little."],
  teammate: ["You held up your end. Thank you.", "Your points are my problem too. We'll talk in the offseason."],
};
// The same line never reads the same for everybody: where a situation has
// more than one line, the player's name picks, so the choice holds on reload.
const hash = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; };
const WHO_LS = "f5_deckcheck_who";
const LS = "f5_deckcheck_v1";
const DIV = { championship: "Championship Division", second: "Second Division" };
const noWrap = kids => kids;

// Every card has a plot (Andrew, 2026-12-08: "use wording that is more
// personal ... 'you finished' and then their place in large numbers below. all
// center justified ... reveal on each one, with an animation ... a kind of plot
// to them"). A card is a list of steps, centred, and they arrive one after the
// other once the card is on screen: the line in regular letters, then the big
// number, then the graphic that backs it up. A tap plays it again.
const PLOT_CSS = `
@keyframes sdLine { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes sdSlam { 0% { opacity: 0; transform: scale(2.4); filter: blur(8px); } 60% { opacity: 1; transform: scale(.94); filter: none; } 100% { opacity: 1; transform: none; } }
@keyframes sdDrop { 0% { opacity: 0; transform: translateY(-70px); } 55% { opacity: 1; transform: translateY(8px); } 75% { transform: translateY(-4px); } 100% { opacity: 1; transform: none; } }
@keyframes sdFlip { 0% { opacity: 0; transform: perspective(500px) rotateX(-90deg); } 70% { opacity: 1; transform: perspective(500px) rotateX(12deg); } 100% { opacity: 1; transform: none; } }
@keyframes sdIgnite { 0% { opacity: 0; } 12% { opacity: 1; } 20% { opacity: .15; } 34% { opacity: 1; } 42% { opacity: .3; } 58%, 100% { opacity: 1; } }
@keyframes sdSlide { 0% { opacity: 0; transform: translateX(-110px) skewX(-14deg); } 70% { opacity: 1; transform: translateX(6px); } 100% { opacity: 1; transform: none; } }
@keyframes sdFade { to { opacity: 1; } }
@keyframes sdPop { 0% { opacity: 0; transform: scale(.2) rotate(-25deg); } 65% { opacity: 1; transform: scale(1.12) rotate(4deg); } 100% { opacity: 1; transform: none; } }
@keyframes sdDraw { to { stroke-dashoffset: 0; } }
@keyframes sdGrow { from { transform: scaleY(0); } }
.sd-line { stroke-dasharray: 1; stroke-dashoffset: 1; }
.sd-go .sd-line { animation: sdDraw 1.8s ease-out calc(var(--d, 0s) + var(--i, 0s) + .3s) forwards; }
.sd-first { opacity: 1; } .sd-then { opacity: 0; }
@keyframes sdDrive { 0% { opacity: 0; transform: translateX(130%) skewX(-12deg); } 70% { opacity: 1; transform: translateX(-5%) skewX(4deg); } 100% { opacity: 1; transform: none; } }
@keyframes sdIdle { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.5px); } }
@keyframes sdSurge { from { transform: translateX(44px); } to { transform: none; } }
.sd-go .sd-drive { opacity: 0; animation: sdDrive .9s cubic-bezier(.2, .8, .3, 1) calc(var(--d, 0s) + var(--i, 0s)) forwards; }
.sd-idle { animation: sdIdle .22s linear infinite; }
@keyframes sdNudge { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(6px); } }
.sd-nudge { display: inline-block; animation: sdNudge 1.1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .sd-nudge { animation: none; } }
@keyframes sdChev { 0%, 100% { opacity: .2; } 30% { opacity: 1; } 60% { opacity: .2; } }
.sd-chev { opacity: .2; animation: sdChev 1.2s ease-in-out infinite; animation-delay: calc(var(--i) * .2s); }
@media (prefers-reduced-motion: reduce) { .sd-chev { animation: none; opacity: 1; } }
.sd-go .sd-surge { animation: sdSurge .9s cubic-bezier(.5, 0, .2, 1) calc(var(--d, 0s) + 1.6s) both; }
@media (prefers-reduced-motion: reduce) { .sd-go .sd-drive { opacity: 1; animation: none !important; } .sd-idle, .sd-go .sd-surge { animation: none !important; } }
@keyframes sdTick { 0% { opacity: 0; transform: scaleY(.15); } 70% { opacity: 1; transform: scaleY(1.25); } 100% { opacity: 1; transform: none; } }
.sd-go .sd-tick { opacity: 0; animation: sdTick .32s ease-out calc(var(--d, 0s) + var(--i, 0s) + .2s) forwards; }
.sd-go .sd-rise { transform-box: fill-box; transform-origin: 50% 100%; animation: sdGrow .55s cubic-bezier(.2, .8, .2, 1) calc(var(--d, 0s) + var(--i, 0s) + .2s) both; }
.sd-go .sd-slam { opacity: 0; animation: sdSlam .5s cubic-bezier(.3, 1.4, .5, 1) calc(var(--d, 0s) + var(--i, 0s) + .1s) forwards; }
@media (prefers-reduced-motion: reduce) { .sd-go .sd-tick, .sd-go .sd-slam { opacity: 1; animation: none !important; } .sd-go .sd-rise { animation: none !important; } }
.sd-go .sd-badge { opacity: 0; animation: sdSlam .55s cubic-bezier(.3, 1.4, .5, 1) calc(var(--d, 0s) + var(--i, 0s)) forwards; }
@media (prefers-reduced-motion: reduce) { .sd-go .sd-badge { opacity: 1; animation: none !important; } }
.sd-go .sd-first { animation: sdCapOut .3s linear calc(var(--d, 0s) + var(--i, 0s)) forwards; }
.sd-go .sd-then { animation: sdFade .4s linear calc(var(--d, 0s) + var(--i, 0s) + .2s) forwards; }
.sd-bar { transform-origin: bottom; }
.sd-go .sd-bar { animation: sdGrow .5s ease-out calc(var(--d, 0s) + var(--i, 0s) + .3s) both; }
@keyframes sdSay { 0% { opacity: 0; transform: translateX(24px) scale(.96); } 70% { opacity: 1; transform: translateX(-3px); } 100% { opacity: 1; transform: none; } }
.sd-step { opacity: 0; }
.sd-go .sd-step { animation: sdLine .5s ease-out var(--d, 0s) forwards; }
.sd-go .sd-step.sd-slam { animation: sdSlam .6s cubic-bezier(.2, .9, .3, 1) var(--d, 0s) forwards; }
.sd-go .sd-step.sd-drop { animation: sdDrop .7s ease-out var(--d, 0s) forwards; }
.sd-go .sd-step.sd-flip { animation: sdFlip .7s ease-out var(--d, 0s) forwards; }
.sd-go .sd-step.sd-ignite { animation: sdIgnite 1s steps(1, end) var(--d, 0s) forwards; }
.sd-go .sd-step.sd-slide { animation: sdSlide .6s ease-out var(--d, 0s) forwards; }
.sd-go .sd-step.sd-count { animation: sdFade .2s linear var(--d, 0s) forwards; }
.sd-go .sd-step.sd-pop { animation: sdPop .6s cubic-bezier(.3, 1.5, .5, 1) var(--d, 0s) forwards; }
.sd-go .sd-step.sd-note { animation: sdSay .5s ease-out var(--d, 0s) forwards; }
@keyframes sdShift { from { transform: translateY(var(--from)); } to { transform: translateY(var(--to)); } }
.sd-shift-row { transform: translateY(var(--to)); }
@keyframes sdCapOut { to { opacity: 0; } }
.sd-cap-a { opacity: 0; } .sd-cap-b { opacity: 1; }
.sd-go .sd-cap-a { opacity: 1; animation: sdCapOut .3s linear calc(var(--d, 0s) + 1.7s) forwards; }
.sd-go .sd-cap-b { opacity: 0; animation: sdFade .4s linear calc(var(--d, 0s) + 2.4s) forwards; }
.sd-go .sd-shift-row { animation: sdShift 1.4s cubic-bezier(.5, 0, .2, 1) calc(var(--d, 0s) + 1.7s) both; }
@media (prefers-reduced-motion: reduce) { .sd-first { opacity: 0; animation: none !important; } .sd-then { opacity: 1; animation: none !important; } .sd-line { stroke-dashoffset: 0; animation: none !important; } .sd-step { opacity: 1; animation: none !important; } .sd-shift-row { animation: none !important; } .sd-go .sd-cap-a { opacity: 0; animation: none; } .sd-go .sd-cap-b { opacity: 1; animation: none; } }
`;
// The ways a big number can arrive, handed out in turn down the deck so no
// two cards in a row reveal the same way (Andrew, 2026-12-08: "add some
// variety to the animations"). Counting up only suits a whole number or a
// place, so anything else that draws it drops in.
const ANIMS = ["slam", "count", "drop", "flip", "ignite", "slide"];
const STEP = 0.65;
// Whether the card a graphic sits on has started playing, and which play this is.
const PlotRun = createContext(1);
function Plot({ steps, anim = "slam" }) {
  const ref = useRef(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setRun(1); return undefined; }
    // 35% of the card on screen, or for a card taller than the screen, a third of the screen filled by it.
    const seen = e => e.isIntersecting && (e.intersectionRatio >= 0.35 || e.intersectionRect.height >= (e.rootBounds ? e.rootBounds.height : window.innerHeight) * 0.33);
    const io = new IntersectionObserver(es => { if (es.some(seen)) { setRun(r => r || 1); io.disconnect(); } }, { threshold: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const list = steps.filter(Boolean);
  return (
    <PlotRun.Provider value={run}>
    <div ref={ref} key={run} className={run ? "sd-go" : undefined} onClick={() => setRun(r => r + 1)} style={{ ...card({ padding: "22px 14px 20px" }),
      display: "grid", justifyItems: "center", gap: 10, textAlign: "center", cursor: "pointer", overflow: "hidden" }}>
      {list.map((st, i) => {
        // A whole number is points or a count, and those always roll (Andrew,
        // 2026-12-10: "the points should always roll"). A place keeps the variety.
        const m = st.big && (anim === "count" || /^\d+$/.test(String(st.v))) ? /^(P?)(\d+)$/.exec(String(st.v)) : null;
        const kind = st.note ? "note" : st.pop ? "pop" : !st.big ? "" : anim === "count" && !m ? "drop" : anim;
        return (
          <div key={i} className={`sd-step${kind ? ` sd-${kind}` : ""}`} style={{ "--d": `${st.after != null ? Math.max(i - 1, 0) * STEP + st.after : i * STEP}s`, width: st.wide ? "100%" : undefined, textAlign: st.wide ? "left" : "center" }}>
            {st.roll && run ? st.draw(<Roll key={run} from={st.roll[0]} to={st.roll[1]} delay={i * STEP * 1000 + 900} />) : m && run ? st.draw(<Count key={run} to={Number(m[2])} dur={1100} delay={i * STEP * 1000} format={v => `${m[1]}${v}`} />) : st.el}
          </div>
        );
      })}
    </div>
    </PlotRun.Provider>
  );
}
// A number that starts on one value and rolls to another, for a card that says
// where something stood and where it ended.
function Roll({ from, to, delay = 0, dur = 1200 }) {
  const [n, setN] = useState(from);
  useEffect(() => {
    if (from === to || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { setN(to); return undefined; }
    let raf = 0, start = 0;
    const tick = ts => { if (!start) start = ts; const k = Math.min(1, (ts - start) / dur); setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    const t = setTimeout(() => { raf = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [from, to, delay, dur]);
  return n;
}
// Going in and at the finish, moved (Andrew, 2026-12-10: "if you say i went
// into the last one in 2nd, then ended in 3rd, show that through an animation.
// always"). The rows start in the order they held going into the last week
// and slide to the order they finished in. `pre` and `fin` are the same rows
// in the two orders. A move of more than six places is drawn as the one row
// crossing between its two places.
const SHIFT_H = 60;
function Shift({ pre, fin, id, label, rowOf, ptsOf, at = 0 }) {
  const a = pre.findIndex(r => r.id === id), b = fin.findIndex(r => r.id === id);
  if (a < 0 || b < 0) return null;
  const far = Math.abs(a - b) > 6;
  const pad = Math.abs(a - b) < 2 ? 1 : 0;
  const lo = far ? 0 : Math.max(0, Math.min(a, b) - pad), hi = far ? 3 : Math.min(fin.length - 1, Math.max(a, b) + pad);
  const rows = far ? [{ r: fin[b], from: a < b ? 0 : 3, to: a < b ? 3 : 0 }]
    : fin.map((r, i) => ({ r, from: pre.findIndex(x => x.id === r.id) - lo, to: i - lo }))
      .filter(x => (x.from >= 0 && x.from <= hi - lo) || (x.to >= 0 && x.to <= hi - lo));
  const slots = far ? [label(Math.min(a, b)), "\u22EE", "\u22EE", label(Math.max(a, b))] : Array.from({ length: hi - lo + 1 }, (_, k) => label(lo + k));
  return (
    <div>
    <div style={{ position: "relative", height: 30 }}>
      <span className="sd-cap-a" style={{ position: "absolute", left: 0, top: 0, ...chip(V.blue) }}>Going in</span>
      <span className="sd-cap-b" style={{ position: "absolute", left: 0, top: 0, ...chip(V.green) }}>At the finish</span>
    </div>
    <div style={{ position: "relative", height: slots.length * SHIFT_H, overflow: "hidden" }}>
      {slots.map((t, k) => (
        <span key={k} style={{ position: "absolute", left: 0, top: k * SHIFT_H, height: SHIFT_H - 4, width: 62, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3, pointerEvents: "none",
          ...numeric("stat", { fontSize: 28, color: V.gold }), ...textGlow(V.gold, 0.5) }}>{t}</span>
      ))}
      {rows.map(({ r, from, to }) => {
        const mine = r.id === id, x = rowOf(r, mine);
        return (
          <div key={r.id} className="sd-shift-row" style={{ "--from": `${from * SHIFT_H}px`, "--to": `${to * SHIFT_H}px`, position: "absolute", left: 0, right: 0, top: 0, height: SHIFT_H - 4, boxSizing: "border-box",
            display: "flex", alignItems: "center", gap: 10, padding: "0 12px 0 68px", borderRadius: 10, background: mine ? `${V.green}22` : V.bg3,
            border: `1.5px solid ${mine ? V.green : V.border2}`, boxShadow: mine ? `0 0 12px ${V.green}88` : "none", zIndex: mine ? 2 : 1 }}>
            {x.pic}
            <span style={{ ...display("chip", { fontSize: 18, color: mine ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1, flex: 1, minWidth: 0, textAlign: "left" }}>{x.name}</span>
            {ptsOf && <span style={{ ...numeric("stat", { fontSize: 20, color: mine ? V.green : V.text }), flexShrink: 0 }}><Roll from={ptsOf(r)[0]} to={ptsOf(r)[1]} delay={at * STEP * 1000 + 1700} dur={1400} /></span>}
          </div>
        );
      })}
    </div>
    </div>
  );
}
// The standings played back race by race, in the same rows as Shift (Andrew,
// 2026-12-12, on the line charts: "why are you not using the current standings
// style to show these animations instead of making something different"). One
// frame a race: the rows slide to the order they held after it and the points
// roll. A frame holds the top of the table and whoever is pinned under it, each
// with its real place. `frames` is [{ round, rows: [{ id, place }], pts: { id: n } }].
function Tick({ v, dur = 450 }) {
  const [n, setN] = useState(v), was = useRef(v);
  useEffect(() => {
    const a = was.current; was.current = v;
    if (a === v) return undefined;
    let raf = 0, start = 0;
    const tick = ts => { if (!start) start = ts; const k = Math.min(1, (ts - start) / dur); setN(Math.round(a + (v - a) * k)); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, dur]);
  return n;
}
function Replay({ frames, rowOf, lit = {}, label, at = 0, h = SHIFT_H, step = 650 }) {
  const run = useContext(PlotRun);
  const [i, setI] = useState(0);
  const last = frames.length - 1;
  useEffect(() => {
    if (!run || i >= last) return undefined;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setI(last); return undefined; }
    const t = setTimeout(() => setI(i + 1), i === 0 ? at * STEP * 1000 + 1500 : step);
    return () => clearTimeout(t);
  }, [run, i, last, at, step]);
  const f = frames[i], n = Math.max(...frames.map(x => x.rows.length));
  const ids = useMemo(() => [...new Set(frames.flatMap(x => x.rows.map(r => r.id)))], [frames]);
  return (
    <div>
      <div style={{ height: 30 }}><span style={{ ...chip(i === last ? V.green : V.blue), marginLeft: 50 }}>After race {f.round}</span></div>
      <div style={{ position: "relative", height: n * h, overflow: "hidden" }}>
        {Array.from({ length: n }, (_, k) => (
          <span key={k} style={{ position: "absolute", left: 0, top: k * h, height: h - 4, width: 46, display: "flex", alignItems: "center", justifyContent: "center",
            ...numeric("stat", { fontSize: 16, color: V.text }) }}>{f.rows[k] ? label(f.rows[k].place) : ""}</span>
        ))}
        {ids.map(id => {
          const k = f.rows.findIndex(r => r.id === id), c = lit[id] || null, x = rowOf(id);
          return (
            <div key={id} style={{ position: "absolute", left: 50, right: 0, top: 0, height: h - 4, transform: `translateY(${(k < 0 ? n : k) * h}px)`, opacity: k < 0 ? 0 : 1,
              transition: "transform .5s cubic-bezier(.5, 0, .2, 1), opacity .3s linear",
              display: "flex", alignItems: "center", gap: 8, padding: "0 8px", borderRadius: 10, background: c ? `${c}22` : V.bg3,
              border: `1.5px solid ${c || V.border2}`, boxShadow: c ? `0 0 12px ${c}88` : "none", zIndex: c ? 2 : 1 }}>
              {x.pic}
              <span style={{ ...display("chip", { fontSize: 15, color: c || V.text }), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 }}>{x.name}</span>
              <span style={{ ...numeric("stat", { fontSize: 16, color: c || V.text }), flexShrink: 0 }}><Tick v={f.pts[id]} /></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
// The frames for Replay out of rows that carry `run`, the points after each
// round. The table's own place is used where it is known (`placeOf`);
// otherwise rows level on points share a place and keep their final order.
const framesOf = (rounds, list, { placeOf = null, top = 5, pin = [], from = 0 } = {}) => rounds.map((round, i) => {
  const order = list.map((t, k) => ({ t, k })).sort((a, b) => (placeOf ? placeOf(a.t, i) - placeOf(b.t, i) : (b.t.run[i] - a.t.run[i]) || (a.k - b.k)));
  const rows = order.map(({ t }, idx) => ({ id: t.id, idx, place: placeOf ? placeOf(t, i) : 1 + list.filter(o => o.run[i] > t.run[i]).length }));
  return { round, rows: rows.filter(r => r.idx < top || pin.includes(r.id)), pts: Object.fromEntries(list.map(t => [t.id, t.run[i]])) };
}).slice(from);
// The three kinds of step: a line in regular letters, the big number, a graphic.
// A line is set like a line on a season summary, not like a sentence in a
// paragraph (Andrew, 2026-12-12: "i don't like the way the text sits on the
// page. it should have a more visual feel", "it's not the kind of text you'd
// see on a cool summary"). A sentence is a headline: the condensed display
// face, capitals, tight, balanced over its lines. A short line with no full
// stop sits against the big number as spaced small capitals. Every number and
// place inside either is lit in the glowing number face.
const HOT = /(\bP?\d[\d,.]*(?:st|nd|rd|th)?(?![\w]))/;
const hot = (t, c) => (typeof t !== "string" ? t : t.split(HOT).map((part, i) => (i % 2
  ? <span key={i} style={{ fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: "1.14em", letterSpacing: "0", ...textGlow(c, 0.6) }}>{part}</span> : part)));
const say = (t, c = V.gold) => {
  const short = typeof t === "string" && t.length <= 26 && !/[.!?]$/.test(t);
  return { el: short
    ? <div style={{ ...display("chip", { fontSize: 17, color: V.text, letterSpacing: "0.14em" }), textTransform: "uppercase", lineHeight: 1.25 }}>{hot(t, c)}</div>
    : <div style={{ ...display("h1", { fontSize: 22, color: V.text, letterSpacing: "0.015em", fontWeight: 700 }), textTransform: "uppercase", lineHeight: 1.12, textWrap: "balance", maxWidth: 340 }}>{hot(t, c)}</div> };
};
const big = (v, c = V.green, fs = 84) => {
  // The number stands in its own light.
  const draw = kids => <div style={{ ...numeric("hero", { fontSize: fs, color: c }), ...textGlow(c, 0.8), lineHeight: 1, padding: "4px 44px", backgroundImage: `radial-gradient(closest-side, ${c}30, ${c}00)` }}>{kids}</div>;
  return { big: true, v, draw, el: draw(v) };
};
const sign = (t, c = V.gold) => ({ big: true, el: <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(c, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{t}</div> });
const show = el => ({ el });
// A figure with what it counts beside it in pink, under a short label. The
// words never go small under the number, and nothing is boxed (Andrew,
// 2026-12-16: "it should be in pink text next to the numbers").
const figure = (k, v, sub, c = V.gold) => ({ el: (
  <div style={{ display: "grid", justifyItems: "center", gap: 2 }}>
    <div style={{ ...display("chip", { fontSize: 17, color: V.text, letterSpacing: "0.14em" }), textTransform: "uppercase" }}>{k}</div>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "center", gap: "0 12px" }}>
      <span className="sd-slam" style={{ display: "inline-block", ...numeric("hero", { fontSize: 44, color: c }), ...textGlow(c, 0.7), lineHeight: 1.05, whiteSpace: "nowrap" }}>{v}</span>
      <span className="sd-then" style={{ "--i": ".45s", ...display("h1", { fontSize: 20, color: V.pink, letterSpacing: "0.015em", fontWeight: 700 }), ...textGlow(V.pink, 0.6), textTransform: "uppercase", whiteSpace: "nowrap" }}>{sub}</span>
    </div>
  </div>
) });
// A team as its car, not its logo (Andrew, 2026-12-16: "use the car instead of
// teams logos", then "make it fun"). The side views in public/cars are cutouts
// that face left, so a car drives in from the right; it idles with a small
// shake once it has stopped. A team with no car picture falls back to its logo.
function Car({ t, w = 120, drive = false, i = 0, glow = null }) {
  const [bad, setBad] = useState(false);
  const code = t ? codeOf(t.name) : null;
  if (!t) return null;
  if (!code || bad) return <Logo src={t.logo} name={t.name} size={Math.round(w * 0.36)} glow={glow} />;
  return (
    <span className={drive ? "sd-drive" : undefined} style={{ "--i": `${i}s`, display: "inline-block", lineHeight: 0, flexShrink: 0 }}>
      <img className="sd-idle" src={`/cars/${code}-side.png`} alt={t.short || t.name} onError={() => setBad(true)}
        style={{ display: "block", width: w, height: "auto", filter: glow ? `drop-shadow(0 0 10px ${glow})` : "drop-shadow(0 6px 6px #000a)" }} />
    </span>
  );
}
// A face at hero size with no ring round it, and several of them overlapped
// (Andrew, 2026-12-16: "can we do something where we don't have circles
// around people's faces all the time? can we overlap them and make them hero
// sized?"). The last person given stands in front.
function Hero({ src, name, size = 150, glow = null, style }) {
  const box = { width: size, height: size, flexShrink: 0, display: "block", ...style };
  if (src) return <img src={src} alt={name} style={{ ...box, objectFit: "cover", objectPosition: "center top", mixBlendMode: "lighten" }} />;
  return <span style={{ ...box, display: "flex", alignItems: "center", justifyContent: "center", background: V.bg4, ...display("h1", { fontSize: size * 0.34, color: V.text }) }}>{(name || "?").split(" ").map(w => w[0]).join("").slice(0, 2)}</span>;
}
const NameTag = ({ children, color = V.text }) => (
  <span style={{ position: "absolute", left: "50%", bottom: -10, transform: "translateX(-50%)", zIndex: 5, whiteSpace: "nowrap", padding: "3px 11px", borderRadius: 999,
    background: "#07070c", border: `1.5px solid ${color}`, ...display("chip", { fontSize: 16, color, letterSpacing: "0.02em" }), lineHeight: 1.2 }}>{children}</span>
);
function Heroes({ people, size = 150, glow = null, even = false, tags = true }) {
  const n = people.length, lap = size * 0.24;
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", padding: "4px 0 2px" }}>
      {people.map((q, i) => { const front = i === n - 1, turn = n === 1 ? 0 : (i - (n - 1) / 2) * 7; return (
        <span key={q.id || q.name} style={{ marginLeft: i ? -lap : 0, position: "relative", marginBottom: tags ? 12 : 0 }}>
          <span className="sd-badge" style={{ "--i": `${i * 0.22}s`, display: "block", mixBlendMode: "lighten" }}><Hero src={q.photo} name={q.name} size={front || even ? size : size * 0.86} glow={front ? glow : null} style={{ transform: `rotate(${turn}deg)` }} /></span>
          {tags && <NameTag color={glow && front ? glow : V.text}>{q.tag || (q.name || "").split(" ")[0]}</NameTag>}
        </span>
      ); })}
    </div>
  );
}
// A season race by race: one mark a race, coloured by how it went, and the
// counts under it in the same colours (Andrew, 2026-12-16: "make this more
// visual, less text"). `keys` is [[label, colour], ...] in the order to count.
function Strip({ marks, keys, ring = [], ringKey = null }) {
  return (
    <div style={{ display: "grid", gap: 8, justifyItems: "center" }}>
      <div aria-hidden="true" style={{ display: "flex", gap: 3, width: "100%", maxWidth: 330 }}>
        {marks.map((c, i) => <span key={i} className="sd-tick" style={{ "--i": `${i * 0.07}s`, flex: 1, height: 26, borderRadius: 4, background: c,
          boxShadow: ring.includes(i) ? "0 0 0 2.5px #fff, 0 0 10px #fff" : c === V.border2 ? "none" : `0 0 6px ${c}88`, zIndex: ring.includes(i) ? 1 : 0 }} />)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "2px 16px" }}>
        {keys.map(([k, c]) => (
          <span key={k} style={{ ...display("h1", { fontSize: 19, color: c === V.border2 ? V.text : c, fontWeight: 700, letterSpacing: "0.015em" }), textTransform: "uppercase", whiteSpace: "nowrap" }}>
            <span style={{ ...numeric("stat", { fontSize: 24, color: c === V.border2 ? V.text : c }) }}>{marks.filter(m => m === c).length}</span>{` ${k}`}
          </span>
        ))}
        {ringKey && <span style={{ ...display("h1", { fontSize: 19, color: "#fff", fontWeight: 700, letterSpacing: "0.015em" }), textTransform: "uppercase", whiteSpace: "nowrap" }}>{ringKey}</span>}
      </div>
    </div>
  );
}
const wide = el => ({ wide: true, el });
const tiles = kids => <div style={{ display: "flex", gap: 8 }}>{kids}</div>;
const plural = (n, one, many) => (n === 1 ? one : many);

// Champ points after each race, one line a team in the division, the reader's lit.

const SVG_NUM = { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 16 };

// Champ points after each race, one line a team. `lit` teams are drawn in
// their colour and named under the chart with their final points; the rest of
// the division is drawn behind them.

// The race to the top: how far each player was behind the leader after each
// race, the leader along the top. Points alone put every line on top of the
// next (1,040 against 932 after 23 races), so the gap is what is drawn.

// The line graphs, back on 2026-12-16 (Andrew: "what happened to the line
// graph?", "with the line graphs"). They were swapped for Replay on
// 2026-12-12 and are restored from that day's file as they were.
// A line graph shows the season before the last race, holds, then draws the
// last race (Andrew, 2026-12-16: "the line graph should show before race 23,
// then after"). THEN is when the last race starts, in seconds after the card.
const THEN = 4.2;
const Swap = ({ a, b }) => (
  <span style={{ display: "inline-grid" }}>
    <span className="sd-first" style={{ gridArea: "1 / 1", "--i": `${THEN}s` }}>{a}</span>
    <span className="sd-then" style={{ gridArea: "1 / 1", "--i": `${THEN}s` }}>{b}</span>
  </span>
);
const WhenChip = ({ round }) => (
  <div style={{ textAlign: "left", marginBottom: 6 }}>
    <Swap a={<span style={{ ...body("bodySm", { fontSize: 16, color: V.bg, fontWeight: 700 }), background: V.blue, borderRadius: 10, padding: "5px 12px", whiteSpace: "nowrap" }}>{`Before race ${round}`}</span>}
      b={<span style={{ ...body("bodySm", { fontSize: 16, color: V.bg, fontWeight: 700 }), background: V.green, borderRadius: 10, padding: "5px 12px", whiteSpace: "nowrap" }}>{`After race ${round}`}</span>} />
  </div>
);
// A fact pinned to the point on a line where it happened (Andrew, 2026-12-16:
// "can you put TNT's fact into the line graph? think about that kind of stuff.
// or little callouts, and remove some of the text from the existing cards").
// x and y are the point; dy puts the words above (negative) or below it; the
// words are kept inside the chart and carry a dark edge so a line under them
// does not eat them.
const NOTE_TXT = { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 15, paintOrder: "stroke", stroke: "#07070c", strokeWidth: 4, strokeLinejoin: "round" };
function Callout({ x, y, lines, color = V.text, dy = 20, min, max, delay = 1.6 }) {
  const w = Math.max(...lines.map(t => t.length)) * 8.3, cx = Math.min(Math.max(x, min + w / 2), max - w / 2);
  const up = dy < 0, y0 = up ? y + dy - (lines.length - 1) * 17 : y + dy;
  return (
    <g className="sd-then" style={{ "--i": `${delay}s` }}>
      <line x1={x} y1={y + (up ? -7 : 7)} x2={cx} y2={up ? y + dy + 5 : y + dy - 12} stroke={color} strokeWidth="1.5" />
      <circle cx={x} cy={y} r="6.5" fill="none" stroke={color} strokeWidth="2" />
      {lines.map((t, i) => <text key={i} x={cx} y={y0 + i * 17} textAnchor="middle" fill={color} style={NOTE_TXT}>{t}</text>)}
    </g>
  );
}
// Champ points after each race, one line a team in the division, the reader's lit.
function PointsLines({ rows, mineId }) {
  const series = rows.map(r => {
    let sum = 0;
    return { id: r.id, pts: r.weeks.slice().sort((a, b) => a.round - b.round).map(w => (sum += w.teamPts || 0)) };
  });
  const n = Math.max(...series.map(s => s.pts.length), 2), top = Math.max(...series.map(s => s.pts[s.pts.length - 1] || 0), 1);
  const W = 320, H = 170, x = i => 8 + (i / (n - 1)) * (W - 16), y = v => H - 8 - (v / top) * (H - 16);
  const path = (s, to = s.pts.length) => s.pts.slice(0, to).map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = s => { const k = s.pts.length - 1; return `M${x(k - 1).toFixed(1)} ${y(s.pts[k - 1]).toFixed(1)} L${x(k).toFixed(1)} ${y(s.pts[k]).toFixed(1)}`; };
  const mine = series.find(s => s.id === mineId);
  const lastRound = rows[0] ? Math.max(...rows[0].weeks.map(w => w.round)) : 0;
  return (
    <div style={{ ...card({ padding: "10px 10px" }) }}>
      <WhenChip round={lastRound} />
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }}>
        {series.filter(s => s.id !== mineId).map(s => <g key={s.id}>
          <path d={path(s, s.pts.length - 1)} fill="none" stroke={V.border2} strokeWidth="2" />
          <path className="sd-then" d={last(s)} fill="none" stroke={V.border2} strokeWidth="2" style={{ "--i": `${THEN}s` }} />
        </g>)}
        {mine && <path d={path(mine, mine.pts.length - 1)} fill="none" stroke={TEAM_COLORS[mineId] || V.green} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 6px ${TEAM_COLORS[mineId] || V.green})` }} />}
        {mine && <path className="sd-line" pathLength="1" d={last(mine)} fill="none" stroke={TEAM_COLORS[mineId] || V.green} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
          style={{ "--i": `${THEN}s`, filter: `drop-shadow(0 0 6px ${TEAM_COLORS[mineId] || V.green})` }} />}
      </svg>
    </div>
  );
}

// Champ points after each race, one line a team. `lit` teams are drawn in
// their colour and named under the chart with their final points; the rest of
// the division is drawn behind them.
function RaceLines({ teams, rounds, lit, step = 50, pic, label = "Champ points after each race", notes = [] }) {
  const W = 320, H = 200, L = 36, R = 10, T = 10, B = 26, n = rounds.length;
  const top = Math.ceil(Math.max(...teams.map(t => t.run[n - 1]), 25) / step) * step;
  const px = i => L + (i / n) * (W - L - R), py = v => T + (1 - v / top) * (H - T - B);
  const d = t => [`M${px(0)} ${py(0)}`, ...t.run.slice(0, n - 1).map((v, i) => `L${px(i + 1).toFixed(1)} ${py(v).toFixed(1)}`)].join(" ");
  const d2 = t => `M${px(n - 1).toFixed(1)} ${py(t.run[n - 2]).toFixed(1)} L${px(n).toFixed(1)} ${py(t.run[n - 1]).toFixed(1)}`;
  const colorOf = id => (lit.find(x => x.id === id) || {}).color;
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  return (
    <div style={{ ...card({ padding: "12px 10px 10px" }) }}>
      <WhenChip round={rounds[n - 1]} />
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }} role="img" aria-label={label}>
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke={V.bg4} strokeWidth="1" />
            <text x={L - 6} y={py(v) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>{v}</text>
          </g>
        ))}
        {teams.filter(t => !colorOf(t.id)).map(t => <g key={t.id}>
          <path d={d(t)} fill="none" stroke={V.border2} strokeWidth="1.5" />
          <path className="sd-then" d={d2(t)} fill="none" stroke={V.border2} strokeWidth="1.5" style={{ "--i": `${THEN}s` }} />
        </g>)}
        {lit.map((x, i) => { const t = teams.find(q => q.id === x.id); return t && (
          <g key={t.id}>
            <path className="sd-line" pathLength="1" d={d(t)} fill="none" stroke={x.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              style={{ "--i": `${i * 0.35}s`, filter: `drop-shadow(0 0 4px ${x.color})` }} />
            <path className="sd-line" pathLength="1" d={d2(t)} fill="none" stroke={x.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              style={{ "--i": `${THEN}s`, filter: `drop-shadow(0 0 4px ${x.color})` }} />
            <circle className="sd-first" cx={px(n - 1)} cy={py(t.run[n - 2])} r="4.5" fill={x.color} style={{ "--i": `${THEN}s` }} />
            <circle className="sd-then" cx={px(n)} cy={py(t.run[n - 1])} r="4.5" fill={x.color} style={{ "--i": `${THEN + 1.2}s` }} />
          </g>
        ); })}
        {notes.map((q, k) => { const t = teams.find(z => z.id === q.id); return t && (
          <Callout key={k} x={px(q.i + 1)} y={py(t.run[q.i])} lines={q.lines} dy={q.dy} color={q.color || colorOf(t.id)} min={L} max={W - R} />
        ); })}
        <text x={px(1)} y={H - 4} textAnchor="middle" fill={V.text} style={SVG_NUM}>Race {rounds[0]}</text>
        <text x={W - R} y={H - 4} textAnchor="end" fill={V.text} style={SVG_NUM}>Race {rounds[n - 1]}</text>
      </svg>
      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
        {lit.map(x => { const t = teams.find(q => q.id === x.id); return t && (
          <div key={t.id} style={{ display: "grid", gridTemplateColumns: "22px 62px minmax(0, 1fr) auto", alignItems: "center", gap: 8, textAlign: "left" }}>
            <span style={{ height: 5, borderRadius: 3, background: x.color, boxShadow: `0 0 8px ${x.color}` }} />
            {pic ? pic(t) : <Car t={t} w={62} />}
            <span style={{ ...display("chip", { fontSize: 17, color: x.color === V.green ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{t.short}</span>
            <span style={{ ...numeric("stat", { fontSize: 20, color: V.text }) }}><Swap a={`${t.run[n - 2]} pts`} b={`${t.run[n - 1]} pts`} /></span>
          </div>
        ); })}
      </div>
    </div>
  );
}

// The race to the top: how far each player was behind the leader after each
// race, the leader along the top. Points alone put every line on top of the
// next (1,040 against 932 after 23 races), so the gap is what is drawn.
function GapLines({ players, rounds, lit, leader, pic, notes = [] }) {
  const W = 320, H = 210, L = 50, R = 10, T = 12, B = 26, n = rounds.length;
  const gap = (t, i) => t.run[i] - leader[i];
  const low = Math.min(...lit.map(x => players.find(q => q.id === x.id)).filter(Boolean).flatMap(t => t.run.map((v, i) => gap(t, i))), -25);
  const step = low >= -100 ? 25 : low >= -250 ? 50 : low >= -500 ? 100 : 200, bottom = Math.floor(low / step) * step;
  const px = i => L + (i / (n - 1)) * (W - L - R), py = v => T + (v / bottom) * (H - T - B);
  const at = (t, i) => `${px(i).toFixed(1)} ${py(Math.max(gap(t, i), bottom)).toFixed(1)}`;
  const d = t => t.run.slice(0, n - 1).map((v, i) => `${i ? "L" : "M"}${at(t, i)}`).join(" ");
  const d2 = t => `M${at(t, n - 2)} L${at(t, n - 1)}`;
  const colorOf = id => (lit.find(x => x.id === id) || {}).color;
  const ticks = []; for (let v = 0; v >= bottom; v -= step) ticks.push(v);
  return (
    <div style={{ ...card({ padding: "12px 10px 10px" }) }}>
      <WhenChip round={rounds[n - 1]} />
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }} role="img" aria-label="Points behind the leader after each race">
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke={v ? V.bg4 : V.border2} strokeWidth="1" strokeDasharray={v ? undefined : "3 5"} />
            <text x={L - 6} y={py(v) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>{v ? v : "Lead"}</text>
          </g>
        ))}
        {players.filter(t => !colorOf(t.id)).map(t => <g key={t.id}>
          <path d={d(t)} fill="none" stroke={V.border2} strokeWidth="1.5" />
          <path className="sd-then" d={d2(t)} fill="none" stroke={V.border2} strokeWidth="1.5" style={{ "--i": `${THEN}s` }} />
        </g>)}
        {lit.map((x, i) => { const t = players.find(q => q.id === x.id); return t && (
          <g key={t.id}>
            <path className="sd-line" pathLength="1" d={d(t)} fill="none" stroke={x.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              style={{ "--i": `${i * 0.35}s`, filter: `drop-shadow(0 0 4px ${x.color})` }} />
            <path className="sd-line" pathLength="1" d={d2(t)} fill="none" stroke={x.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              style={{ "--i": `${THEN}s`, filter: `drop-shadow(0 0 4px ${x.color})` }} />
            <circle className="sd-first" cx={px(n - 2)} cy={py(Math.max(gap(t, n - 2), bottom))} r="4.5" fill={x.color} style={{ "--i": `${THEN}s` }} />
            <circle className="sd-then" cx={px(n - 1)} cy={py(Math.max(gap(t, n - 1), bottom))} r="4.5" fill={x.color} style={{ "--i": `${THEN + 1.2}s` }} />
          </g>
        ); })}
        {notes.map((q, k) => { const t = players.find(z => z.id === q.id); return t && (
          <Callout key={k} x={px(q.i)} y={py(Math.max(gap(t, q.i), bottom))} lines={q.lines} dy={q.dy} color={q.color || colorOf(t.id)} min={L} max={W - R} />
        ); })}
        <text x={L} y={H - 4} textAnchor="middle" fill={V.text} style={SVG_NUM}>Race {rounds[0]}</text>
        <text x={W - R} y={H - 4} textAnchor="end" fill={V.text} style={SVG_NUM}>Race {rounds[n - 1]}</text>
      </svg>
      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
        {lit.map(x => { const t = players.find(q => q.id === x.id); return t && (
          <div key={t.id} style={{ display: "grid", gridTemplateColumns: "22px 26px minmax(0, 1fr) auto", alignItems: "center", gap: 8, textAlign: "left" }}>
            <span style={{ height: 5, borderRadius: 3, background: x.color, boxShadow: `0 0 8px ${x.color}` }} />
            {pic(t)}
            <span style={{ ...display("chip", { fontSize: 17, color: x.color === V.green ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{t.name}</span>
            <span style={{ ...numeric("stat", { fontSize: 20, color: V.text }) }}><Swap a={`${t.run[n - 2]} pts`} b={`${t.run[n - 1]} pts`} /></span>
          </div>
        ); })}
      </div>
    </div>
  );
}

// A place after each race, drawn as a line with 1st at the top.
function PlaceLine({ places, rounds, max, color = V.gold, unit = "Race", notes = [] }) {
  const W = 320, H = 190, L = 44, R = 12, T = 14, B = 28, n = rounds.length;
  const px = i => L + (i / (n - 1)) * (W - L - R), py = p => T + ((p - 1) / (max - 1)) * (H - T - B);
  const d = places.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(p).toFixed(1)}`).join(" ");
  return (
    <div style={{ ...card({ padding: "12px 10px 8px" }) }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%", overflow: "visible" }} role="img" aria-label={`Place after each ${unit.toLowerCase()}`}>
        <line x1={L} x2={W - R} y1={py(1)} y2={py(1)} stroke={V.border2} strokeDasharray="3 5" />
        <text x={L - 8} y={py(1) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>1st</text>
        <text x={L - 8} y={py(max) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>{ordinal(max)}</text>
        <path className="sd-line" pathLength="1" d={d} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        {places.map((p, i) => <circle key={rounds[i]} cx={px(i)} cy={py(p)} r={p === 1 ? 4 : 3} fill={p === 1 ? color : V.bg} stroke={color} strokeWidth="2" />)}
        {notes.map((q, k) => <Callout key={k} x={px(q.i)} y={py(places[q.i])} lines={q.lines} dy={q.dy} color={q.color || V.text} min={L} max={W - R} />)}
        <text x={L} y={H - 4} textAnchor="middle" fill={V.text} style={SVG_NUM}>{unit} {rounds[0]}</text>
        <text x={W - R} y={H - 4} textAnchor="end" fill={V.text} style={SVG_NUM}>{unit} {rounds[n - 1]}</text>
      </svg>
    </div>
  );
}

// The leader's points ahead of second place after each race.
function LeadBars({ items }) {
  const top = Math.max(...items.map(w => w.lead), 1);
  return (
    <div style={{ ...card({ padding: "12px 10px 8px" }) }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 4, alignItems: "end", height: 150 }}>
        {items.map((w, i) => (
          <div key={w.round} style={{ display: "grid", gap: 3, justifyItems: "center", alignContent: "end", height: "100%" }}>
            <span style={{ ...numeric("chip", { fontSize: 15, color: V.text }) }}>{w.lead}</span>
            <span className="sd-bar" style={{ "--i": `${i * 0.06}s`, width: "100%", height: Math.max(3, (w.lead / top) * 108), borderRadius: "4px 4px 0 0", background: V.gold, boxShadow: `0 0 10px ${V.gold}` }} />
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 4, marginTop: 4 }}>
        {items.map(w => <span key={w.round} style={{ ...numeric("chip", { fontSize: 15, color: V.text }), textAlign: "center" }}>{w.round}</span>)}
      </div>
      <div style={{ ...body("body", { fontSize: 15, color: V.text }), marginTop: 4, textAlign: "center" }}>Race</div>
    </div>
  );
}

// The two divisions and what moves between them.
// Who moves between the divisions, as one picture: the two divisions as
// bars, the four going up beside a green arrow and the four going down
// beside a pink one (Andrew, 2026-12-16: "do more on more pages to make it
// more visual, remove some explainers").
function UpDown({ up, down, mine }) {
  const bar = (t, c) => <div style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.05em" }), ...textGlow(c, 0.8), ...edgeGlow(c, 0.7), textTransform: "uppercase", textAlign: "center", padding: "12px 10px", borderRadius: 14 }}>{t}</div>;
  const col = (rows, c, isUp) => (
    <div style={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr)", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
      <svg width="22" height="210" viewBox="0 0 22 120" preserveAspectRatio="none" style={{ transform: isUp ? "none" : "rotate(180deg)" }}><path className="sd-line" pathLength="1" d="M11 118 V6 M3 14 L11 4 L19 14" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ "--i": isUp ? "0s" : "1s", filter: `drop-shadow(0 0 4px ${c})` }} /></svg>
      {/* A team a row, its car over its name, so a long name has the width to sit at 16px. */}
      <div style={{ display: "grid", gap: 6 }}>
        {rows.map((r, k) => (
          <span key={r.id} className="sd-badge" style={{ "--i": `${(isUp ? 0.5 : 1.5) + k * 0.16}s`, display: "grid", justifyItems: "center", gap: 3, textAlign: "center", padding: "5px 4px", borderRadius: 10,
            ...(r.id === mine ? { boxShadow: `0 0 0 1.5px ${V.green}`, background: `${V.green}1c` } : {}) }}>
            <Car t={r} w={104} glow={r.id === mine ? V.green : null} />
            <span style={{ ...display("chip", { fontSize: 16, color: r.id === mine ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1, minWidth: 0 }}>{r.short.replace(/([a-z])([A-Z])/g, "$1\u200b$2")}</span>
          </span>
        ))}
      </div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {bar(DIV.championship, V.gold)}
      <div style={{ display: "flex", gap: 10 }}>{col(up, V.green, true)}{col(down, V.pink, false)}</div>
      {bar(DIV.second, V.blue)}
    </div>
  );
}
// A player's score in each race as bars: gold a week won, pink a podium,
// green above the league's average that week, grey the rest. The best weeks
// are named on the chart.
function RaceBars({ weeks, notes = [], keysOff, label = "Your score in each race" }) {
  const W = 320, H = 176, L = 8, R = 8, T = 50, B = 24, n = weeks.length;
  const top = Math.max(...weeks.map(w => w.score), 10), bw = (W - L - R) / n;
  const px = i => L + (i + 0.5) * bw, py = v => T + (1 - Math.max(v, 0) / top) * (H - T - B);
  const hue = w => (w.place === 1 ? V.gold : w.place <= 3 ? V.pink : w.score > w.avg ? V.green : V.border2);
  const count = c => weeks.filter(w => hue(w) === c).length;
  const keys = keysOff ? [] : [["won", V.gold], ["podium", V.pink], ["above average", V.green]].filter(([, c]) => count(c));
  return (
    <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }} role="img" aria-label={label}>
        {weeks.map((w, i) => { const c = hue(w), y = Math.min(py(w.score), H - B - 3); return (
          <rect key={w.round} className="sd-rise" x={px(i) - bw * 0.36} y={y} width={bw * 0.72} height={H - B - y} rx="2.5" fill={c} style={{ "--i": `${i * 0.06}s`, filter: c === V.border2 ? "none" : `drop-shadow(0 0 3px ${c})` }} />
        ); })}
        {notes.map((q, k) => <Callout key={k} x={px(q.i)} y={Math.min(py(weeks[q.i].score), H - B - 3) - 7} lines={q.lines} dy={-20} color={hue(weeks[q.i]) === V.border2 ? V.text : hue(weeks[q.i])} min={L} max={q.max != null ? px(q.max) + bw / 2 : W - R} delay={1.9} />)}
        <text x={L} y={H - 5} textAnchor="start" fill={V.text} style={SVG_NUM}>Race {weeks[0].round}</text>
        <text x={W - R} y={H - 5} textAnchor="end" fill={V.text} style={SVG_NUM}>Race {weeks[n - 1].round}</text>
      </svg>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "2px 16px" }}>
        {keys.map(([k, c]) => (
          <span key={k} style={{ ...display("h1", { fontSize: 19, color: c, fontWeight: 700, letterSpacing: "0.015em" }), textTransform: "uppercase", whiteSpace: "nowrap" }}>
            <span style={{ ...numeric("stat", { fontSize: 24, color: c }) }}>{count(c)}</span>{` ${k}`}
          </span>
        ))}
      </div>
    </div>
  );
}
function UpDownRule() {
  const box = (t, c) => <div style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.05em" }), ...textGlow(c, 0.8), ...edgeGlow(c, 0.7), textTransform: "uppercase", textAlign: "center", padding: "14px 10px", borderRadius: 14 }}>{t}</div>;
  const arrow = (up, c, t) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
      <svg width="22" height="44" viewBox="0 0 22 44" style={{ flexShrink: 0, transform: up ? "none" : "rotate(180deg)" }}><path d="M11 42 V6 M3 14 L11 4 L19 14" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${c})` }} /></svg>
      <span style={{ ...body("body", { fontSize: 15, color: V.text, lineHeight: 1.25 }), textAlign: "left" }}>{t}</span>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {box(DIV.championship, V.gold)}
      <div style={{ display: "flex", gap: 10, padding: "0 4px" }}>
        {arrow(true, V.green, "The top 4 of the Second Division go up.")}
        {arrow(false, V.pink, "The bottom 4 of the Championship Division go down.")}
      </div>
      {box(DIV.second, V.blue)}
    </div>
  );
}
// The league three ways: with ten laps left, with five left, and at the finish.
const less = (a, b) => a.filter(x => !b.includes(x));
const runsOf = v => v.reduce((out, names, i) => {
  const last = out[out.length - 1];
  if (last && last.names.join() === names.join()) last.n += 1; else out.push({ names, from: i, n: 1 });
  return out;
}, []);
function WhatIf({ cols, isMe }) {
  const ws = cols.map(c => c[1]), all = k => ws[0][k].filter(x => ws.every(w => w[k].includes(x)));
  const rows = [["World Driver Champion", w => [w.champion]], ["World Team Champion", w => [w.title]], ["Second Division winner", w => [w.second]],
    ["Promoted", w => less(w.up, all("up"))], ["Relegated", w => less(w.down, all("down"))], ["In the top 12", w => less(w.top12, all("top12"))]]
    .map(([k, f]) => [k, ws.map(f)]).filter(([, v]) => v.some(x => x.length));
  const same = v => v.every(x => x.join() === v[0].join());
  // The last column is the finish and is green; the points before it take the others.
  const hue = i => (i === cols.length - 1 ? V.green : [V.pink, V.blue, V.gold][i % 3]);
  return (
    <div style={{ ...card({ padding: "10px 10px 12px" }), display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`, gap: 6 }}>
        {cols.map(([t], i) => <span key={t} style={{ ...display("chip", { fontSize: 16, color: V.bg, letterSpacing: "0" }), background: hue(i), borderRadius: 8, padding: "6px 2px", textAlign: "center", whiteSpace: "nowrap" }}>{t}</span>)}
      </div>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "grid", gap: 4 }}>
          <div style={{ ...display("chip", { fontSize: 16, color: V.text, letterSpacing: "0.08em" }), textTransform: "uppercase", textAlign: "left" }}>{k}</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`, gap: 6 }}>
            {/* The same answer at points in a row is one block across them
                (Andrew, 2026-12-16: "make east bay one big block across"). */}
            {runsOf(v).map(({ names, from, n }) => { const me = names.some(isMe), c = same(v) ? V.border2 : hue(from + n - 1); return (
              <span key={from} style={{ ...display("chip", { fontSize: 16, color: me ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.15, textAlign: "center", padding: "9px 3px", borderRadius: 10,
                gridColumn: `span ${n}`, display: "grid", placeItems: "center", background: V.bg3, border: `1.5px solid ${me ? V.green : c}`, boxShadow: me ? `0 0 10px ${V.green}` : "none" }}>
                {/* One column wide, a player is the first name alone, since a full name breaks mid-word there. */}
                {names.map(x => (n === 1 && cols.length > 2 && /top 12|Driver/.test(k) ? x.split(" ")[0] : x)).join(", ")}</span>
            ); })}
          </div>
        </div>
      ))}
    </div>
  );
}
// The lap each result became what it is, and the pass made on that lap.
const TURN_SAYS = { champion: ["won the player championship", "won"], title: ["won the Championship Division", "won"], second: ["won the Second Division", "won"],
  up: ["were promoted", "were"], down: ["were relegated", "were"], top12: ["made the top 12", "made"] };
const drv = n => n.replace(/^Andrea /, "");
function Turns({ turns, isMe }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {turns.map(t => { const lit = t.before.concat(t.after).some(isMe); return (
        <div key={t.key} style={{ ...card({ padding: "10px 12px" }), display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 12, alignItems: "center", textAlign: "left", ...(lit ? { boxShadow: `0 0 0 1.5px ${V.green}` } : {}) }}>
          <div style={{ display: "grid", justifyItems: "center" }}>
            <span style={{ ...body("bodySm", { fontSize: 13, color: V.text, fontWeight: 600 }) }}>Lap</span>
            <span style={{ ...numeric("stat", { fontSize: 34, color: V.gold }), ...textGlow(V.gold, 0.7), lineHeight: 1 }}>{t.lap}</span>
          </div>
          <div style={{ ...body("body", { fontSize: 15, color: V.text, lineHeight: 1.3 }) }}>
            {t.passes.map(x => `${drv(x.driver)} passed ${drv(x.passed)} for ${ordinal(x.to)}.`).join(" ")}{" "}
            <b style={{ color: lit ? V.green : V.gold }}>{`${t.after.join(" and ")} ${TURN_SAYS[t.key][0]}, not ${t.before.join(" and ")}.`}</b>
          </div>
        </div>
      ); })}
    </div>
  );
}

// A team's weeks as a strip: won, lost, level.
function RecordStrip({ weeks }) {
  const ws = weeks.slice().sort((a, b) => a.round - b.round);
  return (
    <div style={{ ...card({ padding: "12px 10px" }) }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${ws.length}, minmax(0, 1fr))`, gap: 3 }}>
        {ws.map((w, i) => (
          <span key={w.round} className="fr-fill" title={`Round ${w.round}: ${w.score} to ${w.oppScore}`} style={{ "--d": `${i * 0.03}s`, height: 34, borderRadius: 5,
            background: w.won === true ? V.green : w.won === false ? V.pink : V.border2 }} />
        ))}
      </div>
      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 8, ...label({ fontSize: 12, color: V.text }) }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: V.green }} />Won</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: V.pink }} />Lost</span>
      </div>
    </div>
  );
}

// Every candidate card for one player. Each is { id, group, name, who, gets, rec, body }.
function buildCards(ctx, me) {
  const { playerRows, divisions, season, roundOf, titleRace, champRun, topRace, kinds = [] } = ctx;
  const k = playerRows.indexOf(me), place = k + 1, n = playerRows.length;
  const myDiv = Object.keys(divisions).find(d => divisions[d].some(r => r.id === me.teamId));
  const divRows = myDiv ? divisions[myDiv] : [];
  const ti = divRows.findIndex(r => r.id === me.teamId), team = ti >= 0 ? divRows[ti] : null;
  const seasonTeam = season.find(r => r.id === me.teamId) || null;
  const mate = playerRows.find(r => r.teamId === me.teamId && r.id !== me.id) || null;
  const podiums = me.p1 + me.p2 + me.p3;

  const pRow = (r, color = V.blue) => ({ id: r.id, name: r.name, place: playerRows.indexOf(r) + 1, pts: r.pts, mine: r.id === me.id, wrap: noWrap,
    pic: <Face src={r.photo} name={r.name} size={40} ring={r.id === me.id ? V.green : color} glow={r.id === me.id} /> });
  const withMe = (rows, color) => (rows.includes(me) ? rows : [...rows, me]).map(r => pRow(r, color));
  const tRow = (r, i, d, sub) => ({ id: r.id, name: r.short, place: i + 1, pts: r.pts, mine: r.id === me.teamId, wrap: noWrap, tone: zoneTone(d, i + 1) || V.blue,
    sub: sub ? sub(r, i) : undefined, pic: <Logo src={r.logo} name={r.name} size={40} glow={r.id === me.teamId ? V.green : null} /> });

  const weekAvg = id => { const vs = playerRows.map(r => r.byRace[id]).filter(x => x != null); return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0; };
  const myWeeks = Object.keys(me.byRace).map(id => ({ round: roundOf[id], score: me.byRace[id], place: me.placeByRace[id], avg: weekAvg(id) }))
    .sort((a, b) => a.round - b.round);
  const bestW = myWeeks.reduce((a, w) => (!a || w.score > a.score ? w : a), null);
  const lastYear = careerOf(me.name).seasons.find(s => s.year === LAST_YEAR) || null;
  const duel = mate && team ? (() => {
    const [a, b] = playerRows.indexOf(me) < playerRows.indexOf(mate) ? [me, mate] : [mate, me];
    const rounds = Object.keys(a.byRace).filter(id => b.byRace[id] != null)
      .map(id => ({ round: roundOf[id], a: a.byRace[id], b: b.byRace[id] })).sort((p, q) => p.round - q.round);
    return { a, b, rounds };
  })() : null;

  // Who goes where. Top four of the Second Division go up, bottom four of the
  // Championship go down, and 8th against 5th is settled on scoring average.
  const C = divisions.championship, S = divisions.second;
  const c8 = C[7], s5 = S[4], swap = c8 && s5 && s5.avgRaw > c8.avgRaw;
  const up = S.filter((r, i) => ZONES.second.up.includes(i + 1) || (swap && i === 4));
  const down = C.filter((r, i) => ZONES.championship.down.includes(i + 1) || (swap && i === 7));
  const goesUp = team && up.includes(team), goesDown = team && down.includes(team);
  const nextDiv = team ? (goesUp ? "championship" : goesDown ? "second" : myDiv) : null;
  const facesOf = t => playerRows.filter(p => p.teamId === t.id);
  const byAvg = season.filter(r => r.weeks.length).slice().sort((x, y) => y.avgRaw - x.avgRaw);
  const half = r => (r.w || 0) + (r.d || 0) / 2;
  const byRecord = season.slice().sort((a, b) => half(b) - half(a) || b.avgRaw - a.avgRaw);
  const champ = playerRows[0];
  const logoList = rows => (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(rows.length, 5)}, minmax(0, 1fr))`, gap: 6 }}>
        {rows.map(r => (
          <span key={r.id} style={{ display: "grid", justifyItems: "center", gap: 3, textAlign: "center", padding: "6px 2px", borderRadius: 10,
            ...(r.id === me.teamId ? { background: `${V.green}1c`, boxShadow: `0 0 0 1.5px ${V.green}` } : {}) }}>
            <Logo src={r.logo} name={r.name} size={46} glow={r.id === me.teamId ? V.green : null} />
            <span style={{ ...display("chip", { fontSize: 12, color: r.id === me.teamId ? V.green : V.text }), lineHeight: 1.1 }}>{r.short}</span>
          </span>
        ))}
      </div>
    </div>
  );

  const cards = [];
  const one = (key, list) => list[hash(`${me.name}|${key}`) % list.length];
  const rel = REL[me.name] || null;
  const iAmMate = mate && mate.name === "Andrew Ishak";
  // Andrew's line on each card (2026-12-08: "each card needs a line of
  // commentary in my voice. like a big brother who is supportive but also likes
  // to tease"). It comes in after the reveal and before the graphic, beside
  // his face. The lines are Claude's draft in that voice and his to rewrite.
  const boss = playerRows.find(r => r.name === "Andrew Ishak") || null;
  const note = t => ({ note: true, wide: true, el: (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 14, background: `${V.gold}12`, border: `1.5px solid ${V.gold}88`, textAlign: "left" }}>
      {boss && <Face src={boss.photo} name={boss.name} size={44} ring={V.gold} />}
      <span style={{ ...body("body", { fontSize: 16, color: V.text, lineHeight: 1.35 }) }}>{t}</span>
    </div>
  ) });
  const QUIET = new Set(["week-result", "champ-late-if", "champ-updown", "champ-top12"]);
  const add = c => {
    const steps = c.steps.filter(Boolean), at = steps.findIndex(st => st.wide);
    if (QUIET.has(c.id)) c = { ...c, say: null };
    if (c.say) steps.splice(c.sayLast === -1 ? steps.length - 1 : c.sayLast || at < 0 ? steps.length : at, 0, note(c.say));
    cards.push({ ...c, body: <Plot steps={steps} anim={ANIMS[cards.length % ANIMS.length]} /> });
  };
  // The Bot is "the Bot" in a sentence, never "Formula5".
  const mateFirst = mate ? (REL[mate.name] && REL[mate.name].kind === "bot" ? "the Bot" : firstOf(mate.name)) : "";
  const MateFirst = mateFirst.charAt(0).toUpperCase() + mateFirst.slice(1);
  const p12 = playerRows[11], p13 = playerRows[12], second = playerRows[1];
  // The last week: where everybody stood going into it.
  const lastId = Object.keys(roundOf).find(id => roundOf[id] === ctx.lastRound);
  const wk = lastId != null && me.byRace[lastId] != null ? me.byRace[lastId] : null;
  const preOf = r => r.pts - (r.byRace[lastId] || 0);
  const preOrder = playerRows.slice().sort((x, y) => preOf(y) - preOf(x));
  const prePlace = preOrder.indexOf(me) + 1;
  const meRun = topRace.players.find(p => p.id === me.id);
  let bestSt = null;
  if (meRun) topRace.rounds.forEach((rd, i) => {
    const pl = 1 + topRace.players.filter(p => p.run[i] > meRun.run[i]).length;
    if (!bestSt || pl <= bestSt.place) bestSt = { place: pl, round: rd };
  });
  const h1Div = Object.keys(ctx.h1).find(d => ctx.h1[d].some(r => r.id === me.teamId));
  const wonH1 = h1Div ? ctx.h1[h1Div][0].id === me.teamId : false;
  const promotedMid = h1Div === "second" && myDiv === "championship";
  // What a place meant to this player (Andrew, 2026-12-12: "take all that text
  // and actually make it interesting and relevant"): the top 12 line when they
  // were near it, otherwise the player either side of them. Every number is
  // off the table.
  const pts = v => `${v} ${plural(v, "point", "points")}`;
  const by = v => (v === 0 ? "on the tiebreak" : `by ${pts(v)}`);
  const above = k > 0 ? playerRows[k - 1] : null, below = k < n - 1 ? playerRows[k + 1] : null;
  const beside = () => [above && (above.pts === me.pts ? `level on points with ${firstOf(above.name)}` : `${pts(above.pts - me.pts)} behind ${firstOf(above.name)}`),
    below && (below.pts === me.pts ? `level on points with ${firstOf(below.name)}` : `${pts(me.pts - below.pts)} ahead of ${firstOf(below.name)}`)].filter(Boolean).join(" and ");
  const stake = pre => (place === 1 ? `You won the league ${by(me.pts - second.pts)}.`
    : pre != null && pre <= 12 && place > 12 ? `That cost you the top 12. You missed it ${by(p12.pts - me.pts)}.`
    : pre != null && pre > 12 && place <= 12 ? `That put you in the top 12 ${by(me.pts - p13.pts)}.`
    : place >= 9 && place <= 12 ? `You ${pre != null ? "kept your place in" : "made"} the top 12 ${by(me.pts - p13.pts)}.`
    : place >= 13 && place <= 16 ? `You finished ${pts(p12.pts - me.pts)} short of the top 12.`
    : `You finished ${beside()}.`);
  const beatChamp = Object.keys(me.byRace).filter(id => champ.byRace[id] != null && me.byRace[id] > champ.byRace[id]).length;
  const bothRaced = Object.keys(me.byRace).filter(id => champ.byRace[id] != null).length;
  let tookAt = champRun.length - 1; while (tookAt > 0 && champRun[tookAt - 1].place === 1) tookAt--;
  const ledFrom = champRun.length && champRun[tookAt].place === 1 ? champRun[tookAt].round : null;
  const pic = (t, size = 96, glow = V.green) => ({ el: <Car t={t} w={Math.round(size * 2.9)} drive glow={glow} /> });
  if (wk != null) {
    const moved = prePlace - place;
    const tw = team ? team.weeks.find(w => w.round === ctx.lastRound) || null : null;
    const twOpp = tw ? season.find(r => r.id === tw.oppId) || null : null;
    const twC = !tw ? V.blue : tw.won === true ? V.green : tw.won === false ? V.pink : V.blue;
    // The walk through the last race (Andrew, 2026-12-16, after two tries at
    // one card: "walk us through: here's what happened in your last race. next
    // card: here's where that left your team in the standings. here's what
    // happened individually: here's where that left you personally in the
    // standings"). week-team, then team-next, then week-you, then week-result.
    // The two new cards carry no line beside his face: those are his to write.
    const race = RACE_LABEL[ctx.lastRound] || "the last race";
    const mateWk = mate ? mate.byRace[lastId] : null;
    if (tw) add({ id: "week-team", say: null, group: "Your last race", name: "Your last race: whether your team won", who: "Every player whose team played the last race", gets: true, rec: "all", steps: [
      say(`Here's what happened in ${race}.`),
      sign(tw.won === true ? "Your team won" : tw.won === false ? "Your team lost" : "Your team drew", twC),
      wide(<div style={{ display: "grid", gap: 14 }}>
        {[[team, tw.score, twC, tw.won === true, 0], [twOpp, tw.oppScore, V.text, tw.won === false, 0.35]].filter(x => x[0]).map(([t, sc, c, ahead, i]) => (
          <div key={t.id} style={{ display: "grid", gap: 2 }}>
            <div style={{ ...display("chip", { fontSize: 17, color: c, letterSpacing: "0.04em" }), textTransform: "uppercase", textAlign: "left" }}>{t.short}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ ...numeric("stat", { fontSize: 46, color: c }), ...(c === V.text ? {} : textGlow(c, 0.7)), minWidth: 86, textAlign: "left", lineHeight: 1 }}>{sc}</span>
              <span className={ahead ? "sd-surge" : undefined} style={{ display: "inline-block", marginLeft: ahead ? 0 : 44 }}><Car t={t} w={186} drive i={i} glow={ahead ? c : null} /></span>
            </div>
          </div>
        ))}
      </div>),
    ] });
    add({ id: "week-you", say: null, group: "Your last race", name: "Your last race: what you scored", who: "Every player who played the last race", gets: true, rec: "all", steps: [
      say("Here's what happened individually."),
      figure("You scored", wk, `${ordinal(me.placeByRace[lastId])} of ${n} that week`, V.blue),
      mate && mateWk != null ? wide(<FightRows items={[me, mate].sort((x, y) => (y.byRace[lastId] || 0) - (x.byRace[lastId] || 0)).map(r => ({ ...pRow(r), place: me.placeByRace[lastId] && r.placeByRace ? r.placeByRace[lastId] : undefined, pts: r.byRace[lastId] || 0 }))} color={V.blue} />) : null,
    ] });
    add({ id: "week-result", sayLast: -1, say: moved > 0 ? "The last race was good to you." : moved < 0 ? "The last race went against you. It was one race out of 23." : "You held your place in the last race.",
      group: "Your last race", name: "Your last race: what you scored and where that left you in the standings", who: "Every player who played the last race", gets: true, rec: "all", steps: [
      // The week's score opens this card (Andrew, 2026-12-16: "combine how much
      // I scored this week with where that left me"); week-you is out of the deck.
      say("Here's what happened individually."),
      figure("You scored", wk, `${ordinal(me.placeByRace[lastId])} of ${n} that week`, V.blue),
      say("Here's where that left you."),
      wide(<Shift pre={preOrder} fin={playerRows} id={me.id} label={k => `P${k + 1}`} at={1} ptsOf={r => [preOf(r), r.pts]}
        rowOf={r => ({ name: r.name, pic: <Hero src={r.photo} name={r.name} size={52} /> })} />),
      say(stake(prePlace)),
      sign("So how did the season go?"),
    ] });
  }
  const aboveAvg = myWeeks.filter(w => w.score > w.avg).length;
  const avgRank = byAvg.findIndex(r => r.id === me.teamId) + 1;
  const faces = t => show(
    <div style={{ display: "flex", gap: 18, justifyContent: "center" }}>
      {facesOf(t).map(p => (
        <span key={p.id} style={{ display: "grid", justifyItems: "center", gap: 3 }}>
          <Face src={p.photo} name={p.name} size={64} ring={V.gold} />
          <span style={{ ...display("chip", { fontSize: 16, color: V.text }) }}>{p.name}</span>
        </span>
      ))}
    </div>
  );

  // You
  add({ id: "you-place", say: place === 1 ? (rel && rel.kind === "colleague" ? "You won the whole league, and I'm going to hear about this all year." : "You won the whole league. I'm proud of you, and I'm already tired of hearing about your title.")
      : rel && rel.kind === "bot" ? `You're the Bot, and you finished ahead of ${n - place} people. They know who they are.`
      : rel && REL_LINE[rel.kind] ? REL_LINE[rel.kind][place <= n / 2 ? 0 : 1]
      : place <= 3 ? one("p3", ["That's a podium for the season. I'd brag about that if I were you.", "You finished on the season podium. I'm impressed."])
      : place <= 12 ? one("p12", ["You made the top 12. Nice work. Try to stay humble.", "You're a top 12 player. That's a good season.", "The top 12 is a small club and you're in the club. Please don't make this weird."])
      : place <= n / 2 ? one("top", ["That's the top half of the league. I'll take that, and so should you.", "You finished in the top half. I'd be happy with that.", "You beat more people than beat you. That's a winning season in my book."])
      : place === n ? "Somebody had to finish last, and you volunteered. I still love having you in the league."
      : place > n - 8 ? one("low", ["Look, somebody has to hold up the table. Thanks for doing your part.", "You finished near the bottom. I'm rooting for a better next year.", "I've looked at this number a few times and I still like you."])
      : one("bot", ["That's the bottom half. I'm still happy to have you in the league.", "You finished in the bottom half. I'm still glad you're in the league.", "This wasn't your year. You're still one of my favorite people to beat."]), group: "You", name: "You finished in this place", who: "Every player", gets: true, rec: "all", steps: [
    { pop: true, el: <Face src={me.photo} name={me.name} size={132} ring={V.green} glow /> },
    say("You finished"),
    big(`P${place}`),
    say(`out of ${n} players`),
    place === 1 ? show(<FoilTag size={14}>World Driver Champion</FoilTag>) : place <= 12 ? show(<FoilTag size={14}>Top 12</FoilTag>) : null,
    say(stake(null)),
    wide(tiles(<><Tile k="Points" v={me.pts} /><Tile k="Points a race" v={me.avg.toFixed(1)} /></>)),
  ] });
  if (duel) {
    const gap = me.pts - mate.pts, preGap = preOf(me) - preOf(mate);
    // The races the two finished level, said with the count (Andrew,
    // 2026-12-16: "says 10 out of 23 but not how many times we were even").
    const evens = duel.rounds.filter(r => r.a === r.b).length;
    add({ id: "you-teammate", sayLast: true, say: iAmMate ? (gap > 0 ? "You beat me this year. I won't forget that." : gap === 0 ? "You and I finished dead even. I'm calling that a win for me." : "I carried you this year. You're welcome.")
        : gap >= 50 ? one("m1", [`You carried ${mateFirst} this year. I hope ${mateFirst} bought you dinner.`, `You did most of the work on this team. ${MateFirst} should send you a thank you card.`])
        : gap > 0 ? one("m2", [`You beat ${mateFirst}, but not by much. I'd keep an eye on ${mateFirst} next year.`, `You finished ahead of ${mateFirst}. I wouldn't let ${mateFirst} forget that.`])
        : gap === 0 ? "You two finished dead even. I don't know how you managed that."
        : gap > -50 ? one("m3", [`${MateFirst} got you this year, but barely. You can get ${mateFirst} back next season.`, `${MateFirst} finished ahead of you. I'd expect to hear about that from ${mateFirst} for a while.`])
        : one("m4", [`${MateFirst} carried you this year. You owe ${mateFirst} a thank you, and maybe dinner.`, `${MateFirst} did most of the work on this team. I'd be very nice to ${mateFirst} this offseason.`]), group: "You", name: "You against your teammate", who: "Every player", gets: true, rec: "all", steps: [
      // The share of the team's points leads (Andrew, 2026-12-16: "what
      // percentage of team points you scored").
      wide(<Heroes people={[mate, me]} size={148} glow={V.green} />),
      say("You scored"),
      big(`${Math.round((me.pts / (me.pts + mate.pts || 1)) * 100)}%`, gap >= 0 ? V.green : V.pink, 72),
      say("of your team's points"),
      wide(<div style={{ display: "grid", gap: 6 }}>
        {[me, mate].sort((x, y) => y.pts - x.pts).map(r => { const mine = r.id === me.id; return (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 12px", borderRadius: 12, background: mine ? `${V.green}22` : V.bg3, border: `1.5px solid ${mine ? V.green : V.border2}`, boxShadow: mine ? `0 0 12px ${V.green}88` : "none" }}>
            <span style={{ ...numeric("stat", { fontSize: 24, color: V.gold }), ...textGlow(V.gold, 0.5), minWidth: 52, textAlign: "left" }}>{`P${playerRows.indexOf(r) + 1}`}</span>
            <span style={{ ...display("chip", { fontSize: 17, color: mine ? V.green : V.text }), flex: 1, minWidth: 0, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
            <span style={{ ...numeric("stat", { fontSize: 20, color: mine ? V.green : V.text }) }}>{r.pts}</span>
          </div>
        ); })}
      </div>),
      wide(<Strip marks={duel.rounds.map(r => { const mine = duel.a === me ? r.a : r.b, theirs = duel.a === me ? r.b : r.a; return mine > theirs ? V.green : mine < theirs ? V.pink : V.border2; })}
        keys={[["you", V.green], ["even", V.border2], [mateFirst, V.pink]]} />),
    ] });
  }
  const podW = myWeeks.filter(w => w.place <= 3);
  // The team's season in one card, before the song (Andrew, 2026-12-16: "how
  // did my team do? Cal Aggie Racing ended the season with this record (league
  // rank), this scoring average (league rank), and finished this spot in the
  // standings (after starting in the second division/champ div/being
  // relegated etc)"). Record and average are the whole season's, ranked
  // against every team in the league.
  if (team && seasonTeam && seasonTeam.played) {
    const pct = r => (r.played ? (r.w + r.d / 2) / r.played : 0);
    const recRank = 1 + season.filter(r => pct(r) > pct(seasonTeam)).length;
    const avgRank = 1 + season.filter(r => r.avgRaw > seasonTeam.avgRaw).length;
    const record = `${seasonTeam.w}-${seasonTeam.l}${seasonTeam.d ? `-${seasonTeam.d}` : ""}`;
    const start = !h1Div ? null : h1Div === myDiv ? `after starting the season in the ${DIV[h1Div]}`
      : h1Div === "second" ? `after starting the season in the ${DIV.second} and being promoted at the halfway point`
      : `after starting the season in the ${DIV.championship} and being relegated at the halfway point`;
    // The closest matchups of the team's season, ringed on the strip (Andrew
    // picked this idea on the report, 2026-12-16).
    const stWeeks = seasonTeam.weeks.slice().sort((x, y) => x.round - y.round);
    const margins = stWeeks.map(w => (w.won == null || w.score == null || w.oppScore == null ? null : Math.abs(w.score - w.oppScore))).map(m => (m ? m : null));
    const closeBy = Math.min(...margins.filter(m => m != null), 999);
    const closeIdx = closeBy <= 3 ? margins.map((m, k) => (m === closeBy ? k : -1)).filter(k => k >= 0) : [];
    add({ id: "team-season", say: null, group: "Your team", name: "How your team did: record, scoring average and finish", who: "Every player", gets: true, rec: "all", steps: [
      say("How did your team do?"),
      pic(team, 84),
      say(`${team.name} ended the season with`),
      figure("Record", record, `${ordinal(recRank)} in the league`),
      wide(<Strip marks={seasonTeam.weeks.slice().sort((x, y) => x.round - y.round).map(w => (w.won === true ? V.green : w.won === false ? V.pink : V.border2))}
        keys={[["won", V.green], ["lost", V.pink], ...(seasonTeam.d ? [["drew", V.border2]] : [])]} ring={closeIdx} ringKey={closeIdx.length ? `${closeIdx.length} decided by ${closeBy} ${plural(closeBy, "point", "points")}` : null} />),
      figure("Scoring average", seasonTeam.avg.toFixed(1), `${ordinal(avgRank)} in the league`),
      figure("Finished", ordinal(ti + 1), `in the ${DIV[myDiv]}`),
      start ? say(`${start}.`) : null,
    ] });
  }
  // The player whose points stayed nearest the reader's all season, the
  // teammate aside, and the two of them race by race (Andrew picked this idea
  // on the report, 2026-12-16). No line beside his face: that is his to write.
  {
    const mine = topRace.players.find(t => t.id === me.id), nR2 = mine ? mine.run.length : 0;
    let rival = null, bestGap = Infinity;
    if (mine) playerRows.forEach(r => {
      if (r.id === me.id || (mate && r.id === mate.id)) return;
      const q = topRace.players.find(t => t.id === r.id); if (!q) return;
      const g = q.run.reduce((a, v, k) => a + Math.abs(v - mine.run[k]), 0) / (nR2 || 1);
      if (g < bestGap) { bestGap = g; rival = r; }
    });
    if (rival) {
      const ids = Object.keys(me.byRace).filter(id => rival.byRace[id] != null).sort((a, b) => roundOf[a] - roundOf[b]);
      const d = me.pts - rival.pts, rf = firstOf(rival.name);
      add({ id: "you-rival", say: null, group: "You", name: "Your closest rival, race by race", who: "Every player", gets: true, rec: "all", steps: [
        say("Your closest rival all season"),
        wide(<Heroes people={[rival, me]} size={148} />),
        sign(rival.name),
        wide(<Strip marks={ids.map(id => (me.byRace[id] > rival.byRace[id] ? V.green : me.byRace[id] < rival.byRace[id] ? V.pink : V.border2))}
          keys={[["you", V.green], ["even", V.border2], [rf, V.pink]]} />),
        figure("Never far apart", Math.round(bestGap), `${plural(Math.round(bestGap), "point", "points")} on average`, V.blue),
        figure("At the finish", Math.abs(d), d > 0 ? `ahead of ${rf}` : d < 0 ? `behind ${rf}` : "dead even", d >= 0 ? V.green : V.pink),
      ] });
    }
  }
  // The best week by place and the best by score, named on the bars.
  const hiNotes = (() => {
    if (!myWeeks.length) return [];
    const name = w => RACE_LABEL[w.round] || `race ${w.round}`;
    const byPlace = myWeeks.reduce((a, w) => (w.place < a.place || (w.place === a.place && w.score > a.score) ? w : a), myWeeks[0]);
    const out = [{ i: myWeeks.indexOf(byPlace), lines: [`P${byPlace.place}, ${name(byPlace)}`] }];
    if (bestW && Math.abs(myWeeks.indexOf(bestW) - out[0].i) > 7) out.push({ i: myWeeks.indexOf(bestW), lines: [`${bestW.score} in ${name(bestW)}`] });
    return out;
  })();
  add({ id: "you-highlights", say: me.p1 >= 1 ? "You won a race this year. Nobody can take that week away from you."
      : podiums >= 1 ? "You stood on the podium. Next year I want to see you on the top step."
      : bestSt ? `You were as high as P${bestSt.place}. You can get back there next year.` : null, group: "You", name: "Your season highlights", who: "Players with a podium, a place in the standings above where they finished, a promotion or a half won",
    gets: podW.length > 0 || !!(bestSt && bestSt.place < place) || promotedMid || wonH1 || !!(team && ti === 0), rec: "relevant", steps: [
    say("Your season, race by race"),
    wide(<RaceBars weeks={myWeeks} notes={hiNotes} />),
    bestSt && bestSt.place < place ? figure("As high as", `P${bestSt.place}`, `after race ${bestSt.round}`, V.blue) : null,
    lastYear && lastYear.place > place ? figure("Up from last year", `+${lastYear.place - place}`, plural(lastYear.place - place, "place", "places"), V.green) : null,
    wonH1 ? say(`Your team won the first half of the ${DIV[h1Div]}.`) : null,
    team && ti === 0 ? say(`Your team won the second half of the ${DIV[myDiv]}.`) : null,
  ] });
  add({ id: "you-counts", say: me.p1 >= 1 ? one("c1", ["You won a race this year. Nobody can take that week away from you.", "You won a race. I hope you took a screenshot."])
      : podiums >= 1 ? one("c2", ["You stood on the podium. Next year I want to see you on the top step.", "You got on the podium this year. I hope you took a picture."])
      : one("c3", ["You didn't get a podium this year. There's plenty of room up there for you next season.", "You didn't get a podium. I'm saving you a spot for next year."]), group: "You", name: "Your wins, podiums and top 10s", who: "Players with at least one podium", gets: podiums >= 1, rec: "relevant", steps: [
    say("You finished on the podium"),
    big(podiums, V.gold),
    say(plural(podiums, "time", "times")),
    wide(tiles(<><Tile k="Wins" v={me.p1} color={V.gold} /><Tile k="Podiums" v={podiums} color={V.pink} /><Tile k="Top 10s" v={podiums + me.top10} color={V.blue} /></>)),
  ] });
  add({ id: "you-weeks", say: aboveAvg * 2 > myWeeks.length ? one("w1", ["You beat the average more often than not. That's a good season.", "Most weeks you were better than the league's average. Nice work."])
      : "The league's average beat you more weeks than you beat the average. I know you've got better weeks in you.", group: "You", name: "Your score each week against the league's average", who: "Players who finished in the top 12", gets: place <= 12, rec: "relevant", steps: [
    say("You beat the league's average in"),
    big(aboveAvg),
    say(`of ${myWeeks.length} weeks`),
    wide(<DeltaBars weeks={myWeeks} />),
  ] });
  add({ id: "you-title", say: place === 1 ? "You finished on top. Enjoy the offseason, champ."
      : place <= 5 ? one("t1", ["You were in the fight for the title. I think you can win one.", "You were right there with the leaders. Next year I'm picking you to win."])
      : one("t2", [`${firstOf(champ.name)} was a long way ahead of you. Next year is a new season.`, "You weren't in the title fight this year. I'd like to see you in the title fight next year."]), group: "You", name: "How close you came to the player championship", who: "The top 5", gets: place <= 5, rec: "relevant", steps: [
    say(place === 1 ? "You won the player championship by" : `${firstOf(champ.name)} won the player championship. You finished`),
    big(place === 1 ? champ.pts - second.pts : champ.pts - me.pts, V.gold),
    say(place === 1 ? "points" : "points behind"),
    wide(<FightRows items={withMe(playerRows.slice(0, 5), V.gold)} color={V.gold} />),
  ] });
  add({ id: "you-top12", say: place <= 12 ? (me.pts - p13.pts <= 10 ? "You made the top 12, and you cut that close. Please don't do that to me again." : "You made the top 12 with room to spare. Well done.")
      : (p12.pts - me.pts <= 10 ? "You missed the top 12 by that much. I know that one hurts." : "The top 12 was out of reach this year. You've got a target for next season."), group: "You", name: "You and the top 12 line", who: "Places 9 to 15", gets: place >= 9 && place <= 15, rec: "relevant", steps: [
    say(place <= 12 ? "You made the top 12 by" : "You missed the top 12 by"),
    big(place <= 12 ? me.pts - p13.pts : p12.pts - me.pts, place <= 12 ? V.green : V.pink),
    say("points"),
    wide(<FightRows items={withMe(playerRows.slice(8, 15), V.pink)} color={V.pink} cut={12} cutLabel={"↑ Top 12"} />),
  ] });
  if (lastYear) add({ id: "you-last-year", say: lastYear.place > place ? one("y1", ["You moved up from last year. I'm proud of you.", "You finished higher than last year. Whatever you changed, keep doing that."])
      : lastYear.place < place ? one("y2", ["You dropped from last year. I still believe in you, and I'm going to remind you about this drop.", "Last year went better for you. I'm not worried, but I am going to bring this up."])
      : "You finished in the same place as last year. At least you're consistent.", group: "You", name: "This year's place against last year's", who: "Returning players. A rookie has no last year.", gets: true, rec: "relevant", steps: [
    say(`Last year you finished P${lastYear.place}.`),
    say("This year you finished"),
    big(`P${place}`, lastYear.place >= place ? V.green : V.pink),
    say(lastYear.place > place ? `Up ${lastYear.place - place} ${plural(lastYear.place - place, "place", "places")}`
      : lastYear.place < place ? `Down ${place - lastYear.place} ${plural(place - lastYear.place, "place", "places")}` : "The same place"),
  ] });
  if (bestW) add({ id: "you-best-week", say: "That was your best week of the year. I hope you enjoyed that race.", group: "You", name: "Your best week", who: "Players with a week in the top 3", gets: myWeeks.some(w => w.place <= 3), rec: "no", steps: [
    say(`Your best week was ${RACE_LABEL[bestW.round] || `Round ${bestW.round}`}. You scored`),
    big(bestW.score, V.gold),
    say(`P${bestW.place} that week`),
  ] });
  add({ id: "you-last", say: place === n ? "Somebody has to be last, and this year you took one for the league. We'll get you back up next year." : "You weren't last. Remember that the next time you have a bad week.", group: "You", name: "You finished in last place", who: "The player in last place", gets: place === n, rec: "relevant", steps: [
    say("You finished"),
    big(`P${place}`, V.blue),
    say(`out of ${n} players`),
    wide(<FightRows items={withMe(playerRows.slice(-5), V.blue)} color={V.blue} />),
  ] });

  // Your team
  if (team) {
    add({ id: "team-place", say: ti === 0 ? "Your team won the division. That's a great season, and you two earned every point."
        : goesUp ? "Your team finished in the promotion places. I'm happy for you two."
        : goesDown ? "Your team finished in the relegation places. I'm sorry, and I'm also going to bring this up next year."
        : one("d1", ["Your team finished in the middle of the division. That's safe, and safe isn't bad.", "Your team finished in the middle. Nobody is throwing you a parade, and nobody is sending you down."]), group: "Your team", name: "Your team finished in this place in its division", who: "Every player", gets: true, rec: "all", steps: [
      pic(team),
      say("Your team finished"),
      big(ordinal(ti + 1), zoneTone(myDiv, ti + 1) || V.blue),
      say(`in the ${DIV[myDiv]}`),
      wide(<FightRows items={divRows.map((r, i) => tRow(r, i, myDiv))} color={V.blue} />),
    ] });
    // What promotion and relegation mean, ahead of the card that says which way
    // the reader's team went (Andrew, 2026-12-09). The sentence is his; the two
    // lines in the drawing are his rules in Claude's words.
    add({ id: "team-why", group: "Your team", name: "What promotion and relegation mean", who: "Every player", gets: true, rec: "all", steps: [
      say("You want to start in the"),
      sign(DIV.championship, V.gold),
      say("next year, because you have a better chance of winning the championship if you're in the Championship Division to start next season."),
      wide(<UpDownRule />),
    ] });
    // The last week as a story (Andrew, 2026-12-10: "you needed x in this week
    // to get promoted, and your team did it. or the opposite", and "if you
    // can't make it clear, go with you needed a great result this week"). A
    // team is in reach of a line when it was within one week's best score, 25.
    const preRows = ctx.pre[myDiv] || [], pi = preRows.findIndex(r => r.id === me.teamId), preT = pi >= 0 ? preRows[pi] : null;
    const lastWk = team.weeks.find(w => w.round === ctx.lastRound);
    const need = (what, got) => `You needed a great result this week to ${what}, ${got ? "and your team did it." : "and it didn't happen."}`;
    const held = (where, kept) => `Going into the last week you were ${where}, ${kept ? "and your team held it." : "and it got away."}`;
    let story = null;
    if (preT && preRows.length >= 9) {
      if (myDiv === "second") story = pi <= 3 ? held("in a promotion place", goesUp) : (goesUp || preRows[3].pts - preT.pts <= 25) ? need("get promoted", goesUp) : null;
      else story = pi >= 8 ? (!goesDown || preRows[7].pts - preT.pts <= 25 ? need("stay up", !goesDown) : null)
        : goesDown ? held("safe", false)
        : pi === 0 ? held("first", ti === 0)
        : preRows[0].pts - preT.pts <= 25 ? need("win the division", ti === 0)
        : preT.pts - preRows[8].pts <= 25 ? held("safe", true) : null;
    }
    // Second in the walk through the last race: where the last race left the
    // team in the standings (Andrew, 2026-12-16).
    add({ id: "team-next", sayLast: true, go: preT && ti < pi ? "left" : preT && ti > pi ? "down" : null, say: goesUp ? "You're going up. Enjoy this, because you earned the move."
        : goesDown ? "You're going down for now. I think you'll be back up soon."
        : myDiv === "championship" ? "You're staying in the Championship Division. I'll take staying up over the alternative."
        : "You're staying in the Second Division. Promotion is there for you next year.", group: "Your team", name: "Promoted or relegated, and the division your team starts next season in", who: "Every player", gets: true, rec: "all", steps: [
      preT ? say("Here's where that left your team.") : pic(team, 96, goesUp ? V.green : null),
      preT ? wide(<Shift pre={preRows} fin={divRows} id={me.teamId} label={k => ordinal(k + 1)} at={1} ptsOf={r => [(preRows.find(x => x.id === r.id) || r).pts, r.pts]}
        rowOf={r => ({ name: r.short, pic: <Car t={r} w={104} /> })} />) : null,
      goesUp ? show(<PromotedTag size={15} />) : goesDown ? show(<RelegatedTag size={15} />) : null,
      say("Next season"),
      { big: true, el: <div style={{ ...display("h1", { fontSize: 21 }), ...textGlow(nextDiv === "championship" ? V.gold : V.blue, 0.8), textTransform: "uppercase", whiteSpace: "nowrap", lineHeight: 1.1 }}>{DIV[nextDiv]}</div> },
    ] });
    const nearLine = (myDiv === "championship" && (ti <= 1 || (ti >= 6 && ti <= 9))) || (myDiv === "second" && ti >= 2 && ti <= 5);
    add({ id: "team-line", say: one("l1", ["Those are your team's championship points. You two fought for every one of them.", "Your team earned those points one matchup at a time."]), group: "Your team", name: "Your team's champ points after each race", who: "Teams that finished next to a line: the title, promotion or relegation", gets: nearLine && myDiv !== "championship", rec: "relevant", steps: [
      say("Your team scored"),
      big(team.pts),
      say("championship points"),
      wide(<PointsLines rows={divRows} mineId={me.teamId} />),
    ] });
    if (seasonTeam) {
      add({ id: "team-record", say: seasonTeam.w > seasonTeam.l ? "Your team won more than you lost. I'd call that a good year." : "Your team lost more than you won. I think next year's schedule owes you a few.", group: "Your team", name: "Your team's record, week by week", who: "Teams with a winning record", gets: seasonTeam.w > seasonTeam.l, rec: "relevant", steps: [
        say("Your team won"),
        big(seasonTeam.w),
        say(`of ${seasonTeam.weeks.length} matchups`),
        wide(<RecordStrip weeks={seasonTeam.weeks} />),
      ] });
      add({ id: "team-scoring", say: avgRank <= 8 ? "Your team could score. That average is one of the eight best in the league." : "Your team's scoring was in the pack. A few more big weeks would change that number.", group: "Your team", name: "Your team's scoring average against all 24", who: "The eight highest scoring teams", gets: avgRank <= 8, rec: "relevant", steps: [
        say("Your team averaged"),
        big(seasonTeam.avgRaw.toFixed(1), V.blue),
        say(`points a week, ${ordinal(avgRank)} of ${byAvg.length} teams`),
        wide(<ScoreBars items={byAvg.map(r => ({ id: r.id, name: r.short, logo: r.logo, v: r.avgRaw }))} color={V.blue} mineId={me.teamId} />),
      ] });
    }
  }

  // Champs
  add({ id: "champ-driver", sayLast: -1, say: place === 1 ? "You're the World Driver Champion. Go watch your video again." : null, group: "Champs", name: "World Driver Champion, with the celebration video and the song", who: "Every player", gets: true, rec: "all", steps: [
    say(place === 1 ? "You are the World Driver Champion." : "The World Driver Champion is"),
    wide(<Heroes people={[champ]} size={176} glow={V.gold} tags={false} />),
    sign(champ.name),
    figure("Won the league by", champ.pts - second.pts, plural(champ.pts - second.pts, "point", "points")),
    // The reader against the champion, race by race (Andrew, 2026-12-16: "you
    // outscored harold should be visual right? like a comparison against the champ").
    place === 1 ? null : say(`You against ${firstOf(champ.name)}, race by race`),
    place === 1 ? null : wide(<Strip marks={Object.keys(me.byRace).filter(id => champ.byRace[id] != null).sort((a, b) => roundOf[a] - roundOf[b])
      .map(id => (me.byRace[id] > champ.byRace[id] ? V.green : me.byRace[id] < champ.byRace[id] ? V.gold : V.border2))}
      keys={[["you", V.green], ["even", V.border2], [firstOf(champ.name), V.gold]]} />),
    // The video plays on the card and the song comes in when it ends, 48
    // seconds in (Andrew, 2026-12-16: "harolds video automatically jumping to
    // 48 seconds in harolds song"). The press on play unlocks the song.
    wide(<Clip src={CHAMPION.src} poster={CHAMPION.poster} ratio="16 / 9" onStart={() => primeSong(CHAMPION.song)} onEnd={() => playSongAt(CHAMPION.song, CHAMPION.songFrom)} />),
  ] });
  const cf = firstOf(champ.name), iWon = place === 1;
  // The last laps of the last race (Andrew, 2026-12-09: "a card about how
  // verstappens climb in the last few laps changed who won. calculate
  // everything if the race ended with the order on lap 5 laps from the finish,
  // and maybe 10, and see when the results would have been different"). Every
  // number is from src/lateLaps.json, which scripts/late-laps.mjs writes.
  if (LATE && LATE.laps && LATE.actual.players[me.name]) {
    const N = LATE.total, w10 = LATE.laps[N - 10], w5 = LATE.laps[N - 5], fin = LATE.actual;
    const lapsRun = Object.keys(LATE.laps).map(Number).sort((a, b) => a - b);
    const ver = [...lapsRun.map(L => LATE.laps[L].verstappen), fin.verstappen];
    let lead = N; while (lead > lapsRun[0] && (lead === N ? fin : LATE.laps[lead]).verstappen === 1) lead--;
    const myT = team ? team.short : null, isMe = x => x === me.name || x === myT;
    const hit = LATE.turns.find(t => t.before.some(isMe) || t.after.some(isMe));
    const thanks = hit && hit.passes[0] ? firstOf(hit.passes[0].driver) : "Max";
    const we = iAmMate || me.name === "Andrew Ishak";
    const line = !hit ? "A lot of this league was decided in the last ten laps. Look at what moved."
      : hit.before.some(isMe) ? (hit.key === "title" ? (we ? `We were winning the title until lap ${hit.lap}. I don't want to talk about it.` : `Your team was winning the title until lap ${hit.lap}. I'm sorry.`)
        : hit.key === "top12" ? `You were in the top 12 until lap ${hit.lap}. I'm sorry, and I mean it.`
        : hit.key === "up" ? `Your team was going up until lap ${hit.lap}. I'm sorry.`
        : `That was yours until lap ${hit.lap}. I'm sorry.`)
      : hit.key === "top12" ? `You were outside the top 12 until lap ${hit.lap}. You owe ${thanks} a thank you card.`
      : hit.key === "up" ? `Your team was staying down until lap ${hit.lap}. You owe ${thanks} a thank you card.`
      : `That was somebody else's until lap ${hit.lap}. You owe ${thanks} a thank you card.`;
    const mine = (w, k) => (k === "p" ? w.players[me.name] : team && w.teams[team.id]) || null;
    // The opening sentence is his (2026-12-16: "our F5 season turned on Max
    // Verstappen's thrilling final run to the finish, in which he moved from
    // x to y. Then show what would have happened had it ended at certain
    // points, including lap 51 or so where Cal Aggie would have won"). The
    // points are the lap before each result in the league changed, which the
    // file gives as laps 48, 51 and 56: Cal Aggie's lap is 48, not 51.
    const from = ver[lapsRun.indexOf(N - 10)];
    add({ id: "champ-late", say: null, group: "Champs", name: "Verstappen's run to the finish in the last race", who: "Every player", gets: true, rec: "all", steps: [
      say(`Our F5 season turned on Max Verstappen's thrilling final run to the finish, in which he moved from P${from} to P${fin.verstappen}.`),
      wide(<PlaceLine places={ver} rounds={[...lapsRun, N]} max={Math.max(...ver, 5)} unit="Lap"
        notes={ver.map((pl, i) => (i && pl < ver[i - 1] ? { i, dy: -18, color: V.gold, lines: [`P${pl}, lap ${[...lapsRun, N][i]}`] } : null)).filter(Boolean)} />),
    ] });
    const stops = [...new Set(LATE.turns.map(t => t.lap - 1))].filter(L => LATE.laps[L]).sort((x, y) => x - y).slice(0, 3);
    const p10 = mine(w10, "p"), pF = mine(fin, "p"), t10 = mine(w10, "t"), tF = mine(fin, "t");
    add({ id: "champ-late-if", say: p10.place > pF.place ? "The last ten laps were good to you." : p10.place < pF.place ? "The last ten laps went against you. You were in a good spot with ten to go." : "Ten laps changed nothing for you.",
      group: "Champs", name: "What would have happened if the race had ended earlier", who: "Every player", gets: true, rec: "all", steps: [
      say(w10.title === fin.title ? `If the race had ended on lap ${N - 10}, the World Team Champion would still have been` : `If the race had ended on lap ${N - 10}, the World Team Champion would have been`),
      sign(w10.title, isMe(w10.title) ? V.green : V.gold),
      wide(<WhatIf cols={[...stops.map(L => [`Lap ${L}`, LATE.laps[L]]), ["Finish", fin]]} isMe={isMe} />),
      figure(`You on lap ${N - 10}`, `P${p10.place}`, p10.place === pF.place ? "and at the finish" : `finished P${pF.place}`, V.green),
      t10 && tF && !isMe(w10.title) ? figure(`Your team on lap ${N - 10}`, ordinal(t10.place), t10.place === tF.place ? "and at the finish" : `finished ${ordinal(tF.place)}`) : null,
    ] });
    add({ id: "champ-late-turns", say: line, group: "Champs", name: "The laps that changed a result in the league", who: "Every player", gets: true, rec: "all", steps: [
      say("Those laps changed the league."),
      wide(<Turns turns={LATE.turns} isMe={isMe} />),
    ] });
  }
  // The race to the top as a line graph (Andrew, 2026-12-09): points after
  // each race, the top three and the reader lit, the rest of the top 12 behind.
  if (topRace.rounds.length > 2) {
    const litRows = playerRows.slice(0, 3);
    if (!litRows.some(r => r.id === me.id)) litRows.push(playerRows.find(r => r.id === me.id) || me);
    const pHues = teamHues(litRows.map(r => r.teamId), [V.gold, V.blue, V.pink, V.green]);
    const lit = litRows.map((r, i) => ({ id: r.id, color: pHues[i] }));
    const field = topRace.players.filter((t, i) => i < 12 || t.id === me.id);
    const end = topRace.players[0].run[topRace.rounds.length - 1];
    const placeIn = (id, i) => { const run = topRace.players.find(t => t.id === id).run; return 1 + topRace.players.filter(t => t.run[i] > run[i]).length; };
    const topNotes = [], nT = topRace.rounds.length, champId = playerRows[0].id;
    const cPl = topRace.rounds.map((r, i) => placeIn(champId, i)), cWorst = Math.max(...cPl), cwi = cPl.lastIndexOf(cWorst);
    if (cWorst >= 10) topNotes.push({ id: champId, i: cwi, dy: 24, lines: [`${playerRows[0].name.split(" ")[0]} was ${ordinal(cWorst)}`, `after race ${topRace.rounds[cwi]}`] });
    if (me.id !== champId) {
      const mPl = topRace.rounds.map((r, i) => placeIn(me.id, i)), best = Math.min(...mPl), bi = mPl.lastIndexOf(best);
      if (best < mPl[nT - 1] && bi < nT - 1 && Math.abs(bi - cwi) > 4) topNotes.push({ id: me.id, i: bi, dy: 24, lines: [`You were ${ordinal(best)}`, `after race ${topRace.rounds[bi]}`] });
    }
    add({ id: "champ-top", say: iWon ? "The top line is yours. I'm a little jealous of it." : place <= 3 ? "You're one of the lines at the top of this chart. That's a good season." : place <= 12 ? "You finished in the top 12 of 48. That's a good season." : "Your line can be one of these next year. I'll be watching for it.",
      group: "Champs", name: "The race to the top, points behind the leader after each race", who: "Every player", gets: true, rec: "all", steps: [
      say("The race to the top"),
      wide(<GapLines players={field} rounds={topRace.rounds} lit={lit} leader={topRace.rounds.map((r, i) => Math.max(...topRace.players.map(t => t.run[i])))} pic={t => <Face src={t.photo} name={t.name} size={26} />} notes={topNotes} />),
    ] });
  }
  // How the champion got there (Andrew, 2026-12-08: "gotta show how harold got where he is").
  if (champRun.length > 2) {
    const worst = champRun.reduce((a, w) => (w.place >= a.place ? w : a), champRun[0]);
    let tk = champRun.length - 1; while (tk > 0 && champRun[tk - 1].place === 1) tk--;
    const took = champRun[tk].place === 1 ? champRun[tk] : null;
    add({ id: "champ-climb", say: iWon ? `You were P${worst.place} after race ${worst.round}, and look at you now.` : `${cf} was P${worst.place} after race ${worst.round}. There's hope for the rest of us.`,
      group: "Champs", name: "How the champion got to first", who: "Every player", gets: true, rec: "all", steps: [
      say(iWon ? `After race ${worst.round}, you were` : `After race ${worst.round}, ${cf} was`),
      big(`P${worst.place}`, V.pink),
      took ? say(iWon ? `You took first place after race ${took.round} and held it for the rest of the season.` : `${cf} took first place after race ${took.round} and held it for the rest of the season.`) : null,
      wide(<Replay frames={framesOf(topRace.rounds, topRace.players, { pin: [champ.id] })} lit={{ [champ.id]: iWon ? V.green : V.gold }} label={pl => `P${pl}`} at={3} step={550}
        rowOf={id => { const t = topRace.players.find(x => x.id === id); return { name: t.name, pic: <Face src={t.photo} name={t.name} size={22} /> }; }} />),
    ] });
    if (took) {
      const since = champRun.slice(tk), peak = since.reduce((a, w) => (w.lead > a.lead ? w : a), since[0]), end = since[since.length - 1];
      add({ id: "champ-lead", say: iWon ? "Nobody caught you after that. Well done, champ." : `Nobody caught ${cf} after race ${took.round}. We'll get another shot next year.`,
        group: "Champs", name: "The champion's lead after each race", who: "Every player", gets: true, rec: "all", steps: [
        say(iWon ? `Your lead after race ${peak.round} was` : `${cf}'s lead after race ${peak.round} was`),
        big(peak.lead, V.gold),
        say(plural(peak.lead, "point", "points")),
        wide(<LeadBars items={since} />),
        say(iWon ? `You won the player championship by ${end.lead} ${plural(end.lead, "point", "points")}.` : `${cf} won the player championship by ${end.lead} ${plural(end.lead, "point", "points")}.`),
      ] });
    }
  }
  const winner = (id, t, title, mineLine, line, who, gets) => add({ id, group: "Champs", name: title, who, gets, rec: "all",
    say: id === "champ-team" ? (t.id === me.teamId ? "Your team is the best in the league. Congratulations to you both." : "They were the best team in the league this year. Congratulations to them.")
      : (t.id === me.teamId ? "Your team won the Second Division. Congratulations to you both." : "They won the Second Division. Congratulations to them."),
    steps: [
    say(t.id === me.teamId ? mineLine : line),
    pic(t, 110, V.gold),
    sign(t.name),
    show(<FoilTag size={14}>{id === "champ-team" ? "World Team Champion" : "Division Champion"}</FoilTag>),
    faces(t),
  ] });
  if (C[0]) winner("champ-team", C[0], "World Team Champion", "Your team is the World Team Champion.", "The World Team Champion is", "Every player", true);
  // The race for the Championship Division and the climb inside it (Andrew,
  // 2026-12-08: "need to show the race for champ division champs. look at
  // TNT's rise. gotta show that").
  const TR = titleRace, nR = TR.rounds.length;
  if (C[0] && nR > 2 && TR.teams.every(t => t.places.length === nR)) {
    const tOf = id => TR.teams.find(t => t.id === id);
    const before = TR.teams.slice().sort((a, b) => a.places[nR - 2] - b.places[nR - 2]).slice(0, 3);
    const spread = before[0].run[nR - 2] - before[2].run[nR - 2];
    const W1 = tOf(C[0].id), prev = W1.places[nR - 2], margin = C[0].pts - C[1].pts;
    const mineT = team && myDiv === "championship" ? tOf(team.id) : null;
    const wonLast = t => { const r = C.find(x => x.id === t.id), w = r && r.weeks.find(x => x.round === ctx.lastRound); return !!(w && w.won === true); };
    const onlyWin = prev > 1 && before.includes(W1) && before.filter(wonLast).length === 1 && wonLast(W1);
    const litT = C.slice(0, 3).map(r => r.id);
    if (mineT && !litT.includes(mineT.id)) litT.push(mineT.id);
    const tHues = teamHues(litT, [V.gold, V.blue, V.pink, V.green]);
    const lit = litT.map((id, i) => ({ id, color: tHues[i] }));
    const raceNotes = [];
    litT.forEach(id => {
      const t = tOf(id), worst = Math.max(...t.places), wi = t.places.indexOf(worst);
      if (worst - t.places[nR - 1] < 5 || wi >= nR - 2) return;
      const row = C.find(r => r.id === id), ws = row ? row.weeks.slice().sort((a, b) => a.round - b.round) : [];
      let wins = 0; for (let k = wi + 1; k < ws.length && ws[k].won === true; k++) wins++;
      raceNotes.push({ id, i: wi, dy: 20, lines: [`${ordinal(worst)} after race ${TR.rounds[wi]}`, wins >= 3 ? `then won ${wins} in a row` : null].filter(Boolean) });
    });
    {
      const row = season.find(r => r.id === W1.id), ws = row ? row.weeks.slice().sort((a, b) => a.round - b.round) : [];
      let best = 0, endAt = 0, run = 0;
      ws.forEach(w => { run = w.won === true ? run + 1 : 0; if (run > best) { best = run; endAt = w.round; } });
      const k = TR.rounds.indexOf(endAt);
      if (best >= 6 && k >= 1 && k < nR - 3 && !raceNotes.some(q => q.id === W1.id)) raceNotes.push({ id: W1.id, i: k, dy: -24, lines: [`${best} wins in a row`] });
    }
    raceNotes.push({ id: before[1].id, i: nR - 2, dy: -22, color: V.text, lines: [`${spread} ${plural(spread, "point", "points")} apart`, `before race ${TR.rounds[nR - 1]}`] });
    add({ id: "champ-race", say: mineT && mineT.id === W1.id ? (prev === 1 ? "Your team led going into the last race and finished the job. Well done, both of you." : "Your team won the division on the last race. Well done, both of you.")
        : mineT && before[0] === mineT ? "Your team led going into the last race. You were that close, and that's a great season."
        : mineT && before.includes(mineT) ? "Your team was right there going into the last race. That's a season to be proud of."
        : null,
      group: "Champs", name: "The race for the Championship Division", who: "Every player", gets: true, rec: "all", steps: [
      say("The race for the Championship Division"),
      wide(<RaceLines teams={TR.teams} rounds={TR.rounds} lit={lit} notes={raceNotes} />),
      // The sentence comes in once the last race has drawn (Andrew, 2026-12-16:
      // "the line graph can continue until you show: East Bay was the only team
      // of the three to win, and jumped into the season lead to take the Team
      // Championship"). His words run when they are true of the table.
      { ...say(onlyWin ? `${W1.short} was the only team of the three to win, and jumped into the season lead to take the Team Championship.`
        : prev === 1 ? `${W1.short} led going into the last race and won the division by ${margin} ${plural(margin, "point", "points")}.`
        : `${W1.short} was ${ordinal(prev)} going into the last race and won the division by ${margin} ${plural(margin, "point", "points")}.`), after: THEN + 1.4 },
    ] });
    // The biggest climb: the lowest place a team sat in, and where it finished.
    const climbs = TR.teams.map(t => {
      const low = Math.max(...t.places), at = t.places.lastIndexOf(low), fin = t.places[nR - 1];
      let streak = 0; while (at + 1 + streak < nR && t.weekPts[at + 1 + streak] === 25) streak++;
      return { t, low, at, fin, streak };
    }).sort((a, b) => (b.low - b.fin) - (a.low - a.fin));
    const up1 = climbs[0];
    if (up1 && up1.low - up1.fin >= 3) {
      const onIt = mineT && mineT.id === up1.t.id, left = nR - 1 - up1.at;
      add({ id: "champ-rise", say: onIt ? `You were ${ordinal(up1.low)} and you finished ${ordinal(up1.fin)}. I'd like to know what you two changed.` : `${up1.t.short} went from ${ordinal(up1.low)} to ${ordinal(up1.fin)} in ${left} ${plural(left, "race", "races")}. I'm a little jealous.`,
        group: "Champs", name: "The biggest climb in the Championship Division", who: "Every player", gets: true, rec: "all", steps: [
        pic(up1.t, 84, V.gold),
        say(onIt ? `After race ${TR.rounds[up1.at]}, your team was` : `After race ${TR.rounds[up1.at]}, ${up1.t.short} was`),
        big(ordinal(up1.low), V.pink, 64),
        say(`of ${TR.teams.length} in the Championship Division`),
        say(up1.streak >= 2 ? `${onIt ? "Your team" : up1.t.short} then took the full 25 points in ${up1.streak} races in a row and finished` : `${onIt ? "Your team" : up1.t.short} finished`),
        big(ordinal(up1.fin), V.green, 64),
        wide(<Replay frames={framesOf(TR.rounds, TR.teams, { placeOf: (t, i) => t.places[i], top: TR.teams.length, from: up1.at })} lit={{ [up1.t.id]: onIt ? V.green : V.gold }}
          label={pl => ordinal(pl)} at={6} h={28} step={1100} rowOf={id => { const t = tOf(id); return { name: t.short, pic: <Logo src={t.logo} name={t.name} size={20} /> }; }} />),
      ] });
    }
  }
  if (S[0]) winner("champ-second", S[0], "Second Division winner", "Your team won the Second Division.", "The Second Division was won by", "Players in the Second Division", myDiv === "second");
  // Who led each kind of points, where the race to the top graph sat in the
  // deck (Andrew, 2026-12-16: "put all those leaders on the later card with
  // harold's line graph. maybe remove the line graph? also instead of putting
  // harold in pink, put the person who is reading the deck"). The graph card,
  // champ-top, is still in Every card.
  if (kinds.length) add({ id: "champ-kinds", say: null, group: "Champs", name: "Who led each kind of points, and where the reader placed", who: "Every player", gets: true, rec: "all", steps: [
    say("Who led each kind of points"),
    wide(<div style={{ display: "grid", gap: 12 }}>
      {kinds.map((k, i) => { const mine = k.leaders.some(x => x.id === me.id), his = !mine && k.leaders.some(x => x.id === champ.id);
        const who = mine ? me : his ? champ : k.leaders[0], c = mine ? V.green : his ? V.gold : V.text, more = k.leaders.length > 1 ? ` +${k.leaders.length - 1}` : ""; return (
        <div key={k.f} className="sd-then" style={{ "--i": `${i * 0.18}s`, display: "grid", gridTemplateColumns: "56px minmax(0, 1fr) auto", alignItems: "center", gap: "0 10px", textAlign: "left" }}>
          <span style={{ gridRow: "span 2" }}><Hero src={who.photo} name={who.name} size={56} /></span>
          <span style={{ ...display("chip", { fontSize: 16, color: V.text, letterSpacing: "0.12em" }), textTransform: "uppercase" }}>{k.label}</span>
          <span style={{ gridRow: "span 2", ...numeric("stat", { fontSize: 30, color: c }), ...(c === V.text ? {} : textGlow(c, 0.6)) }}>{k.top}</span>
          <span style={{ ...display("h1", { fontSize: 19, color: c, fontWeight: 700, letterSpacing: "0.01em" }), textTransform: "uppercase", lineHeight: 1.1 }}>
            {mine ? `You${more}` : `${firstOf(who.name)}${more}`}
            {mine ? null : <span style={{ color: V.pink }}>{`  You ${ordinal(k.rankOf(me.id))}`}</span>}
          </span>
        </div>
      ); })}
    </div>),
  ] });
  add({ id: "champ-updown", say: goesUp ? "Your team is going up. Congratulations." : goesDown ? "Your team is going down for now. I think you'll come back up." : "Your team isn't going anywhere. Wish these teams luck.", group: "Champs", name: "Who goes up and who goes down", who: "Every player", gets: true, rec: "all", steps: [
    wide(<UpDown up={up} down={down} mine={me.teamId} />),
  ] });
  // The status is his, word for word (2026-12-16), and so is the shape:
  // "compress that card anyway with player avatars 3 across".
  const plain = t => ({ wide: true, el: <div style={{ ...body("body", { fontSize: 17, color: V.text }), lineHeight: 1.4, textAlign: "left" }}>{t}</div> });
  add({ id: "champ-top12", say: place <= 12 ? "You're on this list." : "This is the list to be on. You can be on it next year.", group: "Champs", name: "The top 12 and what they get next season", who: "The top 12", gets: place <= 12, rec: "all", steps: [
    say(place <= 12 ? "You are in the top 12." : "These players finished in the"),
    place <= 12 ? null : sign("Top 12"),
    wide(<div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "22px 0", paddingBottom: 12 }}>
      {playerRows.slice(0, 12).map((r, i) => { const mine = r.id === me.id; return (
        <div key={r.id} className="sd-then" style={{ "--i": `${i * 0.07}s`, display: "grid", justifyItems: "center", gap: 4, textAlign: "center" }}>
          {/* The badge is applied after the words "#1 driver status" land (Andrew,
              2026-12-16: "apply a #1 badge to all the top 12 drivers. show it being applied"). */}
          <span style={{ position: "relative", display: "inline-block", lineHeight: 0 }}>
            <Hero src={r.photo} name={r.name} size={104} glow={mine ? V.green : null} style={{ transform: `rotate(${[-4, 3, -2, 4, -3, 2][i % 6]}deg)` }} />
            <span className="sd-badge" style={{ "--i": `${2.3 + i * 0.17}s`, position: "absolute", right: -4, top: -4, minWidth: 38, height: 30, zIndex: 6, padding: "0 5px", boxSizing: "border-box", borderRadius: 13,
              display: "flex", alignItems: "center", justifyContent: "center", background: V.gold, color: "#07070c", border: "2px solid #07070c", boxShadow: `0 0 10px ${V.gold}`,
              ...numeric("stat", { fontSize: 18, color: "#07070c" }), lineHeight: 1 }}>#1</span>
            <NameTag color={mine ? V.green : V.gold}>{`P${i + 1} ${r.name.split(" ")[0]}`}</NameTag>
          </span>
        </div>
      ); })}
    </div>),
    say("The top 12 get"),
    sign("#1 driver status"),
    say("for the first half of 2027"),
    plain("It comes with a tiebreak benefit, and the right to move to a Championship Division team. More in the offseason."),
  ] });
  if (byAvg[0]) add({ id: "champ-scoring", say: byAvg[0].id === me.teamId ? "Your team scored more than anybody. That's a lot of good picks." : "They scored more than anybody this year. I'd like to know how.", group: "Champs", name: "Highest scoring team of the season", who: "Players on that team", gets: byAvg[0].id === me.teamId, rec: "all", steps: [
    say(byAvg[0].id === me.teamId ? "Your team was the highest scoring team of the season." : "The highest scoring team of the season was"),
    pic(byAvg[0], 96, V.gold),
    sign(byAvg[0].name),
    big(byAvg[0].avgRaw.toFixed(1), V.gold, 64),
    say("points a week"),
    wide(<ScoreBars items={byAvg.map(r => ({ id: r.id, name: r.short, logo: r.logo, v: r.avgRaw }))} color={V.gold} mineId={me.teamId} />),
  ] });
  if (byRecord[0]) add({ id: "champ-record", say: byRecord[0].id === me.teamId ? "Your team had the best record in the league. Well done, both of you." : "That was the best record in the league. I'm a little jealous.", group: "Champs", name: "Best record of the season", who: "Players on that team", gets: byRecord[0].id === me.teamId, rec: "no", steps: [
    say(byRecord[0].id === me.teamId ? "Your team had the best record of the season." : "The best record of the season belonged to"),
    pic(byRecord[0], 96, V.gold),
    sign(byRecord[0].name),
    big(`${byRecord[0].w}-${byRecord[0].l}${byRecord[0].d ? `-${byRecord[0].d}` : ""}`, V.gold, 64),
  ] });
  // The league's average score each race, the lowest week and the highest
  // named on the bars, and what the reader scored in each. Not in the deck:
  // put to Andrew on the report as an idea (2026-12-16, "what would make
  // things interesting").
  {
    const ids = Object.keys(champ.byRace).sort((a, b) => roundOf[a] - roundOf[b]);
    const avgs = ids.map(id => ({ id, round: roundOf[id], score: weekAvg(id), place: 99 }));
    const mean = avgs.reduce((a, w) => a + w.score, 0) / (avgs.length || 1);
    avgs.forEach(w => { w.avg = mean; });
    const lo = avgs.reduce((a, w) => (w.score < a.score ? w : a), avgs[0]), hi = avgs.reduce((a, w) => (w.score > a.score ? w : a), avgs[0]);
    const nm = w => RACE_LABEL[w.round] || `race ${w.round}`, li = avgs.indexOf(lo), hiI = avgs.indexOf(hi);
    if (avgs.length > 3 && lo !== hi) add({ id: "league-weeks", say: null, group: "Champs", name: "The league's lowest and highest scoring weeks", who: "Every player", gets: true, rec: "all", steps: [
      say("The league's average score, race by race"),
      wide(<RaceBars weeks={avgs} keysOff label="The league's average score in each race" notes={[
        { i: li, max: li < hiI ? li : undefined, lines: [`${lo.score.toFixed(1)} in ${nm(lo)}`] },
        { i: hiI, lines: [`${hi.score.toFixed(1)} in ${nm(hi)}`] }]} />),
      me.byRace[lo.id] != null ? figure(`You in ${nm(lo)}`, me.byRace[lo.id], `${ordinal(me.placeByRace[lo.id])} of ${n}`, V.blue) : null,
      me.byRace[hi.id] != null ? figure(`You in ${nm(hi)}`, me.byRace[hi.id], `${ordinal(me.placeByRace[hi.id])} of ${n}`, V.blue) : null,
    ] });
  }
  add({ id: "champ-song", say: null, group: "Champs", name: `${SONGS[0].name} plays on the last card`, who: "Every player", gets: true, rec: "all", steps: (() => {
    // The last card says who is being celebrated (Andrew, 2026-12-16: "make
    // clear on the last slide so we're celebrating harold as well as zack and
    // joe from east bay racing, who all get a free meal with the commissioner!
    // also put el camino rapido on the page and say (okay paul, you're invited
    // to the hut too, but only because of your helmet)"). His words, with the
    // names read from the standings.
    // Redone the same day ("fix it! ugly. the text is too bold. It should be
    // let's celebrate harold (harold image) as well as east Bay racing, the
    // 2026 champs! and then have joe and zack. you all get a free meal at the
    // hut with the commissioner. no need to have harold's helmet at the bottom
    // as well. also put their champ badges here. and then at the bottom. good
    // luck to everyone else next year! and thanks for playing"). The words are
    // in body type, not the heavy display face.
    const tc = C[0], sd = S[0], tcP = tc ? facesOf(tc).filter(q => q.id !== champ.id) : [], other = sd ? facesOf(sd).filter(q => q.id !== champ.id) : [];
    const cf2 = firstOf(champ.name), yr = 2026;
    const soft = (t, fs = 20) => ({ el: <div style={{ ...body("body", { fontSize: fs, color: V.text, fontWeight: 500 }), lineHeight: 1.35, textAlign: "center" }}>{t}</div> });
    // Each face has its name on it and its badge beside it, on two lines
    // ("put their badges next to them, not below. two line badge"), and the
    // sentence is two plain lines ("the as well as line is throwing me off").
    const beside = (faces, a2, b2) => wide(
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
        {faces}
        <FoilTag size={15} tight><span style={{ whiteSpace: "nowrap" }}>{a2}</span><br /><span style={{ whiteSpace: "nowrap" }}>{b2}</span></FoilTag>
      </div>);
    return [
      { el: <ScrollHint /> },
      soft(`Let's celebrate ${cf2}!`, 22),
      beside(<Heroes people={[champ]} size={150} />, "World Driver", "Champion"),
      playerRows.length > 2 ? wide(<Heroes people={[1, 2].map(k => ({ ...playerRows[k], tag: `P${k + 1} ${firstOf(playerRows[k].name)}` }))} size={88} even />) : null,
      tc ? soft(`And ${tc.name}, the ${yr} champs!`, 22) : null,
      tc ? show(<Car t={tc} w={236} drive />) : null,
      // Their video stands where their two faces were, the badge under it.
      tc && tcP.length ? wide(<TeamChampsClip />) : null,
      tc && tcP.length ? { el: <FoilTag size={15}>World Team Champions</FoilTag> } : null,
      // The team champions eat at Nations, not the Hut (Andrew, 2026-12-16:
      // "change the hut reference on the deck for zack adn joe. they are going
      // to nations"). The split into two sentences is Claude's wording of his
      // one; the champion's meal is still the Hut.
      soft(`${cf2} gets a free meal at the Hut with the commissioner.${tcP.length ? ` ${tcP.map(q => firstOf(q.name)).join(" and ")} get one at Nations.` : ""}`),
      // The Second Division champions with their car and both players ("put
      // second division champions with the car and harold and paul"). Paul's
      // helmet is here, so his line sits right under it.
      sd ? soft(`And ${sd.name}!`, 22) : null,
      sd ? show(<Car t={sd} w={220} drive />) : null,
      sd ? beside(<Heroes people={facesOf(sd)} size={96} even />, "Second Division", "Champions") : null,
      sd && other.length ? wide(<TeamChampsClip clip={PAUL_CLIP} />) : null,
      sd && other.length ? soft(`(Okay ${firstOf(other[0].name)}, you're invited to the Hut too, but only because of your helmet.)`, 18) : null,
      show(<SongBox />),
      wide(<SeasonComment me={me} />),
      soft("Good luck to everyone else next year! And thanks for playing.", 22),
    ];
  })() });
  // His video opens the deck. Put on the front after every other card is
  // built, so no card's reveal changes with the count.
  cards.unshift({ id: "intro-video", group: "Opening", name: "Andrew's video, thanks for playing", who: "Every player", gets: true, rec: "all", body: <IntroVideo boss={boss} /> });
  // The finish as a film, a card of its own ahead of the Championship
  // Division race (Andrew, 2026-12-16: "i added a new video that should
  // probably go right before the stuff about how East Bay Racing won").
  cards.push({ id: "champ-film", group: "Champs", name: "The finish, his video of the cars", who: "Every player", gets: true, rec: "all",
    body: <div style={{ ...card({ padding: 0, borderColor: `${V.blue}66` }), ...edgeGlow(V.blue, 0.7), overflow: "hidden" }}><TeamChampsClip clip={RACE_FILM} /></div> });
  cards.forEach(c => { if (!STORY.includes(c.id)) c.rec = "no"; });
  return cards;
}

// Andrew's video at the front of the deck (2026-12-16: "a little intro video
// from me saying thanks for playing"). It waits for the play button and plays
// with its own sound, as round 14's clip and the champion's video do, and a
// playing song is paused for it. Until he sends the file `src` is null and the
// card draws the frame the video will sit in, with his face in it, so the
// place it takes in the deck can be seen. The file goes in public/ and its
// path goes here; a poster is the still it rests on.
// His file is IMG_6515.mov at the top of the repo (16 Dec 2026, 18 seconds,
// 1080 by 1920); the mp4 is `avconvert -p Preset960x540` of it and the still
// is its first frame.
const INTRO = { src: "/andrew-thanks.mp4", poster: "/andrew-thanks.jpg" };
// The team champions' video, in place of their two faces on the last card
// (Andrew, 2026-12-16: "i added a video of joe and zack. use it to replace the
// avatars of them on the winning page"). His file, "Racing Champions Victory
// Message.mp4" at the top of the repo (10 seconds, 1280 by 720), taken to
// 960 by 540 with avconvert; the still is its first frame. The song that was
// playing stops for the video and comes back when it ends.
const TEAM_CHAMPS = { src: "/team-champions.mp4", poster: "/team-champions.jpg" };
// Paul's video, with the Second Division champions on the same card (Andrew,
// 2026-12-16: "there also one of paul in there now. cut it off at 6 seconds.
// include that on the second dviv champs page"). His file, "Paul Kohli Helmet
// Headshot.mp4" (10 seconds), cut to its first 6 with avconvert --duration 6.
const PAUL_CLIP = { src: "/paul-helmet.mp4", poster: "/paul-helmet.jpg" };
// His film of the finish, the card before champ-race. "Tron Formula Car
// Victory Finish.mp4" at the top of the repo (15 seconds, 1280 by 720), taken
// to 960 by 540 with avconvert; the still is its first frame.
const RACE_FILM = { src: "/champ-race-film.mp4", poster: "/champ-race-film.jpg" };
function TeamChampsClip({ clip = TEAM_CHAMPS }) {
  const song = useRef(null);
  return <Clip src={clip.src} poster={clip.poster} ratio="16 / 9"
    onStart={s => { song.current = s || song.current; }}
    onEnd={() => { if (song.current) { playSong(song.current); song.current = null; } }} />;
}
function Clip({ src, poster, ratio, onStart, onEnd, tall = "68vh" }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [left, setLeft] = useState(null);
  // A video left before its end still does what its end does (Andrew,
  // 2026-12-16: "if someone doesn't finish the harold video, the music should
  // still play"): moving to the next card takes this frame away, and that
  // counts as the end for a video that was started.
  const open = useRef(false), end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => () => { if (open.current && end.current) end.current(); }, []);
  const play = e => {
    e.stopPropagation();
    const el = ref.current;
    if (!el) return;
    // Whether a song was playing is handed to onStart, for a video that
    // gives the song back when it ends.
    const song = songSrc();
    pauseSong();
    open.current = true;
    if (onStart) onStart(song);
    el.muted = false;
    el.play().catch(() => {});
  };
  const toggle = e => { const el = ref.current; e.stopPropagation(); if (el && !el.paused) el.pause(); else play(e); };
  return (
    <div style={{ position: "relative", background: V.bg, borderRadius: 14, overflow: "hidden", aspectRatio: ratio || undefined }}>
      <video ref={ref} src={src} poster={poster || undefined} playsInline preload="metadata" onClick={toggle}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={e => setLeft(secondsLeft(e.currentTarget))} onPlaying={e => setLeft(secondsLeft(e.currentTarget))} onDurationChange={e => { if (!e.currentTarget.paused) setLeft(secondsLeft(e.currentTarget)); }}
        onEnded={() => { open.current = false; setPlaying(false); setLeft(null); if (ref.current && poster) ref.current.load(); if (onEnd) onEnd(); }}
        style={{ display: "block", width: "100%", height: ratio ? "100%" : undefined, maxHeight: ratio ? undefined : `var(--clip-tall, ${tall})`, objectFit: ratio ? "cover" : "contain", cursor: "pointer" }} />
      <SecondsLeft left={left} />
      {!playing && <button onClick={play} aria-label="Play the video" data-ring={V.gold} style={{ ...BTN, position: "absolute", inset: 0 }}><PlayDot /></button>}
    </div>
  );
}
// "Scroll down" on a long card, where nobody could miss it (Andrew,
// 2026-12-16: "its not clear on the last card to scroll down. can you make it
// clearer with an animated arrow"). A gold pill with three chevrons running
// downward, pinned in the bottom right corner above the Next bar (in the
// middle it sat on the Play Video button), in a
// portal so a moving card cannot carry it off. It goes once the foot of the
// page is near, and a press scrolls most of a screen down.
const InPlay = createContext(false);
function ScrollHint() {
  const play = useContext(InPlay);
  const [more, setMore] = useState(true);
  useEffect(() => {
    const check = () => { const d = document.documentElement; setMore(window.innerHeight + window.scrollY < d.scrollHeight - 180); };
    check();
    const t = setInterval(check, 700);   // the card grows as its steps arrive
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => { clearInterval(t); window.removeEventListener("scroll", check); window.removeEventListener("resize", check); };
  }, []);
  if (!play || !more || typeof document === "undefined") return null;
  return createPortal(
    <button onClick={e => { e.stopPropagation(); window.scrollBy({ top: window.innerHeight * 0.7, behavior: "smooth" }); }} aria-label="Scroll down" data-ring={V.gold}
      style={{ ...BTN, position: "fixed", right: "max(12px, calc(50vw - 228px))", bottom: "calc(96px + env(safe-area-inset-bottom))", zIndex: 30,
        display: "grid", justifyItems: "center", gap: 0, padding: "8px 14px 4px", borderRadius: 18, background: V.gold, boxShadow: `0 0 22px ${V.gold}aa, 0 6px 18px #000a`,
        ...display("chip", { fontSize: 17, color: V.bg, letterSpacing: "0.1em" }), textTransform: "uppercase", whiteSpace: "nowrap" }}>
      Scroll down
      <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true" fill="none" stroke={V.bg} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        {[0, 1, 2].map(i => <path key={i} className="sd-chev" style={{ "--i": i }} d={`M6 ${5 + i * 12}l11 9 11-9`} />)}
      </svg>
    </button>, document.body);
}
const PlayDot = () => <PlayVideo />;
function IntroVideo({ boss }) {
  return (
    <div style={{ ...card({ padding: 0, borderColor: `${V.gold}66` }), ...edgeGlow(V.gold, 0.7), overflow: "hidden" }}>
      {INTRO.src ? <Clip src={INTRO.src} poster={INTRO.poster} /> : (
        <div style={{ position: "relative", aspectRatio: "4 / 5", background: `radial-gradient(circle at 50% 42%, ${V.gold}22, ${V.bg} 70%)`,
          display: "grid", placeItems: "center", alignContent: "center", gap: 16, textAlign: "center", padding: 16 }}>
          {boss && <Face src={boss.photo} name={boss.name} size={148} ring={V.gold} glow />}
          <div style={{ ...display("h2", { fontSize: 20, color: V.text }), textTransform: "uppercase", lineHeight: 1.2 }}>[Your video goes here]</div>
          <PlayDot />
        </div>
      )}
    </div>
  );
}

// A box on the last card for a player to write to Andrew (2026-12-16: "can we
// have a comment box! tell andrew how you felt about this season of F5 (or
// text him if you prefer)"). One row to season_comments a send, the same
// pattern as HelmetRequest.jsx. The table lands with scripts/season_comments.sql;
// until it does, a send says so.
function SeasonComment({ me }) {
  const [text, setText] = useState(""), [state, setState] = useState("idle"), [err, setErr] = useState(null);
  const send = async e => {
    e.stopPropagation();
    const message = text.trim(); if (!message) return;
    setState("sending"); setErr(null);
    try {
      const { data, error } = await supabase.from("season_comments").insert({ player_id: me.id || null, player_name: me.name, season: 2026, message }).select();
      if (error) throw error;
      if (!data || !data.length) throw new Error("nothing was written");
      setState("sent"); setText("");
    } catch (x) {
      setErr(/season_comments/.test(String(x && x.message)) || (x && x.code === "PGRST205") ? "Comments are not switched on yet. Run scripts/season_comments.sql." : String((x && x.message) || x));
      setState("error");
    }
  };
  const on = !!text.trim() && state !== "sending";
  return (
    <div onClick={e => e.stopPropagation()} style={{ display: "grid", gap: 10, textAlign: "center" }}>
      <div style={{ ...body("body", { fontSize: 20, color: V.text, fontWeight: 500 }), lineHeight: 1.35 }}>How did this season of F5 go for you? Tell Andrew here, or text him if you prefer.</div>
      {state === "sent"
        ? <div style={{ ...display("h1", { fontSize: 20, color: V.green, fontWeight: 700 }), ...textGlow(V.green, 0.6), textTransform: "uppercase" }}>Sent. Thanks! I appreciate it.</div>
        : <>
          <textarea value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.stopPropagation()} rows={4} disabled={state === "sending"} aria-label="Your comment to Andrew"
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 14, resize: "vertical", background: V.bg3, border: `1.5px solid ${V.border2}`, color: V.text,
              ...body("body", { fontSize: 17, color: V.text }), lineHeight: 1.4, outline: "none" }} />
          {err && <div style={{ ...body("body", { fontSize: 16, color: V.pink }) }}>{err}</div>}
          <button onClick={send} disabled={!on} style={{ ...display("h3", { fontSize: 16, color: on ? V.bg : V.text }), background: on ? V.pink : V.bg4, border: "none", borderRadius: 12, padding: "12px 18px",
            cursor: on ? "pointer" : "default", textTransform: "uppercase", justifySelf: "center" }}>{state === "sending" ? "Sending" : "Send to Andrew"}</button>
        </>}
    </div>
  );
}
function SongBox() {
  const song = SONGS[0];
  const [on, setOn] = useState(() => songSrc() === song.src);
  useEffect(() => onSong(() => setOn(songSrc() === song.src)), [song.src]);
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 10, textAlign: "center" }}>
      <div style={{ ...display("h1", { fontSize: 24, color: V.text }), textTransform: "uppercase" }}>{song.name}</div>
      <button onClick={e => { e.stopPropagation(); if (on) pauseSong(); else playSong(song.src); }} style={{ ...display("h3", { fontSize: 16, color: V.bg }), background: V.gold, border: "none",
        borderRadius: 12, padding: "12px 18px", cursor: "pointer", textTransform: "uppercase" }}>{on ? `Pause ${song.name}` : `Listen to ${song.name}`}</button>
    </div>
  );
}

// How one card hands off to the next (Andrew, 2026-12-09: "make the transition
// from one card to the next to be different? on one it's swipe, another swipe
// left, another press a button (with animation), another with a click your
// face, etc, have reasons for this", then "think about the theme. vegas race").
// Fifteen moves, each a thing a hand does at a race or in a casino, and each
// tied to what the NEXT card is about, which is its reason. A move is a control
// (Go) and a way for the card to leave and the next to arrive (go-out, go-in).
// The names, labels and reasons are Claude's and his to change.
const SHELL_CSS = `
.sd-shell{max-width:480px;margin:0 auto;padding:0 16px 110px}
.sd-side{position:sticky;top:0;z-index:20}
@media (max-width:899px){.sd-side.sd-play{position:static}}
@media (min-width:900px){
  .sd-shell{max-width:880px;display:grid;grid-template-columns:340px minmax(0,480px);grid-template-rows:auto 1fr;column-gap:32px;align-items:start}
  .sd-title{grid-column:1;grid-row:1}
  .sd-side{grid-column:1;grid-row:2;border-bottom:none!important;max-height:100vh;overflow-y:auto;padding-bottom:20px!important}
  .sd-main{grid-column:2;grid-row:1 / span 2;min-width:0;padding-top:14px}
  .sd-slot{padding-top:14px;display:grid;gap:12px}
}
`;
const useWide = () => {
  const q = "(min-width:900px)";
  const [w, setW] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q), f = () => setW(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return w;
};
const GO_CSS = `
@keyframes goLeftOut { from { transform: translateX(var(--dx, 0px)); } to { transform: translateX(-115%) skewX(-12deg); opacity: .4; } }
@keyframes goLeftIn { from { transform: translateX(115%) skewX(-12deg); } }
@keyframes goUpOut { from { transform: translateY(var(--dy, 0px)); } to { transform: translateY(-110%); opacity: .3; } }
@keyframes goUpIn { from { transform: translateY(60%); opacity: 0; } }
@keyframes goDownOut { from { transform: translateY(var(--dy, 0px)); } to { transform: translateY(110%); opacity: .3; } }
@keyframes goDownIn { from { transform: translateY(-60%); opacity: 0; } }
@keyframes goDealOut { to { transform: translate(-120%, 10%) rotate(-14deg); opacity: .5; } }
@keyframes goDealIn { 0% { transform: translate(70%, 90%) rotate(28deg) scale(.5); opacity: 0; } 70% { transform: translate(-1%, -1%) rotate(-2deg) scale(1.02); opacity: 1; } 100% { transform: none; } }
@keyframes goReelOut { to { transform: translateY(110%); filter: blur(6px); } }
@keyframes goReelIn { 0% { transform: translateY(-120%); filter: blur(8px); } 55% { transform: translateY(18px); filter: none; } 78% { transform: translateY(-7px); } 100% { transform: none; } }
@keyframes goFadeOut { to { opacity: 0; transform: scale(.92); } }
@keyframes goFadeIn { from { opacity: 0; } }
@keyframes goGrowIn { 0% { opacity: 0; transform: scale(.15); } 70% { opacity: 1; transform: scale(1.04); } 100% { transform: none; } }
@keyframes goLaunchOut { to { transform: scale(1.7); opacity: 0; filter: blur(10px); } }
@keyframes goLaunchIn { from { transform: scale(.7); opacity: 0; } }
@keyframes goSpinOut { to { transform: rotate(240deg) scale(.2); opacity: 0; } }
@keyframes goSpinIn { from { transform: rotate(-240deg) scale(.2); opacity: 0; } }
@keyframes goJackOut { 40% { transform: translateY(-14px); } 100% { transform: translate(115%, -14px); } }
@keyframes goJackIn { 0% { transform: translate(-115%, -14px); } 70% { transform: translateY(-14px); } 100% { transform: none; } }
@keyframes goOffOut { 0% { opacity: 1; } 30% { opacity: .2; } 45% { opacity: .8; } 100% { opacity: 0; } }
@keyframes goFlagWipe { from { transform: translateX(-140%) skewX(-18deg); } to { transform: translateX(140%) skewX(-18deg); } }
.go-out { animation: goFadeOut .42s ease-in forwards; }
.go-in { animation: goFadeIn .5s ease-out both; }
.go-out.go-left { animation-name: goLeftOut; } .go-in.go-left { animation-name: goLeftIn; }
.go-out.go-up { animation-name: goUpOut; } .go-in.go-up { animation-name: goUpIn; }
.go-out.go-down { animation-name: goDownOut; } .go-in.go-down { animation-name: goDownIn; }
.go-out.go-deal { animation-name: goDealOut; } .go-in.go-deal { animation-name: goDealIn; }
.go-out.go-lever { animation-name: goReelOut; } .go-in.go-lever { animation: goReelIn .6s ease-out both; }
.go-in.go-face, .go-in.go-logo { animation: goGrowIn .6s ease-out both; transform-origin: 50% 110%; }
.go-out.go-lights { animation-name: goLaunchOut; } .go-in.go-lights, .go-in.go-record { animation-name: goLaunchIn; }
.go-out.go-wheel { animation-name: goSpinOut; } .go-in.go-wheel { animation: goSpinIn .6s ease-out both; }
.go-out.go-hold { animation-name: goJackOut; } .go-in.go-hold { animation: goJackIn .6s ease-out both; }
.go-out.go-switch { animation-name: goOffOut; } .go-in.go-switch { animation: sdIgnite 1s steps(1, end) both; }
@keyframes goDiscOut { to { transform: rotate(540deg) scale(.15); border-radius: 50%; opacity: 0; } }
@keyframes goPotOut { to { transform: perspective(900px) translateY(-45%) rotateX(50deg) scale(.5); opacity: 0; } }
@keyframes goPotIn { from { transform: translateY(60%) scale(.8); opacity: 0; } }
@keyframes goBackOut { to { transform: translateX(115%) skewX(12deg); filter: blur(4px); opacity: .4; } }
@keyframes goBackIn { from { transform: translateX(-115%) skewX(12deg); filter: blur(4px); } }
.go-out.go-deal, .go-in.go-deal { animation-duration: .5s; } .go-in.go-deal { animation-timing-function: cubic-bezier(.2, .8, .3, 1); }
.go-out.go-record { animation-name: goDiscOut; }
.go-out.go-chips { animation-name: goPotOut; } .go-in.go-chips { animation-name: goPotIn; }
.go-out.go-rewind { animation-name: goBackOut; } .go-in.go-rewind { animation-name: goBackIn; }
@keyframes goRev { 50% { transform: translate(1.5px, -1px); } }
@keyframes goJit { 50% { transform: translateY(6px); } }
@keyframes goWob { 30% { transform: rotate(-3deg); } 70% { transform: rotate(3deg); } }
@keyframes goDark { to { filter: brightness(.12); } }
@keyframes goLean { to { transform: perspective(900px) rotateX(9deg) scale(.97); } }
@keyframes goScrub { 50% { transform: translateX(7px); } }
.go-pre.go-lights { animation: goRev .09s linear infinite; }
.go-pre.go-lever { animation: goJit .12s linear infinite; filter: blur(1.5px); }
.go-pre.go-wheel, .go-pre.go-record { animation: goWob 1.1s ease-in-out both; }
.go-pre.go-switch { animation: goDark .3s ease-out forwards; }
.go-out.go-switch { filter: brightness(.12); }
.go-pre.go-chips { animation: goLean .45s ease-out forwards; }
.go-pre.go-rewind { animation: goScrub .1s linear infinite; filter: blur(1px); }
@keyframes goStreak { from { transform: translateX(100%); } to { transform: translateX(-100%); } }
.go-streak { position: absolute; inset: 0 -50%; z-index: 5; pointer-events: none; opacity: .55; animation: goStreak .7s linear both; }
.go-streak.go-back { animation-direction: reverse; }
@keyframes goRing { from { transform: translate(-50%, 50%) scale(0); opacity: 1; } to { transform: translate(-50%, 50%) scale(9); opacity: 0; } }
.go-ring { position: absolute; left: 50%; bottom: 0; width: 80px; height: 80px; border-radius: 50%; z-index: 5; pointer-events: none; animation: goRing .8s ease-out both; }
.go-flagwipe { position: absolute; inset: -10% -20%; z-index: 5; pointer-events: none; animation: goFlagWipe .95s ease-in-out both; }
@keyframes goReel { to { transform: translateY(-87.5%); } }
.go-reel { animation: goReel .8s cubic-bezier(.2, .7, .3, 1) var(--i, 0s) both; }
@keyframes goWheel { to { transform: rotate(1020deg); } }
.go-wheel { animation: goWheel 1.15s cubic-bezier(.15, .6, .2, 1) both; }
@keyframes goBeat { 50% { transform: scale(1.08); } }
.go-beat { animation: goBeat 1.4s ease-in-out infinite; }
@keyframes goNudge { 50% { transform: translateX(-10px); opacity: .5; } }
.go-nudge { animation: goNudge 1.1s ease-in-out infinite; }
@keyframes goFill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.go-fill { animation: goFill 1.1s linear forwards; }
@keyframes goWave { 50% { transform: skewY(-8deg) rotate(-4deg); } }
.go-wave { animation: goWave 1.2s ease-in-out infinite; }
@keyframes goTurn { to { transform: rotate(360deg); } }
.go-turn { animation: goTurn 3s linear infinite; }
@media (prefers-reduced-motion: reduce) { .go-out, .go-in, .go-pre, .go-beat, .go-nudge, .go-wave, .go-turn, .go-flagwipe { animation: none !important; } .go-flagwipe, .go-streak, .go-ring { display: none; } }
`;
const MOVES = {
  lights: { name: "Lights out", label: "Click the lights to start the race", why: "A race starts when the five lights go out, so the deck starts that way." },
  flag: { name: "Checkered flag", label: "Wave the flag", why: "The next card is the champion, so the checkered flag crosses the screen first." },
  left: { name: "Overtake", label: "Swipe left", why: "The team gained a place in the last week, so the card is passed like a car." },
  down: { name: "Drop", label: "Swipe down", why: "The team lost a place in the last week, so the thumb moves the way the team did." },
  record: { name: "Drop the needle", label: "Drop the needle", why: "The last card is the song, so the reader puts the record on." },
  tap: { name: "Next", label: "Next", why: "Every other card is a plain tap, so the moves that mean something stand out." },
};
// Which move leads INTO a card. A card can carry its own (`go`, as team-next
// does: an overtake when the team gained a place in the last week, a drop when
// it lost one). The first card always starts on the lights and every card
// without a move of its own is a plain tap (Andrew, 2026-12-10: the moves were
// "random", "remove the vegas ones").
const INTO = { "champ-driver": "flag", "champ-song": "record" };
const moveInto = c => c.go || INTO[c.id] || null;
const kindsFor = deck => deck.map((c, i) => (i === 0 ? "lights" : moveInto(c) || "tap"));
// The deck, in order (Andrew, 2026-12-10: "give people what's most relevant
// first", "start with the results card for this week, then harold being
// champ", "tell stories", and the team champion is left out for now). Every
// other card stays in Every card as a candidate, off unless he marks it in.
// 2026-12-16, Andrew: "we should highlight the season stuff, not totally the
// last race". One card on the last race, his question, then the season: you,
// your team, the champs. The last ten laps came out with that; they are still
// candidates in Every card.
// Harold's video comes straight after Andrew's (2026-12-16: "harold video
// should be right after mine").
const STORY = ["intro-video", "champ-driver",
  // the last race, walked through: team, team standings, you, your standings
  "week-team", "team-next", "week-result",
  // teams
  // champ-late-turns is out (Andrew, 2026-12-16: "there's still some repetition
  // for me. deck is too long"): its three laps are the columns of champ-late-if.
  "champ-film", "champ-race", "champ-late", "champ-late-if", "team-why", "champ-updown", "team-line",
  // players
  "champ-kinds", "champ-top12", "you-teammate", "you-rival", "you-highlights", "team-season", "champ-song"];
const storyAt = c => { const k = STORY.indexOf(c.id); return k < 0 ? 99 : k; };
const REEL = ["7", "3", "9", "1", "5", "2", "8", "7"];
const BTN = { background: "none", border: "none", padding: 0, margin: 0, cursor: "pointer", color: V.text, font: "inherit" };

// The control for one move. It plays its own animation first (the lights come
// on, the reels spin), then calls onGo and the card leaves.
function Go({ kind, me, team, onGo, onDrag, onHold, busy }) {
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  const timers = useRef([]), drag = useRef(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const after = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  // The stage is told the moment the move starts, with how long the control's
  // own animation runs, so the card can wind up with it.
  const fire = (pre = 0) => { if (on || busy) return; setOn(1); onGo(pre); after(pre + 1500, () => { setOn(0); setHeld(false); }); };
  const lights = () => {
    if (on || busy) return;
    setOn(1); onGo(1620);
    [2, 3, 4, 5].forEach(n => after((n - 1) * 230, () => setOn(n)));
    after(1500, () => setOn(6));
    after(3100, () => setOn(0));
  };
  const pad = (dir, pre, follow) => dragFns(drag, dir, () => fire(pre), follow ? onDrag : null, true, true);
  const m = MOVES[kind];
  let ctl = null;
  if (kind === "lights") ctl = (
    <button onClick={lights} aria-label={m.label} style={{ ...BTN, display: "flex", gap: 8, padding: "10px 14px", borderRadius: 16, background: V.bg3, border: `1.5px solid ${V.border2}` }}>
      {[1, 2, 3, 4, 5].map(n => { const lit = on >= n && on < 6; return <span key={n} style={{ width: 30, height: 30, borderRadius: "50%", background: lit ? V.red : V.bg, border: `2px solid ${lit ? V.red : V.border2}`, boxShadow: lit ? `0 0 16px ${V.red}` : "none" }} />; })}
    </button>
  );
  else if (kind === "deal") ctl = (
    <button onClick={() => fire(320)} aria-label={m.label} style={{ ...BTN, position: "relative", width: 74, height: 100 }}>
      {[0, 1, 2].map(i => <span key={i} style={{ position: "absolute", inset: 0, borderRadius: 10, background: `repeating-linear-gradient(45deg, ${V.pink} 0 6px, ${V.bg3} 6px 12px)`, border: `2px solid ${V.text}`,
        transform: i === 2 && on ? "translate(40px, -26px) rotate(14deg)" : `translate(${i * 4 - 4}px, ${4 - i * 4}px)`, transition: "transform .3s ease-out" }} />)}
    </button>
  );
  else if (kind === "lever") ctl = (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ display: "flex", gap: 6, padding: 8, borderRadius: 14, background: V.bg3, border: `2px solid ${V.gold}` }}>
        {[0, 1, 2].map(i => (
          <span key={i} style={{ display: "block", width: 38, height: 46, overflow: "hidden", borderRadius: 8, background: V.bg }}>
            <span className={on ? "go-reel" : undefined} style={{ display: "block", "--i": `${i * 0.12}s` }}>
              {REEL.map((d, j) => <span key={j} style={{ height: 46, display: "grid", placeItems: "center", ...numeric("hero", { fontSize: 30, color: V.gold }) }}>{d}</span>)}
            </span>
          </span>
        ))}
      </div>
      <button {...pad("down", 900, false)} aria-label={m.label} style={{ ...BTN, touchAction: "none", position: "relative", width: 34, height: 92 }}>
        <span style={{ position: "absolute", left: 14, top: 14, bottom: 6, width: 6, borderRadius: 3, background: V.border2 }} />
        <span style={{ position: "absolute", left: 3, top: 0, width: 28, height: 28, borderRadius: "50%", background: V.red, boxShadow: `0 0 14px ${V.red}`, transform: on ? "translateY(58px)" : "none", transition: "transform .25s ease-in" }} />
      </button>
    </div>
  );
  else if (kind === "face" || (kind === "logo" && !team)) ctl = (
    <button onClick={() => fire(0)} aria-label={m.label} className="go-beat" style={{ ...BTN, borderRadius: "50%" }}><Face src={me.photo} name={me.name} size={84} ring={V.green} glow /></button>
  );
  else if (kind === "logo") ctl = (
    <button onClick={() => fire(0)} aria-label={m.label} className="go-beat" style={BTN}><Logo src={team.logo} name={team.name} size={84} glow={V.green} /></button>
  );
  else if (kind === "left" || kind === "up" || kind === "down") ctl = (
    <button {...pad(kind, 0, true)} aria-label={m.label} style={{ ...BTN, touchAction: "none", width: "100%", height: 84, borderRadius: 16, background: V.bg3, border: `1.5px dashed ${V.blue}`, display: "grid", placeItems: "center" }}>
      <span style={{ display: "block", transform: kind === "up" ? "rotate(90deg)" : kind === "down" ? "rotate(-90deg)" : "none" }}>
        <svg className="go-nudge" width="64" height="40" viewBox="0 0 64 40" style={{ display: "block" }}>
          {[0, 16, 32].map(x => <polyline key={x} points={`${22 + x},6 ${8 + x},20 ${22 + x},34`} fill="none" stroke={V.blue} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />)}
        </svg>
      </span>
    </button>
  );
  else if (kind === "wheel") ctl = (
    <button onClick={() => fire(1150)} aria-label={m.label} style={{ ...BTN, position: "relative", width: 92, height: 92 }}>
      <span className={on ? "go-wheel" : undefined} style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `repeating-conic-gradient(${V.red} 0 20deg, ${V.bg} 20deg 40deg)`, border: `4px solid ${V.gold}`, boxShadow: `0 0 16px ${V.gold}` }} />
      <span style={{ position: "absolute", inset: 34, borderRadius: "50%", background: V.gold }} />
      <span style={{ position: "absolute", left: "50%", top: -6, width: 0, height: 0, marginLeft: -7, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderTop: `14px solid ${V.text}` }} />
    </button>
  );
  else if (kind === "hold") {
    const let_go = () => { if (!on) { setHeld(false); if (onHold) onHold(false); } };
    ctl = (
      <button onPointerDown={() => { if (!on && !busy) { setHeld(true); if (onHold) onHold(true); } }} onPointerUp={let_go} onPointerLeave={let_go} onContextMenu={e => e.preventDefault()} aria-label={m.label}
        style={{ ...BTN, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", position: "relative", overflow: "hidden", width: "100%", height: 60, borderRadius: 16, background: V.bg3, border: `2px solid ${V.gold}` }}>
        {held && <span className="go-fill" onAnimationEnd={() => { if (onHold) onHold(false); fire(0); }} style={{ position: "absolute", inset: 0, background: V.gold, transformOrigin: "left" }} />}
      </button>
    );
  }
  else if (kind === "tap") ctl = (
    <button onClick={() => fire(0)} aria-label={m.label} style={{ ...BTN, ...display("chip", { fontSize: 16, color: V.bg }), background: V.text, borderRadius: 999, padding: "12px 30px" }}>Next</button>
  );
  else if (kind === "flag") ctl = (
    <button onClick={() => fire(0)} aria-label={m.label} style={{ ...BTN, display: "flex", alignItems: "flex-start" }}>
      <span style={{ width: 4, height: 84, background: V.text, borderRadius: 2 }} />
      <span className="go-wave" style={{ width: 84, height: 56, background: `repeating-conic-gradient(${V.text} 0 25%, ${V.bg} 0 50%) 0 0 / 28px 28px`, border: `1.5px solid ${V.text}`, transformOrigin: "left center" }} />
    </button>
  );
  else if (kind === "switch") ctl = (
    <button onClick={() => fire(300)} role="switch" aria-checked={!!on} aria-label={m.label} style={{ ...BTN, position: "relative", width: 96, height: 48, borderRadius: 999, background: on ? V.pink : V.bg3, border: `2px solid ${V.pink}`, boxShadow: on ? `0 0 18px ${V.pink}` : "none", transition: "background .25s" }}>
      <span style={{ position: "absolute", top: 4, left: 4, width: 36, height: 36, borderRadius: "50%", background: V.text, transform: on ? "translateX(48px)" : "none", transition: "transform .25s" }} />
    </button>
  );
  else if (kind === "chips") ctl = (
    <button onClick={() => fire(450)} aria-label={m.label} style={{ ...BTN, position: "relative", width: 116, height: 78 }}>
      {[V.gold, V.pink, V.blue].map((c, i) => <span key={c} style={{ position: "absolute", left: 18 + i * 14, bottom: i * 9, width: 52, height: 52, borderRadius: "50%", background: c, border: `4px dashed ${V.bg}`,
        boxShadow: `0 0 0 3px ${c}, 0 0 12px ${c}`, transform: on ? `translate(${(i - 1) * 28}px, -${22 + i * 6}px) scale(.85)` : "none", transition: `transform .4s cubic-bezier(.2, .8, .3, 1) ${i * 0.06}s` }} />)}
    </button>
  );
  else if (kind === "rewind") ctl = (
    <button {...pad("left", 550, false)} aria-label={m.label} style={{ ...BTN, touchAction: "none", position: "relative", width: "100%", height: 56, borderRadius: 16, background: V.bg3, border: `1.5px solid ${V.purple}` }}>
      <span style={{ position: "absolute", left: 18, right: 18, top: 26, height: 4, borderRadius: 2, background: `repeating-linear-gradient(90deg, ${V.text} 0 2px, ${V.border2} 2px 10%)` }} />
      <span style={{ position: "absolute", top: 12, right: on ? "calc(100% - 46px)" : 14, width: 32, height: 32, borderRadius: "50%", background: V.purple, boxShadow: `0 0 14px ${V.purple}`, transition: "right .5s cubic-bezier(.3, .1, .2, 1)" }} />
    </button>
  );
  else ctl = (
    <button onClick={() => fire(500)} aria-label={m.label} style={{ ...BTN, position: "relative", width: 100, height: 92 }}>
      <span className="go-turn" style={{ position: "absolute", left: 0, top: 0, width: 92, height: 92, borderRadius: "50%", background: `repeating-radial-gradient(circle, ${V.bg} 0 3px, ${V.bg3} 3px 5px)`, border: `2px solid ${V.border2}` }} />
      <span style={{ position: "absolute", left: 32, top: 32, width: 28, height: 28, borderRadius: "50%", background: V.gold }} />
      <span style={{ position: "absolute", right: 0, top: -2, width: 5, height: 52, borderRadius: 3, background: V.text, transformOrigin: "top center", transform: on ? "rotate(28deg)" : "rotate(4deg)", transition: "transform .45s" }} />
    </button>
  );
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 10, padding: "14px 0 6px" }}>
      {ctl}
      {kind !== "tap" && <div style={{ ...display("chip", { fontSize: 15, color: V.text }), textTransform: "uppercase", letterSpacing: "0.06em" }}>{m.label}</div>}
    </div>
  );
}

// A drag in one direction: the card follows the thumb (setDrag), a release far
// enough fires, a short one lets the card spring back. The control's own pad
// captures the pointer and also answers a tap; the card itself does neither,
// so a tap on it still replays its plot and a button inside it still works.
const dragFns = (ref, dir, fire, setDrag, tapOk, capture) => {
  const end = () => { ref.current = null; if (setDrag) setDrag(null); };
  return {
    onPointerDown: e => { ref.current = { x: e.clientX, y: e.clientY }; if (capture) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* a tap still works */ } } },
    onPointerMove: e => {
      const d = ref.current; if (!d || !setDrag) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      setDrag(dir === "left" ? { x: Math.min(0, dx), y: 0 } : dir === "up" ? { x: 0, y: Math.min(0, dy) } : { x: 0, y: Math.max(0, dy) });
    },
    onPointerUp: e => {
      const d = ref.current; ref.current = null; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y, far = dir === "left" ? dx < -48 : dir === "up" ? dy < -48 : dy > 48;
      if (far || (tapOk && Math.abs(dx) < 8 && Math.abs(dy) < 8)) fire(); else if (setDrag) setDrag(null);
    },
    onPointerCancel: end, onPointerLeave: capture ? undefined : end,
  };
};
// One card leaves, the next arrives, both the way the move says. A move with a
// wind-up (the lights, the reels, the wheel) holds the card in "pre" first.
function useSwap(advance) {
  const [ph, setPh] = useState(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  const go = (kind, pre = 0) => {
    if (ph) return;
    const out = () => {
      setPh({ p: "out", kind });
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no motor */ }
      tone(kind === "switch" ? "sign" : kind === "flag" ? "win" : "lock");
      later(kind === "deal" ? 500 : 420, () => { advance(); setPh({ p: "in", kind }); later(1050, () => setPh(null)); });
    };
    if (pre) { setPh({ p: "pre", kind }); later(pre, out); } else out();
  };
  return [ph, go];
}
function Stage({ ph, k, drag, lift, handlers, children }) {
  const moving = ph && ph.p !== "pre";
  const style = ph ? { "--dx": `${drag ? drag.x : 0}px`, "--dy": `${drag ? drag.y : 0}px` }
    : drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 40}deg)` }
    : { transform: lift ? "translateY(-10px) scale(1.015)" : "none", transition: "transform .25s ease-out" };
  const lines = c => `repeating-linear-gradient(0deg, transparent 0 26px, ${c} 26px 28px)`;
  return (
    <div {...(handlers || {})} style={{ position: "relative", overflow: "hidden", borderRadius: 18, touchAction: handlers ? "pan-y" : undefined }}>
      <div key={k} className={ph ? `go-${ph.p} go-${ph.kind}` : undefined} style={style}>{children}</div>
      {moving && ph.kind === "flag" && <div className="go-flagwipe" aria-hidden="true" style={{ background: `repeating-conic-gradient(${V.text} 0 25%, ${V.bg} 0 50%) 0 0 / 56px 56px` }} />}
      {moving && ph.kind === "left" && <div className="go-streak" aria-hidden="true" style={{ background: lines(V.blue) }} />}
      {moving && ph.kind === "rewind" && <div className="go-streak go-back" aria-hidden="true" style={{ background: lines(V.purple) }} />}
      {moving && (ph.kind === "face" || ph.kind === "logo") && <div className="go-ring" aria-hidden="true" style={{ border: `3px solid ${V.green}`, boxShadow: `0 0 18px ${V.green}` }} />}
    </div>
  );
}
const GO_MARKS = [["keep", "Keep", V.green], ["no", "No", V.pink]];
const chip = c => ({ ...body("bodySm", { fontSize: 16, color: V.bg, fontWeight: 700 }), background: c, borderRadius: 10, padding: "5px 10px" });
function MoveMarks({ kind, into, marks, mark, pill }) {
  const id = `go:${kind}`, m = marks[id] || {}, mv = MOVES[kind];
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <span style={chip(V.blue)}>{mv.name}</span>
        {into && <span style={chip(V.green)}>{`Leads into: ${into}`}</span>}
        <span style={chip(V.gold)}>{mv.why}</span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {GO_MARKS.map(([p, t, col]) => (
          <button key={p} onClick={() => mark(id, { pick: m.pick === p ? "" : p, card: mv.name })} aria-pressed={m.pick === p} style={pill(m.pick === p, col)}>{t}</button>
        ))}
      </div>
      <input type="text" value={m.note || ""} onChange={e => mark(id, { note: e.target.value, card: mv.name })} aria-label={`Note on ${mv.name}`}
        style={{ ...body("body", { fontSize: 15, color: V.text }), background: V.bg3, border: `1px solid ${V.border2}`, borderRadius: 10, padding: "10px 12px", width: "100%", boxSizing: "border-box" }} />
    </div>
  );
}
// The player's deck one card at a time, each handed to the next by its move.
// A star on a card, for the deck players see (Andrew, 2026-12-16: "i'm
// wondering if i can know if people liked it. like, can they star each card if
// they want?"). One row a player a card in deck_stars
// (scripts/deck_stars.sql); a second tap takes it back. The stars are also
// kept in this browser, so the star stays lit on the next load, and anything
// starred before the table existed is sent the next time the deck opens.
// Read them with scripts/read-deck-stars.mjs.
const STAR_LS = "f5_deck_stars_2026";
const readStars = who => { try { return (JSON.parse(localStorage.getItem(STAR_LS) || "{}")[who]) || {}; } catch (e) { return {}; } };
const keepStars = (who, mine) => { try { const allOf = JSON.parse(localStorage.getItem(STAR_LS) || "{}"); allOf[who] = mine; localStorage.setItem(STAR_LS, JSON.stringify(allOf)); } catch (e) { /* this visit only */ } };
const starRow = (me, id) => ({ player_id: me.id || null, player_name: me.name, season: 2026, card: id });
// A write that fails (no table yet, no network) is left for the next open.
const sendStars = (me, ids) => ids.length
  ? supabase.from("deck_stars").upsert(ids.map(id => starRow(me, id)), { onConflict: "player_name,season,card", ignoreDuplicates: true }).select().then(() => {}, () => {})
  : Promise.resolve();
function useStars(me, on) {
  const [mine, setMine] = useState(() => (on ? readStars(me.name) : {}));
  useEffect(() => { if (on) sendStars(me, Object.keys(readStars(me.name))); }, [on, me.name]);
  const flip = id => setMine(was => {
    const next = { ...was };
    if (next[id]) { delete next[id]; supabase.from("deck_stars").delete().eq("player_name", me.name).eq("season", 2026).eq("card", id).select().then(() => {}, () => {}); }
    else { next[id] = 1; sendStars(me, [id]); }
    keepStars(me.name, next);
    return next;
  });
  return [mine, flip];
}
function Star({ lit, onFlip }) {
  return (
    <button onClick={onFlip} aria-pressed={lit} aria-label={lit ? "Take your star off this card" : "Star this card"} data-ring={V.gold}
      style={{ ...BTN, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, padding: "8px 14px", borderRadius: 999,
        border: `1.5px solid ${lit ? V.gold : V.border2}`, background: lit ? `${V.gold}22` : "transparent",
        ...body("body", { fontSize: 16, color: lit ? V.gold : V.text }) }}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" fill={lit ? V.gold : "none"} stroke={lit ? V.gold : V.text} strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      {lit ? "Starred" : "Star this card"}
    </button>
  );
}
function Play({ deck: all, me, team, marks, mark, pill, slot, plain = false, onExit }) {
  const [stars, flipStar] = useStars(me, plain);
  // Andrew's video is the first page, over the lights, and the race starts
  // from there (2026-12-16: "my video should be on the first page ahead of
  // starting the race"). The cards that follow are the deck without it.
  const opener = all[0] && all[0].id === "intro-video" ? all[0] : null;
  const deck = opener ? all.slice(1) : all;
  // The first page has to show the video and the lights together, with no
  // scrolling (Andrew, 2026-12-16: "click the lights to start the race might
  // be below the fold"): the video gives up height for the lights, and Play
  // opens with its top at the top of the screen.
  const top = useRef(null);
  useEffect(() => {
    // Twice: the page above is still settling (fonts, faces) on the first pass.
    const up = () => { if (top.current) top.current.scrollIntoView({ block: "start" }); };
    up();
    const t = setTimeout(up, 500);
    return () => clearTimeout(t);
  }, []);
  const seen = useRef(false);
  const wide = useWide();
  // ?card=champ-song, or ?card=7, opens on that card, so any card can be
  // photographed at phone size without walking the deck.
  const [idx, setIdx] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("card");
      if (!q) return -1;
      const k = /^\d+$/.test(q) ? Number(q) - 1 : deck.findIndex(x => x.id === q);
      return k >= 0 && k < deck.length ? k : -1;
    } catch (e) { return -1; }
  });
  const [drag, setDrag] = useState(null);
  const [lift, setLift] = useState(false);
  const onCard = useRef(null);
  const [ph, go] = useSwap(() => { setIdx(i => i + 1); setDrag(null); setLift(false); });
  useEffect(() => {
    if (!seen.current) { seen.current = true; return; }
    if (top.current) top.current.scrollIntoView({ block: "start" });
  }, [idx]);
  const kinds = kindsFor(deck);
  const c = deck[idx], next = deck[idx + 1], kind = next ? kinds[idx + 1] : null;
  const pin = idx >= 0;
  const panel = plain ? null : (
    <>
      {idx >= 0 && <div><span style={chip(V.pink)}>{`Card ${idx + 1} of ${deck.length}: ${c.name}`}</span></div>}
      {kind && <MoveMarks kind={kind} into={next.name} marks={marks} mark={mark} pill={pill} />}
      {idx >= 0 && <div><button onClick={() => setIdx(-1)} style={pill(false, V.blue)}>Start over</button></div>}
    </>
  );
  return (
    <div ref={top} style={{ display: "grid", gap: 12, paddingTop: 18 }}>
      {idx >= 0 && <div aria-hidden="true" style={{ display: "flex", gap: 4 }}>
        {deck.map((x, i) => <span key={x.id} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= idx ? V.gold : V.border2, boxShadow: i === idx ? `0 0 8px ${V.gold}` : "none" }} />)}
      </div>}
      <div style={pin ? { minHeight: plain ? "calc(100dvh - 140px - env(safe-area-inset-bottom))" : "calc(100dvh - 202px - env(safe-area-inset-bottom))" } : undefined}>
      <Stage ph={ph} k={idx} drag={drag} lift={lift} handlers={kind === "left" && !ph ? dragFns(onCard, "left", () => go("left"), setDrag, false, false) : null}>
        {c ? <InPlay.Provider value={true}>{c.body}</InPlay.Provider> : opener ? <div style={{ "--clip-tall": plain ? "max(260px, calc(100dvh - 170px))" : "max(260px, calc(100dvh - 250px))" }}>{opener.body}</div> : (
          <div style={{ ...card({ padding: "30px 14px" }), display: "grid", justifyItems: "center", gap: 14, textAlign: "center" }}>
            <Face src={me.photo} name={me.name} size={148} ring={V.green} glow />
            <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(V.gold, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{me.name}</div>
          </div>
        )}
      </Stage>
      {plain && c && !ph && <div style={{ display: "flex", justifyContent: "center", padding: "14px 0 6px" }}>
        <Star key={c.id} lit={!!stars[c.id]} onFlip={() => flipStar(c.id)} />
      </div>}
      </div>
      {/* Back sits to the left of Next, in plain muted words with no box
          (Andrew, 2026-12-16: "make it muted, no border, on the left side next
          to next"). One card back, and from the first card to the video page. */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(64px, 1fr) auto minmax(64px, 1fr)", alignItems: "center", gap: 6,
        ...(pin ? { position: "sticky", bottom: plain ? 0 : "calc(61px + max(9px, env(safe-area-inset-bottom)))", zIndex: 20, alignSelf: "end", minHeight: 84, margin: "0 -8px", padding: plain ? "0 8px env(safe-area-inset-bottom)" : "0 8px", background: `${V.bg}f2`, backdropFilter: "blur(8px)", borderTop: `1px solid ${V.border}` } : {}) }}>
        {idx >= 0 ? <button onClick={() => { if (!ph) { setIdx(i => i - 1); setDrag(null); setLift(false); } }} disabled={!!ph} aria-label="Back to the card before this one"
          style={{ ...BTN, ...body("body", { fontSize: 16, color: V.text }), opacity: 0.6, justifySelf: "end", minHeight: 44, padding: "10px 12px" }}>Back</button> : <span />}
        {kind ? <Go key={idx} kind={kind} me={me} team={team} busy={!!ph} onGo={pre => go(kind, pre)} onDrag={setDrag} onHold={setLift} />
          : plain && idx >= 0 ? <button onClick={onExit} style={{ ...BTN, ...display("chip", { fontSize: 16, color: V.bg }), background: V.text, borderRadius: 999, padding: "12px 30px" }}>Done</button> : <span />}
        {/* Skip is on every page, the video page included; the last card has
            Done in the middle and needs no second way out. */}
        {plain && (kind || idx < 0) ? <button onClick={onExit} aria-label="Skip the deck" style={{ ...BTN, ...body("body", { fontSize: 16, color: V.text }), opacity: 0.6, justifySelf: "start", minHeight: 44, padding: "10px 12px" }}>Skip</button> : <span />}
      </div>
      {wide && slot ? createPortal(panel, slot) : panel}
    </div>
  );
}
// Every move on its own, to try without walking a deck.
function MoveDemo({ kind, me, team }) {
  const [n, setN] = useState(0);
  const [drag, setDrag] = useState(null);
  const [lift, setLift] = useState(false);
  const [ph, go] = useSwap(() => { setN(x => x + 1); setDrag(null); setLift(false); });
  return (
    <>
      <Stage ph={ph} k={n} drag={drag} lift={lift}>
        <div style={{ ...card({ padding: "34px 14px" }), display: "grid", placeItems: "center", minHeight: 150, textAlign: "center" }}>
          <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(n % 2 ? V.blue : V.pink, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{MOVES[kind].name}</div>
        </div>
      </Stage>
      <Go kind={kind} me={me} team={team} busy={!!ph} onGo={pre => go(kind, pre)} onDrag={setDrag} onHold={setLift} />
    </>
  );
}

// What has changed on the checker, newest first, in plain sentences (his
// standing rule, 2026-12-09: every tool keeps a running list of its changes).
const UPDATES = [
  ["Dec 16", "The last card says Scroll down in a gold pill pinned over the bottom of the screen, with three arrows running downward. It goes when the foot of the card is near, and a press scrolls down."],
  ["Dec 16", "A new card, his video of the cars at the finish, comes right before the Championship Division race card."],
  ["Dec 16", "Paul's video, its first six seconds, is on the last card with the Second Division champions, above his line."],
  ["Dec 16", "On the last card Zack and Joe's video stands where their two faces were, with the World Team Champions badge under it. The song stops for the video and comes back when it ends."],
  ["Dec 16", "On the last card the free meal is split: Harold's is at the Hut, Zack and Joe's is at Nations."],
  ["Dec 16", "Every card in the players' deck has a Star this card button under it. Stars are saved one a player a card; scripts/read-deck-stars.mjs lists them. Harold at the Hut plays at three quarters of its old volume."],
  ["Dec 16", "The deck opens every time anybody opens the app, through the end of 2026, not once a person. Close is now Skip, on every page including the video page; the last card has Done."],
  ["Dec 16", "Fewer lines beside Andrew's face. They came off the champion card (unless the reader is the champion), your last race, the Championship Division race (unless the reader's team was in it), the what-if chart, who goes up and down, and the top 12. They stay on the division card, the teammate card and the highlights."],
  ["Dec 16", "This deck is now what a player gets when they open the app, in place of the weekly deck for the last race. It opens once a person, with Close beside Next and Done on the last card."],
  ["Dec 16", "Next sits in one place on every card: a bar pinned to the bottom of the screen, with Back beside it, and each card opens from its top. Where two helmets overlap, the front photo's black ground no longer covers the helmet behind."],
  ["Dec 16", "The last card adds the Second Division champions, El Camino Rapido: their car, Harold and Paul with their names, and a Second Division Champions badge beside them, with Paul's line under it. P2 and P3 stand under the champion as two smaller faces with their places on their name badges."],
  ["Dec 16", "Every hero face carries its name in a badge joined to the face: the last card, the teammate card, the rival card, and the top 12, where the badge is the place and the name and the #1 moved to the top corner. On the last card the champion badges sit beside the faces on two lines, the sentence is two plain lines (Let's celebrate Harold! And East Bay Racing, the 2026 champs!), and the line about Harold's song beside Andrew's face is off."],
  ["Dec 16", "The last card has a comment box: How did this season of F5 go for you? Tell Andrew here, or text him if you prefer. A send writes one row to a new table, season_comments, which needs scripts/season_comments.sql pasted into Supabase first; until then a send says comments are not switched on. Paul's helmet is back beside his line. Joe and Zack are the same size."],
  ["Dec 16", "The last card again, in Andrew's order and in lighter body type: Let's celebrate Harold, his face and World Driver Champion badge; as well as East Bay Racing, the 2026 champs, their car, Joe and Zack and the World Team Champion badge; You all get a free meal at the Hut with the commissioner; the song; Good luck to everyone else next year, and thanks for playing. Harold's second helmet, the song's cover, is off. El Camino's name and car are off and Paul's line is one small line."],
  ["Dec 16", "The last card says who is being celebrated, in Andrew's words: Harold as well as Zack and Joe from East Bay Racing, who all get a free meal with the commissioner, with their faces and the East Bay car. Under it El Camino Rapido with its car, Paul's face and his line about the hut and the helmet. The song is at the bottom."],
  ["Dec 16", "Who led each kind of points is its own card, where the race to the top line graph sat in the deck, and is off the champion card. The pink words give the reader's place in each kind, not the champion's; a kind the reader led is green and says You. The line graph card is still in Every card."],
  ["Dec 16", "The champion card shows who led each kind of points over the season: top pick, midfield, order bonus, best finish, pit stop and weekly top 10. Each line has the leader's face, name and total, in gold where the champion led it, and the champion's place in pink where he did not."],
  ["Dec 16", "From Andrew's answers on the report. New card: your closest rival all season, the two faces overlapped, the two of you race by race, the average gap and the gap at the finish. The team card rings its closest matchups on the strip and says how many were decided by that margin. The card on what promotion and relegation mean is back in the deck (he answered keep). The league's lowest and highest weeks stays out, and the fun facts are saved in docs/offseason-fun-facts.md for a deck later in the offseason."],
  ["Dec 16", "Teams are their cars, not their logos. The last matchup is two cars that drive in from the right, and the winner pulls ahead. The car drives in on the team card and sits in the team standings rows, the Championship Division graph legend and the up and down picture. Cars idle with a small shake."],
  ["Dec 16", "Hero faces have no glow and no box: the photo's black ground takes the card's colour, so the helmet stands on the card. The standings rows on the last race cards are taller, with faces at 52px and no ring, logos at 42px, and bigger places, names and points. *Teams pending is off the team card."],
  ["Dec 16", "Faces at hero size with no ring. The champion is one large face. The teammate card opens on the two teammates overlapped, the reader in front, and its rows lost their small faces. The top 12 are large square faces that touch and tilt, each with its #1 badge."],
  ["Dec 16", "A pass for looks. Nothing on a deck card is under 16px now: labels over figures, the before and after chips, callouts on the graphs, axis labels, names under faces and logos, and the what-if chart all went up. The teammate card's two rows carry the place big inside the bar, with no small grey text. Motion: figures slam in with their pink words after, strips fill in one race at a time, bars rise from the floor, the up and down arrows draw and the logos land one by one, and the top 12 faces arrive before their badges."],
  ["Dec 16", "The top 12 card applies a #1 badge to each of the twelve faces, one after another, once the words #1 driver status land. The standings rows on the two last race cards are full width with the place big inside the bar, in gold, and the rows are taller."],
  ["Dec 16", "Nine of the lines beside Andrew's face, the ones a player reads after a loss or a miss, are more encouraging. A new card in Every card, not in the deck: the league's average score race by race, with the lowest week (6.9 in Azerbaijan) and the highest (67.3 in Bahrain) named on the bars and the reader's own score in each."],
  ["Dec 16", "The champion card compares the reader with the champion race by race: a strip of marks, green where the reader scored more, gold where the champion did, grey where they were even, with the counts under it."],
  ["Dec 16", "More pictures on more cards. Who goes up and down is one picture for every player, the two divisions with the moving teams beside a green and a pink arrow, and the card of words about why promotion matters is out of the deck. Season highlights is a bar for each race, gold a win, pink a podium, green above average, with the best weeks named on the bars. The what-if card and the last race card give their numbers as figures. The team standings card lost its sentence. The top 12 card says #1 driver status as a sign with one line under it."],
  ["Dec 16", "More pictures, fewer words. Verstappen's line carries each place he gained and the lap. The teammate card shows the season race by race as a strip of marks, yours, even and theirs, in place of the sentence. The team card shows every matchup as a strip of wins and losses. The champion card gives two figures in place of a sentence. And the division winner's long run of wins is on its line."],
  ["Dec 16", "The line graphs carry callouts, a fact pinned to the point where it happened: on the race for the Championship Division, TNT Roku 11th after race 17 then won 5 in a row, and 5 points apart before race 23; on the race to the top, Harold was 22nd after race 4, and the reader's best place. Words the pictures already say came off five cards: the opening of both line graph cards, the going-in place on the two standings cards, and the team sentence under the what-if chart when the chart's first line is the reader's team."],
  ["Dec 16", "How your team did is a new card before the song: the team's record and where that ranks in the league, its scoring average and where that ranks, where it finished, and the division it started the season in. The teammate card now also says how many races the two were even."],
  ["Dec 16", "The lines on the line graphs are drawn in team colours, taken from each team's logo: East Bay green, TNT Roku purple, Cal Aggie teal. A player's line is in the colour of the player's team."],
  ["Dec 16", "Back is now plain muted words with no box, to the left of Next."],
  ["Dec 16", "Play has a Back button under each card. It goes to the card before, and from the first card to the video page."],
  ["Dec 16", "What you scored in the last race and where that left you in the standings are one card now. The last race is three cards: your team's result, your team in the standings, then you."],
  ["Dec 16", "Harold's song starts even when his video isn't watched to the end: moving to the next card after starting the video starts the song 45 seconds in, and so does closing the pop-up of his video on the site."],
  ["Dec 16", "The top 12 card is smaller, with the twelve faces three across, and it now says what the top 12 get: #1 driver status for the first half of the 2027 season, with a tiebreaking benefit to be explained later, and the right to start on a Championship Division team if they are in the Second Division and willing to leave their current team."],
  ["Dec 16", "Two repeats are out of the deck. The laps that changed the league said the same three laps as the card before it. Your team's champ points line graph is no longer given to Championship Division teams, whose line is already on the race for the Championship Division."],
  ["Dec 16", "The first page of Play fits one phone screen: the video is shorter so the lights and Click the lights to start the race show under it with no scrolling, and Play opens with the video at the top of the screen."],
  ["Dec 16", "The seconds left on a video read :05 and sit at the bottom of the video. The play button is in the middle of the video and says Play Video."],
  ["Dec 16", "Andrew's video is in. It is 18 seconds long and sits on the first page, over the lights."],
  ["Dec 16", "Every video counts down the seconds until it ends, in the top left corner of the video, from the moment it starts playing."],
  ["Dec 16", "In Play, Andrew's video is the first page, with the lights under it. Clicking the lights starts the race and brings Harold's card."],
  ["Dec 16", "Harold's video is now the second card, straight after Andrew's, and his song starts 45 seconds in when the video ends."],
  ["Dec 16", "On the card that shows what would have happened if the race had ended earlier, the same answer at points in a row is one block across them: East Bay across lap 51, lap 56 and the finish, Matteo Thompson across the first three, and each promoted team across its two."],
  ["Dec 16", "The race for the Championship Division ends on Andrew's sentence, which comes in after the last race has drawn on the line graph: East Bay was the only team of the three to win, and jumped into the season lead to take the Team Championship."],
  ["Dec 16", "The last laps card opens on Andrew's sentence: Our F5 season turned on Max Verstappen's thrilling final run to the finish, in which he moved from P4 to P1. The next card shows what would have happened if the race had ended on lap 48, lap 51, lap 56 and at the finish, starting with the team that would have been World Team Champion on lap 48."],
  ["Dec 16", "A line graph now shows the season before race 23 first, holds, then draws the last race. A chip over the chart says Before race 23, then After race 23, and the points beside each name change with it."],
  ["Dec 16", "The deck was redone as a walk through. Your last race is four cards: whether your team won, where that left your team in the standings, what you scored, and where that left you in the standings. Then the teams: the race for the Championship Division, the last ten laps of Abu Dhabi and what would have happened if the race had ended earlier, what promotion means and who goes up and down. Then the players: the race to the top, the World Driver Champion, the top 12, you and your teammate, and your highlights."],
  ["Dec 16", "The line graphs are back on the race for the Championship Division, the race to the top and your team's champ points. The last ten laps cards are back in the deck."],
  ["Dec 16", "The World Driver Champion's video plays on his card, and when it ends his song starts 48 seconds in. The teammate card leads with the share of your team's points you scored."],
  ["Dec 16", "The deck is about the season now. The last race has one card, which opens on whether your team won and ends on Andrew's question, So how did the season go? The lights say Click the lights to start the race. After it come your place, last year against this year, your highlights, you and your teammate over the season, your team's place, promotion and relegation, the World Driver Champion, the top 12, who goes up and down, and the song. The teammate, team and champion cards no longer replay the last week. The last ten laps are out of the deck and still in Every card."],
  ["Dec 16", "The deck opens on Andrew's video, ahead of your last race. It waits for the play button and plays with sound. The video has not been sent yet, so the card shows the frame it will sit in."],
  ["Dec 12", "The lines on the deck cards say what a result meant to that player: the last race card says where it moved them and how close the top 12 or the player either side was, the champion card says how often they outscored the champion, the teammate card gives their share of the team's points, and the highlights add a top 10 week, weeks above the league's average and places gained on last year."],
  ["Dec 12", "The words on a card are set like a season summary: a sentence is a headline in capitals in the display face, a short line sits against the big number in spaced small capitals, every number and place inside a line is lit, and the big number stands in its own light."],
  ["Dec 12", "The race cards replay the standings race by race in the same sliding rows as the before and after cards, in place of the line charts: the race for the Championship Division, the biggest climb, how the champion got to first, the race to the top and your team's champ points."],
  ["Dec 10", "The World Driver Champion card tells the last race: the lead going in, the top of the standings sliding to the finish with the points rolling, and the winning margin. The teammate card shows the two of you the same way, and says how many races you outscored your teammate in."],
  ["Dec 10", "On the cards that tell the last week, Andrew's line now comes last, after the result. The standings slide is labelled Going in, then At the finish. Play has a progress bar across the top. Season highlights is only given to a player who has one."],
  ["Dec 10", "The cards are cut down to fit an iPhone screen. Your last race, your team's last week and the teammate card each say it in one or two lines around the slide. The last ten laps are two cards now: the race, then the laps that changed a result. On a phone the checker's controls scroll away in Play."],
  ["Dec 10", "Points always roll now. Every whole number counts up, and each row in the standings slide shows its points rolling from the total going into the last week to the total at the finish."],
  ["Dec 10", "A card no longer says you went into the last week in a place. It says what you were: Going into the last race you were P7."],
  ["Dec 10", "A card that says where you stood going into the last week and where you finished now shows it move: the rows start in the order they held going in and slide to the order they finished in, and the teammate gap rolls from one number to the other."],
  ["Dec 10", "A plain tap card had the word Next twice, on the button and under it. It now has the button only."],
  ["Dec 10", "The deck is nine cards in a set order: your last race, the World Driver Champion, what promotion and relegation mean, your team's last week, your season highlights, you and your teammate, the last ten laps, who goes up and down, and the song. Every other card is still in Every card, off unless it is marked in."],
  ["Dec 10", "Three cards now tell the last week as a story. Your last race shows your place going in and at the finish. The teammate card shows the gap going into the last race and where it ended. The team card says what the team needed in the last week and whether it happened."],
  ["Dec 10", "Season highlights is new and takes the place of the podium count: best place in the standings, every podium week, a promotion at the halfway point, and a half the team won."],
  ["Dec 10", "The Vegas moves are gone. Six moves are left and each means one thing: the lights start the deck, the flag brings the champion, an overtake or a drop follows what the team did in the last week, the needle starts the song, and every other card is a plain tap."],
  ["Dec 10", "On a wide screen the player picker, the views, the counts and a transition's reason, marks and note sit in a column on the left, and the card has the right side to itself. Play the deck also says which card of the deck is showing, and a link can open straight into it."],
  ["Dec 9", "A new card in Champs shows the last ten laps of the Abu Dhabi Grand Prix: where Verstappen ran lap by lap, and the lap each result in the league changed."],
  ["Dec 9", "The card after it shows the league with ten laps left, with five left and at the finish: the player's own place, the team's place, and who would have won what."],
  ["Dec 9", "A new card in Champs draws the race to the top as a line graph: points behind the leader after each race for the top three and the selected player, with the rest of the top 12 behind."],
  ["Dec 9", "A new card in Your team says what promotion and relegation mean, in Andrew's sentence, ahead of the card that says which way the team went."],
  ["Dec 9", "The transitions are fuller. A swiped card follows the thumb and springs back if let go early, and Overtake can be swiped on the card itself. The card winds up with its control: it shakes under the starting lights, blurs while the reels spin, goes dark before the sign comes on and lifts while the pit stop is held."],
  ["Dec 9", "There are two new moves, which makes fifteen: Push your chips in, ahead of the promotion and relegation card, and Rewind the race, ahead of the last ten laps."],
  ["Dec 9", "A dealt card now flies in from the deck, an overtake leaves speed lines, and a tap on your face or your team sends a ring up the screen."],
  ["Dec 9", "Play the deck is new. It shows the selected player's deck one card at a time, and each card hands off to the next with its own move."],
  ["Dec 9", "Transitions is new. It lists all thirteen moves on their own to try, each with the reason for it, the cards it leads into, Keep or No, and a note."],
  ["Dec 9", "The moves follow the Vegas race theme: starting lights, a dealt card, a slot lever, your face, your team's logo, an overtake, a climb, a drop, a roulette wheel, a pit stop hold, the checkered flag, a sign switch and a record."],
  ["Dec 8", "The Championship Division race, TNT Roku's climb and the champion's path to first were added to Champs."],
  ["Dec 8", "Every card got a line in Andrew's voice, a stepped reveal and one of six ways for the big number to arrive."],
  ["Dec 8", "The checker opened with every candidate card drawn for any player, three marks and a note on each."],
];

const MARKS = [["all", "All", V.green], ["relevant", "Relevant to player", V.blue], ["no", "No", V.pink]];
const readMarks = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) { return {}; } };

function Leave({ onExit }) { useEffect(() => { if (onExit) onExit(); }, []); return null; }
export default function DeckChecker({ currentUser, plain = false, onExit }) {
  const [state, setState] = useState({ loading: true });
  const [who, setWho] = useState(() => new URLSearchParams(window.location.search).get("player") || currentUser || "");
  const [marks, setMarks] = useState(readMarks);
  const [view, setView] = useState(() => new URLSearchParams(window.location.search).get("view") || "all");
  const [slot, setSlot] = useState(null);
  const only = view === "deck";
  const [whoIs, setWhoIs] = useState(() => { try { return JSON.parse(localStorage.getItem(WHO_LS) || "{}"); } catch (e) { return {}; } });
  const sayWho = (name, text) => setWhoIs(w => {
    const next = { ...w, [name]: text };
    try { localStorage.setItem(WHO_LS, JSON.stringify(next)); } catch (e) { /* kept for this visit only */ }
    return next;
  });

  useEffect(() => {
    (async () => {
      try {
        const [teams, races, scores, schedule, players] = await Promise.all([
          supabase.from("teams").select("*"),
          supabase.from("races").select("*"),
          selectAll("scores", "*"),
          supabase.from("schedule").select("*"),
          supabase.from("players").select("id,name,photo_url,nation"),
        ]).then(rs => rs.map(r => r.data || []));
        setState({ loading: false, db: { teams, races, scores, schedule, players } });
      } catch (e) { setState({ loading: false, error: true }); }
    })();
  }, []);

  const ctx = useMemo(() => {
    if (!state.db) return null;
    const { db } = state;
    const roundOf = Object.fromEntries(db.races.map(r => [r.id, r.round]));
    const table = buildTeamTable(db, { fromRound: FIRST_H2_ROUND });
    const playerRows = buildPlayerTable(db);
    // The Championship Division after every race of the half: each team's
    // points and its place, the table's own order each time, tiebreaks and all.
    const C0 = table.filter(r => r.division === "championship");
    const rounds = C0.length ? C0[0].weeks.map(w => w.round).sort((a, b) => a - b) : [];
    const placeAt = {};
    rounds.forEach(r => buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: r }).filter(x => x.division === "championship")
      .forEach((x, i) => { (placeAt[x.id] = placeAt[x.id] || []).push(i + 1); }));
    const titleRace = { rounds, teams: C0.map(t => {
      let sum = 0; const ws = t.weeks.slice().sort((a, b) => a.round - b.round);
      return { id: t.id, name: t.name, short: t.short, logo: t.logo, run: ws.map(w => (sum += w.teamPts || 0)), weekPts: ws.map(w => w.teamPts || 0), places: placeAt[t.id] || [] };
    }) };
    // The champion's place in the standings and lead after every race.
    const champ = playerRows[0], ids = champ ? Object.keys(champ.byRace).sort((a, b) => roundOf[a] - roundOf[b]) : [];
    const cum = Object.fromEntries(playerRows.map(r => [r.id, 0]));
    const runOf = Object.fromEntries(playerRows.map(r => [r.id, []]));
    const champRun = ids.map(id => {
      playerRows.forEach(r => { cum[r.id] += r.byRace[id] || 0; runOf[r.id].push(cum[r.id]); });
      const mine = cum[champ.id];
      return { round: roundOf[id], place: 1 + playerRows.filter(r => cum[r.id] > mine).length, lead: mine - Math.max(...playerRows.filter(r => r !== champ).map(r => cum[r.id])) };
    });
    const topRace = { rounds: ids.map(id => roundOf[id]), players: playerRows.map(r => ({ id: r.id, name: r.name, short: r.name, photo: r.photo, run: runOf[r.id] })) };
    const lastRound = rounds[rounds.length - 1] || 0;
    const split = t => ({ championship: t.filter(r => r.division === "championship"), second: t.filter(r => r.division === "second") });
    // The six lines of the individual score, summed a player over the season,
    // so the champion's card can say who led each (Andrew, 2026-12-16:
    // "highlighting who was the lead in different kinds of points? order, top pick, etc").
    const KINDS = [["top_pick_pts", "Top pick"], ["midfield_pts", "Midfield"], ["order_bonus", "Order bonus"], ["best_finish_bonus", "Best finish"], ["pit_individual_pts", "Pit stop"], ["weekly_bonus_pts", "Weekly top 10"]];
    const kindSum = {};
    (db.scores || []).forEach(sc => { if (roundOf[sc.race_id] == null) return; const k = (kindSum[sc.player_id] = kindSum[sc.player_id] || {}); KINDS.forEach(([f]) => { k[f] = (k[f] || 0) + (sc[f] || 0); }); });
    const kinds = KINDS.map(([f, label]) => {
      const order = playerRows.map(r => ({ r, v: (kindSum[r.id] || {})[f] || 0 })).sort((a, b) => b.v - a.v);
      return { f, label, top: order[0].v, leaders: order.filter(x => x.v === order[0].v).map(x => x.r), rankOf: id => { const me = order.find(x => x.r.id === id); return me ? 1 + order.filter(x => x.v > me.v).length : null; }, ptsOf: id => (kindSum[id] || {})[f] || 0 };
    }).filter(k => k.top > 0);
    return { kinds, roundOf, season: buildTeamTable(db), playerRows, titleRace, champRun, topRace, lastRound,
      pre: split(buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: lastRound - 1 })),
      h1: split(buildTeamTable(db, { fromRound: 1, toRound: FIRST_H2_ROUND - 1 })),
      divisions: { championship: table.filter(r => r.division === "championship"), second: table.filter(r => r.division === "second") } };
  }, [state.db]);

  const mark = (id, patch) => setMarks(m => {
    const next = { ...m, [id]: { pick: "", note: "", ...m[id], ...patch, at: new Date().toISOString() } };
    try { localStorage.setItem(LS, JSON.stringify(next)); } catch (e) { /* kept for this visit only */ }
    return next;
  });

  const wrap = inner => (
    <div style={{ background: V.bg, minHeight: "100vh", color: V.text }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&display=swap');${VEGAS_CSS}${FINISH_CSS}${PLOT_CSS}${GO_CSS}${SHELL_CSS}`}</style>
      <div className="sd-shell">
        <div className="sd-title" style={{ fontFamily: FM, fontSize: 30, lineHeight: 1.15, padding: "14px 0 10px" }}>
          <span style={textGlow(V.pink)}>DECK</span>{" "}<span style={textGlow(V.blue)}>CHECKER</span>
        </div>
        {inner}
      </div>
    </div>
  );
  if (state.loading) return wrap(<Loading rows={6} />);
  if (state.error || !ctx) return wrap(<p style={body("body", { color: V.text })}>This page did not load.</p>);

  if (plain) {
    // Somebody who is not in the table has no deck to read.
    const mine = ctx.playerRows.find(r => r.name === currentUser);
    if (!mine) return <Leave onExit={onExit} />;
    const mineDeck = buildCards(ctx, mine).filter(c => c.rec === "all" || (c.rec === "relevant" && c.gets)).sort((a, b) => storyAt(a) - storyAt(b));
    return (
      <div style={{ background: V.bg, minHeight: "100vh", color: V.text }}>
        <style>{`@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&display=swap');${VEGAS_CSS}${FINISH_CSS}${PLOT_CSS}${GO_CSS}${SHELL_CSS}`}</style>
        <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px" }}>
          <Play key={mine.id} plain onExit={onExit} deck={mineDeck} me={mine} team={ctx.season.find(r => r.id === mine.teamId) || null} marks={{}} mark={() => {}} pill={() => ({})} slot={null} />
        </div>
      </div>
    );
  }
  const me = ctx.playerRows.find(r => r.name === who) || ctx.playerRows[0];
  const cards = buildCards(ctx, me);
  const pickOf = c => (marks[c.id] && marks[c.id].pick) || "";
  const inDeck = c => { const p = pickOf(c) || c.rec; return p === "all" || (p === "relevant" && c.gets); };
  const deck = cards.filter(inDeck).sort((a, b) => storyAt(a) - storyAt(b));
  const shown = only ? deck : cards;
  const myTeam = ctx.season.find(r => r.id === me.teamId) || null;
  const count = p => cards.filter(c => pickOf(c) === p).length;
  const pill = (on, c) => ({ ...label({ fontSize: 13, color: on ? V.bg : V.text }), padding: "9px 13px", borderRadius: 999, cursor: "pointer",
    border: `1.5px solid ${on ? c : V.border2}`, background: on ? c : V.bg3, boxShadow: on ? `0 0 14px ${c}` : "none" });
  let group = null;

  return wrap(
    <>
      <div className={`sd-side${view === "play" ? " sd-play" : ""}`} style={{ background: `${V.bg}f2`, backdropFilter: "blur(8px)", padding: "8px 0 10px", borderBottom: `1px solid ${V.border}`, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Face src={me.photo} name={me.name} size={44} ring={V.green} glow />
          <select value={me.name} onChange={e => setWho(e.target.value)} aria-label="Viewing as" style={{ flex: 1, minWidth: 0, ...display("chip", { fontSize: 17, color: V.text }),
            background: V.bg3, border: `1.5px solid ${V.border2}`, borderRadius: 12, padding: "10px 10px" }}>
            {ctx.playerRows.map((r, i) => <option key={r.id} value={r.name}>{`P${i + 1}  ${r.name}`}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ ...body("bodySm", { fontSize: 13, color: V.bg, fontWeight: 600 }), background: V.gold, borderRadius: 10, padding: "5px 10px", flexShrink: 0, maxWidth: "55%" }}>
            {REL[me.name] ? REL[me.name].file : `Who is ${first(me.name)} to you?`}</span>
          <input type="text" value={whoIs[me.name] || ""} onChange={e => sayWho(me.name, e.target.value)} aria-label={`Who ${me.name} is to you`}
            style={{ flex: 1, minWidth: 0, ...body("body", { fontSize: 15, color: V.text }), background: V.bg3, border: `1px solid ${V.border2}`, borderRadius: 10, padding: "7px 10px" }} />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button onClick={() => setView("all")} style={pill(view === "all", V.blue)}>{`Every card ${cards.length}`}</button>
          <button onClick={() => setView("deck")} style={pill(only, V.green)}>{`${first(me.name)}'s deck ${deck.length}`}</button>
          <button onClick={() => setView("play")} style={pill(view === "play", V.gold)}>{`Play ${first(me.name)}'s deck`}</button>
          <button onClick={() => setView("moves")} style={pill(view === "moves", V.pink)}>{`Transitions ${Object.keys(MOVES).length}`}</button>
          <button onClick={() => setView("updates")} style={pill(view === "updates", V.text)}>Updates</button>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <Tile k="All" v={count("all")} color={V.green} /><Tile k="Relevant" v={count("relevant")} color={V.blue} />
          <Tile k="No" v={count("no")} color={V.pink} /><Tile k="Unmarked" v={cards.length - count("all") - count("relevant") - count("no")} color={V.gold} />
        </div>
        <div className="sd-slot" ref={setSlot} />
      </div>

      <div className="sd-main">
      {view === "play" && <Play key={me.id} deck={deck} me={me} team={myTeam} marks={marks} mark={mark} pill={pill} slot={slot} />}
      {view === "updates" && (
        <div style={{ display: "grid", gap: 10, paddingTop: 18 }}>
          {UPDATES.map(([day, text], i) => (
            <div key={i} style={{ ...card({ padding: "12px 14px" }), display: "flex", gap: 10, alignItems: "flex-start" }}>
              <span style={{ ...chip(V.blue), flexShrink: 0 }}>{day}</span>
              <span style={{ ...body("body", { fontSize: 16, color: V.text, lineHeight: 1.35 }) }}>{text}</span>
            </div>
          ))}
        </div>
      )}
      {view === "moves" && Object.keys(MOVES).map(kind => (
        <div key={`${me.id}_${kind}`} style={{ padding: "18px 0 20px", borderBottom: `1px solid ${V.border}`, display: "grid", gap: 12 }}>
          <MoveDemo kind={kind} me={me} team={myTeam} />
          <MoveMarks kind={kind} marks={marks} mark={mark} pill={pill}
            into={[kind === "lights" ? "The first card" : null, ...cards.filter(c => moveInto(c) === kind).map(c => c.name)].filter(Boolean).join(", ")} />
        </div>
      ))}
      {(view === "all" || view === "deck") && shown.map(c => {
        const head = view === "all" && c.group !== group ? (group = c.group) : null;
        const m = marks[c.id] || {};
        return (
          <div key={`${me.id}_${c.id}`}>
            {head && (
              <div style={{ margin: "26px 0 4px" }}>
                <span style={{ ...display("h2", { fontSize: 22, letterSpacing: "0.05em" }), ...textGlow(V.pink, 0.8), textTransform: "uppercase",
                  display: "inline-block", padding: "8px 14px", borderRadius: 14, ...edgeGlow(V.pink, 0.7) }}>{head}</span>
              </div>
            )}
            <div style={{ padding: "18px 0 20px", borderBottom: `1px solid ${V.border}`, display: "grid", gap: 12 }}>
              {c.body}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span style={{ ...body("bodySm", { fontSize: 13, color: V.bg, fontWeight: 600 }), background: V.blue, borderRadius: 10, padding: "5px 10px" }}>{c.name}</span>
                <span style={{ ...body("bodySm", { fontSize: 13, color: V.bg, fontWeight: 600 }), background: V.gold, borderRadius: 10, padding: "5px 10px" }}>{`Relevant to: ${c.who}`}</span>
                <span style={{ ...body("bodySm", { fontSize: 13, color: V.bg, fontWeight: 600 }), background: c.gets ? V.green : V.text, borderRadius: 10, padding: "5px 10px" }}>
                  {c.gets ? `${first(me.name)} gets it` : `${first(me.name)} would not get it`}</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {MARKS.map(([p, t, col]) => (
                  <button key={p} onClick={() => mark(c.id, { pick: m.pick === p ? "" : p, card: c.name })} aria-pressed={m.pick === p} style={{ ...pill(m.pick === p, col), position: "relative" }}>
                    {t}
                    {c.rec === p && <span style={{ position: "absolute", left: "50%", top: -9, transform: "translateX(-50%)", whiteSpace: "nowrap",
                      font: "700 10px 'DM Sans', sans-serif", letterSpacing: "0.02em", textTransform: "none", color: V.bg, background: V.text, borderRadius: 999, padding: "1px 7px" }}>Claude's pick</span>}
                  </button>
                ))}
              </div>
              <input type="text" value={m.note || ""} onChange={e => mark(c.id, { note: e.target.value, card: c.name })} aria-label={`Note on ${c.name}`}
                style={{ ...body("body", { fontSize: 15, color: V.text }), background: V.bg3, border: `1px solid ${V.border2}`, borderRadius: 10, padding: "10px 12px", width: "100%", boxSizing: "border-box" }} />
            </div>
          </div>
        );
      })}
      </div>
    </>
  );
}
const first = s => String(s || "").split(" ")[0];
const firstOf = first;
