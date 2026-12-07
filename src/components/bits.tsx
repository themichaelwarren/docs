import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CheckIcon, MoreIcon, PauseIcon, PlayIcon, PlayLaterIcon, PlayNextIcon } from './icons';
import { tip } from './Shortcuts';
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
      {!isCur && <QueueMenu entry={entry} />}
    </span>
  );
}

/** ⋯ beside a Play button: Play next / Play later. The menu sits on the page's top layer so cards and tables can't clip it. */
export function QueueMenu({ entry }: { entry: Song | Mix }) {
  const p = usePlayer();
  const t = useT();
  const lang = useLang();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ y: number; x: number; fromLeft: boolean; up: boolean } | null>(null);
  const [done, setDone] = useState<'next' | 'later' | null>(null);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(null), 1600);
    return () => clearTimeout(id);
  }, [done]);

  useEffect(() => {
    if (!at) return;
    requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true }));
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!pop.current?.contains(el) && !btn.current?.contains(el)) setAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAt(null);
        btn.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(pop.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    const close = () => setAt(null);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [at]);

  const pick = (k: 'next' | 'later') => {
    const item = toItem(entry, lang);
    if (k === 'next') p.enqueueNext(item);
    else p.enqueue(item);
    setDone(k);
    setAt(null);
    btn.current?.focus({ preventScroll: true });
  };
  const label = done === 'next' ? t.queuedNext : done === 'later' ? t.queuedLater : t.more;

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`more-btn${done ? ' is-done' : ''}${at ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={!!at}
        {...tip(label)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.bottom + 130 > window.innerHeight;
          // Open rightward from the button when there's room, else leftward from its right edge
          const fromLeft = r.left + 250 < window.innerWidth;
          setAt({ y: up ? window.innerHeight - r.top + 6 : r.bottom + 6, x: fromLeft ? r.left : Math.max(8, window.innerWidth - r.right), fromLeft, up });
        }}
      >
        {done ? <CheckIcon /> : <MoreIcon />}
      </button>
      <span className="sr-only" aria-live="polite">
        {done ? label : ''}
      </span>
      {at &&
        createPortal(
          <div ref={pop} className="queue-pop" role="menu" aria-label={titleOf(entry, lang)} style={{ [at.up ? 'bottom' : 'top']: at.y, [at.fromLeft ? 'left' : 'right']: at.x }}>
            <button role="menuitem" onClick={() => pick('next')}>
              <PlayNextIcon />
              <span className="sp-text">
                <span className="sp-label">{t.playNextLabel}</span>
                <span className="sp-hint">{t.playNextHint}</span>
              </span>
            </button>
            <button role="menuitem" onClick={() => pick('later')}>
              <PlayLaterIcon />
              <span className="sp-text">
                <span className="sp-label">{t.playLater}</span>
                <span className="sp-hint">{t.playLaterHint}</span>
              </span>
            </button>
          </div>,
          document.body,
        )}
    </>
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
