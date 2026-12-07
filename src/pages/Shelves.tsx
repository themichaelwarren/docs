import { Link, useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import { useArchive } from '../content/ArchiveContext';
import type { Mix, Song } from '../content/types';
import { day, groupByYear, pathOf } from '../content/util';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { toItem } from '../player/toItem';
import { Crumbs, FallbackNote, PlayButton, SubscribeMenu, Tags, titleOf } from '../components/bits';

/** Ledger of playable entries, grouped by year, filterable with ?year= */
function AudioShelf({ kind }: { kind: 'songs' | 'mixes' }) {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  const [params] = useSearchParams();
  const year = params.get('year');
  const all: (Song | Mix)[] = kind === 'songs' ? a.songs : a.mixes;
  const items = year ? all.filter((e) => e.date.startsWith(year)) : all;
  const playable = items.filter((e) => e.audio);
  const label = kind === 'songs' ? t.songs : t.mixes;
  const blurb = kind === 'songs' ? (lang === 'ja' ? 'デモ、スケッチ、カバーなど' : 'demos, sketches, covers, etc.') : lang === 'ja' ? '音と色の小さなタイムカプセル' : 'little time capsules of sound and color';

  return (
    <article>
      <Crumbs trail={year ? [{ label, to: `/${kind}` }, { label: year }] : [{ label }]} />
      <header className="page-head">
        <h1>
          {label}
          {year && <span className="dim"> / {year}</span>}
        </h1>
        <p className="dim">{blurb}</p>
        <div className="actions">
          <button className="play-btn" onClick={() => player.playList(playable.map((e) => toItem(e, lang)))} disabled={!playable.length}>
            ▶ {t.playAll}
          </button>
          <button
            className="linkish"
            onClick={() =>
              player.playList(
                [...playable].sort(() => Math.random() - 0.5).map((e) => toItem(e, lang)),
              )
            }
          >
            ⇄ {t.shuffle}
          </button>
          {kind === 'mixes' && <SubscribeMenu />}
          <span className="dim small">
            {items.length} {t.entries}
          </span>
        </div>
      </header>

      {groupByYear(items).map(([y, list]) => (
        <section key={y} className="year-group">
          <h2 className="year">
            <Link to={href(`/${kind}?year=${y}`)}>{y}</Link>
          </h2>
          <ul className="ledger">
            {list.map((e) => {
              const desc = pick(e, 'description', lang);
              return (
                <li key={e.slug} className={player.isCurrent(e.accession) ? 'is-current' : ''}>
                  <Link to={href(pathOf(e))} className="ledger-art">
                    {e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
                  </Link>
                  <div className="ledger-main">
                    <div className="ledger-top">
                      <span className="acc">{e.accession}</span>
                      <span className="dim small">{e.date}</span>
                    </div>
                    <Link to={href(pathOf(e))} className="ledger-title">
                      {titleOf(e, lang)}
                    </Link>
                    {desc.text && (
                      <p className="ledger-desc">
                        {desc.text} <FallbackNote show={desc.fallback} />
                      </p>
                    )}
                    <Tags tags={e.tags} />
                    <div className="ledger-foot dim small">
                      {t.added} {day(e.added)} · {t.updated} {day(e.updated)}
                      {e.kind === 'mix' && ` · ${e.tracks.length} ${t.tracks}`}
                    </div>
                  </div>
                  <div className="ledger-play">
                    <PlayButton entry={e} compact />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </article>
  );
}

export const Songs = () => <AudioShelf kind="songs" />;
export const Mixes = () => <AudioShelf kind="mixes" />;

export function News() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const [params] = useSearchParams();
  const year = params.get('year');
  const items = year ? a.news.filter((n) => n.date.startsWith(year)) : a.news;
  return (
    <article>
      <Crumbs trail={[{ label: t.news }]} />
      <header className="page-head">
        <h1>{t.news}</h1>
        <p className="small">
          <a href={lang === 'ja' ? '/feeds/news-ja.xml' : '/feeds/news.xml'} className="rss-link">
            {t.rssFeed}
          </a>
        </p>
      </header>
      {groupByYear(items).map(([y, list]) => (
        <section key={y} className="year-group">
          <h2 className="year">{y}</h2>
          <ul className="index-list">
            {list.map((n) => (
              <li key={n.slug}>
                <span className="acc">{n.accession}</span>
                <span className="dim">{n.date}</span>
                <Link to={href(pathOf(n))}>{titleOf(n, lang)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

export function Bands() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  return (
    <article>
      <Crumbs trail={[{ label: t.bands }]} />
      <header className="page-head">
        <h1>{t.bands}</h1>
      </header>
      <ul className="ledger">
        {a.bands.map((b) => {
          const d = pick(b, 'description', lang);
          return (
            <li key={b.slug}>
              <div className="ledger-main">
                <div className="ledger-top">
                  <span className="acc">{b.accession}</span>
                  {b.years && <span className="dim small">{b.years}</span>}
                </div>
                <Link to={href(pathOf(b))} className="ledger-title">
                  {titleOf(b, lang)}
                </Link>
                <p className="ledger-desc">
                  {d.text} <FallbackNote show={d.fallback} />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function Reads() {
  const a = useArchive();
  const t = useT();
  return (
    <article>
      <Crumbs trail={[{ label: t.reads }]} />
      <header className="page-head">
        <h1>{t.reads}</h1>
      </header>
      <ul className="index-list">
        {a.reads.map((r) => (
          <li key={r.url}>
            <span className="acc">{r.accession}</span>
            <a href={r.url} target="_blank" rel="noopener">
              {r.title} ↗
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}
