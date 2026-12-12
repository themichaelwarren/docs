import { useEffect, useState } from 'react';

/**
 * Public play counts from /api/plays (worker/plays.ts): totals per entry, and per track inside a mix or
 * album. Kept by slug and track name, so renumbering or reordering a tracklist doesn't move them.
 */
export interface PlayStats {
  since: string;
  /** Country codes listeners have been in, most listens first */
  countries: string[];
  /** entryKey(e) or trackKey(e, tr) → [all time, last 30 days] */
  counts: Map<string, [number, number]>;
}

/** How a track is named in the counts (the same in worker/plays.ts) */
export const trackName = (tr: { artist: string; title: string }) => [tr.artist, tr.title].map((s) => s.trim()).filter(Boolean).join(' – ');
export const entryKey = (e: { kind: string; slug: string }) => `${e.kind}/${e.slug}`;
export const trackKey = (e: { kind: string; slug: string }, tr: { artist: string; title: string }) => `${entryKey(e)}#${trackName(tr)}`;

let cache: PlayStats | null = null;
let pending: Promise<PlayStats> | null = null;
let fetchedAt = 0;

function load(): Promise<PlayStats> {
  // Fresh enough for 15 s (the same as the browser cache), so moving between pages doesn't refetch each time
  if (cache && Date.now() - fetchedAt < 15_000) return Promise.resolve(cache);
  pending ??= fetch('/api/plays')
    .then((r) => (r.ok ? r.json() : { since: '', rows: [] }))
    .catch(() => ({ since: '', rows: [] }))
    .then((j: { since: string; rows: [string, string, string, number, number][]; countries?: string[] }) => {
      const counts = new Map<string, [number, number]>();
      for (const [kind, slug, track, total, recent] of j.rows ?? []) counts.set(`${kind}/${slug}${track ? `#${track}` : ''}`, [total, recent]);
      cache = { since: j.since ?? '', counts, countries: j.countries ?? [] };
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

/** All-time plays under a key from entryKey or trackKey (0 when none, or while loading). */
export const playsOf = (s: PlayStats | null, key: string) => s?.counts.get(key)?.[0] ?? 0;
