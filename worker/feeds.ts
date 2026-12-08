/**
 * Feeds: the mixes as a podcast (subscribe in Apple Podcasts, Overcast…) and the news posts as RSS.
 *   /feeds/mixes.xml   /feeds/mixes-ja.xml   /feeds/news.xml   /feeds/news-ja.xml
 */
import { marked } from 'marked';
import type { Archive, Lang, Mix } from '../src/content/types';
import { audioParts, isTime, pathOf, showTime } from '../src/content/util';
import { SITE } from './meta';

const MEDIA_BASE = 'https://media.themichaelwarren.com/';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const pick = (e: object, field: string, lang: Lang) => {
  const r = e as Record<string, unknown>;
  return String((lang === 'ja' && r[`${field}_ja`]) || r[field] || '');
};
const titleOf = (e: { title: string; title_ja?: string }, lang: Lang) => (lang === 'ja' && e.title_ja) || e.title;

/** RFC 822 date at noon JST (dates in the sheet are days) */
const rfc822 = (day: string) => {
  const d = new Date(`${day.slice(0, 10)}T12:00:00+09:00`);
  return isNaN(+d) ? new Date().toUTCString() : d.toUTCString();
};

const audioType = (url: string) => (/\.m4a$|\.mp4$|\.aac$/i.test(url) ? 'audio/x-m4a' : /\.wav$/i.test(url) ? 'audio/wav' : 'audio/mpeg');

/** Absolute links for the feed (posts link to /mixes/… without the language) */
const absolutize = (html: string, lang: Lang) => html.replace(/(href|src)="\/(?!\/)/g, `$1="${SITE}/${lang}/`).replace(new RegExp(`${SITE}/${lang}/(en|ja)/`, 'g'), `${SITE}/$1/`);

const tracklistHtml = (m: Mix) =>
  m.tracks.length
    ? `<ol>${m.tracks
        .map((t) => `<li>${isTime(t.time) ? `${xml(showTime(t.time))} ` : ''}${xml([t.artist, t.title].filter(Boolean).join(' — '))}</li>`)
        .join('')}</ol>`
    : '';

const tracklistText = (m: Mix) =>
  m.tracks.map((t) => `${isTime(t.time) ? showTime(t.time) + ' ' : ''}${[t.artist, t.title].filter(Boolean).join(' — ')}`).join('\n');

/** File sizes for the enclosures, from the media bucket (podcast apps want a length). */
async function sizes(bucket: R2Bucket, urls: string[]) {
  const out = new Map<string, number>();
  await Promise.all(
    urls.map(async (u) => {
      if (!u.startsWith(MEDIA_BASE)) return;
      const head = await bucket.head(decodeURIComponent(u.slice(MEDIA_BASE.length))).catch(() => null);
      if (head) out.set(u, head.size);
    }),
  );
  return out;
}

export async function mixesFeed(a: Archive, lang: Lang, bucket: R2Bucket): Promise<string> {
  const mixes = a.mixes.filter((m) => m.audio).sort((x, y) => y.date.localeCompare(x.date));
  const len = await sizes(bucket, mixes.flatMap((m) => audioParts(m.audio).map((p) => p.src)));
  const self = `${SITE}/feeds/${lang === 'ja' ? 'mixes-ja' : 'mixes'}.xml`;
  const cover = mixes.find((m) => m.image)?.image ?? `${SITE}/mw-logo.png`;
  const title = lang === 'ja' ? 'マイケル・ウォーレン — ミックス' : 'Michael Warren — Mixes';
  const about = lang === 'ja' ? 'マイケル・ウォーレンのDJミックス。音と色の小さなタイムカプセル。' : 'DJ mixes from Michael Warren: little time capsules of sound and color.';

  // A podcast episode is one file: a mix in several files is an episode per file
  const items = mixes.flatMap((m) => audioParts(m.audio).map((part, k, all) => {
    const link = `${SITE}/${lang}${pathOf(m)}`;
    const desc = pick(m, 'description', lang);
    const notes = pick(m, 'notes', lang);
    const html = [desc && `<p>${xml(desc)}</p>`, notes && absolutize(marked.parse(notes, { async: false }) as string, lang), tracklistHtml(m), `<p><a href="${link}">${link}</a></p>`]
      .filter(Boolean)
      .join('\n');
    const text = [desc, tracklistText(m)].filter(Boolean).join('\n\n');
    return `    <item>
      <title>${xml(titleOf(m, lang) + (all.length > 1 ? ` (${k + 1}/${all.length})` : ''))}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="false">${xml(part.src)}</guid>
      <pubDate>${rfc822(m.date)}</pubDate>
      <enclosure url="${xml(part.src)}" length="${len.get(part.src) ?? 0}" type="${audioType(part.src)}" />
      <description>${cdata(text)}</description>
      <content:encoded>${cdata(html)}</content:encoded>
      <itunes:summary>${cdata(text)}</itunes:summary>
      ${m.image ? `<itunes:image href="${xml(m.image)}" />` : ''}
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>false</itunes:explicit>
    </item>`;
  }));

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(title)}</title>
    <link>${SITE}/${lang}/mixes</link>
    <atom:link href="${self}" rel="self" type="application/rss+xml" />
    <language>${lang}</language>
    <description>${xml(about)}</description>
    <itunes:summary>${xml(about)}</itunes:summary>
    <itunes:author>Michael Warren</itunes:author>
    <itunes:owner><itunes:name>Michael Warren</itunes:name></itunes:owner>
    <itunes:image href="${xml(cover)}" />
    <image><url>${xml(cover)}</url><title>${xml(title)}</title><link>${SITE}/${lang}/mixes</link></image>
    <itunes:category text="Music" />
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>
`;
}

export function newsFeed(a: Archive, lang: Lang): string {
  const posts = [...a.news].sort((x, y) => y.date.localeCompare(x.date));
  const self = `${SITE}/feeds/${lang === 'ja' ? 'news-ja' : 'news'}.xml`;
  const title = lang === 'ja' ? 'マイケル・ウォーレン — ニュース' : 'Michael Warren — News';
  const items = posts.map((n) => {
    const link = `${SITE}/${lang}${pathOf(n)}`;
    const html = absolutize(marked.parse(pick(n, 'body', lang), { async: false }) as string, lang);
    return `    <item>
      <title>${xml(titleOf(n, lang))}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="false">${xml(n.accession)}</guid>
      <pubDate>${rfc822(n.date)}</pubDate>
      <description>${cdata(html)}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(title)}</title>
    <link>${SITE}/${lang}/news</link>
    <atom:link href="${self}" rel="self" type="application/rss+xml" />
    <language>${lang}</language>
    <description>${xml(lang === 'ja' ? 'マイケル・ウォーレンのノートとお知らせ' : 'Notes and news from Michael Warren')}</description>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>
`;
}
