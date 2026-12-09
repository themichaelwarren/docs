import { useEffect, useState } from 'react';

/** Public play counts from /api/plays (worker/plays.ts): totals per entry, and per track inside a mix or album. */
export interface PlayStats {
  since: string;
  /** "MIX-027" or "MIX-027#4" → [all time, last 30 days] */
  counts: Map<string, [number, number]>;
}

let cache: PlayStats | null = null;
let pending: Promise<PlayStats> | null = null;
let fetchedAt = 0;

function load(): Promise<PlayStats> {
  if (cache && Date.now() - fetchedAt < 5 * 60_000) return Promise.resolve(cache);
  pending ??= fetch('/api/plays')
    .then((r) => (r.ok ? r.json() : { since: '', rows: [] }))
    .catch(() => ({ since: '', rows: [] }))
    .then((j: { since: string; rows: [string, number, number, number][] }) => {
      const counts = new Map<string, [number, number]>();
      for (const [id, track, total, recent] of j.rows ?? []) counts.set(track ? `${id}#${track}` : id, [total, recent]);
      cache = { since: j.since ?? '', counts };
      fetchedAt = Date.now();
      pending = null;
      return cache;
    });
  return pending;
}

export function usePlays(): PlayStats | null {
  const [s, set] = useState<PlayStats | null>(cache);
  useEffect(() => {
    let live = true;
    load().then((x) => live && set(x));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** All-time plays of an entry or "ACC#n" track (0 when none, or while loading). */
export const playsOf = (s: PlayStats | null, id: string) => s?.counts.get(id)?.[0] ?? 0;
