import { isTime, toSeconds } from '../content/util';
import type { PlayerItem } from './PlayerContext';

/**
 * Counts listens for the public play counts (worker/plays.ts). A song, mix or album counts once
 * someone has actually listened for 30 seconds (or most of it, if it's shorter); a track inside
 * a mix or album counts the same way, from the stretch of the file it covers. Seeking doesn't add
 * listening time. The owner's own listens count too.
 */

// Browsers that signed in to the admin before owner listens counted carry an old opt-out mark
if (typeof localStorage !== 'undefined') localStorage.removeItem('tmw.noplays');
let key = '';
let lastT = -1;
let heard = 0;
let counted = false;
const trackHeard = new Map<number, number>();
const trackCounted = new Set<number>();

const send = (id: string, track = 0) => {
  fetch('/api/play', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, track }) }).catch(
    () => undefined,
  );
};
const need = (len: number) => (len > 0 ? Math.min(30, len * 0.8) : 30);

/** Call on every timeupdate while playing: t is the time on the item's whole timeline. */
export function countListen(item: PlayerItem, queueIndex: number, t: number, duration: number) {
  const k = `${queueIndex}:${item.id}`;
  // A new item, or the same one started over from the top: a fresh listen
  if (k !== key || (counted && t < 1 && lastT > 5)) {
    key = k;
    heard = 0;
    counted = false;
    trackHeard.clear();
    trackCounted.clear();
    lastT = t;
    return;
  }
  const dt = t - lastT;
  lastT = t;
  if (dt <= 0 || dt > 2) return; // a seek or a stall, not listening

  const [base, n] = item.id.split('#');
  if (n) {
    // A single track of a mix or album, played on its own
    heard += dt;
    const len = item.end != null && item.start != null ? item.end - item.start : duration - (item.start ?? 0);
    if (!counted && heard >= need(len)) {
      counted = true;
      send(base, Number(n));
    }
    return;
  }

  heard += dt;
  if (!counted && heard >= need(duration)) {
    counted = true;
    send(base);
  }
  // The tracks inside a whole mix or album, from their start times
  const timed = (item.tracks ?? []).filter((x) => isTime(x.time)).sort((a, b) => toSeconds(a.time) - toSeconds(b.time));
  if (!timed.length) return;
  let i = -1;
  for (let j = 0; j < timed.length; j++) if (toSeconds(timed[j].time) <= t) i = j;
  if (i < 0) return;
  const tr = timed[i];
  const start = toSeconds(tr.time);
  const end = timed[i + 1] ? toSeconds(timed[i + 1].time) : duration;
  if (end - start < 5 || trackCounted.has(tr.n)) return;
  const h = (trackHeard.get(tr.n) ?? 0) + dt;
  trackHeard.set(tr.n, h);
  if (h >= need(end - start)) {
    trackCounted.add(tr.n);
    send(base, tr.n);
  }
}
