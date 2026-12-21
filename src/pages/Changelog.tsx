import { useEffect } from 'react';
import { useArchive } from '../content/ArchiveContext';
import { Crumbs, Md } from '../components/bits';
import { useLang, useT } from '../i18n/lang';

/** What changed on the site, newest first, a heading for each day. Japanese lines where there are some, else the English. */
export default function Changelog() {
  const a = useArchive();
  const t = useT();
  const ja = useLang() === 'ja';
  const list = a.changelog ?? [];
  useEffect(() => {
    document.title = `${t.changelog} — ${t.siteTitle}`;
  }, [t.changelog, t.siteTitle]);
  const days = new Map<string, typeof list>();
  for (const e of list) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return (
    <article>
      <Crumbs trail={[{ label: t.changelog }]} />
      <header className="page-head">
        <h1>{t.changelog}</h1>
      </header>
      <p className="dim">{t.changelogBlurb}</p>
      {!list.length && <p className="dim">{t.changelogEmpty}</p>}
      <div className="changelog">
        {[...days.entries()].map(([date, items]) => (
          <section key={date} className="changelog-day">
            <h2 className="acc">{date || '—'}</h2>
            <ul>
              {items.map((e) => (
                <li key={e.accession}>
                  <Md md={(ja && e.text_ja) || e.text || e.text_ja} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </article>
  );
}
