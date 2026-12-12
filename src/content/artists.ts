/** Artists across the mixes' tracklists: matching spellings, their pages, and the clean-up suggestions. */
import type { Archive, Artist, Lang, Mix, Track } from './types';

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .normalize('NFC');

/** Two spellings with the same key differ only in capitals, accents, "the", "&" or punctuation */
export const artistKey = (s: string) =>
  plain(s)
    .replace(/&/g, ' and ')
    .replace(/\bthe\s+/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** The artist's page: /artists/<slug> */
export const artistSlug = (s: string) =>
  plain(s)
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || encodeURIComponent(s);
export const artistPath = (name: string) => `/artists/${artistSlug(name)}`;

const byName = new WeakMap<Archive, Map<string, Artist>>();
export function artistInfo(a: Archive, name: string): Artist | undefined {
  let m = byName.get(a);
  if (!m) byName.set(a, (m = new Map((a.artists ?? []).map((x) => [x.artist, x]))));
  return m.get(name);
}
/** The name to show: the EN or JA field when there is one, else as the tracklist has it */
export function artistName(a: Archive, name: string, lang: Lang): string {
  const i = artistInfo(a, name);
  return (lang === 'ja' ? i?.name_ja : i?.name_en)?.trim() || name;
}
/** Every name an artist can be searched by */
export function artistNames(a: Archive, name: string): string {
  const i = artistInfo(a, name);
  return [name, i?.name_en, i?.name_ja].filter(Boolean).join(' ');
}

export interface ArtistTracks {
  name: string; // as the tracklists spell it
  count: number;
  mixes: { m: Mix; tracks: Track[] }[];
}
export function allArtists(mixes: Mix[]): Map<string, ArtistTracks> {
  const out = new Map<string, ArtistTracks>();
  for (const m of mixes)
    for (const t of m.tracks) {
      const name = t.artist.trim();
      if (!name) continue;
      let x = out.get(name);
      if (!x) out.set(name, (x = { name, count: 0, mixes: [] }));
      x.count++;
      const last = x.mixes[x.mixes.length - 1];
      if (last?.m === m) last.tracks.push(t);
      else x.mixes.push({ m, tracks: [t] });
    }
  return out;
}

// ---------- clean-up suggestions ----------

export interface Suggestion {
  id: string;
  names: string[]; // most used first
  keep: string; // proposed spelling
  name_en?: string;
  name_ja?: string;
  sure: boolean; // only a matter of typing, or a reading in brackets
  why: string;
}

const CJK = /[぀-ヿ一-鿿々]/;
const words = (s: string) => plain(s).replace(/&/g, ' and ').match(/[\p{L}\p{N}]+/gu)?.sort().join(' ') ?? '';

/** Within two letters of each other (names too short to judge never match) */
function near(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 2) return false;
  const max = Math.min(a.length, b.length) < 8 ? 1 : 2;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}
const loose = (s: string) =>
  artistKey(s.replace(/\b4\b/g, 'four').replace(/\b(trio|quartet|quintet|band|bd)\b|\+\s*\d+/gi, ''));

export function suggestions(a: Archive): Suggestion[] {
  const all = allArtists(a.mixes);
  const names = [...all.keys()].sort((x, y) => all.get(y)!.count - all.get(x)!.count || x.localeCompare(y));
  const apart = new Set((a.artists ?? []).flatMap((x) => x.not_same.map((y) => [x.artist, y].sort().join('\n'))));
  const isApart = (x: string, y: string) => apart.has([x, y].sort().join('\n'));
  const used = new Set<string>();
  const out: Suggestion[] = [];
  const add = (s: Omit<Suggestion, 'id'>) => {
    out.push({ ...s, id: s.names.join('\n') });
    s.names.forEach((n) => used.add(n));
  };
  const prefer = (v: string[]) => v.find((n) => /^The /.test(n)) ?? v[0];

  // A Japanese name with its reading in brackets: the name stays, the reading goes to the EN field
  for (const n of names) {
    const m = /^(.+?)\s*[(（]([A-Za-z][A-Za-z0-9 .'’&-]*)[)）]$/.exec(n);
    if (!m || !CJK.test(m[1]) || used.has(n)) continue;
    const group = names.filter((x) => !used.has(x) && (x === n || x === m[1] || words(x) === words(m[2])) && !(x !== n && isApart(x, n)));
    add({ names: group, keep: m[1], name_en: m[2], name_ja: m[1], sure: true, why: 'reading in brackets → the EN name' });
  }
  // Same but for capitals, accents, "the", "&", punctuation or word order
  for (const [key, why] of [
    [artistKey, 'capitals, accents, “the”, “&” or punctuation'],
    [words, 'same words, another order'],
  ] as const) {
    const groups = new Map<string, string[]>();
    for (const n of names) if (!used.has(n) && key(n)) groups.set(key(n), [...(groups.get(key(n)) ?? []), n]);
    for (const v of groups.values()) {
      const g = v.filter((x, i) => i === 0 || !isApart(v[0], x));
      if (g.length > 1) add({ names: g, keep: prefer(g), sure: true, why });
    }
  }
  // Near misses, one pair at a time, for a person to decide
  const rest = names.filter((n) => !used.has(n)).map((n) => [n, artistKey(n), loose(n)] as const);
  for (let i = 0; i < rest.length; i++)
    for (let j = i + 1; j < rest.length; j++) {
      const [x, kx, lx] = rest[i], [y, ky, ly] = rest[j];
      if (used.has(x) || used.has(y) || isApart(x, y)) continue;
      if (near(kx, ky) || (lx.length >= 4 && lx === ly)) add({ names: [x, y], keep: x, sure: false, why: 'look alike' });
    }
  return out;
}
