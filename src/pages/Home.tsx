import { useEffect, useState } from 'react';
import { START_SEEN } from './StartHere';
import Art from '../components/Art';
import { Link } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import type { Mix, Song } from '../content/types';
import { allEntries, day, pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { kindLabel, PlayButton, titleOf } from '../components/bits';

export default function Home() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const p = usePlayer();
  useEffect(() => {
    document.title = t.siteTitle;
  }, [t.siteTitle]);
  const recent = allEntries(a)
    .filter((e): e is Song | Mix => e.kind === 'song' || e.kind === 'mix')
    .slice(0, 8);
  const latest = a.news.slice(0, 6);
  const [newHere, setNewHere] = useState(() => !localStorage.getItem(START_SEEN));
  const dismiss = () => (localStorage.setItem(START_SEEN, '1'), setNewHere(false));

  return (
    <article className="home">
      {newHere && (
        <aside className="start-banner">
          <Link to={href('/start')}>
            {t.startBanner} <strong>{t.startHere} →</strong>
          </Link>
          <button className="linkish dim" onClick={dismiss} aria-label={t.dismiss}>
            ×
          </button>
        </aside>
      )}
      <blockquote className="epigraph">
        {a.site.epigraph.split('\n').map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        <footer>— {a.site.epigraph_by}</footer>
      </blockquote>

      <section>
        <h2>{t.latest}</h2>
        <ul className="shelf-grid">
          {recent.map((e) => (
            <li key={e.accession} className={p.isCurrent(e.accession) ? 'is-current' : ''}>
              <Link to={href(pathOf(e))} className="shelf-art">
                {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
              </Link>
              {e.audio && (
                <span className="shelf-play">
                  <PlayButton entry={e} compact />
                </span>
              )}
              <Link to={href(pathOf(e))} className="shelf-title">
                {titleOf(e, lang)}
              </Link>
              <span className="shelf-meta dim">
                {kindLabel(e.kind, t)} · {day(e.added)}
              </span>
            </li>
          ))}
        </ul>
        <p className="small">
          <Link to={href('/catalogue')}>→ {t.catalogue}</Link>
        </p>
      </section>

      <section>
        <h2>{t.latestNews}</h2>
        <table className="catalogue compact">
          <tbody>
            {latest.map((n) => (
              <tr key={n.slug}>
                <td className="dim nowrap">{n.date}</td>
                <td className="acc hide-mobile">{n.accession}</td>
                <td className="dim">{kindLabel('news', t)}</td>
                <td>
                  <Link to={href(pathOf(n))}>{titleOf(n, lang)}</Link>
                </td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small">
          <Link to={href('/news')}>→ {t.news}</Link>
        </p>
      </section>
    </article>
  );
}
