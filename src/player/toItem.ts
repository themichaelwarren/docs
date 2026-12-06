import type { Lang, Mix, Song } from '../content/types';
import { pathOf } from '../content/util';
import type { PlayerItem } from './PlayerContext';

export function toItem(e: Song | Mix, lang: Lang): PlayerItem {
  return {
    id: e.accession,
    kind: e.kind,
    title: (lang === 'ja' && e.title_ja) || e.title,
    subtitle: `${e.accession} · ${e.date}`,
    image: e.image,
    src: e.audio,
    path: pathOf(e),
    tracks: e.kind === 'mix' ? e.tracks : undefined,
  };
}
