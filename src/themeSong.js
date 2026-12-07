// The theme song, outside React. One Audio object for the whole app, so a
// song started on the deck's last card keeps playing on the picker after the
// deck has unmounted. Andrew, 2026-09-27: the Bahlaysian song plays over the
// picker, not over the recap.
//
// play() has to run inside a tap, so callers pass the src at the tap and this
// swaps it and plays in the same call. Nothing here preloads: the tap is what
// starts the download, the same as the <audio> element did.
let audio = null;
// True while primeSong unlocks the element, so nobody is told a song started.
let quiet = false;
const listeners = new Set();

const get = () => {
  if (audio || typeof window === "undefined") return audio;
  audio = new Audio();
  audio.preload = "none";
  audio.loop = true;
  const tell = () => { if (!quiet) listeners.forEach(fn => fn(!audio.paused)); };
  audio.addEventListener("play", tell);
  audio.addEventListener("pause", tell);
  audio.addEventListener("ended", tell);
  return audio;
};

/** The src playing right now, or null. */
export const songSrc = () => (audio && !audio.paused ? audio.getAttribute("src") : null);
export const songPlaying = () => Boolean(audio && !audio.paused);

/** Start a song. Same src while playing is a no-op; a different src swaps and plays. */
export function playSong(src) {
  const el = get();
  if (!el) return Promise.resolve();
  if (el.getAttribute("src") !== src) { el.pause(); el.src = src; }
  else if (!el.paused) return Promise.resolve();
  listeners.forEach(fn => fn(true));
  return el.play().catch(() => { listeners.forEach(fn => fn(false)); });
}

/** Unlock the element inside a tap, silently, so playSongAt can start the
 *  song later with no tap of its own (the champion's card: his video first,
 *  then the song). A browser only lets sound start from a gesture, and an
 *  element that has played once in one may play again without. */
export function primeSong(src) {
  const el = get();
  if (!el) return;
  if (el.getAttribute("src") !== src) { el.pause(); el.src = src; }
  else if (!el.paused) el.pause();
  quiet = true;
  el.muted = true;
  const p = el.play();
  const done = () => { el.pause(); el.muted = false; quiet = false; };
  if (p && p.then) p.then(done, done); else done();
}

/** Start a song from `at` seconds in. */
export function playSongAt(src, at) {
  const el = get();
  if (!el) return Promise.resolve();
  if (el.getAttribute("src") !== src) { el.pause(); el.src = src; }
  el.muted = false;
  quiet = false;
  const seek = () => { try { el.currentTime = at; } catch (e) { /* not seekable yet */ } };
  if (el.readyState >= 1) seek();
  else el.addEventListener("loadedmetadata", seek, { once: true });
  listeners.forEach(fn => fn(true));
  return el.play().catch(() => { listeners.forEach(fn => fn(false)); });
}

export function pauseSong() { if (audio && !audio.paused) audio.pause(); }

/** Pause if playing, else play the given src (or whatever is loaded). */
export function toggleSong(src) {
  const el = get();
  if (!el) return;
  if (!el.paused) el.pause();
  else playSong(src || el.getAttribute("src"));
}

/** Called with true/false whenever play state changes. Returns the unsubscribe. */
export function onSong(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
