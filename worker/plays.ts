import type { Archive, Track } from '../src/content/types';

/**
 * Play counts, kept in D1 (binding PLAYS, table listens): one row per entry, track and day.
 * Rows are keyed by what doesn't get renumbered: the entry's kind and slug, and a track's name
 * ("Artist – Title") rather than its catalogue or track number; the entry's title is kept with it.
 * Nothing that identifies a listener is stored: the address is only used, hashed, in the edge cache to
 * stop one person's repeats and floods from counting. Apart from the counts, a separate table (places)
 * tallies the country and region Cloudflare reports, per day, with no link to what was played.
 */
export interface PlaysEnv {
  PLAYS?: D1Database;
}

const REPEAT_S = 30 * 60; // the same entry/track from the same address counts once per 30 minutes
const HOURLY_MAX = 120; // and an address counts at most this many plays an hour
const STATS_KEY = 'https://cache.internal/plays/stats-v3';

/** How a track is named in the counts (the same in src/content/plays.ts) */
export const trackName = (tr: Pick<Track, 'artist' | 'title'>) => [tr.artist, tr.title].map((s) => s.trim()).filter(Boolean).join(' – ');

const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

/** POST /api/play {id, track?}: count one listen (the player sends it after 30 s, or at the end of a shorter track) */
export async function recordPlay(req: Request, env: PlaysEnv, archive: () => Promise<Archive>): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (!env.PLAYS) return done;
  const b = (await req.json().catch(() => ({}))) as { id?: unknown; track?: unknown };
  const id = String(b.id ?? '');
  const n = Number(b.track ?? 0);
  if (!/^(SONG|MIX|ALBUM)-\d+$/.test(id) || !Number.isInteger(n) || n < 0 || n > 999) return done;

  // Only entries (and tracks) that exist and can be played; stored by slug and track name
  const a = await archive();
  const e = [...a.songs, ...a.mixes, ...(a.albums ?? [])].find((x) => x.accession === id);
  if (!e?.audio) return done;
  let track = '';
  if (n > 0) {
    const tr = e.kind === 'song' ? undefined : e.tracks.find((x) => x.n === n);
    track = tr ? trackName(tr) : '';
    if (!track) return done;
  }

  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const who = await sha(`${ip}|${new Date().toISOString().slice(0, 10)}`);
  const repeat = `https://cache.internal/plays/seen/${who}/${await sha(`${e.kind}/${e.slug}#${track}`)}`;
  if (await caches.default.match(repeat)) return done;
  const hourKey = `https://cache.internal/plays/rate/${who}/${new Date().toISOString().slice(0, 13)}`;
  const seen = Number((await (await caches.default.match(hourKey))?.text()) ?? 0);
  if (seen >= HOURLY_MAX) return done;

  const day = new Date().toISOString().slice(0, 10);
  await env.PLAYS.prepare(
    'INSERT INTO listens (kind, slug, track, day, n, title) VALUES (?1, ?2, ?3, ?4, 1, ?5) ON CONFLICT (kind, slug, track, day) DO UPDATE SET n = n + 1, title = ?5',
  )
    .bind(e.kind, e.slug, track, day, e.title)
    .run();
  // Where from, roughly (Cloudflare's guess; no address is kept)
  const cf = (req as Request & { cf?: { country?: unknown; region?: unknown } }).cf;
  const country = String(cf?.country ?? '');
  if (/^[A-Z]{2}$/.test(country))
    await env.PLAYS.prepare('INSERT INTO places (day, country, region, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, country, region) DO UPDATE SET n = n + 1')
      .bind(day, country, String(cf?.region ?? '').slice(0, 80))
      .run()
      .catch((x) => console.error('places', (x as Error).message)); // never lose a play over this
  await Promise.all([
    caches.default.put(repeat, new Response('1', { headers: { 'cache-control': `max-age=${REPEAT_S}` } })),
    caches.default.put(hourKey, new Response(String(seen + 1), { headers: { 'cache-control': 'max-age=3600' } })),
    caches.default.delete(STATS_KEY), // so a listen shows up on the next look (in this location)
  ]);
  return done;
}

/** After an entry's slug changes in the admin: its counts move with it */
export async function moveListens(env: PlaysEnv, kind: string, from: string, to: string) {
  if (!env.PLAYS || !from || !to || from === to) return;
  // A day already counted under the new slug (unlikely) is added in, then the old rows go
  await env.PLAYS.batch([
    env.PLAYS.prepare(
      'INSERT INTO listens (kind, slug, track, day, n, title) SELECT kind, ?3, track, day, n, title FROM listens WHERE kind = ?1 AND slug = ?2 ON CONFLICT (kind, slug, track, day) DO UPDATE SET n = listens.n + excluded.n',
    ).bind(kind, from, to),
    env.PLAYS.prepare('DELETE FROM listens WHERE kind = ?1 AND slug = ?2').bind(kind, from),
  ]);
  await caches.default.delete(STATS_KEY);
}

/** After spellings of an artist are merged in the tracklists: their track counts (keyed "artist – title") move too */
export async function renameArtistListens(env: PlaysEnv, renames: [from: string, to: string][]) {
  if (!env.PLAYS || !renames.length) return;
  const stmts = renames.flatMap(([from, to]) => {
    const prefix = `${from} – `;
    const match = '(track = ?1 OR substr(track, 1, ?3) = ?4)';
    return [
      env.PLAYS!.prepare(
        `INSERT INTO listens (kind, slug, track, day, n, title) SELECT kind, slug, ?2 || substr(track, ?5 + 1), day, n, title FROM listens WHERE ${match} ON CONFLICT (kind, slug, track, day) DO UPDATE SET n = listens.n + excluded.n`,
      ).bind(from, to, [...prefix].length, prefix, [...from].length),
      env.PLAYS!.prepare('DELETE FROM listens WHERE (track = ?1 OR substr(track, 1, ?2) = ?3)').bind(from, [...prefix].length, prefix),
    ];
  });
  await env.PLAYS.batch(stmts);
  await caches.default.delete(STATS_KEY);
}

/** GET /api/plays: totals per entry and track, all time and the last 30 days. */
export async function playStats(env: PlaysEnv, ctx: ExecutionContext): Promise<Response> {
  // The Worker keeps a copy for 5 minutes (dropped whenever a play is counted); browsers may keep theirs
  // only 15 s, so a new listen shows on the next reload
  const forBrowser = (r: Response) => {
    const out = new Response(r.body, r);
    out.headers.set('cache-control', 'public, max-age=15');
    return out;
  };
  const hit = await caches.default.match(STATS_KEY);
  if (hit) return forBrowser(hit);
  let rows: [string, string, string, number, number][] = [];
  let since = '';
  let countries: string[] = []; // codes only, most listens first: no regions or numbers in public
  if (env.PLAYS) {
    countries = await env.PLAYS.prepare('SELECT country FROM places GROUP BY country ORDER BY SUM(n) DESC, country')
      .all<{ country: string }>()
      .then((x) => x.results.map((c) => c.country))
      .catch(() => []);
    const r = await env.PLAYS.prepare(
      "SELECT kind, slug, track, SUM(n) AS total, SUM(CASE WHEN day >= date('now', '-30 days') THEN n ELSE 0 END) AS recent, MIN(day) AS first FROM listens GROUP BY kind, slug, track",
    ).all<{ kind: string; slug: string; track: string; total: number; recent: number; first: string }>();
    rows = r.results.map((x) => [x.kind, x.slug, x.track, x.total, x.recent]);
    since = r.results.reduce((m, x) => (!m || x.first < m ? x.first : m), '');
  }
  const res = new Response(JSON.stringify({ since, rows, countries }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' },
  });
  ctx.waitUntil(caches.default.put(STATS_KEY, res.clone()));
  return forBrowser(res);
}

/** GET /api/admin/plays: plays per day for the last year (whole entries, and tracks heard inside mixes and albums),
 *  and where they came from: [country, region, all time, last 30 days]. Uncached. */
export async function playsByDay(env: PlaysEnv): Promise<{ days: [string, number, number][]; places: [string, string, number, number][] }> {
  if (!env.PLAYS) return { days: [], places: [] };
  const where = await env.PLAYS.prepare("SELECT country, region, SUM(n) AS total, SUM(CASE WHEN day >= date('now', '-30 days') THEN n ELSE 0 END) AS recent FROM places GROUP BY country, region")
    .all<{ country: string; region: string; total: number; recent: number }>()
    .then((x) => x.results.map((p) => [p.country, p.region, p.total, p.recent] as [string, string, number, number]))
    .catch(() => []);
  const r = await env.PLAYS.prepare(
    "SELECT day, SUM(CASE WHEN track = '' THEN n ELSE 0 END) AS whole, SUM(CASE WHEN track <> '' THEN n ELSE 0 END) AS tracks FROM listens WHERE day >= date('now', '-365 days') GROUP BY day ORDER BY day",
  ).all<{ day: string; whole: number; tracks: number }>();
  return { days: r.results.map((x) => [x.day, x.whole, x.tracks]), places: where };
}
