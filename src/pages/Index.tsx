import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Entry, Mix, Song } from '../content/types';
import { usePlayer } from '../player/PlayerContext';
import { toItem, trackItems } from '../player/toItem';
import { ShuffleMenu } from '../player/PlayerBar';
import { ShuffleIcon } from '../components/icons';
import { allEntries, allTags, day, pathOf, shuffled, tagPath, yearOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { Crumbs, kindLabel, PlayButton, titleOf, useTagName } from '../components/bits';
import Art from '../components/Art';

const dateOf = (e: Entry) => ('date' in e ? e.date : '');

function EntryTable({ entries }: { entries: Entry[] }) {
  const t = useT();
  const lang = useLang();
  const href = useHref();
  return (
    <table className="catalogue">
      <thead>
        <tr>
          <th>No.</th>
          <th className="hide-mobile">{t.kindSong}/{t.kindMix}</th>
          <th></th>
          <th className="hide-mobile">{t.released}</th>
          <th className="hide-xs">{t.added}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={e.accession}>
            <td className="acc">{e.accession}</td>
            <td className="dim hide-mobile">{kindLabel(e.kind, t)}</td>
            <td>
              <Link to={href(pathOf(e))}>{titleOf(e, lang)}</Link>
            </td>
            <td className="dim nowrap hide-mobile">{dateOf(e) || '—'}</td>
            <td className="dim nowrap hide-xs">{day(e.added)}</td>
            <td>{(e.kind === 'song' || e.kind === 'mix' || e.kind === 'album') && e.audio && <PlayButton entry={e} compact />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Every record in one ledger, sortable. */
export function Catalogue() {
  const a = useArchive();
  const t = useT();
  const [sort, setSort] = useState<'added' | 'released' | 'accession'>('added');
  const [kind, setKind] = useState<string>('all');
  let entries = allEntries(a);
  if (kind !== 'all') entries = entries.filter((e) => e.kind === kind);
  if (sort === 'released') entries = [...entries].sort((x, y) => dateOf(y).localeCompare(dateOf(x)));
  if (sort === 'accession') entries = [...entries].sort((x, y) => x.accession.localeCompare(y.accession, undefined, { numeric: true }));
  return (
    <article>
      <Crumbs trail={[{ label: t.index }, { label: t.catalogue }]} />
      <header className="page-head">
        <h1>{t.catalogue}</h1>
        <div className="actions small">
          <span className="seg">
            {(['all', 'song', 'mix', 'album', 'news', 'band'] as const).map((k) => (
              <button key={k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
                {k === 'all' ? t.everything : kindLabel(k, t)}
              </button>
            ))}
          </span>
          <span className="seg">
            {(
              [
                ['added', t.sortAdded],
                ['released', t.sortReleased],
                ['accession', t.sortAccession],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={sort === k ? 'is-on' : ''} onClick={() => setSort(k)}>
                {l}
              </button>
            ))}
          </span>
          <span className="dim">
            {entries.length} {t.entries}
          </span>
        </div>
      </header>
      <EntryTable entries={entries} />
    </article>
  );
}

export function TagsIndex() {
  const a = useArchive();
  const t = useT();
  const href = useHref();
  const lang = useLang();
  const name = useTagName();
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') === 'az' ? 'az' : 'count';
  const tags = allTags(a);
  const max = tags[0]?.[1] ?? 1;
  const cloud = (list: [string, number][]) => (
    <ul className="tag-cloud">
      {list.map(([tag, n]) => (
        <li key={tag} style={{ fontSize: `${0.8 + (n / max) * 0.8}rem` }}>
          <Link to={href(tagPath(tag))}>
            #{name(tag)} <span className="dim small">{n}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  // A–Z: grouped under their first letter (anything not a–z under "#")
  const letters = new Map<string, [string, number][]>();
  const byName = lang === 'ja' ? [...tags].sort((p, q) => name(p[0]).localeCompare(name(q[0]), 'ja')) : [];
  if (sort === 'az' && lang !== 'ja')
    for (const x of [...tags].sort((p, q) => p[0].localeCompare(q[0], undefined, { sensitivity: 'base', numeric: true }))) {
      const c = x[0].normalize('NFKD')[0]?.toUpperCase() ?? '#';
      const k = /[A-Z]/.test(c) ? c : '#';
      letters.set(k, [...(letters.get(k) ?? []), x]);
    }
  return (
    <article>
      <Crumbs trail={[{ label: t.index, to: '/catalog' }, { label: t.tags }]} />
      <header className="page-head">
        <h1>{t.tags}</h1>
        <div className="actions small">
          <span className="seg">
            {(
              [
                ['count', t.sortCount],
                ['az', t.sortAZ],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={sort === k ? 'is-on' : ''} onClick={() => setParams(k === 'az' ? { sort: 'az' } : {}, { replace: true })}>
                {l}
              </button>
            ))}
          </span>
          <span className="dim">{tags.length}</span>
        </div>
      </header>
      {sort === 'count' ? (
        cloud(tags)
      ) : lang === 'ja' ? (
        cloud(byName)
      ) : (
        <div className="tag-letters">
          {[...letters.entries()]
            .sort(([x], [y]) => (x === '#' ? 1 : y === '#' ? -1 : x.localeCompare(y)))
            .map(([k, list]) => (
              <section key={k} className="tag-letter">
                <h2 className="acc">{k}</h2>
                {cloud(list)}
              </section>
            ))}
        </div>
      )}
    </article>
  );
}

export function TagPage() {
  const { tag = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const player = usePlayer();
  const entries = allEntries(a)
    .filter((e) => 'tags' in e && e.tags.includes(tag))
    .sort((x, y) => dateOf(y).localeCompare(dateOf(x)));
  const playable = entries.filter((e): e is Song | Mix => (e.kind === 'song' || e.kind === 'mix') && !!e.audio);
  // Every single track under this tag: each tagged song, plus each timed track of a tagged mix
  const tracks = playable.flatMap((e) => (e.kind === 'mix' ? trackItems(e, lang) : [toItem(e, lang)]));
  const hasMixTracks = tracks.length > playable.filter((e) => e.kind === 'song').length;
  const groups = (['mix', 'song', 'news'] as const).map((k) => [k, entries.filter((e) => e.kind === k)] as const).filter(([, l]) => l.length);
  const related = allTags(a)
    .filter(([other]) => other !== tag && entries.some((e) => 'tags' in e && e.tags.includes(other)))
    .slice(0, 12);
  const href = useHref();
  const name = useTagName();
  return (
    <article>
      <Crumbs trail={[{ label: t.tags, to: '/tags' }, { label: `#${name(tag)}` }]} />
      <header className="page-head">
        <h1>
          #{name(tag)} {name(tag) !== tag && <span className="dim small">#{tag}</span>}
        </h1>
        <div className="actions">
          {playable.length > 0 && (
            <button className="play-btn" onClick={() => player.playList(playable.map((e) => toItem(e, lang)))}>
              ▶ {t.playAll}
            </button>
          )}
          {(playable.length > 1 || tracks.length > 1) &&
            (hasMixTracks ? (
              <ShuffleMenu
                label={t.shuffle}
                className="linkish"
                options={[
                  { key: 'tracks', label: t.trackRadio, hint: `${lang === 'ja' ? '曲とミックスの中の1曲ずつ' : 'Songs, and single tracks from mixes'} · ${tracks.length}`, run: () => player.playList(shuffled(tracks)) },
                  { key: 'whole', label: lang === 'ja' ? 'まるごと' : 'Whole entries', hint: `${lang === 'ja' ? 'ミックスは丸ごと' : 'Full mixes and songs'} · ${playable.length}`, run: () => player.playList(shuffled(playable).map((e) => toItem(e, lang))) },
                ]}
              />
            ) : (
              <button className="linkish shuffle-btn" onClick={() => player.playList(shuffled(playable).map((e) => toItem(e, lang)))}>
                <ShuffleIcon className="ico" /> {t.shuffle}
              </button>
            ))}
          <span className="dim small">
            {entries.length} {t.entries}
            {entries.length > 0 && ` · ${dateOf(entries[entries.length - 1]).slice(0, 4)}–${dateOf(entries[0]).slice(0, 4)}`}
          </span>
        </div>
      </header>
      {groups.map(([k, list]) => (
        <section key={k}>
          <h2>
            {kindLabel(k, t)} <span className="dim small">{list.length}</span>
          </h2>
          {k === 'news' ? (
            <EntryTable entries={list} />
          ) : (
            <ul className="wall">
              {list.map((e) => (
                <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
                  <Link to={href(pathOf(e))} className="wall-art" tabIndex={-1} aria-hidden="true">
                    {'image' in e && e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
                  </Link>
                  {'audio' in e && e.audio && (
                    <span className="wall-play">
                      <PlayButton entry={e as Song | Mix} compact />
                    </span>
                  )}
                  <Link to={href(pathOf(e))} className="wall-title">
                    {titleOf(e, lang)}
                  </Link>
                  <span className="wall-meta dim">{dateOf(e) ? dateOf(e).slice(0, 4) : t.undated}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {related.length > 0 && (
        <section>
          <h2>{lang === 'ja' ? '一緒に使われるタグ' : 'Filed alongside'}</h2>
          <ul className="tags">
            {related.map(([r]) => (
              <li key={r}>
                <Link to={href(tagPath(r))}>#{name(r)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export function YearsIndex() {
  const a = useArchive();
  const t = useT();
  const href = useHref();
  const counts = new Map<string, number>();
  for (const e of allEntries(a)) {
    const d = dateOf(e);
    if (d) counts.set(yearOf(d), (counts.get(yearOf(d)) ?? 0) + 1);
  }
  const years = [...counts.entries()].sort((x, y) => y[0].localeCompare(x[0]));
  const max = Math.max(...counts.values());
  return (
    <article>
      <Crumbs trail={[{ label: t.index, to: '/catalog' }, { label: t.years }]} />
      <header className="page-head">
        <h1>{t.years}</h1>
      </header>
      <ul className="years">
        {years.map(([y, n]) => (
          <li key={y}>
            <Link to={href(`/years/${y}`)}>{y}</Link>
            <span className="bar" style={{ width: `${(n / max) * 100}%` }} />
            <span className="dim small">{n}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function YearPage() {
  const { year = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const entries = allEntries(a)
    .filter((e) => dateOf(e).startsWith(year))
    .sort((x, y) => dateOf(y).localeCompare(dateOf(x)));
  return (
    <article>
      <Crumbs trail={[{ label: t.index, to: '/catalog' }, { label: t.years, to: '/years' }, { label: year }]} />
      <header className="page-head">
        <h1>{year}</h1>
      </header>
      <EntryTable entries={entries} />
    </article>
  );
}
