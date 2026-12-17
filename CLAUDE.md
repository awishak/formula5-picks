# Formula 5 (F5)

Fantasy Formula 1 pick'em league. Custom web app I built and maintain. This file is the context for working on the codebase. Recap workflow lives in docs/recaps.md. Team lore lives in docs/F5_Team_Lore.md. A live in-race /schedule was designed and parked 2026-08-23; docs/live-page.md holds it.

## Stack

React + Vite frontend. Supabase backend (Postgres + RLS). Deployed on Vercel.

## File map

Admin.jsx: scoring logic, Driver Pools tab with dropdown selectors.
firstStop.js: who made the stop the pit question is about, and on which lap, off OpenF1 in the browser and cached in localStorage. teamOfQuestion (Admin uses it too), firstStopOf, stopLabel ("Haas, Ocon, Lap 14") and useFirstStop. Pit rows with over a minute in the lane are red-flag or start artefacts and are skipped; stop_duration is empty on 2026 rows, so the stop is the team's first by lap, and the time is always Andrew's from results. **"BOX BOX line" is called "Your Matchup's Line" everywhere since 2026-09-13**, footnoted "*Your Matchup's Line is the average of your four pit stop picks." in italic blue under both charts; the points are still BOX BOX points. On Home (BoxBoxScore in VegasHome.jsx) and the deck (BoxBoxStrip in Weekly.jsx) the stop is a big dot, green on your side, pink on theirs, blue on a push.
pitStop.js: the pit stop at two precisions, and the only copy. Pure. boxBoxLine and boxBoxSide settle the team game to the **hundredth**: the line is the four guesses averaged and rounded to two places, and level with the stop to the hundredth is a push. needlePoints settles the individual game to the **tenth**: the stop is rounded to one place, 5 for on it and one fewer each tenth off. Set by Andrew 2026-09-13. Admin, weekly.js, useLeague.js, VegasHome and Weekly.jsx all read it; never compare a stop to a line with a bare `>` again.
needleLean.js: what a player guesses on the pit stop by the side they held. Pure. buildLean({ picks, schedule, teams }) gives each player an average and a count for OVER weeks and for UNDER weeks, whole season, randomizer picks left out. useLeague.js reads the past picks of the four people in the matchup, closed rounds only, and puts `lean` on each of a team's players. The two player tiles in the Home opponent card show the side the opponent holds this week, labelled "Average under selection" or "Average over selection", Andrew's wording 2026-09-29.
MyPicks.jsx: 22-driver finishing order grid.
PracticePicks.jsx: practice/preview picks UI.
SchedulePage.jsx: THE schedule page, at /schedule. The round, every matchup in it, on the Vegas look. Which round it opens on comes from scheduleRace() in raceTimes.js.
Schedule.jsx: the OLD schedule, unrouted, at ?page=schedule-v1. Dynamic recap button, reads pick_deadline. Editing this file does not change /schedule; that mistake cost a round trip on 2026-08-28.
raceTimes.js: when each race starts and how to say that out loud. RACE_UTC, raceTimePT, whenPT, raceStartMs, raceHandoverMs, currentRace (the week the app is on: a round holds until the Wednesday after it at 6am Pacific, set 2026-09-07; it was 48h after lights out) and scheduleRace (the week /schedule is on, which is different on purpose; see below).
PickIntel.jsx: pick intel display, depends on canonical driver names for headshots and color chips.
drivers.js: canonical driver identity. Names, teams, cached headshot URLs, name aliases, the useOpenF1Drivers hook and findDriver. Single source of truth for anything driver-shaped.
teams.js: canonical team identity. Full name (matches teams.name in Supabase), short name for tight spots, three-letter code for URLs. Single source of truth for anything team-shaped. Codes are part of the URL scheme, so changing one breaks a link.
teamTable.js: the team game computed. Pure, no React and no Supabase, so any page can render a standings row without growing a second copy of the scoring rules. buildTeamTable, rankByAverage, nextFixtures, TIEBREAKS. Also buildTeamPower, the team Power Index: weights set by Andrew 2026-09-09, 30% season scoring average, 20% last five, 20% last two, 20% wins in the last five with a draw as half, 10% strength of schedule stretched so the easiest run of opponents in the league is 0 and the hardest is 10. A perfect week is 100 points, fixed, and the five parts make a raw mark against it. **The rating is that mark graded on a curve**, set 2026-09-09 when the raw marks ran 82 to 45 and Andrew wanted teams in the low 90s and teams in the F range: the league average is 75 and every 10 points is one standard deviation of the league that week, so the number reads like a grade and is relative to the league. The curve reorders nobody. `raw` stays on the row. Built for this round and the one before so a place carries its move. Ranked across all 24 teams, never within a division.
playerTable.js: the individual game computed. Pure. buildPlayerTable, placesBy. The individual score is wider than the team score: it includes pit_individual_pts and weekly_bonus_pts, which the team score leaves out.
PlayersPage.jsx: the individual standings at /players, on the Vegas look. Same skeleton as TeamsPage. Ranked on points a race, which is also the big number. Trophies are a placing among everyone who scored that week: gold, silver, bronze, and a dot for a top ten that was not a podium, so nothing is counted twice. PlayerStandings.jsx is the old one, unrouted, at ?page=player-standings-v1.
PowerPage.jsx: the team Power Rankings at /power, on the Vegas look, reached from the More page. Same skeleton as TeamsPage: one row a team with place, move since last round, division tag, record, last five and the rating out of 100, then a write-up on every team. PowerBoard is the presentational half, so scripts/smoke-power.jsx renders it without a network. Computes nothing.
powerNotes.js: the write-ups, one short paragraph a team the way ESPN runs theirs. Pure. buildPowerNotes(buildTeamPower(db), db). A headline off Andrew's TEAM_PUN bank in wire.js, the number with its rank, one colour sentence when the week has one (last time out, a teammate gap, or a schedule at either end of the league), and who is next. No lore and no restating the place or the move, which the row above already shows; cut to half on 2026-09-09. Phrasing choices are hashed off team and round, never random. Read the output with npm run peek:power before touching a sentence.
LeaguePage.jsx: Around the league, at /league?round=N, reached from the scored home. Every matchup of the round grouped by division, the champ points the round paid (moved off /schedule 2026-10-06, columns sized for three-digit scores), and the field: pit stop strip with the stop in gold, Top pick and Midfield with driver faces in team colours, Best finish as columns, What the week paid as a podium plus 4-10 with yours pinned, and every needle guess behind Show all. Reads useLeague, which now returns `db` and photos on the field lists. Defaults to the last scored round.
TeamsPage.jsx: the second-half team standings at /teams, on the Vegas look. Position, logo, code, record, next opponent, championship points, nothing else. TeamStandings.jsx is the first-half table, unrouted, still at ?page=team-standings-v1.
Rules.jsx: rules and glossary.
PlayerStandings.jsx: individual standings and player stats.
TeamStandings.jsx: team standings by championship points and division.
RaceResults.jsx: per-round results browser, individual/team tabs, weekly bonus points.
Strategy.jsx: Pit stop & BOX BOX tactics, pit-time reference pulled from 2025 sessions.
F1Calendar.jsx: race calendar with UTC start times, sprint/Saturday round flags.
Players.jsx: all players & team rosters, seasons-played descriptors, avatars.
App.jsx: app shell, routing, F1 starting-light bottom nav, player switcher on HomePage.
VegasHome.jsx: **the scored home carries the matchup again since 2026-11-09** (Andrew: the home page "kind of sucks when people are looking for how their matchup went after a race"): Make your picks for the next race once its pool is drawn, the race that was with both logos, totals and the four faces, then the BOX BOX strip and the four-hand board open on the page, then See the recap (/week?round=N, its own button now, the sign is no longer a button) and Around the league. Fernolo's seal at 220px above the sign when your own picks were randomized. The rooting card, Your week and The field stay off, which is what is left of the 2026-10-06 cut ("a bit busy"); the locked pre-race page is unchanged. VegasHome.jsx: the Second Half Vegas Refresh mockup. Neon kit plus the state-driven Home and rooting board. Hardcoded round-11 snapshot, touches no Supabase.
FinishPage.jsx: the close races, at /finish, built 2026-11-23 for the last two rounds and linked from the top of /teams and /players (FinishLink). One range chart a division (the bracket is the true best and worst place, the fill is the forecast, the ring is now), a table, bars for the title and for going up or down, the 8th against 5th comparison on second-half scoring average, and the player championship as points behind the leader. /teams also carries a Promoted line under 4th in the Second Division and a Relegated line under 8th in the Championship; /players carries the gap either side in Your season so far.
Andrew's corrections the same day, which the page now holds: no sentences explaining a chart (the legend is the reader's own team's row blown up: one tile for each place it can still finish, the chance in each, the logo on where it is now, then the three marks named once; the first try with callout lines he threw out), no number in a chip ("chips are for strings, not for projecting data": numbers go in Tiles), the reader's team lit in green everywhere, everything animates in (the fr- classes in the file's own CSS), logos and avatars on every row, and the player section gives the reader their chance of each place, Title, Top 3, Top 5 and Top 10, their season round by round with best and worst week, and a field chart of all 48 with each player's likely range.
Later the same day the page took its present order: the explainer of the last two weeks at the top in white (Explainer, Andrew's words from his message with the typos fixed), Your team (ladder with both teammates' faces, the place tiles, this week's matchup split on If you win and If you lose), the two divisions, 8th against 5th, Highest scoring (team season average, second-half average, biggest week, ties shown level), then the player section: the reader's odds of 1st, Top 3, Top 10 and Top 12, their season, Teammate battles on season points (the reader's own big, then the four closest in the league), the fights for the top 3, top 10 and top 12 (the top 12 line is his: a special status to be revealed going into the offseason), and Everyone's odds. No name is ever cut with an ellipsis; a long name wraps.
The page is titled TWO WEEKS LEFT (ONE WEEK LEFT after Qatar), opens on two numbered week boxes with the reader's matchup drawn in each (week 2 against a ? until Qatar is scored) and a promotion ladder, and the link on /teams and /players says The last two weeks ("close races" and "where you can finish" were his rejects). Section headings are Andrew's: Race for the Team Championship, Race for Promotion, Best Teammate Battles, Your Chances of a Strong Finish; Race to Avoid Relegation, Race for the Top 3, Race for the Top 12, Highest Scoring Teams and Everyone's Chances are Claude's in the same shape. The top 10 is off the page (the top 12 is the line that matters), the division table is gone, and the reader's places are a bar chart. Teams rank on `avgRaw`, the unrounded average, here and on /teams.
/fights is the same component with `view="fights"`: what everyone is fighting for, teams grouped by fight (title, stay up, promotion, and the settled ones as logos), players by the player championship, top 3 and top 12, then all 24 teammate battles. Built for Andrew 2026-11-23 and linked from nowhere. A team's fight comes from `teamKeys` (true best and worst place first, forecast only without it). Reworked the same day after "follow design principles and make it better": the reader's own card opens the page (logo, both faces, place, then every fight line for the team and the player with the picture beside it), each fight is `FightRows` in table order with 40px pictures, place and points on every row and the cut drawn as a dashed line (Relegated under 8th, Promoted under 4th, Top 3, Top 12), and only teammate battles between 15% and 85% get the full `Duel` card; the rest are `compact` rows in one card. Then Andrew: "we are presenting too much info. think of it like cards. 6 cards max, and then they can access more." So /fights now opens on six cards at most: the reader's own, then one a fight (team championship, stay up, promotion, top 12, teammate) showing the four nearest the line with the cut dashed between them, and a tap on a card opens that fight's whole list (`openFight` state, a back pill at the top). The player championship and the top 3 are behind the top 12 card, the settled teams behind stay up and promotion.
**The two-weeks-left deck, /stretch, built 2026-11-23 from Andrew's dictation.** `FinishPage` with `view="deck"`: six cards in the weekly deck's shell (`Card` from Weekly.jsx, one NEXT a card, no music). It is the gate for rounds 21 and 22 in place of the weekly recap (`STRETCH_ROUNDS` in App.jsx; `WEEK_SEEN_V[21] = "v2"` so everyone sees it once; after Qatar it shows again as ONE WEEK LEFT, his call: "i don't think we need the normal weekly recap next week, we'll just update this"). Round 23 goes back to WeeklyV2. Cards: 1 his opening sentence and `GapRow` for the reader and the reader's team (the one ahead, you, the one behind, the gaps drawn to scale); 2 the fight for the player championship; 3 race for the top 12 with his special-status sentence; 4 the team fights, the reader's division first (win the Championship Division, be relegated, be promoted, and "The Second Division has already been won by El Camino Rapido." when the leader cannot be caught); 5 the two closest teammate battles then the reader's own; 6 chance of each place with a % on every number, `DeltaBars` (score against the league's average score that week, a drawn cup on a podium week), then Make your picks and The last two weeks (/finish). Later the same day he moved the player championship card to fourth, after the top 12 and the teams ("harold's kinda wrapped it up"), with his line "Harold has run away with it." (shown when the leader is at 90% or more) and everyone with any chance of 1st listed, not only 2% and up. He likes the bell curve of the chance of each place. His rules for it: only players and teams with a 2% chance or more, plus the reader; **the top 3 is cut everywhere** (deck, /finish, /fights), and so are best single week and the plain week by week chart.
**The deck became "What are the odds?" on 2026-11-24**, replacing the six cards above (Andrew: "give people the odds for each thing happening", led by what is most relevant and most likely for the reader and their team, irrelevant ones left out, each on the graphic we already have). One card an odd: WHAT ARE THE ODDS, the event in his words on a sign, the chance at 76px, then the graphic. The eight, his list: win the player championship (FightRows, with his Harold line), finish top 12 (FightRows with the cut, his special-status sentence, scrolls), team wins the division (FightRows), team gets promoted or relegated (Legend, the team's chance of each place; promotion only in the Second Division, relegation only in the Championship), finish higher than your place last year (PlaceBars with `beat`, 2025's place off history.js, so a rookie has no such card), outscore your teammate (Duel), more wins against your teammate than losses (three or four Tiles and DeltaBars with `versus`, a level week grey). Three more the same day, his: you are on the highest scoring team at the end of the season (ScoreBars of the season average, all 24), your team has the best record at the end of the season (FightRows with the record now; wins with a draw as half, level on that the higher average, all 24, which is Claude's reading of "best record"), and you finish in last place (FightRows). Rules: an odd under 1% is not shown; **over 99% keeps its card** (Andrew: "over 99% should absolutely get cards of their own"; a first cut hid them); a reader left with fewer than three gets the likeliest of what was left out, the personal ones first, at whatever they are, 0% included (Andrew, for Brian Dong and Pavly Attalah: "include a couple things anyway"); the order is **open odds first, the ones over 99% after** (Andrew: "lead with open odds"), and inside each the prizes (the first five and the two season ones) then the personal four, the more likely first, which is Claude's reading and his to change. His corrections the same day: the promotion and relegation cards carry the division's rows under the Legend with **each team coloured by the zone it is in now** (`zoned`: green goes up, pink goes down, gold the 8th against 5th place, blue the rest; FightRows takes a `tone` on a row); **weeks won on the Duel card is a row of its own**, each side's count at 40px over its end of a 28px strip ("too small"); and **"Your chance of each place" is vertical** in the deck (`vertical` on PlaceBars: places down the card, the bar out to the right, a dashed line above last year's place), which makes that card scroll; /finish still draws the columns. **The lead card and the closers are his too, the same day** ("a more fun leading card"): **results first, then the odds** ("cant say what are the odds then show old results"; a first cut opened on the WHAT ARE THE ODDS sign over last week's result). The sign is the race that was, then the reader's avatar at 148px, his sentence "In Las Vegas, you dropped a little." (moved up a little, held your place; a move over three places says how many, Claude's words), P before to P now in the player table across the last scored race (`prevRows`, the table without that round) with Up n, Down n or Held your place and the week's score and place, then "Let's look at your odds over the last two weeks." (his second wording the same day). **The two closers below became one page later that day**, his: this week's race over `Versus` with both logos and places, the final week's race over the reader's logo against a dashed ?, "Final week matchup is yet to be determined.", then Make your picks and See more about the last two weeks (to /finish). The Race 12 sentence, the pills and "keep at it" came off the deck with that; the pills are still on /finish. **A second recording of Belize took the first one's place the same afternoon** (Andrew: "replace belize with this mp3 i just gave you"): `public/maximous-and-gawargious.mp3`, 120 seconds, is the top row of songs.js with Belize's cover. **The song is still called Belize.** The file he dropped was named "Maximous and Gawargious.mp3" and the row went out under that title until he corrected it the same day ("the f5 song is called Belize not maxmous"); only the file in public/ keeps that name, and the download hands it out as belize.mp3. The first recording is still on disk at `public/belize.mp3` and nothing plays it. What follows is Belize as first built. **Belize, the song for the last two weeks, 2026-11-24.** `public/belize.mp3`, 97 seconds, copied from the file Andrew dropped in the project root; the top row of songs.js, so the jukebox, the weekly deck's NEW SONG and its advert all follow. No line or review yet, his to write. The cover is `public/belize.jpg`, a 480px square cut from the middle of the 1344x768 still he sent ("hookah_still_6.5s.png"); he had dropped a video ("F1 Drivers At Hookah Lounge.mp4") as the cover first and took it back the same hour ("use pic not video"). **The odds deck's lead card offers it** in his words, "As you see your odds, listen to the new song Belize.", in a gold box with the cover and LISTEN TO BELIZE (PAUSE BELIZE while it plays); the box always sells `SONGS[0]`. The audio is themeSong.js's one Audio object, so it plays on through the deck and after it, and the jukebox button pauses it. **Round 21's seen flag went to `v3`** that evening (`WEEK_SEEN_V` in App.jsx), so everyone who had closed the first deck gets the odds deck once; fit.html, check.html and check-nav set all three spellings. **A team's place in the standings always carries its champ points** (Andrew, the same day): `Versus` prints them under the place, on the deck and on /finish, and FightRows already did. **Every odd ends in a question mark**, on its sign and in the list. **Everybody sees at least one team odd**, at 0% if it comes to that: the likeliest, and level on that, promotion or relegation first. After the odds comes Your odds, every odd on one line each (Fights at 17px), then two closers: this week's race with `Versus` and his sentence about the matchup being planned from Race 12, and the last race with his sentence, `SeedPills` (the six pills, the reader's lit), "All these points count towards your final score. So keep at it." and the two buttons, Make your picks and The last two weeks. With one round left the two closers are one. `Versus` and `SeedPills` were lifted out of Explainer, which draws them too. check-nav's gate walk carries enough optional NEXTs for a fifteen card deck. New on the forecasts, all drawn from the same runs in the same order so no other number moved: `moreWinsThanMate`, `h2h` and `last` on projectPlayers, `topScore` and `bestRecord` on project when it is handed `season`. GapRow is still in the file and nothing draws it. Nothing covers the deck in the smoke runs; it was read as text for all 48 and photographed at 393x852 and 375x667.
FinalPreview.jsx: the last-race previews at /final, built 2026-12-05 for round 23. A page to choose from three decks in the weekly deck's shell: `?deck=title` (TNT, Cal Aggie and East Bay for the Championship Division), `?deck=updown` (promotion and relegation) and `?deck=harold` (how Harold Gutmann won the player championship); `?card=` and `?player=` as on the other decks. Draws only what is in src/finalPreview.json, which `node scripts/final-quali.mjs` (qualifying orders off OpenF1) then `node --env-file=.env.local scripts/final-preview.mjs` write: 40,000 seeded runs of the race from the grid, every pick scored by Admin's rules. A player with no picks gets a random Fernolo hand each run, so rerun the second script when picks change. A chance out of the runs is never printed as a flat 0% or 100%; only the table can say that. FinalLink.jsx is the button, "Preview the last race", at the top of Home and /schedule while round 23 (`FINAL_ROUND`) is unscored. Nothing in the smoke runs covers the decks; they were photographed at 393x852 and spot-checked at 375x667.
SeasonDeck.jsx: **the deck checker for the end of year cards, at /deckcheck, built 2026-12-08** and linked from nowhere (Andrew: "everyone needs a card set to end the year. what their team did, what they did, where that left them for the season, and then cards about champs"; "not everyone should have the same cards", a player well out of it gets only their place, the teammate comparison, promoted or relegated with the division their team starts next season in and "*Teams pending", then the champs; "build this as what we call a deck checker"). Pick any player in the select at the top (`?player=` too) and every candidate card is drawn for them with the real tables on the odds deck's graphics, which FinishPage.jsx now exports at its foot (FightRows, Duel, DeltaBars, Tile, ScoreBars, zoneTone, FINISH_CSS). Each card carries who "Relevant to player" would mean (Claude's cut-offs, his to change), whether this player gets it, the three marks All / Relevant to player / No with Claude's pick tagged, and a note. The second pill at the top shows only that player's deck under the marks so far, an unmarked card following Claude's pick. **Every card has a plot, the same day** (Andrew: "use wording that is more personal ... 'you finished' and then their place in large numbers below. all center justified. keep it tight ... reveal on each one, with an animation? like, in reg letters: 'last year you finished x. This year you finished Big number' ... a kind of plot to them"): a card is a list of steps in `Plot`, centred, that arrive in turn once the card is on screen (sd-step in PLOT_CSS): `say` a line in regular letters, `big` the number, `sign` a name, then the graphic; a tap plays it again. "You finished", "Last year you finished", "Your team will start next season in the" and "*Teams pending" follow his words; every other line is Claude's in the same shape and his to correct. The checker's own name for a card is a blue chip under it, not a heading over it. **Andrew's line and six reveals, the same day** ("each card needs a line of commentary in my voice. like a big brother who is supportive but also likes to tease. also let's add some variety to the animations"): `say` on a card is his line, chosen by how that player did (ahead of or behind the teammate, up or down on last year, in or out of the top 12 and so on), drawn beside his face in a gold box after the reveal and before the graphic. **The lines are Claude's draft in that voice and his to rewrite**; complete sentences, first person, no fragments. The big number arrives one of six ways handed out in turn down the deck (`ANIMS`: slam, count, drop, flip, ignite, slide); counting up uses Count from Weekly.jsx and only suits a whole number or a place, so anything else in that slot drops in. `?player=` for somebody who has not closed their round 23 recap lands on the recap gate first, so change player with the select. **Who they are to him, and more lines** (Andrew, the same day: "more variety, more fun. more reference to who they are in relationship to me where possible"): `REL` in SeasonDeck.jsx holds who a player is to Andrew, **only what docs/F5_Team_Lore.md states** (19 of the 48: his daughter, his teammate, former students, the Fall 2022 public speaking pair, his first class in 2012, the SCU freshmen, the elementary school friends, the little league coaches, the SCU colleague and alum, the Bot); nobody else is guessed, so Theo, Heather, the Thompsons, the Coptic community and the rest get the general lines. `REL_LINE` is his line on the place card for each kind, one for the top half and one for the bottom. Where a situation has several lines the player's name picks (`one`), so two players in the same spot read differently and a reload does not change the line. Under the select, a gold chip shows what is on file and a box takes who that player is to him, saved under `f5_deckcheck_who` in the same browser; read both keys through Chrome. Faces and logos pop in (sd-pop). **Two rules for his lines, the same day** (Andrew, on the first relationship lines: "don't reference things so overtly, and also don't make up anything factual"): a line never states the relationship ("You're my daughter", "You took public speaking with me in 2022" both went); it only leans on it ("I'm proud of you, kid.", "I won't ask you to stand up and present this result.", "That's a good season, Coach."). And a line claims nothing the tables or the lore do not hold: no "I watched every week", "I've seen your picks", "you told me", no claim about what a division is like or what happens next year. A line may tease, hope or congratulate. **The races, the same day** (Andrew: "need to show the race for champ division champs. look at TNT's rise. gotta show that. gotta show how harold got where he is"): four cards in Champs, all marked for everyone. `champ-race` is the Championship Division's champ points after each race (RaceLines: the top three and the reader's team lit and named, the rest behind, lines draw themselves), how far apart the top three were with one race left and where the winner stood then. `champ-rise` is the biggest climb in that division, the lowest place a team sat in against where it finished (PlaceLine, 1st at the top), which is TNT Roku, 11th after race 18 to 2nd, with the run of full 25-point weeks counted. `champ-climb` and `champ-lead` are the champion's place in the standings after each race and the lead after each race from the day first place was taken (LeadBars). `titleRace` and `champRun` on ctx hold the numbers: a place after a round is the table rebuilt to that round (`toRound`), tiebreaks included, and the champion's numbers match finalPreview.json's. **Races are the standings played back, not line charts** (Andrew, 2026-12-12: "why are you not using the current standings style to show these animations instead of making something different"): `Replay` in SeasonDeck.jsx draws the same rows as `Shift` and steps through the rounds, the rows sliding to the order after each race and the points ticking, an "After race N" chip above; `framesOf` builds the frames (the top five plus whoever is pinned, each with its real place). champ-race, champ-rise (all twelve, from the low point on), champ-climb, champ-top and team-line use it; RaceLines, GapLines and PointsLines are gone. It starts off `PlotRun`, the context Plot gives its graphics, so a tap replays it. Only the last ten laps card still draws a line (PlaceLine), since it has one driver and no table, and the lead is still bars. A new graphic on these cards starts from Shift's rows. **The words are set like a summary, not like a paragraph** (Andrew, 2026-12-12: "i don't like the way the text sits on the page. it should have a more visual feel", "it's not the kind of text you'd see on a cool summary"): `say` no longer draws body type. A sentence is a headline (display face, 22px, 700, capitals, balanced), a line of 26 characters or fewer with no full stop is spaced small capitals against the big number, and `hot` lights every number and place inside either in Chakra Petch; `big` stands on a radial glow of its own colour. His gold line beside his face stays in body type. No heading or label was added. **A line says what the result meant to that player** (Andrew, 2026-12-12: "take all that text and actually make it interesting and relevant"): `stake` in buildCards is the sentence after a place, the top 12 line for anyone it touched (kept it, lost it, got in, 13th to 16th short of it), the margin for the champion, and otherwise the points to the player either side by name. The last race card opens on the move ("Abu Dhabi moved you from P7 to P12."), the champion card ends on how many races the reader outscored the champion in and the race first place was held from, the teammate card adds the share of the team's points, and highlights add a top 10 week when there is no podium, weeks above the league's average when that is most of them, and places gained on last year. All off the tables; nothing is characterised that the numbers do not show. The candidate cards outside the deck were not rewritten. **The marks live in his browser only**, localStorage `f5_deckcheck_v1` on whichever origin he marked on, `{ cardId: { pick, note, card, at } }`; read them through Chrome before building the real deck. The real deck is not built. Not drawn yet: odds two weeks ago against what happened, the BOX BOX record, first half against second half. docs/season-cards.html is the first picker, shapes only, superseded by this. **Transitions, 2026-12-09** (Andrew: "can you make the transition from one card to the next to be different? on one it's swipe, another swipe left, another press a button (with animation), another with a click your face, etc, have reasons for this", then "think about the theme. vegas race"): thirteen moves in `MOVES`, each a control (`Go`) plus the way the card leaves and the next arrives (go-out and go-in in `GO_CSS`): lights out, deal the card, pull the lever, tap your face, tap your team, overtake (swipe left), climb (swipe up), drop (swipe down), spin the wheel, pit stop (hold), checkered flag, switch on the sign, drop the needle. The reason for a move is what the NEXT card is about; `INTO` maps a card id to the move that leads into it, a card can carry its own (`go`: team-next is up when promoted, down when relegated), the first card always starts on the lights, and `kindsFor` never lets two cards in a row use the same move. Two new pills: **Play <name>'s deck** (`Play`, the player's deck one card at a time with the real handoffs) and **Transitions 13** (`MoveDemo`, every move on its own to try). Each move takes Keep or No and a note, saved in the same `f5_deckcheck_v1` under `go:<kind>`. The names, labels and reasons are Claude's and his to change. Swipes and the lever also answer a tap, because the checker page scrolls; in the real deck a card is a fixed frame and the swipe can sit on the card itself. The control's own animation at rest (the face beating, the flag waving) breaks the one flicker per screen rule on the Transitions list only. **Updates** is the fifth pill: `UPDATES`, the checker's running list of changes, newest first; add to it in the same commit as any change here. The order of the cards is still his to settle (he was working it out 2026-12-09; reordering is not built). **Later the same day: five more cards, fuller transitions** (Andrew: "pretty good make transitions better", then the cards). `team-why` sits before team-next and carries his sentence ("You want to start in the Championship Division next year because you have a better chance of winning the championship if you're in the Championship Division to start next season."); the two lines in its drawing (`UpDownRule`) are his rules in Claude's words. `champ-late` and `champ-late-if` are the last ten laps of Abu Dhabi (his ask: "how verstappens climb in the last few laps changed who won. calculate everything if the race ended with the order on lap 5 laps from the finish, and maybe 10, and see when the results would have been different"). They draw only what is in **src/lateLaps.json**, which `node --env-file=.env --env-file=.env.local scripts/late-laps.mjs` writes (the Supabase address is in .env, not .env.local): the running order at the end of each of the last 15 laps off OpenF1 (every driver's last position record before the leader started the next lap), round 23 scored again on that order by Admin's rules, and the tables rebuilt by teamTable.js and playerTable.js. The script stops unless the real finishing order gives back all 48 of Admin's rows, and it did. What it found: Verstappen was P4 with ten laps left, P2 with five left, and led from lap 57 of 58. With ten left Cal Aggie win the Championship Division on 165 and East Bay are third; his pass on Antonelli for third on lap 49 made it East Bay. Piastri's pass on Norris for the lead on lap 52 put Prestissimo up and not TJ Premium. Verstappen's pass for the lead on lap 57 put Lucia Thompson in the top 12 and not Matteo Thompson. Harold wins in every version. One card was 1,700px tall and never revealed, so it is two, and `Plot` now also starts when a card fills a third of the screen. `champ-top` is the race to the top (`GapLines`): points behind the leader after each race, the top three and the reader lit; raw points put every line on top of the next, so the gap is drawn. Transitions: a swiped card follows the thumb (`dragFns`, `--dx` and `--dy` into the out keyframes) and Overtake can be swiped on the card itself in Play; `useSwap` has a `pre` phase so the card winds up with its control (go-pre); overlays for speed lines, the ring from a face or logo, and the flag; a buzz and `tone` on the handoff. Two more moves make fifteen: `chips` into team-why and `rewind` into champ-late.
finishRange.js: the maths behind it. Pure. `ranges` is the true best and worst: worked out in the browser with one round left, and read from src/finishRange.json with two, which `node scripts/finish-range.mjs` writes (exhaustive, up to a minute a team, reads the live league with the anon key) and which is ignored once the table no longer matches it. `project` and `projectPlayers` are the forecast, 20,000 seeded runs. Both rest on a week's champ points going winners first: six winners 25-18-15-12-10-8, six losers 6-4-2-1-0-0. scripts/player-range.mjs shows why players get a gap and not a range: on a 0 to 104 round, 39 of 48 can mathematically finish first.
motion.js: touch motion for the whole app, started once from main.jsx, built 2026-11-23 as pass 1 of the motion plan (docs/motion-plan.html, docs/motion-ideas.html). One delegated listener: a neon ring from where the thumb landed and a press on every button, role=button and link, nothing opts in; `data-nomotion` on an ancestor opts out, `data-ring` sets the ring colour. Also the opt-in classes v-follow (light under the pointer, on every NeonBtn), v-ignite (See the recap), v-shine (the deck's CONTINUE WITH MUSIC) and v-conic (Around the league). v-shine and v-conic move at rest, so one a screen. The first half of pass 2 went in the same day: src/Loading.jsx (the five starting lights over neon rows, on every page's loading state), v-land on the rows of /teams, /players and /power, v-bloom on the nav light that was picked, v-record on the jukebox button while a song plays, and on /players the sort pills slide (ModePills) and the rows trade places (flipRows, each row wrapped in a data-flip div). Still to build in pass 2: Title that pulls back, Sheet over a page that steps back, Face that travels. Passes 3 to 6 are not built; Hold to lock in waits for the off season and the 14 Maybes are out, Andrew's answers the same day.
theme.vegas.js: Vegas tokens. Type scale with a 13px floor, palette, neon glow helpers, motion CSS. Vegas components take color and type from here, never inline hex. FD is Encode Sans Semi Condensed, chosen 2026-08-18 with a live picker on /teams after fifteen faces in the real team names; FN is Chakra Petch for glowing numbers only.
**A button on Home brings the card back, the same day** (Andrew: "we need people to be able to get to the video from their home page: watch the celebration video"): `ChampionLink` in ChampionCard.jsx, "Watch the celebration video" in the shape of Preview the last race, above every state of Home; it fires `f5-champion-open` and the card in main.jsx comes up. The first visit is unchanged. ChampionCard.jsx, **moved off Home the same day, 2026-12-07** (Andrew: "everyone has cards but you put the video on the front page. it should be on a front card ahead of everything"): it is now a modal card mounted in main.jsx beside App, z-index 310, in the player card's shell, up on a person's first visit only (localStorage `f5_champion_seen`, set on close; `?champion=1` brings it up any time). One press plays the video with its own sound, his quote, and when the video ends Harold at the Hut starts 45 seconds in ("i want everyone to hear his quote, then the music"). themeSong.js gained primeSong (unlocks the Audio silently inside the tap) and playSongAt (seek, then play) for this, because a browser will not start sound without a gesture. The song keeps playing after the card closes. What follows is the first build, kept for the record of the files. ChampionCard.jsx: the champion's card at the top of Home in every state, built 2026-12-07 (Andrew: "a card to the front of F5" with "this video of harold as champion"). `public/harold-champion.mp4`, 10 seconds, 1280x720, 3.4MB, copied from "F5_Harold_Final.mp4" in the project root, `preload="none"`. It rests on a still of his face, `public/harold-champion.jpg`, the frame two seconds in at 960px ("still frame of his face, but sound should play"), and a press on the gold button in the corner plays it with sound; the button sits in the corner because in the middle it covered his face. Playing it pauses the jukebox's song and starting a song pauses it. The words are his name and the foil World Driver Champion tag from Tags.jsx, nothing written. **Harold at the Hut went to the top of songs.js the same day** ("add this song to the front of the jukebox"): `public/harold-at-the-hut.mp3`, 262 seconds, 6.2MB, no line, no review. The file he dropped was "Harold's Picks.mp3" and the row carried that title until he corrected it within the hour ("the song is called Harold at the Hut and the cover should be his helmet"); the cover is `public/harold-at-the-hut.jpg`, the Phish helmet he races in ("Phish Themed Racing Helmet.png" in the project root) as a 480px JPEG. avatars/Harold Gutmann.png is a plain photo of him, not the helmet, and went in first by mistake. Card 1's NEW SONG, the advert and the odds deck's listen box sell it now, being `SONGS[0]`. smoke-weekly's advert check escapes an apostrophe in a title.
songs.js: every song the league has, newest first, with file, title, date, line, cover, review and English lyrics where they exist. Pure. The one list: TRACKS and PLAYLIST are derived from it, the jukebox draws it, and card 1 and the advert sell SONGS[0]. A new song is one row at the top and the file in public/.
Jukebox.jsx: the music popup, added 2026-10-27. A round button in the shell header beside Viewing as, always there, glowing while a song plays; opens a bottom sheet of every song with play or pause, ENGLISH LYRICS where a song has them, STOP THE SONG and CLOSE. Audio stays in themeSong.js. Exports Sleeve, the drawn record for a song with no cover.
MorePage.jsx: the fifth tab at /. Your flag, then links to Power Rankings, the Dashboard and Admin. The old home page (next race, season summary, week by week, league news) is still in App.jsx, unrouted, at ?page=home-v1. The news itself lives on in src/news.js.
ViewingAs.jsx: who you are looking at the app as. Top right of every page, rendered by the app shell. Used to live inside HomePage, so switching player meant going home first.
VegasNav.jsx: the bottom nav on the Vegas look. Five starting lights, same five slots and the same order as the old one so the positions stay where people's thumbs expect. Home, Teams, Picks, Players, Schedule. The middle light reports the week rather than the route: green when picks are in, pink and pulsing when they are not.
Recap.jsx: the 18-card first-half recap deck. No longer routed and no longer the gate; it opens at `?page=recap`. Superseded by the weekly deck.
weekly.js: one player's week, computed. `context.week` is what made this round different from the eleven before it (records, upsets, how tight, how the line fell) and `context.power` is the Power Index, 75% season, 20% the last five rounds and 5% the last two, built for this round and the one before so a place carries its move; both exist for the Paddock and neither is a new scoring rule. Pure, no React and no Supabase, the same shape as playerTable.js and teamTable.js. buildWeekly(db, name, round) returns every card's data plus a `context` block of league-wide stats. Mirrors scoreRace() in Admin.jsx; if the two disagree the deck is wrong.
wire.js: the week, written up. Pure, no React and no Supabase. buildWire(buildWeekly(...)) returns nine cards: seven stories, an advertisement and two closers. Decides which angle runs in each slot by weight and keeps the reason on the story as `why`. Holds TEAM_PUN and DRIVER_PUN, the two headline banks. Computes nothing.
Paddock.jsx: the alternate weekly at /week2, dark, on ESPN's shape. A contents page and then 21 fixed pages, nothing scrolling, each measured and scaled to fit. Draws the album sleeve and plays Velvet Thunder. PaddockPaper is the presentational half, split out so the smoke script can render all 48 papers without a network.
Weekly.jsx: the weekly deck itself, four cards and nine presses, Vegas throughout. Also the theme music control and card 4's flag row. Computed in the browser from the round's rows, so a deck exists the moment Admin writes the scores and changes if a round is rescored. WeeklyDeck is the presentational half, split out so the smoke script can render all 48 without a network.
HandsColumns.jsx: the four-hand board, lifted out of VegasHome.jsx so the home page and the weekly deck draw the same board from the same code. A driver cancels COPY FOR COPY, not driver for driver.
nations.js: the fallback map for nationality, and the default. A player who has picked a flag beats it; see the flags section below.
nationList.js: every flag anybody can fly. 266 countries, 50 states, D.C., 5 territories, and no flag. Generated by scripts/nation-list.mjs; never hand-edit.
Flag.jsx: draws one. Art in the file first, then the emoji flag, then the code on a plate. US states land on the plate because no emoji exists for them.
FlagPicker.jsx: the search-first sheet, and FlagRow, the row that opens it. Used by MorePage and by Admin's Flags tab.
HelmetRequest.jsx: asking for a different helmet, added 2026-10-07. HelmetRequestBox is Andrew's offer ("Hope you like your helmet, but I would love to make you a different one. Tell me your ideas or your inspiration.") over a text box and SEND TO ANDREW; it sits under Your flag on the More page and on the reader's own player card only (`self` on PlayerCardBody, worked out from ?player= then f1_user at open time). A send inserts one row into `helmet_requests`, made by scripts/helmet_requests.sql. HelmetInbox, mounted in the App shell, renders only for Andrew Ishak: every row with no seen_at comes up on a card, one block a request, and GOT IT stamps seen_at. Nothing is deleted. Until the SQL has run the box says so on a send and the inbox stays quiet.
LeagueNote.jsx: a note from Andrew to the whole league on a card, once a player, added 2026-11-09 for the round 20 tiebreak rescore. `NOTE` holds an id and his words as he wrote them (typos fixed, nothing else); the card has no heading, only the words and GOT IT, which is remembered under `f5_note_{id}_{name}` in localStorage. Mounted in the App shell beside HelmetInbox, so it comes up after the weekly deck, not over it. A new id shows a new note to everybody once; `NOTE = null` draws nothing. fit.html, check.html and check-nav set `f5_notes_off` so the card does not block their taps.
scripts/smoke.jsx: renders every VegasHome branch through react-dom/server and exits non-zero on a runtime error. Run with npm run smoke.
scripts/smoke-weekly.jsx: 384 renders of the weekly deck, every card at every press for all 48, checking each renders distinctly. npm run smoke:weekly. Reads scripts/weekly-fixture.json, a committed snapshot of a real round; regenerate with scripts/weekly-fixture.mjs.
scripts/check-weekly.mjs: loads every card and press in a real browser and fails on any console error. npm run check:weekly, with npm run dev in another shell. **The bundled smoke run is not the browser**: esbuild reorders module-level constants, so a `const` read before its declaration passes smoke and throws on load. That happened on 2026-08-24 and this is what catches it.
scripts/smoke-recap.jsx: 864 renders of the deck, and checks each card differs across players by content hash. npm run smoke:recap.
scripts/peek.jsx: prints the rendered TEXT of recap cards so copy gets read as copy. npm run peek.
scripts/schedule2.mjs: draws and checks the second-half round robin, writes schedule2.sql and recap/schedule2.json.
scripts/refresh-standings.mjs: refreshes driver_standings by hand, the cron's work, for as long as the Monday cron does not run. `node --env-file=.env.local scripts/refresh-standings.mjs`, `--dry` to look first; prints every driver's points before and after. The picker's driver points read that table, so a stale table is what "the driver points in the picker are old" means (Andrew, 2026-11-24, when it had sat since 2026-10-22). Check the total: 101 a race and 36 a sprint. The same day standings.js learned to ask a session who a number was when the latest grid does not have it; Camara drove Ocon's Haas in Las Vegas and Ocon's season fell off the table. The table holds substitutes now (Tsunoda, Camara, Hirakawa), 25 rows.
public/check.html, public/fit.html, public/scroll.html, public/drive.html, public/names.html: dev harnesses. check.html measures every route at every phone width in ONE browser run and is what to reach for first: fit.html does one page at one width, which meant a dozen 40-second Chrome launches to answer a single layout question. fit.html measures any route at a true phone viewport (?path=/teams) and reports overflow and truncation; scroll.html shows a given offset; drive.html walks a multi-step flow so a step deep inside a wizard can be photographed; names.html measures name widths. All unlinked, and they do ship. **The deck is a walk-through since later on 2026-12-16, and this paragraph replaces the next one where they differ.** The season-only cut below got "this deck is too repetitive. what happened to the line graph? what happened to saying: if the race ended on lap 51", then his order: "here's what happened in your last race. next card: here's where that left your team in the standings. here's what happened individually: here's where that left you personally in the standings. then go through and talk about teams, then players, with harold's video automatically jumping to 48 seconds in harold's song", "with the line graphs, with the explanation about who is going up or staying down. what percentage of team points you scored". `STORY` is intro-video; week-team (new: won or lost, score, opponent), team-next (the Shift from going in to the finish is back), week-you (new: the week's score and its rank), week-result (the player Shift, `stake`, then his question "So how did the season go?"); champ-race, champ-late, champ-late-turns, champ-late-if, team-why, champ-updown, team-line; champ-top, champ-driver, champ-top12, you-teammate, you-highlights, champ-song. **Never take the last ten laps cards or the line graphs out again without his word.** RaceLines, GapLines and PointsLines were restored from the file before commit 1c43e11 and champ-race, champ-top and team-line draw them in place of Replay, which reverses his 2026-12-12 ruling on his own later word; Replay and framesOf are still in the file. **Later the same day he moved Harold and the song: "harold video should be right after mine, and the music should start at 0:45".** champ-driver is now second in `STORY`, straight after intro-video, and `CHAMPION.songFrom` is 45 again; where this paragraph says 48 or lists champ-driver among the player cards, this sentence wins. Then: "my video should be on the first page ahead of starting the race". In `Play`, when the deck's first card is intro-video its body is the page before the race, over the lights (it replaced the face and name page), and the cards that follow are the deck without it, so the lights lead into champ-driver. That page has to fit one phone screen ("click the lights to start the race might be below the fold"): Play wraps the opener in `--clip-tall: max(260px, calc(100dvh - 250px))`, which `Clip` reads as its height limit, and Play scrolls its own top to the top of the screen when it opens. The deck players see must keep the video and the lights on one screen too. **"there's still some repetition for me. deck is too long"** (the same day): champ-late-turns is out of `STORY` (its three laps are the columns of champ-late-if) and team-line is no longer given to Championship Division teams (their line is lit on champ-race). His deck went from 17 to 15. Four more overlaps were put to him on the report artifact and not cut, because he had asked for each card: week-you into week-result, team-why only for teams that move, champ-top against champ-top12, you-highlights only for a win or podium (keys cut_weekyou, cut_why, cut_top12, cut_highlights at answers/f5-deck; read them with db_get before cutting more). **Top 12 status, decided by him 2026-12-16, and it replaces the "open" note further on and any older rule about the top 12 and divisions:** "If you finish in the top 12, you get the #1 driver status for the first half of the 2027 season, which comes with a tiebreaking benefit to be explained later. You also have the right to start on a championship division team if you are in the second division and willing to leave your current team. More on that in the offseason." (the second sentence as he corrected it minutes later; it first said "willing to leave your teammate") champ-top12 carries those words as written (the `plain` step, sentence case body text) under the twelve faces three across ("compress that card anyway with player avatars 3 across"). The tiebreak and the move are not built in the game. Correction to the count above: his deck is 16, not 15; team-line was never in his deck. **The song comes even when Harold's video is left early** (Andrew, 2026-12-16: "if someone doesn't finish the harold video, the music should still play"): `Clip` calls its `onEnd` when it is taken away after being started and before its end (moving to the next card), and the pop-up's `close` starts the song when the video was started. A video never started brings no song there: no tap has unlocked the sound. Sound is untested. **week-you is folded into week-result** (Andrew, 2026-12-16: "combine how much I scored this week with where that left me"): week-result opens on the score and its rank, then the standings; week-you is out of `STORY`, and the week's row against the teammate went with it. His deck is 15. **Play has a Back button** under each card (he asked "is there a back button" and said yes): one card back, no animation, and from the first card to the video page. The first version, a boxed pill under Next, got "ugly how you did it. make it muted, no border, on the left side next to next": Back is plain 16px words at 0.6 opacity in the left column of a three-column row whose middle is the `Go` control. **Lines are in team colours** (Andrew, 2026-12-16: "match the line colors to our team colors", "this is simple stuff you should always do"): the teams table has no colour, so `scripts/team-colors.sh <folder>` reads each logo with sips (no image library here) and writes src/teamColors.json by team id, the logo's strongest hue lifted to 4.5:1 on the dark ground. `teamHues` in SeasonDeck.jsx gives RaceLines, GapLines and PointsLines their colours, a player's line taking the player's team; lines that would share a colour fall back to gold, blue, pink. The reader's line is no longer green. Run the script again when a logo changes. Any new chart of teams or players uses these colours. **team-season is new, before champ-song** (Andrew, 2026-12-16: "before the last harold card: how did my team do? Cal Aggie Racing ended the season with this record (league rank), this scoring average (league rank), and finished this spot in the standings (after starting in the second division/champ div/being relegated etc)"): the whole season's record and average from `season`, each ranked against all 24 teams (record by share of matchups won, a draw as half; his call if he wants wins alone), the place in the second-half division, and the first-half division from `h1Div`. His deck is 16. The first drawing of team-season, boxed rows with the rank as small words under a label, got "ugly!!! what did I say about putting numbers in little text. it should be in pink text next to the numbers": a figure's rank or unit goes beside the number in pink display type, with no box. **Season facts:** scripts/nuggets.mjs and scripts/nuggets-check.mjs (read only, `node --env-file=.env.local`) dig the season for odd facts; twelve were put to him on the report artifact with a deck or skip button each (keys nug1 to nug12 at answers/f5-deck). Load every row when reading the tables: one request returns 1,000 rows at most. **Callouts on the line graphs** (Andrew, 2026-12-16: "can you put TNT's fact into the line graph? think about that kind of stuff. or little callouts, and remove some of the text from the existing cards"): `Callout` pins words to a point; RaceLines and GapLines take `notes`. champ-race builds `raceNotes` (a lit team that climbed five places or more from its low: "11th after race 17 / then won 5 in a row"; and the spread before the last race), champ-top builds `topNotes` (the champion's lowest place, the reader's best). Text the pictures already said came off champ-race, champ-top, team-next, week-result and champ-late-if. A fact belongs on the picture where it happened before it gets a sentence. **More visual, less text** (Andrew, 2026-12-16: "can you do more of those? i like it. make this more visual, less text"): `figure(k, v, sub, colour)` is the shared gold number with pink words beside it; `Strip` draws a season as one mark a race with the counts under it. PlaceLine takes `notes` (Verstappen's places gained, each with its lap). you-teammate shows a Strip (you, even, teammate) in place of the outscored sentence; team-season shows a Strip of wins and losses under the record; champ-driver gives two figures in place of its sentence; champ-race marks the division winner's run of six or more wins. Two callouts is the most the race to the top holds. A second pass the same day ("do more on more pages to make it more visual remove some explainers, maybe simplify my top 12 explanation"): team-why is out of STORY (deck 15 for Andrew) and champ-updown, now for every player, draws `UpDown` (both divisions, the moving teams beside a green and a pink arrow); you-highlights draws `RaceBars` (a bar a race, gold win, pink podium, green above average, best weeks named by `hiNotes`) in place of boxed sentence rows; week-result, champ-late-if use `figure`; team-next lost its story sentence; champ-top12 reads "The top 12 get / #1 driver status / for the first half of 2027" and one plain line, which drops his "to be explained later" and "if you are in the Second Division and willing to leave your current team" (told him; restore on his word). **Comments made more encouraging** (Andrew, 2026-12-16: "can you make some of my comments a little more encouraging"): ten face lines a player reads after a loss or a miss were rewritten by Claude at his ask (week-result, champ-race, champ-late-if, champ-top, champ-top12, team-next, champ-updown, you-highlights); the report lists each was and now, and the teammate jokes are untouched. champ-driver compares the reader with the champion as a Strip. `league-weeks` (the league's average score race by race, lowest and highest weeks named) is built in Every card, not in STORY, waiting on his click (keys idea1 to idea5 at answers/f5-deck). **#1 badges and places in the bar** (Andrew, 2026-12-16: "apply a #1 badge to all the top 12 drivers. show it being applied. also, use space better when showing rankings. put the ranking maybe big inside the bar"): champ-top12 lands a gold #1 badge (`.sd-badge`, sdSlam, staggered by `--i`) on each face after the sign; `Shift` rows are full width, SHIFT_H 42, with the place 24px gold inside the left end of the bar (the place stays put, the bars slide under it). **Looks pass** (Andrew, 2026-12-16: "can you do more to make it look better no small text. some animations" and "can we do something where we don't have circles around people's faces all the time? can we overlap them and make them hero sized?"): nothing on a deck card is under 16px (figure labels, WhenChip, chip(), NOTE_TXT 15 in a 320 viewBox, SVG_NUM, WhatIf, names). `Hero` and `Heroes` draw faces large, square with rounded corners, no ring, overlapped and tilted, last person in front: champ-driver (one, 176), you-teammate (mate and reader, 148, rows without faces and with the place big in the bar), champ-top12 (104, three across, #1 badge). Motion classes: `sd-slam` (figures), `sd-tick` (Strip marks), `sd-rise` (RaceBars), `sd-badge` (logos, heroes, badges), arrows in UpDown draw as `sd-line`. UpDown lists a team a row. Circles remain on the comment face, Shift rows and graph legends. Then "why glow behind harold's box, make them the same color as the background": `Hero` has no glow, shadow or box, and `mixBlendMode: "lighten"` lets the photo's black ground take the card's colour. "avatars way too small on the here's what happened individually page": Shift rows are SHIFT_H 60 with Hero faces at 52 and logos at 42. "remove teams pending": the line is off team-next. **Cars, not logos** (Andrew, 2026-12-16: "use the car instead of teams logos", "make it fun"): `Car` draws `/cars/<CODE>-side.png` by `codeOf(t.name)`, logo as the fallback; `sd-drive` brings it in from the right (the side views face left), `sd-idle` shakes it, `sd-surge` moves the winner ahead. week-team is two cars with their scores, the winner ahead; `pic()` is a car; Shift team rows, the RaceLines legend and UpDown (car over name) use it. Logos remain on the lights button and on cards outside STORY. **His answers of 17:54, 2026-12-16** (answers/f5-deck): cut_why keep (team-why is back in STORY before champ-updown), cut_top12 keep, cut_highlights keep, idea2 deck (`you-rival`: nearest player by average gap in running points, teammate aside, Heroes, Strip, two figures, no face line), idea3 deck (Strip `ring` and `ringKey`: the team's closest matchups ringed on team-season when the margin is 3 or less), idea1, idea4, idea5 skip. Deck is 17 for Andrew. **Fun facts are for a later deck** ("save the fun facts for a different deck later in the offseason"): docs/offseason-fun-facts.md holds them; `league-weeks` stays in Every card. **Kinds of points on champ-driver** ("highlighting who was the lead in different kinds of points? order, top pick, etc"): ctx.kinds sums the six score columns a player and the card lists each kind's leader, gold where the champion led, his place in pink where not. He then corrected where it goes ("put all those leaders on the later card with harold's line graph. maybe remove the line graph? also instead of putting harold in pink, put the person who is reading the deck"): the lines are their own card, `champ-kinds`, in STORY where champ-top was; champ-top (the race to the top graph) is out of STORY and still in Every card; pink gives the reader's place, and a kind the reader led is green and says You. **The last card says who is celebrated** (Andrew, 2026-12-16: "make clear on the last slide so we're celebrating harold as well as zack and joe from east bay racing, who all get a free meal with the commissioner! also put el camino rapido on the page and say (okay paul, you're invited to the hut too, but only because of your helmet)"): champ-song opens "We're celebrating", Heroes of the Championship Division winner's two players and the champion, his sentence with the names read from the standings, the winner's car, the Second Division winner's name and car, the champion's teammate's face and his line, then SongBox. He called that first version ugly ("the text is too bold") and gave the order: "let's celebrate harold (harold image) as well as east Bay racing, the 2026 champs! and then have joe and zack. you all get a free meal at the hut with the commissioner. no need to have harold's helmet at the bottom as well. also put their champ badges here. and then at the bottom. good luck to everyone else next year! and thanks for playing". champ-song now runs in that order in body type (`soft`, 500 weight, sentence case), with FoilTag badges (World Driver Champion, World Team Champion), no song cover, no El Camino name or car, and Paul's line kept as one 17px line pending his word. **Comment box on the last card** (Andrew, 2026-12-16: "can we have a comment box! tell andrew how you felt about this season of F5 (or text him if you prefer). the wording doesn't make sense also you have to have paul's helmet for the helmet joke to work", then "why is zack bigger than joe"): `SeasonComment` writes one row to `season_comments` (scripts/season_comments.sql, NOT yet pasted into Supabase; read with scripts/read-season-comments.mjs; no inbox in the app). Its prompt, Claude's wording of his: "How did this season of F5 go for you? Tell Andrew here, or text him if you prefer." Paul's helmet stands over his line. `Heroes even` draws peers the same size. **Names and badges on faces** (Andrew, 2026-12-16: "the as well as line is throwing me off. also, put their badges next to them, not below. two line badge. and put their names in a badge connected to their avatars. this is 101 stuff come on. remove the harold gets a song for winning line"): `NameTag` is a pill joined to the bottom of a face; `Heroes` draws one a person unless `tags={false}` (champ-driver, where the name is the sign under it); the top 12 badge is place and name, with #1 in the top corner. On champ-song a champion's FoilTag sits beside the faces on two lines (`beside`), the words are "Let's celebrate Harold!" and "And East Bay Racing, the 2026 champs!", and the card has no face line. A large face always carries its name on it. champ-song then gained the Second Division champions ("put second division champions with the car and harold and paul"): "And El Camino Rapido!" (Claude's line, to match his for East Bay), the car, both players, a Second Division Champions badge beside them, Paul's line under; P2 and P3 as two 88px faces under the champion with "P2 Joe" style tags (`tag` on a person overrides the first name); and "Scroll down" with a bobbing arrow at the top ("ask people to scroll i guess"). **Deployed 2026-12-16** (commit decad97, "put the next button in the same place on all cards and deploy"): in Play the control row is a bar pinned to the bottom of the screen (`pin`, sticky over the app's bar, the stage holds a minimum height so short cards push it down) and each card opens from its top. The deck is live only at /deckcheck; no player-facing entrance exists. season_comments.sql still not run. In `Heroes` the blend sits on the animated span itself, or the front photo's black covers the helmet behind. **The season deck is what players get** (Andrew, 2026-12-16: "i'm still getting the standard deck for a week. remove that deck! i want this deck instead"): once the last round is scored (`weekRound >= LAST_ROUND`) App.jsx returns `<DeckChecker plain>` in place of the weekly gate, once a person, key `f5_season_deck_2026_<name>`. `plain` is Play alone: no checker tools, Close beside Next, Done on the last card, the bar at the very bottom because the app's bar is not there. The weekly deck's code and /week are untouched. The year is the literal 2026, not the clock. **Every load through 2026, with Skip** (Andrew, later on 2026-12-16: "anyone should get the same deck to load anytime thorugh the end of 2026. and they can skip if they want to"): this replaces "once a person" above. The gate shows on every load until `SEASON_DECK_UNTIL` in App.jsx (midnight Pacific going into 1 January 2027); leaving is held in state for that load only and the key `f5_season_deck_2026_<name>` is no longer read or written. Close is Skip, on every page including the video page; the last card has Done alone. `f5_season_deck_off` in localStorage keeps the gate away for check.html, fit.html and check-nav's plain walks; check-nav's gate walks leave by Skip. **Stars, the song turned down, Nations, and data for Hedra** (Andrew, 2026-12-16: "i'm wondering if i can know if people liked it. like, can they star each card if they want? move volume down on harolds song by a notch. also, i want to feed hedra the second half champ div race and the second div race. data by week. so that it can make an overhead view of the race of all 12 cars", then "change the hut reference on the deck for zack adn joe. they are going to nations"). `Star` and `useStars` in SeasonDeck.jsx put a "Star this card" pill under each card of the plain deck (not the video page, not the checker); a row a player a card in `deck_stars` (scripts/deck_stars.sql, his to paste; read with scripts/read-deck-stars.mjs), a second press deletes it, and the stars are also kept in localStorage `f5_deck_stars_2026` and sent again each time the deck opens, so a star made before the table exists is not lost on that phone. Harold at the Hut is `public/harold-at-the-hut.m4a` now: the mp3 at three quarters (about 2.5 dB down), made with afconvert to WAV, scripts/quieter.py, and afconvert to AAC, because an iPhone ignores audio.volume; the mp3 stays on disk and nothing plays it. champ-song's meal line is two sentences, the champion at the Hut and the team champions at Nations (Claude's split of his sentence, his spelling of Nations); Paul's line still says the Hut. `node --env-file=.env.local scripts/hedra-race-data.mjs` writes docs/hedra/championship and docs/hedra/second as .json, .csv and .md: the 12 cars with code and colour, and place, points, points that week and points behind the leader after each of the 12 second-half races, the table rebuilt to each round by teamTable.js. **Zack and Joe's video** (Andrew, 2026-12-16: "i added a video of joe and zack. use it to replace the avatars of them on teh winning page"): "Racing Champions Victory Message.mp4" at the top of the repo (10 seconds, 1280 by 720, untracked) is public/team-champions.mp4 (avconvert Preset960x540, 5.6 MB) with public/team-champions.jpg, its first frame by qlmanage and sips. On champ-song `TeamChampsClip` stands where the two Heroes were, the World Team Champions FoilTag under it on one line; `Clip` now hands `onStart` the song that was playing, and this clip starts it again when the video ends. Built and smoke-tested; not seen on a screen (a headless screenshot of /deckcheck stops at 16,384px and the champion pop-up covers it). **Paul's video** (Andrew, the same day: "there also one of paul in there now. cut it off at 6 seconds. include that on the second dviv champs page"): "Paul Kohli Helmet Headshot.mp4" (10 seconds, untracked) is public/paul-helmet.mp4, its first 6 seconds (`avconvert --duration 6`, 3.3 MB), with public/paul-helmet.jpg; it is drawn by `TeamChampsClip clip={PAUL_CLIP}` under the Second Division champions' faces and above Paul's line. **Look boards for Hedra** (Andrew: "3-5 artifacts of teh colors and look that i can share", for a tron/vegas track): docs/hedra/look/ holds four 1600 by 900 PNGs (colours, the track from above, the 12 cars on the track, signs and type), drawn from theme.vegas.js, teamColors.json and the top-view cars; each is also an artifact of his. **The finish as a film** (Andrew, 2026-12-16: "i added a new video that should probably go right before the stuff about how East Bay Racing won"): "Tron Formula Car Victory Finish.mp4" (15 seconds, untracked) is public/champ-race-film.mp4 (Preset960x540, 8.1 MB) with its first frame as the still; card `champ-film`, pushed at the foot of buildCards for every player, sits in `STORY` straight before champ-race and plays through `TeamChampsClip clip={RACE_FILM}`. The deck is one card longer. **Scroll down, pinned** (Andrew, 2026-12-16: "its not clear on the last card to scroll down. can you make it clearer with an animated arrow"): `ScrollHint` replaces the small gold words at the top of champ-song. In Play (the `InPlay` context; the checker's Every card list draws nothing) it is a gold pill, "Scroll down" over three chevrons that light in turn (`sd-chev`), in a portal on document.body, fixed in the bottom right corner above the Next bar; in the middle it sat on the Play Video button. It goes when the foot of the page is within 180px and a press scrolls 70% of a screen. **Seeing a card of the players' deck:** Play reads `?card=<id or number>`, and public/deckshot.html (unlinked, like fit.html) opens the gate at phone size on it: `/deckshot.html?card=champ-song&y=900`, photographed with headless Chrome at `--window-size=500,860 --force-prefers-reduced-motion`. This is how the last card was first seen with both videos, the star and the hint. **Fewer face lines** (Andrew, 2026-12-16: "i have too many comments. like no need for me to have a comment on card 2"): `QUIET` in buildCards mutes week-result, champ-late-if, champ-updown and champ-top12; champ-driver speaks only to the champion and champ-race only to a team that was in the title race. Lines stay on team-next, you-teammate and you-highlights. Do not add a face line to a card unless it says something the card does not. **you-teammate counts the even races** ("says 10 out of 23 but not how many times we were even"): `evens`, said only when above zero. **His video is in since 2026-12-16**: he dropped IMG_6515.mov at the top of the repo (18 seconds, 1080 by 1920, HEVC, untracked, 37 MB, not for a commit); `INTRO` in SeasonDeck.jsx points at public/andrew-thanks.mp4, made with `avconvert -s IMG_6515.mov -o public/andrew-thanks.mp4 -p Preset960x540` (11 MB; PresetMediumQuality gives 1.8 MB if that is too heavy), and public/andrew-thanks.jpg is its first frame. No ffmpeg on this laptop. **Every video counts down the seconds until it ends** (Andrew, 2026-12-16: "with the videos, I always want a second countdown until the videos end"): `SecondsLeft` and `secondsLeft` in ChampionCard.jsx, drawn top left on the video in `Clip` (SeasonDeck), the champion pop-up and the video card in Weekly.jsx. A new video anywhere on the site gets one. His next word moved both pieces: "make the seconds things :05 and put it at the bottom. and put the play button for a video in the middle with Play Video". The count reads `:05` at the bottom centre, and `PlayVideo` (same file) is the play button of all three videos, a pill in the middle with the words on it, inside a button that covers the video; it reverses the 2026-12-07 corner button on the champion pop-up, whose Close button now carries a z-index to stay in front. **A line graph shows before the last race, then after** (Andrew, the same day: "the line graph should show before race 23, then after"): the lines draw to race 22, hold until `THEN` (4.2s), then the last segment draws; `WhenChip` over the chart swaps "Before race 23" for "After race 23" and `Swap` changes the points beside each name (sd-first and sd-then in PLOT_CSS). champ-race ends on his sentence, "East Bay was the only team of the three to win, and jumped into the season lead to take the Team Championship." (`onlyWin`: it runs only when the winner was not first going in and was the one team of the three to win its last matchup), and the step carries `after`, which Plot reads as seconds after the step before it, so the sentence lands once the last race has drawn. you-place, you-last-year and team-place are out of the deck as repeats. champ-driver draws his video on the card through `Clip` (shared with intro-video) and the song starts when it ends at `CHAMPION.songFrom`, now 48, on the modal too; one press on play is still needed, a browser wants a tap for sound. you-teammate leads with the share of the team's points. week-team and week-you carry no line beside his face. Reduced motion now shows `.sd-line` drawn. **The last laps cards, reworded the same day**: champ-late opens on his sentence, "Our F5 season turned on Max Verstappen's thrilling final run to the finish, in which he moved from P4 to P1." (the places are read from the file), then the PlaceLine. champ-late-if follows it and shows the league had the race ended at the lap before each turn (laps 48, 51, 56, worked out from `LATE.turns`) and at the finish, in `WhatIf`, which now takes any number of columns; it opens on the lap 48 World Team Champion. He remembered Cal Aggie winning on "lap 51 or so"; the file says lap 48, the pass on lap 49 gave East Bay the division, and he was told. The reader's own place and team place are given for lap 48 only, since lateLaps.json holds players and teams at 48 and 53 alone. champ-late-turns comes third. **Top 12 status, open:** he floated "#1 driver designation on your team" for next year. scripts/top12-teams.mjs (read only) shows the twelve are on twelve teams and each beat their teammate; all four relegated Championship teams (Peloton, Van City, HomeworkTubes, Cascadia) have a top 12 player, which collides with the League structure line about the top 12 starting in the Championship Division. His answers are on the report artifact. **The deck is about the season since 2026-12-16** (Andrew: "we should highlight the season stuff, not totally the last race. but yes, highlight what happened in the last race on one page, and then say, so how did the season go?"). `STORY` is now intro-video, week-result, you-place, you-last-year, you-highlights, you-teammate, team-place, team-why, team-next, champ-driver, champ-top12, champ-updown, champ-song. `intro-video` is his thanks-for-playing video ("a little intro video from me saying thanks for playing"): `INTRO.src` in SeasonDeck.jsx is null until he drops the file, and the card draws a bracketed placeholder until then; it waits for the play button and plays with sound. `week-result` is the only card about the last race: whether the team won with both logos and the score ("that single card should also show if their team won or not"), the reader's move, the week's score, his line, then his question as the last step. The season place came off that card for you-place to reveal. you-teammate, team-next and champ-driver no longer replay the last week (no Shift from going-in to finish; `story`, `preGap` and team-next's `go` are worked out and undrawn). The last ten laps cards are out of `STORY` and still candidates. The lights are labelled "Click the lights to start the race", his words. Not committed as of that day; checked in screenshots for Andrew Ishak's deck only. What follows is the deck as it stood before. Since 2026-12-10 the deck is nine cards in a fixed order, the `STORY` list in `SeasonDeck.jsx` (his rulings: most relevant first, the last race's result card first, then Harold as champion, the team champion left out for now, cards "tell stories"). Cards outside `STORY` stay in Every card with `rec: "no"`. Three cards tell the last week as before and after: `week-result`, `you-teammate`, `team-next` (his sentence, "You needed a great result this week to ...", is used when the team was within 25 points of a line). `you-highlights` replaced the podium count (podium weeks, best place in the standings, a midseason promotion, a half won). The Vegas moves were removed on his word; `MOVES` holds six (lights, flag, left, down, record, tap) and the old controls' branches in `Go` are dead code. On a screen 900px or wider the checker's controls sit in a left column (`SHELL_CSS`, and `App.jsx` widens `.app-wrap` for this page); `?view=play` opens a view by link. He called the first story wording "weird", so every sentence on these cards is a draft for him to rewrite.

All components live in src/. Recaps are static HTML in public/recaps/, surfaced via the recap button in App.jsx and Schedule.jsx.

## The weekly deck

**Live as the gate from 2026-08-26 to 2026-10-05**, when the second deck (below) took over; this one is at `/week?v=1`. The first time you open the app after a
race is scored you get your own deck, once, and closing it is remembered under
`f5_week_seen_r{round}_{name}` in localStorage. It replaced the first-half recap
deck in that slot.

The trigger is the round being **scored**, not picks being open: Andrew scores by
hand, so a Monday that has not been scored has nothing to show and a Tuesday that
has been scored should not wait for the next deadline. App.jsx does two small
reads to find the most recently scored round; the deck loads the rest itself.

Four cards, nine presses. `/week` opens it, with `?player=`, `?card=`, `?stage=`
and `?round=` overrides so every press can be photographed.

**Round 15 runs its own deck**, set 2026-09-27, keyed on `SPECIAL_ROUND` in
Weekly.jsx. **Round 16 is the Bahlaysia Grand Prix**: `RACE_NAME` in Weekly.jsx
names it on its deck and `RACE_SIGN` in VegasHome.jsx puts it on the home
page's sign with Andrew's subtitle, the Formula 1 Gulf Air Bahrain Grand Prix in
Malaysia, brought to you by HomeworkTubes.com. Welcome to Bahlaysia. Four cards: a drama card (seven of the ten pool
drivers scored nothing or worse, four never finished, off `context.poolBoard`;
**since 2026-09-28 it is a choose your own adventure**, three buttons in Andrew's
words and no NEXT: review the Azerbaijan GP, which goes on to the recap, or
straight to the picks with the song or without it, the same exits as the
send-off),
the five cards of /recaps/round15.html embedded one per press in an iframe with
`?embed=1`, which hides the page's own bar and picker, the result card with a
"You scored X, Nth of 48" line and no music offer, and a send-off: LISTEN TO
TUBEY'S SONG or CONTINUE WITHOUT THE SONG, both to the picker. **The song
plays over the picker, not the recap**, so the theme audio moved out of React
into src/themeSong.js, one Audio object for the app; on every other round
leaving the deck still pauses it, on round 15 it plays on and
the jukebox button beside Viewing as glows while it does (it was
src/NowPlaying.jsx's STOP THE SONG until 2026-10-27). The
track is `TRACKS.bahlaysia`, "Welcome to Bahlaysia", `public/bahlaysian-gp.mp3`,
168 seconds, copied from the file Andrew dropped in the project root; replaced 2026-09-28.
**The seen flag was reset for round 15**: `WEEK_SEEN_V` in App.jsx gives the round a `v2` key, so everyone who had closed the first round 15 deck gets this one once; fit.html, check.html and check-nav set both spellings. **SKIP on this deck goes to the send-off**, not out, so a reader who skips the recap is still offered the song; the send-off's two buttons are the only exits. `npm run smoke:weekly` renders
all four cards for round 15 and `check:nav`'s gate walk crosses either deck.

**Round 14 alone opens on a video**, added 2026-09-13: a six-second clip ahead
of card 1, with a Sound pill beside NEXT. **It waits for the play button and
plays with sound on**, Andrew's call the same day; it had shipped muted and
autoplaying. The press is the gesture browsers need for sound. Plays once. `INTRO_VIDEO` in
Weekly.jsx is keyed on the round and holds only 14, so no later round gets one.
The card list is built per round by name (`kind`), not by position, so in round
14 every card is one place later and `?card=2` is the result. The seen flag was
left alone: anyone who had already closed round 14 does not see it. The file is
`public/weekly/r14-spain.mp4`, 3.7MB, taken down from a 19.6MB 4K phone clip
with macOS's own `avconvert --preset Preset960x540`, no new tool.

| card | what |
|---|---|
| 1 | The team's result, then the **Velvet Thunder box**: the offer in the body rather than a control in the chrome, with CONTINUE WITH THE MUSIC and CONTINUE WITHOUT under it. Those two buttons are the only way on from card 1, so it carries no bottom bar. WITH THE MUSIC starts the track and then advances, in that order, because the tap is the gesture browsers require before they will play sound, and it never toggles. |
| 2 | **Four presses**, cut from five on 2026-08-29: the podium and your place in the field, the matchup as the shared HandsColumns board, BOX BOX, then the pools and what you left behind. **The podium leads on the first press and the chart sits under it**; from the team press on they swap, because there the chart is the content and the panel is commentary. |
| 3 | Where you stand. Both tables, scrollable, ranked on points a race. |
| 4 | Next race, picks, and the flag. |

Rules this deck holds:

1. **It ranks on points a race, the way /players does.** Ranking the same league
   two ways on two screens is how they disagree about who is 4th.
2. **Blue is the score colour.** Green and pink mean won and lost, so a points
   column in those colours claims something it does not mean.
3. **One scale for the whole of card 2.** The chart height used to change between
   presses, so a 26-point bar was drawn four different heights and its height
   stopped meaning a number.

3a. **The recolour press is gone, 2026-08-29.** It ran the same 48 bars again in
   win and loss colours, which the podium above it had already said. Its rarity
   line survived and now runs under the podium. Cutting it also freed the 390px
   floor that had been holding the podium panel level with it, which was 100px
   of dead space inside a card that was scaling to 0.75.

3b. **A scaled card is narrower as well as shorter.** `transform: scale()` takes
   both dimensions, so a card at 0.75 rendered at 75% width and left an eighth
   of the screen empty down each side. `Card` widens the inner element by 1/k
   before the transform, which lands it back at full width, and loops because a
   wider line wraps less text and changes the height. Two things clamp that and
   both had to go: `maxWidth: 100%` on the inner, and flex-shrink from the
   wrapper being a flex row.
4. **Nothing may change height between presses**, or the card rescales to fit and
   every bar appears to jump on the click. The headline reserves two lines, the
   caption reserves two lines, and the panel under the chart has a floor.
5. **Every card hands off with a question** the next one answers.
6. **The matchup press is the only thing in the deck that scrolls.** HandsColumns
   is about 600px tall; on the home page it sits on a scrolling page, and a deck
   card is a fixed frame.
7. **Nothing "pays" anybody.** A driver is *worth* points to whoever picked him.
8. **The fit scale runs after the type scale.** `Card` measures each card and
   scales it to fit, floored at `MIN_SCALE = 0.72`, so theme.vegas.js's 13px
   floor is really a 9.4px floor and anything authored under 13 lands lower.
   Raising a font on a card that is already scaling does almost nothing: the
   card gets taller and the scale drops by about the same amount. **The lever is
   card height, not font size.** Read `document.documentElement.dataset.fit` and
   `.natural` in a real browser at 375x667 and 393x852 before touching type.
9. **A control the reader has to find is a control that does not exist.** The
   theme music went from the top chrome to a named pill to a button in the
   bottom bar beside NEXT across four rounds of "too small" on 2026-08-28.
   Actions live in the bottom bar next to the primary button.

### The theme music

**Two songs since 2026-09-13, and it stays this way until Andrew changes it.**
Card 1's offer leads with "F5 Theme Song featuring Tubey the Worm"
(`public/tubey-the-worm.mp3`, 40 seconds, copied from the file Andrew dropped in
the project root) beside a drawn album cover, then CONTINUE WITHOUT MUSIC, then a
quiet line to play Velvet Thunder instead. `TRACKS` in Weekly.jsx holds both;
the one `<audio>` has no src until a song is chosen, and the tap swaps the src
before calling play(), because play() has to run inside the gesture. The pill on
later cards names whichever was chosen, and plays Tubey for anyone who went on
without music. The four cover options live in `src/TubeyCover.jsx`;
`TUBEY_COVER` picks one and `?cover=neon|notebook|advisory|grid` shows the
others on the real card. **Neon is the one**, Andrew's pick the same day. Card
4's album advert is the new song too, with the sleeve beside the title, and its
download button hands out the new file. Both songs loop. **The song is still
called Velvet Thunder; it is Velvet Thunder featuring Tubey the Worm.** The
advert says GET VELVET THUNDER NOW over "featuring Tubey the Worm", and the
review is Andrew's: "this song probably doesn't need lyrics--especially these
lyrics". Card 4 asks for a flag only of somebody whose `nation` was null when
the deck opened. The pill on later cards reads "Velvet Thunder (feat. Tubey)",
stacked on two lines, because on one it ran NEXT off a 320px phone.

**Velvet Thunder, live 2026-08-28.** "Velvet Thunder", written by Andrea Buttacavoli, majority
owner of Prestissimo Veloce. `public/velvet-thunder.mp3`, 1.9MB, `preload="none"`
and looped. The `<audio>` element lives in `WeeklyDeck`, so the track survives
the card changing and leaving the deck is what stops it.

Card 1 stacks the full offer and the credit above NEXT and reserves
`THEME_BAR_CREDIT` for them. Cards 2 and 3 get the short pill beside NEXT in the
row that is already there and reserve nothing, because card 2 is ~790px of card
against 517px of room at 375x667 and was already under the scale floor before
the music existed. Card 4 has no bottom bar, so its pill sits in the top chrome.

**The deck opens without anyone touching the phone**, since App.jsx returns it
straight out of the gate, and every browser blocks autoplay with sound until a
gesture. There is no version of this that starts on its own: the tap on the
speaker IS the gesture. An iPhone's silent switch mutes an `<audio>` element and
there is no web workaround, so the control glows while the track plays, which is
the only thing separating "my phone is muted" from "this button is broken".

**RESOLVED 2026-08-28.** Andrew reported that a track not started on card 1
would not start later, and confirmed on his own phone the same day that starting
from card 2 works. Not reproduced after the control became a 157x41 pill in the
bottom bar; the version he hit it on was an 18px bare speaker icon in the top
chrome, so the likely answer is that the tap was missing the target rather than
anything in the audio. Recorded rather than proven: nothing was changed to fix
this, so if it comes back the two live candidates are iOS gesture locking and
the 1.9MB download reading as a failure, and the `<audio>` node is provably the
same DOM node across all four cards so a remount is already ruled out. Headless
Chrome cannot separate the other two, because a scripted click is not a user
gesture.

### Where "make your picks" goes

**Changed 2026-08-30.** The deck's card 4, and the gate, hand off to the new
home at `/`, not to `/picks`. Picks are made on the new home; `/picks` is the
old light page and it gated on its own clock, telling people the window was
shut. Anthony Zamary hit that on the Sunday of round 13, with the window open.

**The pool is what says picks are open**, on both pages. The Tuesday cron and
Admin's "draw the pools and open the window" each draw the pool and set
`pick_deadline` in one move, so a round holding a pool is a round you can pick.
MyPicks used to derive its own Tuesday 5pm Pacific out of `race_date` and read
neither column, so opening a window by hand could not be seen. Closing is
unchanged: the deadline, checked at submit.

### Which round /schedule opens on

**Changed 2026-08-28.** `scheduleRace()` in raceTimes.js: a round holds the page
until the next race week starts, on **its Thursday at midnight Pacific**. It was
`currentRace`, which then handed over 48 hours after lights out, so the result came
off the screen on the Tuesday while it was still being talked about, and with a
fortnight between rounds 12 and 13 it did that for twelve days.

Pacific rather than UTC because the league is: midnight UTC Thursday is 5pm
Pacific Wednesday. Counted back in Pacific days, so round 21, which runs Sunday
04:00 UTC and Saturday 8pm at home, gets the Thursday of the weekend it is
actually part of. Both offsets are tried, because rounds 21-23 are PST.

**Deliberately not wired into `currentRace`**, which the home page, the dashboard
and /teams read. Picks open on the Tuesday, and a home page still showing last
week on the Tuesday has no way through to the picks that just opened. /teams also
reads `currentRace` for when the next race starts, and a round that already ran
would make its 72-hour switch permanently true.

### Which round the home is on, and the box for next week's picks

**Changed 2026-09-07.** `currentRace()` hands over on the **Wednesday after the
race at 6am Pacific**, not 48 hours after lights out. The result is the most
read screen of the round and Tuesday 6am was taking it down. Until then, once
the next round's pool is drawn and its deadline is ahead, the scored home shows a
**Picks open** box above the race sign: pink until your picks are in, green once
they are, the whole box a button. Tapping it loads the next round in the open
state, in place; `ahead` in VegasHome.jsx, which is not `pinned`, because a
pinned round renders locked. The nav light already judged the next round on its
own, by race date, so the two agree. `week.next` in useLeague.js is what the box
reads. /teams and the dashboard read `currentRace` too, so they hold the played
round a day longer than they did; their 72-hour switch was already true from
Sunday and now stays true through Tuesday.

The pit-guess Wheel used `scrollIntoView` to centre itself, which also pulled the
page down to the wheel, so the open page opened 400px in. Found because the box's
swap landed there; it scrolls only its own track now.

Numbers it works out that the app never had: all-play record, schedule luck, the
perfect hand the pools allowed and what you left behind, the single best swap you
could have made, this week against your own weeks, and how often a player in your
band wins.

## Flags

**Live 2026-08-26.** Players pick their own on the More page; Admin's Flags tab
sets anybody's, players and teams both.

`players.nation` and `teams.nation`, added by `scripts/nations.sql`. Precedence:

    the column          what the player picked. Wins.
      | null            never chosen, so fall through
    PLAYER_NATIONS      what is hardcoded in nations.js
      |
    "US"

**`null` and `""` are not the same.** Null is "never chosen" and falls through.
Empty is "chose no flag", which is an answer, and draws nothing.

Codes are ISO 3166-1 alpha-2, with `US-XX` for states and territories. AL is
Albania; Alabama is US-AL, and the prefix is what keeps them apart.

Artwork, best first: the 15 hand-drawn in Flag.jsx, then `/flags/us-xx.svg` for
states, then the emoji flag for every other country, then the code on a plate,
which nothing should reach.

Emoji is the only emoji in the app and it is a picture rather than writing; it
was checked, not assumed, by counting colours in a rendered glyph.

**An emoji flag's artwork is 0.880 of its font size wide and 0.640 tall**, a 1.38
ratio, measured by painting a glyph to a canvas and reading the non-transparent
bounds. Sizing the font to the box height painted emoji flags at 66% the width
of a drawn one, so Argentina looked smaller than Brazil in the same list. The
font is sized to fill the width now and the extra 4% of height is cropped, which
makes every flag on screen the same box whatever drew it.

**State flags are files, not bundled.** A state flag is a seal on blue:
Pennsylvania is 119KB and the 56 together are 2.5MB, which nobody should
download to see one of them. `scripts/state-flags.mjs` extracts them once out of
the `us-state-flags` devDependency into `public/flags/` and they are committed;
nothing at runtime imports the package and the three production dependencies are
unchanged. Re-run the script only if a flag changes.

A path in `ART` carries its own leading M. Prefixing another gave `MM0,0` and
every path-drawn flag emitted invalid SVG for a week, unseen because the only
one on screen was the US, which is all rectangles. `npm run smoke:flags` checks
the path data now.

## Verify before deploying

npm run build does NOT catch undefined identifiers. A missing helper compiles clean and throws in the browser; this shipped once and crashed on a phone. Run `npm run smoke` before any deploy that touches VegasHome. Adding a state or branch there means adding it to the loop in scripts/smoke.jsx, or the new path is silently uncovered.

Identical output lengths across smoke cases means the props are not actually driving state and every case rendered the same screen. Distinct lengths are the signal that coverage is real.

Adding a state to VegasHome means adding it to the loop in scripts/smoke.jsx.
`waiting` was added 2026-08-26 and the run passed at 20 without ever rendering it.

**Every hook in App.jsx must sit above every early return, and there are five of
those returns.** The two scroll effects sat below the deck branches, so tapping
into /week rendered two fewer hooks than the render before it and React threw
#300, "rendered fewer hooks than expected". Shipped 2026-08-26 and broke the app
on a tap.

Nothing caught it. A cold load of any URL renders a consistent set of hooks, so
loading each page in turn proves nothing; the mismatch needs `activePage` to
change WITHOUT a remount. **`npm run check:nav` taps through the app the way a
person does** and is the only check that sees this class of bug. Reloading is
not tapping.

**And it shipped a second time on 2026-08-30**, the same hook in the same file,
below the same returns. `check:nav` did not catch that one either: its walks
opened the deck by tapping a "WEEK IN REVIEW" button that no longer existed, so
each one logged `NOTFOUND`, never crossed the gate, and **warned instead of
failing**. Fixed both ways on 2026-08-30 — the walks leave the week unseen and
tap out of the deck itself, and a step that cannot find its button now fails the
run. A check that cannot fail is not a check.

**Screenshot the deck with `--force-prefers-reduced-motion`.** `Count` animates
on `requestAnimationFrame`, which headless Chrome's virtual time does not drive,
so every counter in a screenshot reads 0 and looks like a data bug. The BOX BOX
press showed "0 0" for a 60 to 54 matchup on exactly this.

The smoke runs prove a card renders and differs across players. They cannot see
that a chart drew the wrong bars. A renumber on 2026-08-24 widened a `stage <=`
test so the matchup drew 11 bars instead of four, and every check passed; only
the screenshot caught it.

## Data model

races.pick_deadline: controls when picks open and close.
races: 23 rounds for 2026. Round 16 is the Bahrain Grand Prix at Sepang; the season ends at round 23, Abu Dhabi.
teams.division: the FIRST-half division. teams.division_h2 is the second half. Never read `division` alone for a round 12+ question.
schedule: home_team_id IS the OVER seat. Rounds 1-22 exist; round 23 is seeded after round 22 is scored.
results.finishing_order: the full 22-driver order. Admin sliced it to 5 before writing until 2026-08-19, so rounds 3-11 hold only the top five and cannot be used to rebuild a championship; rounds 1-2 and everything from 12 on hold all 22.
driver_pts in score records: stored as a JSON string, must json.loads() before use.
picks.auto: true when the randomizer made the picks, Admin's generator and Fernolo both. Added 2026-09-25 by scripts/picks_auto_column.sql, with scripts/picks_auto_backfill.sql marking the ten rows made before the column existed (found by submitted_at after the deadline; round 11's six were hand-entered for players who had picked, Andrew's word, and stay unmarked). Shown as **Fernolo's seal**, src/FernoloSeal.jsx drawing public/fernolo-seal.png (Andrew's neon "Picked by Fernolo Bort" artwork, cropped square with sips, 360px, drawn opaque with its black disc like a sticker; it shipped screen-blended and Andrew's read was too transparent and not clear): 56px beside the face on the Home matchup card, three quarters of the face hung off its upper right on the four-hand board (Home and the deck's matchup press; the name plate paints above it), and 42px beside the whole score block on /players in every mode but Trophies, read off the picks for the last scored race. **Bigger, opaque, clearer** were the three corrections on 2026-09-25, in that order. /schedule has no faces, so there the name is pink with a legend line under the round header. The seal is a picture and not legible at those sizes; every use carries a title. The schedule's pick read falls back to a select without the column if it is missing, so the code can ship before the SQL runs; Home and the deck select * and never needed the guard.
DRIVER_NAMES: canonical driver name strings, defined in src/drivers.js. Every driver reference (scoring, headshots, team color chips, pick intel) must use these exact strings or it breaks silently. Resolve external or legacy spellings with canonicalName() rather than comparing strings directly.

## Known bugs and gotchas

Standings depended on database row order. RESOLVED 2026-08-18. Two teams in a division can post the identical matchup score, ten times in the first half, and nothing decided which took the higher championship-points place. It fell to Postgres heap order, which is not stable: an UPDATE rewrites a row to the end of the heap, so adding division_h2 reshuffled 45 championship points with no score changing. Any query whose output order matters needs an explicit rule, not an implicit one.

BOX BOX line compared unrounded. RESOLVED 2026-09-13. Admin compared the stop against the raw average of the four guesses while every page printed the line to two places, so round 14's TJ Premium v Luxor, a line of 2.575 shown as 2.58 against a 2.58 stop, scored +5/-1 instead of a push. The Needle's old 0.05/0.15/0.25 buckets were already rounding the stop to the tenth, except on a stop ending in 5, where float noise decided. Both now live in src/pitStop.js; see the file map.

Weekly top-10 bonus had no tiebreak. RESOLVED for round 20 on, 2026-11-09. Admin ranked the week on total alone, so players level on score took the +10 to +1 in the order the players table came back; round 20 had sixteen level on 69 and Ryan Kohli got +7 over his teammate Francisco Soldavini on row position. Andrew: "tiebreaker has to have a reason." The ranking in scoreRace now runs the rules page's chain: score without the needle, order bonus, then the earlier `picks.submitted_at`. **Round 20 was rescored that way by hand** (14 rows, bonus and total only; the rows as they were are in backups/scores-r20-before-tiebreak-2026-11-09.json). Rounds 1 to 19 stand as scored, each with at least one tie settled by row order; Andrew asked for round 20 only. An edit on the home page rewrites `submitted_at`, so "submitted first" is the time of the last save.

**A round can be scored with no stop**, since 2026-09-26: round 15's Aston Martin never pitted. Admin's pit stop box left empty writes `pit_stop_time` null, and null runs through the same two rules in src/pitStop.js: boxBoxSide gives no side, so BOX BOX is a push for all twelve matchups (0 and 0), and needlePoints gives 0, so the Needle scores nothing for anybody. The deck's strip, the Home BOX BOX card and /schedule each say "No pit stop" where the stop would have been; wire.js already had the sentence. `npm run smoke:weekly` renders a no-stop round for all 48.

`results.pit_stop_time` stores one decimal. Round 14 was scored at 2.58 and the row reads 2.6, so anything that reworks a matchup from the results row (weekly.js, the home page) sees a different stop than Admin scored. Widening the column to numeric(5,2) is owed; check with information_schema first.
Supabase silent writes: RLS policy mismatches swallow writes with no error. Always append .select() to update calls so failures surface.
Duplicate const declarations: cause silent Vercel build failures. The old build keeps serving, so a deploy looks like it did nothing. Check for these first when a deploy seems to have no effect.
Driver name matching: fragile. Use canonical DRIVER_NAMES strings everywhere.
State mutation: use setRaces(...) immutable updates. Never mutate React state directly.

## Code conventions

Minimal, targeted edits over large structural changes.
SQL queries over Supabase dashboard steps for database operations.
When listing drivers or picks, names only. No numbers or annotations unless asked.

## Design system

Fonts: Geologica and DM Sans.
Palette: dark navy anchored by #1e1e2a, blue accent #6cb8e0.
Card-based, mobile-first layouts. Rounded corners. Bottom navigation.

## Pick bot strategy (BOX BOX)

The bot makes pit stop guesses for TJ Premium. The actual stop landing on the team's assigned side of the line is what wins.
OVER assignment: guess lower, to pull the team average down so the real stop more likely lands above the line.
UNDER assignment: guess higher, to raise the line average.

## Tiebreaks

Set by Andrew 2026-08-18, live from round 12. When two teams in a division post the same matchup score, the higher championship-points place goes on:

1. Matchup score
2. BOX BOX. On a WIN the team that did NOT win BOX BOX goes ahead, since BOX BOX swings 6 and a team level without it picked six points better. On a DRAW the other way round: winning BOX BOX is what separates two teams the day could not.
3. Margin of victory
4. Order points, both players
5. Midfield points, both players
6. The better of the two players
7. Coin flip, drawn from the team and race ids so it is arbitrary between two teams and identical on every load

Nobody shares a place. Drawn matchups used to split the points between teams level on BOX BOX; the chain runs until one is above the other. Lives in `cmp` in src/teamTable.js. Deliberately NOT on the rules page: Andrew's call, nobody asks.

Run over the first half it leaves promotion untouched, moves the Second Division title from Meatballs to HomeworkTubes, and puts El Camino one point above East Bay, the reverse of the relegation that was played. **The first half stands as played and nothing was written to the database.**

### Season tiebreaks

Set by Andrew 2026-12-06, after round 23, and they follow the rules page. **Teams** level on championship points go on the higher average Matchup Score (this half's, unrounded), then more matchup wins; the code ran wins first until then, which had Cal Aggie above TNT Roku on 141. The sort is at the foot of `buildTeamTable`, matched in `finishRange.js`, and /teams prints the average under the points and shares a place only when all three are level. **Players** level on average and points go on most race wins, then most podiums, then most top 10 weekly finishes, podiums included; it fell to the name before, with Andrew and Moses Abdelshaid level on 932 at the top 12 line. The Bot's wins count like anybody's. The sort is at the foot of `buildPlayerTable`, and `seasonKey` is what every page hands `placesBy` for a season place, so two players share one only when the whole chain is level. /players keeps that order and place in PPR and Overall.

### End of season tags

Andrew, 2026-12-06. src/Tags.jsx holds them and they appear only once round 23 is scored (`seasonOver`). `FoilTag` is the player card's foil pill (v-foil), now one copy: **World Driver Champion** (his wording, with World Team Champion for the Championship's winner, the same day) on the first player's row on /players (inside the name column with `tight`, stacked on two lines, because one line is wider than the column; a line of its own under the row made his box taller and Andrew did not like that) and as "2026 World Driver Champion" on their card, prior years' titles included, through `champion` on the 2026 season in playerCard.js; **Top 12** in foil on places 2 to 12, rows only. On /teams the division winners get foil, "World Team Champion" for the Championship and "Division Champion" for the Second (the card says "2026 Second Division Champion" through `title` in teamCard.js; that wording is Claude's and the whole title does not fit a row), the Second Division's top four get a green **Promoted** tag and the Championship's bottom four a **Relegated** tag with no glow, muted at his ask. Places come from table order, so the season tiebreak decides them.

## League structure

48 players, 24 two-player teams, two divisions (Championship and Second Division).
12-race half-seasons. Head-to-head team matchups.
The Needle: pit stop prediction mechanic.
BOX BOX: team strategy layer.
Team championship points per division: 25-18-15-12-10-8-6-4-2-1-0-0.
The top 12 individual scorers from the prior season retain their team brands and are placed in the Championship Division.

## Midseason recap: the card deck

**Live at https://f5.andrewishak.com/deck. Eighteen cards. Finished and
deployed 2026-08-17.** It replaced the twelve-chart scroll page; git history has
that. The prep scripts survived because the deck needs the same numbers.

Three ways in, all equivalent: **`/deck`**, `?recap`, `#recap`. The path needs
the SPA rewrite in `vercel.json` or a direct hit 404s. `?player=Andrew%20Ishak`
overrides the signed-in name. **`?card=7` opens on that card**, which is what
makes every card screenshottable without clicking through.

The deck is `src/Recap.jsx`. Cards 1-12 are the light look, **card 13 turns
Vegas** after the dice roll on 12.

| # | Card |
|---|---|
| 1 | Title, avatar and team logo, three derived notes |
| 2 | You and the field: quote, flythrough, three stat tiles |
| 3 | Your team and what was at stake |
| 4 | Round 11's result, with confetti up on a win and down on a loss |
| 5 | Three round-11 stories from around the league |
| 6 | Promotion and relegation, played out on a button in four stages |
| 7 | Did promotion and relegation work |
| 8 | Your rounds and your team's weeks, two charts |
| 9 | Where the points came from, stacked |
| 10 | How you score on each component, with ranks |
| 11 | What to do next half. **Scrolls** |
| 12 | Are you ready, with the dice |
| 13 | **VEGAS.** Your division, ranked on scoring average. **Scrolls** |
| 14 | Every team's points counting down to zero |
| 15 | The individual game, full-width flythrough |
| 16 | The rules. **Scrolls** |
| 17 | Your calendar. **Scrolls** |
| 18 | Good luck, and Make your picks |

### Rules the file exists to hold

1. **Headline first.** Every card opens with its takeaway, then supports it.
2. **Real sentences.** The deck is narration, so it does NOT follow
   [[f5-ui-copy-is-fragments]] — that rule is for product chrome.
3. **Nothing scrolls except the four cards marked above**, and nothing is ever
   clipped. `SCROLLS` holds those four; everything else is measured and scaled
   to fit. Cards are top justified.
4. **Animate with CSS, never by slicing data.** Every chart renders its full
   geometry on the server and then draws itself. Slicing by a timer makes all 48
   decks render identically under react-dom/server, which is what
   `scripts/smoke-recap.jsx` exists to catch.
5. **Charts carry a legend and both axis labels.**

### The layout traps, all of which bit

- **Never set an animated value as an SVG attribute while the transition targets
  the CSS property.** `opacity={x}` with `transition: opacity` does not connect:
  three beeswarm dots never painted and the stacked chart rendered empty. Put it
  in the `style` object.
- **The card body is a flex column with a measured height, so children shrink.**
  That squashed the 12-team board and cut teams off. `.f5card > *` sets
  `flex-shrink: 0`.
- **`position: relative` paints above every non-positioned sibling**, whatever
  the DOM order. The board covered its own button and the next card's text.
  `.f5card > *` sets `position: relative` so DOM order decides again.
- **Do not reach for `contain: paint`.** It clips rather than prevents, and it
  hides the overflow from the check meant to catch it.
- **Measure with the wrapper released.** Reading `offsetHeight` while the parent
  still carries the previous height measures the content through its own
  constraint and converges on the first value it happened to read.
- **Re-measure after `document.fonts.ready` and after images load.** Team logos
  have no intrinsic size until they load; measuring early under-measures a card
  full of them by a couple of hundred pixels.

### Checking layout

`public/fit.html` loads the deck in an iframe at an exact phone size and reports
the fit scale, anything crossing the viewport edge, and anything truncated.
**macOS Chrome clamps its own window to about 500px, so `--window-size` is
useless for testing a 375px phone** — that is why the iframe exists.

    open http://localhost:5173/fit.html?w=393&h=852&card=8

`public/names.html` measures team names against the 120px a board row gives one.
Both ship to production, unlinked. `npm run peek` prints the rendered TEXT of
cards so copy gets read as copy rather than reviewed as code.

Verified at 393x852 and 375x667: nothing clipped, nothing scrolls outside the
four list cards. On an iPhone SE a few cards scale to 0.72-0.98.

### Data

`src/recapData.json`, built by `scripts/recap/cards.mjs`. **Never hand-edit.**

    export F5_DATA=~/Downloads/formula5_data_2026-07-27.json
    node scripts/recap/prep3.mjs && node scripts/recap/cards.mjs

`prep3.mjs` must run first: the stake windows come from it.

**Run `npm run smoke:recap` before any deploy.** 864 renders, and it checks each
card renders *distinctly* across players by content hash. Cards that are
deliberately identical for everyone are listed in `EXPECTED_MIN`; adding a card
means raising `CARDS` there or it is silently uncovered.

- Driver returns are ranked on **points per pick**, and the denominator shown is
  **rounds in the pool**. 48 people picking the same driver in one round is one
  race, not 48 samples: Antonelli's 25.0 a pick came off three rounds, all of
  which he won. Andrew caught that number as wrong on sight.
- A driver belongs to whichever pool they were picked from more, so nobody
  appears in both lists.
- Short team names live in `SHORT` in cards.mjs, used only on the board and the
  division list. Nothing is renamed. A missing one throws at build time.
- Scoring-average rank is across all 24 teams, never within a division.

### Findings from the first half worth acting on

- **The OVER won 66% of 132 matchups; the UNDER won 25%.** Still live as a rules
  decision.
- Without the BOX BOX line, 29 of 132 matchups had a different result.
- Best-finish guesses of P2 hit 42%; P1 only 28%, and P1 is guessed nearly as
  often.
- Most-picked midfielder is Hadjar, 301 picks for 5.9 each. **Sainz was picked
  142 times and returned -0.1 a pick.**

### Bugs found in the data, still unfixed at source

- **`results.top_driver` for round 5 contains "Claude responded: Andrea Kimi
  AntonelliAndrea Kimi Antonelli".** An AI response was written into the field.
  Scoring reads `driver_pts` so round 5 scored fine, but the row is wrong.
- **Round 9 and 10 pit times are 10 and 11 seconds** against 2.2-4.8 everywhere
  else, and round 2 is null. Either real disaster stops or data entry.
- **`driver_pts` holds both "Andrea Kimi Antonelli" and "Kimi Antonelli"**,
  splitting 133 cards. Merged in the recap pipeline via a local `CANON()`, not
  fixed at source.
- `results.finishing_order` stores only the top 5, but `driver_pts` proves
  scoring used a full order. The persistence is lossy; positions are recoverable
  from `driver_pts`.

### Relationship to the Stories project

The deck is the reference implementation for `~/Projects/stories`. The format is
a **story**, the genre is a **Wrapped**, gating the app behind it makes it an
**interstitial**. The reusable product is the config, not the cards. Two things
would have to be extracted: the `Card` shell with its fit measurement, and the
light-to-dark flip partway through. Not solved for a real gate: F5 has no
persisted "seen" flag, which needs a Supabase column and a write.

## The second half: calendar, schedule and divisions

**Done and live, 2026-08-17.** Three database changes, all additive.

- **The calendar is 23 races.** The Bahrain Grand Prix at Sepang was inserted at
  round 16 and everything from the old round 16 shifted up, so the season now
  ends at Abu Dhabi in round 23. Yes, the race at Kuala Lumpur is called the
  Bahrain Grand Prix. Andrew confirmed that; OpenF1 agrees.
- **Rounds 12-22 are drawn**, a straight round robin per division: every pair
  meets once, round 22 is seeded 1v2, 3v4 and so on by first-half scoring
  average, and every team takes the OVER five or six times with both sides
  inside the opening three rounds. `scripts/schedule2.mjs` draws it and checks
  it; `scripts/schedule2.sql` is what was run. **Round 23 is deliberately
  undrawn**: it gets seeded 1v12, 2v11 once round 22 is scored.
- `home_team_id` IS the OVER seat (Admin.jsx:547). Home carries no other
  meaning, in either half.
- **`teams.division_h2`** splits divisions by half so first-half standings keep
  rendering as they were played. `TeamStandings.jsx` picks by round, and the
  team game now resets at the half while the individual game runs all 23 races.
  **`scripts/division_h2.sql` may not have been run yet** — the app falls back to
  the first-half division when the column is missing, so nothing breaks, but
  second-half standings will not group correctly until it does. Check first.

### The Vegas refresh itself

In progress on branch `vegas-second-half`, 10 commits, all pushed. Not merged, nothing user-facing changed. Design is settled; the data is not.

Open it at `?vegas`, NOT `#vegas`. Vercel SSO on protected previews redirects without the fragment, so a hash entry lands you on the normal light app looking unchanged. The query param survives. Both work locally where there is no auth redirect.

Goal: Home answers two questions. What am I doing this week, and who am I cheering for. It is state-driven: no picks, locked, live, final. Mock controls at the top of the page switch state and are not part of the design.

The centrepiece is the rooting board. All 22 drivers in grid order before the race, running order during, finishing order after. Two columns for the two teams, each showing what that driver is worth to that team. Ring count is pick count, two rings meaning both teammates have him. Thumb up green for root for, thumb down pink with the face greyed for root against. Only the 10 pool drivers get a full row; the other 12 are 30px context lines since they cannot score.

Color rules, agreed with Andrew and enforced in theme.vegas.js:
- blue normal, green good to go or won, pink the other team or a problem or needs attention
- our side goes green when won and grey when lost, theirs lights up only if they beat us
- those win/lose colors apply ONLY once the race is scored. Mid-race stays blue and pink and says ahead/behind, never won/lost. Nothing should look decided while a race is running.
- labels are DM Sans, never Bebas. Bebas is for chips, stats and headers only, and ships one weight so never set 700 or 900 on it.

UI copy is fragments, not sentences. See [[f5-ui-copy-is-fragments]].

### Blocking correctness problem

The board's margin counts driver points only. It is missing three things that Admin.jsx does count, so a stated margin can be wrong by up to 24:
- order_bonus, 6 per player for all 5 picks in exact finishing order (Admin.jsx:481)
- best_finish_bonus, 3 per player (Admin.jsx:502)
- pit_matchup_pts, BOX BOX winner +5 loser −1, so 6 of swing between the teams

Andrew's instinct that a 7+ point margin is safe is exactly right for BOX BOX alone, since 6 is its max swing. It does not hold once the other 18 is also missing.

Order bonus and best finish ARE computable from a running order, same as driver points. BOX BOX is the only thing genuinely unknowable mid-race, since it needs the constructor's first stop to have happened. So the rule should be: include order and best finish always; if the stop has not happened and the margin is 6 or less, refuse to call it.

Doing this properly needs the pure scoring math extracted out of scoreRace() in Admin.jsx, which is currently welded to the Supabase writes and cannot run read-only. Reimplementing the rules inside VegasHome would give two copies that silently disagree, the same shape of bug as DRIVER_NAMES being trapped in Admin.jsx.

### Decisions Andrew still owes

- Cut the older BOX BOX card lower on the locked page? It now duplicates the board header and only adds "+5 or −1".
- Should Final show the true score including all three missing components? That is the honest fix above.

### Next chunks, not started

- Standings and the team table in the Vegas look, fewer columns and bigger type, folding in the jump chip scoped earlier
- Home reading live Supabase data instead of the hardcoded snapshot

**RESOLVED 2026-08-17: the second-half schedule now exists.** `schedule` covers
rounds 12-22, so a real second-half Home has an opponent to show. See below.

### What the recap deck learned that this should reuse

The deck went from unseen to verified on 2026-08-17 and the tooling transfers:

- **Drive Chrome headless through `public/fit.html`** to see any screen at a
  true phone viewport. macOS Chrome clamps its own window to about 500px, so
  `--window-size` is useless for testing a 375px phone; the iframe is the fix.
  This is how everything finally got looked at, and the Chrome extension still
  will not pair (`list_connected_browsers` returns empty).
- The layout traps listed under the recap section all apply here too, especially
  animating an SVG attribute while the transition targets the CSS property, and
  `position: relative` painting above non-positioned siblings.
- **Read rendered copy as copy.** `npm run peek` exists because the deck's voice
  mistakes all happened in template strings that were reviewed as code.

## Open work items

Matchup leading player stat: the higher scorer on the winning team in a head-to-head matchup. Compute at render time like trophies. Add to player stats and the glossary.

Automated driver pools (deferred to August 2026). Goal: generate pools automatically the Monday before each race. Rule: 3 random drivers from driver standings positions 1-5, 7 random from positions 6-15, weighted to avoid drivers who appeared in recent rounds' pools. Prior pools are already in races.top_drivers / races.mid_drivers, so repeat-avoidance needs no new storage.
Blockers found 2026-07-20, all unresolved:
- RESOLVED 2026-08-19. src/standings.js builds the real drivers' championship. OpenF1 has no standings endpoint (/v1/standings and /v1/driver_standings 404) and its session_result carries points for only three 2026 sessions, so both look like answers and are not. /v1/position is populated for every session, and the last position record per driver is where they finished: checked against the official Australia result, all 22, same order. Sprints count and pay 8-7-6-5-4-3-2-1. Totals reconcile exactly at 1255, which is 11 races at 101 plus 4 sprints at 36.
  OpenF1 rate limits and answers 429. That is what made two runs a minute apart count 14 races and then 12, and it was silently swallowed. get() backs off to 8s and gives up loudly; finished races are cached in scripts/f1-results.json so a rerun is 1.6s instead of a rate limit.
  A session OpenF1 has nothing for answers 404, not an empty list. Bahrain and Saudi Arabia 2026 are both that, which is also why neither is on the F5 calendar. They are recorded as skipped rather than thrown.
- OPEN QUESTION 2026-07-25, gates the live rooting board. drivers.js warns that OpenF1 returns 401 across the whole API while a session is live, which is exactly when a live board would poll it. Tested during the Hungary weekend and got 200s from /v1/position with real data, but no session was live at the time, so that proves nothing. If the 401 is real, live results need a server-side proxy with a cache, which is a new service. The only cheap test is polling /v1/position during an actual race hour.
- RESOLVED. Server-side code exists: `api/` with `_supabase.js` and three cron functions, and `vercel.json` carries the schedules. The service-role key turned out to be unnecessary — Admin writes driver pools from the browser with the anon key, so RLS already allows the same write from a function, and `api/_supabase.js` uses the anon key deliberately. No new secret was added. Cron calls are authed on `CRON_SECRET` alone, which Vercel sends as a bearer token on scheduled calls and which is also how to trigger by hand. The `x-vercel-cron` header was accepted on its own until 2026-10-21, when a curl with that header spoofed ran the job, so it is gone.
- An emailed digest on generation day was wanted. No mail provider is set up, so that is a third new service.
- RESOLVED 2026-07-24: DRIVER_NAMES was module-local to Admin.jsx. It now lives in src/drivers.js and is exported. Admin.jsx imports it.
- RESOLVED 2026-07-24: name matching now goes through canonicalName() in src/drivers.js, backed by a NAME_ALIASES map, instead of string equality. Antonelli, Albon, Hulkenberg and Perez variants are covered.
RESOLVED. Cron automation shipped and kept the veto: `api/cron/pools.js` runs Tuesdays at 15:00 UTC and will not overwrite a pool already set by hand in Admin. `?force=1` with the secret is how to redraw, not clearing it and waiting. `api/cron/standings.js` refreshes the drivers' championship Mondays at 14:00 UTC. **Never ran in production until 2026-10-22, and here is why**: Vercel fired all three on schedule (the Observability > Cron Jobs view shows the Monday 2026-10-19 call as a 4XX), but `CRON_SECRET` was never added to the Vercel project, so Vercel sent no bearer token, and Vercel does not send an `x-vercel-cron` header either, so `authorized()` answered 401 to every scheduled call since 2026-08-19. The function itself runs in about 16 seconds when called properly. driver_standings had one write, 2026-08-19, until Claude refreshed it by hand on 2026-10-22; rounds 12 to 18 were drawn off August positions (Andrew: leave round 18 as drawn). **The fix is Andrew adding `CRON_SECRET` in Vercel, Production scope, and redeploying**; the Run button on Settings > Cron Jobs then tests a job with real auth. Once it is set, the pools cron starts drawing on Tuesdays and Fernolo starts filling missed picks nightly, which has never actually happened.

RESOLVED 2026-08-19: Admin now writes the full finishing order. Rounds 3-11 keep the five they were written with; nothing rewrote history.

## The Paddock, the alternate weekly

**Built 2026-08-28, rebuilt on ESPN's shape 2026-08-29, at `/week2`.** The same
week as the Vegas deck, in the opposite register: dark, full-bleed photography,
serif headlines, one red.

**Nothing scrolls.** Andrew, 2026-08-29: everything has to appear as a story on
its own page. So the paper is a run of 22 fixed pages with a contents page in
front, and every page measures itself and scales to fit.

**`/week` is untouched and neither one gates the app.** The deck is still what
opens after a round is scored. The Paddock exists to be put next to the deck so
Andrew can pick, and until he does it is reachable only by URL.

    src/weekly.js    the maths. Shared with the deck. NEVER forked.
    src/wire.js      which story runs, why, and in what words.
    src/Paddock.jsx  the paper. Nothing in here computes a score.

Overrides: `?player=`, `?round=`, `?story=4` opens a story on its cover, and
`?story=4&frame=2` opens page 2 of that story, so every page can be
photographed.

### ESPN's shape

Taken from ESPN's own F1 recaps, which run: the winner card, then the headline
and byline, then an opening paragraph carrying the result, then **Key points**
as a bullet list, then the report, then what it means for the championship.

The lead story lays its pages out explicitly to hold that order, in `pageSpec`:

| page | what |
|---|---|
| cover | the bleed: kicker, headline, standfirst, byline |
| 1 | the winner card, and the result in a sentence |
| 2 | **KEY POINTS**, five bullets, no prose under them |
| 3 | the report: the graphic that proves the angle, and the angle |

Everything else zips its frames against its paragraphs, one graphic and one
paragraph a page, capped at two content pages. A slot that needs a different
pairing declares its own `pageSpec`, which is also what keeps the Power Index
board on a page of its own.

### The running order, and why each story is in the paper

Nine slots, fixed, in Andrew's order. What runs *inside* a slot is chosen by
weight: every slot builds each angle it could run, the strongest prints, and the
reason is kept on the story as `why`. `npm run peek:wire` prints the reason
under every headline, so the paper can be argued with.

| # | slot | what decides the angle |
|---|---|---|
| 1 | Your matchup | **Always the lead.** The angle is whatever decided the matchup: `cause` in weekly.js, which is the line, one driver, one of the two of you, or nothing in particular. An upset your team was in outranks the last two. |
| 2 | Around the league | The week's own story, the same for everybody. A record score beats an upset beats a tight week beats the line splitting the league beats a blowout. The fallback is the closest matchup, which always exists. |
| 3 | The pit lane | Two questions, four stories: did the team win the line, and did you score on the Needle. |
| 4 | Your points | Your score, where it ranked, the driver you walked past, the week's podium and who leads the season. |
| 5 | Power Index | See below. |
| 6 | The album | The advertisement. |
| 7 | The notebook | The flex slot: best or worst week of the season, a perfect hand, a run of wins, the week's trap driver, schedule luck, a lopsided teammate split, or the driver who moved the round. |
| 8 | Your flag | The same write and precedence as the deck's card 4. |
| 9 | Next | Round, deadline, and the button to the picks. |

### The Power Index

**Weights set by Andrew 2026-08-29: 75% season average, 20% the last five
rounds, 5% the last two.** Three windows, not two, and they sum to 1.

It is **not the standings**. The standings answer who has scored most all
season; the index answers who you would least like to draw next week. Built
twice in `weekly.js`, this round and the round before, so a place carries its
own movement.

**The ratings stay off the page.** Andrew: no need for all the numbers. The
board shows the top ten, the move since last week, and where that player sits in
the player standings, and nothing else.

### Rules these files exist to hold

1. **Every headline carries a pun or an angle**, and stops there. Andrew,
   2026-08-29, on "Cal Aggie bring in the harvest, on one pit stop": leave it at
   that. No tails. The angle still picks the story; it does not get appended to
   the headline.
2. **The puns come off the two vocabularies the league already has.** `TEAM_PUN`
   is keyed on the three-letter code from teams.js, `DRIVER_PUN` on all 22
   canonical names. A missing team or driver falls through to a plain line.
   Andrew wrote most of the 164 team lines himself on 2026-08-29, team by team,
   and his wording is used verbatim including the punctuation.
   - **`{t}` goes wherever the team belongs in the sentence**, not only at the
     front. "Forecast for {t}: cloudy with a chance of losing" is a headline and
     "{t} deliver" is a headline, and both are the same field. A line with no
     `{t}` at all prints as written.
   - **The placeholder holds the short name**, so a line that wants the part the
     short name drops carries it: `{t}.com`, `{t} 1851`.
   - **A line that says "you" only runs over the reader's own team.** The same
     bank writes headlines about somebody else's upset, and "You put the W in
     Wildcat" over a team the reader is not on is addressed to nobody.
     `ADDRESSES_READER` gates those, and `teamLine` takes a `self` argument.
   - **A line that names a player goes stale when that player moves.** Three do:
     TNT Roku's Thompson line, and AgSlipstream's Dan and Brian. Check the
     roster before writing one, the way "the Luxor boys" was checked.
3. **A pun that claims a rout cannot run over a one-point win.** `BIG_ONLY`
   holds the overstating lines, filtered out under a ten-point margin.
4. **The choice of line is hashed off the reader and the round, never random.**
5. **No two stories in one paper may headline the same driver.**
6. **A headline names somebody by surname unless the league holds two of them**,
   and then it uses the whole name. Chart labels are narrow and take an initial
   instead: `shortNames` for charts, `nameIn` for headlines.
7. **Players are people and nobody's pronouns are recorded.** They/them for a
   player. The 22 drivers are a known grid and take he/him.
8. **A number has to be worth printing.** A swap gains at least five points
   before it is called the one you walked past.
9. **The reader is in every chart of their own week.**
10. **Nothing here computes a score.**

### Fit, and why a page clips

Every page is measured and scaled, floored at `MIN_SCALE = 0.74`. **The lever is
page height, not font size**, the same as the deck: a page that is already
scaling gets taller when you raise a font and the scale drops by about as much.

**Measure with a ResizeObserver, not a timer.** A headshot off a CDN has no
height until it lands, so a page full of faces measures short, scales to 1 and
then clips when the images arrive. That is exactly how the Power Index board
shipped clipped at the top and bottom. A CSS transform is paint-time, so
`scrollHeight` already reports the untransformed height and nothing has to be
released to read it.

`document.documentElement.dataset.fit`, `.natural` and `.have` carry the last
measurement, so a headless browser can read what a page actually did. At 393x852
the page area is **617px**; anything over that scales.

### Checking it

`npm run peek:wire` prints every headline for all 48 with the reason underneath,
and `npm run peek:wire "Andrew Ishak"` prints one whole paper. Headlines are the
point of this UI and they get read as copy, not reviewed as template strings.

`npm run smoke:paddock` renders every page for all 48 through react-dom/server
and fails if a story is identical across players. **Rendered HTML cannot be that
test on its own**: the pager draws one page at a time, so the check hashes the
story rather than the markup. `ad` and `flag` are flat by design and say so.

`npm run check:paddock` loads the pages in a real browser with `npm run dev` in
another shell, because **the bundled smoke run is not the browser**: esbuild
reorders module-level constants.

**An infinite CSS animation hangs that check rather than failing it.** A page
that never settles never returns from `--dump-dom`. The album sleeve was drawn
spinning as artwork and did exactly that; it turns only while the track plays
now. Both browser checks carry a hard timeout, because
`--virtual-time-budget` does not bound a page waiting on a slow CDN image.

Announced to the league in the deck, so these are now promises:
- The pit stop input must accept up to 4.5 seconds. **Done 2026-08-18.** Raised in MyPicks.jsx, PracticePicks.jsx, the Schedule.jsx guess bar and Admin's random-pick generator. Driven to the stop in the browser: the dial reads "4.5 or above".
- Fernolo 5 Bort, Formula 5 Bot's less popular cousin, makes random picks for anyone who misses the deadline. **Written and scheduled**: `api/cron/fernolo.js`, nightly at 03:00 UTC, which is 8pm Pacific and three hours after a 5pm deadline, so a missing pick can still be filled by hand from Admin first. Nightly rather than weekly because the deadlines are not all on the same day. It only acts on a race whose deadline passed in the last twenty-four hours, and inserts only, so somebody who picked is never overwritten. `?dry=1` with the secret returns who it would fill and a sample pick without writing, which is how to check it before trusting a Friday night to it. It marks its rows `auto: true`, and if that column does not exist yet it retries without the label rather than dropping the picks. **Not confirmed to have fired on a real deadline** — check a run before calling it done to the league.
- Round 23, if the FIA holds it, is seeded 1v12, 2v11 and so on.

## The player card

**Live 2026-10-02.** Tap a player anywhere and their card comes up in the middle
of the screen: big face, big name with flag, team and logo, driving style, their
slogan in quotes, this season's four numbers, and the career underneath.

PlayerCard.jsx: the modal and the plumbing. `PlayerCardProvider` wraps the whole app in main.jsx, outside App, because the weekly deck returns before the shell renders and a face in the deck has to open the same card as a standings row. `usePlayerCard()` hands a page the opener; `PlayerTap` wraps anything that should open one. `PlayerCardBody` is the presentational half, so scripts/smoke-card.jsx renders all 48 without a network. The league loads once, on the first open, five reads, and is kept for the session. `?player_card=Andrew%20Ishak` opens one on load, so every card can be photographed.
playerCard.js: the card computed. Pure. buildPlayerCard(db, name).
drivingStyle.js: the driving style, computed. Pure. Three axes, Andrew's, 2026-10-02: **good** (top 10, midfield, bottom 20, on points a race, the way /players ranks), **selfless** (pit guesses further from the field's median than the league's median player, which is what moves the team's line), **daring** (picks the field makes less often: the share of the field that made the same top pick, put the same drivers in their order and named the same best finish, below the league median). Not selfless is **independent** and not daring is **conservative** (Andrew, 2026-10-03); the card names the side a player is on rather than striking the trait through, and that side is drawn blue, since green means good. Both measures are relative to the league, so half the league is selfless and half daring by construction. Twelve types, named in `STYLE_NAMES`, Andrew's to rename. "Top 10" is places 1-10, "Midfield" 11-28, "Bottom 20" 29-48; the brief said top 10, top 20, bottom 20, which leaves 21-28 unnamed, so the midfield took them.
slogans.js: a hundred sports movie lines adapted for driving cars, and the 48 that run, one a player, fixed in `SLOGAN_OF`. A player not in the map gets one hashed off their name, so nobody is blank.
history.js: prior seasons, on paper. 2023 and 2024 are Andrew's final tables, pasted 2026-10-02, with every round's score in historyRounds.js, which scripts/history-rounds.mjs generates from the sheets and checks against every total; never hand-edit the generated file. **Podiums are computed from the round scores, first, second and third only**, because the sheets' own podium column sometimes counted a top ten (Andrew, 2026-10-02); a week's places are shared on a tie. 2025 has its rounds too (pasted later the same day), so all three prior years are computed alike; the wheel and flag on the 2025 sheet are trophies that are not a podium. **The loo is the World Champion's mark** (Andrew, 2026-10-02): first in a season's table is `champion`, which also gives Minatte 2023, whose sheet carried no mark, and the card writes the years under the team name in gold. The 2025 constants moved here from PlayerStandings.jsx, which now imports them. The 2024 shared seat, "Stacy M / Heather I", is credited to both and marked `shared`, counted once in the league level. **Points a race on the card is era-adjusted**: `LEAGUE_PPR` is every point over every player-race that year, and playerCard.js scales a prior year's PPR by 2026's level over that year's, so a 2023 season (Baku paid 64) sits on 2026's footing; the raw figure stays on the row as `ppr` and the table says the three years are adjusted. Set by Andrew 2026-10-02. The card lists every podium above the career table, **folded by default** (Andrew, 2026-10-02: expandable, and smaller): the count and the whole trophy case as marks on one line, and a tap opens one line a podium, the cup or medal, the place in its metal, the year and the Grand Prix. It carries no small gray numbers: a number is white and at least 15px.
scripts/smoke-card.jsx: renders all 48 cards through react-dom/server, checks every card has its parts and differs from every other, the bank is 100 and the 48 are in it. npm run smoke:card, in smoke:all.

Where the taps are: every row on /players, the two opponent tiles and the two names under each team on the Home matchup card, the four seats on the Home board's pick list, the faces and plates at the head of the four-hand board (Home and the deck's matchup press), and every name on /schedule's matchups.

The card scrolls inside itself on a 375x667 phone: the 2026 row of the career table sits just under the fold. The lever is card height; the face is 110px and every gap is already cut.
## The second weekly deck, /week?v=2

Built 2026-10-05 at Andrew's ask: "more white space and have each card have a clear action or takeaway." Six cards, one press each. **The gate and `/week` since the evening of 2026-10-05** ("push it so it's the main cards now"), with the same `?player=`, `?card=` and `?round=` overrides; the first deck is still at `/week?v=1` and `check:weekly` walks it there. Round 16's seen flag was reset (`WEEK_SEEN_V[16] = "v2"`) so everyone who had closed the first deck sees this one once.

| card | what |
|---|---|
| 1 | Round n Recap. "Your team won!", the two cars with the winner's nose ahead and in front, the two totals, then CONTINUE WITH MUSIC, CONTINUE WITHOUT MUSIC, Skip the recap (home). No bottom bar. |
| 2 | The podium: P2 left, P1 raised and bigger in the middle, P3 right, scores counting in under them. Then P4 to P7 in a row of four, then P8 to P10 plus one more tile: you if you are not in the ten, else your teammate, else P11. |
| 3 | Your box score: the five drivers as faces with what each was worth, then every line of the individual score (top pick, midfield, order bonus, best finish guess, pit stop, weekly top 10) and the total. |
| 4 | The matchup taken apart. What separated you: drivers only one side held, copy for copy, the bonuses where they differed, and BOX BOX with the line and the stop, lit when it decided the result. Under it a greyed "both teams had" box of the pairs that cancelled. |
| 5 | Where you stand: your place and the team's as two tiles, then both tables. |
| 6 | The same last card as the first deck (CardNext). |

Files. `src/WeeklyV2.jsx` is the cards and the shell. `src/weeklyV2.js` is pure: `buildWeeklyV2(buildWeekly(...))` regroups what buildWeekly already holds, no new scoring rule. `scripts/smoke-weekly2.jsx` (`npm run smoke:weekly2`) renders all six cards for all 48 and asserts the matchup arithmetic closes (named differences plus the line equals the margin) and the box score lines sum to the score. The shell, Head, Face, Logo, Count, StandingsTable and CardNext come from `Weekly.jsx` through the export at its end, so the two decks share one copy.

**The cars.** `public/cars/<CODE>-top.png` and `<CODE>-side.png`, 24 teams, transparent cutouts 800 wide, from Hedra renders Andrew made 2026-10-05. Named by eye from contact sheets, the SPC Network pattern; the source PNGs sit in `hedra_assets_2026-10-05/`, ignored by git. The side views came off with u2net through `scripts/cut-cars.py` (the model is `u2net.onnx` from the rembg releases, 176MB, not in the repo). **The top views are recut with `scripts/recut-cars.py`, 2026-10-06**: u2net works at 320px and took the thin parts for background, so Drivetex and others lost their front and rear wings and some wheels. The recut floods the background in from the frame edge (bright, nearly colourless, smooth) and keeps everything else, however thin; it reads the 800-wide studio JPEGs from git (`git show dafa4c2^:public/cars/<CODE>-top.jpg`). Bronco keeps a sliver of floor reflection under the rear. Check a recut on a dark contact sheet before committing it. Top views face left. Card 1 draws both top views on a lane with a checkered line down the left, the winner's nose across it (Andrew: "crossing the finish line first"). The leading car sits at `left: 1%`: the lane hides overflow, and at -4% it clipped the front wing. `CarImg` tries the PNG, then a JPEG, then the logo, so a team with no car is never blank. The side views are unused so far.

**The podium.** The top three are one picture, not three tiles (Andrew, 2026-10-05): P1 in the middle and biggest, P2 and P3 either side, lower and behind, the player card's square photo with the side fades doing the overlap. Place, name and team under each, bigger than anything else on the card, and the scores count in. The three land slowly, then the rows of four. This card sits at the fit floor on a 375 by 667 phone, so anything added to it comes off something else.

**The matchup card** is green for your side and pink for theirs throughout, the way the first deck's board reads, and its section titles are display size, not labels. The reason line says it plainly: "They had Verstappen and you didn't. 25 points."

**Signs, 2026-10-11.** Cards 2 to 5 are titled by `Sign` in WeeklyV2.jsx, the words in pink inside a lit pink tube (Andrew: "the podium" should be in a neon pink sign; Your Week and Your Matchup likewise, and Where You Stand went the same way for the set). The podium card's round line moved to the foot, under every face, and **the winner's week runs under the three on the podium** in Andrew's shape: "This is Maggie's first win of the season and the 5th of their career. The win moves them from P32 to P27. Congrats, Maggie!" The numbers are `winner` on buildWeekly: season wins off the standings table cut to this round (so this win counts), career wins adding the seasons on paper in history.js, and the places on points a race before and after. They/them for a player. Fitting the sign and the line on a 375x667 phone took the podium photo band from 10/4.1 to 10/3.6, the small tiles' faces from 44% to 38% and their padding from 7px to 3px; the card measures 722 natural against the 0.72 floor there, so nothing more goes on it without something coming off.

**Pronouns, 2026-10-11.** The winner line says his or her, not their: Andrew, "instead of their, let's say his or her." src/pronouns.js holds WOMEN, MEN and BOTS by full name and `pronounsOf(name)`, the lists confirmed by Andrew the same day ("yup you got it"); the Bot is it, and a name in none of the three gets they. The deck's write-ups read it and nothing else does; the Paddock's rule 7 (they/them for a player) still stands there. **The advert on the last card sells the newest song** (`TRACKS.texas` in CardNext) with its cover at 80px, GET TUBEY TEXAS TIME NOW over "Live from South Congress, Austin, Texas", the review "this actually would make the country charts" from Mascot Songs Monthly, and the download hands out tubey-texas-time.mp3; it no longer follows the round, so smoke-weekly's round 16 check stops at card 1.

**Music.** `PLAYLIST` comes from src/songs.js, newest song first (Kimi El Hijo, then Tubey Texas Time, then Bahlaysia, then Tubey, then Velvet Thunder). CONTINUE WITH MUSIC starts the first; the pill beside NEXT carries play or pause, the title, and a next arrow that walks the list and loops, and it opens on whatever the jukebox already has playing. **Leaving the deck does not stop the song** (Andrew, 2026-10-11: "even when people close the cards, the song should still play"); it plays on over the app and the jukebox beside Viewing as is what pauses it. **Tubey Texas Time** is `TRACKS.texas`, `public/tubey-texas-time.mp3`, 134 seconds, copied 2026-10-11 from the file Andrew dropped in the project root, for round 18 in Texas. Its cover, `public/tubey-texas-time.jpg` (Tubey with a guitar on South Congress, 480px JPEG off Andrew's 1024px PNG), sits at 92px beside NEW SONG and the title on card 1; `cover` on a song is what draws one, and a song without one gets the drawn `Sleeve` from Jukebox.jsx.

**Kimi El Hijo and the jukebox, 2026-10-27.** Andrew: update the song, and "a little song popup where people can always choose which music they want to listen to, in reverse chrono order", with an option to see the English lyrics. src/songs.js is now the one list of songs, newest first, each with its file, title, date, a line under the title, optional cover, optional review for the advert, and optional English lyrics as blocks; `TRACKS` (keyed by name) and `PLAYLIST` (the keys in order) are derived from it, so **adding a song is one row at the top of songs.js and the file in public/**. Card 1's NEW SONG and the last card's advert (GET KIMI EL HIJO NOW, its line, its review, download of its file) both sell `SONGS[0]` and follow it on their own. src/Jukebox.jsx is the popup: a round music button in the shell header beside Viewing as, always there, a note when quiet and bouncing bars inside a blue glow while a song plays; it opens a bottom sheet listing every song with play or pause, NEW on the first, ENGLISH LYRICS under a song that has them (opens the lyrics in the same sheet, a gold heading a section, the shouted lines in italic), STOP THE SONG and CLOSE. Kimi El Hijo is sung in Spanish; the lyrics on it are Andrew's English. The file is `public/kimi-el-hijo.mp3`, 78 seconds, copied from "Que Corra Kimi 2 Better.mp3" that Andrew dropped in the project root; the lyrics are his second English draft, pasted the same day. The cover is `public/kimi-el-hijo.jpg`, Kimi and Toto under confetti at the Angel of Independence, a 480px JPEG off the 1024px PNG he sent. The line under the title is his: "The Official F5 Song for Mexico City". **The review is empty until Andrew writes one**: a line and a review for the advert went in here on 2026-10-27 and he pulled both the same day, "never write for me"; the advert leaves the review out. Fitting the button in the header took the logo from 36% to 24% of the row and tightened Viewing as by 5px, measured with fit.html at 393 and 375 so the full name still shows; at 320 it ellipsises, as it did. `npm run smoke:weekly` checks the list is newest first and the advert sells its head.

**Open.** The "shoulder gradient" Andrew asked for on the podium tiles is a radial glow in the accent colour at the top of the tile, falling to the card colour; the player card he was pointing at could not be found in the code, so this is a reading and he may correct it. Cut-out cars on black would need an image tool this Mac does not have.

## The team card and the box score

**Built 2026-10-04.** On /schedule, the logo or name of a team opens its card, and the rest of a matchup card opens that matchup's box score. Both live in the same provider as the player card (PlayerCard.jsx), so a face on a team card opens the player card on top, and a played round on a team card opens its box score.

teamCard.js: the team card computed. Pure. buildTeamCard(db, teamId). Off teamTable.js like /teams: season record and average (rank of 24), second-half record, champ points and place, BOX BOX won-lost-push, each player's share of the team's points with BOX BOX left out (rounded to make 100), every fixture played or to come, and the history: the first half as played, promoted or relegated, and the lore.
teamLore.js: each team's origin story, copied from docs/F5_Team_Lore.md without the Players lines. Edit the doc and copy it across.
TeamCard.jsx: TeamCardBody, presentational. Takes `onPlayer` and `onMatchup` rather than importing PlayerCard.jsx, so the two do not import each other.
MatchupBoxScore in VegasHome.jsx: the home page's Marquee, Scoreboard, BoxBoxScore and HandsColumns for any round, seen from `viewer`, a player in the matchup (yours if you are in it, the UNDER side's player 1 otherwise). PlayerCard.jsx reaches it by a dynamic import because VegasHome imports PlayerTap. **It draws nothing before the deadline**, because useLeague shows the viewer's own team's picks early and the viewer is somebody else's team. "You" is the reader (?player= or f1_user), not the viewer.
`?team_card=EBR` and `?matchup=16:Zack%20Girgis` open one on load. scripts/smoke-card.jsx renders all 24 team cards.

**Team card everywhere, 2026-10-05.** Andrew: "it should be everywhere." A team opens its card from: every row on /teams and /power (the whole row, the way /players rows open a player) and the Your team box; the team name under each name on /players; the team line on a player card; the opponent card, the matchup card, the scoreboard and the BOX BOX strip on Home and in the box score; the schedule's matchups and its champ-points scorecard; the deck's result card and team standings rows (whose player rows now open the player card too); and the second deck's cars and its "What separated you" header. `TeamTap` and `useTeamCard` take a team id, a three-letter code or any of its names. Opening a team closes an open player card or box score, because the team sheet paints beneath both. The card's headline is the place in the division and the champ points, two big tiles under the name (Andrew: make that prominent).
