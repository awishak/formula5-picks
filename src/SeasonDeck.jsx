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
import { useEffect, useMemo, useRef, useState } from "react";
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
@media (prefers-reduced-motion: reduce) { .sd-step { opacity: 1; animation: none !important; } }
`;
// The ways a big number can arrive, handed out in turn down the deck so no
// two cards in a row reveal the same way (Andrew, 2026-12-08: "add some
// variety to the animations"). Counting up only suits a whole number or a
// place, so anything else that draws it drops in.
const ANIMS = ["slam", "count", "drop", "flip", "ignite", "slide"];
const STEP = 0.65;
function Plot({ steps, anim = "slam" }) {
  const ref = useRef(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setRun(1); return undefined; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setRun(r => r || 1); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const list = steps.filter(Boolean);
  return (
    <div ref={ref} key={run} className={run ? "sd-go" : undefined} onClick={() => setRun(r => r + 1)} style={{ ...card({ padding: "22px 14px 20px" }),
      display: "grid", justifyItems: "center", gap: 10, textAlign: "center", cursor: "pointer", overflow: "hidden" }}>
      {list.map((st, i) => {
        const m = st.big && anim === "count" ? /^(P?)(\d+)$/.exec(String(st.v)) : null;
        const kind = st.note ? "note" : st.pop ? "pop" : !st.big ? "" : anim === "count" && !m ? "drop" : anim;
        return (
          <div key={i} className={`sd-step${kind ? ` sd-${kind}` : ""}`} style={{ "--d": `${i * STEP}s`, width: st.wide ? "100%" : undefined, textAlign: st.wide ? "left" : "center" }}>
            {m && run ? st.draw(<Count key={run} to={Number(m[2])} dur={1100} delay={i * STEP * 1000} format={v => `${m[1]}${v}`} />) : st.el}
          </div>
        );
      })}
    </div>
  );
}
// The three kinds of step: a line in regular letters, the big number, a graphic.
const say = t => ({ el: <div style={{ ...body("body", { fontSize: 19, color: V.text, lineHeight: 1.3 }) }}>{t}</div> });
const big = (v, c = V.green, fs = 84) => {
  const draw = kids => <div style={{ ...numeric("hero", { fontSize: fs, color: c }), ...textGlow(c, 0.8), lineHeight: 1 }}>{kids}</div>;
  return { big: true, v, draw, el: draw(v) };
};
const sign = (t, c = V.gold) => ({ big: true, el: <div style={{ ...display("h1", { fontSize: 30 }), ...textGlow(c, 0.8), textTransform: "uppercase", lineHeight: 1.1 }}>{t}</div> });
const show = el => ({ el });
const wide = el => ({ wide: true, el });
const tiles = kids => <div style={{ display: "flex", gap: 8 }}>{kids}</div>;
const plural = (n, one, many) => (n === 1 ? one : many);

// Champ points after each race, one line a team in the division, the reader's lit.
function PointsLines({ rows, mineId }) {
  const series = rows.map(r => {
    let sum = 0;
    return { id: r.id, pts: r.weeks.slice().sort((a, b) => a.round - b.round).map(w => (sum += w.teamPts || 0)) };
  });
  const n = Math.max(...series.map(s => s.pts.length), 2), top = Math.max(...series.map(s => s.pts[s.pts.length - 1] || 0), 1);
  const W = 320, H = 170, x = i => 8 + (i / (n - 1)) * (W - 16), y = v => H - 8 - (v / top) * (H - 16);
  const path = s => s.pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const mine = series.find(s => s.id === mineId);
  return (
    <div style={{ ...card({ padding: "10px 10px" }) }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }}>
        {series.filter(s => s.id !== mineId).map(s => <path key={s.id} d={path(s)} fill="none" stroke={V.border2} strokeWidth="2" />)}
        {mine && <path d={path(mine)} fill="none" stroke={V.green} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 6px ${V.green})` }} />}
      </svg>
    </div>
  );
}

const SVG_NUM = { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 15 };

// Champ points after each race, one line a team. `lit` teams are drawn in
// their colour and named under the chart with their final points; the rest of
// the division is drawn behind them.
function RaceLines({ teams, rounds, lit }) {
  const W = 320, H = 200, L = 36, R = 10, T = 10, B = 26, n = rounds.length;
  const top = Math.ceil(Math.max(...teams.map(t => t.run[n - 1]), 25) / 50) * 50;
  const px = i => L + (i / n) * (W - L - R), py = v => T + (1 - v / top) * (H - T - B);
  const d = t => [`M${px(0)} ${py(0)}`, ...t.run.map((v, i) => `L${px(i + 1).toFixed(1)} ${py(v).toFixed(1)}`)].join(" ");
  const colorOf = id => (lit.find(x => x.id === id) || {}).color;
  const ticks = []; for (let v = 0; v <= top; v += 50) ticks.push(v);
  return (
    <div style={{ ...card({ padding: "12px 10px 10px" }) }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%" }} role="img" aria-label="Champ points after each race">
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke={V.bg4} strokeWidth="1" />
            <text x={L - 6} y={py(v) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>{v}</text>
          </g>
        ))}
        {teams.filter(t => !colorOf(t.id)).map(t => <path key={t.id} d={d(t)} fill="none" stroke={V.border2} strokeWidth="1.5" />)}
        {lit.map((x, i) => { const t = teams.find(q => q.id === x.id); return t && (
          <g key={t.id}>
            <path className="sd-line" pathLength="1" d={d(t)} fill="none" stroke={x.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
              style={{ "--i": `${i * 0.35}s`, filter: `drop-shadow(0 0 4px ${x.color})` }} />
            <circle cx={px(n)} cy={py(t.run[n - 1])} r="4.5" fill={x.color} />
          </g>
        ); })}
        <text x={px(1)} y={H - 4} textAnchor="middle" fill={V.text} style={SVG_NUM}>Race {rounds[0]}</text>
        <text x={W - R} y={H - 4} textAnchor="end" fill={V.text} style={SVG_NUM}>Race {rounds[n - 1]}</text>
      </svg>
      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
        {lit.map(x => { const t = teams.find(q => q.id === x.id); return t && (
          <div key={t.id} style={{ display: "grid", gridTemplateColumns: "22px 26px minmax(0, 1fr) auto", alignItems: "center", gap: 8, textAlign: "left" }}>
            <span style={{ height: 5, borderRadius: 3, background: x.color, boxShadow: `0 0 8px ${x.color}` }} />
            <Logo src={t.logo} name={t.name} size={26} />
            <span style={{ ...display("chip", { fontSize: 17, color: x.color === V.green ? V.green : V.text, letterSpacing: "0" }), lineHeight: 1.1 }}>{t.short}</span>
            <span style={{ ...numeric("stat", { fontSize: 20, color: V.text }) }}>{t.run[n - 1]} pts</span>
          </div>
        ); })}
      </div>
    </div>
  );
}

// A place after each race, drawn as a line with 1st at the top.
function PlaceLine({ places, rounds, max, color = V.gold }) {
  const W = 320, H = 190, L = 44, R = 12, T = 14, B = 28, n = rounds.length;
  const px = i => L + (i / (n - 1)) * (W - L - R), py = p => T + ((p - 1) / (max - 1)) * (H - T - B);
  const d = places.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(p).toFixed(1)}`).join(" ");
  return (
    <div style={{ ...card({ padding: "12px 10px 8px" }) }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%", overflow: "visible" }} role="img" aria-label="Place after each race">
        <line x1={L} x2={W - R} y1={py(1)} y2={py(1)} stroke={V.border2} strokeDasharray="3 5" />
        <text x={L - 8} y={py(1) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>1st</text>
        <text x={L - 8} y={py(max) + 5} textAnchor="end" fill={V.text} style={SVG_NUM}>{ordinal(max)}</text>
        <path className="sd-line" pathLength="1" d={d} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        {places.map((p, i) => <circle key={rounds[i]} cx={px(i)} cy={py(p)} r={p === 1 ? 4 : 3} fill={p === 1 ? color : V.bg} stroke={color} strokeWidth="2" />)}
        <text x={L} y={H - 4} textAnchor="middle" fill={V.text} style={SVG_NUM}>Race {rounds[0]}</text>
        <text x={W - R} y={H - 4} textAnchor="end" fill={V.text} style={SVG_NUM}>Race {rounds[n - 1]}</text>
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
  const { playerRows, divisions, season, roundOf, titleRace, champRun } = ctx;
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
    if (c.say) steps.splice(at < 0 ? steps.length : at, 0, note(c.say));
    cards.push({ ...c, body: <Plot steps={steps} anim={ANIMS[cards.length % ANIMS.length]} /> });
  };
  // The Bot is "the Bot" in a sentence, never "Formula5".
  const mateFirst = mate ? (REL[mate.name] && REL[mate.name].kind === "bot" ? "the Bot" : firstOf(mate.name)) : "";
  const MateFirst = mateFirst.charAt(0).toUpperCase() + mateFirst.slice(1);
  const p12 = playerRows[11], p13 = playerRows[12], second = playerRows[1];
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
    wide(tiles(<><Tile k="Points" v={me.pts} /><Tile k="Points a race" v={me.avg.toFixed(1)} /></>)),
  ] });
  if (duel) {
    const gap = me.pts - mate.pts;
    add({ id: "you-teammate", say: iAmMate ? (gap > 0 ? "You beat me this year. I won't forget that." : gap === 0 ? "You and I finished dead even. I'm calling that a win for me." : "I carried you this year. You're welcome.")
        : gap >= 50 ? one("m1", [`You carried ${mateFirst} this year. I hope ${mateFirst} bought you dinner.`, `You did most of the work on this team. ${MateFirst} should send you a thank you card.`])
        : gap > 0 ? one("m2", [`You beat ${mateFirst}, but not by much. I'd keep an eye on ${mateFirst} next year.`, `You finished ahead of ${mateFirst}. I wouldn't let ${mateFirst} forget that.`])
        : gap === 0 ? "You two finished dead even. I don't know how you managed that."
        : gap > -50 ? one("m3", [`${MateFirst} got you this year, but barely. You can get ${mateFirst} back next season.`, `${MateFirst} finished ahead of you. I'd expect to hear about that from ${mateFirst} for a while.`])
        : one("m4", [`${MateFirst} carried you this year. You owe ${mateFirst} a thank you, and maybe dinner.`, `${MateFirst} did most of the work on this team. I'd be very nice to ${mateFirst} this offseason.`]), group: "You", name: "You against your teammate", who: "Every player", gets: true, rec: "all", steps: [
      say(gap > 0 ? `You finished ahead of ${mateFirst} by` : gap < 0 ? `You finished behind ${mateFirst} by` : `You and ${mateFirst} finished`),
      gap === 0 ? sign("Level", V.blue) : big(Math.abs(gap), gap > 0 ? V.green : V.pink),
      gap === 0 ? null : say(plural(Math.abs(gap), "point", "points")),
      wide(<Duel a={duel.a} b={duel.b} team={team} pA={null} rounds={duel.rounds} mine={me.name} big />),
    ] });
  }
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
    add({ id: "team-next", say: goesUp ? "You're going up. Enjoy this, because you earned the move."
        : goesDown ? "You're going down. I want to see you come back up."
        : myDiv === "championship" ? "You're staying in the Championship Division. I'll take staying up over the alternative."
        : "You're staying in the Second Division. Promotion is there for you next year.", group: "Your team", name: "Promoted or relegated, and the division your team starts next season in", who: "Every player", gets: true, rec: "all", steps: [
      pic(team, 96, goesUp ? V.green : null),
      goesUp ? say("Your team is promoted.") : goesDown ? say("Your team is relegated.") : null,
      goesUp ? show(<PromotedTag size={15} />) : goesDown ? show(<RelegatedTag size={15} />) : null,
      say("Your team will start next season in the"),
      sign(DIV[nextDiv], nextDiv === "championship" ? V.gold : V.blue),
      say("*Teams pending"),
    ] });
    const nearLine = (myDiv === "championship" && (ti <= 1 || (ti >= 6 && ti <= 9))) || (myDiv === "second" && ti >= 2 && ti <= 5);
    add({ id: "team-line", say: one("l1", ["Those are your team's championship points. You two fought for every one of them.", "Your team earned those points one matchup at a time."]), group: "Your team", name: "Your team's champ points after each race", who: "Teams that finished next to a line: the title, promotion or relegation", gets: nearLine, rec: "relevant", steps: [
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
  add({ id: "champ-driver", say: place === 1 ? "You're the World Driver Champion. Go watch your video again." : `Give ${firstOf(champ.name)} a hand. ${firstOf(champ.name)} was the best in the league this year.`, group: "Champs", name: "World Driver Champion, with Watch the celebration video", who: "Every player", gets: true, rec: "all", steps: [
    say(place === 1 ? "You are the World Driver Champion." : "The World Driver Champion is"),
    { pop: true, el: <Face src={champ.photo} name={champ.name} size={132} ring={V.gold} glow /> },
    sign(champ.name),
    show(<FoilTag size={14}>World Driver Champion</FoilTag>),
    wide(tiles(<><Tile k="Points" v={champ.pts} color={V.gold} /><Tile k="Wins" v={champ.p1} /><Tile k="Podiums" v={champ.p1 + champ.p2 + champ.p3} /></>)),
    wide(
      <button onClick={e => { e.stopPropagation(); openChampion(); }} className="v-follow" data-ring={V.gold} style={{ "--fc": V.gold, width: "100%", cursor: "pointer", padding: "14px", borderRadius: 14,
        background: `${V.gold}12`, font: "inherit", ...edgeGlow(V.gold, 0.8) }}>
        <span style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.06em" }), ...textGlow(V.gold, 0.8), textTransform: "uppercase" }}>Watch the celebration video</span>
      </button>),
  ] });
  // How the champion got there (Andrew, 2026-12-08: "gotta show how harold got where he is").
  const cf = firstOf(champ.name), iWon = place === 1;
  if (champRun.length > 2) {
    const worst = champRun.reduce((a, w) => (w.place >= a.place ? w : a), champRun[0]);
    let tk = champRun.length - 1; while (tk > 0 && champRun[tk - 1].place === 1) tk--;
    const took = champRun[tk].place === 1 ? champRun[tk] : null;
    add({ id: "champ-climb", say: iWon ? `You were P${worst.place} after race ${worst.round}, and look at you now.` : `${cf} was P${worst.place} after race ${worst.round}. There's hope for the rest of us.`,
      group: "Champs", name: "How the champion got to first", who: "Every player", gets: true, rec: "all", steps: [
      say(iWon ? `After race ${worst.round}, you were` : `After race ${worst.round}, ${cf} was`),
      big(`P${worst.place}`, V.pink),
      took ? say(iWon ? `You took first place after race ${took.round} and held it for the rest of the season.` : `${cf} took first place after race ${took.round} and held it for the rest of the season.`) : null,
      wide(<PlaceLine places={champRun.map(w => w.place)} rounds={champRun.map(w => w.round)} max={Math.max(worst.place, 12)} />),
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
      wide(<RaceLines teams={TR.teams} rounds={TR.rounds} lit={lit} />),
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
        wide(<PlaceLine places={up1.t.places} rounds={TR.rounds} max={TR.teams.length} color={onIt ? V.green : V.gold} />),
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

const MARKS = [["all", "All", V.green], ["relevant", "Relevant to player", V.blue], ["no", "No", V.pink]];
const readMarks = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) { return {}; } };

export default function DeckChecker({ currentUser }) {
  const [state, setState] = useState({ loading: true });
  const [who, setWho] = useState(() => new URLSearchParams(window.location.search).get("player") || currentUser || "");
  const [marks, setMarks] = useState(readMarks);
  const [only, setOnly] = useState(false);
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
    const champRun = ids.map(id => {
      playerRows.forEach(r => { cum[r.id] += r.byRace[id] || 0; });
      const mine = cum[champ.id];
      return { round: roundOf[id], place: 1 + playerRows.filter(r => cum[r.id] > mine).length, lead: mine - Math.max(...playerRows.filter(r => r !== champ).map(r => cum[r.id])) };
    });
    return { roundOf, season: buildTeamTable(db), playerRows, titleRace, champRun,
      divisions: { championship: table.filter(r => r.division === "championship"), second: table.filter(r => r.division === "second") } };
  }, [state.db]);

  const mark = (id, patch) => setMarks(m => {
    const next = { ...m, [id]: { pick: "", note: "", ...m[id], ...patch, at: new Date().toISOString() } };
    try { localStorage.setItem(LS, JSON.stringify(next)); } catch (e) { /* kept for this visit only */ }
    return next;
  });

  const wrap = inner => (
    <div style={{ background: V.bg, minHeight: "100vh", color: V.text }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&display=swap');${VEGAS_CSS}${FINISH_CSS}${PLOT_CSS}`}</style>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px 110px" }}>
        <div style={{ fontFamily: FM, fontSize: 30, lineHeight: 1.15, padding: "14px 0 10px" }}>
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
  const shown = only ? cards.filter(inDeck) : cards;
  const count = p => cards.filter(c => pickOf(c) === p).length;
  const pill = (on, c) => ({ ...label({ fontSize: 13, color: on ? V.bg : V.text }), padding: "9px 13px", borderRadius: 999, cursor: "pointer",
    border: `1.5px solid ${on ? c : V.border2}`, background: on ? c : V.bg3, boxShadow: on ? `0 0 14px ${c}` : "none" });
  let group = null;

  return wrap(
    <>
      <div style={{ position: "sticky", top: 0, zIndex: 20, background: `${V.bg}f2`, backdropFilter: "blur(8px)", padding: "8px 0 10px", borderBottom: `1px solid ${V.border}`, display: "grid", gap: 8 }}>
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
          <button onClick={() => setOnly(false)} style={pill(!only, V.blue)}>{`Every card ${cards.length}`}</button>
          <button onClick={() => setOnly(true)} style={pill(only, V.green)}>{`${first(me.name)}'s deck ${cards.filter(inDeck).length}`}</button>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <Tile k="All" v={count("all")} color={V.green} /><Tile k="Relevant" v={count("relevant")} color={V.blue} />
          <Tile k="No" v={count("no")} color={V.pink} /><Tile k="Unmarked" v={cards.length - count("all") - count("relevant") - count("no")} color={V.gold} />
        </div>
      </div>

      {shown.map(c => {
        const head = c.group !== group ? (group = c.group) : null;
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
    </>
  );
}
const first = s => String(s || "").split(" ")[0];
const firstOf = first;
