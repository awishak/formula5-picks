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
import { FinFace as Face, FinLogo as Logo, FightRows, Duel, DeltaBars, Tile, ScoreBars, FINISH_CSS, zoneTone } from "./FinishPage.jsx";
import Loading from "./Loading.jsx";

const LAST_YEAR = 2025;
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
@keyframes sdBig { 0% { opacity: 0; transform: scale(2.4); filter: blur(8px); } 60% { opacity: 1; transform: scale(.94); filter: none; } 100% { opacity: 1; transform: none; } }
.sd-step { opacity: 0; }
.sd-go .sd-step { animation: sdLine .5s ease-out var(--d, 0s) forwards; }
.sd-go .sd-step.sd-big { animation: sdBig .6s cubic-bezier(.2, .9, .3, 1) var(--d, 0s) forwards; }
@media (prefers-reduced-motion: reduce) { .sd-step { opacity: 1; animation: none !important; } }
`;
const STEP = 0.65;
function Plot({ steps }) {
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
      display: "grid", justifyItems: "center", gap: 10, textAlign: "center", cursor: "pointer" }}>
      {list.map((st, i) => (
        <div key={i} className={`sd-step${st.big ? " sd-big" : ""}`} style={{ "--d": `${i * STEP}s`, width: st.wide ? "100%" : undefined, textAlign: st.wide ? "left" : "center" }}>{st.el}</div>
      ))}
    </div>
  );
}
// The three kinds of step: a line in regular letters, the big number, a graphic.
const say = t => ({ el: <div style={{ ...body("body", { fontSize: 19, color: V.text, lineHeight: 1.3 }) }}>{t}</div> });
const big = (v, c = V.green, fs = 84) => ({ big: true, el: <div style={{ ...numeric("hero", { fontSize: fs, color: c }), ...textGlow(c, 0.8), lineHeight: 1 }}>{v}</div> });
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
  const { playerRows, divisions, season, roundOf } = ctx;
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
  const add = c => cards.push({ ...c, body: <Plot steps={c.steps} /> });
  const mateFirst = mate ? firstOf(mate.name) : "";
  const p12 = playerRows[11], p13 = playerRows[12], second = playerRows[1];
  const aboveAvg = myWeeks.filter(w => w.score > w.avg).length;
  const avgRank = byAvg.findIndex(r => r.id === me.teamId) + 1;
  const pic = (t, size = 96, glow = V.green) => show(<Logo src={t.logo} name={t.name} size={size} glow={glow} />);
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
  add({ id: "you-place", group: "You", name: "You finished in this place", who: "Every player", gets: true, rec: "all", steps: [
    show(<Face src={me.photo} name={me.name} size={132} ring={V.green} glow />),
    say("You finished"),
    big(`P${place}`),
    say(`out of ${n} players`),
    place === 1 ? show(<FoilTag size={14}>World Driver Champion</FoilTag>) : place <= 12 ? show(<FoilTag size={14}>Top 12</FoilTag>) : null,
    wide(tiles(<><Tile k="Points" v={me.pts} /><Tile k="Points a race" v={me.avg.toFixed(1)} /></>)),
  ] });
  if (duel) {
    const gap = me.pts - mate.pts;
    add({ id: "you-teammate", group: "You", name: "You against your teammate", who: "Every player", gets: true, rec: "all", steps: [
      say(gap > 0 ? `You finished ahead of ${mateFirst} by` : gap < 0 ? `You finished behind ${mateFirst} by` : `You and ${mateFirst} finished`),
      gap === 0 ? sign("Level", V.blue) : big(Math.abs(gap), gap > 0 ? V.green : V.pink),
      gap === 0 ? null : say(plural(Math.abs(gap), "point", "points")),
      wide(<Duel a={duel.a} b={duel.b} team={team} pA={null} rounds={duel.rounds} mine={me.name} big />),
    ] });
  }
  add({ id: "you-counts", group: "You", name: "Your wins, podiums and top 10s", who: "Players with at least one podium", gets: podiums >= 1, rec: "relevant", steps: [
    say("You finished on the podium"),
    big(podiums, V.gold),
    say(plural(podiums, "time", "times")),
    wide(tiles(<><Tile k="Wins" v={me.p1} color={V.gold} /><Tile k="Podiums" v={podiums} color={V.pink} /><Tile k="Top 10s" v={podiums + me.top10} color={V.blue} /></>)),
  ] });
  add({ id: "you-weeks", group: "You", name: "Your score each week against the league's average", who: "Players who finished in the top 12", gets: place <= 12, rec: "relevant", steps: [
    say("You beat the league's average in"),
    big(aboveAvg),
    say(`of ${myWeeks.length} weeks`),
    wide(<DeltaBars weeks={myWeeks} />),
  ] });
  add({ id: "you-title", group: "You", name: "How close you came to the player championship", who: "The top 5", gets: place <= 5, rec: "relevant", steps: [
    say(place === 1 ? "You won the player championship by" : `${firstOf(champ.name)} won the player championship. You finished`),
    big(place === 1 ? champ.pts - second.pts : champ.pts - me.pts, V.gold),
    say(place === 1 ? "points" : "points behind"),
    wide(<FightRows items={withMe(playerRows.slice(0, 5), V.gold)} color={V.gold} />),
  ] });
  add({ id: "you-top12", group: "You", name: "You and the top 12 line", who: "Places 9 to 15", gets: place >= 9 && place <= 15, rec: "relevant", steps: [
    say(place <= 12 ? "You made the top 12 by" : "You missed the top 12 by"),
    big(place <= 12 ? me.pts - p13.pts : p12.pts - me.pts, place <= 12 ? V.green : V.pink),
    say("points"),
    wide(<FightRows items={withMe(playerRows.slice(8, 15), V.pink)} color={V.pink} cut={12} cutLabel={"↑ Top 12"} />),
  ] });
  if (lastYear) add({ id: "you-last-year", group: "You", name: "This year's place against last year's", who: "Returning players. A rookie has no last year.", gets: true, rec: "relevant", steps: [
    say(`Last year you finished P${lastYear.place}.`),
    say("This year you finished"),
    big(`P${place}`, lastYear.place >= place ? V.green : V.pink),
    say(lastYear.place > place ? `Up ${lastYear.place - place} ${plural(lastYear.place - place, "place", "places")}`
      : lastYear.place < place ? `Down ${place - lastYear.place} ${plural(place - lastYear.place, "place", "places")}` : "The same place"),
  ] });
  if (bestW) add({ id: "you-best-week", group: "You", name: "Your best week", who: "Players with a week in the top 3", gets: myWeeks.some(w => w.place <= 3), rec: "no", steps: [
    say(`Your best week was ${RACE_LABEL[bestW.round] || `Round ${bestW.round}`}. You scored`),
    big(bestW.score, V.gold),
    say(`P${bestW.place} that week`),
  ] });
  add({ id: "you-last", group: "You", name: "You finished in last place", who: "The player in last place", gets: place === n, rec: "relevant", steps: [
    say("You finished"),
    big(`P${place}`, V.blue),
    say(`out of ${n} players`),
    wide(<FightRows items={withMe(playerRows.slice(-5), V.blue)} color={V.blue} />),
  ] });

  // Your team
  if (team) {
    add({ id: "team-place", group: "Your team", name: "Your team finished in this place in its division", who: "Every player", gets: true, rec: "all", steps: [
      pic(team),
      say("Your team finished"),
      big(ordinal(ti + 1), zoneTone(myDiv, ti + 1) || V.blue),
      say(`in the ${DIV[myDiv]}`),
      wide(<FightRows items={divRows.map((r, i) => tRow(r, i, myDiv))} color={V.blue} />),
    ] });
    add({ id: "team-next", group: "Your team", name: "Promoted or relegated, and the division your team starts next season in", who: "Every player", gets: true, rec: "all", steps: [
      pic(team, 96, goesUp ? V.green : null),
      goesUp ? say("Your team is promoted.") : goesDown ? say("Your team is relegated.") : null,
      goesUp ? show(<PromotedTag size={15} />) : goesDown ? show(<RelegatedTag size={15} />) : null,
      say("Your team will start next season in the"),
      sign(DIV[nextDiv], nextDiv === "championship" ? V.gold : V.blue),
      say("*Teams pending"),
    ] });
    const nearLine = (myDiv === "championship" && (ti <= 1 || (ti >= 6 && ti <= 9))) || (myDiv === "second" && ti >= 2 && ti <= 5);
    add({ id: "team-line", group: "Your team", name: "Your team's champ points after each race", who: "Teams that finished next to a line: the title, promotion or relegation", gets: nearLine, rec: "relevant", steps: [
      say("Your team scored"),
      big(team.pts),
      say("championship points"),
      wide(<PointsLines rows={divRows} mineId={me.teamId} />),
    ] });
    if (seasonTeam) {
      add({ id: "team-record", group: "Your team", name: "Your team's record, week by week", who: "Teams with a winning record", gets: seasonTeam.w > seasonTeam.l, rec: "relevant", steps: [
        say("Your team won"),
        big(seasonTeam.w),
        say(`of ${seasonTeam.weeks.length} matchups`),
        wide(<RecordStrip weeks={seasonTeam.weeks} />),
      ] });
      add({ id: "team-scoring", group: "Your team", name: "Your team's scoring average against all 24", who: "The eight highest scoring teams", gets: avgRank <= 8, rec: "relevant", steps: [
        say("Your team averaged"),
        big(seasonTeam.avgRaw.toFixed(1), V.blue),
        say(`points a week, ${ordinal(avgRank)} of ${byAvg.length} teams`),
        wide(<ScoreBars items={byAvg.map(r => ({ id: r.id, name: r.short, logo: r.logo, v: r.avgRaw }))} color={V.blue} mineId={me.teamId} />),
      ] });
    }
  }

  // Champs
  add({ id: "champ-driver", group: "Champs", name: "World Driver Champion, with Watch the celebration video", who: "Every player", gets: true, rec: "all", steps: [
    say(place === 1 ? "You are the World Driver Champion." : "The World Driver Champion is"),
    show(<Face src={champ.photo} name={champ.name} size={132} ring={V.gold} glow />),
    sign(champ.name),
    show(<FoilTag size={14}>World Driver Champion</FoilTag>),
    wide(tiles(<><Tile k="Points" v={champ.pts} color={V.gold} /><Tile k="Wins" v={champ.p1} /><Tile k="Podiums" v={champ.p1 + champ.p2 + champ.p3} /></>)),
    wide(
      <button onClick={e => { e.stopPropagation(); openChampion(); }} className="v-follow" data-ring={V.gold} style={{ "--fc": V.gold, width: "100%", cursor: "pointer", padding: "14px", borderRadius: 14,
        background: `${V.gold}12`, font: "inherit", ...edgeGlow(V.gold, 0.8) }}>
        <span style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.06em" }), ...textGlow(V.gold, 0.8), textTransform: "uppercase" }}>Watch the celebration video</span>
      </button>),
  ] });
  const winner = (id, t, title, mineLine, line, who, gets) => add({ id, group: "Champs", name: title, who, gets, rec: "all", steps: [
    say(t.id === me.teamId ? mineLine : line),
    pic(t, 110, V.gold),
    sign(t.name),
    show(<FoilTag size={14}>{id === "champ-team" ? "World Team Champion" : "Division Champion"}</FoilTag>),
    faces(t),
  ] });
  if (C[0]) winner("champ-team", C[0], "World Team Champion", "Your team is the World Team Champion.", "The World Team Champion is", "Every player", true);
  if (S[0]) winner("champ-second", S[0], "Second Division winner", "Your team won the Second Division.", "The Second Division was won by", "Players in the Second Division", myDiv === "second");
  add({ id: "champ-updown", group: "Champs", name: "Who goes up and who goes down", who: "Players on a team that moves", gets: !!(goesUp || goesDown), rec: "all", steps: [
    say("Going up to the Championship Division"),
    wide(logoList(up)),
    say("Going down to the Second Division"),
    wide(logoList(down)),
  ] });
  add({ id: "champ-top12", group: "Champs", name: "The top 12", who: "The top 12", gets: place <= 12, rec: "all", steps: [
    say(place <= 12 ? "You are in the top 12." : "These players finished in the"),
    sign("Top 12"),
    wide(<FightRows items={playerRows.slice(0, 12).map(r => pRow(r, V.gold))} color={V.gold} />),
  ] });
  if (byAvg[0]) add({ id: "champ-scoring", group: "Champs", name: "Highest scoring team of the season", who: "Players on that team", gets: byAvg[0].id === me.teamId, rec: "all", steps: [
    say(byAvg[0].id === me.teamId ? "Your team was the highest scoring team of the season." : "The highest scoring team of the season was"),
    pic(byAvg[0], 96, V.gold),
    sign(byAvg[0].name),
    big(byAvg[0].avgRaw.toFixed(1), V.gold, 64),
    say("points a week"),
    wide(<ScoreBars items={byAvg.map(r => ({ id: r.id, name: r.short, logo: r.logo, v: r.avgRaw }))} color={V.gold} mineId={me.teamId} />),
  ] });
  if (byRecord[0]) add({ id: "champ-record", group: "Champs", name: "Best record of the season", who: "Players on that team", gets: byRecord[0].id === me.teamId, rec: "no", steps: [
    say(byRecord[0].id === me.teamId ? "Your team had the best record of the season." : "The best record of the season belonged to"),
    pic(byRecord[0], 96, V.gold),
    sign(byRecord[0].name),
    big(`${byRecord[0].w}-${byRecord[0].l}${byRecord[0].d ? `-${byRecord[0].d}` : ""}`, V.gold, 64),
  ] });
  add({ id: "champ-song", group: "Champs", name: `${SONGS[0].name} plays on the last card`, who: "Every player", gets: true, rec: "all", steps: [show(<SongBox />)] });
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
    return { roundOf, season: buildTeamTable(db), playerRows: buildPlayerTable(db),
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
