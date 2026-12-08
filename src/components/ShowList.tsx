import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Show } from '../content/types';
import { pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { Md, titleOf } from './bits';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2003-11-15" → "Nov 15" / "11月15日"; "2003-11" → "Nov"; a bare year shows nothing. */
export function monthDay(date: string, ja: boolean) {
  const [, m, d] = date.split('-').map(Number);
  if (!m) return '';
  if (ja) return d ? `${m}月${d}日` : `${m}月`;
  return d ? `${MONTHS[m - 1]} ${d}` : MONTHS[m - 1];
}

/**
 * Shows grouped by year, newest first: date, venue, city, the other acts on the bill (linked when
 * they're a band in the archive) and the event name. A setlist or notes open underneath.
 * `self` is the band whose page this is: left out, the rest read "with …". Without it every act shows.
 */
export default function ShowList({ shows, self }: { shows: Show[]; self?: string }) {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const ja = lang === 'ja';
  const bands = new Map(a.bands.map((b) => [b.slug, b]));
  const years = new Map<string, Show[]>();
  for (const s of shows) {
    const y = s.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push(s);
  }
  return (
    <div className="show-list">
      {[...years].map(([year, list]) => (
        <Fragment key={year}>
          <h3 className="show-year">
            {year} <span className="dim small">{list.length}</span>
          </h3>
          <ul>
            {list.map((s) => {
              const others = s.bands.filter((b) => b !== self);
              const extra = s.setlist.trim() || s.notes.trim();
              const line = (
                <>
                  <span className="show-date">{monthDay(s.date, ja)}</span>
                  <span className="show-where">
                    {s.venue && <span className="show-venue">{s.venue}</span>}
                    {s.city && <span className="dim"> · {s.city}</span>}
                    {others.length > 0 && (
                      <span className="dim">
                        {' '}
                        · {self ? `${t.showsWith} ` : ''}
                        {others.map((o, i) => {
                          const b = bands.get(o);
                          return (
                            <Fragment key={o}>
                              {i > 0 && ', '}
                              {b ? <Link to={href(pathOf(b))}>{titleOf(b, lang)}</Link> : o}
                            </Fragment>
                          );
                        })}
                      </span>
                    )}
                    {s.event && <span className="show-event small"> · {s.event}</span>}
                  </span>
                </>
              );
              return (
                <li key={s.accession || `${s.date}-${s.venue}`}>
                  {extra ? (
                    <details>
                      <summary>{line}</summary>
                      {s.setlist.trim() && (
                        <div className="show-setlist">
                          <div className="dim small">{t.setlist}</div>
                          <ol>
                            {s.setlist
                              .split('\n')
                              .map((l) => l.trim())
                              .filter(Boolean)
                              .map((l, i) => (
                                <li key={i}>{l}</li>
                              ))}
                          </ol>
                        </div>
                      )}
                      {s.notes.trim() && <Md md={s.notes} />}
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
  );
}
