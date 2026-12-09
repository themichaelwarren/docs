import { useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useArchive, useArchiveSettled } from '../content/ArchiveContext';
import { buildIndex, search } from '../content/search';
import { pathOf, stamp } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { kindLabel } from '../components/bits';

/**
 * A missing card from the catalogue: shows what was asked for, guesses at
 * what was meant (search on the words in the URL), and offers a random pull.
 */
export default function NotFound() {
  // Until the live archive is in, a missing page may just not be loaded yet: show nothing rather than a flash of 404
  return useArchiveSettled() ? <Missing /> : null;
}

function Missing() {
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const nav = useNavigate();
  const loc = useLocation();
  const a = useArchive();

  useEffect(() => {
    document.title = `404 — ${t.siteTitle}`;
  }, [t.siteTitle]);

  const requested = decodeURIComponent(loc.pathname);
  const words = requested
    .replace(/^\/(en|ja)/, '')
    .split(/[/\-_.\s]+/)
    .filter((w) => w.length > 2 && !/^(songs|mixes|news|bands|tags|html|\d+)$/i.test(w));

  const guesses = useMemo(() => {
    const index = buildIndex(a, lang);
    const seen = new Set<string>();
    const out = [];
    for (const w of words) {
      for (const h of search(index, w, 6)) {
        if (h.kind === 'read' || seen.has(h.href)) continue;
        seen.add(h.href);
        out.push(h);
      }
    }
    return out.slice(0, 5);
  }, [a, lang, words.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps

  const pullRandom = () => {
    const pool = [...a.songs, ...a.mixes];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) nav(href(pathOf(pick)));
  };

  return (
    <article className="nf">
      <p className="nf-kicker acc">404 · {lang === 'ja' ? 'アーカイブに見当たりません' : 'not in the archive'}</p>

      <div className="nf-card" aria-label="catalogue card">
        <div className="nf-hole" aria-hidden="true" />
        <dl>
          <div>
            <dt>{lang === 'ja' ? '請求' : 'Requested'}</dt>
            <dd className="nf-path">{requested}</dd>
          </div>
          <div>
            <dt>No.</dt>
            <dd>———</dd>
          </div>
          <div>
            <dt>{lang === 'ja' ? '状態' : 'Status'}</dt>
            <dd>{lang === 'ja' ? '未登録・移動・または紛失' : 'never filed, moved, or lost behind the cabinet'}</dd>
          </div>
          <div>
            <dt>{lang === 'ja' ? '照会日時' : 'Checked'}</dt>
            <dd>
              {stamp(new Date().toISOString())} {t.timezone}
            </dd>
          </div>
        </dl>
        <div className="nf-stamp" aria-hidden="true">
          {lang === 'ja' ? '欠番' : 'MISSING'}
        </div>
      </div>

      {guesses.length > 0 && (
        <section>
          <h2>{lang === 'ja' ? 'もしかして' : 'Perhaps you meant'}</h2>
          <ul className="index-list">
            {guesses.map((g) => (
              <li key={g.href}>
                <span className="acc">{g.accession}</span>
                <span className="dim small">{kindLabel(g.kind, t)}</span>
                <Link to={href(g.href)}>{g.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions nf-actions">
        <button className="play-btn" onClick={pullRandom}>
          ⇄ {lang === 'ja' ? 'ランダムに一枚' : 'Pull a random record'}
        </button>
        <Link to={href('/catalogue')}>{t.catalogue} →</Link>
        <Link to={href('/')}>{t.back} →</Link>
      </div>
      <p className="dim small">{lang === 'ja' ? '「/」キーで検索できます。' : 'Or press / to search everything.'}</p>
    </article>
  );
}
