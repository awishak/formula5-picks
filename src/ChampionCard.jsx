// The champion's card at the top of Home (Andrew, 2026-12-07): the video of
// Harold as champion, in every state of the page. It rests on a still of his
// face and plays with sound on a press, which is the gesture a browser needs
// for sound. A song the jukebox has going is paused first, so the two do not
// play over each other. The words are the foil tag the tables already carry
// and his name; nothing else is written here.
import { useEffect, useRef, useState } from "react";
import { V, display, card } from "./theme.vegas";
import { FoilTag } from "./Tags.jsx";
import { pauseSong, onSong } from "./themeSong.js";

export const CHAMPION = {
  name: "Harold Gutmann",
  src: "/harold-champion.mp4",
  // Two seconds in, his face in the helmet, 960px wide.
  poster: "/harold-champion.jpg",
};

export default function ChampionCard() {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  // And the other way: a song started while the video plays stops the video.
  useEffect(() => onSong(on => { if (on && ref.current && !ref.current.paused) ref.current.pause(); }), []);
  const play = () => {
    const el = ref.current;
    if (!el) return;
    pauseSong();
    el.muted = false;
    el.play().catch(() => {});
  };
  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) play(); else el.pause();
  };
  // Back to the still when it ends, not the last frame.
  const ended = () => { setPlaying(false); if (ref.current) ref.current.load(); };

  return (
    <div style={card({ overflow: "hidden", marginBottom: 18, borderColor: `${V.gold}66`,
      boxShadow: `0 0 22px ${V.gold}22` })}>
      <div style={{ position: "relative", aspectRatio: "16 / 9", background: V.bg }}>
        <video ref={ref} src={CHAMPION.src} poster={CHAMPION.poster}
          playsInline preload="none"
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={ended}
          style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", cursor: "pointer" }} />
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
  );
}
