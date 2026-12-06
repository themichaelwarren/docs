#!/usr/bin/env node
/**
 * One-off migration: reads the old Jekyll site straight from the `gh-pages`
 * branch (via git, so this branch doesn't need the old files) and writes
 * src/data/seed.json — the archive the new site falls back to before the
 * Google Sheet is connected. The same rows are what get pasted into the Sheet.
 *
 *   node scripts/migrate-jekyll.mjs [ref]     (ref defaults to gh-pages)
 *
 * "added" / "updated" come from git history: the commit that first added the
 * file and the last commit that touched it.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const REF = process.argv[2] || 'jekyll-final';
// Media lives in the R2 bucket `themichaelwarren-media`, served at MEDIA.
// Keys mirror the old site's /assets/ paths without the prefix
// (/assets/mixes/DAVEY.mp3 → mixes/DAVEY.mp3). Audio that was only on
// Dropbox was copied in as <kind>/<date>-<slug>.mp3.
const MEDIA = process.env.MEDIA_BASE || 'https://media.themichaelwarren.com';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const show = (path) => git('show', `${REF}:${path}`);
const ls = (dir) => git('ls-tree', '--name-only', `${REF}`, `${dir}/`).split('\n').filter((f) => f.endsWith('.md'));
const added = (path) => git('log', REF, '--diff-filter=A', '--format=%cI', '--', path).trim().split('\n').pop() || null;
const updated = (path) => git('log', REF, '-1', '--format=%cI', '--', path).trim() || null;

function frontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
    data[kv[1]] = v;
  }
  return { data, body: m[2] };
}

/** Old site-relative media → absolute URL on the old site (until moved to R2). */
function media(p, dropboxKey) {
  if (!p || p.endsWith('/#') || p === '#') return '';
  if (/dropbox\.com/.test(p) && dropboxKey) return `${MEDIA}/${dropboxKey}`;
  if (/^https?:\/\//.test(p)) return p;
  return MEDIA + '/' + p.replace(/^\/assets\//, '').split('/').map(encodeURIComponent).join('/');
}

/** Kramdown/Liquid leftovers → plain markdown, old URLs → new routes. */
function cleanMd(md) {
  return md
    .replace(/\{:\s*target="_blank"\s*\}/g, '')
    .replace(/\{:[^}]*\}/g, '')
    .replace(/\]\(\/(songs|mixes)\/\d{4}(?:-\d{2}-\d{2})?-([^).]+)(?:\.html)?\)/g, (_, kind, slug) => `](/${kind}/${slug.toLowerCase()})`)
    .trim();
}

const slugOf = (file) => file.split('/').pop().replace(/\.md$/, '').replace(/^\d{4}(-\d{2}-\d{2})?-/, '').toLowerCase();
const tagsOf = (t) => (Array.isArray(t) ? t : []).map((s) => String(s).toLowerCase()).filter((s) => !/^\d{4}$/.test(s));
const uniq = (a) => [...new Set(a)];
const pad = (n) => String(n).padStart(3, '0');

function accession(items, prefix) {
  [...items].sort((a, b) => (a.date + a.slug).localeCompare(b.date + b.slug)).forEach((it, i) => (it.accession = `${prefix}-${pad(i + 1)}`));
}

// ---------- Mixes ----------
function parseTracks(body) {
  const rows = body.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
  return rows.map((l) => {
    const [n, artist, title, time] = l.split('|').slice(1, -1).map((s) => s.trim());
    return { n: Number(n), artist, title, time: time || '' };
  });
}

const mixes = ls('mixes').map((file) => {
  const { data, body } = frontmatter(show(file));
  const tracks = parseTracks(body);
  const notes = body
    .split('\n')
    .filter((l) => !l.startsWith('|') && !/^\s*(\{%|!\[|## \{\{|>\s*\{\{|\{\{)/.test(l))
    .join('\n');
  return {
    kind: 'mix',
    slug: slugOf(file),
    title: data.title,
    title_ja: '',
    date: String(data.date || '').slice(0, 10),
    description: data.description || '',
    description_ja: '',
    tags: uniq(tagsOf(data.tags)),
    image: media(data.image),
    audio: media(data.audio, `mixes/${String(data.date).slice(0, 10)}-${slugOf(file)}.mp3`),
    notes: cleanMd(notes),
    notes_ja: '',
    tracks,
    added: added(file),
    updated: updated(file),
    legacy_path: '/' + file.replace(/\.md$/, ''),
  };
});
accession(mixes, 'MIX');

// ---------- Songs ----------
const songs = ls('songs').map((file) => {
  const { data, body } = frontmatter(show(file));
  const lyrics = (body.match(/```\n?([\s\S]*?)```/) || [])[1]?.trim() || '';
  const rest = body.replace(/```[\s\S]*?```/, '');
  const notes = rest
    .split('\n')
    .filter((l) => !/^\s*(\{%|!\[|## \{\{|\*\{\{|\{\{)/.test(l))
    .map((l) => l.replace(/^>\s?/, ''))
    .join('\n');
  return {
    kind: 'song',
    slug: slugOf(file),
    title: data.title,
    title_ja: '',
    date: String(data.date || '').slice(0, 10),
    description: data.description || '',
    description_ja: '',
    tags: uniq(tagsOf(data.tags)),
    image: media(data.image),
    audio: media(data.audio, `songs/${String(data.date).slice(0, 10)}-${slugOf(file)}.mp3`),
    notes: cleanMd(notes),
    notes_ja: '',
    lyrics,
    band: '',
    added: added(file),
    updated: updated(file),
    legacy_path: '/' + file.replace(/\.md$/, ''),
  };
});
accession(songs, 'SONG');

// ---------- Bands ----------
const bands = ls('bands').map((file) => {
  const { data, body } = frontmatter(show(file));
  const blurb = (body.match(/^>(.*)$/m) || [])[1]?.trim() || '';
  const link = body.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)\{:target/);
  return {
    kind: 'band',
    slug: slugOf(file),
    title: data.title,
    title_ja: '',
    order: Number(data.nav_order) || 99,
    description: cleanMd(blurb),
    description_ja: '',
    url: link ? link[2] : '',
    years: (blurb.match(/(\d{4})[–-](\d{4})/) || []).slice(1, 3).join('–'),
    added: added(file),
    updated: updated(file),
  };
});
bands.sort((a, b) => a.order - b.order);
accession(bands.map((b, i) => ({ ...b, date: String(b.order).padStart(3, '0') })), 'BAND');
bands.forEach((b, i) => (b.accession = `BAND-${pad(i + 1)}`));

// ---------- News (from the old "Now" page) ----------
const indexSrc = frontmatter(show('index.md')).body;
const epigraph = (indexSrc.match(/((?:^>.*\n?)+)/m) || [])[1] || '';
const news = [];
const parts = indexSrc.split(/^### (\d{4}-\d{2}-\d{2})\s*$/m);
for (let i = 1; i < parts.length; i += 2) {
  const date = parts[i];
  const body = cleanMd(parts[i + 1]);
  const firstLine = body.split('\n').find((l) => l.trim()) || '';
  const title = firstLine.startsWith('+') ? '' : firstLine.trim();
  news.push({
    kind: 'news',
    slug: date,
    title: title || `Notes — ${date}`,
    title_ja: '',
    date,
    body: title ? body.slice(body.indexOf(firstLine) + firstLine.length).trim() : body,
    body_ja: '',
    tags: [],
    added: `${date}T12:00:00+09:00`,
    updated: `${date}T12:00:00+09:00`,
  });
}
accession(news, 'NEWS');

// ---------- Reads ----------
const reads = frontmatter(show('articles.md'))
  .body.split('\n')
  .map((l) => l.match(/\[([^\]]+)\]\(([^)]+)\)/))
  .filter(Boolean)
  .map((m, i) => ({ kind: 'read', title: m[1].trim(), url: m[2], note: '', accession: `READ-${pad(i + 1)}` }));

// ---------- About ----------
const aboutRaw = frontmatter(show('about.md')).body;
const isJa = (p) => /[぀-ヿ一-鿿]{20,}/.test(p);
const aboutParas = aboutRaw
  .split(/\n---\n|\n\s*\n/)
  .map((s) => s.trim())
  .filter((p) => p && !p.startsWith('<img') && !p.startsWith('My name') && !p.startsWith('`'));
const aboutJa = aboutParas.filter(isJa).join('\n\n');
const aboutEn = aboutParas.filter((p) => !isJa(p));
const about = {
  timeline: (aboutRaw.match(/^`[^`]+`.*$/gm) || []).map((l) => {
    const m = l.match(/^`([^`]+)`\s*(.*)$/);
    return { years: m[1], place: m[2].replace(/　/g, '').trim() };
  }),
  bio: cleanMd(aboutEn.join('\n\n')),
  bio_ja: cleanMd(aboutJa),
  image: media('/assets/images/mw-coffee.jpeg'),
};

const seed = {
  generated: new Date().toISOString(),
  source: `git:${REF}`,
  site: {
    epigraph: epigraph.replace(/^>\s?/gm, '').replace(/_/g, '').replace(/[“”"]/g, '').replace(/\n{2,}/g, '\n').trim(),
    epigraph_by: 'Annie Dillard',
    contact_form: 'https://tally.so/embed/mKY1zk?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1',
    instagram: 'https://instagram.com/themichaelwarren',
  },
  about,
  news: news.sort((a, b) => b.date.localeCompare(a.date)),
  songs: songs.sort((a, b) => b.date.localeCompare(a.date)),
  mixes: mixes.sort((a, b) => b.date.localeCompare(a.date)),
  bands,
  reads,
};

writeFileSync(new URL('../src/data/seed.json', import.meta.url), JSON.stringify(seed, null, 2) + '\n');
console.log(`seed.json: ${news.length} news, ${songs.length} songs, ${mixes.length} mixes (${mixes.reduce((n, m) => n + m.tracks.length, 0)} tracks), ${bands.length} bands, ${reads.length} reads`);
