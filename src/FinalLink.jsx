// The button to the last-race previews, at the top of Home and /schedule for
// the week of the last race (Andrew, 2026-12-05). In a file of its own so
// those two pages do not pull the decks in to draw one button.
import { V, display, textGlow, edgeGlow } from "./theme.vegas";

// The round the previews are about: the last one of the season.
export const FINAL_ROUND = 23;

export default function FinalLink({ show = true }) {
  if (!show) return null;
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
