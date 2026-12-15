import type { Archive, Lang } from './types';
import { STRINGS } from '../i18n/strings';
import { allArtists, artistName, artistNames, artistPath } from './artists';
import { allTags, pathOf, showTime, tagName, tagPath } from './util';

export interface Hit {
  kind: 'song' | 'mix' | 'album' | 'band' | 'news' | 'read' | 'track' | 'tag' | 'page' | 'action';
  title: string;
  sub: string; // context line (matched snippet, artist, etc.)
  href: string; // language-less path, or absolute URL for reads
  accession?: string;
  date?: string;
  score: number;
  at?: number; // seconds into a mix, for tracklist hits
  action?: string; // for 'action' hits: what to run instead of navigating
}

export interface Doc {
  kind: Hit['kind'];
  title: string;
  href: string;
  accession?: string;
  date?: string;
  fields: { text: string; weight: number }[];
  sub?: string;
  at?: number;
  action?: string;
  /** Names that count as an exact hit besides the title (a tracklist row's song title) */
  names?: string[];
}

/** Lowercase, strip accents, fold full-width → half-width so "Étoile" ≈ "etoile" and "ＡＢＣ" ≈ "abc". */
const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function buildIndex(a: Archive, lang: Lang): Doc[] {
  const docs: Doc[] = [];
  const tagText = (tags: string[]) => tags.map((t) => `${t} ${a.tags_ja?.[t] ?? ''}`).join(' ');
  const both = (en: string, ja: string) => (lang === 'ja' ? `${ja} ${en}` : `${en} ${ja}`);
  for (const s of a.songs)
    docs.push({
      kind: 'song',
      title: (lang === 'ja' && s.title_ja) || s.title,
      href: pathOf(s),
      accession: s.accession,
      date: s.date,
      fields: [
        { text: both(s.title, s.title_ja), weight: 10 },
        { text: tagText(s.tags) + ' ' + s.accession, weight: 5 },
        { text: both(s.description, s.description_ja), weight: 3 },
        { text: s.lyrics, weight: 2 },
        { text: both(s.notes, s.notes_ja), weight: 1 },
      ],
    });
  for (const m of a.mixes) {
    docs.push({
      kind: 'mix',
      title: (lang === 'ja' && m.title_ja) || m.title,
      href: pathOf(m),
      accession: m.accession,
      date: m.date,
      fields: [
        { text: both(m.title, m.title_ja), weight: 10 },
        { text: m.series ?? '', weight: 5 }, // a mix is found by its series too
        { text: tagText(m.tags) + ' ' + m.accession, weight: 5 },
        { text: both(m.description, m.description_ja), weight: 3 },
        { text: both(m.notes, m.notes_ja), weight: 1 },
      ],
    });
    for (const t of m.tracks)
      docs.push({
        kind: 'track',
        title: `${t.artist} — ${t.title}`,
        sub: `${m.title} · ${showTime(t.time)}`,
        href: pathOf(m) + `#t${t.n}`,
        accession: m.accession,
        date: m.date,
        fields: [{ text: `${artistNames(a, t.artist)} ${t.title}`, weight: 6 }],
        names: [t.title],
      });
  }
  // Each mix series: its mixes, filtered
  const series = new Map<string, number>();
  for (const m of a.mixes) if (m.series) series.set(m.series, (series.get(m.series) ?? 0) + 1);
  for (const [name, n] of series)
    docs.push({
      kind: 'page',
      title: name,
      sub: `${STRINGS[lang].series} · ${n} ${STRINGS[lang].entries}`,
      href: `/mixes?series=${encodeURIComponent(name)}`,
      fields: [{ text: `${name} ${STRINGS.en.series} ${STRINGS.ja.series}`, weight: 10 }],
    });
  // Each artist in the mixes has a page
  for (const x of allArtists(a.mixes).values())
    docs.push({
      kind: 'page',
      title: artistName(a, x.name, lang),
      sub: `${STRINGS[lang].artist} · ${x.count} ${STRINGS[lang].tracks}`,
      href: artistPath(x.name),
      fields: [{ text: artistNames(a, x.name), weight: 9 }],
    });
  for (const al of a.albums ?? []) {
    docs.push({
      kind: 'album',
      title: (lang === 'ja' && al.title_ja) || al.title,
      href: pathOf(al),
      accession: al.accession,
      date: al.date,
      fields: [
        { text: both(al.title, al.title_ja), weight: 10 },
        { text: tagText(al.tags) + ' ' + al.accession + ' ' + al.band, weight: 5 },
        { text: both(al.description, al.description_ja) + ' ' + al.role, weight: 3 },
        { text: both(al.notes, al.notes_ja), weight: 1 },
      ],
    });
    for (const t of al.tracks)
      docs.push({
        kind: 'track',
        title: t.artist ? `${t.artist} — ${t.title}` : t.title,
        sub: `${al.title}${t.time ? ` · ${showTime(t.time)}` : ''}`,
        href: pathOf(al) + `#t${t.n}`,
        accession: al.accession,
        date: al.date,
        fields: [{ text: `${t.artist} ${t.title}`, weight: 6 }],
        names: [t.title],
      });
  }
  for (const h of a.heroes ?? [])
    docs.push({
      kind: 'page',
      title: (lang === 'ja' && h.name_ja) || h.name,
      sub: STRINGS[lang].heroWall,
      href: `/heroes?h=${h.accession}`,
      accession: h.accession,
      fields: [
        { text: `${h.name} ${h.name_ja}`, weight: 8 },
        { text: both(h.note, h.note_ja), weight: 1 },
      ],
    });
  for (const p of a.projects ?? [])
    docs.push({
      kind: 'page',
      title: (lang === 'ja' && p.title_ja) || p.title,
      sub: [STRINGS[lang].projects, p.years].filter(Boolean).join(' · '),
      href: `/projects/${p.slug}`,
      accession: p.accession,
      fields: [
        { text: `${p.title} ${p.title_ja}`, weight: 10 },
        { text: `${p.role} ${p.role_ja} ${p.tags.join(' ')}`, weight: 3 },
        { text: both(p.summary, p.summary_ja), weight: 2 },
        { text: both(p.body, p.body_ja), weight: 1 },
      ],
    });
  for (const b of a.bands)
    docs.push({
      kind: 'band',
      title: b.title,
      href: pathOf(b),
      accession: b.accession,
      fields: [
        { text: both(b.title, b.title_ja), weight: 10 },
        { text: both(b.description, b.description_ja), weight: 2 },
      ],
    });
  for (const n of a.news)
    docs.push({
      kind: 'news',
      title: (lang === 'ja' && n.title_ja) || n.title,
      href: pathOf(n),
      accession: n.accession,
      date: n.date,
      fields: [
        { text: both(n.title, n.title_ja) + ' ' + n.date, weight: 8 },
        { text: tagText(n.tags), weight: 5 },
        { text: both(n.body, n.body_ja), weight: 2 },
      ],
    });
  for (const r of a.reads)
    docs.push({ kind: 'read', title: r.title, href: r.url, accession: r.accession, fields: [{ text: `${r.title} ${r.note}`, weight: 6 }] });
  for (const [tag, n] of allTags(a))
    docs.push({
      kind: 'tag',
      title: tagName(a, tag, lang),
      sub: `${n} ${STRINGS[lang].entries}`,
      href: tagPath(tag),
      fields: [{ text: `${tag} ${a.tags_ja?.[tag] ?? ''}`, weight: 10 }],
    });
  return docs;
}

/** The site's own pages (sidebar sections), matched in both languages. */
const PAGES: [path: string, key: keyof typeof STRINGS.en, extra: string][] = [
  ['/start', 'startHere', 'begin new welcome intro tour guide radio はじめに'],
  ['/now', 'latest', 'home latest now new recent'],
  ['/', 'siteTitle', 'home top front'],
  ['/news', 'news', 'notes blog'],
  ['/songs', 'songs', 'music'],
  ['/albums', 'albums', 'records releases discography lp ep cd'],
  ['/repeats', 'repeats', 'why do i like this song so much favourites again twice'],
  ['/mixes', 'mixes', 'dj radio'],
  ['/bands', 'bands', ''],
  ['/reads', 'reads', 'links reading'],
  ['/life-experiments', 'lifeExperiments', 'experiments no haircuts'],
  ['/heroes', 'heroWall', 'heroes teachers inspiration'],
  ['/projects', 'projects', 'work case studies festival website made'],
  ['/plays', 'mostPlayed', 'popular plays charts top least played stats listens'],
  ['/tags', 'tags', ''],
  ['/catalog', 'catalogue', 'catalog index all everything'],
  ['/years', 'years', 'archive'],
  ['/about', 'about', 'bio profile now currently these days いま'],
  ['/contact', 'contact', 'email'],
];
export function pageDocs(lang: Lang): Doc[] {
  return PAGES.map(([path, key, extra]) => ({
    kind: 'page' as const,
    title: STRINGS[lang][key] as string,
    href: path,
    fields: [{ text: `${STRINGS[lang][key]} ${STRINGS[lang === 'ja' ? 'en' : 'ja'][key]} ${extra}`, weight: 10 }],
  }));
}

/** Things to do rather than places to go (theme, language, shuffle). */
export function actionDocs(actions: { id: string; title: string; sub?: string; keywords: string }[]): Doc[] {
  return actions.map((x) => ({ kind: 'action' as const, title: x.title, sub: x.sub, href: '', action: x.id, fields: [{ text: `${x.title} ${x.keywords}`, weight: 10 }] }));
}

function snippet(text: string, q: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const i = norm(flat).indexOf(q);
  if (i < 0) return '';
  const start = Math.max(0, i - 30);
  return (start > 0 ? '…' : '') + flat.slice(start, i + q.length + 50) + (i + q.length + 50 < flat.length ? '…' : '');
}

/** Where `t` starts a word in `hay` (Japanese and other scripts without spaces: anywhere) */
const atWordStart = (hay: string, t: string) => {
  for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + 1)) if (i === 0 || !/[a-z0-9]/.test(hay[i - 1]) || !/[a-z0-9]/.test(t[0])) return true;
  return false;
};
const squash = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Every term must match somewhere. Score by field weight: a term that starts a word counts in full,
 * one found only inside a word ("our" in "hour") counts half. The whole query as a phrase, a title
 * that starts with it and, most of all, a title (or song title) that is exactly it, rank higher.
 */
export function search(docs: Doc[], query: string, limit = 40): Hit[] {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const phrase = squash(query);
  const hits: Hit[] = [];
  for (const d of docs) {
    let score = 0;
    let sub = d.sub ?? '';
    let ok = true;
    for (const t of terms) {
      let best = 0;
      for (const f of d.fields) {
        const hay = norm(f.text);
        if (hay.includes(t)) {
          best = Math.max(best, atWordStart(hay, t) ? f.weight : f.weight / 2);
          if (!sub && f.weight <= 3) sub = snippet(f.text, t);
        }
      }
      if (!best) {
        ok = false;
        break;
      }
      score += best;
    }
    if (!ok) continue;
    if (norm(d.title).startsWith(terms[0])) score += 4;
    if (d.kind === 'track') score -= 1; // full entries outrank tracklist rows
    if (terms.length > 1 && d.fields.some((f) => f.weight >= 5 && atWordStart(squash(f.text), phrase))) score += 5; // the words together, in order
    if ([d.title, ...(d.names ?? [])].some((x) => squash(x) === phrase)) score += 10; // exact name wins
    hits.push({ kind: d.kind, title: d.title, sub, href: d.href, accession: d.accession, date: d.date, score, at: d.at, action: d.action });
  }
  return hits.sort((a, b) => b.score - a.score || (b.date ?? '').localeCompare(a.date ?? '')).slice(0, limit);
}
