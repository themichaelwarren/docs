/**
 * themichaelwarren.com Worker
 *
 *   GET  /api/content                 public archive from the Google Sheet (edge-cached ~60s,
 *                                     falls back to the last good copy if Google errors)
 *   POST /api/contact                 the Contact form → a row in the messages tab
 *   POST /api/play                    count one listen {id, track?} (worker/plays.ts, D1)
 *   GET  /api/plays                   play totals per entry and track (edge-cached 5 min)
 *   GET  /api/admin/me                who am I (admin check)
 *   GET  /api/admin/archive           everything incl. drafts, uncached
 *   POST /api/admin/save              upsert one entry {tab, row, tracks?}; shows also take {remove: true}
 *   POST /api/admin/renumber          {tab: mixes|songs}: number by date, oldest first (tracks follow their mix)
 *   POST /api/admin/shows/number      give SHOW numbers to rows added straight into the sheet
 *   POST /api/admin/site              About + site settings {values: {about_bio: …}} (known keys only)
 *   GET  /api/admin/messages          Contact form messages, newest first
 *   POST /api/admin/series            {name, rename?, blurb?, blurb_ja?, add?: [acc], remove?: [acc]}
 *   POST /api/admin/artist            notes on one artist in the mixes {artist, name_en?, name_ja?, blurb?, …, not_same?}
 *   POST /api/admin/artists/merge     {merges: [{keep, from[]}]}: one spelling in the tracklists; play counts follow
 *   GET  /api/admin/storage           every file in the media bucket: {objects: [key, bytes]}
 *   GET  /api/admin/plays             plays per day, last year: {days: [day, whole entries, tracks]}
 *   POST /api/admin/messages          {id, status: new | read | archived}
 *   POST /api/admin/import            mixes in one go {mixes: [{title, description?, date?, tracks} | {accession, tracks}]}:
 *                                     new ones as drafts; an existing mix only gets tracks if it has none
 *   PUT  /api/admin/upload?key=       small file (< 90 MB) straight to R2
 *   POST /api/admin/upload/start      {key, type} → {uploadId}      (multipart, for big mixes)
 *   PUT  /api/admin/upload/part?key=&uploadId=&part=   chunk → {etag}
 *   POST /api/admin/upload/complete   {key, uploadId, parts}
 *
 *   GET  /sitemap.xml                 every public page, both languages (robots.txt points here)
 *   GET  /feeds/news(-ja).xml         the news as RSS (the mixes' podcast feed, /feeds/mixes(-ja).xml, is off: 410 Gone)
 *   GET  /en/…, /ja/…                 the SPA shell with that page's title, description and link-preview tags
 *
 * Everything else is the static site (assets, SPA fallback).
 */
import { moveListens, playsByDay, playStats, recordPlay, renameArtistListens } from './plays.ts';
import { CORE_TABS, OPTIONAL_TABS, gridsToArchive, gridToRows, renumberByDate, rowsToGrid, type TabName } from './archive.ts';
import { appendRows, batchUpdate, listTabs, readTabs, verifyAccessToken, verifyIdToken, writeTabs, type GoogleCreds } from './google.ts';
import { newsFeed } from './feeds.ts';
import { pageMeta, withMeta } from './meta.ts';
import { sitemap } from './sitemap.ts';
import type { Archive } from '../src/content/types';

interface Env {
  ASSETS: Fetcher;
  MEDIA: R2Bucket;
  GOOGLE_SERVICE_ACCOUNT_EMAIL: string;
  GOOGLE_PRIVATE_KEY: string;
  SHEET_ID: string;
  GOOGLE_CLIENT_ID: string;
  ADMIN_EMAILS: string;
  /** Cloudflare Email Service send binding; notifications are skipped while it isn't set up. */
  EMAIL?: { send(m: { to: string; from: { email: string; name: string }; replyTo?: { email: string; name: string }; subject: string; text: string; html?: string }): Promise<{ messageId: string }> };
  /** Where Contact-form notifications go (a verified destination address). Defaults to the first ADMIN_EMAILS. */
  NOTIFY_EMAIL?: string;
  /** Play counts (worker/plays.ts) */
  PLAYS?: D1Database;
}

const MEDIA_BASE = 'https://media.themichaelwarren.com';
const CONTENT_KEY = 'https://cache.internal/api/content';
const LAST_GOOD_KEY = 'https://cache.internal/api/content/last-good';
const PREFIX: Partial<Record<TabName, string>> = { songs: 'SONG', mixes: 'MIX', news: 'NEWS', bands: 'BAND', reads: 'READ', shows: 'SHOW', went: 'WENT', images: 'IMG', thoughts: 'TH', albums: 'ALBUM', heroes: 'HERO', projects: 'PROJ', changelog: 'LOG' };
const EDITABLE: TabName[] = ['songs', 'mixes', 'news', 'bands', 'reads', 'shows', 'went', 'images', 'thoughts', 'albums', 'heroes', 'projects', 'changelog'];
/** Tabs whose rows have no title or slug of their own. */
const UNTITLED: TabName[] = ['reads', 'shows', 'went', 'images', 'thoughts', 'heroes', 'changelog'];
/** Dated lists (shows played, concerts gone to): rows can be deleted, and the date is checked. */
const DATED: TabName[] = ['shows', 'went'];
/** Tabs whose rows the admin can delete ({remove: true}). */
const REMOVABLE: TabName[] = ['shows', 'went', 'images', 'thoughts', 'heroes', 'changelog'];

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

const creds = (env: Env): GoogleCreds => ({ email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, privateKey: env.GOOGLE_PRIVATE_KEY });

// ---------- public content ----------

/**
 * Which tabs the sheet has, remembered for this isolate's life: lets every tab be read in a single request
 * (Sheets allows 60 reads a minute, and the batch fails as a whole if it names a missing tab).
 */
let knownTabs: Set<string> | null = null;
const tabsOf = async (env: Env) => (knownTabs ??= new Set((await listTabs(creds(env), env.SHEET_ID)).map((t) => t.title)));

/** Every tab in one request; optional tabs the sheet doesn't have yet are skipped. */
async function readAll(env: Env) {
  const all = [...CORE_TABS, ...OPTIONAL_TABS];
  try {
    const want = knownTabs ? all.filter((t) => CORE_TABS.includes(t) || knownTabs!.has(t)) : all;
    return await readTabs(creds(env), env.SHEET_ID, want);
  } catch (e) {
    // A missing tab (400): learn which exist, then read those
    if (!/^Sheets 400/.test((e as Error).message)) throw e;
    knownTabs = null;
    const have = await tabsOf(env);
    return await readTabs(creds(env), env.SHEET_ID, all.filter((t) => CORE_TABS.includes(t) || have.has(t)));
  }
}

const noStore = (r: Response) => {
  const out = new Response(r.body, r);
  out.headers.set('cache-control', 'no-store');
  return out;
};

async function content(env: Env, ctx: ExecutionContext): Promise<Response> {
  const cache = caches.default;
  const hit = await cache.match(CONTENT_KEY);
  if (hit) return noStore(hit);
  try {
    const grids = await readAll(env);
    const body = JSON.stringify(gridsToArchive(grids));
    // The Worker keeps its own copy for a minute; browsers must always ask again (a zone-wide
    // browser-cache setting otherwise stretches a plain max-age to hours, hiding new edits)
    const fresh = new Response(body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
    });
    const lastGood = new Response(body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=604800' },
    });
    ctx.waitUntil(Promise.all([cache.put(CONTENT_KEY, fresh.clone()), cache.put(LAST_GOOD_KEY, lastGood)]));
    return noStore(fresh);
  } catch (err) {
    const stale = await cache.match(LAST_GOOD_KEY);
    if (stale) return new Response(stale.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'x-archive': 'stale' } });
    return json({ error: String(err) }, 502);
  }
}

const FEEDS: Record<string, (a: Archive, env: Env) => Promise<string> | string> = {
  'news.xml': (a) => newsFeed(a, 'en'),
  'news-ja.xml': (a) => newsFeed(a, 'ja'),
  'sitemap.xml': (a) => sitemap(a), // served at /sitemap.xml
};
const feedKey = (name: string) => `https://cache.internal/feeds/${name}`;

/** After a save: fresh content, and feeds rebuilt on next request */
const clearCaches = () => Promise.all([caches.default.delete(CONTENT_KEY), ...Object.keys(FEEDS).map((f) => caches.default.delete(feedKey(f)))]);

async function archive(env: Env, ctx: ExecutionContext): Promise<Archive> {
  const res = await content(env, ctx);
  if (!res.ok) throw new Error(`content ${res.status}`);
  return res.json();
}

/**
 * Feeds switched off, answered 410 Gone so podcast apps and directories drop them. The mixes' podcast feed
 * (mixesFeed in feeds.ts) is off while the mixes are streamed only on the site itself.
 */
const GONE = new Set(['mixes.xml', 'mixes-ja.xml']);

async function feed(name: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (GONE.has(name)) return new Response('This feed has been retired.\n', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  const make = FEEDS[name];
  if (!make) return json({ error: 'No such feed' }, 404);
  const hit = await caches.default.match(feedKey(name));
  if (hit) return hit;
  const body = await make(await archive(env, ctx), env);
  const type = name === 'sitemap.xml' ? 'application/xml' : 'application/rss+xml';
  const res = new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'public, max-age=1800' } });
  ctx.waitUntil(caches.default.put(feedKey(name), res.clone()));
  return res;
}

/**
 * The SPA shell, with this page's title and link-preview tags, and the archive itself inlined
 * (<script id="archive-data">) so the first paint has live content: no flash of an old copy or "not found".
 * Any trouble: the plain shell (the app then fetches /api/content itself).
 */
async function page(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  // Catalogue became Catalog (US spelling): old links move for good
  const old = /^(\/(?:en|ja))?\/catalogue\/?$/.exec(url.pathname);
  if (old) return Response.redirect(`${url.origin}${old[1] ?? ''}/catalog${url.search}`, 301);
  const shell = await env.ASSETS.fetch(req);
  if (req.method !== 'GET' || !shell.ok || !(shell.headers.get('content-type') ?? '').includes('text/html')) return shell;
  try {
    const res = await content(env, ctx);
    if (!res.ok) return shell;
    const text = await res.text();
    const meta = pageMeta(JSON.parse(text) as Archive, url.pathname, url.searchParams);
    const out = meta ? withMeta(shell, meta) : shell;
    if (url.pathname.startsWith('/admin')) return out;
    // "<" escaped so nothing in the content can close the script tag
    const inline = `<script id="archive-data" type="application/json">${text.replace(/</g, '\\u003c')}</script>`;
    return new HTMLRewriter().on('head', { element: (e) => void e.append(inline, { html: true }) }).transform(out);
  } catch {
    return shell;
  }
}

// ---------- admin ----------

async function requireAdmin(req: Request, env: Env): Promise<string> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Sign in first');
  let email: string;
  try {
    // An ID token is a JWT (starts "eyJ", base64 for {"); an access token isn't, though it may have dots too
    email = await (token.startsWith('eyJ') ? verifyIdToken : verifyAccessToken)(token, env.GOOGLE_CLIENT_ID);
  } catch (e) {
    throw new HttpError(401, `Sign-in expired or invalid (${(e as Error).message})`);
  }
  const allowed = env.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase());
  if (!allowed.includes(email)) throw new HttpError(403, `${email} is not an admin`);
  return email;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const slugify = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, '-')
    .replace(/^-+|-+$/g, '');

interface SaveBody {
  tab: TabName;
  row: Record<string, string>;
  tracks?: { n: number | string; artist: string; title: string; time: string }[];
  /** Shows and went only: delete the row with this accession. */
  remove?: boolean;
}

/**
 * Shows added straight into the sheet have no accession yet: give them the next SHOW numbers, oldest
 * first. Changes rows in place; returns how many it numbered.
 */
function numberShows(rows: Record<string, string>[], prefix = 'SHOW') {
  let max = rows.reduce((m, r) => Math.max(m, Number(/-(\d+)$/.exec(r.accession ?? '')?.[1] ?? 0)), 0);
  const blank = rows.filter((r) => !r.accession?.trim() && (r.date || r.venue || r.city));
  blank.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  for (const r of blank) {
    r.accession = `${prefix}-${String(++max).padStart(3, '0')}`;
    if (!r.published) r.published = 'TRUE';
  }
  return blank.length;
}

async function numberShowsTab(env: Env) {
  const rows = gridToRows((await readTabs(creds(env), env.SHEET_ID, ['shows'])).shows);
  const n = numberShows(rows);
  if (n) {
    await writeTabs(creds(env), env.SHEET_ID, { shows: rowsToGrid('shows', rows) });
    await clearCaches();
  }
  return n;
}

/** Renumber mixes or songs by date (MIX-001 = oldest); a mix's tracklist rows follow it. */
async function renumber(env: Env, tab: 'mixes' | 'songs') {
  if (tab !== 'mixes' && tab !== 'songs') throw new HttpError(400, 'Only mixes and songs are numbered by date');
  const grids = await readTabs(creds(env), env.SHEET_ID, tab === 'mixes' ? ['mixes', 'tracks'] : ['songs']);
  const rows = gridToRows(grids[tab]);
  const changed = renumberByDate(rows, PREFIX[tab]!);
  if (!changed.size) return { changed: 0 };
  const out: Record<string, string[][]> = { [tab]: rowsToGrid(tab, rows) };
  if (tab === 'mixes') {
    const tracks = gridToRows(grids.tracks).map((t): Record<string, string> => ({ ...t, mix: changed.get(t.mix) ?? t.mix }));
    tracks.sort((a, b) => a.mix.localeCompare(b.mix) || Number(a.n) - Number(b.n));
    out.tracks = rowsToGrid('tracks', tracks);
  }
  await writeTabs(creds(env), env.SHEET_ID, out);
  await clearCaches();
  return { changed: changed.size };
}

const PLAY_KIND: Partial<Record<string, string>> = { songs: 'song', mixes: 'mix', albums: 'album' };

export async function save(env: Env, body: SaveBody) {
  const { tab } = body;
  if (!EDITABLE.includes(tab)) throw new HttpError(400, `Can't edit tab ${tab}`);
  const tabs: TabName[] = (tab === 'mixes' || tab === 'albums') && body.tracks ? [tab, 'tracks'] : [tab];
  // An optional tab (images…) may not exist yet: add it, with its header, on first save
  if (OPTIONAL_TABS.includes(tab) && !(await tabsOf(env)).has(tab)) {
    await batchUpdate(creds(env), env.SHEET_ID, [{ addSheet: { properties: { title: tab } } }]);
    await writeTabs(creds(env), env.SHEET_ID, { [tab]: rowsToGrid(tab, []) });
    knownTabs?.add(tab);
  }
  const grids = await readTabs(creds(env), env.SHEET_ID, tabs);
  const rows = gridToRows(grids[tab]);
  const now = new Date().toISOString();
  const row = { ...body.row };

  for (const k of Object.keys(row)) row[k] = String(row[k] ?? '').trim();
  const titled = !UNTITLED.includes(tab);
  if (body.remove) {
    if (!REMOVABLE.includes(tab)) throw new HttpError(400, `Can't delete from ${tab}`);
    const at = rows.findIndex((r) => r.accession === row.accession);
    if (!row.accession || at < 0) throw new HttpError(404, `${row.accession || 'That row'} not found`);
    rows.splice(at, 1);
    await writeTabs(creds(env), env.SHEET_ID, { [tab]: rowsToGrid(tab, rows) });
    await clearCaches();
    return { accession: row.accession, removed: 'TRUE' };
  }
  if (DATED.includes(tab)) {
    if ('date' in row || !row.accession) {
      if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(row.date ?? '')) throw new HttpError(400, 'Date must look like 2018-07-28 (or 2018-07, or 2018)');
    }
  }
  // New entries need a title (and get a slug from it); edits can be partial
  if (titled && !row.accession) {
    if (!row.title) throw new HttpError(400, 'Title is required');
    if (!row.slug) row.slug = slugify(row.title) || (row.date ?? now.slice(0, 10));
  }
  if ('title' in row && !row.title && titled) throw new HttpError(400, 'Title can’t be empty');
  if ('slug' in row && !row.slug) delete row.slug;

  let i = row.accession ? rows.findIndex((r) => r.accession === row.accession) : -1;
  let slugMove: [string, string, string] | null = null;
  if (i < 0 && row.accession) throw new HttpError(404, `${row.accession} not found`);
  if (DATED.includes(tab)) numberShows(rows, PREFIX[tab]);

  if (i < 0) {
    // New entry: next accession number, filed now
    const prefix = PREFIX[tab]!;
    const max = rows.reduce((m, r) => Math.max(m, Number(/-(\d+)$/.exec(r.accession)?.[1] ?? 0)), 0);
    row.accession = `${prefix}-${String(max + 1).padStart(3, '0')}`;
    if ('slug' in row && rows.some((r) => r.slug === row.slug)) row.slug = `${row.slug}-${(row.date ?? now).slice(0, 4)}`;
    if (tab !== 'reads') {
      row.added = now;
      if (!row.published) row.published = 'TRUE';
    }
    rows.push(row);
    i = rows.length - 1;
  } else {
    if (row.slug && rows.some((r, j) => j !== i && r.slug === row.slug)) throw new HttpError(409, `Slug "${row.slug}" is already used`);
    // Play counts are kept by slug: a new slug takes its counts along (after the write below)
    if (row.slug && rows[i].slug && row.slug !== rows[i].slug && PLAY_KIND[tab]) slugMove = [PLAY_KIND[tab]!, rows[i].slug, row.slug];
    rows[i] = { ...rows[i], ...row, added: rows[i].added || now };
  }
  if (tab !== 'reads') rows[i].updated = now;

  const out: Record<string, string[][]> = { [tab]: rowsToGrid(tab, rows) };
  if ((tab === 'mixes' || tab === 'albums') && body.tracks) {
    const acc = rows[i].accession;
    const others = gridToRows(grids.tracks).filter((r) => r.mix !== acc);
    const mine = body.tracks
      .filter((t) => t.artist || t.title)
      .map((t, k) => ({ mix: acc, n: String(t.n || k + 1), artist: t.artist, title: t.title, time: t.time ?? '' }));
    out.tracks = rowsToGrid('tracks', [...others, ...mine]);
  }
  await writeTabs(creds(env), env.SHEET_ID, out);
  await clearCaches();
  if (slugMove) await moveListens(env, ...slugMove).catch(() => undefined);
  return rows[i];
}

interface ImportBody {
  mixes: { accession?: string; title?: string; description?: string; date?: string; tracks: { artist: string; title: string; time?: string }[] }[];
}

/**
 * Bulk-add mixes (from tracklist files): each a draft with its tracklist, numbered after the last
 * mix. One read and one write of the sheet for the whole batch.
 */
async function importMixes(env: Env, body: ImportBody) {
  const list = Array.isArray(body?.mixes) ? body.mixes : [];
  if (!list.length) throw new HttpError(400, 'No mixes to import');
  if (list.length > 200) throw new HttpError(400, 'At most 200 mixes at a time');
  const grids = await readTabs(creds(env), env.SHEET_ID, ['mixes', 'tracks']);
  const rows = gridToRows(grids.mixes);
  const tracks = gridToRows(grids.tracks);
  const now = new Date().toISOString();
  const slugs = new Set(rows.map((r) => r.slug));
  let max = rows.reduce((m, r) => Math.max(m, Number(/-(\d+)$/.exec(r.accession)?.[1] ?? 0)), 0);
  const made: { accession: string; slug: string; title: string; tracks: number; filled?: boolean }[] = [];
  const clean = (ts: ImportBody['mixes'][number]['tracks']) => (ts ?? []).filter((t) => t.artist || t.title);

  for (const m of list) {
    // An existing mix with an empty tracklist: fill it in, change nothing else
    if (m.accession) {
      const row = rows.find((r) => r.accession === m.accession);
      if (!row) throw new HttpError(404, `${m.accession} not found`);
      if (tracks.some((t) => t.mix === m.accession)) throw new HttpError(409, `${m.accession} already has a tracklist; edit it in the mix instead`);
      const mine = clean(m.tracks);
      mine.forEach((t, k) => tracks.push({ mix: row.accession, n: String(k + 1), artist: String(t.artist ?? '').trim(), title: String(t.title ?? '').trim(), time: String(t.time ?? '') }));
      row.updated = now;
      made.push({ accession: row.accession, slug: row.slug, title: row.title, tracks: mine.length, filled: true });
      continue;
    }
    const title = String(m.title ?? '').trim();
    if (!title) throw new HttpError(400, 'Every mix needs a title');
    const base = slugify(title) || 'mix';
    let slug = base;
    for (let k = 2; slugs.has(slug); k++) slug = `${base}-${k}`;
    slugs.add(slug);
    const accession = `MIX-${String(++max).padStart(3, '0')}`;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(m.date ?? '')) ? String(m.date) : '';
    rows.push({ accession, slug, title, description: String(m.description ?? '').trim(), date, published: 'FALSE', added: now, updated: now });
    const mine = clean(m.tracks);
    mine.forEach((t, k) => tracks.push({ mix: accession, n: String(k + 1), artist: String(t.artist ?? '').trim(), title: String(t.title ?? '').trim(), time: String(t.time ?? '') }));
    made.push({ accession, slug, title, tracks: mine.length });
  }

  await writeTabs(creds(env), env.SHEET_ID, { mixes: rowsToGrid('mixes', rows), tracks: rowsToGrid('tracks', tracks) });
  await clearCaches();
  return made;
}

// ---------- About + site settings ----------

const SITE_KEYS = ['about_bio', 'about_bio_ja', 'about_image', 'about_image_source', 'about_image_source_url', 'about_image_file', 'about_timeline', 'about_now', 'about_now_ja', 'about_now_date', 'epigraph', 'epigraph_by', 'instagram', 'front_links', 'front_bg', 'share_image', 'repeats_blurb', 'repeats_blurb_ja'] as const;

/** Upsert known keys in the site tab; other rows (and unknown keys) are kept as they are. */
async function saveSite(env: Env, body: { values: Record<string, string> }) {
  const values = body?.values ?? {};
  const keys = Object.keys(values).filter((k) => (SITE_KEYS as readonly string[]).includes(k));
  if (!keys.length) throw new HttpError(400, 'Nothing to save');
  if ('front_links' in values) {
    try {
      if (!Array.isArray(JSON.parse(values.front_links))) throw new Error();
    } catch {
      throw new HttpError(400, 'Front-page links must be a JSON list');
    }
  }
  if ('about_timeline' in values) {
    try {
      if (!Array.isArray(JSON.parse(values.about_timeline))) throw new Error();
    } catch {
      throw new HttpError(400, 'Timeline must be a JSON list');
    }
  }
  const grids = await readTabs(creds(env), env.SHEET_ID, ['site']);
  const rows = gridToRows(grids.site);
  for (const k of keys) {
    const v = String(values[k] ?? '');
    const r = rows.find((x) => x.key === k);
    if (r) r.value = v;
    else rows.push({ key: k, value: v });
  }
  await writeTabs(creds(env), env.SHEET_ID, { site: rowsToGrid('site', rows) });
  await clearCaches();
  return keys.length;
}

// ---------- Contact form ----------

const TOPICS = ['music', 'dj', 'other'];
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

/** A message from the Contact form: checked, rate-limited per address, appended to the messages tab. */
async function contact(req: Request, env: Env) {
  const b = (await req.json().catch(() => ({}))) as Record<string, string | number>;
  // Bots fill the hidden field, or post the instant the page loads: say thanks, keep nothing
  if (String(b.website ?? '').trim() || Number(b.elapsed ?? 0) < 3000) return { ok: true };
  const name = String(b.name ?? '').trim().slice(0, 200);
  const email = String(b.email ?? '').trim().slice(0, 200);
  const message = String(b.message ?? '').trim().slice(0, 5000);
  const topic = TOPICS.includes(String(b.topic)) ? String(b.topic) : 'other';
  if (!name || !isEmail(email) || message.length < 2) throw new HttpError(400, 'Please fill in your name, a valid email and a message.');

  // At most 5 messages an hour from one address (per Cloudflare location; enough to stop a flood)
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const key = `https://cache.internal/contact-rate/${encodeURIComponent(ip)}/${new Date().toISOString().slice(0, 13)}`;
  const seen = Number((await (await caches.default.match(key))?.text()) ?? 0);
  if (seen >= 5) throw new HttpError(429, 'Too many messages for now; please try again later.');
  await caches.default.put(key, new Response(String(seen + 1), { headers: { 'cache-control': 'max-age=3600' } }));

  const c = creds(env);
  if (!(await listTabs(c, env.SHEET_ID)).some((t) => t.title === 'messages')) {
    await batchUpdate(c, env.SHEET_ID, [{ addSheet: { properties: { title: 'messages', gridProperties: { frozenRowCount: 1 } } } }]);
    await writeTabs(c, env.SHEET_ID, { messages: rowsToGrid('messages', []) });
  }
  const now = new Date().toISOString();
  const id = `MSG-${now.replace(/\D/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`;
  const row = { id, received: now, name, email, topic, message, lang: b.lang === 'ja' ? 'ja' : 'en', page: String(b.page ?? '').slice(0, 300), status: 'new' };
  await appendRows(c, env.SHEET_ID, 'messages', rowsToGrid('messages', [row]).slice(1));
  await notify(env, row);
  return { ok: true };
}

const TOPIC_NAME: Record<string, string> = { music: 'Music / collaboration', dj: 'DJ booking', other: 'Something else' };
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** Email a new Contact message to Michael. Never fails the send: the message is already in the sheet. */
async function notify(env: Env, m: { name: string; email: string; topic: string; message: string; lang: string; page: string }) {
  const to = (env.NOTIFY_EMAIL || env.ADMIN_EMAILS || '').split(',')[0].trim();
  if (!env.EMAIL || !to) return;
  const topic = TOPIC_NAME[m.topic] ?? m.topic;
  const where = `${m.lang === 'ja' ? 'Japanese' : 'English'} site${m.page ? ` (${m.page})` : ''}`;
  const inbox = 'https://themichaelwarren.com/admin/inbox';
  try {
    await env.EMAIL.send({
      to,
      from: { email: 'contact@themichaelwarren.com', name: 'themichaelwarren.com' },
      replyTo: { email: m.email, name: m.name.replace(/[\r\n"<>]/g, ' ') },
      subject: `${topic}: message from ${m.name}`.replace(/[\r\n]/g, ' ').slice(0, 200),
      text: `${m.name} <${m.email}> wrote, from the ${where}:\n\n${m.message}\n\n—\nReply to this email to answer them. Inbox: ${inbox}`,
      html:
        `<p><b>${esc(m.name)}</b> &lt;${esc(m.email)}&gt; · ${esc(topic)} · from the ${esc(where)}</p>` +
        `<blockquote style="margin:0;padding:0 0 0 1em;border-left:3px solid #7253ed;white-space:pre-wrap">${esc(m.message)}</blockquote>` +
        `<p style="color:#8e8a95;font-size:13px">Reply to this email to answer them. <a href="${inbox}">Open the inbox</a></p>`,
    });
  } catch (e) {
    console.error('contact notification failed', (e as { code?: string }).code, (e as Error).message);
  }
}

async function readMessages(env: Env) {
  const grids = await readTabs(creds(env), env.SHEET_ID, ['messages']).catch(() => ({ messages: [] as string[][] }));
  return gridToRows(grids.messages ?? []);
}

async function setMessageStatus(env: Env, body: { id: string; status: string }) {
  if (!['new', 'read', 'archived'].includes(body?.status)) throw new HttpError(400, 'Bad status');
  const rows = await readMessages(env);
  const r = rows.find((x) => x.id === body.id);
  if (!r) throw new HttpError(404, 'No such message');
  r.status = body.status;
  await writeTabs(creds(env), env.SHEET_ID, { messages: rowsToGrid('messages', rows) });
  return r;
}

// ---------- mix series ----------

type SeriesBody = { name: string; rename?: string; blurb?: string; blurb_ja?: string; add?: string[]; remove?: string[] };

/** One change to a series: its blurb (the series tab) and which mixes carry its name (the mixes tab) */
export async function saveSeries(env: Env, body: SeriesBody) {
  const name = String(body?.name ?? '').trim();
  const to = String(body?.rename ?? '').trim() || name;
  if (!name) throw new HttpError(400, 'Which series?');
  const c = creds(env);
  if (!(await listTabs(c, env.SHEET_ID)).some((t) => t.title === 'series')) {
    await batchUpdate(c, env.SHEET_ID, [{ addSheet: { properties: { title: 'series', gridProperties: { frozenRowCount: 1 } } } }]);
    await writeTabs(c, env.SHEET_ID, { series: rowsToGrid('series', []) });
    knownTabs = null;
  }
  const grids = await readTabs(c, env.SHEET_ID, ['mixes', 'series']);
  const mixes = gridToRows(grids.mixes ?? []);
  const rows = gridToRows(grids.series ?? []);
  const now = new Date().toISOString();
  if (to !== name && (mixes.some((m) => m.series === to) || rows.some((r) => r.name === to))) throw new HttpError(409, `There is already a series called “${to}”`);
  let changed = 0;
  for (const m of mixes) {
    let next = m.series ?? '';
    if (body.add?.includes(m.accession)) next = name;
    else if (body.remove?.includes(m.accession) && next === name) next = '';
    if (next === name) next = to;
    if (next !== (m.series ?? '')) {
      m.series = next;
      m.updated = now;
      changed++;
    }
  }
  let row = rows.find((r) => r.name === name);
  if (!row) rows.push((row = { name }));
  row.name = to;
  if (body.blurb !== undefined) row.blurb = String(body.blurb).trim();
  if (body.blurb_ja !== undefined) row.blurb_ja = String(body.blurb_ja).trim();
  row.updated = now;
  await writeTabs(c, env.SHEET_ID, { ...(changed ? { mixes: rowsToGrid('mixes', mixes) } : {}), series: rowsToGrid('series', rows) });
  await clearCaches();
  return { changed };
}

// ---------- artists in the mixes ----------

async function artistRows(env: Env) {
  const c = creds(env);
  if (!(await listTabs(c, env.SHEET_ID)).some((t) => t.title === 'artists')) {
    await batchUpdate(c, env.SHEET_ID, [{ addSheet: { properties: { title: 'artists', gridProperties: { frozenRowCount: 1 } } } }]);
    knownTabs = null;
    return [];
  }
  return gridToRows((await readTabs(c, env.SHEET_ID, ['artists'])).artists ?? []);
}

type ArtistFields = { artist: string; name_en?: string; name_ja?: string; blurb?: string; blurb_ja?: string; links?: string; not_same?: string[] };

/** Save what's written about one artist (only the fields given), and any spellings marked as someone else */
export async function saveArtist(env: Env, body: ArtistFields | { many: ArtistFields[] }) {
  const list = 'many' in body ? body.many : [body];
  if (!list?.length || list.some((x) => !String(x?.artist ?? '').trim())) throw new HttpError(400, 'Which artist?');
  const rows = await artistRows(env);
  for (const x of list) {
    const name = String(x.artist).trim();
    let row = rows.find((r) => r.artist === name);
    if (!row) rows.push((row = { artist: name }));
    for (const k of ['name_en', 'name_ja', 'blurb', 'blurb_ja', 'links'] as const) if (x[k] !== undefined) row[k] = String(x[k]).trim();
    if (x.not_same?.length) row.not_same = [...new Set([...(row.not_same ?? '').split('|'), ...x.not_same].map((y) => y.trim()).filter(Boolean))].join('|');
    row.updated = new Date().toISOString();
  }
  await writeTabs(creds(env), env.SHEET_ID, { artists: rowsToGrid('artists', rows) });
  await clearCaches();
  return { saved: list.length };
}

/** Make several spellings one: rewrite the tracklists, fold the artists' notes together, move the play counts */
export async function mergeArtists(env: Env, body: { merges: { keep: string; from: string[]; name_en?: string; name_ja?: string }[] }) {
  const merges = (body?.merges ?? []).map((m) => ({ ...m, keep: String(m.keep ?? '').trim(), from: (m.from ?? []).filter(Boolean) }));
  if (!merges.length || merges.some((m) => !m.keep || !m.from.length)) throw new HttpError(400, 'Nothing to merge');
  const to = new Map(merges.flatMap((m) => m.from.filter((f) => f.trim() !== m.keep).map((f) => [f.trim(), m.keep] as const)));
  const c = creds(env);
  const tracks = gridToRows((await readTabs(c, env.SHEET_ID, ['tracks'])).tracks ?? []);
  let changed = 0;
  for (const t of tracks) {
    const keep = to.get((t.artist ?? '').trim());
    if (keep === undefined) continue;
    t.artist = keep;
    changed++;
  }
  let rows = await artistRows(env);
  for (const m of merges) {
    const olds = rows.filter((r) => m.from.includes(r.artist) && r.artist !== m.keep);
    let row = rows.find((r) => r.artist === m.keep);
    if (!row && (olds.length || m.name_en || m.name_ja)) rows.push((row = { artist: m.keep }));
    if (!row) continue;
    for (const k of ['name_en', 'name_ja', 'blurb', 'blurb_ja', 'links', 'not_same'] as const) row[k] ||= olds.find((o) => o[k])?.[k] ?? '';
    if (m.name_en) row.name_en = m.name_en;
    if (m.name_ja) row.name_ja = m.name_ja;
    row.updated = new Date().toISOString();
    rows = rows.filter((r) => !olds.includes(r));
  }
  await writeTabs(c, env.SHEET_ID, { ...(changed ? { tracks: rowsToGrid('tracks', tracks) } : {}), artists: rowsToGrid('artists', rows) });
  await clearCaches();
  await renameArtistListens(env, [...to]);
  return { tracks: changed, names: to.size };
}

/** Replace the tags tab (tag → Japanese name), creating it the first time. */
async function saveTags(env: Env, body: { tags: Record<string, string> }) {
  if (!body?.tags || typeof body.tags !== 'object') throw new HttpError(400, 'Expected { tags: { tag: ja } }');
  const c = creds(env);
  if (!(await listTabs(c, env.SHEET_ID)).some((t) => t.title === 'tags'))
    await batchUpdate(c, env.SHEET_ID, [{ addSheet: { properties: { title: 'tags', gridProperties: { frozenRowCount: 1 } } } }]);
  const rows = Object.entries(body.tags)
    .map(([tag, ja]) => ({ tag: String(tag).trim().toLowerCase(), ja: String(ja ?? '').trim() }))
    .filter((r) => r.tag && r.ja)
    .sort((x, y) => x.tag.localeCompare(y.tag));
  await writeTabs(c, env.SHEET_ID, { tags: rowsToGrid('tags', rows) });
  await clearCaches();
  return rows.length;
}

function mediaKey(url: URL): string {
  const key = url.searchParams.get('key') ?? '';
  if (!/^(songs|mixes|albums|images|news|bands|thumbs)\/[^\0]+$/.test(key) || key.includes('..')) throw new HttpError(400, 'Bad key');
  return key;
}

async function admin(req: Request, env: Env, url: URL): Promise<Response> {
  const email = await requireAdmin(req, env);
  const path = url.pathname.replace(/^\/api\/admin/, '');

  if (path === '/me') return json({ email });

  if (path === '/archive' && req.method === 'GET') {
    const grids = await readAll(env);
    const a = gridsToArchive(grids, true);
    const published = Object.fromEntries(
      (['songs', 'mixes', 'news', 'bands', 'shows', 'went', 'images', 'thoughts', 'albums', 'heroes', 'projects', 'changelog'] as const).flatMap((t) => gridToRows(grids[t] ?? []).map((r) => [r.accession, !/^(false|no|0|draft)$/i.test(r.published ?? '')])),
    );
    return json({ archive: a, published });
  }

  if (path === '/tags' && req.method === 'POST') return json({ saved: await saveTags(env, (await req.json()) as { tags: Record<string, string> }) });

  if (path === '/save' && req.method === 'POST') return json({ saved: await save(env, (await req.json()) as SaveBody) });
  if (path === '/renumber' && req.method === 'POST') return json(await renumber(env, ((await req.json()) as { tab: 'mixes' | 'songs' }).tab));
  if (path === '/shows/number' && req.method === 'POST') return json({ numbered: await numberShowsTab(env) });
  if (path === '/site' && req.method === 'POST') return json({ saved: await saveSite(env, (await req.json()) as { values: Record<string, string> }) });
  if (path === '/storage' && req.method === 'GET') {
    const objects: [string, number, string?][] = [];
    let cursor: string | undefined;
    do {
      const page: R2Objects = await env.MEDIA.list({ cursor, limit: 1000, include: ['customMetadata'] });
      objects.push(...page.objects.map((o) => (o.customMetadata?.original ? ([o.key, o.size, o.customMetadata.original] as [string, number, string]) : ([o.key, o.size] as [string, number]))));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && objects.length < 50_000);
    return json({ objects });
  }
  if (path === '/series' && req.method === 'POST') return json(await saveSeries(env, (await req.json()) as SeriesBody));
  if (path === '/artist' && req.method === 'POST') return json(await saveArtist(env, (await req.json()) as ArtistFields));
  if (path === '/artists/merge' && req.method === 'POST') return json(await mergeArtists(env, (await req.json()) as Parameters<typeof mergeArtists>[1]));
  if (path === '/plays' && req.method === 'GET') return json(await playsByDay(env));
  if (path === '/messages' && req.method === 'GET') return json({ messages: (await readMessages(env)).sort((a, b) => b.received.localeCompare(a.received)) });
  if (path === '/messages' && req.method === 'POST') return json({ message: await setMessageStatus(env, (await req.json()) as { id: string; status: string }) });
  if (path === '/import' && req.method === 'POST') return json({ imported: await importMixes(env, (await req.json()) as ImportBody) });

  if (path === '/upload' && req.method === 'PUT') {
    const key = mediaKey(url);
    const original = (url.searchParams.get('name') ?? '').slice(0, 300);
    await env.MEDIA.put(key, req.body, {
      httpMetadata: { contentType: req.headers.get('content-type') ?? 'application/octet-stream', cacheControl: 'public, max-age=31536000' },
      ...(original ? { customMetadata: { original } } : {}),
    });
    return json({ url: `${MEDIA_BASE}/${key.split('/').map(encodeURIComponent).join('/')}` });
  }

  if (path === '/upload/start' && req.method === 'POST') {
    const { key, type, name } = (await req.json()) as { key: string; type: string; name?: string };
    const k = mediaKey(new URL(`https://x/?key=${encodeURIComponent(key)}`));
    const mp = await env.MEDIA.createMultipartUpload(k, {
      httpMetadata: { contentType: type || 'application/octet-stream', cacheControl: 'public, max-age=31536000' },
      ...(name ? { customMetadata: { original: String(name).slice(0, 300) } } : {}),
    });
    return json({ uploadId: mp.uploadId, key: k });
  }

  if (path === '/upload/part' && req.method === 'PUT') {
    const key = mediaKey(url);
    const mp = env.MEDIA.resumeMultipartUpload(key, url.searchParams.get('uploadId') ?? '');
    const part = await mp.uploadPart(Number(url.searchParams.get('part')), req.body!);
    return json(part);
  }

  if (path === '/upload/complete' && req.method === 'POST') {
    const { key, uploadId, parts } = (await req.json()) as { key: string; uploadId: string; parts: R2UploadedPart[] };
    const k = mediaKey(new URL(`https://x/?key=${encodeURIComponent(key)}`));
    await env.MEDIA.resumeMultipartUpload(k, uploadId).complete(parts);
    return json({ url: `${MEDIA_BASE}/${k.split('/').map(encodeURIComponent).join('/')}` });
  }

  throw new HttpError(404, 'No such admin route');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/api/content' && req.method === 'GET') return await content(env, ctx);
      if (url.pathname.startsWith('/api/admin')) return await admin(req, env, url);
      if (url.pathname === '/api/contact' && req.method === 'POST') return json(await contact(req, env));
      if (url.pathname === '/api/play' && req.method === 'POST') return await recordPlay(req, env, () => archive(env, ctx));
      if (url.pathname === '/api/plays' && req.method === 'GET') return await playStats(env, ctx);
      if (url.pathname === '/api/art' && req.method === 'GET') {
        // A cover's small thumbnail from the site's own address, so a page may read its colour. Nothing else.
        const key = url.searchParams.get('k') ?? '';
        const art = /^thumbs\/480\/[^?#]+\.jpg$/.test(key) && !key.includes('..') ? await env.MEDIA.get(key) : null;
        if (!art) return json({ error: 'Not found' }, 404);
        return new Response(art.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
      }
      if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
      if (url.pathname === '/sitemap.xml') return await feed('sitemap.xml', env, ctx);
      if (url.pathname.startsWith('/feeds/')) return await feed(url.pathname.slice('/feeds/'.length), env, ctx);
      if (url.pathname === '/' || /^\/(en|ja)(\/|$)/.test(url.pathname)) return await page(req, env, ctx, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      return json({ error: String((e as Error).message ?? e) }, 500);
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
