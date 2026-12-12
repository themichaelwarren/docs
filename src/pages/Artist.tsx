import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Crumbs, FallbackNote, Md } from '../components/bits';
import { PlayIcon } from '../components/icons';
import { useArchive } from '../content/ArchiveContext';
import { allArtists, artistInfo, artistName, artistSlug } from '../content/artists';
import type { Mix, Track } from '../content/types';
import { pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer, type PlayerItem } from '../player/PlayerContext';
import { trackItems } from '../player/toItem';
import NotFound from './NotFound';

const linkLabel = (url: string) => {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host.endsWith('bandcamp.com')) return 'Bandcamp';
  const known: Record<string, string> = { 'instagram.com': 'Instagram', 'youtube.com': 'YouTube', 'music.apple.com': 'Apple Music', 'open.spotify.com': 'Spotify', 'soundcloud.com': 'SoundCloud', 'x.com': 'X' };
  return known[host] ?? host;
};

/** An artist in the mixes: what I know about them, where their songs turn up, and where to support them.
 *  Not in the sidebar: you get here by clicking a name. */
export default function ArtistPage() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  // Every tracklist spelling that leads here (the EN and JA names too)
  const names = [...allArtists(a.mixes).values()].filter((x) => {
    const i = artistInfo(a, x.name);
    return [x.name, i?.name_en, i?.name_ja].some((n) => n && artistSlug(n) === slug);
  });
  const main = names.sort((x, y) => y.count - x.count)[0];
  const shown = main ? artistName(a, main.name, lang) : '';
  useEffect(() => {
    if (shown) document.title = `${shown} — ${t.siteTitle}`;
  }, [shown, t.siteTitle]);
  if (!main) return <NotFound />;

  const info = artistInfo(a, main.name);
  const own = (lang === 'ja' ? info?.blurb_ja : info?.blurb)?.trim();
  const blurb = own || (lang === 'ja' ? info?.blurb : info?.blurb_ja)?.trim() || '';
  const others = [...new Set([main.name, info?.name_en, info?.name_ja].filter((n): n is string => !!n && n !== shown))];
  const mixes = new Map<Mix, Track[]>();
  for (const x of names) for (const { m, tracks } of x.mixes) mixes.set(m, [...(mixes.get(m) ?? []), ...tracks]);
  const rows = [...mixes].sort(([x], [y]) => (!x.date !== !y.date ? (x.date ? -1 : 1) : x.date.localeCompare(y.date)));
  const items = new Map<string, PlayerItem>(rows.flatMap(([m]) => trackItems(m, lang).map((it) => [it.id, it] as const)));
  const playable = rows.flatMap(([m, tracks]) => tracks.map((tr) => items.get(`${m.accession}#${tr.n}`)).filter((x): x is PlayerItem => !!x));
  const links = info?.links ?? [];
  const count = rows.reduce((n, [, tracks]) => n + tracks.length, 0);

  return (
    <article className="artist-page">
      <Crumbs trail={[{ label: t.mixes, to: '/mixes' }, { label: shown }]} />
      <header className="page-head">
        <h1>{shown}</h1>
        {others.length > 0 && <div className="dim">{others.join(' · ')}</div>}
      </header>
      {blurb && (
        <section className="artist-blurb">
          {!own && <FallbackNote show />}
          <Md md={blurb} />
        </section>
      )}
      <p className="small artist-links">
        <span className="dim">{t.supportArtist}</span>
        {links.map((u) => (
          <a key={u} href={u} target="_blank" rel="noopener">
            {linkLabel(u)} ↗
          </a>
        ))}
        {!links.some((u) => /bandcamp\.com/i.test(u)) && (
          <a className="dim" href={`https://bandcamp.com/search?item_type=b&q=${encodeURIComponent(info?.name_en || main.name)}`} target="_blank" rel="noopener">
            {t.searchBandcamp} ↗
          </a>
        )}
      </p>
      <section>
        <h2>
          {t.inTheMixes} <span className="dim small">· {count}</span>
          {playable.length > 1 && (
            <button className="linkish small copy-tracklist" onClick={() => player.playList(playable)}>
              ▶ {t.playAll}
            </button>
          )}
        </h2>
        <ul className="artist-tracks">
          {rows.map(([m, tracks]) => (
            <li key={m.accession}>
              <Link to={href(pathOf(m))} className="at-mix">
                {(lang === 'ja' && m.title_ja) || m.title}
              </Link>
              <span className="dim small">{m.date.slice(0, 4)}</span>
              <ul>
                {tracks.map((tr) => {
                  const it = items.get(`${m.accession}#${tr.n}`);
                  return (
                    <li key={tr.n}>
                      {it ? (
                        <button className="at-play" onClick={() => player.playList([it])} aria-label={`${t.play} ${tr.title}`}>
                          <PlayIcon />
                        </button>
                      ) : (
                        <span className="at-play" />
                      )}
                      <Link to={href(`${pathOf(m)}#t${tr.n}`)} className="at-title">
                        {tr.title || tr.artist}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
