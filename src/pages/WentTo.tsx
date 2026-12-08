import { Fragment, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Went } from '../content/types';
import { Crumbs, Md } from '../components/bits';
import { monthDay } from '../components/ShowList';
import { useLang, useT } from '../i18n/lang';

/** Concerts Michael went to (the shows he played are on Shows), newest first: filter by artist (?artist=) and text (?q=). */
export default function WentTo() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const ja = lang === 'ja';
  const [params, setParams] = useSearchParams();
  const artist = params.get('artist') ?? '';
  const q = params.get('q') ?? '';
  useEffect(() => {
    document.title = `${t.wentTo} — ${t.siteTitle}`;
  }, [t.wentTo, t.siteTitle]);
  const all = a.went ?? [];

  // Artists seen more than once get a button; the rest are a search away
  const counts = new Map<string, number>();
  for (const s of all) for (const x of s.artists) counts.set(x, (counts.get(x) ?? 0) + 1);
  const often = [...counts].filter(([, n]) => n > 1).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter(
    (s) => (!artist || s.artists.includes(artist)) && words.every((w) => [s.date, s.venue, s.city, s.artists.join(' '), s.notes].join(' ').toLowerCase().includes(w)),
  );
  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );
  const years = all.map((s) => s.date.slice(0, 4)).sort();
  const venues = new Set(all.map((s) => `${s.venue}|${s.city}`).filter((v) => !v.startsWith('|')));

  const byYear = new Map<string, Went[]>();
  for (const s of shown) {
    const y = s.date.slice(0, 4);
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y)!.push(s);
  }

  return (
    <article>
      <Crumbs trail={[{ label: t.wentTo }]} />
      <header className="page-head">
        <h1>{t.wentTo}</h1>
        {all.length > 0 && (
          <p className="dim">
            {ja
              ? `${years[0]}–${years.at(-1)} · ${all.length}本 · ${counts.size}組 · ${venues.size}会場`
              : `${years[0]}–${years.at(-1)} · ${all.length} concerts · ${counts.size} artists · ${venues.size} venues`}
          </p>
        )}
        <p className="dim small">{t.wentToNote}</p>
      </header>

      <div className="shows-controls">
        {often.length > 0 && (
          <div className="show-acts" role="group" aria-label={ja ? 'アーティスト' : 'Artists'}>
            <button className={!artist ? 'is-on' : ''} aria-pressed={!artist} onClick={() => set('artist', '')}>
              {ja ? 'すべて' : 'All'} <span className="dim">{all.length}</span>
            </button>
            {often.map(([x, n]) => (
              <button key={x} className={artist === x ? 'is-on' : ''} aria-pressed={artist === x} onClick={() => set('artist', artist === x ? '' : x)}>
                {x} <span className="dim">{n}</span>
              </button>
            ))}
          </div>
        )}
        <input
          type="search"
          className="shows-search"
          value={q}
          placeholder={ja ? 'アーティスト・会場・都市で絞り込み' : 'Filter by artist, venue, city…'}
          aria-label={ja ? '絞り込み' : 'Filter concerts'}
          onChange={(e) => set('q', e.target.value)}
        />
      </div>

      {(artist || q) && (
        <p className="dim small">
          {shown.length} / {all.length}
        </p>
      )}
      {shown.length ? (
        <div className="show-list went-list">
          {[...byYear].map(([year, list]) => (
            <Fragment key={year}>
              <h3 className="show-year">
                {year} <span className="dim small">{list.length}</span>
              </h3>
              <ul>
                {list.map((s) => {
                  const line = (
                    <>
                      <span className="show-date">{monthDay(s.date, ja)}</span>
                      <span className="show-where">
                        <span className="show-venue">{s.artists.join(' / ')}</span>
                        {(s.venue || s.city) && <span className="dim"> · {[s.venue, s.city].filter(Boolean).join(' · ')}</span>}
                        {s.link && (
                          <>
                            {' '}
                            <a className="small" href={s.link} target="_blank" rel="noopener" title={s.link}>
                              ↗
                            </a>
                          </>
                        )}
                      </span>
                    </>
                  );
                  return (
                    <li key={s.accession || `${s.date}-${s.venue}`}>
                      {s.notes.trim() ? (
                        <details>
                          <summary>{line}</summary>
                          <Md md={s.notes} />
                        </details>
                      ) : (
                        <div className="show-row">{line}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Fragment>
          ))}
        </div>
      ) : (
        <p className="dim">{ja ? '該当なし' : 'Nothing matches.'}</p>
      )}
    </article>
  );
}
