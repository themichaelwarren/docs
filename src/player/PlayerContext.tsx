import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Track } from '../content/types';
import { audioParts, isTime, partAt, pathOf, thumb, timedTracks, toSeconds } from '../content/util';
import { useArchive } from '../content/ArchiveContext';
import { countListen } from './plays';
import { shownSubtitle, trackItems } from './toItem';
import { artistName } from '../content/artists';
import { useLang } from '../i18n/lang';
import { clock, plog } from './log';
import { blindNow, coveredIn, isBlind, singleOf, uncover, useBlind } from './blind';
import { STRINGS } from '../i18n/strings';

/**
 * One <audio> element lives here, above the router, so playback keeps going
 * while you click around the archive. Queue + position persist in
 * localStorage so a reload comes back (paused) where you left off.
 */
export interface PlayerItem {
  id: string; // accession, e.g. MIX-027
  kind: 'song' | 'mix' | 'album';
  title: string;
  subtitle: string;
  image: string;
  src: string;
  path: string; // language-less in-app path to its archive page
  tracks?: Track[];
  /** A single track inside a longer file (a mix): play from start to end, in seconds. */
  start?: number;
  end?: number;
}

/** Accession of the archive entry an item comes from (track items are ACC#n). */
export const baseId = (id: string) => id.split('#')[0];

interface PlayerState {
  queue: PlayerItem[];
  index: number;
  playing: boolean;
  time: number;
  duration: number;
  buffering: boolean;
}

/** Desktop: the right-hand panel, or minimized to a card at the bottom of the left sidebar. Phones always use the bar. */
export type PlayerDock = 'panel' | 'mini';

export type PlayerPane = 'tracks' | 'queue';

interface PlayerApi extends PlayerState {
  dock: PlayerDock;
  setDock: (d: PlayerDock) => void;
  fullOpen: boolean;
  setFullOpen: (open: boolean) => void;
  current: PlayerItem | null;
  currentTrack: Track | null;
  play: (item: PlayerItem, at?: number) => void;
  playList: (items: PlayerItem[], start?: number) => void;
  /** Play later: add to the end of Up next. */
  enqueue: (item: PlayerItem) => void;
  /** Play next: put it right after what's playing (moving it there if it's already queued). */
  enqueueNext: (item: PlayerItem) => void;
  toggle: () => void;
  seek: (t: number) => void;
  /** Next track: the next timed track inside a mix, else the next item in the queue. */
  next: () => void;
  /** Back to the start of this track (if a few seconds in), else the previous track or item. */
  prev: () => void;
  canNext: boolean;
  canPrev: boolean;
  jump: (i: number) => void;
  remove: (i: number) => void;
  /** Keep what's playing; these come next, replacing the rest of Up next. Starts playing if nothing is loaded. */
  playNext: (items: PlayerItem[]) => void;
  /** Start these right away as a fresh queue: Up next begins with the first of them. */
  playNow: (items: PlayerItem[]) => void;
  /** Which list the player panel shows: the current item's tracklist/lyrics, or Up next. */
  pane: PlayerPane;
  setPane: (p: PlayerPane) => void;
  clear: () => void;
  /** Close the player (stop, empty the queue), keeping what was there so undoClose can bring it back. */
  close: () => void;
  /** What close() put away, while it can still be undone. */
  closed: { queue: PlayerItem[]; index: number; time: number } | null;
  undoClose: () => void;
  forgetClosed: () => void;
  /** Empty Up next but keep what's playing (and History). */
  clearUpcoming: () => void;
  /** Forget what's already played. */
  clearHistory: () => void;
  /** Move a queued item from one position to another; whatever's playing keeps playing. */
  move: (from: number, to: number) => void;
  isCurrent: (id: string) => boolean;
  /** Swap the current item for another over the same file, keeping the playhead (track → its full mix). */
  swapCurrent: (item: PlayerItem) => void;
  /** 0–1. iOS ignores a page's volume (only the hardware buttons set it): canVolume is false there. */
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  canVolume: boolean;
}

const VOL_KEY = 'tmw.volume';

/** Does this browser let a page set the volume? iOS reads it back as 1. */
const volumeWorks = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const a = document.createElement('audio');
    a.volume = 0.5;
    return a.volume === 0.5;
  } catch {
    return false;
  }
})();

function loadVolume(): { volume: number; muted: boolean } {
  try {
    const s = JSON.parse(localStorage.getItem(VOL_KEY) || 'null');
    if (s && typeof s.volume === 'number') return { volume: Math.min(1, Math.max(0, s.volume)), muted: !!s.muted };
  } catch {
    /* ignore */
  }
  return { volume: 1, muted: false };
}

const KEY = 'tmw.player';
const Ctx = createContext<PlayerApi | null>(null);

function load(): Pick<PlayerState, 'queue' | 'index' | 'time'> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.queue)) return { queue: s.queue, index: Math.min(s.index ?? 0, s.queue.length - 1), time: s.time ?? 0 };
  } catch {
    /* ignore */
  }
  return { queue: [], index: 0, time: 0 };
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const restored = useRef(load());
  const pendingSeek = useRef<number | null>(restored.current.time || null);
  const autoplay = useRef(false);
  const endedRef = useRef<string | null>(null);
  const endTimer = useRef(0);
  // The item the audio element was actually loaded for (set where the element is told what to play),
  // which can differ from what the rendered queue says while a locked phone holds renders back
  const loaded = useRef<PlayerItem | null>(null);
  const placedAt = useRef(0);
  const offQueueSince = useRef<number | null>(null);
  const [state, setState] = useState<PlayerState>({
    ...restored.current,
    playing: false,
    duration: 0,
    buffering: false,
  });

  const stateRef = useRef(state);
  stateRef.current = state;
  const current = state.queue[state.index] ?? null;
  const [dock, setDockState] = useState<PlayerDock>(() => (/^(bar|mini)$/.test(localStorage.getItem('tmw.dock') ?? '') ? 'mini' : 'panel'));
  const setDock = useCallback((d: PlayerDock) => {
    localStorage.setItem('tmw.dock', d);
    setDockState(d);
  }, []);
  const [fullOpen, setFullOpen] = useState(false);
  const [pane, setPane] = useState<PlayerPane>('tracks');

  // Persist queue + position (throttled by the timeupdate cadence)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ queue: state.queue, index: state.index, time: Math.floor(state.time) }));
  }, [state.queue, state.index, Math.floor(state.time / 5)]); // eslint-disable-line react-hooks/exhaustive-deps

  // The saved queue is a snapshot: refresh artwork, audio and tracklists from
  // the live archive so edits (and moved media) show up in the player.
  const archive = useArchive();
  const lang = useLang();
  const names = useRef({ archive, lang });
  names.current = { archive, lang };
  useEffect(() => {
    // Matched on the page path (/mixes/slug), not the accession: accessions are renumbered by date
    // as the archive is backfilled, so a saved MIX-041 may be a different mix now.
    const byPath = new Map([...archive.songs, ...archive.mixes, ...(archive.albums ?? [])].map((e) => [pathOf(e), e]));
    setState((s) => {
      let changed = false;
      const queue = s.queue.map((q) => {
        const e = byPath.get(q.path.split('#')[0]);
        if (!e) return q;
        const suffix = q.id.includes('#') ? q.id.slice(q.id.indexOf('#')) : '';
        const id = e.accession + suffix;
        if (q.start != null) {
          // A track on its own carries where it starts and ends in the mix: take those from the live tracklist too,
          // so a timestamp fixed in the admin reaches a queue saved before the fix
          const fresh = e.kind === 'song' ? undefined : trackItems(e, names.current.lang).find((x) => x.path === q.path);
          const [start, end] = fresh ? [fresh.start, fresh.end] : [q.start, q.end];
          if (q.image === e.image && q.src === e.audio && q.id === id && q.start === start && q.end === end) return q;
          changed = true;
          return { ...q, id, image: e.image, src: e.audio, start, end };
        }
        const tracks = e.kind === 'song' ? undefined : timedTracks(e);
        if (q.image === e.image && q.src === e.audio && q.id === id && JSON.stringify(q.tracks) === JSON.stringify(tracks)) return q;
        changed = true;
        return { ...q, id, image: e.image, src: e.audio, tracks };
      });
      return changed ? { ...s, queue } : s;
    });
  }, [archive]);

  // Times here are on the item's whole timeline. Most items are one file; a mix too long for
  // one file is several (audioParts), played back to back as one: `offset` is where the
  // loaded file starts in the mix, and pendingSeek is a mix time applied once a file loads.
  const offset = useRef(0);
  // Playback has been asked for (a new item started) and hasn't begun yet
  const pendingPlay = useRef(false);
  /** Ask the element to play. A refusal is not swallowed: it's logged, and the lock screen is told the truth
   *  (paused), so a play button is there to press instead of a progress bar running over silence. */
  const startPlay = (el: HTMLAudioElement, why: string) => {
    pendingPlay.current = true;
    el.play().then(
      () => undefined,
      (err: Error) => {
        if (err?.name === 'AbortError') return; // a newer load took over: that one will ask again
        plog('play-refused', `${why} · ${err?.name ?? 'error'} · ${currentRef.current?.id ?? ''}${document.hidden ? ' · locked' : ''}`);
        pendingPlay.current = false;
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
        setState((x) => ({ ...x, playing: false }));
      },
    );
  };
  const mixNow = () => offset.current + (audio.current?.currentTime ?? 0);
  /** Put the playhead at mix time t of item, loading the file that holds it if needed. */
  const place = (item: PlayerItem, t: number, play: boolean) => {
    const el = audio.current;
    if (!el) return;
    const part = partAt(audioParts(item.src), t);
    if (!part) return;
    loaded.current = item;
    placedAt.current = Date.now();
    if (endedRef.current === item.id) endedRef.current = null; // a fresh start of this item
    el.dataset.id = item.id;
    if (el.getAttribute('src') !== part.src) {
      offset.current = part.start;
      pendingSeek.current = t;
      el.src = part.src;
      el.load();
    } else {
      pendingSeek.current = null;
      el.currentTime = Math.max(0, t - part.start);
    }
    if (play) {
      startPlay(el, 'next');
      // Still not playing a few seconds on: ask once more and leave a note (a timer may wait while locked)
      window.setTimeout(() => {
        if (pendingPlay.current && el.paused && el.dataset.id === item.id) {
          plog('slow-start', `${item.id} · ready ${el.readyState}${document.hidden ? ' · locked' : ''}`);
          startPlay(el, 'retry');
        }
      }, 4000);
    }
  };

  // Load a new source when the current item changes
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (!current) {
      el.removeAttribute('src');
      el.load();
      return;
    }
    const part = partAt(audioParts(current.src), pendingSeek.current ?? current.start ?? 0);
    if (el.getAttribute('src') !== part?.src || el.dataset.id !== current.id) {
      // A new file, or another track from the same mix (then just the playhead moves)
      place(current, pendingSeek.current ?? current.start ?? 0, false);
    }
    if (autoplay.current) el.play().catch(() => undefined);
  }, [current?.id, current?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<PlayerState>) => setState((s) => ({ ...s, ...p }));

  const play = useCallback((item: PlayerItem, at?: number) => {
    autoplay.current = true;
    setPane('tracks'); // one thing chosen: show its tracklist or lyrics
    const base = item.start ?? 0;
    pendingSeek.current = at != null ? base + at : item.start ?? null;
    setState((s) => {
      const i = s.queue.findIndex((q) => q.id === item.id);
      if (i === s.index && audio.current?.dataset.id === item.id) {
        // already loaded: just seek / resume
        if (at != null) place(item, base + at, true);
        else audio.current?.play().catch(() => undefined);
        if (at == null) pendingSeek.current = null;
        return s;
      }
      if (i >= 0) return { ...s, index: i, time: 0 };
      const queue = [...s.queue.slice(0, s.index + 1), item, ...s.queue.slice(s.index + 1)];
      return { ...s, queue, index: s.queue.length ? s.index + 1 : 0, time: 0 };
    });
  }, []);

  const playList = useCallback((items: PlayerItem[], start = 0) => {
    if (!items.length) return;
    autoplay.current = true;
    pendingSeek.current = items[start]?.start ?? null;
    if (audio.current) audio.current.dataset.id = '';
    setState((s) => ({ ...s, queue: items, index: start, time: 0 }));
  }, []);

  const enqueue = useCallback((item: PlayerItem) => {
    setState((s) => (s.queue.some((q) => q.id === item.id) ? s : { ...s, queue: [...s.queue, item] }));
  }, []);

  const enqueueNext = useCallback((item: PlayerItem) => {
    setState((s) => {
      if (!s.queue.length) return { ...s, queue: [item], index: 0 };
      if (s.queue[s.index]?.id === item.id) return s;
      const rest = s.queue.filter((q, i) => i === s.index || q.id !== item.id);
      const index = rest.findIndex((q) => q === s.queue[s.index]);
      return { ...s, queue: [...rest.slice(0, index + 1), item, ...rest.slice(index + 1)], index };
    });
  }, []);

  // A stream that stalls (a network blip with the screen locked) can sit there for good, and
  // play() doesn't wake it. Reload the file and carry on from the same spot.
  const stall = useRef<{ since: number | null; tries: number; timer?: number }>({ since: null, tries: 0 });
  const reloadHere = useCallback(() => {
    const el = audio.current;
    if (!el || !el.getAttribute('src')) return;
    stall.current.tries++;
    plog('reload', `${el.dataset.id ?? ''} at ${clock(mixNow())} · try ${stall.current.tries}${document.hidden ? ' · locked' : ''}`);
    // Keep the position this file was loaded for: if it never got as far as seeking there, reloading
    // from where the audio sits (the start of the file) would restart every retry from the wrong place
    pendingSeek.current ??= mixNow();
    el.load();
    startPlay(el, 'reload');
  }, []);
  const stuck = () => {
    const el = audio.current;
    if (!el) return false;
    return !!el.error || (stall.current.since != null && Date.now() - stall.current.since > 4000);
  };
  /** Play, or reload first when the stream is stuck (pressing play again wouldn't help). */
  const resume = useCallback(() => {
    const el = audio.current;
    if (!el || !el.getAttribute('src')) return;
    autoplay.current = true;
    if (stuck()) {
      stall.current.tries = 0;
      reloadHere();
    } else el.play().catch(() => undefined);
  }, [reloadHere]); // eslint-disable-line react-hooks/exhaustive-deps
  const stalled = useCallback(() => {
    const el = audio.current;
    if (!el || el.paused || !autoplay.current) return;
    if (stall.current.since == null) stall.current.since = Date.now();
    window.clearTimeout(stall.current.timer);
    stall.current.timer = window.setTimeout(() => {
      const e = audio.current;
      if (e && !e.paused && stall.current.since != null && stall.current.tries < 3) reloadHere();
    }, 8000);
  }, [reloadHere]);
  const progressed = () => {
    window.clearTimeout(stall.current.timer);
    stall.current = { since: null, tries: 0 };
  };
  // Back on screen: if it hung while locked, start it again without any taps
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === 'visible' && autoplay.current && stall.current.since != null && stuck()) reloadHere();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reloadHere]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => {
    const el = audio.current;
    if (!el || !el.src) return;
    autoplay.current = true;
    if (el.paused || stuck()) resume();
    else el.pause();
  }, [resume]); // eslint-disable-line react-hooks/exhaustive-deps

  // Times outside the player are relative to the item (a track's own 0:00)
  const currentRef = useRef(current);
  currentRef.current = current;
  const seek = useCallback((t: number) => {
    const cur = currentRef.current;
    const abs = (cur?.start ?? 0) + t;
    // In a mix of several files this may load another one: keep playing if it was
    if (cur) place(cur, abs, !!audio.current && !audio.current.paused);
    set({ time: abs });
  }, []);

  const jump = useCallback((i: number) => {
    autoplay.current = true;
    pendingSeek.current = null;
    setState((s) => (i >= 0 && i < s.queue.length ? { ...s, index: i, time: 0 } : s));
  }, []);

  // Step to another queue item, starting it on the element right here, inside the event that
  // asked (a song ending, ⏭ on the lock screen), not after React re-renders: with the screen
  // locked iOS may hold that render until the phone wakes, and refuses a play() made later.
  const stepTo = useCallback((d: 1 | -1, fromAudio = false) => {
    const s = stateRef.current;
    // An item ending by itself steps on from the item the audio was really on; ⏭ / ⏮ from the queue's own place
    const at = fromAudio && loaded.current ? s.queue.findIndex((q) => q.id === loaded.current!.id) : -1;
    const i = (at >= 0 ? at : s.index) + d;
    const item = s.queue[i];
    if (!item) return false;
    // A track queued on its own is uncovered once it's been played or skipped (listening blind)
    const left = singleOf(at >= 0 ? s.queue[at] : s.queue[s.index]);
    if (left && isBlind(blindNow(), left.path)) uncover(left.path, left.n);
    autoplay.current = true;
    const el = audio.current;
    if (el && item.src) {
      place(item, item.start ?? 0, true);
      currentRef.current = item; // the listen counter and lock screen follow at once, not after the next render
      pushMeta(item, trackAt(item, item.start ?? 0));
      plog('step', `${d > 0 ? 'next' : 'previous'} ${s.queue[s.index]?.id ?? ''} (audio ${loaded.current?.id === item.id ? 'moved' : 'on ' + (at >= 0 ? s.queue[at]?.id : '?')}) → ${item.id}${document.hidden ? ' · locked' : ''}`);
    } else {
      pendingSeek.current = null;
    }
    stateRef.current = { ...s, index: i, time: 0 };
    setState((x) => ({ ...x, index: i, time: 0 }));
    return true;
  }, []);
  const nextItem = useCallback(() => stepTo(1), [stepTo]);
  const prevItem = useCallback(() => stepTo(-1), [stepTo]);

  // Track starts (seconds into the item) of a mix with a marked tracklist
  const trackStarts = () =>
    (currentRef.current?.tracks ?? [])
      .filter((t) => isTime(t.time))
      .map((t) => toSeconds(t.time))
      .sort((a, b) => a - b);
  const relNow = () => mixNow() - (currentRef.current?.start ?? 0);

  const next = useCallback(() => {
    const now = relNow();
    // Skipping uncovers the song you're leaving (listening blind)
    const cur = currentRef.current;
    if (cur?.tracks && isBlind(blindNow(), cur.path)) {
      let at: number | null = null;
      for (const x of cur.tracks) if (isTime(x.time) && toSeconds(x.time) <= mixNow() + 0.5) at = x.n;
      if (at != null) uncover(cur.path, at);
    }
    const nextStart = trackStarts().find((t) => t > now + 0.5);
    if (nextStart != null) seek(nextStart);
    else nextItem();
  }, [nextItem]); // eslint-disable-line react-hooks/exhaustive-deps

  const prev = useCallback(() => {
    const now = relNow();
    const starts = trackStarts();
    const here = [...starts].reverse().find((t) => t <= now + 0.5) ?? 0;
    if (now - here > 3) return seek(here); // restart this track
    const before = [...starts].reverse().find((t) => t < here - 0.5);
    if (before != null) return seek(before);
    if (now > 3) return seek(0);
    prevItem();
  }, [prevItem]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = useCallback((i: number) => {
    setState((s) => {
      const queue = s.queue.filter((_, j) => j !== i);
      const index = i < s.index ? s.index - 1 : Math.min(s.index, Math.max(0, queue.length - 1));
      return { ...s, queue, index };
    });
  }, []);

  const move = useCallback((from: number, to: number) => {
    setState((s) => {
      if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return s;
      const cur = s.queue[s.index];
      const queue = [...s.queue];
      const [it] = queue.splice(from, 1);
      queue.splice(to, 0, it);
      return { ...s, queue, index: Math.max(0, queue.indexOf(cur)) };
    });
  }, []);

  const clearUpcoming = useCallback(() => {
    setState((s) => (s.queue[s.index] ? { ...s, queue: s.queue.slice(0, s.index + 1) } : s));
  }, []);

  const clearHistory = useCallback(() => {
    setState((s) => (s.index > 0 ? { ...s, queue: s.queue.slice(s.index), index: 0 } : s));
  }, []);

  const swapCurrent = useCallback((item: PlayerItem) => {
    const el = audio.current;
    pendingSeek.current = el ? mixNow() : null;
    setState((s) => {
      if (!s.queue[s.index]) return s;
      const queue = [...s.queue];
      queue[s.index] = item;
      return { ...s, queue };
    });
  }, []);

  const playNext = useCallback(
    (items: PlayerItem[]) => {
      if (!items.length) return;
      const s = stateRef.current;
      if (!s.queue[s.index]) return playList(items);
      setState((st) => {
        const cur = st.queue[st.index];
        if (!cur) return st;
        return { ...st, queue: [...st.queue.slice(0, st.index + 1), ...items.filter((x) => x.id !== cur.id)] };
      });
    },
    [playList],
  );

  const playNow = useCallback((items: PlayerItem[]) => {
    if (!items.length) return;
    autoplay.current = true;
    pendingSeek.current = items[0].start ?? null;
    if (audio.current) audio.current.dataset.id = '';
    setPane('queue'); // a run of things: show what's coming
    setState((s) => ({ ...s, queue: items, index: 0, time: 0 }));
  }, []);

  const clear = useCallback(() => {
    audio.current?.pause();
    setState((s) => ({ ...s, queue: [], index: 0, time: 0, playing: false, duration: 0 }));
  }, []);

  const [closed, setClosed] = useState<{ queue: PlayerItem[]; index: number; time: number } | null>(null);
  const close = useCallback(() => {
    const s = stateRef.current;
    if (!s.queue.length) return;
    setClosed({ queue: s.queue, index: s.index, time: s.time });
    clear();
  }, [clear]);
  const undoClose = useCallback(() => {
    setClosed((c) => {
      if (c) {
        // same way a reload restores the saved queue: load it paused, at the same spot
        pendingSeek.current = c.time || null;
        if (audio.current) audio.current.dataset.id = '';
        setState((s) => ({ ...s, queue: c.queue, index: c.index, time: c.time, playing: false }));
      }
      return null;
    });
  }, []);
  const forgetClosed = useCallback(() => setClosed(null), []);

  /** The track of a mix playing at mix time t, from the tracklist's timestamps */
  const trackAt = (item: PlayerItem | null, t: number): Track | null => {
    let found: Track | null = null;
    // Only rows with a real time count: a "—:—" placeholder would read as 0:00
    for (const tr of item?.tracks ?? []) if (isTime(tr.time) && toSeconds(tr.time) <= t + 0.5) found = tr;
    return found;
  };
  // What the lock screen / CarPlay was last told, so it's only told again when that changes
  const metaKey = useRef('');
  /**
   * Tell the lock screen / CarPlay what's playing. Called straight from the audio element's events
   * as well as after a render: with the phone locked iOS may hold React's renders back (and the
   * time is only stored every 5 s then), so a title set only after a render can lag a whole track.
   */
  const pushMeta = (item: PlayerItem | null, track: Track | null) => {
    if (!('mediaSession' in navigator) || !item) return;
    const { archive, lang } = names.current;
    const one = singleOf(item);
    const hide = !!track && coveredIn(blindNow(), archive, item, track.n); // listening blind: no names yet
    const hideOne = !!one && coveredIn(blindNow(), archive, item, one.n);
    const artist = track ? artistName(archive, track.artist, lang) : '';
    const sub = hideOne ? item.subtitle.split(' · ').pop() ?? '' : shownSubtitle(item, archive, lang);
    const shownTitle = track ? (hide ? STRINGS[lang].trackN.replace('{n}', String(track.n)) : `${artist} — ${track.title}`) : hideOne ? STRINGS[lang].trackN.replace('{n}', String(one!.n)) : item.title;
    const key = `${item.id}|${track?.n ?? ''}|${item.image}|${lang}|${shownTitle}|${sub}`;
    if (key === metaKey.current) return;
    metaKey.current = key;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: shownTitle,
      artist: track ? item.title : sub,
      album: '(the) Michael Warren Archive',
      artwork: item.image ? [{ src: thumb(item.image, 480), sizes: '480x480' }, { src: thumb(item.image, 1200), sizes: '1200x1200' }] : [],
    });
    plog('title', `${item.id} ${track ? `${track.n}. ${shownTitle}` : item.title}`);
  };

  // Which track of a mix is playing, from the tracklist's timestamps
  // Listening blind: which track of the playing mix the audio was last in, to uncover it once it's played
  const heard = useRef<{ id: string; n: number; t: number } | null>(null);
  const blind = useBlind();
  const currentTrack = useMemo(() => {
    const tracks = current?.tracks;
    if (!tracks?.length) return null;
    let found: Track | null = null;
    // Only rows with a real time count: a "—:—" placeholder would read as 0:00
    // and make every track look started, so the last one always won
    for (const t of tracks) if (isTime(t.time) && toSeconds(t.time) <= state.time + 0.5) found = t;
    return found;
  }, [current, state.time]);

  // Whether ⏭/⏮ have somewhere to go (a later track in the mix, or another item)
  const posNow = state.time - (current?.start ?? 0);
  const starts = (current?.tracks ?? []).filter((t) => isTime(t.time)).map((t) => toSeconds(t.time));
  const canNext = state.index + 1 < state.queue.length || starts.some((t) => t > posNow + 0.5);
  const canPrev = state.index > 0 || posNow > 3 || starts.some((t) => t < posNow - 0.5);

  // Lock screen / media keys
  useEffect(() => {
    if (!('mediaSession' in navigator) || !current) return;
    // From the element's own time when it holds this item (the stored time can be 5 s old)
    pushMeta(current, audio.current?.dataset.id === current.id ? trackAt(current, mixNow()) : currentTrack);
    // Lock screen, Control Center, headphones and media keys. Play and pause are
    // explicit (not a toggle) so a "pause" never starts playback.
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(a, h);
      } catch {
        /* action not supported here */
      }
    };
    set('play', resume);
    set('pause', () => audio.current?.pause());
    set('stop', () => audio.current?.pause());
    set('nexttrack', next);
    set('previoustrack', prev);
    set('seekforward', (d) => seek(relNow() + (d.seekOffset ?? 15)));
    set('seekbackward', (d) => seek(Math.max(0, relNow() - (d.seekOffset ?? 15))));
    set('seekto', (d) => d.seekTime != null && seek(d.seekTime));
  }, [current, currentTrack, resume, next, prev, seek, lang, archive, blind]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tell the system whether we're playing, so its controls show the right button
  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = !current ? 'none' : state.playing ? 'playing' : 'paused';
  }, [state.playing, current]);

  const start = current?.start ?? 0;
  const relDuration = current?.start != null ? Math.max(0, (current.end ?? state.duration) - start) : state.duration;
  const relTime = Math.max(0, state.time - start);

  // Lock-screen scrubber shows the item's own length (a track, not the whole mix)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !current || !relDuration || !isFinite(relDuration)) return;
    try {
      navigator.mediaSession.setPositionState({ duration: relDuration, position: Math.min(relTime, relDuration), playbackRate: 1 });
    } catch {
      /* ignore */
    }
  }, [current?.id, relDuration, Math.floor(relTime / 5)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Only one player makes sound: a player left behind (a dev hot reload swapping this module)
  // is silenced when this one starts, and this one stops when it goes away.
  useEffect(() => {
    const el = audio.current;
    const g = window as unknown as { __tmwAudio?: HTMLAudioElement };
    if (g.__tmwAudio && g.__tmwAudio !== el) {
      g.__tmwAudio.pause();
      g.__tmwAudio.removeAttribute('src');
    }
    if (el) g.__tmwAudio = el;
    return () => el?.pause();
  }, []);

  // Volume: kept across visits; muting remembers the level to come back to
  const [vol, setVol] = useState(loadVolume);
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.volume = vol.volume;
    el.muted = vol.muted;
    localStorage.setItem(VOL_KEY, JSON.stringify(vol));
  }, [vol]);
  const setVolume = useCallback((v: number) => {
    const volume = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    setVol({ volume, muted: volume === 0 });
  }, []);
  const toggleMute = useCallback(() => setVol((s) => (s.muted || s.volume === 0 ? { volume: s.volume || 0.5, muted: false } : { ...s, muted: true })), []);

  const api: PlayerApi = {
    ...state,
    time: relTime,
    duration: relDuration,
    dock,
    setDock,
    fullOpen,
    setFullOpen,
    current,
    currentTrack,
    play,
    playList,
    playNext,
    playNow,
    pane,
    setPane,
    enqueue,
    enqueueNext,
    toggle,
    seek,
    next,
    prev,
    canNext,
    canPrev,
    jump,
    remove,
    clear,
    close,
    closed,
    undoClose,
    forgetClosed,
    clearUpcoming,
    clearHistory,
    move,
    isCurrent: (id) => current?.id === id,
    swapCurrent,
    volume: vol.volume,
    muted: vol.muted,
    setVolume,
    toggleMute,
    canVolume: volumeWorks,
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <audio
        ref={audio}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (pendingSeek.current != null) {
            el.currentTime = Math.max(0, pendingSeek.current - offset.current);
            pendingSeek.current = null;
          }
          // A mix of several files is as long as all of them
          const parts = audioParts(currentRef.current?.src);
          const last = parts[parts.length - 1];
          set({ duration: parts.length > 1 ? (last?.end ?? (el.getAttribute('src') === last?.src ? offset.current + el.duration : last.start)) : el.duration });
        }}
        onTimeUpdate={(e) => {
          const t = offset.current + e.currentTarget.currentTime;
          if (!e.currentTarget.paused) {
            progressed();
            if (currentRef.current) countListen(currentRef.current, stateRef.current.index, t, stateRef.current.duration);
          }
          // While the page is hidden (phone locked) nothing shows the time: update it every 5 s,
          // not 4× a second, so the whole page isn't re-rendering in the background
          if (!document.hidden || Math.floor(t / 5) !== Math.floor(stateRef.current.time / 5)) set({ time: t });
          // The lock screen / CarPlay title follows the audio itself, not a (possibly held) render
          const shown = currentRef.current;
          if (shown && shown.id === e.currentTarget.dataset.id) {
            const track = trackAt(shown, t);
            const was = heard.current;
            if (track && !e.currentTarget.paused) {
              if (was && was.id === shown.id && was.n !== track.n && t > was.t && t - was.t < 3 && isBlind(blindNow(), shown.path)) uncover(shown.path, was.n);
              heard.current = { id: shown.id, n: track.n, t };
            }
            pushMeta(shown, track);
          }
          // A track inside a mix ends where the next one starts. Judged by the item the audio is really
          // on: the rendered "current" can lag it (a locked phone holds renders back), and then a track
          // end would be missed or counted twice and the audio would run on through the mix by itself.
          const cur = loaded.current && loaded.current.id === e.currentTarget.dataset.id ? loaded.current : shown;
          if (cur?.end != null && endedRef.current === cur.id && t < cur.end - 1) endedRef.current = null;
          // timeupdate only fires about 4 times a second, so on its own the next track's first moments
          // are heard: close to the end, set a timer for the exact moment instead
          window.clearTimeout(endTimer.current);
          if (cur?.end != null && !e.currentTarget.paused && cur.end > t && cur.end - t < 1.3) {
            const el = e.currentTarget;
            const id = cur.id;
            endTimer.current = window.setTimeout(() => {
              if (el.paused || loaded.current?.id !== id || endedRef.current === id) return;
              endedRef.current = id;
              plog('track-end', `${id} at ${clock(offset.current + el.currentTime)} · timer`);
              if (!stepTo(1, true)) el.pause();
            }, Math.max(0, ((cur.end - t) / (el.playbackRate || 1)) * 1000 - 40));
          }
          if (cur?.end != null && t >= cur.end - 0.05 && endedRef.current !== cur.id) {
            endedRef.current = cur.id;
            plog('track-end', `${cur.id} at ${clock(t)}${document.hidden ? ' · locked' : ''}`);
            if (!stepTo(1, true)) e.currentTarget.pause();
          } else if (cur?.start != null && !e.currentTarget.paused && t < cur.start - 2 && Date.now() - placedAt.current > 3000) {
            // Before the start of the track it should be playing (something moved the playhead): back to its start
            plog('resync', `${cur.id} at ${clock(t)}, before its start ${clock(cur.start)}`);
            place(cur, cur.start, true);
          }
          // The audio should be on the queue's current item. If it has been on another for a few seconds
          // (the queue moved on and the audio didn't follow), put it back in line with the queue.
          const want = stateRef.current.queue[stateRef.current.index];
          if (want?.src && loaded.current && want.id !== loaded.current.id && autoplay.current && !e.currentTarget.paused) {
            offQueueSince.current ??= Date.now();
            if (Date.now() - offQueueSince.current > 3000) {
              offQueueSince.current = null;
              plog('resync', `audio on ${loaded.current.id}, queue says ${want.id}`);
              place(want, want.start ?? 0, true);
            }
          } else offQueueSince.current = null;
        }}
        // The lock screen's play/pause button follows the element itself, straight away
        onPlay={(e) => {
          plog('play', `${e.currentTarget.dataset.id ?? ''} at ${clock(mixNow())}${document.hidden ? ' · locked' : ''}`);
          if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
          set({ playing: true });
        }}
        onPause={(e) => {
          const el = e.currentTarget;
          if (Date.now() - placedAt.current > 1500) pendingPlay.current = false; // a real pause, not the switch to the next file
          // Who paused is unknown here; the state says whether the file had ended or a stall preceded it
          plog('pause', `${el.dataset.id ?? ''} at ${clock(mixNow())}${el.ended ? ' · ended' : ''}${stall.current.since != null ? ' · was stalled' : ''}${document.hidden ? ' · locked' : ''}`);
          if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
          window.clearTimeout(stall.current.timer);
          set({ playing: false });
        }}
        onWaiting={() => {
          plog('waiting', `at ${clock(mixNow())}${document.hidden ? ' · locked' : ''}`);
          stalled();
          set({ buffering: true });
        }}
        onStalled={stalled}
        onError={(e) => {
          const err = e.currentTarget.error;
          plog('error', `code ${err?.code ?? '?'} ${err?.message ?? ''} at ${clock(mixNow())} · try ${stall.current.tries + 1}${document.hidden ? ' · locked' : ''}`);
          // A dropped connection mid-file: try again from where it got to. Straight away when the
          // phone is locked (a timer may not run until it wakes), after a second otherwise.
          if (autoplay.current && stall.current.tries < 3) {
            if (document.hidden) reloadHere();
            else window.setTimeout(reloadHere, 1000);
          }
        }}
        onCanPlay={(e) => {
          // New file loaded and nothing playing yet: the first ask came too early, so ask again now
          if (pendingPlay.current && e.currentTarget.paused) startPlay(e.currentTarget, 'ready');
        }}
        onPlaying={() => {
          pendingPlay.current = false;
          progressed();
          set({ buffering: false, playing: true });
        }}
        onEnded={() => {
          plog('ended', `${currentRef.current?.id ?? ''} file at ${clock(mixNow())}`);
          // the last song of a mix has played through
          const done = heard.current;
          if (done && currentRef.current && done.id === currentRef.current.id && isBlind(blindNow(), currentRef.current.path) && !audioParts(currentRef.current.src).some((p) => p.start > offset.current + 0.5)) uncover(currentRef.current.path, done.n);
          // The next file of a mix in several, straight on (in this event: see stepTo)
          const cur = currentRef.current;
          const parts = audioParts(cur?.src);
          const after = parts.find((p) => p.start > offset.current + 0.5);
          if (cur && after && (cur.end == null || after.start < cur.end)) return place(cur, after.start, true);
          set({ playing: false });
          stepTo(1, true);
        }}
      />
    </Ctx.Provider>
  );
}

export function usePlayer() {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePlayer outside PlayerProvider');
  return c;
}
