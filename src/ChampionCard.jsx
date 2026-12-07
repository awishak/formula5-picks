// The champion's card (Andrew, 2026-12-07): the video of Harold as champion on
// a card in front of the whole site, the way a player's card comes up, on a
// person's first visit and not again. ?champion=1 brings it up any time.
//
// It rests on a still of his face. One press plays the video with its own
// sound, his quote, and when the video ends Harold at the Hut starts 45
// seconds in ("everyone to hear his quote, then the music"). The song cannot
// start by itself, a browser wants a tap for sound, so the same press unlocks
// the song silently and the end of the video starts it. The song keeps
// playing after the card is closed, the way a jukebox song does.
// The words are the foil tag the tables carry and his name, nothing else.
import { useEffect, useRef, useState } from "react";
import { V, display, label, card, edgeGlow, VEGAS_CSS } from "./theme.vegas";
import { FoilTag } from "./Tags.jsx";
import { pauseSong, primeSong, playSongAt } from "./themeSong.js";

export const CHAMPION = {
  name: "Harold Gutmann",
  src: "/harold-champion.mp4",
  // Two seconds in, his face in the helmet, 960px wide.
  poster: "/harold-champion.jpg",
  song: "/harold-at-the-hut.mp3",
  songFrom: 45,
};

const SEEN = "f5_champion_seen";

const firstVisit = () => {
  try {
    if (new URLSearchParams(window.location.search).get("champion")) return true;
    return !localStorage.getItem(SEEN);
  } catch (e) { return false; }
};

export default function ChampionCard() {
  const ref = useRef(null);
  const [open, setOpen] = useState(firstVisit);
  const [playing, setPlaying] = useState(false);

  const close = () => {
    try { localStorage.setItem(SEEN, "1"); } catch (e) { /* private window: closes for this visit */ }
    if (ref.current) ref.current.pause();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    // The page behind must not scroll while the card is up.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  const play = () => {
    const el = ref.current;
    if (!el) return;
    // Inside the tap: stop any song, unlock his for the end of the video.
    pauseSong();
    primeSong(CHAMPION.song);
    el.muted = false;
    el.play().catch(() => {});
  };
  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) play(); else el.pause();
  };
  // Back to the still when it ends, not the last frame, and the song comes in.
  const ended = () => {
    setPlaying(false);
    if (ref.current) ref.current.load();
    playSongAt(CHAMPION.song, CHAMPION.songFrom);
  };

  return (
    <div onClick={close} style={{
      position: "fixed", inset: 0, zIndex: 310, background: "rgba(4,4,9,0.88)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: 12,
      animation: "v-fade 160ms ease-out",
    }}>
      <style>{VEGAS_CSS}</style>
      <div onClick={e => e.stopPropagation()} style={{
        ...card({ width: "100%", maxWidth: 380, maxHeight: "94dvh", padding: 0, overflow: "hidden",
          borderColor: `${V.gold}66` }),
        ...edgeGlow(V.gold, 0.7), color: V.text,
        animation: "v-rise 220ms ease-out",
      }}>
        <div style={{ position: "relative", aspectRatio: "16 / 9", background: V.bg }}>
          <video ref={ref} src={CHAMPION.src} poster={CHAMPION.poster}
            playsInline preload="none"
            onClick={toggle}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={ended}
            style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", cursor: "pointer" }} />
          {/* Close, top right, on a dark chip the picture cannot swallow, as on a player's card. */}
          <button onClick={close} aria-label="Close" style={{
            ...label({ fontSize: 13, color: V.text }), position: "absolute", top: 8, right: 8,
            background: "rgba(4,4,9,0.72)", border: `1px solid ${V.border2}`, borderRadius: 999,
            cursor: "pointer", padding: "7px 12px",
          }}>CLOSE</button>
          {!playing && (
            <button onClick={play} aria-label="Play the video" data-ring={V.gold} style={{
              // In the corner, so the still is his face and not a button over it.
              position: "absolute", right: 12, bottom: 12, width: 52, height: 52,
              borderRadius: 999, border: "none", cursor: "pointer",
              background: V.gold, boxShadow: `0 0 26px ${V.gold}aa`,
              display: "grid", placeItems: "center",
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.2v13.6L19 12z" fill={V.bg} />
              </svg>
            </button>
          )}
        </div>
        <div style={{ padding: "12px 14px 14px", display: "flex", alignItems: "center",
          justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span style={{ ...display("chip"), fontSize: 20, color: V.text, textTransform: "uppercase" }}>{CHAMPION.name}</span>
          <FoilTag>World Driver Champion</FoilTag>
        </div>
      </div>
    </div>
  );
}
