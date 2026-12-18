import { Fragment, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CheckIcon, LinkIcon, MoreIcon, PauseIcon, PlayIcon, PlayLaterIcon, PlayNextIcon, PodcastIcon, SearchIcon, ShareIcon } from './icons';
import { tip } from './Shortcuts';
import type { Lang, Playable, Recorded } from '../content/types';
import { useArchive } from '../content/ArchiveContext';
import { renderMd, shownTags, stamp, tagName, tagPath } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer, type PlayerItem } from '../player/PlayerContext';
import { toItem } from '../player/toItem';

/** The archival record line: accession · released · filed · updated (JST). */
export function RecordLine({ item, date, dateLabel }: { item: Recorded; date?: string; /** what the date is, when not a release */ dateLabel?: string }) {
  const t = useT();
  return (
    <dl className="record">
      <div>
        <dt>No.</dt>
        <dd className="acc">{item.accession}</dd>
      </div>
      {date && (
        <div>
          <dt>{dateLabel ?? t.released}</dt>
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

/** A picture's credit, small and muted: "Source: label" (出典 on the Japanese site), the label a link when there is one.
 *  With only a link, the site's name stands in for the label; with neither, nothing shows. */
export function ImageSource({ label, url, className = '' }: { label?: string; url?: string; className?: string }) {
  const t = useT();
  const safe = url && /^https?:\/\//i.test(url) ? url : '';
  const text = label?.trim() || (safe ? new URL(safe).hostname.replace(/^www\./, '') : '');
  if (!text) return null;
  return (
    <span className={`img-source ${className}`.trim()}>
      {t.imgSource}:{' '}
      {safe ? (
        <a href={safe} target="_blank" rel="noopener noreferrer">
          {text}
        </a>
      ) : (
        text
      )}
    </span>
  );
}

/** noQueue: leave out the ⋯ Play next / Play later menu. */
export function PlayButton({ entry, compact, noQueue }: { entry: Playable; compact?: boolean; noQueue?: boolean }) {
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
      {!isCur && !noQueue && <QueueMenu entry={entry} />}
    </span>
  );
}

export interface MenuItem {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  /** 'out' items leave the site (searches elsewhere): grouped below a line, with ↗ */
  group?: 'out';
  /** Do it; return a short "done" message to flash on the button (✓ …) */
  onSelect: () => string | void | Promise<string | void>;
}

/** A small button that opens a menu on the page's top layer (cards and tables can't clip it).
 *  Enter opens, ↑/↓ move, Esc closes; the button shows ✓ for a moment after a pick. */
export function PopMenu({ label, menuLabel, className = 'more-btn', items, children }: { label: string; menuLabel: string; className?: string; items: MenuItem[]; children: React.ReactNode }) {
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ y: number; x: number; fromLeft: boolean; up: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);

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
        const els = [...(pop.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
        const i = els.indexOf(document.activeElement as HTMLElement);
        els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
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

  const choose = async (it: MenuItem) => {
    setAt(null);
    btn.current?.focus({ preventScroll: true });
    const msg = await it.onSelect();
    if (msg) setDone(msg);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`${className}${done ? ' is-done' : ''}${at ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={!!at}
        {...tip(done ?? label)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.bottom + 40 * items.length + 30 > window.innerHeight;
          // Open rightward from the button when there's room, else leftward from its right edge
          const fromLeft = r.left + 250 < window.innerWidth;
          setAt({ y: up ? window.innerHeight - r.top + 6 : r.bottom + 6, x: fromLeft ? r.left : Math.max(8, window.innerWidth - r.right), fromLeft, up });
        }}
      >
        {done && className.includes('more-btn') ? <CheckIcon /> : children}
      </button>
      <span className="sr-only" aria-live="polite">
        {done ?? ''}
      </span>
      {at &&
        createPortal(
          <div ref={pop} className="queue-pop" role="menu" aria-label={menuLabel} style={{ [at.up ? 'bottom' : 'top']: at.y, [at.fromLeft ? 'left' : 'right']: at.x }}>
            {items.map((it, i) => (
              <Fragment key={it.label}>
                {/* the line between the site's actions and the outside searches is drawn inside the first search, so there's no gap to miss */}
                <button
                  role="menuitem"
                  className={it.group === 'out' ? (items[i - 1] && items[i - 1].group !== 'out' ? 'is-out is-first-out' : 'is-out') : undefined}
                  onClick={() => choose(it)}
                >
                  {it.icon}
                  <span className="sp-text">
                    <span className="sp-label">{it.label}</span>
                    {it.hint && <span className="sp-hint">{it.hint}</span>}
                  </span>
                  {it.group === 'out' && <span className="pop-out" aria-hidden="true">↗</span>}
                </button>
              </Fragment>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** ⋯ beside a Play button: Play next / Play later. */
export function QueueMenu({ entry }: { entry: Playable }) {
  const p = usePlayer();
  const t = useT();
  const lang = useLang();
  return (
    <PopMenu
      label={t.more}
      menuLabel={titleOf(entry, lang)}
      items={[
        { icon: <PlayNextIcon />, label: t.playNextLabel, onSelect: () => (p.enqueueNext(toItem(entry, lang)), t.queuedNext) },
        { icon: <PlayLaterIcon />, label: t.playLater, onSelect: () => (p.enqueue(toItem(entry, lang)), t.queuedLater) },
      ]}
    >
      <MoreIcon />
    </PopMenu>
  );
}

/** ⋯ on a tracklist row: queue just that track (a slice of the mix's audio), or copy a link to it. */
/** A track's menu. `find` (artist and title, on mixes: other people's songs) adds searches on YouTube, Apple Music and song.link. */
export function TrackMenu({ item, link, find }: { item: PlayerItem | null; link: string; find?: string }) {
  const p = usePlayer();
  const t = useT();
  const lang = useLang();
  const items: MenuItem[] = [];
  if (item) {
    items.push(
      { icon: <PlayNextIcon />, label: t.playNextLabel, onSelect: () => (p.enqueueNext(item), t.queuedNext) },
      { icon: <PlayLaterIcon />, label: t.playLater, onSelect: () => (p.enqueue(item), t.queuedLater) },
    );
  }
  items.push({ icon: <LinkIcon />, label: t.copyTrackLink, onSelect: async () => (await copyText(new URL(link, location.origin).href), t.linkCopied) });
  if (find) {
    const q = encodeURIComponent(find);
    const go = (url: string) => () => void window.open(url, '_blank', 'noopener');
    items.push(
      { icon: <SearchIcon />, group: 'out', label: t.findYouTube, onSelect: go(`https://www.youtube.com/results?search_query=${q}`) },
      { icon: <SearchIcon />, group: 'out', label: t.findApple, onSelect: go(`https://music.apple.com/search?term=${q}`) },
      { icon: <SearchIcon />, group: 'out', label: t.findSpotify, onSelect: go(`https://open.spotify.com/search/${q}`) },
      { icon: <SearchIcon />, group: 'out', label: t.findSongLink, onSelect: () => openSongLink(find, lang) },
    );
  }
  return (
    <PopMenu label={t.more} menuLabel={item?.title ?? t.more} items={items}>
      <MoreIcon />
    </PopMenu>
  );
}

/** song.link needs a streaming URL, not words: find the song with Apple's iTunes Search API (from the browser:
 *  Apple refuses Cloudflare's servers) and open song.link for the top match, else an Apple Music search.
 *  The tab opens at once, inside the click, so popup blockers let it through. */
function openSongLink(find: string, lang: string) {
  const w = window.open('', '_blank');
  const search = `https://music.apple.com/search?term=${encodeURIComponent(find)}`;
  if (!w) return void window.open(search, '_blank', 'noopener');
  w.opener = null;
  fetch(`https://itunes.apple.com/search?entity=song&limit=1&country=${lang === 'ja' ? 'jp' : 'us'}&term=${encodeURIComponent(find)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { results?: { trackViewUrl?: string }[] } | null) => {
      const found = j?.results?.[0]?.trackViewUrl;
      w.location.href = found ? `https://song.link/${found.replace(/[?&]uo=\d+/, '')}` : search;
    })
    .catch(() => (w.location.href = search));
}

/** Copy text to the clipboard (with a fallback for older browsers). */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Share a page: the system share sheet where there is one (phones, Safari), else copy the link. */
export function ShareButton({ url, title, className = 'more-btn', label }: { url: string; title: string; className?: string; label?: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(id);
  }, [done]);
  const abs = new URL(url, location.origin).href;
  return (
    <button
      type="button"
      className={`${className}${done ? ' is-done' : ''}`}
      {...tip(done ? t.linkCopied : (label ?? t.share))}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.share) {
          try {
            await navigator.share({ title, url: abs });
            return;
          } catch (err) {
            if ((err as Error).name === 'AbortError') return; // closed the sheet
          }
        }
        await copyText(abs);
        setDone(true);
      }}
    >
      {done ? <CheckIcon /> : <ShareIcon />}
      <span className="sr-only" aria-live="polite">
        {done ? t.linkCopied : ''}
      </span>
    </button>
  );
}

const FEED = { en: '/feeds/mixes.xml', ja: '/feeds/mixes-ja.xml' };

/** Subscribe to the mixes as a podcast. Unused while the podcast feed is off (worker GONE). */
export function SubscribeMenu() {
  const t = useT();
  const lang = useLang();
  const feed = `${location.origin}${FEED[lang]}`;
  const host = feed.replace(/^https?:\/\//, '');
  return (
    <PopMenu
      label={t.subscribeHint}
      menuLabel={t.subscribe}
      className="linkish subscribe-btn"
      items={[
        { icon: <PodcastIcon />, label: t.podcastApple, hint: t.podcastAppleHint, onSelect: () => void (location.href = `podcast://${host}`) },
        { icon: <PodcastIcon />, label: 'Overcast', hint: t.podcastOvercastHint, onSelect: () => void (location.href = `overcast://x-callback-url/add?url=${encodeURIComponent(feed)}`) },
        { icon: <LinkIcon />, label: t.copyFeed, hint: t.copyFeedHint, onSelect: async () => (await copyText(feed), t.feedCopied) },
      ]}
    >
      <PodcastIcon className="ico" /> {t.subscribe}
    </PopMenu>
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
  return ({ song: t.kindSong, mix: t.kindMix, album: t.kindAlbum, band: t.kindBand, news: t.kindNews, read: t.kindRead, track: t.tracklist, tag: t.kindTag, page: t.kindPage, action: t.kindAction } as Record<string, string>)[kind] ?? kind;
}

export const titleOf = (e: { title: string; title_ja?: string }, lang: Lang) => (lang === 'ja' && e.title_ja) || e.title;

/** The hand-drawn MW mark (public/mw-logo.png), drawn in the text colour so it works in dark mode. */
export function Logo({ className = '' }: { className?: string }) {
  return <span className={`mw-mark ${className}`} aria-hidden="true" />;
}
