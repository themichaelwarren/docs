/**
 * /sitemap.xml: every public page in both languages, each pointing at its other-language twin,
 * so search engines find every mix, song, post and band.
 */
import type { Archive, Lang } from '../src/content/types';
import { allTags, pathOf, tagPath } from '../src/content/util';
import { SITE } from './meta';

const LANGS: Lang[] = ['en', 'ja'];
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sitemap(a: Archive): string {
  const pages: { path: string; lastmod?: string | null }[] = [];
  const newest = (xs: { updated: string | null }[]) => xs.map((x) => x.updated ?? '').sort().pop() || null;

  const everything = [...a.mixes, ...a.songs, ...(a.albums ?? []), ...a.news, ...a.bands];
  pages.push({ path: '', lastmod: newest(everything) });
  for (const p of ['/now', '/start', '/mixes', '/songs', '/albums', '/life-experiments', '/heroes', '/projects', '/plays', '/repeats', '/news', '/bands', '/shows', '/went-to', '/reads', '/tags', '/years', '/catalog', '/about', '/changelog', '/contact']) pages.push({ path: p });
  for (const e of everything) pages.push({ path: pathOf(e), lastmod: e.updated });
  for (const p of a.projects ?? []) pages.push({ path: `/projects/${p.slug}`, lastmod: p.updated });
  for (const [tag] of allTags(a)) pages.push({ path: tagPath(tag) });
  const years = new Set([...a.mixes, ...a.songs, ...a.news].map((e) => e.date.slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  for (const y of [...years].sort()) pages.push({ path: `/years/${y}` });

  const urls = pages.flatMap(({ path, lastmod }) =>
    LANGS.map(
      (lang) => `  <url>
    <loc>${xml(`${SITE}/${lang}${path}`)}</loc>${lastmod ? `\n    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}
${LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xml(`${SITE}/${l}${path}`)}" />`).join('\n')}
  </url>`,
    ),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}
