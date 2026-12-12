import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Art from '../components/Art';
import { Crumbs, kindLabel, PlayButton, titleOf, useTagName } from '../components/bits';
import { MOD } from '../components/Shortcuts';
import { useArchive } from '../content/ArchiveContext';
import type { Mix, NewsPost, Song } from '../content/types';
import { allTags, pathOf, START_TAG, tagPath } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { showPlayer, useShuffle } from '../player/PlayerBar';
import { usePlayer } from '../player/PlayerContext';
import { toItem } from '../player/toItem';

export const START_SEEN = 'tmw.startSeen';

/** Press a site shortcut as if from the keyboard (opens search or the shortcuts sheet). */
const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

/** A first stop for new visitors: three ways to start listening, the latest notes, a few hand-picked entries, and how to get around. */
export default function StartHere() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const p = usePlayer();
  const shuffle = useShuffle();
  const tagName = useTagName();

  useEffect(() => {
    document.title = `${t.startHere} — ${t.siteShort}`;
    localStorage.setItem(START_SEEN, '1');
  }, [t]);

  // Picks: anything tagged start-here, else the newest mixes and songs that have audio
  let picks: (Song | Mix | NewsPost)[] = [...a.mixes, ...a.songs, ...a.news].filter((e) => e.tags.includes(START_TAG));
  if (!picks.length) {
    const newest = <T extends Song | Mix>(xs: T[]) => xs.filter((e) => e.audio).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);
    picks = [...newest(a.mixes), ...newest(a.songs)];
  }

  const playMix = () => {
    const mixes = a.mixes.filter((m) => m.audio);
    if (!mixes.length) return;
    p.play(toItem(mixes[Math.floor(Math.random() * mixes.length)], lang));
    showPlayer(p);
  };

  const tags = allTags(a).slice(0, 12);
  const latest = [...a.news].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);

  return (
    <article className="start">
      <Crumbs trail={[{ label: t.startHere }]} />
      <h1>{t.startHere}</h1>
      <p className="start-intro">{t.startIntro}</p>

      <div className="start-actions">
        <button className="start-big" onClick={() => shuffle('tracks', true)}>
          <strong>{t.startRadio}</strong>
          <span>{t.startRadioHint}</span>
        </button>
        <button className="start-big" onClick={playMix}>
          <strong>{t.startMix}</strong>
          <span>{t.startMixHint}</span>
        </button>
        <button className="start-big" onClick={() => shuffle('songs', true)}>
          <strong>{t.startSongs}</strong>
          <span>{t.startSongsHint}</span>
        </button>
      </div>

      {latest.length > 0 && (
        <section>
          <h2>{t.latestNews}</h2>
          <ul className="start-news">
            {latest.map((n) => (
              <li key={n.accession}>
                <span className="dim small">{n.date}</span>
                <Link to={href(pathOf(n))}>{titleOf(n, lang)}</Link>
              </li>
            ))}
          </ul>
          <p className="small">
            <Link to={href('/news')}>{t.news} →</Link>
          </p>
        </section>
      )}

      <section>
        <h2 className="start-picks-head">{t.startPicks}</h2>
        <ul className="start-picks">
          {picks.map((e) => (
            <li key={e.accession} className={p.isCurrent(e.accession) ? 'is-current' : ''}>
              <Link to={href(pathOf(e))} className="shelf-art" tabIndex={-1} aria-hidden="true">
                {'image' in e && e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
              </Link>
              <div>
                <Link to={href(pathOf(e))} className="shelf-title">
                  {titleOf(e, lang)}
                </Link>
                <span className="shelf-meta dim">
                  {kindLabel(e.kind, t)} · {e.date.slice(0, 4)}
                </span>
              </div>
              {e.kind !== 'news' && e.audio ? <PlayButton entry={e} compact noQueue /> : <span />}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>{t.startBrowse}</h2>
        <ul className="tags">
          {tags.map(([tag]) => (
            <li key={tag}>
              <Link to={href(tagPath(tag))}>#{tagName(tag)}</Link>
            </li>
          ))}
        </ul>
        <p className="start-links">
          <Link to={href('/mixes')}>{t.mixes}</Link> · <Link to={href('/songs')}>{t.songs}</Link> · <Link to={href('/bands')}>{t.bands}</Link> ·{' '}
          <Link to={href('/years')}>{t.years}</Link> · <Link to={href('/catalog')}>{t.catalogue}</Link> · <Link to={href('/about')}>{t.about}</Link>
        </p>
      </section>

      <section>
        <h2>{t.startTips}</h2>
        <ul className="start-tips">
          <li>
            <button className="linkish" onClick={() => press('/')}>
              <kbd>{MOD}K</kbd> / <kbd>/</kbd>
            </button>{' '}
            {t.tipSearch}
          </li>
          <li>
            <button className="linkish" onClick={() => press('?')}>
              <kbd>?</kbd>
            </button>{' '}
            {t.tipKeys}
          </li>
          <li>{t.tipLang}</li>
        </ul>
      </section>

      <p className="start-contact">
        {t.startContact} <Link to={href('/contact')}>{t.contact} →</Link>
      </p>
    </article>
  );
}
