/**
 * The "new" dot on the Changelog link: the newest entry this browser has seen. A first-time visitor has
 * nothing to compare with, so the first look just records where things stand (no dot); after that, a newer
 * entry lights it until the Changelog page is opened. Kept in this browser only.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { ChangeEntry } from './types';

const KEY = 'tmw.changelog.seen';
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (v: string) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked: no dot memory */
  }
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
const newest = (list: ChangeEntry[]) => list.map((e) => `${e.date} ${e.accession}`).sort().pop() ?? '';

/** Is there a changelog entry this browser hasn't seen? `open` is true on the Changelog page itself, which marks them seen. */
export function useChangelogDot(list: ChangeEntry[] | undefined, open: boolean): boolean {
  const seen = useSyncExternalStore(subscribe, read, () => null);
  const latest = newest(list ?? []);
  useEffect(() => {
    if (!latest) return;
    if (open || seen === null) write(latest);
  }, [latest, open, seen]);
  return !!latest && seen !== null && latest > seen && !open;
}
