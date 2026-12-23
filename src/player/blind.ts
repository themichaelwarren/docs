/**
 * Listen blind ("mystery tape"): a mix's artists and titles stay covered, and each is uncovered when it
 * has played through (or been skipped with next). A game, not a lock: it covers the mix's own page, the
 * player and the lock screen. Kept in this browser only.
 */
import { useSyncExternalStore } from 'react';
import type { Archive } from '../content/types';
import { isTime, pathOf } from '../content/util';
import type { PlayerItem } from './PlayerContext';

const KEY = 'tmw.blind';
export interface Blind {
  on: boolean;
  /** mixes opened from a blind link (?blind): covered for this visitor even with the switch off */
  links?: string[];
  /** mix path (/mixes/slug) → uncovered track numbers, or 'all' */
  seen: Record<string, number[] | 'all'>;
}
let state: Blind = { on: false, seen: {} };
try {
  state = { ...state, ...JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || '{}') };
} catch {
  /* start fresh */
}
const listeners = new Set<() => void>();
function set(next: Blind) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage blocked: the game lasts until reload */
  }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const useBlind = () => useSyncExternalStore(subscribe, () => state);
export const blindNow = () => state;

/** Is this mix being listened to blind? */
export const isBlind = (b: Blind, path: string) => b.on || !!b.links?.includes(path);
export const openedBlind = (path: string) => {
  if (!state.links?.includes(path)) set({ ...state, links: [...(state.links ?? []), path].slice(-50) });
};
/** The button: on covers every mix; off also forgets that this one came from a blind link */
export const setBlind = (on: boolean, path: string) => set({ ...state, on, links: on ? state.links : state.links?.filter((x) => x !== path) });
/** The top-bar switch: off means off everywhere, including mixes opened from a blind link */
export const setBlindEverywhere = (on: boolean) => set({ ...state, on, links: on ? state.links : [] });
export const uncover = (path: string, n: number) => {
  const have = state.seen[path];
  if (have === 'all' || have?.includes(n)) return;
  set({ ...state, seen: { ...state.seen, [path]: [...(have ?? []), n] } });
};
export const uncoverAll = (path: string) => set({ ...state, seen: { ...state.seen, [path]: 'all' } });
export const coverAgain = (path: string) => {
  const seen = { ...state.seen };
  delete seen[path];
  set({ ...state, seen });
};

/** Only mixes that play and have a time on every track: without times there's no telling what's been heard */
export function canBlind(m: { kind: string; audio: string; tracks: { artist: string; title: string; time: string }[] }): boolean {
  return m.kind === 'mix' && !!m.audio && m.tracks.length > 0 && m.tracks.every((t) => isTime(t.time));
}
export const covered = (b: Blind, path: string, n: number) => isBlind(b, path) && b.seen[path] !== 'all' && !(b.seen[path] as number[] | undefined)?.includes(n);

/** A single track queued on its own (shuffle, "Play track"): the mix it is from, and its number */
export function singleOf(item: PlayerItem | null): { path: string; n: number } | null {
  if (!item || item.kind !== 'mix' || item.start == null) return null;
  const [path, n] = item.path.split('#t');
  return n ? { path, n: Number(n) } : null;
}

/** For the player: is this track of the playing item covered? A whole mix covers by track number; a track queued on its own by its own. */
export function coveredIn(b: Blind, a: Archive, item: PlayerItem | null, n: number): boolean {
  if (!item || item.kind !== 'mix') return false;
  const one = singleOf(item);
  if (item.start != null && !one) return false;
  const path = one ? one.path : item.path;
  if (!isBlind(b, path)) return false;
  const m = a.mixes.find((x) => pathOf(x) === path);
  return !!m && canBlind(m) && covered(b, path, one ? one.n : n);
}
