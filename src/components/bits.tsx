import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PauseIcon, PlayIcon } from './icons';
import type { Lang, Mix, Recorded, Song } from '../content/types';
import { useArchive } from '../content/ArchiveContext';
import { renderMd, shownTags, stamp, tagName, tagPath } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer } from '../player/PlayerContext';
import { toItem } from '../player/toItem';

/** The archival record line: accession · released · filed · updated (JST). */
export function RecordLine({ item, date }: { item: Recorded; date?: string }) {
  const t = useT();
  return (
    <dl className="record">
      <div>
        <dt>No.</dt>
        <dd className="acc">{item.accession}</dd>
      </div>
      {date && (
        <div>
          <dt>{t.released}</dt>
          <dd>{date}</dd>
        </div>
      )}
      <div>
        <dt>{t.added}</dt>
        <dd>
          <time dateTime={item.added ?? undefined}>{stamp(item.added)}</time>
        </dd>
      </div>
      <div>
        <dt>{t.updated}</dt>
        <dd>
          <time dateTime={item.updated ?? undefined}>{stamp(item.updated)}</time> {t.timezone}
        </dd>
      </div>
    </dl>
  );
}

/** tag → its name in the current language */
export function useTagName() {
  const a = useArchive();
  const lang = useLang();
  return (tag: string) => tagName(a, tag, lang);
}

export function Tags({ tags }: { tags: string[] }) {
  const href = useHref();
  const name = useTagName();
  const shown = shownTags(tags);
  if (!shown.length) return null;
  return (
    <ul className="tags">
      {shown.map((tag) => (
        <li key={tag}>
          <Link to={href(tagPath(tag))}>#{name(tag)}</Link>
        </li>
      ))}
    </ul>
  );
}

export function Md({ md, className }: { md: string; className?: string }) {
  const lang = useLang();
  if (!md) return null;
  return <div className={`md ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: renderMd(md, lang) }} />;
}

export function FallbackNote({ show }: { show: boolean }) {
  const t = useT();
  return show ? <span className="fallback">[{t.englishOnly}]</span> : null;
}

export function PlayButton({ entry, compact }: { entry: Song | Mix; compact?: boolean }) {
  const p = usePlayer();
  const t = useT();
  const lang = useLang();
  const [done, setDone] = useState<'next' | 'later' | null>(null);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(null), 1800);
    return () => clearTimeout(id);
  }, [done]);
  if (!entry.audio) return <span className="dim small">{t.noAudio}</span>;
  const isCur = p.isCurrent(entry.accession);
  const playing = isCur && p.playing;
  return (
    <span className="play-group">
      <button
        className={`play-btn${playing ? ' is-playing' : ''}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (isCur) p.toggle();
          else p.play(toItem(entry, lang));
        }}
        aria-label={playing ? t.pause : t.play}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
        {!compact && <span> {playing ? t.pause : t.play}</span>}
      </button>
      {!compact && !isCur && (
        <span className="queue-opts small" aria-live="polite">
          {done ? (
            <span className="dim">✓ {done === 'next' ? t.queuedNext : t.queuedLater}</span>
          ) : (
            <>
              <button className="linkish" onClick={() => (p.enqueueNext(toItem(entry, lang)), setDone('next'))}>
                ↳ {t.playNextLabel}
              </button>
              <button className="linkish" onClick={() => (p.enqueue(toItem(entry, lang)), setDone('later'))}>
                + {t.playLater}
              </button>
            </>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Where you are, starting at the section (the MW logo is the way home).
 * A one-step trail says nothing the page heading doesn't, so it's left out.
 */
export function Crumbs({ trail }: { trail: { label: string; to?: string }[] }) {
  const href = useHref();
  if (trail.length < 2) return null;
  return (
    <nav className="crumbs" aria-label="breadcrumb">
      {trail.map((c, i) => (
        <span key={i}>
          {i > 0 && <span className="sep">/</span>}
          {c.to ? <Link to={href(c.to)}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function kindLabel(kind: string, t: ReturnType<typeof useT>) {
  return ({ song: t.kindSong, mix: t.kindMix, band: t.kindBand, news: t.kindNews, read: t.kindRead, track: t.tracklist, tag: t.kindTag, page: t.kindPage, action: t.kindAction } as Record<string, string>)[kind] ?? kind;
}

export const titleOf = (e: { title: string; title_ja?: string }, lang: Lang) => (lang === 'ja' && e.title_ja) || e.title;

/** The hand-drawn MW mark (public/mw-logo.png), drawn in the text colour so it works in dark mode. */
export function Logo({ className = '' }: { className?: string }) {
  return <span className={`mw-mark ${className}`} aria-hidden="true" />;
}
