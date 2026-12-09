import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { Crumbs, titleOf } from '../components/bits';
import ShowList from '../components/ShowList';
import { useHref, useLang, useT } from '../i18n/lang';

/** Every show, newest first: filter by band (?band=slug, or a plain name such as Solo) and by text. */
export default function Shows() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const [params, setParams] = useSearchParams();
  const band = params.get('band') ?? '';
  const q = params.get('q') ?? '';
  useEffect(() => {
    document.title = `${t.shows} — ${t.siteTitle}`;
  }, [t.shows, t.siteTitle]);
  const all = a.shows ?? [];

  // Acts on the bill: bands in the archive (in their own order), then plain names by count
  const counts = new Map<string, number>();
  for (const s of all) for (const b of s.bands) counts.set(b, (counts.get(b) ?? 0) + 1);
  const known = a.bands.filter((b) => counts.has(b.slug)).map((b) => ({ key: b.slug, label: titleOf(b, lang), n: counts.get(b.slug)! }));
  const plain = [...counts]
    .filter(([k]) => !a.bands.some((b) => b.slug === k))
    .sort((x, y) => y[1] - x[1])
    .map(([k, n]) => ({ key: k, label: k, n }));
  const acts = [...known, ...plain];

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter(
    (s) =>
      (!band || s.bands.includes(band)) &&
      words.every((w) => [s.date, s.venue, s.city, s.event, s.bands.join(' '), s.setlist].join(' ').toLowerCase().includes(w)),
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
  const cities = new Set(all.map((s) => s.city.split(',')[0].trim()).filter(Boolean));
  const venues = new Set(all.map((s) => `${s.venue}|${s.city}`).filter((v) => !v.startsWith('|')));

  return (
    <article>
      <Crumbs trail={[{ label: t.shows }]} />
      <header className="page-head">
        <h1>{t.shows}</h1>
        {all.length > 0 && (
          <p className="dim">
            {lang === 'ja'
              ? `${years[0]}–${years.at(-1)} · ${all.length}本 · ${venues.size}会場 · ${cities.size}都市`
              : `${years[0]}–${years.at(-1)} · ${all.length} shows · ${venues.size} venues · ${cities.size} cities`}
          </p>
        )}
        <p className="shows-intro">
          {lang === 'ja' ? (
            <>
              自分が出演したライブだけの記録です。どのバンドも、僕抜きでやったライブはここに載っていません。記録が残っているものだけなので、抜けているライブも確実にあります。僕のライブを観た記憶があれば、ぜひ<Link to={href('/contact')}>教えてください</Link>！
            </>
          ) : (
            <>
              This list reflects my personal performance history only: all the groups listed have played other shows without me, which aren’t listed. These are
              only the shows I have a record of, and some are definitely missing. If you remember seeing me play, please <Link to={href('/contact')}>let me know</Link>!
            </>
          )}
        </p>
      </header>

      <div className="shows-controls">
        <div className="show-acts" role="group" aria-label={t.bands}>
          <button className={!band ? 'is-on' : ''} aria-pressed={!band} onClick={() => set('band', '')}>
            {lang === 'ja' ? 'すべて' : 'All'} <span className="dim">{all.length}</span>
          </button>
          {acts.map((x) => (
            <button key={x.key} className={band === x.key ? 'is-on' : ''} aria-pressed={band === x.key} onClick={() => set('band', band === x.key ? '' : x.key)}>
              {x.label} <span className="dim">{x.n}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="shows-search"
          value={q}
          placeholder={lang === 'ja' ? '会場・都市・イベントで絞り込み' : 'Filter by venue, city, event…'}
          aria-label={lang === 'ja' ? '絞り込み' : 'Filter shows'}
          onChange={(e) => set('q', e.target.value)}
        />
      </div>

      {(band || q) && (
        <p className="dim small">
          {shown.length} / {all.length}
        </p>
      )}
      {shown.length ? <ShowList shows={shown} /> : <p className="dim">{lang === 'ja' ? '該当なし' : 'No shows match.'}</p>}
    </article>
  );
}
