import { useEffect } from 'react';
import Art from '../components/Art';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Mix, Song } from '../content/types';
import { pathOf, shuffled, toSeconds, showTime } from '../content/util';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { toItem, trackItems } from '../player/toItem';
import { ShuffleMenu, useShuffle } from '../player/PlayerBar';
import { Crumbs, FallbackNote, Md, PlayButton, RecordLine, ShareButton, Tags, titleOf, TrackMenu } from '../components/bits';
import NotFound from './NotFound';
import ShowList from '../components/ShowList';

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

/** Shuffle beside Play on a mix: its own tracks in random order, or every mix's. */
function MixShuffle({ mix }: { mix: Mix }) {
  const lang = useLang();
  const t = useT();
  const p = usePlayer();
  const shuffle = useShuffle();
  const items = trackItems(mix, lang);
  if (items.length < 2) return null;
  return (
    <ShuffleMenu
      label={t.shuffle}
      options={[
        { key: 'this', label: t.shuffleThisMix, hint: `${t.shuffleThisMixHint} · ${items.length}`, run: () => p.playList(shuffled(items)) },
        { key: 'tracks', label: t.trackRadio, hint: t.tracksHint, run: () => shuffle('tracks') },
        { key: 'mixes', label: t.mixes, hint: t.mixesHint, run: () => shuffle('mixes') },
      ]}
    />
  );
}

function AudioHeader({ e, label, base }: { e: Song | Mix; label: string; base: string }) {
  const lang = useLang();
  const href = useHref();
  const desc = pick(e, 'description', lang);
  const title = titleOf(e, lang);
  useTitle(title);
  return (
    <>
      <Crumbs trail={[{ label, to: base }, { label: e.date.slice(0, 4), to: `${base}?year=${e.date.slice(0, 4)}` }, { label: title }]} />
      <header className="entry-head">
        {e.image && <Art className="entry-art" src={e.image} size={1200} alt={`${title} artwork`} />}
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
            {e.kind === 'mix' && <MixShuffle mix={e as Mix} />}
            <ShareButton url={href(pathOf(e))} title={title} />
          </div>
          <Tags tags={e.tags} />
          <RecordLine item={e} date={e.date} />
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

export function MixDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const loc = useLocation();
  const player = usePlayer();
  const href = useHref();
  const m = a.mixes.find((x) => x.slug === slug);

  // Search hits link to #t7, shared links to ?t=7 — scroll that row into view
  const target = loc.hash.startsWith('#t') ? loc.hash.slice(2) : new URLSearchParams(loc.search).get('t');
  useEffect(() => {
    if (target) document.getElementById(`t${target}`)?.scrollIntoView({ block: 'center' });
  }, [target, m]);

  if (!m) return <NotFound />;
  const notes = pick(m, 'notes', lang);
  const isCur = player.isCurrent(m.accession);
  // each timed track as its own queue item (start/end within the mix's audio)
  const singles = new Map(trackItems(m, lang).map((it) => [it.id, it]));
  return (
    <article>
      <AudioHeader e={m} label={t.mixes} base="/mixes" />
      {notes.text && (
        <section>
          <Md md={notes.text} />
        </section>
      )}
      {m.tracks.length > 0 && (
        <section>
          <h2>
            {t.tracklist} <span className="dim small">· {m.tracks.length}</span>
          </h2>
          <table className="tracks">
            <tbody>
              {m.tracks.map((tr) => {
                const single = singles.get(`${m.accession}#${tr.n}`) ?? null;
                const playing = isCur && player.currentTrack?.n === tr.n;
                return (
                  <tr key={tr.n} id={`t${tr.n}`} className={`${playing ? 'is-current' : ''}${target === String(tr.n) ? ' is-target' : ''}`}>
                    <td className="acc">{String(tr.n).padStart(2, '0')}</td>
                    <td>{tr.artist}</td>
                    <td>{tr.title}</td>
                    <td className="time">
                      {m.audio && tr.time ? (
                        <button className="linkish" title={t.jumpTo} onClick={() => player.play(toItem(m, lang), toSeconds(tr.time))}>
                          {playing ? '♪ ' : ''}
                          {showTime(tr.time)}
                        </button>
                      ) : (
                        tr.time
                      )}
                    </td>
                    <td className="track-more">
                      <TrackMenu item={single} link={href(`${pathOf(m)}?t=${tr.n}`)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      <Neighbours list={a.mixes} slug={m.slug} base="/mixes" />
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
        <RecordLine item={n} date={n.date} />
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
