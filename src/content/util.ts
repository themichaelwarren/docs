import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { Archive, Entry, Lang, Track } from './types';

marked.setOptions({ gfm: true, breaks: true }); // a single return is a line break, as typed in the admin

let mdLang: Lang = 'en';
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// An image with a title is credited: ![alt](url "label | https://link"), the link optional.
// It shows as a small muted "Source: label" (出典: on the Japanese site) under the picture.
marked.use({
  renderer: {
    image({ href, title, text }) {
      const img = `<img src="${esc(href)}" alt="${esc(text)}" loading="lazy">`;
      const [label = '', link = ''] = (title ?? '').split('|').map((x) => x.trim());
      const url = /^https?:\/\//i.test(link) ? link : /^https?:\/\//i.test(label) ? label : '';
      let name = /^https?:\/\//i.test(label) ? '' : label;
      if (!name && url) name = new URL(url).hostname.replace(/^www\./, '');
      if (!name) return img;
      const who = url ? `<a href="${esc(url)}">${esc(name)}</a>` : esc(name);
      return `<span class="md-fig">${img}<span class="img-source">${mdLang === 'ja' ? '出典' : 'Source'}: ${who}</span></span>`;
    },
  },
});

/** Markdown → sanitised HTML. Internal links get the current language prefix. */
export function renderMd(md: string, lang: Lang): string {
  if (!md) return '';
  mdLang = lang;
  const html = marked.parse(md, { async: false }) as string;
  const clean = DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
  return clean
    .replace(/href="\/(?!en\/|ja\/)([^"]*)"/g, `href="/${lang}/$1"`)
    .replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
}

const JST = 'Asia/Tokyo';

/** "2024-10-29 21:10" in JST — the archive's clock. */
export function stamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(+d)) return '—';
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: JST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}`;
}

export const day = (iso: string | null | undefined) => (iso ? stamp(iso).slice(0, 10) : '—');
export const yearOf = (date: string) => date?.slice(0, 4) || '—';

/** "1:02:03" / "12:34" → seconds */
export function toSeconds(t: string): number {
  const parts = t.split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** One file of an entry's audio, placed on the entry's timeline (seconds). */
export interface AudioPart {
  src: string;
  start: number;
  end?: number;
}

/**
 * An entry's audio files. Usually the cell is one URL. A mix too long for one file lists its
 * files one per line, each with where it starts in the mix, and may end with a line holding
 * just the mix's total length:
 *   0:00:00 https://…/500-01.m4a
 *   3:24:17 https://…/500-02.m4a
 *   34:52:10
 * Track times in the tracklist count from the start of the whole mix.
 */
export function audioParts(audio: string | undefined): AudioPart[] {
  const lines = (audio ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1 && !/\s/.test(lines[0])) return [{ src: lines[0], start: 0 }];
  const parts: AudioPart[] = [];
  let total: number | undefined;
  for (const l of lines) {
    const m = /^(\d+(?::\d{1,2}){1,2})(?:\s+(\S+))?$/.exec(l);
    if (!m) continue;
    if (m[2]) parts.push({ src: m[2], start: toSeconds(m[1]) });
    else total = toSeconds(m[1]);
  }
  parts.sort((a, b) => a.start - b.start);
  parts.forEach((p, i) => (p.end = parts[i + 1]?.start ?? total));
  return parts;
}

/** The part playing at `t` seconds into the entry. */
export const partAt = (parts: AudioPart[], t: number) => parts.filter((p) => p.start <= t + 0.001).pop() ?? parts[0];

export function fmtTime(s: number): string {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export function groupByYear<T extends { date: string }>(items: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const y = yearOf(it.date);
    if (!map.has(y)) map.set(y, []);
    map.get(y)!.push(it);
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

export const pathOf = (e: Entry): string =>
  e.kind === 'song' ? `/songs/${e.slug}` : e.kind === 'mix' ? `/mixes/${e.slug}` : e.kind === 'album' ? `/albums/${e.slug}` : e.kind === 'band' ? `/bands/${e.slug}` : `/news/${e.slug}`;

/** Everything with a record line, newest-filed first. */
export function allEntries(a: Archive): Entry[] {
  return [...a.news, ...a.songs, ...a.mixes, ...(a.albums ?? []), ...a.bands].sort((x, y) => (y.added ?? '').localeCompare(x.added ?? ''));
}

/** Tag that marks the Start here picks. It's a flag, not a topic, so it stays out of tag lists. */
export const START_TAG = 'start-here';
export const shownTags = (tags: string[]) => tags.filter((t) => t !== START_TAG);

export function allTags(a: Archive): [string, number][] {
  const counts = new Map<string, number>();
  for (const e of [...a.songs, ...a.mixes, ...(a.albums ?? []), ...a.news]) for (const t of shownTags(e.tags)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
}

export const tagPath = (t: string) => `/tags/${encodeURIComponent(t)}`;

/** A tag's display name: its Japanese name on the Japanese site when one is set. Links keep the English tag. */
export const tagName = (a: Archive, tag: string, lang: Lang) => (lang === 'ja' && a.tags_ja?.[tag]) || tag;

/** Thumbnail sizes kept next to every image in the media bucket. */
export const THUMB_SIZES = [480, 1200] as const;
const MEDIA = 'https://media.themichaelwarren.com/';

/** R2 key of an image's thumbnail: thumbs/<w>/<original key, extension → .jpg>. */
export function thumbKey(key: string, w: number) {
  return `thumbs/${w}/${key.replace(/\.[^./]+$/, '')}.jpg`;
}

/** Thumbnail URL for a media-bucket image; other URLs pass through. */
export function thumb(url: string, w: (typeof THUMB_SIZES)[number]) {
  if (!url?.startsWith(MEDIA) || url.startsWith(MEDIA + 'thumbs/')) return url;
  const key = decodeURIComponent(url.slice(MEDIA.length));
  return MEDIA + thumbKey(key, w).split('/').map(encodeURIComponent).join('/');
}

/** A real timestamp (m:ss or h:mm:ss), not a placeholder like "—:—". */
/** A real track time: "m:ss", "h:mm:ss", optionally with tenths ("12:34.7"). */
export const isTime = (s: string | undefined) => !!s && /^\d{1,2}(:\d{2}){1,2}(\.\d)?$/.test(s.trim());

/** Seconds → a track time to the nearest tenth: "12:34" or "12:34.7". */
export function fmtMark(s: number): string {
  const tenths = Math.round(Math.max(0, s) * 10);
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  return fmtTime(whole) + (frac ? `.${frac}` : '');
}

/** A track time for display: whole seconds ("12:34.5" shows as 12:34). */
export const showTime = (t: string) => t.replace(/\.\d+$/, '');

/** A shuffled copy (Fisher–Yates). */
export const shuffled = <T,>(xs: T[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * A tracklist with times as start points in the audio, as the player wants them. A mix's times already are;
 * an album's are each song's length, so its start points add up the lengths before it (and stop at the first
 * song without one).
 */
export function timedTracks(e: { kind: string; tracks: Track[] }): Track[] {
  if (e.kind !== 'album') return e.tracks;
  let at = 0;
  let known = true;
  return e.tracks.map((t) => {
    const start = known ? fmtMark(at) : '';
    if (isTime(t.time)) at += toSeconds(t.time);
    else known = false;
    return { ...t, time: start };
  });
}

/** Where "chip in" goes */
export const SUPPORT_URL = 'https://ko-fi.com/themichaelwarren';
