// The last race, previewed: three decks of cards and a page to choose one
// from. Built 2026-12-05, the night before Abu Dhabi, at Andrew's ask: the
// race for the Championship Division between TNT Roku, Cal Aggie and East
// Bay, promotion and relegation, and how Harold won the player championship.
//
// Every number comes from src/finalPreview.json, which
// scripts/final-preview.mjs writes: the race drawn 40,000 times off the
// qualifying order, every locked pick scored by Admin's rules. Nothing here
// reads the database, so the decks open at once and say the same thing on
// every phone. Rerun the script and the cards follow.
//
// /final is the chooser. ?deck=title|updown|harold opens a deck and ?card=3
// opens the deck on a card, so every card can be photographed.
//
// All of the text is white and 15px or more. No small gray text.
import { useEffect, useState } from "react";
import DATA from "./finalPreview.json";
import { V, display, numeric, body, card, textGlow, edgeGlow, VEGAS_CSS } from "./theme.vegas";
import { Card as DeckCard } from "./Weekly.jsx";
import { PlayerTap, TeamTap } from "./PlayerCard.jsx";
import { DRIVER_HEADSHOTS } from "./drivers.js";
import { F1_TEAM_COLORS } from "./theme";
import { raceTimePT } from "./raceTimes";
import { ordinal } from "./teamTable";

// A chance out of the runs is never printed as a flat 0% or 100%, because
// 40,000 runs cannot prove either. Where the table makes something certain,
// the card says so in its own text (`txt` on a row).
const pct = p => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);
const last = n => String(n || "").split(" ").slice(-1)[0];
const team = code => DATA.teams.find(t => t.code === code);
const driver = name => DATA.drivers.find(d => d.name === name) || { name, grid: null, team: "" };
const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
const listed = a => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const DIV = { championship: "Championship Division", second: "Second Division" };
// A race by its place, in a sentence: "after the Netherlands", "after Miami".
const place = n => (["Netherlands", "USA"].includes(n) ? `the ${n}` : n);

const CSS = `
@keyframes fpGrow { from { transform: scaleX(0); } }
@keyframes fpUp { from { transform: scaleY(0); } }
@keyframes fpRise { from { transform: translateY(16px); opacity: 0; } }
@keyframes fpPop { 0% { transform: scale(0); } 70% { transform: scale(1.2); } }
@keyframes fpDraw { from { stroke-dashoffset: var(--len); } }
.fp-grow { transform-origin: left; animation: fpGrow .9s cubic-bezier(.2, .9, .3, 1) var(--d, 0s) backwards; }
.fp-up { transform-origin: bottom; animation: fpUp .7s cubic-bezier(.3, 1.4, .5, 1) var(--d, 0s) backwards; }
.fp-rise { animation: fpRise .5s cubic-bezier(.2, .9, .3, 1.3) var(--d, 0s) backwards; }
.fp-pop { animation: fpPop .5s cubic-bezier(.3, 1.6, .5, 1) var(--d, 0s) backwards; }
.fp-draw { stroke-dasharray: var(--len); animation: fpDraw 1.4s ease-out .2s backwards; }
@media (prefers-reduced-motion: reduce) { .fp-grow, .fp-up, .fp-rise, .fp-pop, .fp-draw { animation: none !important; } }
`;

/* ------------------------------------------------------------ the pieces */

const Sign = ({ children, color = V.pink, size = 25 }) => (
  <div style={{ display: "inline-block", padding: "6px 16px 7px", borderRadius: 14, ...edgeGlow(color, 1), background: `${color}0d`,
    ...display("h1", { fontSize: size }), ...textGlow(color, 1), textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1.12 }}>{children}</div>
);
const Kicker = ({ children, color = V.blue }) => (
  <div style={{ ...display("h3", { fontSize: 17, color }), ...textGlow(color, 0.8), textTransform: "uppercase", letterSpacing: "0.1em" }}>{children}</div>
);
const Say = ({ children }) => <div style={{ ...body("body", { fontSize: 18, color: V.text, lineHeight: 1.35 }), maxWidth: 420 }}>{children}</div>;
// A line over a graphic that says what the graphic is.
const What = ({ children }) => (
  <div style={{ ...display("h3", { fontSize: 17, color: V.text }), textTransform: "uppercase", letterSpacing: "0.05em", width: "100%", textAlign: "left", marginBottom: -6 }}>{children}</div>
);
const Left = ({ children }) => <div style={{ width: "100%", textAlign: "left" }}>{children}</div>;
const Panel = ({ children, color = null, pad = "12px 12px", d = "0s" }) => (
  <div className="fp-rise" style={{ "--d": d, ...card({ padding: pad }), width: "100%", textAlign: "left",
    ...(color ? { border: `1.5px solid ${color}`, boxShadow: `0 0 14px ${color}44` } : {}) }}>{children}</div>
);
const Big = ({ children, color = V.text, size = 44 }) => (
  <span className="fp-pop" style={{ display: "inline-block", ...numeric("hero", { fontSize: size, color }), ...(color === V.text ? {} : textGlow(color, 0.8)), lineHeight: 1 }}>{children}</span>
);

const initials = n => String(n || "?").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
function Face({ src, name, size = 40, ring = V.border2, glow = false }) {
  const box = { width: size, height: size, borderRadius: "50%", flexShrink: 0, boxSizing: "border-box",
    border: `${size > 40 ? 2.5 : 1.5}px solid ${ring}`, boxShadow: glow ? `0 0 14px ${ring}` : "none" };
  if (src) return <img src={src} alt="" style={{ ...box, objectFit: "cover", objectPosition: "center top", background: V.bg3 }} />;
  return <span style={{ ...box, display: "inline-flex", alignItems: "center", justifyContent: "center", background: V.bg4,
    ...display("chip", { fontSize: Math.max(13, size * 0.36), color: V.text }) }}>{initials(name)}</span>;
}
function Logo({ t, size = 40, glow = null }) {
  if (!t || !t.logo) return <Face name={t ? t.short : "?"} size={size} />;
  return <img src={t.logo} alt={t.short} style={{ width: size, height: size, objectFit: "contain", flexShrink: 0,
    filter: glow ? `drop-shadow(0 0 8px ${glow})` : "none" }} />;
}
// A driver: his face ringed in his car's colour, his name, and where he starts.
function DFace({ name, size = 46, ring = null, dim = false, grid = true, count = null, text = 15 }) {
  const d = driver(name), c = ring || F1_TEAM_COLORS[d.team] || V.blue, url = DRIVER_HEADSHOTS[name];
  return (
    <div style={{ display: "grid", gap: 2, justifyItems: "center", minWidth: 0 }}>
      <div style={{ position: "relative" }}>
        <div style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", border: `2.5px solid ${c}`, background: V.bg3,
          boxShadow: ring ? `0 0 12px ${c}` : "none", display: "grid", placeItems: "center", filter: dim ? "grayscale(0.8) brightness(0.8)" : "none" }}>
          {url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
            : <span style={{ ...display("chip", { fontSize: Math.max(15, size * 0.36), color: V.text }) }}>{initials(name)}</span>}
        </div>
        {count != null && <span style={{ position: "absolute", right: -8, top: -4, ...numeric("chip", { fontSize: 15, color: V.bg }),
          background: V.text, borderRadius: 999, padding: "0 6px" }}>{count}</span>}
      </div>
      <div style={{ ...display("chip", { fontSize: text, color: V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{last(name)}</div>
      {grid && d.grid != null && <div style={{ ...numeric("chip", { fontSize: 15, color: V.text }) }}>P{d.grid}</div>}
    </div>
  );
}

// Rows with a bar: a picture, a name, a line under the name, the bar and the
// chance. `cut` draws a dashed line under that many rows.
// Champ points after each race of the second half, one line a team. The
// reader's team is green; the legend under the chart is in table order and
// carries the points, so no label has to sit on a line. Interactive (Andrew,
// 2026-12-06): the lines draw themselves in, a finger dragged across the
// chart reads any race into the legend, and a tap on a team lights its line.
const LINE_COLORS = [V.blue, V.pink, V.gold, V.purple, V.bronze, V.silver];
const RACE_NAME_OF = Object.fromEntries(((DATA.harold.season || {}).weeks || []).map(w => [w.round, w.name]));
const NUM = { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 15 };
// Where along a chart a touch is, 0 to 1, whatever the card's fit scale.
const along = (e, lo = 0, hi = 1) => {
  const r = e.currentTarget.getBoundingClientRect();
  const f = (e.clientX - r.left) / Math.max(1, r.width);
  return Math.min(1, Math.max(0, (f - lo) / (hi - lo)));
};
// The line a chart reads its touched race into. A fixed height, so a card
// never changes size under the finger.
function Readout({ children, color = V.text }) {
  return <div style={{ ...display("chip", { fontSize: 17, color, letterSpacing: "0" }), minHeight: 22, lineHeight: 1.25, marginBottom: 6 }}>{children}</div>;
}
function Hint({ children }) {
  return <div style={{ ...body("body", { fontSize: 15, color: V.text }), marginTop: 8 }}>{children}</div>;
}
function Lines({ teams, mine }) {
  const rounds = DATA.rounds || [];
  const n = rounds.length;
  const [at, setAt] = useState(n);
  const [hot, setHot] = useState(null);
  if (!n || !teams.length || !teams[0].run) return null;
  const W = 320, H = 200, L = 36, R = 10, T = 10, B = 28;
  const top = Math.max(25, Math.ceil(Math.max(...teams.map(t => t.pts)) / 25) * 25);
  const step = top > 120 ? 50 : 25;
  const px = i => L + (i / n) * (W - L - R), py = v => T + (1 - v / top) * (H - T - B);
  let k = 0;
  const drawn = teams.map(t => ({ t, c: t.code === mine ? V.green : LINE_COLORS[k++ % LINE_COLORS.length] }));
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const val = t => t.run[at - 1];
  const touch = e => setAt(Math.max(1, Math.round(along(e, L / W, (W - R) / W) * n)));
  const front = t => (hot ? t.code === hot : t.code === mine);
  return (
    <Panel pad="12px 10px 10px">
      <Readout color={at === n ? V.text : V.gold}>After race {rounds[at - 1]}{RACE_NAME_OF[rounds[at - 1]] ? `, ${RACE_NAME_OF[rounds[at - 1]]}` : ""}</Readout>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block", touchAction: "pan-y", cursor: "pointer" }}
        onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); touch(e); }}
        onPointerMove={e => { if (e.buttons || e.pointerType === "touch") touch(e); }}>
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke={V.bg4} strokeWidth="1" />
            <text x={L - 6} y={py(v) + 5} textAnchor="end" fill={V.text} style={NUM}>{v}</text>
          </g>
        ))}
        <line x1={px(at)} x2={px(at)} y1={T} y2={H - B} stroke={V.text} strokeWidth="1.5" strokeDasharray="3 4"
          style={{ transition: "all .15s ease-out" }} />
        {/* The lit line is drawn last, so it sits on top. */}
        {drawn.slice().sort((x, y) => front(x.t) - front(y.t)).map(({ t, c }, i) => (
          <g key={t.code} style={{ opacity: hot && hot !== t.code ? 0.22 : 1, transition: "opacity .25s" }}>
            <polyline className="fp-draw" pathLength="1" fill="none" stroke={c} strokeWidth={front(t) ? 3.5 : 2.5} strokeLinejoin="round" strokeLinecap="round"
              points={[`${px(0)},${py(0)}`, ...t.run.map((v, j) => `${px(j + 1)},${py(v)}`)].join(" ")}
              style={{ "--len": 1, animationDelay: `${0.15 + i * 0.18}s`, filter: `drop-shadow(0 0 4px ${c})` }} />
            <circle cx={px(at)} cy={py(val(t))} r="4.5" fill={c} style={{ transition: "all .15s ease-out" }} />
          </g>
        ))}
        <text x={px(1)} y={H - 6} textAnchor="middle" fill={V.text} style={NUM}>Race {rounds[0]}</text>
        <text x={W - R} y={H - 6} textAnchor="end" fill={V.text} style={NUM}>Race {rounds[n - 1]}</text>
      </svg>
      <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
        {drawn.slice().sort((x, y) => val(y.t) - val(x.t) || x.t.place - y.t.place).map(({ t, c }) => (
          <button key={t.code} onClick={() => setHot(hot === t.code ? null : t.code)} aria-pressed={hot === t.code} style={{
            display: "grid", gridTemplateColumns: "22px 26px minmax(0, 1fr) auto", alignItems: "center", gap: 8, width: "100%",
            padding: "4px 6px", borderRadius: 9, cursor: "pointer", textAlign: "left", font: "inherit",
            background: hot === t.code ? `${c}22` : "transparent", border: `1.5px solid ${hot === t.code ? c : "transparent"}`,
            opacity: hot && hot !== t.code ? 0.55 : 1, transition: "all .25s" }}>
            <span style={{ height: 5, borderRadius: 3, background: c, boxShadow: `0 0 8px ${c}` }} />
            <Logo t={t} size={26} />
            <span style={{ ...display("chip", { fontSize: 17, color: t.code === mine ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{t.short}</span>
            <span style={{ ...numeric("stat", { fontSize: 20, color: V.text }) }}>{val(t)} pts</span>
          </button>
        ))}
      </div>
      <Hint>Drag across the chart to see any race. Tap a team to light its line.</Hint>
    </Panel>
  );
}

// The what-if card: choose who finishes ahead in each pair and the three
// chances move. Every number is counted out of the same runs as the rest.
function WhatIf({ mine }) {
  const [a, setA] = useState("-");
  const [b, setB] = useState("-");
  const three = DATA.title.teams.map(team);
  const got = (DATA.title.what || {})[a + b] || { p: 0, title: [0, 0, 0] };
  const pair = (value, set, options) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
      {options.map(([key, name]) => {
        const on = value === key, c = on ? V.gold : V.border2;
        return (
          <button key={key} onClick={() => set(on ? "-" : key)} aria-pressed={on} className="v-follow" data-ring={V.gold} style={{
            "--fc": V.gold, display: "grid", justifyItems: "center", gap: 2, padding: "8px 4px", borderRadius: 12, cursor: "pointer", font: "inherit",
            background: on ? `${V.gold}1f` : V.bg3, border: `2px solid ${c}`, boxShadow: on ? `0 0 14px ${V.gold}66` : "none",
            opacity: value !== "-" && !on ? 0.5 : 1, transition: "all .25s" }}>
            <DFace name={name} size={48} grid={false} ring={on ? V.gold : null} />
            <span style={{ ...body("body", { fontSize: 15, color: V.text }) }}>ahead</span>
          </button>
        );
      })}
    </div>
  );
  return (
    <>
      <div style={{ display: "grid", gap: 8, width: "100%" }}>
        {pair(a, setA, [["R", "George Russell"], ["V", "Max Verstappen"]])}
        {pair(b, setB, [["L", "Arvid Lindblad"], ["G", "Pierre Gasly"]])}
      </div>
      <Panel pad="12px 12px">
        <Readout color={a + b === "--" ? V.text : V.gold}>
          {a + b === "--" ? "Chance of the title, nothing chosen" : `This happens in ${pct(got.p)} of the runs`}
        </Readout>
        <div style={{ display: "grid", gap: 10 }}>
          {three.map((t, i) => {
            const c = t.code === mine ? V.green : V.gold, v = got.title[i] || 0;
            return (
              <div key={t.code} style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr) 76px", alignItems: "center", gap: 10 }}>
                <Logo t={t} size={34} />
                <div style={{ display: "grid", gap: 4 }}>
                  <span style={{ ...display("chip", { fontSize: 17, color: t.code === mine ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{t.short}</span>
                  <span style={{ display: "block", height: 12, borderRadius: 6, background: V.bg4, overflow: "hidden" }}>
                    <span style={{ display: "block", height: "100%", width: `${Math.max(2, v * 100)}%`, borderRadius: 6, background: c,
                      boxShadow: `0 0 10px ${c}`, transition: "width .6s cubic-bezier(.2, .9, .3, 1)" }} />
                  </span>
                </div>
                <span style={{ ...numeric("stat", { fontSize: 28, color: V.text }), textAlign: "right" }}>{got.p > 0 ? pct(v) : ""}</span>
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}

// Harold's place after each race, read off under a finger.
function Climb({ wk, W, H, px, py, path, labels }) {
  const [at, setAt] = useState(wk.length - 1);
  const w = wk[at];
  const touch = e => setAt(Math.round(along(e, 14 / W, (W - 14) / W) * (wk.length - 1)));
  return (
    <Panel pad="10px 8px 6px">
      <Readout color={V.gold}>Race {w.round}, {w.name}: {ordinal(w.tablePlace)}</Readout>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", overflow: "visible", touchAction: "pan-y", cursor: "pointer" }}
        role="img" aria-label="Place in the standings after each race"
        onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); touch(e); }}
        onPointerMove={e => { if (e.buttons || e.pointerType === "touch") touch(e); }}>
        <line x1="14" x2={W - 14} y1={py(1)} y2={py(1)} stroke={V.border2} strokeDasharray="3 5" />
        <path className="fp-draw" d={path} fill="none" stroke={V.gold} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" pathLength="1"
          style={{ "--len": 1, filter: `drop-shadow(0 0 6px ${V.gold})` }} />
        {wk.map((x, i) => <circle key={x.round} cx={px(i)} cy={py(x.tablePlace)} r={x.tablePlace === 1 ? 4 : 3} fill={x.tablePlace === 1 ? V.gold : V.bg} stroke={V.gold} strokeWidth="2" />)}
        <circle cx={px(at)} cy={py(w.tablePlace)} r="8" fill="none" stroke={V.text} strokeWidth="2.5" style={{ transition: "all .15s ease-out" }} />
        {labels}
        <text x="14" y={H - 2} fill={V.text} style={NUM}>Race 1</text>
        <text x={W - 14} y={H - 2} textAnchor="end" fill={V.text} style={NUM}>Race {wk[wk.length - 1].round}</text>
      </svg>
      <Hint>Drag across the chart to see any race.</Hint>
    </Panel>
  );
}

// Harold's score against the league average, a bar a week; a tap reads one.
function WeekBars({ wk, maxD }) {
  const [at, setAt] = useState(wk.length - 1);
  const w = wk[at];
  return (
    <Panel pad="12px 10px 8px">
      <Readout color={V.gold}>Race {w.round}, {w.name}: {w.score}, league average {Math.round(w.avg)}</Readout>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${wk.length}, minmax(0, 1fr))`, gap: 3, height: 150, touchAction: "pan-y", cursor: "pointer" }}
        onPointerDown={e => setAt(Math.min(wk.length - 1, Math.floor(along(e) * wk.length)))}
        onPointerMove={e => { if (e.buttons || e.pointerType === "touch") setAt(Math.min(wk.length - 1, Math.floor(along(e) * wk.length))); }}>
        {wk.map((x, i) => {
          const d = x.score - x.avg, c = x.place === 1 ? V.gold : d >= 0 ? V.green : V.pink, hgt = `${(Math.abs(d) / maxD) * 100}%`;
          const bar = { width: "100%", height: hgt, minHeight: 3, background: c, boxShadow: `0 0 8px ${c}`, outline: i === at ? `2px solid ${V.text}` : "none", outlineOffset: 1 };
          return (
            <div key={x.round} style={{ display: "grid", gridTemplateRows: "1fr 1fr", opacity: i === at ? 1 : 0.78, transition: "opacity .2s" }}>
              <div style={{ display: "flex", alignItems: "flex-end" }}>{d >= 0 && <span className="fp-up" style={{ "--d": `${i * 0.03}s`, ...bar, borderRadius: "3px 3px 0 0" }} />}</div>
              <div style={{ display: "flex", alignItems: "flex-start", borderTop: `1px solid ${V.border2}` }}>{d < 0 && <span className="fp-up" style={{ "--d": `${i * 0.03}s`, transformOrigin: "top", ...bar, borderRadius: "0 0 3px 3px" }} />}</div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "4px 14px", flexWrap: "wrap", marginTop: 10, ...body("body", { fontSize: 16, color: V.text }) }}>
        {[[V.gold, "Won the week"], [V.green, "Above average"], [V.pink, "Below average"]].map(([c, t]) => (
          <span key={t} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 3, background: c, boxShadow: `0 0 8px ${c}` }} />{t}</span>))}
      </div>
      <Hint>Tap a bar to see that race.</Hint>
    </Panel>
  );
}

// Harold's lead after each race since taking first; a tap reads one.
function LeadBars({ since, maxGap }) {
  const [at, setAt] = useState(since.length - 1);
  const w = since[at];
  return (
    <Panel pad="12px 10px 8px">
      <Readout color={V.gold}>Race {w.round}, {w.name}: {w.gap} ahead{w.rival ? ` of ${w.rival}` : ""}</Readout>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${since.length}, minmax(0, 1fr))`, gap: 5, alignItems: "end", height: 150 }}>
        {since.map((x, i) => (
          <button key={x.round} onClick={() => setAt(i)} aria-pressed={i === at} style={{ display: "grid", gap: 3, justifyItems: "center", alignContent: "end", height: "100%",
            padding: 0, background: "none", border: "none", cursor: "pointer", font: "inherit" }}>
            <span style={{ ...numeric("chip", { fontSize: 15, color: V.text }) }}>{x.gap}</span>
            <span className="fp-up" style={{ "--d": `${i * 0.06}s`, width: "100%", height: `${Math.max(3, (x.gap / maxGap) * 100)}px`, borderRadius: "4px 4px 0 0", background: V.gold,
              boxShadow: `0 0 10px ${V.gold}`, outline: i === at ? `2px solid ${V.text}` : "none", outlineOffset: 1, opacity: i === at ? 1 : 0.7, transition: "opacity .2s" }} />
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${since.length}, minmax(0, 1fr))`, gap: 5, marginTop: 4 }}>
        {since.map(x => <span key={x.round} style={{ ...numeric("chip", { fontSize: 15, color: V.text }), textAlign: "center" }}>{x.round}</span>)}
      </div>
      <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginTop: 6, textAlign: "center" }}>Race</div>
      <Hint>Tap a bar to see that race.</Hint>
    </Panel>
  );
}

// The sentence under a chart: how far the team on the line is ahead of the
// one behind, or that the two are level.
const gapSay = (a, b) => (a.pts === b.pts ? `${a.short} and ${b.short} are level on ${a.pts} points.`
  : `${a.short} is ${a.pts - b.pts} ${a.pts - b.pts === 1 ? "point" : "points"} ahead of ${b.short}.`);

function Rows({ items, color = V.blue, cut = null, cutLabel = "" }) {
  const out = [];
  items.forEach((x, i) => {
    if (cut != null && i === cut) out.push(
      <div key="cut" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ flex: 1, borderTop: `2px dashed ${color}` }} />
        <span style={{ ...display("chip", { fontSize: 15, color }), ...textGlow(color, 0.6), textTransform: "uppercase" }}>{cutLabel}</span>
        <span style={{ flex: 1, borderTop: `2px dashed ${color}` }} />
      </div>
    );
    const tone = x.tone || color;
    const row = (
      <span style={{ display: "grid", gridTemplateColumns: x.v == null ? "40px minmax(0, 1fr)" : "40px minmax(0, 1fr) 64px", alignItems: "center", gap: 10 }}>
        {x.pic}
        <span style={{ display: "grid", gap: 5, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <span style={{ ...display("chip", { fontSize: 17, color: x.mine ? V.green : V.text, letterSpacing: "0.02em" }), lineHeight: 1.1 }}>{x.name}</span>
            {x.sub && <span style={{ ...numeric("chip", { fontSize: 15, color: V.text }), whiteSpace: "nowrap" }}>{x.sub}</span>}
          </span>
          {x.v != null && (
            <span style={{ height: 12, borderRadius: 6, background: V.bg3, overflow: "hidden" }}>
              <span className="fp-grow" style={{ "--d": `${0.15 + i * 0.06}s`, display: "block", height: "100%", width: `${Math.max(2, x.v * 100)}%`,
                borderRadius: 6, background: tone, boxShadow: `0 0 10px ${tone}` }} />
            </span>
          )}
        </span>
        {x.v != null && <span style={{ ...numeric("stat", { fontSize: 24, color: V.text }), textAlign: "right" }}>{x.txt || pct(x.v)}</span>}
      </span>
    );
    out.push(
      <div key={x.key} className="fp-rise" style={{ "--d": `${i * 0.05}s`, borderRadius: 12,
        ...(x.mine ? { margin: "-4px -6px", padding: "4px 6px", background: `${V.green}1c`, boxShadow: `0 0 0 1.5px ${V.green}, 0 0 10px ${V.green}66` } : {}) }}>
        {x.wrap ? x.wrap(row) : row}
      </div>
    );
  });
  if (cut != null && cut === items.length) out.push(<div key="cut" style={{ borderTop: `2px dashed ${color}` }} />);
  return <div style={{ ...card({ padding: "12px 12px" }), display: "grid", gap: 11, width: "100%", textAlign: "left" }}>{out}</div>;
}
const teamRow = (t, mine, extra = {}) => ({
  key: t.code, name: t.short, sub: `${ordinal(t.place)} · ${t.pts} pts`, mine: t.code === mine,
  wrap: kids => <TeamTap id={t.id} style={{ display: "block" }}>{kids}</TeamTap>,
  pic: <Logo t={t} size={40} glow={t.code === mine ? V.green : null} />, ...extra,
});

// A table of plain rows: words on the left, the number on the right.
function Table({ rows }) {
  return (
    <div style={{ display: "grid", gap: 6, width: "100%" }}>
      {rows.map(([k, v, c]) => (
        <div key={k} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <span style={{ ...body("body", { fontSize: 16, color: V.text, lineHeight: 1.25 }) }}>{k}</span>
          <span style={{ ...numeric("stat", { fontSize: 22, color: c || V.text }), whiteSpace: "nowrap" }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

// The three title teams' chances side by side, each under its logo.
function Trio({ codes, values, mine, size = 38, fmt = pct }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${codes.length}, minmax(0, 1fr))`, gap: 6, width: "100%" }}>
      {codes.map((c, i) => {
        const t = team(c);
        return (
          <TeamTap key={c} id={t.id} style={{ display: "grid", justifyItems: "center", gap: 2, textAlign: "center" }}>
            <Logo t={t} size={size} glow={c === mine ? V.green : null} />
            <span style={{ ...display("chip", { fontSize: 15, color: c === mine ? V.green : V.text, letterSpacing: "0.02em" }), lineHeight: 1.1 }}>{t.short}</span>
            <span style={{ ...numeric("stat", { fontSize: 26, color: V.text }) }}>{fmt(values[i])}</span>
          </TeamTap>
        );
      })}
    </div>
  );
}

// One driver against another: how often each finishes ahead, and what the
// title race looks like either way.
function Split({ a, b, pa, pb, codes, mine }) {
  const side = (name, x, color, d) => (
    <Panel color={color} d={d}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
        <DFace name={name} size={54} ring={color} />
        <div style={{ flex: 1, ...display("h3", { fontSize: 20, color: V.text }), textTransform: "uppercase", lineHeight: 1.1 }}>{last(name)} finishes ahead</div>
        <Big color={color} size={40}>{pct(x.p)}</Big>
      </div>
      <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginBottom: 6 }}>Chance of the title then</div>
      <Trio codes={codes} values={x.title} mine={mine} size={30} />
    </Panel>
  );
  return <>{side(a, pa, V.blue, "0s")}{side(b, pb, V.pink, "0.15s")}</>;
}

// Who a team is cheering for and against: the drivers whose good race moves
// its chance the most.
function Cheer({ t, list, mine, d = "0s" }) {
  const up = list.filter(x => x.lift >= 0.05).slice(0, 2), down = list.filter(x => x.lift <= -0.05).sort((x, y) => x.lift - y.lift).slice(0, 2);
  if (!up.length && !down.length) return null;
  const col = (title, items, color, dim) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ ...display("chip", { fontSize: 15, color }), ...textGlow(color, 0.5), textTransform: "uppercase", marginBottom: 6 }}>{title}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {items.length ? items.map(x => <DFace key={x.driver} name={x.driver} size={44} ring={color} dim={dim} grid={false} />)
          : <span style={{ ...body("body", { fontSize: 16, color: V.text }) }}>Nobody</span>}
      </div>
    </div>
  );
  return (
    <Panel color={t.code === mine ? V.green : null} d={d}>
      <TeamTap id={t.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Logo t={t} size={34} />
        <span style={{ ...display("h3", { fontSize: 20, color: t.code === mine ? V.green : V.text }), textTransform: "uppercase" }}>{t.short}</span>
      </TeamTap>
      <div style={{ display: "flex", gap: 12 }}>
        {col("Cheer for", up, V.green, false)}
        {col("Cheer against", down, V.pink, true)}
      </div>
    </Panel>
  );
}

// A matchup and what it means: the chance to win it, and the chance of the
// prize after a win and after a loss.
function Match({ t, mine, rows, d = "0s" }) {
  const o = team(t.opp);
  return (
    <Panel color={t.code === mine ? V.green : null} d={d}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, auto) auto minmax(0, auto)", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <TeamTap id={t.id} style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <Logo t={t} size={32} />
          <span style={{ ...display("chip", { fontSize: 16, color: t.code === mine ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1, minWidth: 0 }}>{t.short}</span>
        </TeamTap>
        <span style={{ ...display("h3", { fontSize: 16, color: V.text }) }}>V</span>
        <TeamTap id={o.id} style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end", textAlign: "right", minWidth: 0 }}>
          <span style={{ ...display("chip", { fontSize: 16, color: V.text, letterSpacing: "0" }), lineHeight: 1.1, minWidth: 0 }}>{o.short}</span>
          <Logo t={o} size={32} />
        </TeamTap>
      </div>
      <Table rows={rows} />
    </Panel>
  );
}

const who = (currentUser) => DATA.teams.find(t => t.players.some(p => p.name === currentUser)) || null;
// Reader's team first, the rest as they were.
const mineFirst = (list, mine, key = x => x.code) => [...list.filter(x => key(x) === mine), ...list.filter(x => key(x) !== mine)];
const missing = t => t.players.filter(p => !p.picked).map(p => p.name);

/* ------------------------------------------------------------ deck 1: the title */

function titleCards(mine) {
  const codes = DATA.title.teams, three = codes.map(team);
  const byOdds = three.slice().sort((a, b) => b.title - a.title), fav = byOdds[0];
  const when = raceTimePT(DATA.round);
  // Which of the three was first after the most races; a tie for first on the
  // day counts for nobody.
  const ledMost = (DATA.rounds || []).length && three.every(t => t.run) ? three.map(t => ({ t,
    n: DATA.rounds.filter((_, i) => three.every(o => o === t || o.run[i] < t.run[i])).length })).sort((a, b) => b.n - a.n)[0] : null;
  const hands = three.map(t => t.players[0].order || []);
  const common = (hands[0] || []).filter(d => hands.every(h => h.includes(d)));
  const sameMates = three.every(t => t.players.every(p => p.order) && new Set([...t.players[0].order, ...t.players[1].order]).size === 5);
  const topOf = t => t.players[0].top;
  const rus = "George Russell", ver = "Max Verstappen", lin = "Arvid Lindblad", gas = "Pierre Gasly";
  const holds = n => three.filter(t => t.players.some(p => (p.order || []).includes(n))).map(t => t.short);
  const allGuess = three.flatMap(t => t.players.map(p => p.pit));
  const lowGuess = allGuess.every(g => g === allGuess[0]) ? allGuess[0] : null;
  const lines = three.map(t => t.line).filter(v => v != null).sort((a, b) => b - a);
  const under = v => DATA.stops.filter(s => s < v).length;
  const audi = DATA.drivers.filter(d => d.team === "Audi").sort((a, b) => a.grid - b.grid);
  const combo = k => {
    const w = codes.filter((c, i) => k[i] === "W").map(c => team(c).short), l = codes.filter((c, i) => k[i] === "L").map(c => team(c).short);
    if (k.includes("D")) return null;
    if (w.length === 3) return "All three win their matchups";
    if (l.length === 3) return "All three lose their matchups";
    return `${listed(w)} ${w.length > 1 ? "win" : "wins"}, ${listed(l)} ${l.length > 1 ? "lose" : "loses"}`;
  };
  const combos = DATA.title.combos.filter(c => combo(c.key)).slice(0, 3);
  const wins = three.slice().sort((a, b) => b.w - a.w);
  const verTwice = three.filter(t => topOf(t) === rus && team(t.opp).players.every(p => p.top === ver));

  return [
    { key: "intro", body: <>
      <Kicker>{DIV.championship}</Kicker>
      <Sign>Race for the Team Championship</Sign>
      <Trio codes={codes} values={three.map(t => t.pts)} mine={mine} size={72} fmt={v => `${v} pts`} />
      <Say>One race left, and three teams can still win the {DIV.championship}.</Say>
      <Say>Picks are locked, and qualifying was today.</Say>
      <div style={{ ...display("h3", { fontSize: 19, color: V.gold }), ...textGlow(V.gold, 0.6), textTransform: "uppercase" }}>{DATA.race}{when ? ` · ${when}` : ""}</div>
    </> },
    { key: "odds", body: <>
      <Sign>Who is most likely to win?</Sign>
      <Rows color={V.gold} items={byOdds.map(t => teamRow(t, mine, { v: t.title }))} />
      <Say>{fav.short} {fav.place === 1 ? "leads the table and has" : `is ${ordinal(fav.place)} in the table and has`} the best chance.</Say>
      <Say>These chances come from {DATA.sims.toLocaleString()} runs of tomorrow's race, drawn from the qualifying order, with every pick scored.</Say>
    </> },
    { key: "run", body: <>
      <Sign>Points after each race</Sign>
      <What>Championship points, second half of the season</What>
      <Lines teams={three.slice().sort((a, b) => a.place - b.place)} mine={mine} />
      {ledMost && <Say>{ledMost.t.short} was first of the three after {ledMost.n} of the {DATA.rounds.length} races.</Say>}
    </> },
    { key: "picks", body: <>
      <Sign>The picks</Sign>
      {three.map((t, i) => (
        <Panel key={t.code} color={t.code === mine ? V.green : null} d={`${i * 0.12}s`} pad="10px 10px">
          <TeamTap id={t.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Logo t={t} size={30} />
            <span style={{ ...display("h3", { fontSize: 19, color: t.code === mine ? V.green : V.text }), textTransform: "uppercase" }}>{t.short}</span>
          </TeamTap>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 4 }}>
            {(t.players[0].order || []).map(n => <DFace key={n} name={n} size={44} text={14} ring={common.includes(n) ? null : V.gold} />)}
          </div>
        </Panel>
      ))}
      <Say>All three teams have {listed(common.map(last))}. The other {WORDS[5 - common.length]} picks, ringed in gold, are where the teams differ.</Say>
      {sameMates && <Say>On each team, both players picked the same five drivers. The number under a driver is where he starts.</Say>}
    </> },
    { key: "top", body: <>
      <Sign>Russell or Verstappen?</Sign>
      <Split a={rus} b={ver} pa={DATA.title.rusAhead} pb={DATA.title.verAhead} codes={codes} mine={mine} />
      <Say>{listed(three.filter(t => topOf(t) === rus).map(t => t.short))} took Russell as the top pick. {listed(three.filter(t => topOf(t) === ver).map(t => t.short))} took Verstappen.</Say>
    </> },
    { key: "fifth", body: <>
      <Sign>Lindblad or Gasly?</Sign>
      <Split a={lin} b={gas} pa={DATA.title.linAhead} pb={DATA.title.gasAhead} codes={codes} mine={mine} />
      <Say>{listed(holds(lin))} {holds(lin).length > 1 ? "have" : "has"} Lindblad, who starts {ordinal(driver(lin).grid)}. {listed(holds(gas))} {holds(gas).length > 1 ? "have" : "has"} Gasly, who starts {ordinal(driver(gas).grid)}.</Say>
    </> },
    { key: "whatif", body: <>
      <Sign>What if?</Sign>
      <Say>Tap the driver who finishes ahead in each pair.</Say>
      <WhatIf mine={mine} />
    </>, scrolls: true },
    { key: "matchups", body: <>
      <Sign>The matchups</Sign>
      {mineFirst(three, mine).map((t, i) => { const j = codes.indexOf(t.code); return (
        <Match key={t.code} t={t} mine={mine} d={`${i * 0.12}s`} rows={[
          ["Chance to win the matchup", pct(t.pWin)],
          ["Chance of the title after a win", pct(DATA.title.ifWin[j].title), V.green],
          ["Chance of the title after a loss", pct(DATA.title.ifLose[j].title), V.pink],
        ]} />); })}
      {verTwice.length > 0 && <Say>{listed(verTwice.map(t => team(t.opp).short))} {verTwice.length > 1 ? "both have" : "has"} Verstappen twice. For {listed(verTwice.map(t => t.short))}, winning the matchup mostly comes down to Russell finishing ahead of Verstappen.</Say>}
      <Say>A matchup winner takes between 8 and 25 championship points. A loser takes 6 at most.</Say>
    </>, scrolls: true },
    { key: "pit", body: <>
      <Sign>The pit stops</Sign>
      {lowGuess != null && <Say>All six players guessed {lowGuess.toFixed(1)} seconds, the lowest guess on the dial. All three teams are on OVER, and a low guess pulls the line down.</Say>}
      <Panel>
        <StopStrip lines={three.map(t => ({ t, v: t.line }))} />
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {three.map(t => (
            <TeamTap key={t.code} id={t.id} style={{ display: "grid", gridTemplateColumns: "30px minmax(0, 1fr) auto auto", alignItems: "center", gap: 10 }}>
              <Logo t={t} size={30} />
              <span style={{ ...display("chip", { fontSize: 17, color: t.code === mine ? V.green : V.text, letterSpacing: "0.02em" }) }}>{t.short}</span>
              <span style={{ ...body("body", { fontSize: 16, color: V.text }) }}>line {t.line != null ? t.line.toFixed(2) : "?"}</span>
              <span style={{ ...numeric("stat", { fontSize: 22, color: V.text }), minWidth: 54, textAlign: "right" }}>{pct(t.pBox)}</span>
            </TeamTap>
          ))}
        </div>
        <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginTop: 8 }}>The number on the right is the chance of winning BOX BOX.</div>
      </Panel>
      <Say>The stop is {DATA.question}.{audi.length === 2 ? ` ${last(audi[0].name)} starts ${ordinal(audi[0].grid)} and ${last(audi[1].name)} starts ${ordinal(audi[1].grid)}.` : ""}</Say>
      {lines.length >= 2 && <Say>Of this season's {DATA.stops.length} timed stops, {under(lines[0])} were quicker than {lines[0].toFixed(2)} and {under(lines[1]) === 0 ? "none were" : `${under(lines[1])} were`} quicker than {lines[1].toFixed(2)}.</Say>}
      <Say>BOX BOX is worth 5 points to the winner and costs the loser 1.</Say>
    </>, scrolls: true },
    { key: "cheer", body: <>
      <Sign>Who to cheer for</Sign>
      <Say>A good race for these drivers moves each team's chance the most.</Say>
      {mineFirst(three, mine).map((t, i) => <Cheer key={t.code} t={t} list={DATA.title.cheer[codes.indexOf(t.code)]} mine={mine} d={`${i * 0.12}s`} />)}
    </>, scrolls: true },
    { key: "more", last: true, body: <>
      <Sign>How the title can fall</Sign>
      {combos.map((c, i) => (
        <Panel key={c.key} d={`${i * 0.12}s`}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
            <span style={{ ...display("h3", { fontSize: 18, color: V.text }), textTransform: "uppercase", lineHeight: 1.15 }}>{combo(c.key)}</span>
            <Big size={32} color={V.gold}>{pct(c.p)}</Big>
          </div>
          <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginBottom: 6 }}>Chance of the title then</div>
          <Trio codes={codes} values={c.title} mine={mine} size={28} />
        </Panel>
      ))}
      <Say>Teams level on points are split on wins. {wins.map(t => `${t.short} has ${t.w}`).join(", ").replace(/, ([^,]*)$/, " and $1")}.</Say>
    </>, scrolls: true },
  ];
}

// This season's stops on the dial, 1.5 to 4.5, with each team's line marked.
function StopStrip({ lines }) {
  const lo = 1.5, hi = 4.5, x = v => `${((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100}%`;
  const inside = DATA.stops.filter(s => s <= hi), slow = DATA.stops.length - inside.length;
  return (
    <div>
      <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginBottom: 14 }}>
        Each dot is a stop from this season, and the gold marks are the three lines.{slow ? ` ${slow} more stops took longer than ${hi.toFixed(1)}.` : ""}</div>
      <div style={{ position: "relative", height: 34, margin: "0 14px" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 16, height: 3, borderRadius: 2, background: V.bg4 }} />
        {inside.map((s, i) => <span key={i} className="fp-pop" style={{ "--d": `${0.2 + i * 0.03}s`, position: "absolute", left: x(s), top: 11, width: 12, height: 12, marginLeft: -6,
          borderRadius: "50%", background: V.blue, boxShadow: `0 0 8px ${V.blue}`, opacity: 0.9 }} />)}
        {lines.filter(l => l.v != null).map((l, i) => (
          <span key={l.t.code} style={{ position: "absolute", left: x(l.v), top: 2, width: 3, marginLeft: -1.5, height: 30, borderRadius: 2,
            background: V.gold, boxShadow: `0 0 8px ${V.gold}` }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", ...numeric("chip", { fontSize: 15, color: V.text }), margin: "4px 6px 0" }}>
        {[1.5, 2.5, 3.5, 4.5].map(v => <span key={v}>{v.toFixed(1)}</span>)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ deck 2: up and down */

function upDownCards(mine) {
  const champ = DATA.teams.filter(t => t.division === "championship").sort((a, b) => a.place - b.place);
  const second = DATA.teams.filter(t => t.division === "second").sort((a, b) => a.place - b.place);
  const open = t => t.stays > 0.005 && t.stays < 0.995;
  // What the table makes certain, whatever happens in the race.
  const wonSecond = second.filter(t => t.best === 1 && t.worst === 1);
  const upSure = second.filter(t => t.worst <= 4), downSure = champ.filter(t => t.best >= 9);
  const staySure = champ.filter(t => t.worst <= 7), secondStay = second.filter(t => t.best >= 6);
  const nearUp = second.filter(t => t.worst > 4 && t.stays >= 0.995), nearDown = champ.filter(t => t.best < 9 && t.stays <= 0.005);
  const upFight = second.filter(open), downFight = champ.filter(open);
  const upFav = upFight.slice().sort((a, b) => b.stays - a.stays)[0];
  const ninth = champ[8];
  const zone = (div, p) => (div === "second" ? (p <= 4 ? V.green : p === 5 ? V.gold : null) : (p >= 9 ? V.pink : p === 8 ? V.gold : null));
  const ladder = (rows, div) => (
    <div style={{ width: "100%" }}>
      <div style={{ ...display("chip", { fontSize: 16, color: V.text }), textTransform: "uppercase", textAlign: "left", marginBottom: 6 }}>{DIV[div]}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 3 }}>
        {rows.map((t, i) => {
          const c = zone(div, i + 1);
          return (
            <TeamTap key={t.code} id={t.id} style={{ display: "grid", justifyItems: "center", gap: 2 }}>
              <span className="fp-pop" style={{ "--d": `${0.2 + i * 0.04}s`, width: "100%", aspectRatio: "1", boxSizing: "border-box", borderRadius: 7, overflow: "hidden",
                display: "grid", placeItems: "center", background: V.bg, border: `2px solid ${c || V.border2}`,
                boxShadow: t.code === mine ? `0 0 0 2px ${V.text}, 0 0 12px ${V.text}` : c ? `0 0 8px ${c}aa` : "none" }}>
                {t.logo && <img src={t.logo} alt={t.short} style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
              </span>
              <span style={{ ...numeric("chip", { fontSize: 15, color: V.text }) }}>{i + 1}</span>
            </TeamTap>
          );
        })}
      </div>
    </div>
  );
  const key = (c, t) => <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...body("body", { fontSize: 16, color: V.text }) }}>
    <span style={{ width: 16, height: 16, boxSizing: "border-box", borderRadius: 4, border: `2px solid ${c}`, boxShadow: `0 0 8px ${c}`, flexShrink: 0 }} />{t}</span>;
  const group = (title, list, color, d) => list.length > 0 && (
    <Panel color={color} d={d} pad="10px 12px">
      <div style={{ ...display("h3", { fontSize: 18, color: color || V.text }), ...(color ? textGlow(color, 0.5) : {}), textTransform: "uppercase", marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", gap: "8px 14px", flexWrap: "wrap" }}>
        {list.map(t => (
          <TeamTap key={t.code} id={t.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Logo t={t} size={30} glow={t.code === mine ? V.green : null} />
            <span style={{ ...display("chip", { fontSize: 16, color: t.code === mine ? V.green : V.text, letterSpacing: "0.02em" }) }}>{t.short}</span>
          </TeamTap>
        ))}
      </div>
    </Panel>
  );
  const noPicks = list => { const n = [...new Set(list.flatMap(t => [...missing(t), ...missing(team(t.opp))]))]; return n.length
    ? <Say>{listed(n)} {n.length > 1 ? "have" : "has"} no picks in. These numbers give {n.length > 1 ? "each of them" : "that player"} a random hand from Fernolo.</Say> : null; };
  const eighth = champ.filter(t => t.dist[7] >= 0.05).sort((a, b) => b.dist[7] - a.dist[7]);
  const fifth = second.filter(t => t.dist[4] >= 0.05).sort((a, b) => b.dist[4] - a.dist[4]);
  const avgRows = (list, at, color) => {
    const all = [...eighth, ...fifth].map(t => t.avg), lo = Math.min(...all) - 4, hi = Math.max(...all);
    return list.map((t, i) => (
      <TeamTap key={t.code} id={t.id} style={{ display: "grid", gridTemplateColumns: "30px 108px minmax(0, 1fr) 58px", alignItems: "center", gap: 8 }}>
        <Logo t={t} size={28} />
        <span style={{ display: "grid", gap: 1 }}>
          <span style={{ ...display("chip", { fontSize: 16, color: t.code === mine ? V.green : V.text, letterSpacing: "0.02em" }), lineHeight: 1.1 }}>{t.short}</span>
          <span style={{ ...body("body", { fontSize: 15, color: V.text }) }}>{ordinal(at + 1)} {pct(t.dist[at])}</span>
        </span>
        <span style={{ height: 14, borderRadius: 7, background: V.bg3, overflow: "hidden" }}>
          <span className="fp-grow" style={{ "--d": `${i * 0.08}s`, display: "block", height: "100%", width: `${((t.avg - lo) / (hi - lo)) * 100}%`, borderRadius: 7, background: color, boxShadow: `0 0 10px ${color}` }} />
        </span>
        <span style={{ ...numeric("chip", { fontSize: 17, color: V.text }), textAlign: "right" }}>{t.avg.toFixed(2)}</span>
      </TeamTap>
    ));
  };
  const cheerTeams = mineFirst([...upFight, ...downFight].filter(t => missing(t).length === 0 && DATA.upCheer[t.code] && DATA.upCheer[t.code].some(x => Math.abs(x.lift) >= 0.05)), mine).slice(0, 5);

  return [
    { key: "intro", body: <>
      <Sign color={V.gold}>Promotion and Relegation</Sign>
      {ladder(champ, "championship")}
      {ladder(second, "second")}
      <div style={{ display: "grid", gap: 6, justifyItems: "start", width: "100%" }}>
        {key(V.green, "Top 4 go up")}{key(V.pink, "Bottom 4 go down")}{key(V.gold, "8th against 5th, on scoring average")}
      </div>
      <Say>One race left. Some places are decided, and some are still open.</Say>
    </> },
    { key: "decided", body: <>
      <Sign color={V.gold}>Already decided</Sign>
      {group("Won the Second Division, and promoted", wonSecond, V.green, "0s")}
      {group("Promoted", upSure.filter(t => !wonSecond.includes(t)), V.green, "0.08s")}
      {group("Relegated", downSure, V.pink, "0.16s")}
      {group("Staying in the Championship Division", staySure, null, "0.24s")}
      {group("Staying in the Second Division", secondStay, null, "0.32s")}
      {nearUp.length > 0 && <Say>{listed(nearUp.map(t => t.short))} can still finish 5th, so {nearUp.length > 1 ? "neither is" : "the team is not"} promoted yet. {nearUp.length > 1 ? "Each has" : "The team has"} a chance over 99%.</Say>}
      {nearDown.length > 0 && <Say>{listed(nearDown.map(t => t.short))} can still stay up. The chance of going down is over 99%.</Say>}
    </>, scrolls: true },
    { key: "uprun", body: <>
      <Kicker color={V.green}>{DIV.second}</Kicker>
      <Sign color={V.green}>Points after each race</Sign>
      <What>2nd to 6th. The top four go up.</What>
      <Lines teams={second.slice(1, 6)} mine={mine} />
      {second[3] && second[4] && <Say>{gapSay(second[3], second[4])}</Say>}
    </>, scrolls: true },
    { key: "up", body: <>
      <Kicker color={V.green}>{DIV.second}</Kicker>
      <Sign color={V.green}>Race for Promotion</Sign>
      <What>Chance of going up</What>
      <Rows color={V.green} cut={3} cutLabel="Promoted" items={second.slice(1, 8).map(t => teamRow(t, mine, { v: t.stays, txt: t.worst <= 4 ? "100%" : t.best >= 6 ? "0%" : null }))} />
      {upFav && <Say>{upFav.short} is {ordinal(upFav.place)} in the table and the most likely to take the last promotion place.</Say>}
    </>, scrolls: true },
    { key: "upgames", body: <>
      <Sign color={V.green}>The promotion matchups</Sign>
      {mineFirst(upFight.filter(t => t.stays >= 0.02), mine).map((t, i) => (
        <Match key={t.code} t={t} mine={mine} d={`${i * 0.12}s`} rows={[
          ["Chance to win the matchup", pct(t.pWin)],
          ["Chance of going up after a win", t.staysIfWin == null ? "<1%" : pct(t.staysIfWin), V.green],
          ["Chance of going up after a loss", t.staysIfLose == null ? "<1%" : pct(t.staysIfLose), V.pink],
        ]} />))}
      {noPicks(upFight.filter(t => t.stays >= 0.02))}
    </>, scrolls: true },
    { key: "downrun", body: <>
      <Kicker color={V.pink}>{DIV.championship}</Kicker>
      <Sign color={V.pink}>Points after each race</Sign>
      <What>5th to 9th. The bottom four go down.</What>
      <Lines teams={champ.slice(4, 9)} mine={mine} />
      {champ[7] && champ[8] && <Say>{gapSay(champ[7], champ[8])}</Say>}
    </>, scrolls: true },
    { key: "down", body: <>
      <Kicker color={V.pink}>{DIV.championship}</Kicker>
      <Sign color={V.pink}>Race to Avoid Relegation</Sign>
      <What>Chance of going down</What>
      <Rows color={V.pink} cut={4} cutLabel="Relegated" items={champ.slice(4).map(t => teamRow(t, mine, { v: 1 - t.stays, txt: t.best >= 9 ? "100%" : t.worst <= 7 ? "0%" : null }))} />
      {ninth && open(ninth) && <Say>{ninth.short} is 9th and has to pass one of the teams above to stay up.</Say>}
    </>, scrolls: true },
    { key: "downgames", body: <>
      <Sign color={V.pink}>The relegation matchups</Sign>
      {mineFirst(downFight.filter(t => 1 - t.stays >= 0.01), mine).sort((a, b) => a.stays - b.stays).map((t, i) => (
        <Match key={t.code} t={t} mine={mine} d={`${i * 0.12}s`} rows={[
          ["Chance to win the matchup", pct(t.pWin)],
          ["Chance of going down after a win", t.staysIfWin == null ? "<1%" : pct(1 - t.staysIfWin), V.green],
          ["Chance of going down after a loss", t.staysIfLose == null ? "<1%" : pct(1 - t.staysIfLose), V.pink],
        ]} />))}
      {noPicks(downFight.filter(t => 1 - t.stays >= 0.01))}
    </>, scrolls: true },
    { key: "swap", body: <>
      <Sign color={V.gold}>8th against 5th</Sign>
      <Say>5th in the Second Division takes 8th's place in the Championship Division if its second-half scoring average is the higher of the two.</Say>
      <Big color={V.gold} size={64}>{pct(DATA.swap)}</Big>
      <Say>Chance that 5th goes up in 8th's place</Say>
      <Panel>
        <div style={{ ...display("chip", { fontSize: 16, color: V.pink }), textTransform: "uppercase", marginBottom: 8 }}>Likely to finish 8th in the Championship</div>
        <div style={{ display: "grid", gap: 8 }}>{avgRows(eighth, 7, V.pink)}</div>
        <div style={{ ...display("chip", { fontSize: 16, color: V.green }), textTransform: "uppercase", margin: "14px 0 8px" }}>Likely to finish 5th in the Second Division</div>
        <div style={{ display: "grid", gap: 8 }}>{avgRows(fifth, 4, V.green)}</div>
        <div style={{ ...body("body", { fontSize: 16, color: V.text }), marginTop: 10 }}>The bar and the number on the right are the second-half scoring average now.</div>
      </Panel>
    </>, scrolls: true },
    { key: "cheer", last: true, body: <>
      <Sign color={V.gold}>Who to cheer for</Sign>
      <Say>A good race for these drivers moves each team's chance the most.</Say>
      {cheerTeams.map((t, i) => <Cheer key={t.code} t={t} list={DATA.upCheer[t.code]} mine={mine} d={`${i * 0.1}s`} />)}
    </>, scrolls: true },
  ];
}

/* ------------------------------------------------------------ deck 3: Harold */

function haroldCards(currentUser) {
  const h = DATA.harold, first = h.name.split(" ")[0], wk = h.season.weeks;
  const lead = h.chasers[0] ? h.chasers[0].behind : 0;
  const same = h.chasers.filter(c => c.same === 5);
  const worst = wk.reduce((a, w) => (w.tablePlace > a.tablePlace ? w : a), wk[0]);
  // The round he went first and stayed there.
  let took = wk.length - 1; while (took > 0 && wk[took - 1].tablePlace === 1) took--;
  const tookWk = wk[took].tablePlace === 1 ? wk[took] : null;
  const won = wk.filter(w => w.place === 1), topTen = wk.filter(w => w.place != null && w.place <= 10).length;
  const above = wk.filter(w => w.score > w.avg).length;
  const since = tookWk ? wk.slice(took) : [];
  const bestCat = h.season.cats.slice().sort((a, b) => a.rank - b.rank || (b.pts - b.avg) - (a.pts - a.avg))[0];
  const before = h.career.filter(s => !s.live), bestBefore = before.length ? Math.min(...before.map(s => s.place)) : null;
  const me = n => n === currentUser;

  // The table place after every round, drawn as a line: 1st at the top.
  const W = 320, H = 200, maxP = Math.max(...wk.map(w => w.tablePlace), 12);
  const px = i => 14 + (i / (wk.length - 1)) * (W - 28), py = p => 14 + ((p - 1) / (maxP - 1)) * (H - 76);
  const path = wk.map((w, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(w.tablePlace).toFixed(1)}`).join(" ");
  const mark = (x, y, text, anchor = "middle") => (
    <text x={x} y={y} textAnchor={anchor} fill={V.text}
      style={{ fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 15 }}>{text}</text>
  );
  const maxD = Math.max(...wk.map(w => Math.abs(w.score - w.avg)), 1);
  const maxGap = Math.max(...since.map(w => w.gap), 1);

  return [
    { key: "intro", body: <>
      <Kicker color={V.gold}>Player Championship</Kicker>
      <Sign color={V.gold}>How {first} won</Sign>
      <PlayerTap name={h.name} block style={{ display: "grid", justifyItems: "center", gap: 8 }}>
        <span className="fp-pop"><Face src={h.photo} name={h.name} size={148} ring={V.gold} glow /></span>
        <span style={{ ...display("h1", { fontSize: 30, color: V.text }), lineHeight: 1.05 }}>{h.name}</span>
      </PlayerTap>
      <Say>{h.name} is the {new Date(DATA.built).getFullYear()} champion.</Say>
      <Say>{first} leads by {lead} points with one race left, and nobody can make up that many tomorrow.</Say>
    </> },
    { key: "math", body: <>
      <Sign color={V.gold}>Why nobody can catch {first}</Sign>
      <Panel>
        <div style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr) 62px 72px", alignItems: "center", gap: "10px 8px" }}>
          <span /><span />
          <span style={{ ...display("chip", { fontSize: 15, color: V.text }), textTransform: "uppercase", textAlign: "right", lineHeight: 1.1 }}>Points behind</span>
          <span style={{ ...display("chip", { fontSize: 15, color: V.text }), textTransform: "uppercase", textAlign: "right", lineHeight: 1.1 }}>Most they can gain</span>
          {h.chasers.slice(0, 5).map(c => [
            <PlayerTap key={`${c.name}f`} name={c.name}><Face src={c.photo} name={c.name} size={34} ring={me(c.name) ? V.green : V.border2} /></PlayerTap>,
            <span key={`${c.name}n`} style={{ ...display("chip", { fontSize: 17, color: me(c.name) ? V.green : V.text, letterSpacing: "0.02em" }), lineHeight: 1.1 }}>{c.name}</span>,
            <span key={`${c.name}b`} style={{ ...numeric("stat", { fontSize: 24, color: V.text }), textAlign: "right" }}>{c.behind}</span>,
            <span key={`${c.name}g`} style={{ ...numeric("stat", { fontSize: 24, color: V.pink }), textAlign: "right" }}>{c.maxGain}</span>,
          ])}
        </div>
      </Panel>
      {same.length > 0 && <Say>{listed(same.map(c => last(c.name)))} picked the same five drivers as {first}. The most {same.length > 1 ? "any of them" : "that player"} can gain is {same[0].maxGain} points: the order bonus, the best finish bonus, the Needle and the weekly top 10.</Say>}
      {h.tomorrow.order && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 4, width: "100%" }}>
          {h.tomorrow.order.map(n => <DFace key={n} name={n} size={44} text={14} />)}
        </div>
      )}
    </>, scrolls: true },
    { key: "climb", body: <>
      <Sign color={V.gold}>{ordinal(worst.tablePlace)} to 1st</Sign>
      <What>{first}'s place in the standings after each race</What>
      <Climb wk={wk} W={W} H={H} px={px} py={py} path={path} labels={<>{mark(Math.max(60, px(wk.indexOf(worst))), py(worst.tablePlace) + 22, `${ordinal(worst.tablePlace)} after ${place(worst.name)}`)}{tookWk && mark(W - 10, py(1) + 26, `1st after ${place(tookWk.name)}`, "end")}</>} />
      <Say>{first} was {ordinal(worst.tablePlace)} after {place(worst.name)}, race {worst.round}.{tookWk ? ` ${first} took first place after ${place(tookWk.name)}, race ${tookWk.round}, and has been first ever since.` : ""}</Say>
    </> },
    { key: "weeks", body: <>
      <Sign color={V.gold}>Week by week</Sign>
      <What>{first}'s score against the league average</What>
      <WeekBars wk={wk} maxD={maxD} />
      <Say>{first} beat the league average in {above} of {wk.length} weeks.</Say>
      <Say>{first} finished in the week's top ten {topTen} times{won.length > 0 ? ` and won ${won.length === 1 ? "once" : won.length === 2 ? "twice" : `${won.length} times`}: ${listed(won.map(w => place(w.name)))}` : ""}.</Say>
    </> },
    { key: "lead", body: <>
      <Sign color={V.gold}>The lead</Sign>
      <What>Points ahead of second place after each race</What>
      <LeadBars since={since} maxGap={maxGap} />
      {since.length > 1 && <Say>The lead was {since[0].gap} {since[0].gap === 1 ? "point" : "points"} after {place(since[0].name)}. After {place(since[since.length - 1].name)}, the lead is {since[since.length - 1].gap}.</Say>}
    </> },
    { key: "points", body: <>
      <Sign color={V.gold}>Where the points came from</Sign>
      <Panel>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 60px 76px 54px", alignItems: "end", gap: "9px 10px" }}>
          <span />
          {[first, "League average", "Rank"].map(t => <span key={t} style={{ ...display("chip", { fontSize: 15, color: V.text }), textTransform: "uppercase", textAlign: "right", lineHeight: 1.1 }}>{t}</span>)}
          {h.season.cats.map(c => [
            <span key={`${c.key}l`} style={{ ...display("chip", { fontSize: 17, color: V.text, letterSpacing: "0.02em" }) }}>{c.label}</span>,
            <span key={`${c.key}p`} style={{ ...numeric("stat", { fontSize: 22, color: V.gold }), textAlign: "right" }}>{c.pts}</span>,
            <span key={`${c.key}a`} style={{ ...numeric("stat", { fontSize: 22, color: V.text }), textAlign: "right" }}>{Math.round(c.avg)}</span>,
            <span key={`${c.key}r`} style={{ ...numeric("stat", { fontSize: 22, color: c.rank <= 3 ? V.green : V.text }), textAlign: "right" }}>{ordinal(c.rank)}</span>,
          ])}
        </div>
      </Panel>
      {bestCat && <Say>{bestCat.label === "Weekly top 10" ? "The weekly top 10 bonus" : bestCat.label} gave {first} {bestCat.pts} points{bestCat.rank === 1 ? ", the most in the league" : ""}. The league average is {Math.round(bestCat.avg)}.</Say>}
    </> },
    { key: "picks", body: <>
      <Sign color={V.gold}>{first}'s picks</Sign>
      <What>Top picks, and how many weeks</What>
      <Panel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px 4px" }}>
          {h.season.tops.slice(0, 4).map(t => <DFace key={t.driver} name={t.driver} size={50} grid={false} count={t.n} />)}
        </div>
      </Panel>
      <What>Midfield picks, and how many weeks</What>
      <Panel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px 4px" }}>
          {h.season.mids.slice(0, 4).map(t => <DFace key={t.driver} name={t.driver} size={50} grid={false} count={t.n} />)}
        </div>
      </Panel>
      {h.season.autos === 0 && <Say>{first} made the picks in all {wk.length} weeks. Fernolo never picked for {first}.</Say>}
      <Say>{first} got the best finish bonus {h.season.bestHits} times. The league average is {h.season.leagueBestHits}.</Say>
    </>, scrolls: true },
    { key: "team", body: <>
      <Sign color={V.gold}>{h.team.name}</Sign>
      <TeamTap id={h.team.code} style={{ display: "grid", justifyItems: "center" }}>
        <span className="fp-pop"><Logo t={h.team} size={120} glow={V.gold} /></span>
      </TeamTap>
      <div style={{ display: "flex", gap: 26, justifyContent: "center" }}>
        {[{ name: h.name, photo: h.photo }, h.team.mate].map(p => (
          <PlayerTap key={p.name} name={p.name} style={{ display: "grid", justifyItems: "center", gap: 4 }}>
            <Face src={p.photo} name={p.name} size={72} ring={V.gold} />
            <span style={{ ...display("chip", { fontSize: 17, color: V.text, letterSpacing: "0.02em" }) }}>{p.name}</span>
          </PlayerTap>
        ))}
      </div>
      <Say>{first} and {h.team.mate.name} won the {DIV[h.team.division]} with {h.team.pts} points, {h.team.lead} ahead of second place.</Say>
      {h.team.division === "second" && <Say>{h.team.name} goes up to the {DIV.championship}.</Say>}
    </> },
    { key: "before", last: true, body: <>
      <Sign color={V.gold}>Before this year</Sign>
      <Panel>
        <div style={{ display: "grid", gap: 10 }}>
          {h.career.map((s, i) => (
            <div key={s.year} className="fp-rise" style={{ "--d": `${i * 0.12}s`, display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <span style={{ ...numeric("stat", { fontSize: 26, color: V.text }) }}>{s.year}</span>
              <span style={{ ...numeric("hero", { fontSize: s.live ? 44 : 30, color: s.live ? V.gold : V.text }), ...(s.live ? textGlow(V.gold, 0.8) : {}) }}>{ordinal(s.place)}</span>
            </div>
          ))}
        </div>
      </Panel>
      {bestBefore != null && <Say>{first}'s best finish in {WORDS[before.length] || before.length} seasons before this one was {ordinal(bestBefore)}.</Say>}
    </> },
  ];
}

/* ------------------------------------------------------------ the shell */

const DECKS = [
  { key: "title", name: "Race for the Team Championship", color: V.pink },
  { key: "updown", name: "Promotion and Relegation", color: V.gold },
  { key: "harold", name: `How ${DATA.harold.name.split(" ")[0]} Won`, color: V.gold },
];
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&family=DM+Sans:wght@400;500;600;700&display=swap');`;
const pill = (fill, color = V.blue) => ({ ...display("h3", { fontSize: 17, color: fill ? V.bg : color }), background: fill ? color : "transparent",
  border: `1.5px solid ${color}`, borderRadius: 999, padding: "13px 20px", cursor: "pointer", width: "100%", maxWidth: 340, minHeight: 48,
  boxShadow: fill ? `0 0 18px ${color}77` : "none", textTransform: "uppercase" });

export default function FinalPreview({ currentUser, initialDeck = null, initialCard = 0, onExit }) {
  const [deck, setDeck] = useState(DECKS.some(d => d.key === initialDeck) ? initialDeck : null);
  const [i, setI] = useState(initialCard);
  useEffect(() => { window.scrollTo(0, 0); }, [deck, i]);
  const mine = (who(currentUser) || {}).code || null;
  const open = k => { setI(0); setDeck(k); };

  const shell = kids => (
    <div style={{ background: V.bg, minHeight: "100dvh", position: "relative", overflowX: "hidden" }}>
      <style>{`
        ${FONTS}
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: ${V.bg}; overflow-x: hidden; }
        html { overflow-x: hidden; }
        .f5card > * { max-width: 100% !important; flex-shrink: 0 !important; position: relative; }
        @keyframes v-enter { from { opacity: 0; transform: translateY(15px); } to { opacity: 1; transform: none; } }
        .f5card > * { animation: v-enter 400ms cubic-bezier(.2,.85,.3,1) both; }
        .f5card > *:nth-child(2) { animation-delay: 70ms; }
        .f5card > *:nth-child(3) { animation-delay: 140ms; }
        .f5card > *:nth-child(n+4) { animation-delay: 210ms; }
        @media (prefers-reduced-motion: reduce) { .f5card > * { animation: none !important; } }
        ${VEGAS_CSS}${CSS}
      `}</style>
      {kids}
    </div>
  );

  // The chooser: the three decks as three boxes.
  if (!deck) {
    const three = DATA.title.teams.map(team);
    const fight = DATA.teams.filter(t => t.stays > 0.02 && t.stays < 0.98).sort((a, b) => Math.abs(a.stays - 0.5) - Math.abs(b.stays - 0.5)).slice(0, 4);
    const art = {
      title: <div style={{ display: "flex", gap: 8 }}>{three.map(t => <Logo key={t.code} t={t} size={46} />)}</div>,
      updown: <div style={{ display: "flex", gap: 8 }}>{fight.map(t => <Logo key={t.code} t={t} size={40} />)}</div>,
      harold: <Face src={DATA.harold.photo} name={DATA.harold.name} size={64} ring={V.gold} glow />,
    };
    const line = {
      title: `${listed(three.map(t => t.short))}: who is most likely to win, and how`,
      updown: "Who goes up, who goes down, and who is still fighting",
      harold: `The ${new Date(DATA.built).getFullYear()} player championship, and the season behind it`,
    };
    return shell(
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "26px 16px 40px", display: "grid", gap: 14, justifyItems: "center", textAlign: "center" }}>
        <Kicker color={V.gold}>{DATA.race}{raceTimePT(DATA.round) ? ` · ${raceTimePT(DATA.round)}` : ""}</Kicker>
        <Sign color={V.blue} size={30}>The last race</Sign>
        <Say>Three previews. Choose one.</Say>
        {DECKS.map((d, k) => (
          <button key={d.key} onClick={() => open(d.key)} className="fp-rise v-follow" data-ring={d.color} style={{ "--d": `${k * 0.1}s`, "--fc": d.color, width: "100%", cursor: "pointer",
            display: "grid", justifyItems: "center", gap: 10, padding: "18px 14px", borderRadius: 18, background: V.bg2, ...edgeGlow(d.color, 0.8) }}>
            {art[d.key]}
            <span style={{ ...display("h2", { fontSize: 23, color: d.color }), ...textGlow(d.color, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{d.name}</span>
            <span style={{ ...body("body", { fontSize: 17, color: V.text, lineHeight: 1.3 }) }}>{line[d.key]}</span>
          </button>
        ))}
        {onExit && <button onClick={onExit} style={pill(false)}>Back to home</button>}
      </div>
    );
  }

  const cards = deck === "title" ? titleCards(mine) : deck === "updown" ? upDownCards(mine) : haroldCards(currentUser);
  const at = Math.min(cards.length - 1, Math.max(0, i)), cur = cards[at];
  const others = DECKS.filter(d => d.key !== deck);
  return shell(<>
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 30, display: "flex", gap: 4, padding: "14px 16px 10px",
      background: `linear-gradient(${V.bg} 60%, transparent)` }}>
      {cards.map((c, ci) => (
        <div key={c.key} style={{ flex: 1, height: 3, borderRadius: 2, background: V.bg4, overflow: "hidden" }}>
          <div style={{ height: "100%", width: ci <= at ? "100%" : "0%", borderRadius: 2, background: V.blue,
            boxShadow: ci === at ? `0 0 8px ${V.blue}` : "none", transition: "width 420ms cubic-bezier(.2,.85,.3,1)" }} />
        </div>
      ))}
    </div>
    {at > 0 && (
      <button onClick={() => setI(at - 1)} aria-label="Back" style={{ position: "fixed", top: 20, left: 6, zIndex: 31, background: "transparent",
        border: "none", cursor: "pointer", padding: "10px 14px", lineHeight: 0, minWidth: 44, minHeight: 44 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <polyline points="15,4 7,12 15,20" fill="none" stroke={V.text} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    )}
    <button onClick={() => setDeck(null)} style={{ position: "fixed", top: 24, right: 12, zIndex: 31, ...display("chip", { fontSize: 15, color: V.text }),
      background: V.bg2, border: `1.5px solid ${V.border2}`, borderRadius: 999, cursor: "pointer", padding: "6px 14px", minHeight: 36, textTransform: "uppercase" }}>Close</button>
    <DeckCard dep={`final-${deck}-${at}-${currentUser}`} bottom={0} scrolls={Boolean(cur.scrolls)}>
      {cur.body}
      {cur.last && <>
        {others.map(d => <button key={d.key} onClick={() => open(d.key)} style={pill(false, d.color)}>{d.name}</button>)}
        {onExit && <button onClick={onExit} style={pill(true)}>Back to home</button>}
      </>}
    </DeckCard>
    {!cur.last && (
      <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 30, display: "flex", justifyContent: "center",
        padding: "16px 16px 26px", background: `linear-gradient(transparent, ${V.bg} 46%)`, pointerEvents: "none" }}>
        <button onClick={() => setI(at + 1)} style={{ ...display("h3", { color: V.bg }), background: V.blue, border: "none", pointerEvents: "auto",
          borderRadius: 999, padding: "13px 28px", cursor: "pointer", boxShadow: `0 0 18px ${V.blue}77`, minHeight: 48 }}>NEXT</button>
      </div>
    )}
  </>);
}
