import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import { useArchive } from '../content/ArchiveContext';
import { entryKey, usePlays } from '../content/plays';
import { artistNames } from '../content/artists';
import type { Album, Mix, Playable, Track } from '../content/types';
import { day, groupByYear, pathOf, shuffled } from '../content/util';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { ShuffleMenu } from '../player/PlayerBar';
import { ShuffleIcon } from '../components/icons';
import { toItem, trackItems } from '../player/toItem';
import { Crumbs, FallbackNote, Md, PlayButton, Tags, titleOf } from '../components/bits';

const VIEWS = ['wall', 'years', 'list'] as const;
const SORTS = ['new', 'old', 'title', 'plays'] as const;
type View = (typeof VIEWS)[number];
type Sort = (typeof SORTS)[number];
/** Seasons come from the mixes' tags; "fall" counts as autumn */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
type Season = (typeof SEASONS)[number];
const seasonOf = (e: Playable): Season[] => SEASONS.filter((s) => e.tags.some((t) => t.toLowerCase() === s || (s === 'autumn' && t.toLowerCase() === 'fall')));
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];
/** A–Z by the English title (romaji in Japanese too), digits and the rest under # */
const letterOf = (e: Playable) => {
  const c = (e.title || '').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
};

/** For finding in tracklists: lower case, no accents (é → e), punctuation as spaces */
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The search box for tracklists: typing updates ?q= (replacing history, so Back leaves the page) */
function FindBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const id = window.setTimeout(() => onChange(text), 200);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <span className="find-box">
      <input
        type="search"
        value={text}
        placeholder={label}
        aria-label={label}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.stopPropagation();
            setText('');
            onChange('');
          }
        }}
      />
      {text && (
        <button
          className="find-clear"
          aria-label="×"
          onClick={() => {
            setText('');
            onChange('');
          }}
        >
          ×
        </button>
      )}
    </span>
  );
}

type JumpMode = '123' | 'abc';
/** Which the jump bar shows, years (123) or letters (ABC): a chosen group decides, else ?jump=, else the last choice */
function useJumpMode(kind: string, year: string | null, letter: string | null): [JumpMode, (m: JumpMode) => void] {
  const [params, setParams] = useSearchParams();
  const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(`tmw.${kind}.jump`);
  const mode: JumpMode = letter ? 'abc' : year ? '123' : params.get('jump') === 'abc' || (!params.get('jump') && stored === 'abc') ? 'abc' : '123';
  const setMode = (m: JumpMode) => {
    localStorage.setItem(`tmw.${kind}.jump`, m);
    const next = new URLSearchParams(params);
    next.delete('year');
    next.delete('letter');
    next.set('jump', m);
    setParams(next, { replace: true });
  };
  return [mode, setMode];
}

/**
 * Between Play all and the view buttons: a timeline of years (123, newest first) or the alphabet (ABC)
 * to jump to a group.
 * Always one row: when it doesn't fit it side-scrolls, with ‹ › at the ends and the chosen key kept in view.
 */
function JumpBar({ all, mode, setMode, year, letter }: { all: Playable[]; mode: JumpMode; setMode: (m: JumpMode) => void; year: string | null; letter: string | null }) {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const go = (k: 'year' | 'letter' | null, v?: string) => {
    const next = new URLSearchParams(params);
    next.delete('year');
    next.delete('letter');
    if (k && v) next.set(k, v);
    setParams(next);
  };
  const count = new Map<string, number>();
  for (const e of all) {
    const k = mode === 'abc' ? letterOf(e) : e.date.slice(0, 4);
    if (k) count.set(k, (count.get(k) ?? 0) + 1);
  }
  // Every year from this one back to the first, so gaps show as greyed-out years on the timeline
  const ys = [...count.keys()].map(Number).filter(Boolean);
  const top = Math.max(new Date().getFullYear(), ...ys);
  const years = ys.length ? Array.from({ length: top - Math.min(...ys) + 1 }, (_, i) => String(top - i)) : [];
  const keys = mode === 'abc' ? LETTERS : years;
  const on = mode === 'abc' ? letter : year;

  const row = useRef<HTMLSpanElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = () => {
    const r = row.current;
    if (r) setEdge({ l: r.scrollLeft > 2, r: r.scrollLeft + r.clientWidth < r.scrollWidth - 2 });
  };
  useEffect(() => {
    const r = row.current, b = r?.querySelector<HTMLElement>('.is-on');
    if (r && b && r.scrollWidth > r.clientWidth) r.scrollLeft = b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2;
    measure();
  }, [on, mode]);
  useEffect(() => {
    const r = row.current;
    if (!r || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(r);
    return () => ro.disconnect();
  }, []);
  const step = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.7, behavior: 'smooth' });
  const overflow = edge.l || edge.r;

  return (
    <nav className="jump-bar" aria-label={mode === 'abc' ? t.jumpLetter : t.jumpYear}>
      <span className="seg jump-mode" role="group">
        <button className={mode === '123' ? 'is-on' : ''} aria-pressed={mode === '123'} onClick={() => setMode('123')} title={t.jumpYear}>
          123
        </button>
        <button className={mode === 'abc' ? 'is-on' : ''} aria-pressed={mode === 'abc'} onClick={() => setMode('abc')} title={t.jumpLetter}>
          ABC
        </button>
      </span>
      <span className={`jump-scroll${edge.l ? ' can-l' : ''}${edge.r ? ' can-r' : ''}`}>
        <button className="jump-arrow is-l" onClick={() => step(-1)} aria-label="‹" tabIndex={-1} hidden={!overflow} disabled={!edge.l}>
          ‹
        </button>
        <span ref={row} className={`jump-keys is-${mode}`} onScroll={measure}>
          <button className={!on ? 'is-on' : ''} aria-pressed={!on} onClick={() => go(null)}>
            {t.jumpAll}
          </button>
          {keys.map((k) => {
            const n = count.get(k) ?? 0;
            return (
              <button key={k} className={on === k ? 'is-on' : ''} aria-pressed={on === k} disabled={!n} title={n ? `${k} · ${n}` : undefined} onClick={() => go(mode === 'abc' ? 'letter' : 'year', k)}>
                {k}
              </button>
            );
          })}
        </span>
        <button className="jump-arrow is-r" onClick={() => step(1)} aria-label="›" tabIndex={-1} hidden={!overflow} disabled={!edge.r}>
          ›
        </button>
      </span>
    </nav>
  );
}

/** Playable entries: by year (ledger), a wall of artwork, or a tight list; filterable with ?year= */
function AudioShelf({ kind }: { kind: 'songs' | 'mixes' | 'albums' }) {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();
  const year = params.get('year');
  const letter = params.get('letter');
  const all: Playable[] = kind === 'songs' ? a.songs : kind === 'albums' ? (a.albums ?? []) : a.mixes;
  const audioOnly = params.get('audio') === '1';
  const series = kind === 'mixes' ? (params.get('series') ?? '') : '';
  const season = kind === 'mixes' && SEASONS.includes(params.get('season') as Season) ? (params.get('season') as Season) : null;
  const seasonCount = new Map<Season, number>();
  if (kind === 'mixes') for (const e of all) for (const x of seasonOf(e)) seasonCount.set(x, (seasonCount.get(x) ?? 0) + 1);
  // Series in use, biggest first: [name, how many]
  const seriesList =
    kind === 'mixes'
      ? [...(all as Mix[]).reduce((m, e) => (e.series ? m.set(e.series, (m.get(e.series) ?? 0) + 1) : m), new Map<string, number>())].sort(
          (x, y) => y[1] - x[1] || x[0].localeCompare(y[0]),
        )
      : [];
  const q = params.get('q') ?? '';
  const hasTracks = kind !== 'songs';
  const someSilent = all.some((e) => !e.audio);
  // Find in tracklists: every word must appear in the track's artist or title (or the mix's own title)
  const words = hasTracks ? fold(q).split(' ').filter(Boolean) : [];
  const hits = new Map<string, Track[]>();
  if (words.length)
    for (const e of all as (Mix | Album)[]) {
      const found = e.tracks.filter((tr) => {
        const hay = fold(`${artistNames(a, tr.artist)} ${tr.title}`);
        return words.every((w) => hay.includes(w));
      });
      const own = words.every((w) => fold(`${e.title} ${e.title_ja ?? ''}`).includes(w));
      if (found.length || own) hits.set(e.accession, found);
    }
  const items = all.filter(
    (e) =>
      (!year || e.date.startsWith(year)) &&
      (!letter || letterOf(e) === letter) &&
      (!audioOnly || e.audio) &&
      (!series || (e as Mix).series === series) &&
      (!season || seasonOf(e).includes(season)) &&
      (!words.length || hits.has(e.accession)),
  );
  const note = series ? (a.series ?? []).find((x) => x.name === series) : undefined;
  const seriesNote = (note && ((lang === 'ja' ? note.blurb_ja || note.blurb : note.blurb || note.blurb_ja) || '').trim()) || '';
  const seasonName = season ? t[season] : '';
  const group = [year || letter, series, seasonName].filter(Boolean).join(' · ');
  const filtered = !!(group || audioOnly || words.length);
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const [jumpMode, setJumpMode] = useJumpMode(kind, year, letter);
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
  const stats = usePlays();
  const playsOf = (e: Playable) => stats?.counts.get(entryKey(e))?.[0] ?? 0;
  const sorted = [...items].sort((x, y) => {
    // Most played (all time); ties, and anything not yet played, newest first
    if (sort === 'plays') return playsOf(y) - playsOf(x) || y.date.localeCompare(x.date) || x.accession.localeCompare(y.accession, undefined, { numeric: true });
    if (sort === 'title') return titleOf(x, lang).localeCompare(titleOf(y, lang), lang, { sensitivity: 'base', ignorePunctuation: true });
    if (!x.date !== !y.date) return x.date ? -1 : 1; // undated last either way
    // Same day (a series made together): the catalogue number runs the same way as the dates,
    // so newest first reads IV III II I and oldest first I II III IV
    const [first, second] = sort === 'old' ? [x, y] : [y, x];
    return first.date.localeCompare(second.date) || first.accession.localeCompare(second.accession, undefined, { numeric: true });
  });
  const playable = (view === 'years' ? items : sorted).filter((e) => e.audio);
  const blurb = kind === 'albums' ? t.albumsBlurb : kind === 'songs' ? (lang === 'ja' ? 'デモ、スケッチ、カバーなど' : 'demos, sketches, covers, etc.') : lang === 'ja' ? '音と色の小さなタイムカプセル' : 'little time capsules of sound and color';

  return (
    <article>
      {/* Always two levels (Mixes / All, Mixes / 2009, Mixes / H), so picking a group doesn't shift the page */}
      <Crumbs trail={[{ label, to: `/${kind}` }, { label: group || t.jumpAll }]} />
      <header className="page-head">
        <h1>
          {label}
          {group && <span className="dim"> / {group}</span>}
        </h1>
        <p className="dim">{blurb}</p>
        {seriesNote && (
          <div className="series-blurb">
            <Md md={seriesNote} />
          </div>
        )}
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
            {filtered ? t.ofTotal.replace('{n}', String(items.length)).replace('{all}', String(all.length)) : items.length} {t.entries}
          </span>
          {kind === 'mixes' && !filtered && (
            <Link className="small" to={href('/repeats')}>
              {t.repeats} →
            </Link>
          )}
          {filtered && (
            <button
              className="linkish small clear-filter"
              onClick={() => {
                const next = new URLSearchParams(params);
                for (const k of ['year', 'letter', 'audio', 'q', 'series', 'season']) next.delete(k);
                setParams(next);
              }}
            >
              × {t.clearFilter}
            </button>
          )}
        </div>
      </header>

      <JumpBar all={all} mode={jumpMode} setMode={setJumpMode} year={year} letter={letter} />

      {(hasTracks || someSilent || seriesList.length > 0 || seasonCount.size > 0) && (
        <div className="shelf-filters">
          {hasTracks && <FindBox value={q} onChange={(v) => setParam('q', v.trim() ? v : '')} label={t.findInTracklists} />}
          {(seriesList.length > 0 || seasonCount.size > 0) && (
            // One picker for series and seasons, so two can't be combined into an empty list
            <select
              className={`series-pick${series || season ? ' is-on' : ''}`}
              value={season ? `season:${season}` : series}
              onChange={(e) => {
                const v = e.target.value;
                const next = new URLSearchParams(params);
                next.delete('series');
                next.delete('season');
                if (v.startsWith('season:')) next.set('season', v.slice(7));
                else if (v) next.set('series', v);
                setParams(next, { replace: true });
              }}
              aria-label={t.series}
            >
              <option value="">{t.allSeries}</option>
              {seasonCount.size > 0 && (
                <optgroup label={t.season}>
                  {SEASONS.filter((x) => seasonCount.get(x)).map((x) => (
                    <option key={x} value={`season:${x}`}>
                      {t[x]} ({seasonCount.get(x)})
                    </option>
                  ))}
                </optgroup>
              )}
              {seriesList.length > 0 && (
                <optgroup label={t.series}>
                  {seriesList.map(([name, n]) => (
                    <option key={name} value={name}>
                      {name} ({n})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
          {someSilent && (
            <button className={`toggle-chip${audioOnly ? ' is-on' : ''}`} aria-pressed={audioOnly} onClick={() => setParam('audio', audioOnly ? '' : '1')}>
              <span className="chip-box" aria-hidden="true">{audioOnly ? '✓' : ''}</span>
              {t.hasAudio}
            </button>
          )}
        </div>
      )}

      <div className="shelf-controls" role="toolbar" aria-label={t.viewAs}>
        {!words.length && (
          <span className="seg" role="group" aria-label={t.viewAs}>
            {VIEWS.map((v) => (
              <button key={v} className={view === v ? 'is-on' : ''} aria-pressed={view === v} onClick={() => setOpt('view', v)}>
                {v === 'years' ? t.viewYears : v === 'wall' ? t.viewWall : t.viewList}
              </button>
            ))}
          </span>
        )}
        {(view !== 'years' || words.length > 0) && (
          <span className="seg" role="group" aria-label={t.sortBy}>
            {SORTS.map((o) => (
              <button key={o} className={sort === o ? 'is-on' : ''} aria-pressed={sort === o} onClick={() => setOpt('sort', o)}>
                {o === 'new' ? t.sortNew : o === 'old' ? t.sortOld : o === 'title' ? t.sortTitle : t.sortPlays}
              </button>
            ))}
          </span>
        )}
      </div>

      {words.length > 0 && (
        <ul className="find-results">
          {items.length === 0 && <li className="dim">{t.findNothing}</li>}
          {sorted.map((e) => {
            const found = hits.get(e.accession) ?? [];
            return (
              <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
                <Link to={href(pathOf(e))} className="fr-art" tabIndex={-1} aria-hidden="true">
                  {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
                </Link>
                <div className="fr-main">
                  <div className="fr-head">
                    <Link to={href(pathOf(e))} className="fr-title">
                      {titleOf(e, lang)}
                    </Link>
                    <span className="dim small">{e.date ? e.date.slice(0, 4) : t.undated}</span>
                    {e.audio && <PlayButton entry={e} compact />}
                  </div>
                  {found.length > 0 && (
                    <ol className="fr-tracks">
                      {found.map((tr) => (
                        <li key={tr.n}>
                          <Link to={href(`${pathOf(e)}?t=${tr.n}`)}>
                            <span className="acc">{String(tr.n).padStart(2, '0')}</span> {[tr.artist, tr.title].filter(Boolean).join(' – ')}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!words.length && view === 'wall' && (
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

      {!words.length && view === 'list' && (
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
              <span className="tl-plays dim" title={t.playsAllTime}>
                {e.audio && stats ? (n => (n ? (n === 1 ? t.playsOne : t.playsCount.replace('{n}', n.toLocaleString())) : '–'))(playsOf(e)) : ''}
              </span>
              <span className="tl-date dim">{e.date || t.undated}</span>
            </li>
          ))}
        </ul>
      )}

      {!words.length && view === 'years' && groupByYear(items).map(([y, list]) => (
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
