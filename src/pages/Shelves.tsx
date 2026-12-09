import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import { useArchive } from '../content/ArchiveContext';
import type { Mix, Playable } from '../content/types';
import { day, groupByYear, pathOf, shuffled } from '../content/util';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { ShuffleMenu } from '../player/PlayerBar';
import { ShuffleIcon } from '../components/icons';
import { toItem, trackItems } from '../player/toItem';
import { Crumbs, FallbackNote, PlayButton, Tags, titleOf } from '../components/bits';

const VIEWS = ['wall', 'years', 'list'] as const;
const SORTS = ['new', 'old', 'title'] as const;
type View = (typeof VIEWS)[number];
type Sort = (typeof SORTS)[number];

/** Playable entries: by year (ledger), a wall of artwork, or a tight list; filterable with ?year= */
function AudioShelf({ kind }: { kind: 'songs' | 'mixes' | 'albums' }) {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();
  const year = params.get('year');
  const all: Playable[] = kind === 'songs' ? a.songs : kind === 'albums' ? (a.albums ?? []) : a.mixes;
  const items = year ? all.filter((e) => e.date.startsWith(year)) : all;
  const label = kind === 'songs' ? t.songs : kind === 'albums' ? t.albums : t.mixes;
  const tracks = kind === 'mixes' ? (items as Mix[]).flatMap((m) => trackItems(m, lang)) : [];
  // View (by year / wall / list) and sort live in the URL, so a link opens the same view;
  // the last choice is remembered for next time
  const stored = (k: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(`tmw.${kind}.${k}`));
  const pickOpt = <T extends string>(k: string, opts: readonly T[], dflt: T): T => {
    const u = params.get(k), m = stored(k);
    return opts.includes(u as T) ? (u as T) : opts.includes(m as T) ? (m as T) : dflt;
  };
  const view = pickOpt<View>('view', VIEWS, 'wall');
  const sort = pickOpt<Sort>('sort', SORTS, 'new');
  const setOpt = (k: 'view' | 'sort', v: string) => {
    localStorage.setItem(`tmw.${kind}.${k}`, v);
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };
  useEffect(() => {
    // put a remembered view into the URL, so the address can be shared as-is
    if (!params.get('view') && view !== 'wall') setOpt('view', view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sorted = [...items].sort((x, y) => {
    if (sort === 'title') return titleOf(x, lang).localeCompare(titleOf(y, lang), lang, { sensitivity: 'base', ignorePunctuation: true });
    if (!x.date !== !y.date) return x.date ? -1 : 1; // undated last either way
    return sort === 'old' ? x.date.localeCompare(y.date) : y.date.localeCompare(x.date);
  });
  const playable = (view === 'years' ? items : sorted).filter((e) => e.audio);
  const blurb = kind === 'albums' ? t.albumsBlurb : kind === 'songs' ? (lang === 'ja' ? 'デモ、スケッチ、カバーなど' : 'demos, sketches, covers, etc.') : lang === 'ja' ? '音と色の小さなタイムカプセル' : 'little time capsules of sound and color';

  return (
    <article>
      <Crumbs trail={year ? [{ label, to: `/${kind}` }, { label: year }] : [{ label }]} />
      <header className="page-head">
        <h1>
          {label}
          {year && <span className="dim"> / {year}</span>}
        </h1>
        <p className="dim">{blurb}</p>
        <div className="actions">
          <button className="play-btn" onClick={() => player.playList(playable.map((e) => toItem(e, lang)))} disabled={!playable.length} title={t.playAllHint}>
            ▶ {t.playAll}
          </button>
          {kind === 'mixes' && tracks.length > 0 ? (
            <ShuffleMenu
              label={t.shuffle}
              className="linkish"
              options={[
                { key: 'mixes', label: t.mixes, hint: `${t.mixesHint} · ${playable.length}`, run: () => player.playList(shuffled(playable).map((e) => toItem(e, lang))) },
                { key: 'tracks', label: t.trackRadio, hint: `${t.tracksHint} · ${tracks.length}`, run: () => player.playList(shuffled(tracks)) },
              ]}
            />
          ) : (
            <button className="linkish shuffle-btn" onClick={() => player.playList(shuffled(playable).map((e) => toItem(e, lang)))} disabled={!playable.length}>
              <ShuffleIcon className="ico" /> {t.shuffle}
            </button>
          )}
          <span className="dim small">
            {items.length} {t.entries}
          </span>
        </div>
      </header>

      <div className="shelf-controls" role="toolbar" aria-label={t.viewAs}>
        <span className="seg" role="group" aria-label={t.viewAs}>
          {VIEWS.map((v) => (
            <button key={v} className={view === v ? 'is-on' : ''} aria-pressed={view === v} onClick={() => setOpt('view', v)}>
              {v === 'years' ? t.viewYears : v === 'wall' ? t.viewWall : t.viewList}
            </button>
          ))}
        </span>
        {view !== 'years' && (
          <span className="seg" role="group" aria-label={t.sortBy}>
            {SORTS.map((o) => (
              <button key={o} className={sort === o ? 'is-on' : ''} aria-pressed={sort === o} onClick={() => setOpt('sort', o)}>
                {o === 'new' ? t.sortNew : o === 'old' ? t.sortOld : t.sortTitle}
              </button>
            ))}
          </span>
        )}
      </div>

      {view === 'wall' && (
        <ul className="wall">
          {sorted.map((e) => (
            <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
              <Link to={href(pathOf(e))} className="wall-art" tabIndex={-1} aria-hidden="true">
                {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
              </Link>
              {e.audio && (
                <span className="wall-play">
                  <PlayButton entry={e} compact />
                </span>
              )}
              <Link to={href(pathOf(e))} className="wall-title">
                {titleOf(e, lang)}
              </Link>
              <span className="wall-meta dim">
                {e.date ? e.date.slice(0, 4) : t.undated}
                {e.kind === 'album' && e.format && ` · ${e.format}`}
              </span>
            </li>
          ))}
        </ul>
      )}

      {view === 'list' && (
        <ul className="tight-list">
          {sorted.map((e) => (
            <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
              <span className="tl-play">{e.audio ? <PlayButton entry={e} compact /> : null}</span>
              <span className="acc tl-acc">{e.accession}</span>
              <Link to={href(pathOf(e))} className="tl-title">
                {titleOf(e, lang)}
              </Link>
              <span className="tl-count dim">
                {[e.kind === 'album' && e.format, e.kind !== 'song' && e.tracks.length && `${e.tracks.length} ${t.tracks}`].filter(Boolean).join(' · ')}
              </span>
              <span className="tl-date dim">{e.date || t.undated}</span>
            </li>
          ))}
        </ul>
      )}

      {view === 'years' && groupByYear(items).map(([y, list]) => (
        <section key={y} className="year-group">
          <h2 className="year">
            <Link to={href(`/${kind}?year=${y}`)}>{y}</Link>
          </h2>
          <ul className="ledger">
            {list.map((e) => {
              const desc = pick(e, 'description', lang);
              return (
                <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
                  <Link to={href(pathOf(e))} className="ledger-art">
                    {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
                  </Link>
                  <div className="ledger-main">
                    <div className="ledger-top">
                      <span className="acc">{e.accession}</span>
                      <span className="dim small">
                        {e.kind === 'album' && e.format && `${e.format} · `}
                        {e.date}
                      </span>
                    </div>
                    <Link to={href(pathOf(e))} className="ledger-title">
                      {titleOf(e, lang)}
                    </Link>
                    {desc.text && (
                      <p className="ledger-desc">
                        {desc.text} <FallbackNote show={desc.fallback} />
                      </p>
                    )}
                    <Tags tags={e.tags} />
                    <div className="ledger-foot dim small">
                      {t.added} {day(e.added)} · {t.updated} {day(e.updated)}
                      {e.kind !== 'song' && e.tracks.length > 0 && ` · ${e.tracks.length} ${t.tracks}`}
                    </div>
                  </div>
                  <div className="ledger-play">
                    <PlayButton entry={e} compact />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </article>
  );
}

export const Songs = () => <AudioShelf kind="songs" />;
export const Mixes = () => <AudioShelf kind="mixes" />;
export const Albums = () => <AudioShelf kind="albums" />;

export function News() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const [params] = useSearchParams();
  const year = params.get('year');
  const items = year ? a.news.filter((n) => n.date.startsWith(year)) : a.news;
  return (
    <article>
      <Crumbs trail={[{ label: t.news }]} />
      <header className="page-head">
        <h1>{t.news}</h1>
        <p className="small">
          <a href={lang === 'ja' ? '/feeds/news-ja.xml' : '/feeds/news.xml'} className="rss-link">
            {t.rssFeed}
          </a>
        </p>
      </header>
      {groupByYear(items).map(([y, list]) => (
        <section key={y} className="year-group">
          <h2 className="year">{y}</h2>
          <ul className="index-list">
            {list.map((n) => (
              <li key={n.slug}>
                <span className="acc">{n.accession}</span>
                <span className="dim">{n.date}</span>
                <Link to={href(pathOf(n))}>{titleOf(n, lang)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

export function Bands() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  return (
    <article>
      <Crumbs trail={[{ label: t.bands }]} />
      <header className="page-head">
        <h1>{t.bands}</h1>
      </header>
      <ul className="ledger">
        {a.bands.map((b) => {
          const d = pick(b, 'description', lang);
          return (
            <li key={b.slug}>
              <div className="ledger-main">
                <div className="ledger-top">
                  <span className="acc">{b.accession}</span>
                  {b.years && <span className="dim small">{b.years}</span>}
                </div>
                <Link to={href(pathOf(b))} className="ledger-title">
                  {titleOf(b, lang)}
                </Link>
                <p className="ledger-desc">
                  {d.text} <FallbackNote show={d.fallback} />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function Reads() {
  const a = useArchive();
  const t = useT();
  return (
    <article>
      <Crumbs trail={[{ label: t.reads }]} />
      <header className="page-head">
        <h1>{t.reads}</h1>
      </header>
      <ul className="index-list">
        {a.reads.map((r) => (
          <li key={r.url}>
            <span className="acc">{r.accession}</span>
            <a href={r.url} target="_blank" rel="noopener">
              {r.title} ↗
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}
