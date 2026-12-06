import { useEffect, useState } from "react";
import Loading from "./Loading.jsx";
import { Fragment } from "react";
// The last-race previews took the place of The last two weeks here for
// round 23 (Andrew, 2026-12-05). /finish is still routed.
import FinalLink from "./FinalLink.jsx";
import { supabase, selectAll } from "./supabaseClient";
import { currentRace, raceStartMs } from "./raceTimes";
import { Flagged } from "./Flag.jsx";
import { V, FM, FD, FN, FB, display, numeric, label, body, card, textGlow, edgeGlow, titleFit, titleBox } from "./theme.vegas";
import { buildTeamTable, rankByAverage, nextFixtures, ordinal, FIRST_H2_ROUND } from "./teamTable";
import { av } from "./theme";
import { useTeamCard } from "./PlayerCard.jsx";
import { FoilTag, PromotedTag, RelegatedTag, TagLine, seasonOver, teamHonours, TEAM_TITLE } from "./Tags.jsx";

// The team standings, second half. Deliberately thin: position, who you are,
// your record, who you play next, and the number the title is won on.
// Everything else that used to be on this page moved to the team page, which
// does not exist yet.

const WRAP = { maxWidth: 480, margin: "0 auto", padding: "0 16px 96px" };

// Names are never cut and never shortened, so the size is set by how many of
// the 24 have to take a second line. Counted in the browser at 430/393/375/360
// for every size from 14 to 21: this is the largest at each width where the
// only name on two lines is "Shoey Time! w/ Max and Danny", which is 28
// characters and beats the next longest by six.
//
//   430  20px      393  17px      375  15px      360  13px
//
// Sizing the whole column to that one name instead would cost the other 23
// four points of type to rescue one.
const NAME_SIZE = "clamp(13px, calc(11.1vw - 26.7px), 20px)";

const TITLE_SIZE = titleFit("TEAM STANDINGS");

function Title() {
  return (
    <div className="v-pull" style={titleBox({ padding: "14px 0 18px" })}>
      <div className="v-wet" style={{
        fontFamily: FM, fontWeight: 400, fontSize: TITLE_SIZE,
        lineHeight: 1.15, letterSpacing: "0.02em", whiteSpace: "nowrap",
      }}>
        <span style={textGlow(V.pink)}>TEAM</span>{" "}
        <span style={textGlow(V.blue)}>STANDINGS</span>
      </div>
    </div>
  );
}

const DIV_NAME = { championship: "Championship Division", second: "Second Division" };

const initialsOf = name =>
  (name || "?").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

const colorOf = (name) => {
  let h = 0;
  for (let i = 0; i < (name || "").length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 62% 52%)`;
};

function Face({ name, photo, size }) {
  const st = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };
  if (photo) return <img src={photo} alt="" style={{ ...st, objectFit: "cover" }} />;
  return (
    <div style={{
      ...st, background: colorOf(name), display: "flex",
      alignItems: "center", justifyContent: "center",
      fontFamily: FD, fontWeight: 700, fontSize: size * 0.36, color: "#fff",
    }}>{initialsOf(name)}</div>
  );
}

// Form: the last five weeks, oldest first. A won week is blue, a lost one pink,
// a draw grey. A box around the letter means the week turned on BOX BOX: the
// drivers alone were within its six points of swing.
//
// Five rather than ten because ten wrapped onto a second line beside the
// teammate, and a run of results that wraps stops reading as a run.
function Form({ weeks }) {
  const last = weeks.slice(-5);
  if (!last.length) return null;
  return (
    <div style={{ display: "flex", gap: 5, marginTop: 6 }}>
      {last.map((w, i) => {
        const letter = w.won === true ? "W" : w.won === false ? "L" : "D";
        const color = w.won === true ? V.blue : w.won === false ? V.pink : V.silver;
        const boxed = w.decidedByBoxBox;
        return (
          <div key={i} title={`Round ${w.round}`} style={{
            width: 26, height: 26, borderRadius: 7,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: `1.5px solid ${boxed ? color : "transparent"}`,
            background: boxed ? `${color}18` : "transparent",
            fontFamily: FD, fontWeight: 700, fontSize: 15,
            ...textGlow(color, w.won === true ? 0.6 : 0.35),
          }}>{letter}</div>
        );
      })}
    </div>
  );
}

// The one personalised thing on the page: where your team stands, how it has
// been scoring, how the last ten weeks went, and who you are doing it with.
function YourTeam({ row, season, place, avgRank, drivers }) {
  const openTeam = useTeamCard();
  if (!row) return null;
  return (
    <div onClick={() => openTeam(row.id)} role="button" style={{ ...card({ padding: 16, marginBottom: 20 }),
      ...edgeGlow(V.blue, 0.8), cursor: "pointer" }}>
      <div style={label({ color: V.blue, fontSize: 15, marginBottom: 12 })}>Your team&rsquo;s season so far</div>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {row.logo && <img src={row.logo} alt="" style={{ width: 42, height: 42, objectFit: "contain", flexShrink: 0 }} />}
            {/* The whole name, wrapping if it has to. The short code is for a
                column 120px wide, and this is not one. */}
            <Flagged name={row.name} nation={row.nation} size={19} wrap
              style={display("h3", {
                fontSize: "clamp(17px, 5.1vw, 23px)", lineHeight: 1.3, color: V.text,
              })} />
          </div>
          <div style={body("bodySm", { fontSize: 15, color: V.text2, lineHeight: 1.55, marginTop: 8, whiteSpace: "nowrap" })}>
            Overall: <strong style={{ color: V.text }}>P{place}</strong> in {DIV_NAME[row.division] || "the league"}
          </div>
          <div style={body("bodySm", { fontSize: 15, color: V.text2, lineHeight: 1.55, whiteSpace: "nowrap" })}>
            Scoring average: <strong style={{ color: V.text }}>{ordinal(avgRank)}</strong> ({(season.avgRaw != null ? season.avgRaw : season.avg).toFixed(2)})
          </div>
          <div style={{ marginTop: 10 }}>
            <span style={{
              fontFamily: FD, fontWeight: 700, fontSize: 13, letterSpacing: "0.1em",
              textTransform: "uppercase", color: V.text2,
            }}>Form</span>
          </div>
          <Form weeks={season.weeks} />
        </div>

        {/* Both drivers, you first, side by side. */}
        {drivers.length > 0 && (
          <div style={{ flexShrink: 0, display: "flex", gap: 8 }}>
            {drivers.map(d => (
              <div key={d.id} style={{ textAlign: "center", width: av(63) }}>
                <Face name={d.name} photo={d.photo_url} size={av(63)} />
                <div style={{
                  fontFamily: FD, fontWeight: 600, fontSize: 13, color: V.text2,
                  lineHeight: 1.3, marginTop: 5,
                }}>{d.name.split(" ")[0]}<br />{d.name.split(" ").slice(1).join(" ")}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// A record with no draws does not need a third number. 6-5 carries the same as 6-5-0.
const rec = s => (s.d > 0 ? `${s.w}-${s.l}-${s.d}` : `${s.w}-${s.l}`);

// The last matchup played, beside the points it paid. Won is green, lost is
// pink, drawn is grey, and the two totals sit under the letter in the order
// they belong to: this team first, then whoever they played.
function Row({ row, pos, mine, record, rank, nextOpp, nextOppRank, soon, honours }) {
  const last = row.weeks[row.weeks.length - 1] || null;
  const lastLetter = !last ? "" : last.won === true ? "W" : last.won === false ? "L" : "D";
  const lastColor = !last ? V.text2
    : last.won === true ? V.green : last.won === false ? V.pink : V.silver;
  // The whole row opens the team's card, the way a row on /players opens a
  // player's.
  const openTeam = useTeamCard();
  return (
    <div onClick={() => openTeam(row.id)} role="button" style={{
      display: "flex", alignItems: "center", gap: 8, cursor: "pointer",
      padding: "8px 10px", borderRadius: 14, marginBottom: 6,
      background: mine ? "rgba(0,217,255,0.07)" : V.bg2,
      border: `1px solid ${mine ? V.blue : V.border}`,
    }}>
      <div style={numeric("stat", { fontSize: 21, color: V.text2, flexShrink: 0 })}>P{pos}</div>
      {row.logo
        ? <img src={row.logo} alt="" style={{ width: 46, height: 46, objectFit: "contain", flexShrink: 0 }} />
        : <div style={{ width: 46, height: 46, flexShrink: 0 }} />}
      {/* Same shape as a player row: the name owns the first line, everything
          that supports it goes on the second. That is what gives a full team
          name the room to stay whole. */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Flagged name={row.name} nation={row.nation} wrap
          style={display("h3", {
            fontSize: NAME_SIZE, lineHeight: 1.35, color: mine ? V.blue : V.text,
            letterSpacing: "0.01em",
          })} />
        {/* The second line answers whichever question is live. Most of the week
            that is "what happened last time"; inside three days of a race it is
            "who is next". Same row, same height, one thing at a time. */}
        <div style={{
          display: "flex", gap: 8, alignItems: "baseline", marginTop: 1,
          whiteSpace: "nowrap", overflow: "hidden",
        }}>
          {/* Season record, not the half. The team game's points reset at the
              break; what a team has won across the year does not. */}
          <span style={body("bodySm", { color: V.text2, fontVariantNumeric: "tabular-nums", flexShrink: 0 })}>{record}</span>
          {soon ? (
            nextOpp && (
              <span style={{
                fontFamily: FD, fontWeight: 600, fontSize: 13, letterSpacing: "0.04em",
                textTransform: "uppercase", color: V.text2, flexShrink: 0,
              }}>
                {/* Both ranks are on scoring average across all 24 teams, never
                    within a division. A place in this table is noise while
                    everybody is level on nought. */}
                #{rank} VS {nextOppRank ? `#${nextOppRank} ` : ""}{nextOpp}
              </span>
            )
          ) : (
            last && (
              <span style={{ display: "inline-flex", alignItems: "baseline", gap: 5,
                flexShrink: 0 }}>
                <span style={{
                  fontFamily: FD, fontWeight: 700, fontSize: 14, letterSpacing: "0.04em",
                  color: lastColor, ...textGlow(lastColor, 0.5),
                }}>{lastLetter}</span>
                <span style={numeric("chip", { fontSize: 13, color: V.text2 })}>
                  {last.score}&ndash;{last.oppScore}
                </span>
              </span>
            )
          )}
        </div>
        {/* What the season came to, once round 23 is scored. */}
        {honours && (honours.champion || honours.promoted || honours.relegated) && (
          <TagLine>
            {/* The section heading already names the division, and the whole title
                does not fit beside the points on a phone. The card carries it. */}
            {honours.champion && <FoilTag tight>{row.division === "second" ? "Division Champion" : TEAM_TITLE[row.division]}</FoilTag>}
            {honours.promoted && <PromotedTag />}
            {honours.relegated && <RelegatedTag />}
          </TagLine>
        )}
      </div>
      {/* Right aligned against the edge of the row. A centred number in a fixed
          box leaves dead space on its right that the name cannot use. */}
      {/* The scoring average sits under the points because it is what parts two
          teams level on them: the table's own average, this half's, unrounded. */}
      <div style={{ flexShrink: 0, minWidth: 30, textAlign: "right" }}>
        <div style={numeric("stat", { fontSize: 28, color: V.text, ...textGlow(V.blue, 0.7) })}>{row.pts}</div>
        <div style={numeric("chip", { fontSize: 13, color: V.text, marginTop: 2 })}>{(row.avgRaw != null ? row.avgRaw : row.avg || 0).toFixed(2)}</div>
      </div>
    </div>
  );
}

export default function TeamsPage({ currentUser }) {
  const [state, setState] = useState({ loading: true });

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

        const db = { teams, races, scores, schedule };

        // Two tables, because the two halves of the page count different things.
        // Championship points are the second half only: the team game resets at
        // the break. Records and scoring average run the whole season, because
        // what a team has won across the year does not reset.
        const season = buildTeamTable(db, { fromRound: 1, toRound: 99 });
        const seasonOf = Object.fromEntries(season.map(r => [r.id, r]));

        // Scoring-average rank is across all 24 teams, never within a division.
        const avgRankOf = Object.fromEntries(rankByAverage(season).map(r => [r.id, r.avgRank]));

        // Seeded on season average so the table has a real order on the morning
        // of round 12, when every team is on nought points.
        const seed = Object.fromEntries(season.map(r => [r.id, r.avg]));
        const rows = buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: 99, seed });
        const fixtures = nextFixtures(db);

        const me = players.find(p => p.name === currentUser);
        const myTeam = me ? teams.find(t => t.player1_id === me.id || t.player2_id === me.id) : null;
        // The other seat on your team.
        const mateId = myTeam ? [myTeam.player1_id, myTeam.player2_id].find(id => id !== me.id) : null;
        const teammate = mateId ? players.find(p => p.id === mateId) || null : null;

        // When the next race actually starts, for the 72-hour switch.
        const scoredIds = new Set(scores.map(x => x.race_id));
        const upcoming = currentRace(races.filter(r => r.season === 2026), scoredIds);
        const nextStart = upcoming ? raceStartMs(upcoming) : null;

        setState({ loading: false, rows, seasonOf, avgRankOf, fixtures, me, teammate, myTeamId: myTeam ? myTeam.id : null, teams, nextStart });
      } catch (e) {
        console.error(e);
        setState({ loading: false, error: true });
      }
    })();
  }, [currentUser]);

  // No auto scroll. The page opens at the top and stays there.

  if (state.loading) return <div style={{ ...WRAP, paddingTop: 60 }}><Loading /></div>;
  if (state.error) return <div style={{ ...WRAP, paddingTop: 60, ...body("body", { color: V.text2 }) }}>Standings did not load.</div>;

  const { rows, seasonOf, avgRankOf, fixtures, me, teammate, myTeamId, nextStart } = state;
  // Inside three days of lights out the fixture is the live question; before
  // that, the week just gone is. One threshold, read once, so every row agrees.
  const soon = nextStart != null && nextStart - Date.now() <= 72 * 3600 * 1000;
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const mine = rows.find(r => r.id === myTeamId);

  // Positions share only when points, scoring average and wins are all level,
  // the Season Tiebreaker in order, worked out once so the personal box and
  // the table cannot disagree. Everybody on nought is everybody in first.
  const level = (a, b) => a.pts === b.pts && a.avgRaw === b.avgRaw && a.w === b.w;
  const posOf = {};
  ["championship", "second"].forEach(div => {
    const list = rows.filter(r => r.division === div);
    list.forEach((r, i) => {
      posOf[r.id] = (i > 0 && level(list[i - 1], r)) ? posOf[list[i - 1].id] : i + 1;
    });
  });

  const groups = [
    { key: "championship", name: "Championship", color: V.gold },
    { key: "second", name: "Second Division", color: V.silver },
  ];

  return (
    <div style={{ background: V.bg, minHeight: "100vh" }}>
      {/* The Vegas faces load here rather than in the app shell, so the pages
          still on the light theme do not pay for families they never set. */}
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Monoton&family=Encode+Sans+Semi+Condensed:wght@400;600;700&family=Chakra+Petch:wght@600;700&display=swap');`}</style>
      <div style={WRAP}>
        <Title />
        <FinalLink />

        <YourTeam
          row={mine}
          season={mine ? seasonOf[mine.id] : null}
          place={mine ? posOf[mine.id] : 0}
          avgRank={mine ? avgRankOf[mine.id] : 0}
          drivers={[me, teammate].filter(Boolean)}
        />

        {groups.map(g => {
          const list = rows.filter(r => r.division === g.key);
          if (!list.length) return null;
          return (
            <div key={g.key} style={{ marginBottom: 26 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 2px 12px" }}>
                <span style={{ width: 13, height: 13, borderRadius: 7, background: g.color, flexShrink: 0 }} />
                <span style={{
                  fontFamily: FD, fontWeight: 700, fontSize: 22, lineHeight: 1.3,
                  letterSpacing: "0.05em", textTransform: "uppercase", color: g.color,
                }}>{g.name}</span>
              </div>
              {/* The column heading sits over the column and above P1, because
                  a number this big with no name on it is just a number. */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end",
                padding: "0 10px 4px" }}>
                <span style={{ ...label({ fontSize: 10, color: V.blue }) }}>CHAMP PTS</span>
                <span style={{ ...label({ fontSize: 10, color: V.text }) }}>SCORING AVG</span>
              </div>
              <div className="v-land">{list.map((r, i) => {
                const oppId = fixtures.opponentOf[r.id];
                const opp = oppId ? byId[oppId] : null;
                return (
                  <Fragment key={r.id}>
                  <Row
                    row={r} pos={posOf[r.id]} mine={r.id === myTeamId}
                    honours={teamHonours(g.key, i, seasonOver(Math.max(0, ...r.weeks.map(w => w.round))))}
                    record={rec(seasonOf[r.id])}
                    rank={avgRankOf[r.id]}
                    nextOpp={opp ? opp.code : null}
                    nextOppRank={opp ? avgRankOf[opp.id] : null}
                    soon={soon}
                  />
                  {/* Promotion and relegation, the same as the first half: the
                      top four of the Second Division go up, the bottom four of
                      the Championship go down. */}
                  {((g.key === "second" && i === 3) || (g.key === "championship" && i === 7)) && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "2px 0 8px" }}>
                      <span style={{ flex: 1, height: 2, borderRadius: 1,
                        background: g.key === "second" ? V.green : V.pink,
                        boxShadow: `0 0 8px ${g.key === "second" ? V.green : V.pink}` }} />
                      <span style={{ ...label({ fontSize: 12, color: g.key === "second" ? V.green : V.pink }) }}>
                        {g.key === "second" ? "\u2191 Promoted" : "\u2193 Relegated"}
                      </span>
                      <span style={{ flex: 1, height: 2, borderRadius: 1,
                        background: g.key === "second" ? V.green : V.pink,
                        boxShadow: `0 0 8px ${g.key === "second" ? V.green : V.pink}` }} />
                    </div>
                  )}
                  </Fragment>
                );
              })}</div>
            </div>
          );
        })}

        {rows.every(r => r.played === 0) && (
          <div style={body("bodySm", { color: V.text2, textAlign: "center", padding: "2px 0 10px" })}>
            No second-half race scored yet, so everyone is level and the order is scoring average.
          </div>
        )}

        {fixtures.race && (
          <div style={body("bodySm", { color: V.text2, textAlign: "center", padding: "0 0 8px" })}>
            Next up: round {fixtures.race.round}, {fixtures.race.race_name}.
          </div>
        )}
      </div>
    </div>
  );
}
