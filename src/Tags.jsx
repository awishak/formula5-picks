// The end of season marks, one copy. Andrew, 2026-12-06: a foil World Champion
// tag for whoever won, a foil Top 12 for the rest of the top twelve, a
// Promoted tag, and a muted Relegated one. The foil is the player card's
// World Champion pill (v-foil in motion.js), drawn once here so a row, a
// player card and a team card all carry the same sticker.
import { V, label, textGlow } from "./theme.vegas";
import { LAST_ROUND, ZONES } from "./finishRange.js";

const pill = (size, extra) => ({
  ...label({ fontSize: size, letterSpacing: "0.12em" }),
  padding: size >= 14 ? "5px 12px" : "3px 9px", borderRadius: 999,
  display: "inline-block", whiteSpace: "nowrap", lineHeight: 1.25, ...extra,
});

// tight: for a tag that has to fit a narrow column, the name column of a
// /players row. Closer tracking and padding, and it may break onto a second
// line before it runs under the number beside it.
export function FoilTag({ children, size = 13, tight = false }) {
  return (
    <span className="v-foil" style={pill(size, {
      ...textGlow(V.gold, 0.7), border: `1px solid ${V.gold}88`, background: `${V.gold}14`,
      ...(tight ? { letterSpacing: "0.03em", padding: "3px 8px", whiteSpace: "normal",
        maxWidth: "100%", borderRadius: 12, textAlign: "center" } : null),
    })}>{children}</span>
  );
}

export function PromotedTag({ size = 13 }) {
  return (
    <span style={pill(size, {
      color: V.green, border: `1px solid ${V.green}`, background: `${V.green}1c`,
      boxShadow: `0 0 10px ${V.green}55`, ...textGlow(V.green, 0.6),
    })}>Promoted</span>
  );
}

// Muted on purpose: no glow, no colour, the one tag nobody wants lit.
export function RelegatedTag({ size = 13 }) {
  return (
    <span style={pill(size, {
      color: V.text2, border: `1px solid ${V.border2}`, background: "transparent",
    })}>Relegated</span>
  );
}

export const TagLine = ({ children, style }) => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 5, ...style }}>{children}</div>
);

// Nothing is won, promoted or relegated until the last round is scored.
export const seasonOver = lastRound => lastRound != null && lastRound >= LAST_ROUND;

// What a player's place in the final table earns: 1 the title, 2 to 12 the
// top twelve. Null before the season ends and from 13th down.
export const playerHonour = (place, over) =>
  !over || !place ? null : place === 1 ? "champion" : place <= 12 ? "top12" : null;

// What a team's place in its division earns. index is 0-based in table order,
// so two teams level on points are still told apart by the tiebreak.
export function teamHonours(division, index, over) {
  if (!over) return { champion: false, promoted: false, relegated: false };
  const place = index + 1;
  return {
    champion: place === 1,
    promoted: division === "second" && ZONES.second.up.includes(place),
    relegated: division === "championship" && ZONES.championship.down.includes(place),
  };
}

export { TEAM_TITLE } from "./teamCard.js";
