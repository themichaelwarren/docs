import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import { useArchive } from '../content/ArchiveContext';
import type { Hero } from '../content/types';
import { Crumbs, Md } from '../components/bits';
import { useLang, useT } from '../i18n/lang';

/**
 * The Hero Wall, after the photos that used to be taped above the desk: a tight wall of faces in their own order,
 * teachers among them. A tile opens the person's note and the photo's credit (?h=HERO-003 opens that one).
 */
export default function Heroes() {
  const a = useArchive();
  const t = useT();
  const ja = useLang() === 'ja';
  const [params, setParams] = useSearchParams();
  const only = params.get('only') === 'teachers';
  const open = params.get('h');
  const all = a.heroes ?? [];
  const shown = only ? all.filter((h) => h.group === 'teachers') : all;
  const current = all.find((h) => h.accession === open);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    document.title = `${t.heroWall} — ${t.siteTitle}`;
  }, [t.heroWall, t.siteTitle]);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (current && !d.open) d.showModal();
    if (!current && d.open) d.close();
  }, [current]);

  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: k === 'only' },
    );
  const name = (h: Hero) => (ja && h.name_ja) || h.name;
  const teachers = all.filter((h) => h.group === 'teachers').length;

  return (
    <article className="heroes">
      <Crumbs trail={[{ label: t.heroWall }]} />
      <header className="page-head">
        <h1>{t.heroWall}</h1>
        <p className="dim">{t.heroWallBlurb}</p>
        {teachers > 0 && (
          <div className="show-acts" role="group">
            <button className={!only ? 'is-on' : ''} aria-pressed={!only} onClick={() => set('only', '')}>
              {ja ? 'すべて' : 'Everyone'} <span className="dim">{all.length}</span>
            </button>
            <button className={only ? 'is-on' : ''} aria-pressed={only} onClick={() => set('only', only ? '' : 'teachers')}>
              {t.teachers} <span className="dim">{teachers}</span>
            </button>
          </div>
        )}
      </header>

      {/* While the wall is still being built: the 2012 printed one, as a collage. Click for it full size. */}
      {!only && (
        <figure className="hero-collage">
          <a href="/img/hero-wall-2012.jpg" target="_blank" rel="noopener">
            <img src="/img/hero-wall-2012.jpg" alt={t.heroCollage} width={2400} height={1081} />
          </a>
          <figcaption className="dim small">{t.heroCollage}</figcaption>
        </figure>
      )}

      <ul className="hero-wall">
        {shown.map((h) => (
          <li key={h.accession}>
            <button className={`hero-tile${h.image ? '' : ' no-photo'}`} onClick={() => set('h', h.accession)} aria-label={name(h)}>
              {h.image ? <Art src={h.image} alt="" loading="lazy" /> : <span className="hero-initial">{name(h)}</span>}
              <span className="hero-name">{name(h)}</span>
            </button>
          </li>
        ))}
      </ul>

      <dialog ref={dlg} className="hero-dialog" onClose={() => open && set('h', '')} onClick={(e) => e.target === dlg.current && dlg.current?.close()}>
        {current && <HeroCard h={current} ja={ja} onClose={() => dlg.current?.close()} />}
      </dialog>
    </article>
  );
}

function HeroCard({ h, ja, onClose }: { h: Hero; ja: boolean; onClose: () => void }) {
  const t = useT();
  const [big, setBig] = useState(false);
  const note = (ja && h.note_ja.trim()) || h.note;
  return (
    <div className="hero-card">
      <button className="hero-close linkish" onClick={onClose} aria-label={t.close}>
        ×
      </button>
      {h.image && <Art className={big ? 'is-big' : ''} src={h.image} size={1200} alt={h.name} onClick={() => setBig((b) => !b)} />}
      <div className="hero-text">
        <h2>
          {(ja && h.name_ja) || h.name}
          {ja && h.name_ja && h.name_ja !== h.name && <span className="dim small"> {h.name}</span>}
          {!ja && h.name_ja && <span className="dim small" lang="ja"> {h.name_ja}</span>}
        </h2>
        {(h.years || h.group === 'teachers') && <p className="dim small">{[h.group === 'teachers' ? t.teacher : '', h.years].filter(Boolean).join(' · ')}</p>}
        {note.trim() && <Md md={note} />}
        {h.credit && (
          <p className="hero-credit dim small">
            {t.photo}:{' '}
            {h.credit_url ? (
              <a href={h.credit_url} target="_blank" rel="noopener">
                {h.credit}
              </a>
            ) : (
              h.credit
            )}
          </p>
        )}
      </div>
    </div>
  );
}
