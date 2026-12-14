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

export const setBlind = (on: boolean) => set({ ...state, on });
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
export const covered = (b: Blind, path: string, n: number) => b.on && b.seen[path] !== 'all' && !(b.seen[path] as number[] | undefined)?.includes(n);

/** For the player: is this track of the playing item covered? (Tracks queued on their own never are.) */
export function coveredIn(b: Blind, a: Archive, item: PlayerItem | null, n: number): boolean {
  if (!b.on || !item || item.kind !== 'mix' || item.start != null) return false;
  const m = a.mixes.find((x) => pathOf(x) === item.path);
  return !!m && canBlind(m) && covered(b, item.path, n);
}
