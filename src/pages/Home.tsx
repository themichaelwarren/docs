import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { allEntries, day, pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { kindLabel, PlayButton, titleOf } from '../components/bits';

export default function Home() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  useEffect(() => {
    document.title = t.siteTitle;
  }, [t.siteTitle]);
  const recent = allEntries(a).slice(0, 8);
  const latest = a.news.slice(0, 6);

  return (
    <article className="home">
      <blockquote className="epigraph">
        {a.site.epigraph.split('\n').map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        <footer>— {a.site.epigraph_by}</footer>
      </blockquote>

      <section>
        <h2>{t.latest}</h2>
        <table className="catalogue compact">
          <tbody>
            {recent.map((e) => (
              <tr key={e.accession}>
                <td className="dim nowrap">{day(e.added)}</td>
                <td className="acc hide-mobile">{e.accession}</td>
                <td className="dim">{kindLabel(e.kind, t)}</td>
                <td>
                  <Link to={href(pathOf(e))}>{titleOf(e, lang)}</Link>
                </td>
                <td>{(e.kind === 'song' || e.kind === 'mix') && <PlayButton entry={e} compact />}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
