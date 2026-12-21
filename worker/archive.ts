/**
 * The Google Sheet layout, and conversion between sheet rows and the
 * Archive the site renders. Row 1 of each tab is the header; columns are
 * matched by header name, so they can be reordered (or extra columns added)
 * in the sheet without breaking anything.
 */
import type { Album, Archive, ChangeEntry, Hero, Project, Band, Mix, NewsPost, Read, Show, Song, Track, Picture, Thought, Went } from '../src/content/types';
import type { Grid } from './google.ts';

export const TABS = {
  songs: ['accession', 'slug', 'title', 'title_ja', 'date', 'description', 'description_ja', 'tags', 'image', 'image_source', 'image_source_url', 'image_file', 'audio', 'audio_file', 'notes', 'notes_ja', 'lyrics', 'band', 'admin_notes', 'published', 'added', 'updated'],
  mixes: ['accession', 'slug', 'title', 'title_ja', 'date', 'series', 'description', 'description_ja', 'tags', 'image', 'image_source', 'image_source_url', 'image_file', 'audio', 'audio_file', 'notes', 'notes_ja', 'admin_notes', 'published', 'added', 'updated'],
  albums: ['accession', 'slug', 'title', 'title_ja', 'date', 'format', 'band', 'role', 'description', 'description_ja', 'tags', 'image', 'image_source', 'image_source_url', 'image_file', 'audio', 'audio_file', 'link', 'notes', 'notes_ja', 'admin_notes', 'published', 'added', 'updated'], // records; optional
  tracks: ['mix', 'n', 'artist', 'title', 'time'], // a mix's or an album's tracklist (mix = its accession)
  news: ['accession', 'slug', 'title', 'title_ja', 'date', 'body', 'body_ja', 'tags', 'published', 'added', 'updated'],
  bands: ['accession', 'slug', 'title', 'title_ja', 'order', 'description', 'description_ja', 'url', 'years', 'published', 'added', 'updated'],
  reads: ['accession', 'title', 'url', 'note'],
  site: ['key', 'value'],
  shows: ['accession', 'date', 'city', 'venue', 'bands', 'event', 'setlist', 'notes', 'published', 'added', 'updated'], // optional
  went: ['accession', 'date', 'artists', 'venue', 'city', 'link', 'notes', 'published', 'added', 'updated'], // concerts gone to; optional
  images: ['accession', 'image', 'image_source', 'image_source_url', 'image_file', 'caption', 'caption_ja', 'published', 'added', 'updated'], // front-page backgrounds; optional
  thoughts: ['accession', 'text', 'text_ja', 'by', 'published', 'added', 'updated'], // lines for the front page, one at random; optional
  changelog: ['accession', 'date', 'text', 'text_ja', 'published', 'added', 'updated'], // what changed on the site, shown on /changelog; optional
  projects: ['accession', 'slug', 'title', 'title_ja', 'years', 'role', 'role_ja', 'summary', 'summary_ja', 'image', 'image_source', 'image_source_url', 'image_file', 'link', 'band', 'tags', 'body', 'body_ja', 'gallery', 'gallery_sources', 'order', 'published', 'added', 'updated'], // case studies; optional
  heroes: ['accession', 'name', 'name_ja', 'group', 'years', 'image', 'note', 'note_ja', 'credit', 'credit_url', 'order', 'published', 'added', 'updated'], // the Hero Wall; optional
  artists: ['artist', 'name_en', 'name_ja', 'blurb', 'blurb_ja', 'links', 'not_same', 'updated'], // notes on artists in the mixes; optional, added on first save
  series: ['name', 'blurb', 'blurb_ja', 'updated'], // what there is to say about each mix series; optional, added on first save
  tags: ['tag', 'ja'], // Japanese names for tags; optional, added by the admin on first save
  messages: ['id', 'received', 'name', 'email', 'topic', 'message', 'lang', 'page', 'status'], // the Contact form; private, created on the first message
} as const;

export type TabName = keyof typeof TABS;
export const TAB_NAMES = Object.keys(TABS) as TabName[];
/** Tabs a sheet may not have yet: read one by one, so a missing one doesn't break the rest. */
export const OPTIONAL_TABS: TabName[] = ['tags', 'shows', 'went', 'images', 'thoughts', 'albums', 'heroes', 'projects', 'artists', 'series', 'changelog'];
/** Tabs every sheet has. Messages are private and never go into the public archive. */
export const CORE_TABS = TAB_NAMES.filter((t) => !OPTIONAL_TABS.includes(t) && t !== 'messages');

type Row = Record<string, string>;

export function gridToRows(grid: Grid): Row[] {
  const [head, ...rows] = grid;
  if (!head) return [];
  return rows
    .filter((r) => r.some((c) => c !== ''))
    .map((r) => Object.fromEntries(head.map((h, i) => [String(h).trim(), r[i] ?? ''])));
}

export function rowsToGrid(tab: TabName, rows: Row[]): Grid {
  const cols = TABS[tab] as readonly string[];
  return [[...cols], ...rows.map((r) => cols.map((c) => r[c] ?? ''))];
}

const tags = (s: string) =>
  s
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
const isPublished = (r: Row) => !/^(false|no|0|draft)$/i.test((r.published ?? '').trim());
const nullable = (s: string) => (s ? s : null);
const byDateDesc = <T extends { date: string }>(a: T, b: T) => b.date.localeCompare(a.date);
/** News: newest day first, and within a day the one filed last (a timestamp, in whatever time zone it was written) */
const byPosted = <T extends { date: string; added: string | null }>(a: T, b: T) => byDateDesc(a, b) || (Date.parse(b.added ?? '') || 0) - (Date.parse(a.added ?? '') || 0);

/** Sheet tabs → Archive. Drafts (published = FALSE) are left out unless includeDrafts. */
/** A picture's credit (label and link), only the parts that are filled in */
const credit = (r: Row) => ({
  ...((r.image_source ?? '').trim() ? { image_source: r.image_source.trim() } : {}),
  ...((r.image_source_url ?? '').trim() ? { image_source_url: r.image_source_url.trim() } : {}),
});

/** A project's photo strip credits: {url: {label, url}} as JSON in one cell; only entries with something in them */
function galleryCredits(cell?: string): { gallery_credits?: Record<string, { label?: string; url?: string }> } {
  try {
    const raw = JSON.parse(cell || '{}') as Record<string, { label?: string; url?: string }>;
    const out: Record<string, { label?: string; url?: string }> = {};
    for (const [photo, c] of Object.entries(raw)) {
      const label = (c?.label ?? '').trim();
      const url = (c?.url ?? '').trim();
      if (label || url) out[photo] = { ...(label ? { label } : {}), ...(url ? { url } : {}) };
    }
    return Object.keys(out).length ? { gallery_credits: out } : {};
  } catch {
    return {};
  }
}

export function gridsToArchive(grids: Record<string, Grid>, includeDrafts = false): Archive {
  // Private notes go out only in the admin's copy (includeDrafts), never in the public archive
  const notes = (r: Row) =>
    includeDrafts
      ? Object.fromEntries((['admin_notes', 'image_file', 'audio_file'] as const).filter((k) => (r[k] ?? '').trim()).map((k) => [k, r[k].trim()]))
      : {};
  const pick = (tab: TabName) => gridToRows(grids[tab] ?? []).filter((r) => includeDrafts || !('published' in r) || isPublished(r));

  const tracksByMix = new Map<string, Track[]>();
  for (const r of gridToRows(grids.tracks ?? [])) {
    if (!tracksByMix.has(r.mix)) tracksByMix.set(r.mix, []);
    tracksByMix.get(r.mix)!.push({ n: Number(r.n) || 0, artist: r.artist, title: r.title, time: r.time });
  }
  for (const list of tracksByMix.values()) list.sort((a, b) => a.n - b.n);

  const songs: Song[] = pick('songs').map((r) => ({
    kind: 'song',
    accession: r.accession,
    slug: r.slug,
    title: r.title,
    title_ja: r.title_ja,
    date: r.date,
    description: r.description,
    description_ja: r.description_ja,
    tags: tags(r.tags),
    image: r.image,
    ...credit(r),
    ...notes(r),
    audio: r.audio,
    notes: r.notes,
    notes_ja: r.notes_ja,
    lyrics: r.lyrics,
    band: r.band,
    added: nullable(r.added),
    updated: nullable(r.updated),
  }));

  const mixes: Mix[] = pick('mixes').map((r) => ({
    kind: 'mix',
    accession: r.accession,
    slug: r.slug,
    title: r.title,
    title_ja: r.title_ja,
    date: r.date,
    series: (r.series ?? '').trim(),
    description: r.description,
    description_ja: r.description_ja,
    tags: tags(r.tags),
    image: r.image,
    ...credit(r),
    ...notes(r),
    audio: r.audio,
    notes: r.notes,
    notes_ja: r.notes_ja,
    tracks: tracksByMix.get(r.accession) ?? [],
    added: nullable(r.added),
    updated: nullable(r.updated),
  }));

  const albums: Album[] = pick('albums')
    .filter((r) => r.title)
    .map((r) => ({
      kind: 'album' as const,
      accession: r.accession,
      slug: r.slug,
      title: r.title,
      title_ja: r.title_ja ?? '',
      date: r.date ?? '',
      format: (r.format ?? '').trim().toUpperCase(),
      band: r.band ?? '',
      role: r.role ?? '',
      description: r.description ?? '',
      description_ja: r.description_ja ?? '',
      tags: tags(r.tags ?? ''),
      image: r.image ?? '',
      ...credit(r),
      ...notes(r),
      audio: r.audio ?? '',
      link: r.link ?? '',
      notes: r.notes ?? '',
      notes_ja: r.notes_ja ?? '',
      tracks: tracksByMix.get(r.accession) ?? [],
      added: nullable(r.added ?? ''),
      updated: nullable(r.updated ?? ''),
    }))
    .sort(byDateDesc);

  const news: NewsPost[] = pick('news').map((r) => ({
    kind: 'news',
    accession: r.accession,
    slug: r.slug,
    title: r.title,
    title_ja: r.title_ja,
    date: r.date,
    body: r.body,
    body_ja: r.body_ja,
    tags: tags(r.tags),
    added: nullable(r.added),
    updated: nullable(r.updated),
  }));

  const bands: Band[] = pick('bands')
    .map((r) => ({
      kind: 'band' as const,
      accession: r.accession,
      slug: r.slug,
      title: r.title,
      title_ja: r.title_ja,
      order: Number(r.order) || 99,
      description: r.description,
      description_ja: r.description_ja,
      url: r.url,
      years: r.years,
      added: nullable(r.added),
      updated: nullable(r.updated),
    }))
    .sort((a, b) => a.order - b.order);

  const reads: Read[] = gridToRows(grids.reads ?? []).map((r) => ({ kind: 'read', accession: r.accession, title: r.title, url: r.url, note: r.note }));

  const jsonList = (v: string | undefined) => {
    try {
      const x = JSON.parse(v || '[]');
      return Array.isArray(x) ? x : [];
    } catch {
      return [];
    }
  };
  const site = Object.fromEntries(gridToRows(grids.site ?? []).map((r) => [r.key, r.value]));
  let timeline: Archive['about']['timeline'] = [];
  try {
    timeline = JSON.parse(site.about_timeline || '[]');
  } catch {
    /* keep empty */
  }

  const shows: Show[] = pick('shows')
    .filter((r) => r.date)
    .map((r) => ({
      accession: r.accession,
      date: r.date.trim(),
      city: r.city,
      venue: r.venue,
      bands: (r.bands ?? '')
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean),
      event: r.event ?? '',
      setlist: r.setlist ?? '',
      notes: r.notes ?? '',
    }))
    .sort(byDateDesc);

  const went: Went[] = pick('went')
    .filter((r) => r.date)
    .map((r) => ({
      accession: r.accession,
      date: r.date.trim(),
      artists: (r.artists ?? '')
        .split(/\s+\/\s+/)
        .map((b) => b.trim())
        .filter(Boolean),
      venue: r.venue ?? '',
      city: r.city ?? '',
      link: r.link ?? '',
      notes: r.notes ?? '',
    }))
    .sort(byDateDesc);

  const images: Picture[] = pick('images')
    .filter((r) => r.image)
    .map((r) => ({ accession: r.accession, image: r.image.trim(), caption: r.caption ?? '', caption_ja: r.caption_ja ?? '', ...credit(r), ...notes(r) }));

  const thoughts: Thought[] = pick('thoughts')
    .filter((r) => (r.text ?? '').trim() || (r.text_ja ?? '').trim())
    .map((r) => ({ accession: r.accession, text: (r.text ?? '').trim(), text_ja: (r.text_ja ?? '').trim(), by: (r.by ?? '').trim() }));

  const changelog: ChangeEntry[] = pick('changelog')
    .filter((r) => (r.text ?? '').trim() || (r.text_ja ?? '').trim())
    .map((r) => ({ accession: r.accession, date: (r.date ?? '').trim(), text: (r.text ?? '').trim(), text_ja: (r.text_ja ?? '').trim() }))
    .sort((x, y) => y.date.localeCompare(x.date) || y.accession.localeCompare(x.accession));

  const heroes: Hero[] = pick('heroes')
    .filter((r) => (r.name ?? '').trim())
    .map((r, i) => ({
      accession: r.accession,
      name: r.name.trim(),
      name_ja: (r.name_ja ?? '').trim(),
      group: (r.group ?? '').trim().toLowerCase(),
      years: (r.years ?? '').trim(),
      image: (r.image ?? '').trim(),
      note: r.note ?? '',
      note_ja: r.note_ja ?? '',
      credit: (r.credit ?? '').trim(),
      credit_url: (r.credit_url ?? '').trim(),
      order: (r.order ?? '').trim() !== '' && Number.isFinite(Number(r.order)) ? Number(r.order) : 1000 + i, // 0 and negatives are real places
    }))
    .sort((a, b) => a.order - b.order);

  const projects: Project[] = pick('projects')
    .filter((r) => (r.title ?? '').trim())
    .map((r, i) => ({
      accession: r.accession,
      slug: r.slug,
      title: r.title.trim(),
      title_ja: (r.title_ja ?? '').trim(),
      years: (r.years ?? '').trim(),
      role: (r.role ?? '').trim(),
      role_ja: (r.role_ja ?? '').trim(),
      summary: r.summary ?? '',
      summary_ja: r.summary_ja ?? '',
      image: (r.image ?? '').trim(),
      ...credit(r),
      ...notes(r),
      link: (r.link ?? '').trim(),
      band: (r.band ?? '').trim(),
      tags: tags(r.tags ?? ''),
      body: r.body ?? '',
      body_ja: r.body_ja ?? '',
      gallery: (r.gallery ?? '').split(/\s+/).filter((u) => /^https?:\/\//.test(u)),
      ...galleryCredits(r.gallery_sources),
      order: (r.order ?? '').trim() !== '' && Number.isFinite(Number(r.order)) ? Number(r.order) : 1000 + i,
      added: nullable(r.added ?? ''),
      updated: nullable(r.updated ?? ''),
    }))
    .sort((a, b) => a.order - b.order);

  const tags_ja = Object.fromEntries(
    gridToRows(grids.tags ?? [])
      .filter((r) => r.tag && r.ja)
      .map((r) => [r.tag.trim().toLowerCase(), r.ja.trim()]),
  );

  return {
    generated: new Date().toISOString(),
    source: 'sheet',
    tags_ja,
    series: gridToRows(grids.series ?? [])
      .filter((r) => r.name)
      .map((r) => ({ name: r.name, blurb: r.blurb ?? '', blurb_ja: r.blurb_ja ?? '' })),
    artists: gridToRows(grids.artists ?? [])
      .filter((r) => r.artist)
      .map((r) => ({
        artist: r.artist,
        name_en: r.name_en ?? '',
        name_ja: r.name_ja ?? '',
        blurb: r.blurb ?? '',
        blurb_ja: r.blurb_ja ?? '',
        links: (r.links ?? '').split(/\s+/).filter((u) => /^https?:\/\//i.test(u)),
        not_same: (r.not_same ?? '').split('|').map((x) => x.trim()).filter(Boolean),
      })),
    site: {
      epigraph: site.epigraph ?? '',
      epigraph_by: site.epigraph_by ?? '',
      contact_form: site.contact_form ?? '',
      instagram: site.instagram ?? '',
      front_links: jsonList(site.front_links),
      front_bg: (['photos', 'mixes', 'both'] as const).find((x) => x === site.front_bg),
      share_image: site.share_image ?? '',
      repeats_blurb: site.repeats_blurb ?? '',
      repeats_blurb_ja: site.repeats_blurb_ja ?? '',
    },
    about: { timeline, bio: site.about_bio ?? '', bio_ja: site.about_bio_ja ?? '', image: site.about_image ?? '', ...credit({ image_source: site.about_image_source ?? '', image_source_url: site.about_image_source_url ?? '' }), ...(includeDrafts && (site.about_image_file ?? '').trim() ? { image_file: site.about_image_file.trim() } : {}), now: site.about_now ?? '', now_ja: site.about_now_ja ?? '', now_date: site.about_now_date ?? '' },
    news: news.sort(byPosted),
    songs: songs.sort(byDateDesc),
    mixes: mixes.sort(byDateDesc),
    albums,
    bands,
    reads,
    shows,
    went,
    images,
    thoughts,
    changelog,
    heroes,
    projects,
  };
}

/** Archive → sheet tabs (used once, to seed the sheet from seed.json). */
export function archiveToGrids(a: Archive): Record<Exclude<TabName, 'messages' | 'shows' | 'went' | 'images' | 'thoughts' | 'albums' | 'heroes' | 'projects' | 'artists' | 'series' | 'changelog'>, Grid> {
  const j = (t: string[]) => t.join(', ');
  return {
    songs: rowsToGrid(
      'songs',
      a.songs.map((s) => ({ ...s, tags: j(s.tags), published: 'TRUE', added: s.added ?? '', updated: s.updated ?? '' })),
    ),
    mixes: rowsToGrid(
      'mixes',
      a.mixes.map(({ tracks: _t, ...m }) => ({ ...m, tags: j(m.tags), published: 'TRUE', added: m.added ?? '', updated: m.updated ?? '' })),
    ),
    tracks: rowsToGrid(
      'tracks',
      a.mixes.flatMap((m) => m.tracks.map((t) => ({ mix: m.accession, n: String(t.n), artist: t.artist, title: t.title, time: t.time }))),
    ),
    news: rowsToGrid(
      'news',
      a.news.map((n) => ({ ...n, tags: j(n.tags), published: 'TRUE', added: n.added ?? '', updated: n.updated ?? '' })),
    ),
    bands: rowsToGrid(
      'bands',
      a.bands.map((b) => ({ ...b, order: String(b.order), published: 'TRUE', added: b.added ?? '', updated: b.updated ?? '' })),
    ),
    reads: rowsToGrid('reads', a.reads.map((r) => ({ ...r }))),
    tags: rowsToGrid('tags', Object.entries(a.tags_ja ?? {}).map(([tag, ja]) => ({ tag, ja }))),
    site: rowsToGrid('site', [
      { key: 'epigraph', value: a.site.epigraph },
      { key: 'epigraph_by', value: a.site.epigraph_by },
      { key: 'contact_form', value: a.site.contact_form },
      { key: 'instagram', value: a.site.instagram },
      { key: 'about_bio', value: a.about.bio },
      { key: 'about_bio_ja', value: a.about.bio_ja },
      { key: 'about_image', value: a.about.image },
      { key: 'about_timeline', value: JSON.stringify(a.about.timeline) },
      { key: 'about_now', value: a.about.now ?? '' },
      { key: 'about_now_ja', value: a.about.now_ja ?? '' },
      { key: 'about_now_date', value: a.about.now_date ?? '' },
    ]),
  };
}

/** Undated first (oldest stuff, mostly), then by date; ties keep their current order. */
const byDateThenNumber = (a: Row, b: Row) => {
  const da = (a.date ?? '').trim(), db = (b.date ?? '').trim();
  if (!da !== !db) return da ? 1 : -1;
  const num = (r: Row) => Number(/-(\d+)$/.exec(r.accession ?? '')?.[1] ?? 1e9);
  return da.localeCompare(db) || num(a) - num(b);
};

/**
 * Number a tab's entries by date: PREFIX-001 is the oldest, the newest has the highest number.
 * Sorts and renumbers rows in place; returns old → new for every number that changed.
 */
export function renumberByDate(rows: Row[], prefix: string): Map<string, string> {
  rows.sort(byDateThenNumber);
  const changed = new Map<string, string>();
  rows.forEach((r, i) => {
    const next = `${prefix}-${String(i + 1).padStart(3, '0')}`;
    if (r.accession !== next) changed.set(r.accession, next);
    r.accession = next;
  });
  return changed;
}

/** True when the numbers already follow the dates. */
export function numberedByDate(rows: { accession: string; date: string }[]): boolean {
  const sorted = [...rows].sort((a, b) => byDateThenNumber(a as Row, b as Row));
  return sorted.every((r, i) => Number(/-(\d+)$/.exec(r.accession)?.[1]) === i + 1);
}
