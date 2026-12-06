import { useEffect, useState } from "react";
import { supabase, selectAll } from "./supabaseClient";
import { buildTeamTable, rankByAverage, FIRST_H2_ROUND } from "./teamTable";
import { buildPlayerTable, placesBy, seasonKey } from "./playerTable";
import { displayOf, shortOf, codeOf } from "./teams";
import { currentRace } from "./raceTimes";
import { boxBoxLine, boxBoxSide } from "./pitStop";
import { buildLean } from "./needleLean";

// The week, for real. Everything the Home page needs about the next race, who
// you are playing, and whether the picks are in.
//
// It returns the same shape the hardcoded snapshot had, so the components that
// read it did not have to change. What it does not return is what the snapshot
// invented: the running order, the lap count, the F1 points table and the
// circuit's character. Those have no source, and a page that makes them up is
// worse than a page that leaves them out.

// home_team_id IS the OVER seat. Home carries no other meaning.
const sideOf = (fixture, teamId) => (fixture.home_team_id === teamId ? "OVER" : "UNDER");

export function useLeague(currentUser, { round = null } = {}) {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    if (currentUser === null) { setState({ loading: true, skipped: true }); return; }
    let alive = true;
    (async () => {
      try {
        const [players, teams, races, scores, schedule] = await Promise.all([
          supabase.from("players").select("id,name,photo_url"),
          supabase.from("teams").select("*"),
          supabase.from("races").select("*").order("round"),
          selectAll("scores", "*"),
          supabase.from("schedule").select("*"),
        ]).then(rs => rs.map(r => r.data || []));

        // The stop itself, once it has happened.
        const results = (await supabase.from("results").select("race_id,pit_stop_time")).data || [];

        // The championship, refreshed by the Monday cron. Empty is fine: the
        // driver cards fall back to a dash rather than a made-up number.
        const standings = (await supabase.from("driver_standings")
          .select("driver,points").order("position")).data || [];

        // The next race is the earliest whose deadline has not passed. Once it
        // has, this is still the race being run, so the page keeps showing that round.
        const now = new Date().toISOString();
        const scored = new Set(scores.map(s => s.race_id));
        // A pinned round is for looking at a week that has already been played.
        const race = round != null
          ? races.find(r => r.round === round)
          : currentRace(races, scored);

        const me = players.find(p => p.name === currentUser) || null;
        const myTeamRow = me ? teams.find(t => t.player1_id === me.id || t.player2_id === me.id) : null;
        const mateId = myTeamRow ? [myTeamRow.player1_id, myTeamRow.player2_id].find(id => id !== me.id) : null;
        const teammate = mateId ? players.find(p => p.id === mateId) || null : null;

        // Season table for the form numbers, second-half table for the points.
        const db = { teams, races, scores, schedule };
        const season = buildTeamTable(db, { fromRound: 1, toRound: 99 });
        const half = buildTeamTable(db, { fromRound: FIRST_H2_ROUND, toRound: 99 });
        const avgRank = Object.fromEntries(rankByAverage(season).map(r => [r.id, r.avgRank]));
        // Each player's own scoring average, for the two names on a team card.
        const playerTable = buildPlayerTable({ players, teams, races, scores });
        const byPlayer = Object.fromEntries(playerTable.map(r => [r.id, r]));
        // Rank on scoring average across all 48, the same as the player
        // standings, so a rank shown here means what it means there.
        const playerRank = placesBy(playerTable, seasonKey);
        const seasonOf = Object.fromEntries(season.map(r => [r.id, r]));
        const halfOf = Object.fromEntries(half.map(r => [r.id, r]));
        // Places share on level points, the same as the team standings page,
        // so the two never disagree. Everybody on nought is everybody in first.
        const placeOf = {};
        ["championship", "second"].forEach(div => {
          const list = half.filter(r => r.division === div);
          list.forEach((r, i) => {
            placeOf[r.id] = (i > 0 && list[i - 1].pts === r.pts) ? placeOf[list[i - 1].id] : i + 1;
          });
        });

        const fixture = myTeamRow
          ? schedule.find(m => m.race_id === race.id &&
              (m.home_team_id === myTeamRow.id || m.away_team_id === myTeamRow.id))
          : null;
        const oppRow = fixture
          ? teams.find(t => t.id === (fixture.home_team_id === myTeamRow.id
              ? fixture.away_team_id : fixture.home_team_id))
          : null;

        // What the four people in this matchup have guessed on the pit stop all
        // season, split by the side they held. Only rounds whose deadline has
        // gone, so nothing from an open week is read, and only these four, so
        // the read never meets the 1000 row cap.
        const leanIds = [myTeamRow, oppRow].filter(Boolean)
          .flatMap(t => [t.player1_id, t.player2_id]).filter(Boolean);
        const closed = races.filter(r => r.id !== race.id &&
          (scored.has(r.id) || (r.pick_deadline && r.pick_deadline <= now))).map(r => r.id);
        const pastPicks = leanIds.length && closed.length
          ? (await supabase.from("picks").select("*")
              .in("player_id", leanIds).in("race_id", closed)).data || []
          : [];
        const leanOf = buildLean({ picks: pastPicks, schedule, teams });

        const teamShape = (row) => {
          if (!row) return null;
          const s = seasonOf[row.id], h = halfOf[row.id];
          const [p1, p2] = [row.player1_id, row.player2_id].map(id => players.find(p => p.id === id));
          return {
            id: row.id,
            name: displayOf(row.name),
            short: shortOf(row.name),
            code: codeOf(row.name),
            division: row.division_h2 || row.division,
            champPts: h ? h.pts : 0,
            place: placeOf[row.id] || null,
            record: s ? (s.d > 0 ? `${s.w}-${s.l}-${s.d}` : `${s.w}-${s.l}`) : "0-0",
            avg: s ? s.avg : 0,
            avgRank: avgRank[row.id] || null,
            logo: row.logo_url || null,
            players: [p1, p2].filter(Boolean).map(p => ({
              name: p.name, photo: p.photo_url || null,
              avg: byPlayer[p.id] ? byPlayer[p.id].avg : 0,
              rank: playerRank[p.id] || null,
              lean: leanOf[p.id] || null,
            })),
          };
        };

        // Who has actually submitted for this race.
        const teamIds = [myTeamRow, oppRow].filter(Boolean).flatMap(t => [t.player1_id, t.player2_id]);
        const picks = teamIds.length
          ? (await supabase.from("picks").select("*").eq("race_id", race.id).in("player_id", teamIds)).data || []
          : [];
        const pickOf = Object.fromEntries(picks.map(p => [p.player_id, p]));
        // Declared here rather than further down: the projections below read it,
        // and a const used above its own declaration throws at run time and
        // compiles clean.
        const locked = race.pick_deadline ? race.pick_deadline <= now : false;

        // ── Projections ──────────────────────────────────────────
        // What a week is worth before it is run.
        //
        // The driver points come from the drivers you picked, so the number
        // moves when the picks do. The four bonuses cannot: nothing about a
        // pick says whether the order will come in, so those are how often you
        // have earned each of them, which is the only honest predictor of a
        // thing you either get or you do not.
        //
        // Prior rounds only, throughout. Averaging in the race you are
        // predicting is predicting with the answer.
        const roundOfRace = {};
        races.forEach(r => { roundOfRace[r.id] = r.round; });
        const earlier = scores.filter(x => roundOfRace[x.race_id] != null
          && roundOfRace[x.race_id] < race.round);

        const byDriver = {};
        earlier.forEach(x => {
          let d = x.driver_pts;
          if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
          if (!d) return;
          // Keyed by race, so a driver forty people picked in one round counts
          // once. Points per round, never per pick.
          Object.entries(d).forEach(([name, v]) => {
            (byDriver[name] || (byDriver[name] = {}))[x.race_id] = v;
          });
        });
        const driverAvg = {};
        Object.entries(byDriver).forEach(([n, m]) => {
          const v = Object.values(m);
          driverAvg[n] = { avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10,
                           rounds: v.length };
        });

        // Everyone's picks, which only exist to be read once the deadline has
        // gone. Before it, a projected place would be built out of picks nobody
        // is allowed to see.
        const allPicks = locked
          ? (await supabase.from("picks")
              .select("player_id,finishing_order,top_pick,best_finish,pit_guess")
              .eq("race_id", race.id)).data || []
          : [];
        const bonusAvg = {};
        earlier.forEach(x => {
          const b = bonusAvg[x.player_id] || (bonusAvg[x.player_id] =
            { order: 0, best: 0, needle: 0, n: 0 });
          b.order += x.order_bonus || 0; b.best += x.best_finish_bonus || 0;
          b.needle += x.pit_individual_pts || 0;
          b.n += 1;
        });
        const topPool = new Set(race.top_drivers || []);
        const projectOne = (p) => {
          const b = bonusAvg[p.player_id];
          if (!b || !b.n || !p.finishing_order) return null;
          let top = 0, mid = 0;
          p.finishing_order.slice(0, 5).forEach(n => {
            const a = driverAvg[n] ? driverAvg[n].avg : 0;
            if (topPool.has(n)) top += a; else mid += a;
          });
          // No bonus yet: it is not a thing you earn at some rate, it is paid
          // for finishing in the top ten, so it cannot be known until everyone
          // is ranked.
          const parts = { top, mid, best: b.best / b.n, order: b.order / b.n,
                          needle: b.needle / b.n, bonus: 0 };
          return { id: p.player_id, parts,
                   pre: top + mid + parts.best + parts.order + parts.needle };
        };
        const projected = allPicks.map(projectOne).filter(Boolean)
          .sort((a, b) => b.pre - a.pre);
        let pp = 0, ppv = null, projPlace = {};
        projected.forEach((x, i) => {
          if (x.pre !== ppv) { pp = i + 1; ppv = x.pre; }
          projPlace[x.id] = pp;
        });
        // Ten for first down to one for tenth, and nothing below. Ranking on
        // the score before the bonus is what makes this answerable at all, and
        // the order survives it: a falling bonus added to a falling score
        // cannot reorder anybody.
        projected.forEach(x => {
          const place = projPlace[x.id];
          x.parts.bonus = place <= 10 ? 11 - place : 0;
          x.total = x.pre + x.parts.bonus;
        });
        const r1 = (x) => Math.round(x * 10) / 10;

        // What everyone else did. Only knowable after the deadline, and nobody
        // looks at it again once the race has run, so it belongs to exactly one
        // screen.
        const tally = (get) => {
          const c = {};
          allPicks.forEach(p => { const k = get(p); if (k != null) c[k] = (c[k] || 0) + 1; });
          return Object.entries(c).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
        };
        const drivers = {};
        allPicks.forEach(p => (p.finishing_order || []).slice(0, 5)
          .forEach(d => { drivers[d] = (drivers[d] || 0) + 1; }));
        const guesses = allPicks.map(p => Number(p.pit_guess))
          .filter(x => !Number.isNaN(x)).sort((a, b) => a - b);
        const myGuess = me && pickOf[me.id] ? Number(pickOf[me.id].pit_guess) : null;
        // Which side of the line every player is on. home_team_id is the OVER
        // seat, so it comes off the fixture their team is in, not off anything
        // about them.
        const sideOfPlayer = {};
        teams.forEach(t => {
          const fx = schedule.find(m => m.race_id === race.id &&
            (m.home_team_id === t.id || m.away_team_id === t.id));
          if (!fx) return;
          [t.player1_id, t.player2_id].filter(Boolean)
            .forEach(id => { sideOfPlayer[id] = sideOf(fx, t.id); });
        });
        const nameOf = Object.fromEntries(players.map(p => [p.id, p.name]));
        const photoOf = Object.fromEntries(players.map(p => [p.id, p.photo_url || null]));
        const myPickRow = me ? pickOf[me.id] : null;
        const midPool = new Set(race.mid_drivers || []);
        const bestOrder = (k) => Number(String(k).replace(/\D/g, "")) || 99;

        const field = allPicks.length ? {
          in: allPicks.length, of: players.length,
          topPick: tally(p => p.top_pick),
          // The midfield pool, ranked by how many took each. The top pool has
          // its own list above, so this is the other seven and nothing else.
          mid: Object.entries(drivers).filter(([k]) => midPool.has(k))
            .map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || a.k.localeCompare(b.k)),
          // P1 to P10, not most-called first. It is a scale, and a scale out of
          // order is a bar chart of nothing.
          bestFinish: tally(p => p.best_finish).sort((a, b) => bestOrder(a.k) - bestOrder(b.k)),
          guesses,
          needle: guesses.length ? {
            lo: guesses[0], hi: guesses[guesses.length - 1],
            median: guesses[Math.floor(guesses.length / 2)],
            mine: Number.isNaN(myGuess) ? null : myGuess,
          } : null,
          // Everyone's guess, lowest first, with the side they are guessing for.
          stops: allPicks.map(p => ({
            name: nameOf[p.player_id] || "?", photo: photoOf[p.player_id],
            guess: Number(p.pit_guess),
            side: sideOfPlayer[p.player_id] || null,
            mine: !!(me && p.player_id === me.id),
          })).filter(x => !Number.isNaN(x.guess)).sort((a, b) => a.guess - b.guess),
          // What the week paid everyone, once it has been scored.
          earned: scores.filter(x => x.race_id === race.id).map(x => ({
            name: nameOf[x.player_id] || "?", photo: photoOf[x.player_id],
            total: (x.top_pick_pts || 0) + (x.midfield_pts || 0) + (x.order_bonus || 0) +
              (x.best_finish_bonus || 0) + (x.pit_individual_pts || 0) + (x.weekly_bonus_pts || 0),
            mine: !!(me && x.player_id === me.id),
          })).sort((a, b) => b.total - a.total),
          // What you did, so the lists can point at you.
          mine: myPickRow ? {
            topPick: myPickRow.top_pick,
            mid: (myPickRow.finishing_order || []).filter(d => midPool.has(d)),
            bestFinish: myPickRow.best_finish,
          } : null,
        } : null;
        const myProj = me ? projected.find(x => x.id === me.id) : null;
        const projection = myProj ? {
          parts: Object.fromEntries(Object.entries(myProj.parts).map(([k, v]) => [k, r1(v)])),
          total: r1(myProj.total), place: projPlace[me.id], of: projected.length,
        } : null;
        // What each player put on the board this round. The four parts are the
        // ones that count toward the matchup; the needle and the weekly bonus
        // are the individual game and are not in here.
        const scoreOf = {};
        scores.filter(x => x.race_id === race.id).forEach(x => {
          scoreOf[x.player_id] = {
            top: x.top_pick_pts || 0,
            mid: x.midfield_pts || 0,
            best: x.best_finish_bonus || 0,
            order: x.order_bonus || 0,
            boxBox: x.pit_matchup_pts || 0,
          };
          const v = scoreOf[x.player_id];
          v.total = v.top + v.mid + v.best + v.order;
        });
        // A picks row is stored as top_pick / finishing_order / best_finish /
        // pit_guess; the page was written against the snapshot's shape. Map it
        // once here rather than teach every component both names.
        const asPick = (row) => row && ({
          topPick: row.top_pick,
          order: row.finishing_order || [],
          bestFinish: row.best_finish,
          pitGuess: Number(row.pit_guess),
        });

        // The week just gone, for the home page to keep showing until picks for
        // the next one are in. Only the box score: teams, seats, both totals and
        // who won. Everything richer already lives in the weekly deck.
        //
        // It fetches its own four guesses. `picks` above is scoped to the
        // current race, so reusing it left the previous week with no BOX BOX
        // line and a 55-55 draw where the team had actually won 60-54.
        const previous = await (async () => {
          if (!myTeamRow) return null;
          const played = races
            .filter(r => r.round < race.round && scored.has(r.id))
            .sort((a, b) => b.round - a.round)[0];
          if (!played) return null;
          const fx = schedule.find(f => f.race_id === played.id &&
            (f.home_team_id === myTeamRow.id || f.away_team_id === myTeamRow.id));
          if (!fx) return null;
          const homeTeam = teams.find(t => t.id === fx.home_team_id) || null;
          const awayTeam = teams.find(t => t.id === fx.away_team_id) || null;
          const seatIds = t => (t ? [t.player1_id, t.player2_id].filter(Boolean) : []);
          const four = [...seatIds(homeTeam), ...seatIds(awayTeam)];
          const rows = scores.filter(x => x.race_id === played.id);
          const half = t => seatIds(t).reduce((a, id) => {
            const r = rows.find(x => x.player_id === id);
            return a + (r ? (r.top_pick_pts || 0) + (r.midfield_pts || 0)
              + (r.order_bonus || 0) + (r.best_finish_bonus || 0) : 0);
          }, 0);

          const rr = (results || []).find(x => x.race_id === played.id);
          const stop = rr && rr.pit_stop_time != null ? Number(rr.pit_stop_time) : null;
          const lastPicks = four.length
            ? (await supabase.from("picks").select("player_id,pit_guess")
                .eq("race_id", played.id).in("player_id", four)).data || []
            : [];
          const side = boxBoxSide(stop, boxBoxLine(lastPicks.map(x => x.pit_guess)));
          const ob = side === "OVER" ? 5 : side === "UNDER" ? -1 : 0;
          const ub = side === "UNDER" ? 5 : side === "OVER" ? -1 : 0;
          const homeTotal = half(homeTeam) + ob, awayTotal = half(awayTeam) + ub;
          const iAmHome = fx.home_team_id === myTeamRow.id;
          const mineTotal = iAmHome ? homeTotal : awayTotal;
          const theirTotal = iAmHome ? awayTotal : homeTotal;
          const oppTeamRow = iAmHome ? awayTeam : homeTeam;
          return {
            race: { round: played.round, name: played.race_name },
            myTeam: teamShape(myTeamRow), opp: teamShape(oppTeamRow),
            mineTotal, theirTotal,
            under: iAmHome ? "theirs" : "mine",
            won: mineTotal > theirTotal, drew: mineTotal === theirTotal,
          };
        })();

        // The round after this one, once its pool is drawn and while its
        // deadline is ahead. The result of a race holds the home page until
        // the Wednesday after it, and the next pool is drawn on the Tuesday,
        // so for a day the page is about last week while picks for next week
        // are open. This is what the box on top of the result reads.
        const next = (() => {
          const n = races.find(r => r.round === race.round + 1);
          if (!n || !(n.top_drivers || []).length || !(n.mid_drivers || []).length) return null;
          if (!n.pick_deadline || n.pick_deadline <= now) return null;
          return { id: n.id, round: n.round, name: n.race_name, deadline: n.pick_deadline };
        })();
        if (next && me) {
          const mine = (await supabase.from("picks").select("player_id")
            .eq("race_id", next.id).eq("player_id", me.id)).data || [];
          next.picked = mine.length > 0;
        }

        if (!alive) return;
        setState({
          loading: false,
          previous,
          next,
          me: currentUser,
          playerId: me ? me.id : null,
          myTeam: teamShape(myTeamRow),
          // Ten weeks of form for the opponent card, oldest first.
          oppWeeks: oppRow && seasonOf[oppRow.id] ? seasonOf[oppRow.id].weeks : [],
          teammate: teammate ? teammate.name : null,
          opp: teamShape(oppRow),
          side: fixture && myTeamRow ? sideOf(fixture, myTeamRow.id) : null,
          race: {
            id: race.id, round: race.round, name: race.race_name,
            date: race.race_date, deadline: race.pick_deadline,
            pitQuestion: race.pit_stop_question || null,
          },
          pools: {
            top: race.top_drivers || [],
            mid: race.mid_drivers || [],
          },
          myPick: me ? asPick(pickOf[me.id]) || null : null,
          matePick: mateId ? asPick(pickOf[mateId]) || null : null,
          // The four seats in this matchup, in team order. Picks are only
          // filled in once the deadline has gone: before that nobody outside
          // your own team can see them, which is the same rule PickIntel uses.
          // Your own week, the individual game. Wider than the matchup score:
          // it counts the needle and the weekly bonus, and it leaves out BOX
          // BOX, which is a team result and not yours. Same sum playerTable
          // uses, so the number here and the number on /players agree.
          mine: (() => {
            if (!me) return null;
            const roundOf = {};
            races.forEach(r => { roundOf[r.id] = r.round; });
            const tot = x => (x.top_pick_pts || 0) + (x.midfield_pts || 0) +
              (x.order_bonus || 0) + (x.best_finish_bonus || 0) +
              (x.pit_individual_pts || 0) + (x.weekly_bonus_pts || 0);
            const row = scores.find(x => x.race_id === race.id && x.player_id === me.id);
            if (!row) return null;

            // Where you came that week, among everyone who scored it. Ties
            // share a place, so two people on 44 are both 5th.
            const wk = scores.filter(x => x.race_id === race.id)
              .map(x => ({ id: x.player_id, t: tot(x) }))
              .sort((a, b) => b.t - a.t);
            let p = 0, prev = null, placeOfWk = {};
            wk.forEach((x, i) => { if (x.t !== prev) { p = i + 1; prev = x.t; } placeOfWk[x.id] = p; });

            // The season with this race in it and the season without, so the
            // card can say what the week did rather than only where you stand.
            const through = (maxRound) => {
              const agg = {};
              scores.filter(x => roundOf[x.race_id] != null && roundOf[x.race_id] <= maxRound)
                .forEach(x => {
                  const a2 = agg[x.player_id] || (agg[x.player_id] = { pts: 0, n: 0 });
                  a2.pts += tot(x); a2.n += 1;
                });
              const rows = Object.entries(agg).map(([id, a2]) => ({ id, avg: a2.pts / a2.n }))
                .sort((a, b) => b.avg - a.avg);
              let q = 0, pv = null, rank = {};
              rows.forEach((x, i) => { if (x.avg !== pv) { q = i + 1; pv = x.avg; } rank[x.id] = q; });
              const own = agg[me.id];
              return own ? { avg: Math.round((own.pts / own.n) * 10) / 10, rank: rank[me.id] } : null;
            };
            const now = through(race.round), before = through(race.round - 1);

            // Where you came on each part. A rank on a part you scored nothing
            // in is not a rank: in round 9 nobody took a needle point, so all
            // 48 tie and everyone is "1st". Those come back null.
            const COL = { top: "top_pick_pts", mid: "midfield_pts",
              best: "best_finish_bonus", order: "order_bonus",
              needle: "pit_individual_pts", bonus: "weekly_bonus_pts" };
            const rankOn = (val) => {
              const rows = scores.filter(x => x.race_id === race.id)
                .map(x => ({ id: x.player_id, v: val(x) })).sort((a, b) => b.v - a.v);
              let q = 0, pv = null, out = {};
              rows.forEach((x, i) => { if (x.v !== pv) { q = i + 1; pv = x.v; } out[x.id] = q; });
              return out[me.id];
            };
            const ranks = { total: rankOn(tot) };
            Object.entries(COL).forEach(([k, col]) => {
              ranks[k] = (row[col] || 0) === 0 ? null : rankOn(x => x[col] || 0);
            });
            return {
              ranks,
              parts: {
                top: row.top_pick_pts || 0, mid: row.midfield_pts || 0,
                best: row.best_finish_bonus || 0, order: row.order_bonus || 0,
                needle: row.pit_individual_pts || 0, bonus: row.weekly_bonus_pts || 0,
              },
              total: tot(row),
              place: placeOfWk[me.id], of: wk.length,
              avg: now ? now.avg : null, rank: now ? now.rank : null,
              avgBefore: before ? before.avg : null, rankBefore: before ? before.rank : null,
            };
          })(),
          // What each driver averages a round, over the rounds they were in a pool
          // before this one. Points per round, never per pick: 48 people
          // picking the same driver in one round is one race and not 48
          // samples, which is the number the recap got wrong on sight.
          //
          // Prior rounds only. Averaging in the race you are predicting is
          // predicting with the answer.
          driverAvg,
          projection,
          field,
          // The league's own tables, so /league can lay out every matchup of
          // the round off the same read instead of a second one.
          db: { players, teams, races, scores, schedule },
          // Whether Admin has run this race yet. Everything that used to ask
          // "is there a score on this seat" now asks this once.
          scored: scores.some(x => x.race_id === race.id),
          teamBoxBox: {
            mine: myTeamRow && scoreOf[myTeamRow.player1_id] ? scoreOf[myTeamRow.player1_id].boxBox : 0,
            theirs: oppRow && scoreOf[oppRow.player1_id] ? scoreOf[oppRow.player1_id].boxBox : 0,
          },
          seats: [myTeamRow, oppRow].filter(Boolean).flatMap(t =>
            [t.player1_id, t.player2_id].filter(Boolean).map(id => {
              const p = players.find(x => x.id === id);
              const own = myTeamRow && t.id === myTeamRow.id;
              const visible = own || locked;
              return {
                id, name: p ? p.name : "?", photo: p ? p.photo_url : null,
                mine: Boolean(me && id === me.id),
                ours: Boolean(own),
                team: displayOf(t.name),
                picked: Boolean(pickOf[id]),
                // The randomizer made these, after the deadline. Marked so the
                // matchup can say so; the pick itself scores like any other.
                auto: Boolean(pickOf[id] && pickOf[id].auto),
                pick: visible ? asPick(pickOf[id]) || null : null,
                score: visible ? scoreOf[id] || null : null,
              };
            })),
          picksIn: {
            me: Boolean(me && pickOf[me.id]),
            mate: Boolean(mateId && pickOf[mateId]),
          },
          f1Points: Object.fromEntries(standings.map(d => [d.driver, d.points])),
          // What each driver scored this round. driver_pts is written per player
          // but a driver is worth the same to everyone who has him, so the four
          // cards merge into one map. Stored as a JSON string, so it is parsed
          // before use.
          driverPts: (() => {
            const out = {};
            scores.filter(x => x.race_id === race.id).forEach(x => {
              let d = x.driver_pts;
              if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
              if (d) Object.entries(d).forEach(([k, v]) => { out[k] = v; });
            });
            return out;
          })(),
          // The order the rooting board reads down. Before a race there is no
          // grid to use, because nothing here has qualifying, so it is the
          // championship: the nearest thing to a form guide the app has.
          order: standings.map(d => d.driver),
          orderIs: "championship",
          // How many of each side picked each driver. Two means both teammates
          // have him and he scores twice for that team. Only meaningful once
          // the deadline has gone and the other side's picks are visible.
          counts: (() => {
            const mine = {}, theirs = {};
            const add = (bag, pick) => (pick ? pick.finishing_order || [] : [])
              .forEach(d => { bag[d] = (bag[d] || 0) + 1; });
            if (myTeamRow) [myTeamRow.player1_id, myTeamRow.player2_id].forEach(id => add(mine, pickOf[id]));
            if (oppRow && locked) [oppRow.player1_id, oppRow.player2_id].forEach(id => add(theirs, pickOf[id]));
            return { mine, theirs };
          })(),
          // The needle. The constructor comes out of the question itself, which
          // is the only place it is written down.
          boxBox: {
            line: boxBoxLine([myTeamRow, oppRow].filter(Boolean)
              .flatMap(t => [t.player1_id, t.player2_id])
              .map(id => pickOf[id] && pickOf[id].pit_guess)),
            // How many of the four have not been entered. The line is an
            // average, so it is not final while anyone is missing.
            waitingOn: [myTeamRow, oppRow].filter(Boolean)
              .flatMap(t => [t.player1_id, t.player2_id])
              .filter(id => id && !pickOf[id]).length,
            // The real stop, when there is one. Anything past the dial's top
            // end is pinned there: 8.2 seconds is still just "way over".
            stop: (() => {
              const r = results.find(x => x.race_id === race.id);
              const t = r && r.pit_stop_time != null ? Number(r.pit_stop_time) : null;
              return t == null || Number.isNaN(t) ? null : t;
            })(),
            side: fixture && myTeamRow ? sideOf(fixture, myTeamRow.id) : null,
            team: (race.pit_stop_question || "").replace(/['\u2019]s?\s+first pit stop.*$/i, "") || null,
            guesses: {},
          },
          // Before the deadline nobody's picks are public, so an opponent's
          // BOX BOX guesses cannot be shown. PickIntel gates on the same thing.
          locked,
        });
      } catch (e) {
        console.error(e);
        if (alive) setState({ loading: false, error: true });
      }
    })();
    return () => { alive = false; };
  }, [currentUser, round]);

  return state;
}
