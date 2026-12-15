import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import { artistName, artistPath } from '../content/artists';
import { Crumbs, PlayButton, titleOf } from '../components/bits';
import { PlayIcon } from '../components/icons';
import { useArchive } from '../content/ArchiveContext';
import { entryKey, trackKey, trackName, usePlays, type PlayStats } from '../content/plays';
import type { Lang, Mix, Album, Playable, Track } from '../content/types';
import { day, pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { trackItems } from '../player/toItem';

type Strings = ReturnType<typeof useT>;
export const playsLabel = (t: Strings, n: number) => (n === 1 ? t.playsOne : t.playsCount.replace('{n}', n.toLocaleString()));

/** "🇯🇵 Japan, 🇺🇸 United States and 🇦🇺 Australia", in the page's language */
function places(codes: string[], lang: Lang) {
  const name = new Intl.DisplayNames([lang], { type: 'region' });
  const flag = (c: string) => String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0)));
  // English reads "the United States", "the Netherlands"…
  const article = (n: string) => (lang === 'en' && /^(United |Netherlands|Philippines)/.test(n) ? 'the ' : '');
  const list = codes.map((c) => {
    const n = name.of(c) ?? c;
    return `${flag(c)}\u00a0${article(n)}${n}`;
  });
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(list);
}

/** A stable shuffle for the day, so "least played" ties change daily but don't jump around on every visit */
const dayRank = (id: string) => {
  let h = 2166136261;
  for (const c of `${id}${new Date().toISOString().slice(0, 10)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

function EntryRows({ list, stats, col, t, lang }: { list: Playable[]; stats: PlayStats; col: 0 | 1; t: Strings; lang: Lang }) {
  const href = useHref();
  return (
    <ol className="plays-list">
      {list.map((e, i) => (
        <li key={e.accession}>
          <span className="pl-rank dim">{i + 1}</span>
          <Link to={href(pathOf(e))} className="pl-art" tabIndex={-1} aria-hidden="true">
            {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
          </Link>
          <span className="pl-main">
            <Link to={href(pathOf(e))}>{titleOf(e, lang)}</Link>
            <span className="dim small">{e.date.slice(0, 4)}</span>
          </span>
          <span className="pl-count dim small">{playsLabel(t, stats.counts.get(entryKey(e))?.[col] ?? 0)}</span>
          <span className="pl-play">
            <PlayButton entry={e} compact />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Most played (and least played): public play counts, all time or the last 30 days */
export default function Plays() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  const stats = usePlays();
  const [params, setParams] = useSearchParams();
  const col: 0 | 1 = params.get('range') === '30' ? 1 : 0;
  useEffect(() => {
    document.title = `${t.mostPlayed} — ${t.siteTitle}`;
  }, [t.mostPlayed, t.siteTitle]);

  const n = (key: string) => stats?.counts.get(key)?.[col] ?? 0;
  const top = <T extends Playable>(list: T[], k = 10) =>
    list
      .filter((e) => e.audio && n(entryKey(e)) > 0)
      .sort((x, y) => n(entryKey(y)) - n(entryKey(x)))
      .slice(0, k);
  const songs = top(a.songs);
  const mixes = top(a.mixes);
  const albums = top(a.albums ?? []);
  // Tracks heard inside mixes and albums (on their own or as part of the whole). The same recording
  // (artist and title, any capitalisation) in several mixes is one row, its plays added up;
  // another artist's version of the song stays its own row.
  const holders = [...a.mixes, ...(a.albums ?? [])] as (Mix | Album)[];
  const groups = new Map<string, { tr: Track; total: number; where: { m: Mix | Album; tr: Track; plays: number }[] }>();
  for (const m of holders)
    for (const tr of m.tracks) {
      const plays = n(trackKey(m, tr));
      if (!plays) continue;
      const k = trackName(tr).toLowerCase().replace(/\s+/g, ' ');
      const g = groups.get(k) ?? { tr, total: 0, where: [] };
      g.total += plays;
      g.where.push({ m, tr, plays });
      groups.set(k, g);
    }
  const allTracks = [...groups.entries()]
    .map(([id, g]) => ({ id, ...g, where: g.where.sort((x, y) => y.plays - x.plays) }))
    .sort((x, y) => y.total - x.total || trackName(x.tr).localeCompare(trackName(y.tr)));
  const [allShown, setAllShown] = useState(false);
  const TRACKS_SHOWN = 25;
  const tracks = allShown ? allTracks : allTracks.slice(0, TRACKS_SHOWN);
  const playTrack = (m: Mix | Album, id: string) => {
    const item = trackItems(m, lang).find((x) => x.id === id);
    if (item) player.playList([item]);
  };
  // Least played: every playable thing, fewest plays (all time) first
  const least = [...a.songs, ...a.mixes, ...(a.albums ?? [])]
    .filter((e) => e.audio)
    .sort((x, y) => (stats?.counts.get(entryKey(x))?.[0] ?? 0) - (stats?.counts.get(entryKey(y))?.[0] ?? 0) || dayRank(x.accession) - dayRank(y.accession))
    .slice(0, 8);
  const any = songs.length + mixes.length + albums.length + allTracks.length > 0;
  const setRange = (r: string) => {
    const next = new URLSearchParams(params);
    if (r === '30') next.set('range', '30');
    else next.delete('range');
    setParams(next, { replace: true });
  };

  return (
    <article className="plays-page">
      <Crumbs trail={[{ label: t.mostPlayed }]} />
      <header className="page-head">
        <h1>{t.mostPlayed}</h1>
        <p className="dim">{t.mostPlayedBlurb}</p>
        <p className="small">
          <Link to={href('/repeats')}>{t.repeats}: {t.repeatsWhy} →</Link>
        </p>
      </header>
      <div className="shelf-controls">
        <span className="seg" role="group">
          <button className={col === 0 ? 'is-on' : ''} aria-pressed={col === 0} onClick={() => setRange('all')}>
            {t.playsAllTime}
          </button>
          <button className={col === 1 ? 'is-on' : ''} aria-pressed={col === 1} onClick={() => setRange('30')}>
            {t.plays30}
          </button>
        </span>
      </div>

      {stats && !any && <p className="dim">{t.playsNone}</p>}
      {songs.length > 0 && (
        <section>
          <h2>{t.songs}</h2>
          <EntryRows list={songs} stats={stats!} col={col} t={t} lang={lang} />
        </section>
      )}
      {mixes.length > 0 && (
        <section>
          <h2>{t.mixes}</h2>
          <EntryRows list={mixes} stats={stats!} col={col} t={t} lang={lang} />
        </section>
      )}
      {tracks.length > 0 && (
        <section>
          <h2>{t.playsTracks}</h2>
          <ol className="plays-list is-tracks">
            {tracks.map(({ id, tr, total, where }, i) => {
              const from = where.find((w) => w.m.audio) ?? where[0];
              return (
                <li key={id}>
                  <span className="pl-rank dim">{i + 1}</span>
                  <span className="pl-main">
                    <span>
                      {tr.title || tr.artist}
                      {tr.title && tr.artist && (
                        <span className="dim">
                          {' · '}
                          <Link className="artist-link" to={href(artistPath(tr.artist))}>
                            {artistName(a, tr.artist, lang)}
                          </Link>
                        </span>
                      )}
                    </span>
                    <span className="small pl-where">
                      {where.map((w, j) => (
                        <span key={w.m.accession}>
                          {j > 0 && ', '}
                          <Link to={href(`${pathOf(w.m)}#t${w.tr.n}`)}>{titleOf(w.m, lang)}</Link>
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="pl-count dim small">{playsLabel(t, total)}</span>
                  <span className="pl-play">
                    {from.m.audio && (
                      <button className="play-btn" onClick={() => playTrack(from.m, `${from.m.accession}#${from.tr.n}`)} aria-label={`${t.play} ${tr.title || tr.artist}`}>
                        <PlayIcon />
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          {allTracks.length > TRACKS_SHOWN && (
            <button className="linkish small plays-more" onClick={() => setAllShown(!allShown)}>
              {allShown ? t.showFewer : t.showAllN.replace('{n}', String(allTracks.length))}
            </button>
          )}
        </section>
      )}
      {albums.length > 0 && (
        <section>
          <h2>{t.albums}</h2>
          <EntryRows list={albums} stats={stats!} col={col} t={t} lang={lang} />
        </section>
      )}
      {stats && least.length > 0 && (
        <section className="least-played">
          <h2>{t.leastPlayed}</h2>
          <p className="dim">{t.leastPlayedBlurb}</p>
          <EntryRows list={least} stats={stats} col={0} t={t} lang={lang} />
        </section>
      )}
      {stats && stats.countries.length > 0 && <p className="plays-from">{t.playsFrom.replace('{list}', places(stats.countries, lang))}</p>}
      {stats?.since && (
        <p className="dim small plays-note">
          {t.playsSince.replace('{d}', day(stats.since))} {t.playsPrivacy}
        </p>
      )}
    </article>
  );
}
