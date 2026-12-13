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
import { SONGS } from "./songs.js";
import { songSrc, onSong, playSong, pauseSong } from "./themeSong.js";
import { FoilTag, PromotedTag, RelegatedTag } from "./Tags.jsx";
import { openChampion } from "./ChampionCard.jsx";
import { Count } from "./Weekly.jsx";
import { FinFace as Face, FinLogo as Logo, FightRows, Duel, DeltaBars, Tile, ScoreBars, FINISH_CSS, zoneTone } from "./FinishPage.jsx";
import Loading from "./Loading.jsx";
import { tone } from "./motion.js";
import LATE from "./lateLaps.json";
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
@media (prefers-reduced-motion: reduce) { .sd-step { opacity: 1; animation: none !important; } .sd-shift-row { animation: none !important; } .sd-go .sd-cap-a { opacity: 0; animation: none; } .sd-go .sd-cap-b { opacity: 1; animation: none; } }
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
          <div key={i} className={`sd-step${kind ? ` sd-${kind}` : ""}`} style={{ "--d": `${i * STEP}s`, width: st.wide ? "100%" : undefined, textAlign: st.wide ? "left" : "center" }}>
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
const SHIFT_H = 34;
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
      <span className="sd-cap-a" style={{ position: "absolute", left: 50, top: 0, ...chip(V.blue) }}>Going in</span>
      <span className="sd-cap-b" style={{ position: "absolute", left: 50, top: 0, ...chip(V.green) }}>At the finish</span>
    </div>
    <div style={{ position: "relative", height: slots.length * SHIFT_H, overflow: "hidden" }}>
      {slots.map((t, k) => (
        <span key={k} style={{ position: "absolute", left: 0, top: k * SHIFT_H, height: SHIFT_H - 4, width: 46, display: "flex", alignItems: "center", justifyContent: "center",
          ...numeric("stat", { fontSize: 16, color: V.text }) }}>{t}</span>
      ))}
      {rows.map(({ r, from, to }) => {
        const mine = r.id === id, x = rowOf(r, mine);
        return (
          <div key={r.id} className="sd-shift-row" style={{ "--from": `${from * SHIFT_H}px`, "--to": `${to * SHIFT_H}px`, position: "absolute", left: 50, right: 0, top: 0, height: SHIFT_H - 4,
            display: "flex", alignItems: "center", gap: 8, padding: "0 8px", borderRadius: 10, background: mine ? `${V.green}22` : V.bg3,
            border: `1.5px solid ${mine ? V.green : V.border2}`, boxShadow: mine ? `0 0 12px ${V.green}88` : "none", zIndex: mine ? 2 : 1 }}>
            {x.pic}
            <span style={{ ...display("chip", { fontSize: 15, color: mine ? V.green : V.text }), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 }}>{x.name}</span>
            {ptsOf && <span style={{ ...numeric("stat", { fontSize: 16, color: mine ? V.green : V.text }), flexShrink: 0 }}><Roll from={ptsOf(r)[0]} to={ptsOf(r)[1]} delay={at * STEP * 1000 + 1700} dur={1400} /></span>}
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
    ? <div style={{ ...display("chip", { fontSize: 15, color: V.text, letterSpacing: "0.18em" }), textTransform: "uppercase", lineHeight: 1.25 }}>{hot(t, c)}</div>
    : <div style={{ ...display("h1", { fontSize: 22, color: V.text, letterSpacing: "0.015em", fontWeight: 700 }), textTransform: "uppercase", lineHeight: 1.12, textWrap: "balance", maxWidth: 340 }}>{hot(t, c)}</div> };
};
const big = (v, c = V.green, fs = 84) => {
  // The number stands in its own light.
  const draw = kids => <div style={{ ...numeric("hero", { fontSize: fs, color: c }), ...textGlow(c, 0.8), lineHeight: 1, padding: "4px 44px", backgroundImage: `radial-gradient(closest-side, ${c}30, ${c}00)` }}>{kids}</div>;
  return { big: true, v, draw, el: draw(v) };
};
const sign = (t, c = V.gold) => ({ big: true, el: <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(c, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{t}</div> });
const show = el => ({ el });
const wide = el => ({ wide: true, el });
const tiles = kids => <div style={{ display: "flex", gap: 8 }}>{kids}</div>;
const plural = (n, one, many) => (n === 1 ? one : many);

// Champ points after each race, one line a team in the division, the reader's lit.

const SVG_NUM = { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 15 };

// Champ points after each race, one line a team. `lit` teams are drawn in
// their colour and named under the chart with their final points; the rest of
// the division is drawn behind them.

// The race to the top: how far each player was behind the leader after each
// race, the leader along the top. Points alone put every line on top of the
// next (1,040 against 932 after 23 races), so the gap is what is drawn.

// A place after each race, drawn as a line with 1st at the top.
function PlaceLine({ places, rounds, max, color = V.gold, unit = "Race" }) {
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
function WhatIf({ cols, isMe }) {
  const ws = cols.map(c => c[1]), all = k => ws[0][k].filter(x => ws.every(w => w[k].includes(x)));
  const rows = [["World Driver Champion", w => [w.champion]], ["World Team Champion", w => [w.title]], ["Second Division winner", w => [w.second]],
    ["Promoted", w => less(w.up, all("up"))], ["Relegated", w => less(w.down, all("down"))], ["In the top 12", w => less(w.top12, all("top12"))]]
    .map(([k, f]) => [k, ws.map(f)]).filter(([, v]) => v.some(x => x.length));
  const same = v => v.every(x => x.join() === v[0].join());
  return (
    <div style={{ ...card({ padding: "10px 10px 12px" }), display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
        {cols.map(([t], i) => <span key={t} style={{ ...display("chip", { fontSize: 13, color: V.bg }), background: [V.pink, V.blue, V.green][i], borderRadius: 8, padding: "5px 4px", textAlign: "center" }}>{t}</span>)}
      </div>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "grid", gap: 4 }}>
          <div style={{ ...body("bodySm", { fontSize: 14, color: V.text, fontWeight: 600 }), textAlign: "left" }}>{k}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
            {v.map((names, i) => { const me = names.some(isMe), c = same(v) ? V.border2 : [V.pink, V.blue, V.green][i]; return (
              <span key={i} style={{ ...display("chip", { fontSize: 15, color: me ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.15, textAlign: "center", padding: "8px 4px", borderRadius: 10,
                background: V.bg3, border: `1.5px solid ${me ? V.green : c}`, boxShadow: me ? `0 0 10px ${V.green}` : "none", overflowWrap: "anywhere" }}>{names.join(", ")}</span>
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
  const { playerRows, divisions, season, roundOf, titleRace, champRun, topRace } = ctx;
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
  const add = c => {
    const steps = c.steps.filter(Boolean), at = steps.findIndex(st => st.wide);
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
  if (wk != null) {
    const moved = prePlace - place;
    add({ id: "week-result", sayLast: true, say: moved > 0 ? "The last race was good to you." : moved < 0 ? "The last race cost you. I'm sorry about that one." : "You held your place in the last race.",
      group: "You", name: "Your last race, and what it did to your place", who: "Every player who played the last race", gets: true, rec: "all", steps: [
      say(moved !== 0 ? `${RACE_LABEL[ctx.lastRound] || "The last race"} moved you from P${prePlace} to P${place}.` : `You went into ${RACE_LABEL[ctx.lastRound] || "the last race"} P${prePlace} and you stayed there.`),
      wide(<Shift pre={preOrder} fin={playerRows} id={me.id} label={k => `P${k + 1}`} at={1} ptsOf={r => [preOf(r), r.pts]}
        rowOf={(r, mine) => ({ name: r.name, pic: <Face src={r.photo} name={r.name} size={24} ring={mine ? V.green : V.blue} /> })} />),
      say(`Your ${wk} was the ${ordinal(me.placeByRace[lastId])} best score of the week. You finished the season`),
      big(`P${place}`, moved >= 0 ? V.green : V.pink, 64),
      say(stake(prePlace)),
    ] });
  }
  const aboveAvg = myWeeks.filter(w => w.score > w.avg).length;
  const avgRank = byAvg.findIndex(r => r.id === me.teamId) + 1;
  const pic = (t, size = 96, glow = V.green) => ({ pop: true, el: <Logo src={t.logo} name={t.name} size={size} glow={glow} /> });
  const faces = t => show(
    <div style={{ display: "flex", gap: 18, justifyContent: "center" }}>
      {facesOf(t).map(p => (
        <span key={p.id} style={{ display: "grid", justifyItems: "center", gap: 3 }}>
          <Face src={p.photo} name={p.name} size={64} ring={V.gold} />
          <span style={{ ...display("chip", { fontSize: 14, color: V.text }) }}>{p.name}</span>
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
    add({ id: "you-teammate", sayLast: true, say: iAmMate ? (gap > 0 ? "You beat me this year. I won't forget that." : gap === 0 ? "You and I finished dead even. I'm calling that a win for me." : "I carried you this year. You're welcome.")
        : gap >= 50 ? one("m1", [`You carried ${mateFirst} this year. I hope ${mateFirst} bought you dinner.`, `You did most of the work on this team. ${MateFirst} should send you a thank you card.`])
        : gap > 0 ? one("m2", [`You beat ${mateFirst}, but not by much. I'd keep an eye on ${mateFirst} next year.`, `You finished ahead of ${mateFirst}. I wouldn't let ${mateFirst} forget that.`])
        : gap === 0 ? "You two finished dead even. I don't know how you managed that."
        : gap > -50 ? one("m3", [`${MateFirst} got you this year, but barely. You can get ${mateFirst} back next season.`, `${MateFirst} finished ahead of you. I'd expect to hear about that from ${mateFirst} for a while.`])
        : one("m4", [`${MateFirst} carried you this year. You owe ${mateFirst} a thank you, and maybe dinner.`, `${MateFirst} did most of the work on this team. I'd be very nice to ${mateFirst} this offseason.`]), group: "You", name: "You against your teammate", who: "Every player", gets: true, rec: "all", steps: [
      say(`Going into the last race you were ${preGap > 0 ? `ahead of ${mateFirst} by ${preGap}` : preGap < 0 ? `behind ${mateFirst} by ${-preGap}` : `level with ${mateFirst}`}.`),
      wide(<Shift pre={[me, mate].sort((x, y) => preOf(y) - preOf(x))} fin={[me, mate].sort((x, y) => y.pts - x.pts)} id={me.id} label={k => ordinal(k + 1)} at={1} ptsOf={r => [preOf(r), r.pts]}
        rowOf={(r, mine) => ({ name: r.name, pic: <Face src={r.photo} name={r.name} size={24} ring={mine ? V.green : V.blue} /> })} />),
      say(`You scored ${me.byRace[lastId] ?? 0} and ${mateFirst} scored ${mate.byRace[lastId] ?? 0}, ${gap > 0 ? "and you finished ahead by" : gap < 0 ? "and you finished behind by" : "and you finished"}`),
      gap === 0 ? sign("Level", V.blue) : { ...big(Math.abs(gap), gap > 0 ? V.green : V.pink, 64), roll: [preGap === gap ? 0 : Math.abs(preGap), Math.abs(gap)] },
      say(`You outscored ${mateFirst} in ${duel.rounds.filter(r => (duel.a === me ? r.a > r.b : r.b > r.a)).length} of ${duel.rounds.length} races and scored ${Math.round((me.pts / (me.pts + mate.pts || 1)) * 100)}% of your team's points.`),
    ] });
  }
  const podW = myWeeks.filter(w => w.place <= 3);
  add({ id: "you-highlights", say: me.p1 >= 1 ? "You won a race this year. Nobody can take that week away from you."
      : podiums >= 1 ? "You stood on the podium. Next year I want to see you on the top step."
      : bestSt ? `You were as high as P${bestSt.place}. I want to see that again next year.` : null, group: "You", name: "Your season highlights", who: "Players with a podium, a place in the standings above where they finished, a promotion or a half won",
    gets: podW.length > 0 || !!(bestSt && bestSt.place < place) || promotedMid || wonH1 || !!(team && ti === 0), rec: "relevant", steps: [
    say("Your season highlights"),
    wide(<div style={{ display: "grid", gap: 8, textAlign: "left" }}>
      {[
        ...podW.slice().sort((x, y) => x.place - y.place || y.score - x.score).slice(0, 3).map(w => [`P${w.place}`, w.place === 1 ? V.gold : V.pink, `${w.place === 1 ? "You won" : `You finished ${ordinal(w.place)}`} in ${RACE_LABEL[w.round] || `round ${w.round}`} with ${w.score} points.`]),
        podW.length > 3 ? [`${podW.length}`, V.pink, `You finished on the podium ${podW.length} times in all.`] : null,
        bestW && podW.length === 0 && bestW.place <= 10 ? [`${bestW.score}`, V.blue, `Your best week was ${RACE_LABEL[bestW.round] || `round ${bestW.round}`}, ${ordinal(bestW.place)} of ${n} that week.`] : null,
        aboveAvg * 2 > myWeeks.length ? [`${aboveAvg}`, V.green, `You beat the league's average score in ${aboveAvg} of ${myWeeks.length} races.`] : null,
        lastYear && lastYear.place > place ? [`+${lastYear.place - place}`, V.green, `You finished ${lastYear.place - place} ${plural(lastYear.place - place, "place", "places")} higher than last year.`] : null,
        bestSt && bestSt.place < place ? [`P${bestSt.place}`, V.blue, `You were as high as ${ordinal(bestSt.place)} in the season standings.`] : null,
        promotedMid ? ["UP", V.green, "Your team was promoted at the halfway point."] : null,
        wonH1 ? ["1st", V.gold, `Your team won the first half of the ${DIV[h1Div]}.`] : null,
        team && ti === 0 ? ["1st", V.gold, `Your team won the second half of the ${DIV[myDiv]}.`] : null,
      ].filter(Boolean).map(([v, c, t], i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 12px", borderRadius: 14, background: V.bg3, border: `1px solid ${V.border2}` }}>
          <span style={{ ...numeric("stat", { fontSize: 24, color: c }), ...textGlow(c, 0.7), minWidth: 58, textAlign: "center", flexShrink: 0 }}>{v}</span>
          <span style={{ ...body("body", { fontSize: 16, color: V.text, lineHeight: 1.25 }) }}>{t}</span>
        </div>
      ))}
    </div>),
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
    add({ id: "team-next", sayLast: true, go: preT && ti < pi ? "left" : preT && ti > pi ? "down" : null, say: goesUp ? "You're going up. Enjoy this, because you earned the move."
        : goesDown ? "You're going down. I want to see you come back up."
        : myDiv === "championship" ? "You're staying in the Championship Division. I'll take staying up over the alternative."
        : "You're staying in the Second Division. Promotion is there for you next year.", group: "Your team", name: "Promoted or relegated, and the division your team starts next season in", who: "Every player", gets: true, rec: "all", steps: [
      preT ? say(`Going into the last week your team was ${ordinal(pi + 1)}.`) : pic(team, 96, goesUp ? V.green : null),
      preT ? wide(<Shift pre={preRows} fin={divRows} id={me.teamId} label={k => ordinal(k + 1)} at={1} ptsOf={r => [(preRows.find(x => x.id === r.id) || r).pts, r.pts]}
        rowOf={r => ({ name: r.short, pic: <Logo src={r.logo} name={r.name} size={24} /> })} />) : null,
      preT ? say(story || `Your team scored ${(lastWk && lastWk.teamPts) || 0} ${plural((lastWk && lastWk.teamPts) || 0, "point", "points")} in the last week and finished ${ordinal(ti + 1)}.`) : null,
      goesUp ? show(<PromotedTag size={15} />) : goesDown ? show(<RelegatedTag size={15} />) : null,
      say("Your team will start next season in the"),
      { big: true, el: <div style={{ ...display("h1", { fontSize: 21 }), ...textGlow(nextDiv === "championship" ? V.gold : V.blue, 0.8), textTransform: "uppercase", whiteSpace: "nowrap", lineHeight: 1.1 }}>{DIV[nextDiv]}</div> },
      say("*Teams pending"),
    ] });
    const nearLine = (myDiv === "championship" && (ti <= 1 || (ti >= 6 && ti <= 9))) || (myDiv === "second" && ti >= 2 && ti <= 5);
    add({ id: "team-line", say: one("l1", ["Those are your team's championship points. You two fought for every one of them.", "Your team earned those points one matchup at a time."]), group: "Your team", name: "Your team's champ points after each race", who: "Teams that finished next to a line: the title, promotion or relegation", gets: nearLine, rec: "relevant", steps: [
      say("Your team scored"),
      big(team.pts),
      say("championship points"),
      wide((() => {
        const list = divRows.map(r => { let sum = 0; return { id: r.id, short: r.short, logo: r.logo, name: r.name, run: r.weeks.slice().sort((a, b) => a.round - b.round).map(w => (sum += w.teamPts || 0)) }; });
        const rounds = divRows[0].weeks.map(w => w.round).sort((a, b) => a - b);
        return <Replay frames={framesOf(rounds, list, { pin: [me.teamId] })} lit={{ [me.teamId]: V.green }} label={pl => ordinal(pl)} at={3}
          rowOf={id => { const t = list.find(x => x.id === id); return { name: t.short, pic: <Logo src={t.logo} name={t.name} size={22} /> }; }} />;
      })()),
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
  add({ id: "champ-driver", sayLast: -1, say: place === 1 ? "You're the World Driver Champion. Go watch your video again." : `Give ${firstOf(champ.name)} a hand. ${firstOf(champ.name)} was the best in the league this year.`, group: "Champs", name: "World Driver Champion, with Watch the celebration video", who: "Every player", gets: true, rec: "all", steps: [
    say(place === 1 ? "You are the World Driver Champion." : "The World Driver Champion is"),
    { pop: true, el: <Face src={champ.photo} name={champ.name} size={72} ring={V.gold} glow /> },
    sign(champ.name),
    say(`Going into the last race ${place === 1 ? "you were" : `${firstOf(champ.name)} was`} ${preOrder[0] === champ ? `first by ${preOf(champ) - preOf(preOrder[1])}` : `P${preOrder.indexOf(champ) + 1}, ${preOf(preOrder[0]) - preOf(champ)} behind ${firstOf(preOrder[0].name)}`}.`),
    wide(<Shift pre={preOrder} fin={playerRows} id={champ.id} label={k => `P${k + 1}`} at={4} ptsOf={r => [preOf(r), r.pts]}
      rowOf={(r, mine) => ({ name: r.name, pic: <Face src={r.photo} name={r.name} size={24} ring={mine ? V.gold : V.blue} /> })} />),
    say(place === 1 ? `You${ledFrom ? ` have been first since race ${ledFrom} and` : ""} won the league by ${champ.pts - second.pts}.`
      : `${firstOf(champ.name)}${ledFrom ? ` has been first since race ${ledFrom} and` : ""} won the league by ${champ.pts - second.pts}. You outscored ${firstOf(champ.name)} in ${beatChamp} of ${bothRaced} races.`),
    wide(
      <button onClick={e => { e.stopPropagation(); openChampion(); }} className="v-follow" data-ring={V.gold} style={{ "--fc": V.gold, width: "100%", cursor: "pointer", padding: "14px", borderRadius: 14,
        background: `${V.gold}12`, font: "inherit", ...edgeGlow(V.gold, 0.8) }}>
        <span style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.06em" }), ...textGlow(V.gold, 0.8), textTransform: "uppercase" }}>Watch the celebration video</span>
      </button>),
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
    add({ id: "champ-late", say: null, group: "Champs", name: "The last ten laps of the last race, and what they changed", who: "Every player", gets: true, rec: "all", steps: [
      say(`With ten laps left in the ${LATE.race}, Max Verstappen was`),
      big(`P${w10.verstappen}`, V.pink),
      say(`He took the lead on lap ${lead + 1} of ${N} and won.`),
      wide(<PlaceLine places={ver} rounds={[...lapsRun, N]} max={Math.max(...ver, 5)} unit="Lap" />),
    ] });
    add({ id: "champ-late-turns", say: line, group: "Champs", name: "The laps that changed a result in the league", who: "Every player", gets: true, rec: "all", steps: [
      say("Those laps changed the league."),
      wide(<Turns turns={LATE.turns} isMe={isMe} />),
    ] });
    const p10 = mine(w10, "p"), p5 = mine(w5, "p"), pF = mine(fin, "p");
    add({ id: "champ-late-if", say: p10.place > pF.place ? "The last ten laps were good to you." : p10.place < pF.place ? "The last ten laps cost you. I'm sorry." : "Ten laps changed nothing for you.",
      group: "Champs", name: "The league with ten laps left, with five left and at the finish", who: "Every player", gets: true, rec: "all", steps: [
      say("If the race had ended with ten laps left, you would have finished the season"),
      big(`P${p10.place}`, V.pink),
      say(p10.place === pF.place ? "That is where you finished." : `You finished P${pF.place}.`),
      wide(tiles(<><Tile k="10 laps left" v={`P${p10.place}`} color={V.pink} /><Tile k="5 laps left" v={`P${p5.place}`} color={V.blue} /><Tile k="The finish" v={`P${pF.place}`} color={V.green} /></>)),
      mine(w10, "t") ? say("Your team's place in its division") : null,
      mine(w10, "t") ? wide(tiles(<><Tile k="10 laps left" v={`P${mine(w10, "t").place}`} color={V.pink} /><Tile k="5 laps left" v={`P${mine(w5, "t").place}`} color={V.blue} /><Tile k="The finish" v={`P${mine(fin, "t").place}`} color={V.green} /></>)) : null,
      wide(<WhatIf cols={[["10 laps left", w10], ["5 laps left", w5], ["The finish", fin]]} isMe={isMe} />),
    ] });
  }
  // The race to the top as a line graph (Andrew, 2026-12-09): points after
  // each race, the top three and the reader lit, the rest of the top 12 behind.
  if (topRace.rounds.length > 2) {
    const hues = [V.gold, V.blue, V.pink];
    const lit = playerRows.slice(0, 3).map((r, i) => ({ id: r.id, color: r.id === me.id ? V.green : hues[i] }));
    if (!lit.some(x => x.id === me.id)) lit.push({ id: me.id, color: V.green });
    const end = topRace.players[0].run[topRace.rounds.length - 1];
    add({ id: "champ-top", say: iWon ? "The top row is yours. I'm a little jealous of it." : place <= 3 ? "You're one of the rows at the top. That's a good season." : "Your row is the green one. I want to see it closer to the top next year.",
      group: "Champs", name: "The race to the top, the standings after each race", who: "Every player", gets: true, rec: "all", steps: [
      say(iWon ? "You finished the season on" : `${cf} finished the season on`),
      big(end, V.gold),
      say("points. This is the race to the top, race by race."),
      wide(<Replay frames={framesOf(topRace.rounds, topRace.players, { pin: [me.id] })} lit={{ [champ.id]: V.gold, [me.id]: V.green }} label={pl => `P${pl}`} at={3} step={550}
        rowOf={id => { const t = topRace.players.find(x => x.id === id); return { name: t.name, pic: <Face src={t.photo} name={t.name} size={22} /> }; }} />),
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
    const hues = [V.gold, V.blue, V.pink];
    const lit = C.slice(0, 3).map((r, i) => ({ id: r.id, color: mineT && r.id === mineT.id ? V.green : hues[i] }));
    if (mineT && !lit.some(x => x.id === mineT.id)) lit.push({ id: mineT.id, color: V.green });
    add({ id: "champ-race", say: mineT && mineT.id === W1.id ? (prev === 1 ? "Your team led going into the last race and finished the job. Well done, both of you." : "Your team won the division on the last race. Well done, both of you.")
        : mineT && before[0] === mineT ? "Your team led going into the last race. I know that one hurts."
        : mineT && before.includes(mineT) ? "Your team was right there going into the last race. I know that one hurts."
        : `That one went to the last race. Congratulations to ${W1.short}.`,
      group: "Champs", name: "The race for the Championship Division", who: "Every player", gets: true, rec: "all", steps: [
      say("With one race left, the top three teams in the Championship Division were"),
      big(spread, V.gold),
      say(plural(spread, "point apart", "points apart")),
      wide(<Replay frames={framesOf(TR.rounds, TR.teams, { placeOf: (t, i) => t.places[i], pin: mineT ? [mineT.id] : [] })} lit={Object.fromEntries(lit.map(x => [x.id, x.id === W1.id || x.color === V.green ? x.color : null]))}
        label={pl => ordinal(pl)} at={3} rowOf={id => { const t = tOf(id); return { name: t.short, pic: <Logo src={t.logo} name={t.name} size={22} /> }; }} />),
      say(prev === 1 ? `${W1.short} led going into the last race and won the division by ${margin} ${plural(margin, "point", "points")}.`
        : `${W1.short} was ${ordinal(prev)} going into the last race and won the division by ${margin} ${plural(margin, "point", "points")}.`),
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
  add({ id: "champ-updown", say: goesUp ? "Your team is on the first list. Congratulations." : goesDown ? "Your team is on the second list. I'm sorry, and I hope you come back up soon." : "Your team isn't going anywhere. Wish these teams luck.", group: "Champs", name: "Who goes up and who goes down", who: "Players on a team that moves", gets: !!(goesUp || goesDown), rec: "all", steps: [
    say("Going up to the Championship Division"),
    wide(logoList(up)),
    say("Going down to the Second Division"),
    wide(logoList(down)),
  ] });
  add({ id: "champ-top12", say: place <= 12 ? "You're on this list. The top 12 get a special status, to be revealed going into the offseason." : "This is the list to be on. I want to see your name here next year.", group: "Champs", name: "The top 12", who: "The top 12", gets: place <= 12, rec: "all", steps: [
    say(place <= 12 ? "You are in the top 12." : "These players finished in the"),
    sign("Top 12"),
    wide(<FightRows items={playerRows.slice(0, 12).map(r => pRow(r, V.gold))} color={V.gold} />),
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
  add({ id: "champ-song", say: place === 1 ? "You get a song for winning. Turn the volume up." : `${firstOf(champ.name)} gets a song for winning. Turn the volume up.`, group: "Champs", name: `${SONGS[0].name} plays on the last card`, who: "Every player", gets: true, rec: "all", steps: [show(<SongBox />)] });
  cards.forEach(c => { if (!STORY.includes(c.id)) c.rec = "no"; });
  return cards;
}

function SongBox() {
  const song = SONGS[0];
  const [on, setOn] = useState(() => songSrc() === song.src);
  useEffect(() => onSong(() => setOn(songSrc() === song.src)), [song.src]);
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 10, textAlign: "center" }}>
      {song.cover && <img src={song.cover} alt="" style={{ width: 150, height: 150, borderRadius: 14, objectFit: "cover" }} />}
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
  lights: { name: "Lights out", label: "Start the race", why: "A race starts when the five lights go out, so the deck starts that way." },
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
const STORY = ["week-result", "champ-driver", "team-why", "team-next", "you-highlights", "you-teammate", "champ-late", "champ-late-turns", "champ-updown", "champ-song"];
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
const chip = c => ({ ...body("bodySm", { fontSize: 13, color: V.bg, fontWeight: 600 }), background: c, borderRadius: 10, padding: "5px 10px" });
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
function Play({ deck, me, team, marks, mark, pill, slot }) {
  const wide = useWide();
  const [idx, setIdx] = useState(-1);
  const [drag, setDrag] = useState(null);
  const [lift, setLift] = useState(false);
  const onCard = useRef(null);
  const [ph, go] = useSwap(() => { setIdx(i => i + 1); setDrag(null); setLift(false); });
  const kinds = kindsFor(deck);
  const c = deck[idx], next = deck[idx + 1], kind = next ? kinds[idx + 1] : null;
  const panel = (
    <>
      {idx >= 0 && <div><span style={chip(V.pink)}>{`Card ${idx + 1} of ${deck.length}: ${c.name}`}</span></div>}
      {kind && <MoveMarks kind={kind} into={next.name} marks={marks} mark={mark} pill={pill} />}
      {idx >= 0 && <div><button onClick={() => setIdx(-1)} style={pill(false, V.blue)}>Start over</button></div>}
    </>
  );
  return (
    <div style={{ display: "grid", gap: 12, paddingTop: 18 }}>
      {idx >= 0 && <div aria-hidden="true" style={{ display: "flex", gap: 4 }}>
        {deck.map((x, i) => <span key={x.id} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= idx ? V.gold : V.border2, boxShadow: i === idx ? `0 0 8px ${V.gold}` : "none" }} />)}
      </div>}
      <Stage ph={ph} k={idx} drag={drag} lift={lift} handlers={kind === "left" && !ph ? dragFns(onCard, "left", () => go("left"), setDrag, false, false) : null}>
        {c ? c.body : (
          <div style={{ ...card({ padding: "30px 14px" }), display: "grid", justifyItems: "center", gap: 14, textAlign: "center" }}>
            <Face src={me.photo} name={me.name} size={148} ring={V.green} glow />
            <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(V.gold, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{me.name}</div>
          </div>
        )}
      </Stage>
      {kind && <Go key={idx} kind={kind} me={me} team={team} busy={!!ph} onGo={pre => go(kind, pre)} onDrag={setDrag} onHold={setLift} />}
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

export default function DeckChecker({ currentUser }) {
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
    return { roundOf, season: buildTeamTable(db), playerRows, titleRace, champRun, topRace, lastRound,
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
