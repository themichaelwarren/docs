import type { Archive } from '../src/content/types';

/**
 * Play counts, kept in D1 (binding PLAYS): one row per entry, track and day. Track 0 is the whole
 * song, mix or album; 1… are the tracks inside a mix or album. Nothing about the listener is
 * stored: the address is only used, hashed, in the edge cache to stop one person's repeats and
 * floods from counting.
 */
export interface PlaysEnv {
  PLAYS?: D1Database;
}

const REPEAT_S = 30 * 60; // the same entry/track from the same address counts once per 30 minutes
const HOURLY_MAX = 120; // and an address counts at most this many plays an hour
const STATS_KEY = 'https://cache.internal/plays/stats';

const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

/** POST /api/play {id, track?}: count one listen (the player sends it after 30 s, or at the end of a shorter track) */
export async function recordPlay(req: Request, env: PlaysEnv, archive: () => Promise<Archive>): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (!env.PLAYS) return done;
  const b = (await req.json().catch(() => ({}))) as { id?: unknown; track?: unknown };
  const id = String(b.id ?? '');
  const track = Number(b.track ?? 0);
  if (!/^(SONG|MIX|ALBUM)-\d+$/.test(id) || !Number.isInteger(track) || track < 0 || track > 999) return done;

  // Only entries (and tracks) that exist and can be played
  const a = await archive();
  const e = [...a.songs, ...a.mixes, ...(a.albums ?? [])].find((x) => x.accession === id);
  if (!e?.audio || (track > 0 && (e.kind === 'song' || !e.tracks.some((t) => t.n === track)))) return done;

  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const who = await sha(`${ip}|${new Date().toISOString().slice(0, 10)}`);
  const repeat = `https://cache.internal/plays/seen/${who}/${id}/${track}`;
  if (await caches.default.match(repeat)) return done;
  const hourKey = `https://cache.internal/plays/rate/${who}/${new Date().toISOString().slice(0, 13)}`;
  const seen = Number((await (await caches.default.match(hourKey))?.text()) ?? 0);
  if (seen >= HOURLY_MAX) return done;

  const day = new Date().toISOString().slice(0, 10);
  await env.PLAYS.prepare('INSERT INTO plays (id, track, day, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (id, track, day) DO UPDATE SET n = n + 1')
    .bind(id, track, day)
    .run();
  await Promise.all([
    caches.default.put(repeat, new Response('1', { headers: { 'cache-control': `max-age=${REPEAT_S}` } })),
    caches.default.put(hourKey, new Response(String(seen + 1), { headers: { 'cache-control': 'max-age=3600' } })),
    caches.default.delete(STATS_KEY), // so a listen shows up on the next look (in this location)
  ]);
  return done;
}

/** GET /api/plays: totals per entry and track, all time and the last 30 days. Cached for 5 minutes. */
export async function playStats(env: PlaysEnv, ctx: ExecutionContext): Promise<Response> {
  const hit = await caches.default.match(STATS_KEY);
  if (hit) return hit;
  let rows: [string, number, number, number][] = [];
  let since = '';
  if (env.PLAYS) {
    const r = await env.PLAYS.prepare(
      "SELECT id, track, SUM(n) AS total, SUM(CASE WHEN day >= date('now', '-30 days') THEN n ELSE 0 END) AS recent, MIN(day) AS first FROM plays GROUP BY id, track",
    ).all<{ id: string; track: number; total: number; recent: number; first: string }>();
    rows = r.results.map((x) => [x.id, x.track, x.total, x.recent]);
    since = r.results.reduce((m, x) => (!m || x.first < m ? x.first : m), '');
  }
  const res = new Response(JSON.stringify({ since, rows }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' },
  });
  ctx.waitUntil(caches.default.put(STATS_KEY, res.clone()));
  return res;
}
