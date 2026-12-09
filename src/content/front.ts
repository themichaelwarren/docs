import type { Archive } from './types';

/** One link on the front page: a page in the site (/mixes) or an outside URL. Labels left empty use the built-in name. */
export interface FrontLink {
  to: string;
  label?: string;
  label_ja?: string;
  /** false hides it without losing it */
  on?: boolean;
}

/** Where the front page's background comes from: Admin → Images, mix covers, or both. */
export type FrontBg = 'photos' | 'mixes' | 'both';

/** Built-in names for the site's own pages, [English, Japanese]. */
export const BUILT_IN: Record<string, [string, string]> = {
  '/start': ['Start here', 'はじめに'],
  '/now': ['Now', 'いま'],
  '/news': ['News', 'ニュース'],
  '/songs': ['Songs', '曲'],
  '/albums': ['Albums', 'アルバム'],
  '/mixes': ['Mixes', 'ミックス'],
  '/bands': ['Bands', 'バンド'],
  '/shows': ['Shows', 'ライブ'],
  '/went-to': ['Went to', '行ったライブ'],
  '/reads': ['Good Reads', '読みもの'],
  '/mixes/1000': ['1,000 Songs', '1,000曲'],
  '/life-experiments': ['Life Experiments', '生活実験'],
  '/heroes': ['Hero Wall', 'ヒーローの壁'],
  '/tags': ['Tags', 'タグ'],
  '/catalogue': ['Index', '索引'],
  '/about': ['About', 'プロフィール'],
  '/contact': ['Contact', 'お問い合わせ'],
};

/** What the front page shows until Admin → Front page saves a list of its own. */
export const DEFAULT_FRONT: FrontLink[] = [...Object.keys(BUILT_IN).map((to) => ({ to })), { to: 'instagram', label: 'Instagram' }];

export const isOutside = (to: string) => /^https?:\/\//.test(to);

/** The links to show, in order, with their labels in this language ('instagram' means the Instagram setting). */
export function frontLinks(a: Archive, ja: boolean) {
  const list = a.site.front_links?.length ? a.site.front_links : DEFAULT_FRONT;
  return list
    .filter((l) => l.on !== false && l.to.trim())
    .filter((l) => !(l.to === '/shows' && !a.shows?.length) && !(l.to === '/went-to' && !a.went?.length) && !(l.to === '/albums' && !a.albums?.length) && !(l.to === '/heroes' && !a.heroes?.length))
    .map((l) => {
      const to = l.to === 'instagram' ? a.site.instagram || 'https://instagram.com/themichaelwarren' : l.to.trim();
      const own = (ja && l.label_ja?.trim()) || l.label?.trim();
      const label = own || BUILT_IN[to]?.[ja ? 1 : 0] || to;
      return { to, label, outside: isOutside(to) };
    });
}
