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
import { V, display, label, card, edgeGlow, textGlow, VEGAS_CSS } from "./theme.vegas";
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

// The seconds left in a video, on the video, for as long as it is under way
// (Andrew, 2026-12-16: "with the videos, I always want a second countdown
// until the videos end"). Every video on the site carries one.
export const secondsLeft = el => (el && isFinite(el.duration) ? Math.max(0, Math.ceil(el.duration - el.currentTime - 0.1)) : null);
// It reads :05 and sits at the bottom of the video (his word the same day:
// "make the seconds things :05 and put it at the bottom").
export function SecondsLeft({ left }) {
  if (left == null) return null;
  return (
    <span aria-label={`${left} seconds left`} style={{
      ...display("stat", { fontSize: 22, color: V.gold }), position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", pointerEvents: "none",
      minWidth: 58, textAlign: "center", background: "rgba(4,4,9,0.72)", border: `1px solid ${V.border2}`, borderRadius: 999, padding: "5px 12px",
    }}>{`:${String(left).padStart(2, "0")}`}</span>
  );
}
// The play button of every video: in the middle, with the words on it (the
// same message: "put the play button for a video in the middle with Play
// Video"). It goes inside a button that covers the video.
export function PlayVideo({ color = V.gold }) {
  return (
    <span style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", display: "inline-flex", alignItems: "center", gap: 10,
      whiteSpace: "nowrap", padding: "14px 22px 14px 18px", borderRadius: 999, background: color, boxShadow: `0 0 26px ${color}aa`,
      ...display("h3", { fontSize: 18, color: V.bg, letterSpacing: "0.06em" }), textTransform: "uppercase" }}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill={V.bg} /></svg>
      Play Video
    </span>
  );
}

const SEEN = "f5_champion_seen";

// The way back to the video once the card has been closed (Andrew,
// 2026-12-07: "we need people to be able to get to the video from their home
// page: watch the celebration video"). The button on Home asks the card,
// which sits beside App in main.jsx, to come up again.
const OPEN = "f5-champion-open";
export const openChampion = () => window.dispatchEvent(new Event(OPEN));

// The button at the top of Home, in the shape of Preview the last race.
export function ChampionLink({ show = true }) {
  if (!show) return null;
  return (
    <button onClick={openChampion} className="v-follow" data-ring={V.gold} style={{
      "--fc": V.gold, display: "block", width: "100%", textAlign: "center", cursor: "pointer",
      padding: "14px 14px", borderRadius: 14, marginBottom: 18, background: `${V.gold}12`,
      border: "none", font: "inherit", ...edgeGlow(V.gold, 0.8),
    }}>
      <span style={{ ...display("h3", { fontSize: 18, letterSpacing: "0.06em" }), ...textGlow(V.gold, 0.8),
        textTransform: "uppercase" }}>Watch the celebration video</span>
    </button>
  );
}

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
  const [left, setLeft] = useState(null);
  // Started and not yet ended: closing then still brings the song (Andrew,
  // 2026-12-16: "if someone doesn't finish the harold video, the music
  // should still play").
  const started = useRef(false);

  const close = () => {
    try { localStorage.setItem(SEEN, "1"); } catch (e) { /* private window: closes for this visit */ }
    if (ref.current) ref.current.pause();
    if (started.current) { started.current = false; setLeft(null); setPlaying(false); playSongAt(CHAMPION.song, CHAMPION.songFrom); }
    setOpen(false);
  };

  useEffect(() => {
    const up = () => setOpen(true);
    window.addEventListener(OPEN, up);
    return () => window.removeEventListener(OPEN, up);
  }, []);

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
    started.current = true;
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
    started.current = false;
    setPlaying(false);
    setLeft(null);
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
            onTimeUpdate={e => setLeft(secondsLeft(e.currentTarget))} onPlaying={e => setLeft(secondsLeft(e.currentTarget))} onDurationChange={e => { if (!e.currentTarget.paused) setLeft(secondsLeft(e.currentTarget)); }}
            style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", cursor: "pointer" }} />
          <SecondsLeft left={left} />
          {/* Close, top right, on a dark chip the picture cannot swallow, as on a player's card. */}
          <button onClick={close} aria-label="Close" style={{
            ...label({ fontSize: 13, color: V.text }), position: "absolute", top: 8, right: 8, zIndex: 1,
            background: "rgba(4,4,9,0.72)", border: `1px solid ${V.border2}`, borderRadius: 999,
            cursor: "pointer", padding: "7px 12px",
          }}>CLOSE</button>
          {!playing && (
            <button onClick={play} aria-label="Play the video" data-ring={V.gold} style={{
              position: "absolute", inset: 0, background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit",
            }}><PlayVideo /></button>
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
