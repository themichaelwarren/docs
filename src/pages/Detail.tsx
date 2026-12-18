import { useEffect, useState, useLayoutEffect, useRef } from 'react';
import { entryKey, playsOf, trackKey, usePlays } from '../content/plays';
import { playsLabel } from './Plays';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Album, Mix, Playable, Track } from '../content/types';
import { fmtMark, isTime, pathOf, shuffled, showTime, timedTracks, toSeconds } from '../content/util';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { toItem, trackItems } from '../player/toItem';
import { ShuffleIcon } from '../components/icons';
import { tip } from '../components/Shortcuts';
import { copyText, ImageSource } from '../components/bits';
import { artistName, artistPath } from '../content/artists';
import { canBlind, coverAgain, covered, isBlind, openedBlind, setBlind, uncoverAll, useBlind } from '../player/blind';
import { Crumbs, FallbackNote, Md, PlayButton, RecordLine, ShareButton, Tags, titleOf, TrackMenu } from '../components/bits';
import NotFound from './NotFound';
import ShowList from '../components/ShowList';
import { ArtLightbox } from '../components/Lightbox';

function useTitle(title?: string) {
  const t = useT();
  useEffect(() => {
    document.title = title ? `${title} — ${t.siteTitle}` : t.siteTitle;
  }, [title, t.siteTitle]);
}

/** Prev / next along the shelf — like flipping through a crate. */
function Neighbours<T extends { slug: string; title: string; title_ja?: string; accession: string }>({ list, slug, base }: { list: T[]; slug: string; base: string }) {
  const href = useHref();
  const lang = useLang();
  const i = list.findIndex((x) => x.slug === slug);
  const newer = list[i - 1];
  const older = list[i + 1];
  return (
    <nav className="neighbours small">
      <span>{older && <Link to={href(`${base}/${older.slug}`)}>← {older.accession} {titleOf(older, lang)}</Link>}</span>
      <span>{newer && <Link to={href(`${base}/${newer.slug}`)}>{titleOf(newer, lang)} {newer.accession} →</Link>}</span>
    </nav>
  );
}

/** Shuffle beside Play on a mix: its tracks in random order. (Other shuffles are in the top bar.) */
function MixShuffle({ mix }: { mix: Mix | Album }) {
  const lang = useLang();
  const t = useT();
  const p = usePlayer();
  const items = trackItems(mix, lang);
  if (items.length < 2) return null;
  return (
    <button className="tool-btn shuffle-btn" onClick={() => p.playList(shuffled(items))} {...tip(t.shuffleThisMixHint)}>
      <ShuffleIcon className="ico" /> {t.shuffle}
    </button>
  );
}

/** "Series STAY HOME  I II III IV": the other mixes in a series, the current one marked, then a link to the series */
function SeriesLine({ m }: { m: Mix }) {
  const a = useArchive();
  const lang = useLang();
  const t = useT();
  const href = useHref();
  const name = m.series ?? '';
  const list = a.mixes.filter((x) => x.series === name).sort((x, y) =>
    // A date known only to the year ("2010") can't be placed against "2010-09-06": fall back to catalogue order
    (x.date.startsWith(y.date) || y.date.startsWith(x.date) ? 0 : x.date.localeCompare(y.date)) || x.accession.localeCompare(y.accession, undefined, { numeric: true }),
  );
  if (!name || list.length < 2) return null;
  // Show what tells them apart: "ALPHABET BOX 2009 · C" → C, "STAY HOME III" → III, else the whole title
  const short = (x: Mix) => {
    const title = titleOf(x, lang);
    let rest = title.toUpperCase().startsWith(name.toUpperCase()) ? title.slice(name.length) : title;
    if (rest.includes('·')) rest = rest.slice(rest.lastIndexOf('·') + 1);
    rest = rest.replace(/^[\s\-–—:]+/, '').trim();
    return rest || title;
  };
  return (
    <p className="series-line small">
      <span className="dim">{t.series}</span>{' '}
      <Link to={href(`/mixes?series=${encodeURIComponent(name)}`)} className="series-name">
        {name}
      </Link>
      <span className="series-items">
        {list.map((x) =>
          x.accession === m.accession ? (
            <span key={x.accession} className="is-here" aria-current="page">
              {short(x)}
            </span>
          ) : (
            <Link key={x.accession} to={href(pathOf(x))} title={titleOf(x, lang)}>
              {short(x)}
            </Link>
          ),
        )}
      </span>
    </p>
  );
}

/** A small ⓘ that opens a popup; closes on a click elsewhere or Escape */
function InfoPop({ label, text, children }: { label: string; text: string[]; children: React.ReactNode }) {
  const [info, setInfo] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!info) return;
    const down = (ev: Event) => !box.current?.contains(ev.target as Node) && setInfo(false);
    const key = (ev: KeyboardEvent) => ev.key === 'Escape' && setInfo(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [info]);
  return (
    <span className="blind-wrap" ref={box}>
      {children}
      <button className="blind-info" aria-label={label} aria-expanded={info} onClick={() => setInfo(!info)}>
        i
      </button>
      {info && (
        <div className="blind-pop" role="dialog" aria-label={label}>
          <strong>{label}</strong>
          {text.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
    </span>
  );
}

/** Listen blind: on or off for every mix, remembered; an ⓘ explains it */
function BlindButton({ path }: { path: string }) {
  const t = useT();
  const on = isBlind(useBlind(), path);
  return (
    <InfoPop label={t.blindAbout} text={[t.blindP1, t.blindP2, t.blindP3]}>
      <button className={`tool-btn blind-btn${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setBlind(!on, path)}>
        {on ? t.blindOn : t.listenBlind}
      </button>
    </InfoPop>
  );
}

/** A covered track: hover (or press and hold) for 5 seconds to peek; it covers again when you let go */
function Peek({ n, onReveal }: { n: number; onReveal: (touch: boolean) => void }) {
  const t = useT();
  const [held, setHeld] = useState(false);
  const timer = useRef(0);
  const touch = useRef(false);
  const start = () => {
    window.clearTimeout(timer.current);
    setHeld(true);
    timer.current = window.setTimeout(() => {
      setHeld(false);
      onReveal(touch.current);
    }, 5000);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setHeld(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      className={`peek${held ? ' is-held' : ''}`}
      title={t.peek}
      aria-label={`${t.trackN.replace('{n}', String(n))}: ${t.peek}`}
      onPointerEnter={(e) => {
        touch.current = e.pointerType !== 'mouse';
        if (e.pointerType === 'mouse') start();
      }}
      onPointerLeave={stop}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== 'mouse';
        if (e.pointerType !== 'mouse') start();
      }}
      onPointerUp={(e) => e.pointerType !== 'mouse' && stop()}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onFocus={start}
      onBlur={stop}
    >
      <span className="peek-fill" aria-hidden="true" />
      <span className="peek-dots">• • • • •</span>
    </button>
  );
}

function AudioHeader({ e, label, base, children }: { e: Playable; label: string; base: string; children?: React.ReactNode }) {
  const lang = useLang();
  const t = useT();
  const plays = playsOf(usePlays(), entryKey(e));
  const href = useHref();
  const desc = pick(e, 'description', lang);
  const title = titleOf(e, lang);
  useTitle(title);
  return (
    <>
      <Crumbs trail={[{ label, to: base }, { label: e.date.slice(0, 4), to: `${base}?year=${e.date.slice(0, 4)}` }, { label: title }]} />
      <header className="entry-head">
        {e.image && (
          <div className="entry-art-col">
            <ArtLightbox className="entry-art" src={e.image} alt={`${title} artwork`} />
            <ImageSource label={e.image_source} url={e.image_source_url} />
          </div>
        )}
        <div className="entry-meta">
          <h1>{title}</h1>
          {lang === 'en' && e.title_ja && <div className="dim" lang="ja">{e.title_ja}</div>}
          {desc.text && (
            <p className="entry-desc">
              <em>{desc.text}</em> <FallbackNote show={desc.fallback} />
            </p>
          )}
          <div className="actions">
            <PlayButton entry={e} />
            {e.kind === 'mix' && canBlind(e) && <BlindButton path={pathOf(e)} />}
            {e.kind !== 'song' && <MixShuffle mix={e} />}
            <ShareButton url={href(pathOf(e))} title={title} />
            {plays > 0 && (
              <Link to={href('/plays')} className="dim small play-count">
                {playsLabel(t, plays)}
              </Link>
            )}
          </div>
          {e.kind === 'mix' && <SeriesLine m={e} />}
          {children}
          <Tags tags={e.tags} />
          <RecordLine item={e} date={e.date} dateLabel={e.kind === 'mix' ? t.made : undefined} />
        </div>
      </header>
    </>
  );
}

export function SongDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const s = a.songs.find((x) => x.slug === slug);
  if (!s) return <NotFound />;
  const notes = pick(s, 'notes', lang);
  const band = s.band && a.bands.find((b) => b.slug === s.band);
  return (
    <article>
      <AudioHeader e={s} label={t.songs} base="/songs" />
      {band && (
        <p className="small">
          → <Link to={href(pathOf(band))}>{titleOf(band, lang)}</Link>
        </p>
      )}
      {notes.text && (
        <section>
          <h2>
            {t.notes} <FallbackNote show={notes.fallback} />
          </h2>
          <Md md={notes.text} />
        </section>
      )}
      {s.lyrics && (
        <section>
          <h2>{t.lyrics}</h2>
          <pre className="lyrics">{s.lyrics}</pre>
        </section>
      )}
      <Neighbours list={a.songs} slug={s.slug} base="/songs" />
    </article>
  );
}

/** A mix's or an album's tracklist: times jump into the audio, ⋯ queues or shares a single track. */
function Tracklist({ m, target }: { m: Mix | Album; target: string | null }) {
  const t = useT();
  const lang = useLang();
  const player = usePlayer();
  const href = useHref();
  if (!m.tracks.length) return null;
  const isCur = player.isCurrent(m.accession);
  // each timed track as its own queue item (start/end within the audio)
  const singles = new Map(trackItems(m, lang).map((it) => [it.id, it]));
  const artists = m.tracks.some((tr) => tr.artist);
  const archive = useArchive();
  // Listening blind: names stay covered until each song has played (or is peeked at)
  const blind = useBlind();
  const path = pathOf(m);
  // A blind link (?blind): covered from the very first render, before the store has heard of it
  const [query] = useSearchParams();
  const invited = query.has('blind') && canBlind(m);
  const registered = useRef('');
  useLayoutEffect(() => {
    if (!invited) return;
    registered.current = path;
    openedBlind(path);
  }, [path, invited]);
  const view = invited && registered.current !== path ? { ...blind, links: [...(blind.links ?? []), path] } : blind;
  const game = isBlind(view, path) && canBlind(m);
  const [peeked, setPeeked] = useState<number | null>(null);
  const peekTimer = useRef(0);
  const hide = (n: number) => game && covered(view, path, n) && peeked !== n;
  const anyCovered = game && m.tracks.some((tr) => hide(tr.n));
  const href2 = useHref();
  const [sent, setSent] = useState(false);
  const copyBlindLink = () =>
    copyText(new URL(href2(`${path}?blind`), location.origin).href).then(() => {
      setSent(true);
      setTimeout(() => setSent(false), 1800);
    });
  // A mix's times are where each track starts; an album's are each song's length (start points are added up)
  const starts = new Map(timedTracks(m).map((x) => [x.n, x.time]));
  // A mix is other people's songs: each one's menu searches YouTube, Apple Music and song.link, and the list copies as text, so the mix can be found and rebuilt
  const findable = m.kind === 'mix';
  // Plays of each track (a faint column, only once any track here has been played)
  const stats = usePlays();
  const trackPlays = (tr: Track) => playsOf(stats, trackKey(m, tr));
  const showPlays = m.tracks.some((tr) => trackPlays(tr) > 0);
  const [copied, setCopied] = useState(false);
  const line = (tr: { artist: string; title: string }) => [tr.artist, tr.title].filter(Boolean).join(' – ');
  const copy = () => {
    const text = [titleOf(m, lang), ...m.tracks.map((tr) => `${String(tr.n).padStart(2, '0')}. ${line(tr)}`)].join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  const total = m.kind === 'album' && m.tracks.length && m.tracks.every((x) => isTime(x.time)) ? fmtMark(m.tracks.reduce((n, x) => n + toSeconds(x.time), 0)) : '';
  return (
        <section>
          <h2>
            {t.tracklist} <span className="dim small">· {m.tracks.length}{total && ` · ${showTime(total)}`}</span>
            {game && (
              <button className="tool-btn copy-tracklist" onClick={() => (anyCovered ? uncoverAll(path) : coverAgain(path))}>
                {anyCovered ? t.revealAll : t.coverAgain}
              </button>
            )}
            {canBlind(m) && (
              <InfoPop label={t.blindLinkAbout} text={[t.blindLinkP1, t.blindLinkP2]}>
                <button className="tool-btn copy-tracklist" onClick={copyBlindLink} aria-live="polite">
                  {sent ? `✓ ${t.linkCopied}` : t.blindLink}
                </button>
              </InfoPop>
            )}
            {findable && !anyCovered && (
              <button className="tool-btn copy-tracklist" onClick={copy} aria-live="polite">
                {copied ? `✓ ${t.tracklistCopied}` : t.copyTracklist}
              </button>
            )}
          </h2>
          <table className={`tracks${findable && artists ? ' has-head' : ''}`}>
            {/* A mix's columns get names (an artist can look like a title); an album's are only titles */}
            {findable && artists && (
              <thead>
                <tr>
                  <th className="acc">
                    <span className="sr-only">#</span>
                  </th>
                  <th className="tr-artist">{t.colArtist}</th>
                  <th>{t.colTitle}</th>
                  {showPlays && <th className="tr-plays">{t.colPlays}</th>}
                  <th className="time">{m.tracks.some((x) => x.time) && t.colTime}</th>
                  <th className="track-more">
                    <span className="sr-only">{t.more}</span>
                  </th>
                </tr>
              </thead>
            )}
            <tbody>
              {m.tracks.map((tr) => {
                const single = singles.get(`${m.accession}#${tr.n}`) ?? null;
                const playing = isCur && player.currentTrack?.n === tr.n;
                const hidden = hide(tr.n);
                return (
                  <tr key={tr.n} id={`t${tr.n}`} className={`${playing ? 'is-current' : ''}${target === String(tr.n) ? ' is-target' : ''}${hidden ? ' is-covered' : ''}`} onPointerLeave={peeked === tr.n ? (e) => e.pointerType === 'mouse' && setPeeked(null) : undefined}>
                    <td className="acc">{String(tr.n).padStart(2, '0')}</td>
                    {hidden ? (
                      // the names aren't in the page at all until uncovered
                      <td colSpan={artists ? 2 : 1}>
                        <Peek
                          n={tr.n}
                          onReveal={(touch) => {
                            setPeeked(tr.n);
                            window.clearTimeout(peekTimer.current);
                            if (touch) peekTimer.current = window.setTimeout(() => setPeeked(null), 5000);
                          }}
                        />
                      </td>
                    ) : (
                      <>
                        {artists && (
                          <td className="tr-artist">{findable && tr.artist ? <Link to={href(artistPath(tr.artist))}>{artistName(archive, tr.artist, lang)}</Link> : tr.artist}</td>
                        )}
                        <td>{tr.title}</td>
                      </>
                    )}
                    {showPlays && (
                      <td className="tr-plays" title={!hidden && trackPlays(tr) ? playsLabel(t, trackPlays(tr)) : undefined}>
                        {!hidden && trackPlays(tr) > 0 && trackPlays(tr).toLocaleString()}
                      </td>
                    )}
                    <td className="time">
                      {m.audio && starts.get(tr.n) ? (
                        <button className="linkish" title={t.jumpTo} onClick={() => player.play(toItem(m, lang), toSeconds(starts.get(tr.n)!))}>
                          {playing ? '♪ ' : ''}
                          {showTime(tr.time)}
                        </button>
                      ) : (
                        tr.time
                      )}
                    </td>
                    <td className="track-more">
                      {!hidden && <TrackMenu item={single} link={href(`${pathOf(m)}?t=${tr.n}`)} find={findable ? line(tr).replace(' – ', ' ') || undefined : undefined} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        );
}

export function MixDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const loc = useLocation();
  const m = a.mixes.find((x) => x.slug === slug);

  // Search hits link to #t7, shared links to ?t=7 — scroll that row into view
  const target = loc.hash.startsWith('#t') ? loc.hash.slice(2) : new URLSearchParams(loc.search).get('t');
  useEffect(() => {
    if (target) document.getElementById(`t${target}`)?.scrollIntoView({ block: 'center' });
  }, [target, m]);

  if (!m) return <NotFound />;
  const notes = pick(m, 'notes', lang);
  return (
    <article>
      <AudioHeader e={m} label={t.mixes} base="/mixes" />
      {notes.text && (
        <section>
          <Md md={notes.text} />
        </section>
      )}
      <Tracklist m={m} target={target} />
      <Neighbours list={a.mixes} slug={m.slug} base="/mixes" />
    </article>
  );
}

export function AlbumDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const loc = useLocation();
  const href = useHref();
  const list = a.albums ?? [];
  const al = list.find((x) => x.slug === slug);
  const target = loc.hash.startsWith('#t') ? loc.hash.slice(2) : new URLSearchParams(loc.search).get('t');
  useEffect(() => {
    if (target) document.getElementById(`t${target}`)?.scrollIntoView({ block: 'center' });
  }, [target, al]);
  if (!al) return <NotFound />;
  const notes = pick(al, 'notes', lang);
  const band = al.band ? a.bands.find((b) => b.slug === al.band) : undefined;
  return (
    <article>
      <AudioHeader e={al} label={t.albums} base="/albums">
        {(al.format || al.band || al.role) && (
          <p className="album-credit">
            {al.format && <span className="album-format">{al.format}</span>}
            {al.format && al.band && ' · '}
            {band ? <Link to={href(pathOf(band))}>{titleOf(band, lang)}</Link> : al.band}
            {(al.format || al.band) && al.role && ' · '}
            {al.role && (
              <span className="dim">
                {t.role}: {al.role}
              </span>
            )}
          </p>
        )}
        {al.link && (
          <p className="small">
            <a href={al.link} target="_blank" rel="noopener">
              {t.listen} ↗
            </a>
          </p>
        )}
      </AudioHeader>
      {notes.text && (
        <section>
          <FallbackNote show={notes.fallback} />
          <Md md={notes.text} />
        </section>
      )}
      <Tracklist m={al} target={target} />
      <Neighbours list={list} slug={al.slug} base="/albums" />
    </article>
  );
}

export function NewsDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const n = a.news.find((x) => x.slug === slug);
  useTitle(n ? titleOf(n, lang) : undefined);
  if (!n) return <NotFound />;
  const body = pick(n, 'body', lang);
  return (
    <article>
      <Crumbs trail={[{ label: t.news, to: '/news' }, { label: n.date }]} />
      <header className="page-head">
        <h1 className="title-with-share">
          {titleOf(n, lang)} <ShareButton url={href(pathOf(n))} title={titleOf(n, lang)} />
        </h1>
        <RecordLine item={n} date={n.date} dateLabel={t.posted} />
      </header>
      <FallbackNote show={body.fallback} />
      <Md md={body.text} />
      <Tags tags={n.tags} />
      <Neighbours list={a.news} slug={n.slug} base="/news" />
    </article>
  );
}

export function BandDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const b = a.bands.find((x) => x.slug === slug);
  useTitle(b ? titleOf(b, lang) : undefined);
  if (!b) return <NotFound />;
  const d = pick(b, 'description', lang);
  const songs = a.songs.filter((s) => s.band === b.slug);
  const albums = (a.albums ?? []).filter((x) => x.band === b.slug);
  const projects = (a.projects ?? []).filter((x) => x.band === b.slug);
  const shows = (a.shows ?? []).filter((s) => s.bands.includes(b.slug));
  return (
    <article>
      <Crumbs trail={[{ label: t.bands, to: '/bands' }, { label: titleOf(b, lang) }]} />
      <header className="page-head">
        <h1>{titleOf(b, lang)}</h1>
        {b.years && <div className="dim">{b.years}</div>}
        <RecordLine item={b} />
      </header>
      <Md md={d.text} />
      <FallbackNote show={d.fallback} />
      {b.url && (
        <p>
          <a href={b.url} target="_blank" rel="noopener">
            {t.visit}: {b.url.replace(/^https?:\/\//, '')} ↗
          </a>
        </p>
      )}
      {projects.length > 0 && (
        <section>
          <h2>{t.projects}</h2>
          <ul className="index-list">
            {projects.map((x) => (
              <li key={x.slug}>
                <span className="acc">{x.years}</span>
                <Link to={href(`/projects/${x.slug}`)}>{titleOf(x, lang)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {albums.length > 0 && (
        <section>
          <h2>{t.albums}</h2>
          <ul className="index-list">
            {albums.map((x) => (
              <li key={x.slug}>
                <span className="acc">{x.date.slice(0, 4)}</span>
                <Link to={href(pathOf(x))}>{titleOf(x, lang)}</Link>
                {x.audio && <PlayButton entry={x} compact />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {songs.length > 0 && (
        <section>
          <h2>{t.songs}</h2>
          <ul className="index-list">
            {songs.map((s) => (
              <li key={s.slug}>
                <span className="acc">{s.accession}</span>
                <Link to={href(pathOf(s))}>{titleOf(s, lang)}</Link>
                <PlayButton entry={s} compact />
              </li>
            ))}
          </ul>
        </section>
      )}
      {shows.length > 0 && (
        <section>
          <h2>
            {t.shows} <span className="dim small">{shows.length}</span>
          </h2>
          <ShowList shows={shows} self={b.slug} />
          <p className="small">
            <Link to={href(`/shows?band=${b.slug}`)}>{t.allShows} →</Link>
          </p>
        </section>
      )}
    </article>
  );
}
