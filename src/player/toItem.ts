import type { Album, Lang, Mix, Playable } from '../content/types';
import { isTime, pathOf, timedTracks, toSeconds } from '../content/util';
import type { PlayerItem } from './PlayerContext';

export function toItem(e: Playable, lang: Lang): PlayerItem {
  return {
    id: e.accession,
    kind: e.kind,
    title: (lang === 'ja' && e.title_ja) || e.title,
    subtitle: `${e.accession} · ${e.date}`,
    image: e.image,
    src: e.audio,
    path: pathOf(e),
    tracks: e.kind === 'song' ? undefined : timedTracks(e),
  };
}

/** Every timed track of a mix as its own player item (plays just that stretch of the file). */
export function trackItems(m: Mix | Album, lang: Lang): PlayerItem[] {
  if (!m.audio) return [];
  const timed = timedTracks(m).filter((t) => isTime(t.time) && (t.artist || t.title)).sort((a, b) => toSeconds(a.time) - toSeconds(b.time));
  const mixTitle = (lang === 'ja' && m.title_ja) || m.title;
  // Skip tracks with no length (two rows sharing a time)
  return timed.flatMap((t, i) => {
    const start = toSeconds(t.time);
    const end = timed[i + 1] ? toSeconds(timed[i + 1].time) : undefined;
    return end != null && end - start < 5 ? [] : [{
    id: `${m.accession}#${t.n}`,
    kind: m.kind,
    title: t.title || t.artist,
    subtitle: `${t.title ? t.artist : ''} · ${mixTitle}`.replace(/^ · /, ''),
    image: m.image,
    src: m.audio,
    path: `${pathOf(m)}#t${t.n}`,
    start,
    end,
  } as PlayerItem];
  });
}
