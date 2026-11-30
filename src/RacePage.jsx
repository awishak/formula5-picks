import { useEffect, useMemo, useRef, useState } from "react";
import Loading from "./Loading.jsx";
import { supabase, selectAll } from "./supabaseClient";
import { V, FM, FD, FN, FB, display, numeric, label, body, card, textGlow, edgeGlow, titleFit, titleBox } from "./theme.vegas";
import { buildRaceChart, tableAt } from "./raceChart";
import { ordinal } from "./teamTable";
import { TeamTap } from "./PlayerCard.jsx";

// The title race, at /race, on the Vegas look. The Championship Division's
// champ points after every round of the second half, one line a team in the
// team's own colour, the logo on the end of each line, and the table as it
// stood after whichever round the thumb is on.
//
// The maths is buildRaceChart in raceChart.js. Nothing in here computes a
// score. RaceBoard is the presentational half, so scripts/smoke-race.jsx can
// render the page without a network.

const WRAP = { maxWidth: 480, margin: "0 auto", padding: "0 16px 96px" };
const TITLE_SIZE = titleFit("THE TITLE RACE", { fill: 0.95 });

// Plot geometry in viewBox units. The SVG scales to the card's width, so these
// are pixels on a 360px-wide card and a little less on a narrower phone.
const VW = 360, VH = 340;
const PAD = { top: 28, right: 44, bottom: 30, left: 34 };
const PW = VW - PAD.left - PAD.right;
const PH = VH - PAD.top - PAD.bottom;
const LOGO = 20;       // the logo on the end of a line
const LOGO_GAP = 23;   // the least two end logos may be apart, centre to centre

// Y ticks every 25 unless the race has not got that far.
const yStep = (max) => (max > 150 ? 50 : max > 60 ? 25 : max > 24 ? 10 : 5);

function Title() {
  return (
    <div className="v-pull" style={titleBox({ padding: "14px 0 6px" })}>
      <div className="v-wet" style={{
        fontFamily: FM, fontWeight: 400, fontSize: TITLE_SIZE,
        lineHeight: 1.15, letterSpacing: "0.02em", whiteSpace: "nowrap",
      }}>
        <span style={textGlow(V.pink)}>THE TITLE</span>{" "}
        <span style={textGlow(V.blue)}>RACE</span>
      </div>
    </div>
  );
}

// A link to this page, for the Championship header on /teams. A small pill at
// the end of the row, so the header keeps its dot and its name.
export function RaceLink() {
  const go = e => {
    e.preventDefault();
    window.history.pushState(null, "", "/race");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  };
  return (
    <a href="/race" onClick={go} className="v-follow" data-ring={V.blue} style={{
      "--fc": V.blue, marginLeft: "auto", textDecoration: "none", whiteSpace: "nowrap",
      padding: "5px 10px", borderRadius: 999, background: `${V.blue}12`, ...edgeGlow(V.blue, 0.5),
      ...label({ fontSize: 11, color: V.blue, letterSpacing: "0.08em" }),
    }}>The title race &rsaquo;</a>
  );
}

const initialsOf = name => (name || "?").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

function Logo({ src, name, color, size = 22, lit = false }) {
  const box = { width: size, height: size, flexShrink: 0, display: "block",
    filter: lit ? `drop-shadow(0 0 6px ${color})` : "none" };
  if (src) return <img src={src} alt="" style={{ ...box, objectFit: "contain" }} />;
  return <span style={{ ...box, borderRadius: size * 0.3, background: color, display: "inline-flex",
    alignItems: "center", justifyContent: "center", ...display("chip", { fontSize: Math.max(10, size * 0.4), color: V.bg }) }}>
    {initialsOf(name)}</span>;
}

// The end logos cannot sit on top of each other, so they are pushed apart
// down the right edge, top to bottom, by the least gap, and a short leader
// joins each one back to its line. Nothing about the line moves.
function spreadLabels(items, minGap, top, bottom) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const ys = sorted.map(it => it.y);
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + minGap);
  const over = ys.length ? ys[ys.length - 1] - bottom : 0;
  if (over > 0) {
    for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], (i === ys.length - 1 ? bottom : ys[i + 1] - minGap));
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + minGap);
  }
  // If that pushed the top one over the top edge, walk the column back down.
  // Clamping each to the edge instead stacked two logos on the same spot.
  if (ys.length && ys[0] < top) {
    ys[0] = top;
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + minGap);
  }
  const out = {};
  sorted.forEach((it, i) => { out[it.id] = ys[i]; });
  return out;
}

const RACE_CSS = `
@keyframes rc-draw { to { stroke-dashoffset: 0 } }
@keyframes rc-in { from { opacity: 0 } to { opacity: 1 } }
.rc-line { stroke-dasharray: 1; stroke-dashoffset: 1; animation: rc-draw 1.1s cubic-bezier(.4,0,.2,1) forwards; animation-delay: var(--d, 0s); }
.rc-in { opacity: 0; animation: rc-in .5s ease-out forwards; animation-delay: var(--d, 0s); }
@media (prefers-reduced-motion: reduce) {
  .rc-line { animation: none; stroke-dashoffset: 0; }
  .rc-in { animation: none; opacity: 1; }
}
`;

/**
 * The chart. Every team is drawn; the focused one is lit and the rest step
 * back. Moving across it picks a round, which the table under it follows.
 */
function RaceChart({ chart, focusId, onFocus, hoverRound, onHover, myTeamId }) {
  const svgRef = useRef(null);
  const { rounds, teams } = chart;
  const n = rounds.length;
  const step = yStep(chart.maxPts);
  const yMax = Math.max(step, Math.ceil((chart.maxPts || 1) / step) * step);

  const xOf = (i) => PAD.left + (n > 1 ? (i / (n - 1)) * PW : PW / 2);
  const yOf = (pts) => PAD.top + (1 - pts / yMax) * PH;

  const ticks = [];
  for (let v = 0; v <= yMax; v += step) ticks.push(v);

  const pathOf = (t) =>
    t.series.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.pts).toFixed(1)}`).join(" ");

  const endY = spreadLabels(
    teams.map(t => ({ id: t.id, y: t.series.length ? yOf(t.series[t.series.length - 1].pts) : yOf(0) })),
    LOGO_GAP, PAD.top + LOGO / 2, PAD.top + PH - LOGO / 2 + 6);

  const hoverIdx = hoverRound != null ? rounds.findIndex(r => r.round === hoverRound) : -1;

  // Pointer to the nearest round, in viewBox units.
  const pick = (e) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const vx = ((clientX - rect.left) / rect.width) * VW;
    const i = n > 1 ? Math.round(((vx - PAD.left) / PW) * (n - 1)) : 0;
    onHover(rounds[Math.min(Math.max(i, 0), n - 1)].round);
  };

  const focus = teams.find(t => t.id === focusId) || null;
  // Drawn last paints on top, so the focused line and the reader's are last.
  const order = [...teams].sort((a, b) =>
    (a.id === focusId) - (b.id === focusId) || (a.id === myTeamId) - (b.id === myTeamId) || b.place - a.place);

  return (
    <svg ref={svgRef} viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ display: "block", touchAction: "pan-y", overflow: "visible" }}
      onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => onHover(null)}
      role="img" aria-label={`Championship points after each round for ${teams.length} teams`}>
      <style>{RACE_CSS}</style>

      {/* Grid and ticks, recessive. */}
      {ticks.map(v => (
        <g key={v}>
          <line x1={PAD.left} x2={PAD.left + PW} y1={yOf(v)} y2={yOf(v)} stroke={V.border} strokeWidth="1" />
          <text x={PAD.left - 8} y={yOf(v)} fill={V.text3} fontFamily={FN} fontWeight="700" fontSize="12"
            textAnchor="end" dominantBaseline="middle">{v}</text>
        </g>
      ))}
      {rounds.map((r, i) => (
        <text key={r.round} x={xOf(i)} y={PAD.top + PH + 18} fill={hoverIdx === i ? V.blue : V.text3}
          fontFamily={FN} fontWeight="700" fontSize="12" textAnchor="middle">{r.round}</text>
      ))}
      <text x={PAD.left + PW / 2} y={VH - 2} fill={V.text3} fontFamily={FB} fontWeight="700" fontSize="10"
        letterSpacing="0.1em" textAnchor="middle">ROUND</text>
      <text x={10} y={12} fill={V.text3} fontFamily={FB} fontWeight="700" fontSize="10"
        letterSpacing="0.1em" textAnchor="start">CHAMP PTS</text>

      {/* The crosshair, under the lines. */}
      {hoverIdx >= 0 && (
        <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={PAD.top} y2={PAD.top + PH}
          stroke={V.blue} strokeWidth="1" strokeDasharray="3 4" opacity="0.8" />
      )}

      {/* The lines. A wide faint stroke under a thin bright one is the tube
          and its bloom; the focused team gets a wider bloom. */}
      {order.map(t => {
        const d = pathOf(t);
        const lit = focusId ? t.id === focusId : true;
        const dim = focusId && t.id !== focusId;
        const delay = `${0.08 * (t.place - 1)}s`;
        return (
          <g key={t.id} style={{ opacity: dim ? 0.32 : 1, transition: "opacity .25s" }}>
            <path d={d} pathLength="1" className="rc-line" style={{ "--d": delay }} fill="none" stroke={t.color}
              strokeWidth={lit && focusId ? 10 : 6} strokeOpacity={lit && focusId ? 0.28 : 0.16} strokeLinejoin="round" strokeLinecap="round" />
            <path d={d} pathLength="1" className="rc-line" style={{ "--d": delay }} fill="none" stroke={t.color}
              strokeWidth={focusId && lit ? 3 : t.id === myTeamId ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
          </g>
        );
      })}

      {/* Dots on the picked round, ringed in the ground so they read over a
          neighbouring line. */}
      {hoverIdx >= 0 && order.map(t => {
        const p = t.series[hoverIdx];
        if (!p) return null;
        const dim = focusId && t.id !== focusId;
        return <circle key={t.id} cx={xOf(hoverIdx)} cy={yOf(p.pts)} r={dim ? 3.5 : 4.5}
          fill={t.color} stroke={V.bg} strokeWidth="2" opacity={dim ? 0.5 : 1} />;
      })}

      {/* The logo on the end of every line, pushed apart down the edge. */}
      {order.map(t => {
        const last = t.series[t.series.length - 1];
        const y0 = last ? yOf(last.pts) : yOf(0);
        const x0 = xOf(Math.max(0, n - 1));
        const ly = endY[t.id];
        const lx = PAD.left + PW + 8 + LOGO / 2;
        const dim = focusId && t.id !== focusId;
        const delay = `${0.9 + 0.05 * (t.place - 1)}s`;
        return (
          <g key={t.id} className="rc-in" style={{ "--d": delay, opacity: dim ? 0.4 : 1, cursor: "pointer" }}
            onClick={e => { e.stopPropagation(); onFocus(t.id === focusId ? null : t.id); }}>
            <line x1={x0} y1={y0} x2={lx - LOGO / 2 - 1} y2={ly} stroke={t.color} strokeWidth="1" strokeOpacity="0.7" />
            <circle cx={x0} cy={y0} r="3.5" fill={t.color} stroke={V.bg} strokeWidth="1.5" />
            {(t.id === focusId || t.id === myTeamId) && (
              <circle cx={lx} cy={ly} r={LOGO / 2 + 3} fill="none" stroke={t.id === focusId ? t.color : V.green} strokeWidth="1.5" opacity="0.9"
                style={t.id === focusId ? undefined : { filter: `drop-shadow(0 0 4px ${V.green})` }} />
            )}
            {t.logo
              ? <image href={t.logo} x={lx - LOGO / 2} y={ly - LOGO / 2} width={LOGO} height={LOGO} preserveAspectRatio="xMidYMid meet" />
              : <g>
                  <rect x={lx - LOGO / 2} y={ly - LOGO / 2} width={LOGO} height={LOGO} rx={LOGO * 0.3} fill={t.color} />
                  <text x={lx} y={ly} fill={V.bg} fontFamily={FD} fontWeight="700" fontSize="9" textAnchor="middle" dominantBaseline="central">{initialsOf(t.name)}</text>
                </g>}
            <title>{t.name}</title>
          </g>
        );
      })}
    </svg>
  );
}

// One row of the table under the chart. The place, the logo on a bar of the
// team's colour, the name, and the points in blue, which is the score colour.
// The reader's team is lit green; the focused team is lit in its own colour.
function Row({ t, mine, focused, onFocus, delta }) {
  const ring = focused ? t.color : mine ? V.green : null;
  return (
    <div role="button" tabIndex={0} onClick={() => onFocus(focused ? null : t.id)}
      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocus(focused ? null : t.id); } }}
      style={{
        display: "grid", gridTemplateColumns: "28px 6px 34px 1fr auto", alignItems: "center", gap: 8,
        padding: "8px 10px", borderRadius: 12, marginBottom: 4, cursor: "pointer",
        background: ring ? `${ring}10` : "transparent",
        ...(ring ? edgeGlow(ring, 0.5) : { border: "1.5px solid transparent" }),
        transition: "background .2s, box-shadow .2s",
      }}>
      <span style={{ ...numeric("chip", { fontSize: 17, color: mine ? V.green : V.text }), textAlign: "center" }}>{t.at.place}</span>
      <span style={{ width: 4, height: 28, borderRadius: 2, background: t.color, boxShadow: `0 0 6px ${t.color}` }} />
      <TeamTap id={t.id} title={`${t.name} team card`}>
        <Logo src={t.logo} name={t.name} color={t.color} size={30} lit={focused} />
      </TeamTap>
      <span style={{ fontFamily: FD, fontWeight: 600, fontSize: 15, lineHeight: 1.15, color: mine ? V.green : V.text, minWidth: 0 }}>
        {t.display}
        {delta != null && delta !== 0 && (
          <span style={{ marginLeft: 6, ...label({ fontSize: 11, color: delta > 0 ? V.green : V.pink, letterSpacing: "0.04em" }) }}>
            {delta > 0 ? "▲" : "▼"}{Math.abs(delta)}
          </span>
        )}
      </span>
      <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        <span style={{ ...numeric("stat", { fontSize: 22, color: V.blue }), ...textGlow(V.blue, 0.4) }}>{t.at.pts}</span>
        {t.at.weekPts > 0 && (
          <span style={{ ...label({ fontSize: 11, color: V.text3, letterSpacing: "0.04em" }), marginLeft: 6 }}>+{t.at.weekPts}</span>
        )}
      </span>
    </div>
  );
}

function Cut({ color = V.pink, text = "Relegated" }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 10px 10px" }}>
      <span style={{ flex: 1, borderTop: `1.5px dashed ${color}`, opacity: 0.8 }} />
      <span style={label({ fontSize: 11, color })}>{text}</span>
      <span style={{ flex: 1, borderTop: `1.5px dashed ${color}`, opacity: 0.8 }} />
    </div>
  );
}

/** The presentational half. `chart` is buildRaceChart's output. */
export function RaceBoard({ chart, myTeamId = null, initialFocus = null }) {
  // Nobody is focused to begin with: the page is the race, every line full,
  // and the reader's team is found by its green ring and its green row. A tap
  // lights one team and steps the rest back.
  const [focusId, setFocusId] = useState(initialFocus);
  const [hoverRound, setHoverRound] = useState(null);
  const { rounds, teams } = chart;
  const lastRound = rounds.length ? rounds[rounds.length - 1] : null;
  const shown = hoverRound != null ? rounds.find(r => r.round === hoverRound) || lastRound : lastRound;
  const list = useMemo(() => tableAt(chart, shown ? shown.round : null), [chart, shown]);
  // The move since the round before the one shown, so a hover reads as a story.
  const prevIdx = shown ? rounds.findIndex(r => r.round === shown.round) - 1 : -1;
  const prevPlace = {};
  if (prevIdx >= 0) teams.forEach(t => { prevPlace[t.id] = t.series[prevIdx] ? t.series[prevIdx].place : null; });
  const focus = list.find(t => t.id === focusId) || null;

  if (!rounds.length) {
    return <div style={{ ...card({ padding: 20 }), ...body("body", { color: V.text2 }) }}>
      The second half has not been scored yet. The race starts when round 12 is.
    </div>;
  }

  return (
    <div>
      <div style={{ ...label({ fontSize: 13, color: V.gold }), marginBottom: 12 }}>
        Championship Division &middot; second half
      </div>

      <div style={{ ...card({ padding: "12px 8px 6px" }), marginBottom: 12 }}>
        <RaceChart chart={chart} focusId={focusId} onFocus={setFocusId} hoverRound={hoverRound} onHover={setHoverRound} myTeamId={myTeamId} />
      </div>

      {/* What the chart is showing: the round, and the focused team if any. */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, margin: "0 2px 10px", minHeight: 24 }}>
        <span style={{ fontFamily: FD, fontWeight: 700, fontSize: 15, letterSpacing: "0.03em", textTransform: "uppercase",
          color: hoverRound != null ? V.blue : V.text, minWidth: 0 }}>
          After Round {shown.round} &middot; {shown.short}
        </span>
        <span style={label({ fontSize: 11, color: V.text3, whiteSpace: "nowrap" })}>
          {focus ? "tap to clear" : "tap a team"}
        </span>
      </div>

      {focus && (
        <div style={{ ...card({ padding: "10px 14px" }), ...edgeGlow(focus.color, 0.5), marginBottom: 12,
          display: "flex", alignItems: "center", gap: 12 }}>
          <Logo src={focus.logo} name={focus.name} color={focus.color} size={40} lit />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontFamily: FD, fontWeight: 700, fontSize: 16, color: V.text, lineHeight: 1.15 }}>{focus.display}</div>
            <div style={{ ...body("bodySm", { color: V.text2 }) }}>
              {ordinal(focus.at.place)} on {focus.at.pts} after round {shown.round}
              {focus.at.weekPts > 0 ? `, ${focus.at.weekPts} of it that week.` : "."}{" "}
              {focus.at.place === 1 ? "Leading the division." : `${list[0].at.pts - focus.at.pts} behind the leader.`}
            </div>
          </div>
        </div>
      )}

      <div style={card({ padding: "8px 6px" })}>
        {list.map((t, i) => (
          <div key={t.id}>
            <Row t={t} mine={t.id === myTeamId} focused={t.id === focusId} onFocus={setFocusId}
              delta={prevPlace[t.id] != null && t.at.place != null ? prevPlace[t.id] - t.at.place : null} />
            {i === 7 && list.length > 8 && <Cut />}
          </div>
        ))}
      </div>
      <div style={{ ...body("bodySm", { color: V.text3 }), margin: "12px 2px 0", fontStyle: "italic" }}>
        Slide across the chart to see the table after any round. The bottom four of the Championship Division are relegated.
      </div>
    </div>
  );
}

export default function RacePage({ currentUser }) {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [teams, races, scores, schedule, players] = await Promise.all([
          supabase.from("teams").select("*"),
          supabase.from("races").select("*"),
          selectAll("scores", "*"),
          supabase.from("schedule").select("*"),
          supabase.from("players").select("id,name"),
        ]).then(rs => rs.map(r => r.data || []));
        if (!alive) return;
        const chart = buildRaceChart({ teams, races, scores, schedule });
        const me = players.find(p => p.name === currentUser);
        const myTeam = me ? teams.find(t => t.player1_id === me.id || t.player2_id === me.id) : null;
        setState({ loading: false, chart, myTeamId: myTeam ? myTeam.id : null });
      } catch (e) {
        console.error(e);
        if (alive) setState({ loading: false, error: true });
      }
    })();
    return () => { alive = false; };
  }, [currentUser]);

  if (state.loading) return <div style={{ ...WRAP, paddingTop: 60 }}><Loading /></div>;
  if (state.error) return <div style={{ ...WRAP, paddingTop: 60, ...body("body", { color: V.text2 }) }}>The race did not load.</div>;

  return (
    <div style={{ background: V.bg, minHeight: "100vh" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&display=swap');`}</style>
      <div style={WRAP}>
        <Title />
        <RaceBoard chart={state.chart} myTeamId={state.myTeamId} />
      </div>
    </div>
  );
}
