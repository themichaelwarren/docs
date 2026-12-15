/**
 * Link previews: the SPA's index.html gets each page's own <title>, description, artwork and
 * Open Graph / Twitter tags, so a shared link to a mix shows its name and cover.
 */
import type { Archive, Lang, Mix, Song } from '../src/content/types';
import { STRINGS } from '../src/i18n/strings';
import { audioParts, isTime, pathOf, showTime, START_TAG, thumb } from '../src/content/util';

export const SITE = 'https://themichaelwarren.com';

const BLURB: Record<Lang, string> = {
  en: 'Songs, mixes, bands and notes from Michael Warren.',
  ja: 'マイケル・ウォーレンの曲、ミックス、バンド、ノート。',
};

export interface PageMeta {
  lang: Lang;
  title: string; // full <title>
  ogTitle: string; // title without the site name
  description: string;
  image?: string;
  type: string;
  audio?: string;
  canonical: string;
  alternates: Record<Lang, string>;
}

const pick = (e: object, field: string, lang: Lang) => {
  const r = e as Record<string, unknown>;
  return String((lang === 'ja' && r[`${field}_ja`]) || r[field] || '');
};
const titleOf = (e: { title: string; title_ja?: string }, lang: Lang) => (lang === 'ja' && e.title_ja) || e.title;

/** Markdown → one plain line, cut at a word near `max` characters. */
export function plain(md: string, max = 180) {
  const s = md
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '') // --- dividers
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|]+/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)) + '…';
}

/** Absolute, preview-sized (1200px JPEG thumb where the media bucket has one) */
const img = (url?: string) => (!url ? undefined : url.startsWith('/') ? SITE + url : thumb(url, 1200));

const SECTIONS: Record<string, keyof (typeof STRINGS)['en']> = {
  start: 'startHere',
  news: 'news',
  songs: 'songs',
  mixes: 'mixes',
  bands: 'bands',
  shows: 'shows',
  'went-to': 'wentTo',
  reads: 'reads',
  tags: 'tags',
  catalog: 'catalogue',
  repeats: 'repeats',
  years: 'years',
  about: 'about',
  contact: 'contact',
};

/** What a page under /en or /ja is about; null for paths that aren't site pages. */
export function pageMeta(a: Archive, pathname: string, search: URLSearchParams): PageMeta | null {
  // The bare address is the English front page
  const m = /^\/(en|ja)(\/.*)?$/.exec(pathname === '/' ? '/en' : pathname);
  if (!m) return null;
  const lang = m[1] as Lang;
  const rest = (m[2] ?? '/').replace(/\/+$/, '') || '/';
  const t = STRINGS[lang];
  const site = t.siteTitle;
  const newestArt = [...a.mixes, ...a.songs].filter((e) => e.image).sort((x, y) => y.date.localeCompare(x.date))[0]?.image;

  let ogTitle = site;
  let description = BLURB[lang];
  let image = img(newestArt);
  let type = 'website';
  let audio: string | undefined;

  const [, section, slug] = rest.split('/');
  const entry = (list: (Song | Mix)[]) => list.find((x) => x.slug === slug);

  if (rest === '/') {
    // home: the picture chosen in Admin → Front page, else the newest cover
    image = img(a.site.share_image) ?? image;
  } else if (section === 'mixes' && slug) {
    const mix = entry(a.mixes) as Mix | undefined;
    if (mix) {
      ogTitle = titleOf(mix, lang);
      const tracks = mix.tracks.length ? (lang === 'ja' ? ` · ${mix.tracks.length}曲` : ` · ${mix.tracks.length} tracks`) : '';
      description = (pick(mix, 'description', lang) || (lang === 'ja' ? '選曲：マイケル・ウォーレン' : 'Compiled by Michael Warren')) + tracks;
      image = img(mix.image) ?? image;
      type = 'music.playlist';
      audio = audioParts(mix.audio)[0]?.src; // a mix in several files: its first
      // A shared track: /mixes/slug?t=3
      const n = Number(search.get('t'));
      const tr = n ? mix.tracks.find((x) => x.n === n) : undefined;
      if (tr) {
        ogTitle = [tr.title, tr.artist].filter(Boolean).join(' — ');
        const at = isTime(tr.time) ? ` (${showTime(tr.time)})` : '';
        description = lang === 'ja' ? `${titleOf(mix, lang)}より${at}` : `From ${titleOf(mix, lang)}${at}`;
      }
    }
  } else if (section === 'songs' && slug) {
    const song = entry(a.songs) as Song | undefined;
    if (song) {
      ogTitle = titleOf(song, lang);
      description = pick(song, 'description', lang) || plain(song.lyrics || '', 140) || (lang === 'ja' ? 'オリジナル曲' : 'A song by Michael Warren');
      image = img(song.image) ?? image;
      type = 'music.song';
      audio = song.audio || undefined;
    }
  } else if (section === 'news' && slug) {
    const post = a.news.find((x) => x.slug === slug);
    if (post) {
      ogTitle = titleOf(post, lang);
      description = plain(pick(post, 'body', lang)) || description;
      type = 'article';
      // its first picture, if it has one
      const pic = /!\[[^\]]*\]\((\S+?)(?:\s+"[^"]*")?\)/.exec(post.body)?.[1];
      image = img(pic) ?? image;
    }
  } else if (section === 'bands' && slug) {
    const band = a.bands.find((x) => x.slug === slug);
    if (band) {
      ogTitle = titleOf(band, lang);
      description = plain(pick(band, 'description', lang)) || description;
    }
  } else if (section === 'projects' && slug) {
    const p = a.projects?.find((x) => x.slug === slug);
    if (p) {
      ogTitle = titleOf(p, lang);
      description = plain(pick(p, 'summary', lang)) || plain(pick(p, 'body', lang)) || description;
      image = img(p.image || /!\[[^\]]*\]\((\S+?)(?:\s+"[^"]*")?\)/.exec(p.body)?.[1]) ?? image;
      type = 'article';
    }
  } else if (section === 'tags' && slug) {
    const tag = decodeURIComponent(slug);
    const name = (lang === 'ja' && a.tags_ja?.[tag]) || tag;
    const tagged = [...a.mixes, ...a.songs, ...a.news].filter((e) => e.tags.includes(tag));
    ogTitle = `#${name}`;
    description = lang === 'ja' ? `「${name}」のタグが付いた${tagged.length}件` : `${tagged.length} entries tagged ${name}`;
    const art = tagged.find((e) => 'image' in e && e.image) as Song | Mix | undefined;
    image = img(art?.image) ?? image;
  } else if (section === 'years' && slug) {
    ogTitle = slug;
  } else if (section === 'about') {
    ogTitle = t.about;
    description = plain(pick(a.about, 'bio', lang)) || description;
    image = img(a.about.image) ?? image;
  } else if (section === 'start') {
    ogTitle = t.startHere;
    description = t.startIntro.replace(/[:：]\s*$/, '');
    const pickArt = [...a.mixes, ...a.songs].find((e) => e.tags.includes(START_TAG) && e.image)?.image;
    image = img(pickArt) ?? image;
  } else if (section && SECTIONS[section]) {
    ogTitle = t[SECTIONS[section]] as string;
  }

  const path = rest === '/' ? '' : rest;
  const tParam = section === 'mixes' && search.get('t') ? `?t=${encodeURIComponent(search.get('t')!)}` : '';
  return {
    lang,
    title: ogTitle === site ? site : `${ogTitle} — ${site}`,
    ogTitle,
    description,
    image,
    type,
    audio,
    canonical: `${SITE}/${lang}${path}${tParam}`,
    alternates: { en: `${SITE}/en${path}${tParam}`, ja: `${SITE}/ja${path}${tParam}` },
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The tags that go into <head>. */
export function headTags(p: PageMeta, siteName: string): string {
  const m = (prop: string, content?: string) => (content ? `<meta property="${prop}" content="${esc(content)}" />` : '');
  const n = (name: string, content?: string) => (content ? `<meta name="${name}" content="${esc(content)}" />` : '');
  const feeds = p.lang === 'ja' ? { news: '/feeds/news-ja.xml' } : { news: '/feeds/news.xml' };
  return [
    `<link rel="canonical" href="${esc(p.canonical)}" />`,
    `<link rel="alternate" hreflang="en" href="${esc(p.alternates.en)}" />`,
    `<link rel="alternate" hreflang="ja" href="${esc(p.alternates.ja)}" />`,
    `<link rel="alternate" type="application/rss+xml" title="${esc(p.lang === 'ja' ? 'ニュース' : 'News')}" href="${feeds.news}" />`,
    m('og:site_name', siteName),
    m('og:type', p.type),
    m('og:title', p.ogTitle),
    m('og:description', p.description),
    m('og:url', p.canonical),
    m('og:image', p.image),
    m('og:audio', p.audio),
    m('og:locale', p.lang === 'ja' ? 'ja_JP' : 'en_US'),
    n('twitter:card', p.image ? 'summary_large_image' : 'summary'),
    n('twitter:title', p.ogTitle),
    n('twitter:description', p.description),
    n('twitter:image', p.image),
  ]
    .filter(Boolean)
    .join('\n    ');
}

/** Rewrite the SPA shell for one page. */
export function withMeta(res: Response, p: PageMeta): Response {
  const siteName = STRINGS[p.lang].siteTitle;
  return new HTMLRewriter()
    .on('html', { element: (e) => void e.setAttribute('lang', p.lang) })
    .on('title', { element: (e) => void e.setInnerContent(p.title) })
    .on('meta[name="description"]', { element: (e) => void e.setAttribute('content', p.description) })
    .on('head', { element: (e) => void e.append(headTags(p, siteName), { html: true }) })
    .transform(res);
}
