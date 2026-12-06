// The button to the last-race previews, at the top of Home, /schedule, /teams
// and /players for the week of the last race (Andrew, 2026-12-05). In a file
// of its own so those pages do not pull the decks in to draw one button.
//
// It comes off when the scores for the last race go up (Andrew, the same
// day): the button asks for itself whether round 23 has a score yet, one small
// read shared by every page, so no page has to tell it.
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { V, display, textGlow, edgeGlow } from "./theme.vegas";

// The round the previews are about: the last one of the season.
export const FINAL_ROUND = 23;

// null while unknown, then true or false. Kept for the session once the race
// is known to be scored; an unscored answer is asked again on the next mount.
let scoredOnce = null;
async function finalScored() {
  if (scoredOnce) return true;
  const { data: races } = await supabase.from("races").select("id").eq("round", FINAL_ROUND).limit(1);
  if (!races || !races.length) return false;
  const { data: scores } = await supabase.from("scores").select("race_id").eq("race_id", races[0].id).limit(1);
  scoredOnce = Boolean(scores && scores.length) || null;
  return Boolean(scoredOnce);
}

export default function FinalLink({ show = true }) {
  const [scored, setScored] = useState(scoredOnce);
  useEffect(() => {
    let on = true;
    finalScored().then(v => { if (on) setScored(v); }).catch(() => {});
    return () => { on = false; };
  }, []);
  // Drawn only once the answer is in, so it never shows and then goes.
  if (!show || scored !== false) return null;
  const go = e => {
    e.preventDefault();
    window.history.pushState(null, "", "/final");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  };
  return (
    <a href="/final" onClick={go} className="v-follow" data-ring={V.gold} style={{
      "--fc": V.gold, display: "block", textAlign: "center", textDecoration: "none",
      padding: "14px 14px", borderRadius: 14, marginBottom: 18, background: `${V.gold}12`,
      ...edgeGlow(V.gold, 0.8),
    }}>
      <span style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.06em" }), ...textGlow(V.gold, 0.8),
        textTransform: "uppercase" }}>Preview the last race</span>
    </a>
  );
}
