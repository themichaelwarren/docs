import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { useHref, useLang, useT } from '../i18n/lang';
import { ImageSource, Logo } from '../components/bits';
import { frontLinks } from '../content/front';
import AdminEdit from '../components/AdminEdit';

/** Until Admin → Thoughts has any lines, this one stands in. */
const FALLBACK = { accession: '', text: 'it is important to be nice to everyone', text_ja: 'みんなに優しくすることが大切', by: '' };

/**
 * The front door, after the old honestpeople.org: a name, a line, and every room in the house as a stack of
 * plain labels over a photo picked at random (Admin → Images; ?bg=IMG-003 shows that one). Inside, the
 * site has its usual sidebar and search.
 */
export default function Splash() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const ja = lang === 'ja';
  const href = useHref();
  const [params] = useSearchParams();

  useEffect(() => {
    document.title = t.siteTitle;
  }, [t.siteTitle]);

  // Photos from Admin → Images, mix covers (whose caption links to the mix), or both, as Admin → Front page says;
  // with no setting, photos, and mix covers until there are any
  const pool = useMemo(() => {
    const imgs = (a.images ?? []).map((p) => ({ id: p.accession, src: p.image, caption: (ja && p.caption_ja) || p.caption, to: '', source: p.image_source, sourceUrl: p.image_source_url }));
    const covers = a.mixes.filter((m) => m.image).map((m) => ({ id: m.accession, src: m.image, caption: (ja && m.title_ja) || m.title, to: `/mixes/${m.slug}`, source: m.image_source, sourceUrl: m.image_source_url }));
    const mode = a.site.front_bg ?? (imgs.length ? 'photos' : 'mixes');
    const from = mode === 'both' ? [...imgs, ...covers] : mode === 'mixes' ? covers : imgs;
    return from.length ? from : covers;
  }, [a, ja]);
  const pick = (not?: string) => {
    const want = params.get('bg');
    const forced = want ? pool.find((p) => p.id === want) : undefined;
    if (forced) return forced;
    const from = pool.length > 1 ? pool.filter((p) => p.id !== not) : pool;
    return from[Math.floor(Math.random() * from.length)];
  };
  const [bg, setBg] = useState(() => pick());

  // One line from Admin → Thoughts per visit (?line=TH-003 shows that one), in this language when it has one
  const [line] = useState(() => {
    const all = a.thoughts ?? [];
    const want = params.get('line');
    return (want && all.find((x) => x.accession === want)) || all[Math.floor(Math.random() * all.length)] || FALLBACK;
  });
  const lineText = (ja ? line.text_ja || line.text : line.text || line.text_ja).trim();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!bg && pool.length) setBg(pick());
  }, [pool]); // eslint-disable-line react-hooks/exhaustive-deps

  const links = frontLinks(a, ja);

  return (
    <div className={`splash${shown ? ' has-bg' : ''}`}>
      {bg && (
        <img
          key={bg.src}
          className="splash-bg"
          src={bg.src}
          alt=""
          onLoad={() => setShown(true)}
          onError={() => setShown(false)}
        />
      )}
      <AdminEdit className="splash-box is-splash" />
      <main className="splash-col">
        <h1 className="splash-box splash-name" aria-label={t.siteTitle}>
          <Logo />
          <span>{t.archive}</span>
        </h1>
        <p className="splash-box splash-line">
          {lineText}
          {line.by && <span className="splash-by">{line.by}</span>}
        </p>
        <nav aria-label={t.siteTitle}>
          <ul>
            {links.map(({ to, label, outside }) => (
              <li key={to}>
                {outside ? (
                  <a className="splash-box splash-link" href={to} target="_blank" rel="noopener">
                    {label} ↗
                  </a>
                ) : (
                  <Link className="splash-box splash-link" to={href(to)}>
                    {label}
                  </Link>
                )}
              </li>
            ))}
            <li>
              <Link className="splash-box splash-link splash-lang" to={ja ? '/en' : '/ja'} lang={ja ? 'en' : 'ja'}>
                {ja ? 'English' : '日本語'}
              </Link>
            </li>
          </ul>
        </nav>
      </main>
      {bg && (
        <aside className="splash-foot">
          {bg.caption &&
            (bg.to ? (
              <Link className="splash-box splash-caption splash-caption-link" to={href(bg.to)}>
                {bg.caption} →
              </Link>
            ) : (
              <span className="splash-box splash-caption">{bg.caption}</span>
            ))}
          {(bg.source || bg.sourceUrl) && (
            <span className="splash-box splash-source">
              <ImageSource label={bg.source} url={bg.sourceUrl} />
            </span>
          )}
          {pool.length > 1 && (
            <button
              className="splash-box splash-next"
              onClick={() => {
                setShown(false);
                setBg(pick(bg.id));
              }}
              aria-label={ja ? '別の写真' : 'Another photo'}
              title={ja ? '別の写真' : 'Another photo'}
            >
              ↻
            </button>
          )}
        </aside>
      )}
    </div>
  );
}
