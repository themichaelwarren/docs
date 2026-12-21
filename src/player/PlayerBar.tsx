import ScreenButton from './ScreenButton';
import { useArtTone } from './artTone';
import { coveredIn, singleOf, useBlind } from './blind';
import { artistName } from '../content/artists';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Art from '../components/Art';
import { CloseIcon, GripIcon, VolumeIcon, MaximizeIcon, MiniIcon, NextIcon, PanelRightIcon, PauseIcon, PlayIcon, PrevIcon, QueueIcon, RestoreIcon, ShuffleIcon, DiscIcon, NoteIcon, TracksIcon } from '../components/icons';
import Marquee from '../components/Marquee';
import { tip } from '../components/Shortcuts';
import { Logo, ShareButton } from '../components/bits';
import { Link } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { fmtTime, isTime, showTime, thumb, toSeconds } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { baseId, usePlayer, type PlayerItem } from './PlayerContext';
import { toItem, trackItems, shownSubtitle } from './toItem';

export type ShuffleMode = 'songs' | 'mixes' | 'tracks';

/** Wide enough for the right-hand player panel next to the page. */
export const PANEL_MQ = '(min-width: 60rem)';

/** Bring the big player into view: the side panel on desktop, the full-screen sheet on phones. */
export function showPlayer(p: ReturnType<typeof usePlayer>) {
  if (matchMedia(PANEL_MQ).matches) p.setDock('panel');
  else p.setFullOpen(true);
}

/** The three shuffles: your songs, whole mixes, or single tracks cut from the mixes. */
export function useShuffle() {
  const a = useArchive();
  const lang = useLang();
  const p = usePlayer();
  /** Starts right away (fresh queue) unless something is playing, in which case it lines up after it. now: always start right away (Start here). */
  return (mode: ShuffleMode, now = false) => {
    const all =
      mode === 'tracks'
        ? a.mixes.flatMap((m) => trackItems(m, lang))
        : (mode === 'songs' ? a.songs : a.mixes).filter((e) => e.audio).map((e) => toItem(e, lang));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    if (now || !p.playing) p.playNow(all);
    // Something already playing keeps playing; the shuffle lines up after it
    else p.playNext(all);
    p.setPane('queue');
    showPlayer(p);
  };
}

export function useShuffleModes() {
  const t = useT();
  return useMemo(
    () => [
      { mode: 'songs' as const, label: t.songs, hint: t.songsHint },
      { mode: 'mixes' as const, label: t.mixes, hint: t.mixesHint },
      { mode: 'tracks' as const, label: t.trackRadio, hint: t.tracksHint },
    ],
    [t]
  );
}

function Controls({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const p = usePlayer();
  const t = useT();
  return (
    <div className={`player-controls is-${size}`}>
      <button onClick={p.prev} {...tip(t.prevTrack, 'prev')} disabled={!p.canPrev}>
        <PrevIcon />
      </button>
      <button className="player-play" onClick={p.toggle} {...tip(p.playing ? t.pause : t.play, 'play')}>
        {p.buffering && p.playing ? '…' : p.playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button onClick={p.next} {...tip(t.nextTrack, 'next')} disabled={!p.canNext}>
        <NextIcon />
      </button>
    </div>
  );
}

function Seek({ compact }: { compact?: boolean }) {
  const p = usePlayer();
  return (
    <div className={`player-seek${compact ? ' is-compact' : ''}`}>
      <span className="time">{fmtTime(p.time)}</span>
      <input type="range" min={0} max={p.duration || 0} step={1} value={p.time} onChange={(e) => p.seek(Number(e.target.value))} aria-label="seek" />
      <span className="time">{fmtTime(p.duration)}</span>
    </div>
  );
}

/**
 * Volume. In the player panel it's a row as wide as the seek bar: quiet speaker (tap to mute),
 * slider, loud speaker (tap for full volume). The bottom bar has a short one.
 * Not shown where the page can't set volume (iOS).
 */
function Volume({ variant }: { variant: 'row' | 'bar' }) {
  const p = usePlayer();
  const t = useT();
  if (!p.canVolume) return null;
  const v = p.muted ? 0 : p.volume;
  const pct = Math.round(v * 100);
  const slider = (
    <input
      type="range"
      min={0}
      max={1}
      step={0.02}
      value={v}
      onChange={(e) => p.setVolume(Number(e.target.value))}
      aria-label={t.volume}
      aria-valuetext={`${pct}%`}
      data-tip={`${t.volume} ${pct}%`}
      data-key="⇧↑↓"
      style={{ '--pct': `${pct}%` } as React.CSSProperties}
    />
  );
  const mute = (
    <button className="vol-end" onClick={p.toggleMute} {...tip(v === 0 ? t.unmute : t.mute)}>
      <VolumeIcon level={v === 0 ? 0 : variant === 'row' ? -1 : v < 0.5 ? 1 : 2} />
    </button>
  );
  if (variant === 'bar') {
    return (
      <div className="player-volume is-bar hide-mobile">
        {mute}
        {slider}
      </div>
    );
  }
  return (
    <div className="player-volume is-row">
      {mute}
      {slider}
      <button className="vol-end is-loud" onClick={() => p.setVolume(1)} {...tip(t.volumeMax)}>
        <VolumeIcon level={2} />
      </button>
    </div>
  );
}

/** Names as this page's language shows them (artists' EN / JA names, queued tracks' second lines) */
function useShown() {
  const a = useArchive();
  const lang = useLang();
  const t = useT();
  const blind = useBlind();
  const hidden = (item: PlayerItem | null, n: number) => coveredIn(blind, a, item, n);
  return {
    artist: (name: string) => artistName(a, name, lang),
    // a track queued on its own stays "Track n · its mix" until it has played (listening blind)
    cover: (item: PlayerItem | null) => {
      const one = singleOf(item);
      return !!one && coveredIn(blind, a, item, one.n);
    },
    title: (item: PlayerItem) => {
      const one = singleOf(item);
      return one && coveredIn(blind, a, item, one.n) ? t.trackN.replace('{n}', String(one.n)) : item.title;
    },
    sub: (item: PlayerItem) => {
      const one = singleOf(item);
      return one && coveredIn(blind, a, item, one.n) ? item.subtitle.split(' · ').pop() ?? '' : shownSubtitle(item, a, lang);
    },
    hidden,
    /** "Artist — Title", or "Track n" while it's covered */
    track: (item: PlayerItem | null, tr: { n: number; artist: string; title: string }) =>
      hidden(item, tr.n) ? t.trackN.replace('{n}', String(tr.n)) : `${artistName(a, tr.artist, lang)} — ${tr.title}`,
  };
}

function NowLine() {
  const p = usePlayer();
  const shown = useShown();
  const c = p.current!;
  return p.currentTrack ? (
    <>
      {!shown.hidden(c, p.currentTrack.n) && <span className="acc">{String(p.currentTrack.n).padStart(2, '0')}</span>} {shown.track(c, p.currentTrack)}
    </>
  ) : (
    <>{shown.sub(c)}</>
  );
}

/** Second line for a queued item: artist · mix for a track, kind · date otherwise. */
function queueSub(q: PlayerItem, t: ReturnType<typeof useT>, sub: string) {
  if (q.start != null) return sub;
  const date = q.subtitle.split(' · ')[1] ?? '';
  return [q.kind === 'mix' ? t.kindMix : q.kind === 'album' ? t.kindAlbum : t.kindSong, date].filter(Boolean).join(' · ');
}

/** Up next: tap to jump, × to remove, drag the grip (or ↑/↓ on it) to reorder. head: show the count and Clear.
 *  Played items sit above the current one as History: where the list scrolls by itself it stays anchored on the
 *  current item (scroll up for History); where it doesn't (phone sheet), a History toggle shows them. */
function QueueList({ onPick, head }: { onPick?: () => void; head?: boolean }) {
  const p = usePlayer();
  const names = useShown();
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: number; k: number } | null>(null);
  const [scrolls, setScrolls] = useState(false);
  const [histOpen, setHistOpen] = useState(false);

  const box = () => list.current?.closest('.full-list, .player-queue') as HTMLElement | null;
  // Does the list scroll inside its own box? (side panel, desktop sheet, bottom-bar queue: yes; phone sheet: no)
  useLayoutEffect(() => {
    const check = () => {
      const b = box();
      setScrolls(!!b && /auto|scroll/.test(getComputedStyle(b).overflowY));
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const played = p.index;
  const showHist = played > 0 && (scrolls || histOpen);
  const first = showHist ? 0 : p.index;
  const rows = p.queue.map((q, i) => ({ q, i })).slice(first);

  // Keep the current item at the top of the box when the track changes (History stays out of view above)
  const currentId = p.queue[p.index]?.id;
  useLayoutEffect(() => {
    if (!scrolls) return;
    const b = box();
    const li = list.current?.querySelector<HTMLElement>(`li[data-i="${p.index}"]`);
    if (!b || !li) return;
    const sticky = headRef.current?.offsetHeight ?? 0;
    b.scrollTop += li.getBoundingClientRect().top - b.getBoundingClientRect().top - sticky - 4;
  }, [currentId, scrolls]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dragging works over the rows on screen: k = how many of the other rows sit above the pointer
  const shown = rows.map((r) => r.i);
  const overK = (y: number, from: number) => {
    let k = 0;
    list.current?.querySelectorAll<HTMLElement>('li[data-i]').forEach((r) => {
      if (Number(r.dataset.i) === from) return;
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) k++;
    });
    return k;
  };
  // Queue index the item ends up at when dropped before the k-th other row
  const targetOf = (from: number, k: number) => {
    const others = shown.filter((j) => j !== from);
    if (!others.length) return from;
    if (k < others.length) return others[k] > from ? others[k] - 1 : others[k];
    const last = others[others.length - 1];
    return last > from ? last : last + 1;
  };
  const autoScroll = (y: number) => {
    const b = box();
    if (!b) return;
    const r = b.getBoundingClientRect();
    if (y < r.top + 40) b.scrollTop -= 12;
    else if (y > r.bottom - 40) b.scrollTop += 12;
  };
  const focusGrip = (i: number) => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`li[data-i="${i}"] .q-grip`)?.focus());

  // Which row shows the drop line, and on which side
  let lineAt = -1;
  let lineAfter = false;
  if (drag) {
    const others = shown.filter((j) => j !== drag.from);
    if (targetOf(drag.from, drag.k) !== drag.from && others.length) {
      if (drag.k < others.length) lineAt = others[drag.k];
      else (lineAt = others[others.length - 1]), (lineAfter = true);
    }
  }
  const upcoming = Math.max(0, p.queue.length - p.index - 1);
  const seen = new Map<string, number>();

  return (
    <>
      {head && (upcoming > 0 || played > 0) && (
        <div className="q-head small" ref={headRef}>
          <span className="dim">
            {upcoming} {t.upcoming}
          </span>
          <span className="q-head-actions">
            {!scrolls && played > 0 && (
              <button className="linkish" onClick={() => setHistOpen((o) => !o)} aria-expanded={histOpen}>
                {histOpen ? t.hideHistory : `${t.history} · ${played}`}
              </button>
            )}
            {upcoming > 0 && (
              <button className="linkish" onClick={p.clearUpcoming} {...tip(t.clearUpNext)}>
                {t.clearQueue}
              </button>
            )}
          </span>
        </div>
      )}
      <ol className={`queue-list${drag ? ' is-dragging' : ''}`} ref={list}>
        {showHist && (
          <li className="q-sep">
            <span>
              {t.history} · {played}
            </span>
            <button className="linkish small" onClick={p.clearHistory}>
              {t.clearHistory}
            </button>
          </li>
        )}
        {rows.map(({ q, i }) => {
          const n = seen.get(q.id) ?? 0;
          seen.set(q.id, n + 1);
          const cls = [
            i === p.index && 'is-current',
            i < p.index && 'is-played',
            drag?.from === i && 'is-drag',
            lineAt === i && (lineAfter ? 'drop-after' : 'drop-before'),
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li key={n ? `${q.id}~${n}` : q.id} className={cls} data-i={i}>
              <button
                className="q-grip"
                {...tip(t.dragReorder)}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ from: i, k: shown.filter((j) => j !== i && j < i).length });
                }}
                onPointerMove={(e) => {
                  if (!drag) return;
                  autoScroll(e.clientY);
                  const k = overK(e.clientY, drag.from);
                  if (k !== drag.k) setDrag({ ...drag, k });
                }}
                onPointerUp={() => {
                  if (drag) {
                    const to = targetOf(drag.from, drag.k);
                    if (to !== drag.from) p.move(drag.from, to);
                  }
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
                  if (to < first || to >= p.queue.length) return;
                  e.preventDefault();
                  e.stopPropagation();
                  p.move(i, to);
                  focusGrip(to);
                }}
              >
                <GripIcon />
              </button>
              <button
                className="linkish"
                onClick={() => {
                  p.jump(i);
                  onPick?.();
                }}
              >
                {q.image ? <Art className="q-art" src={q.image} alt="" loading="lazy" /> : <span className="q-art noart" />}
                <span className="q-text">
                  <span className="q-title">{names.title(q)}</span>
                  <span className="q-sub">{queueSub(q, t, names.sub(q))}</span>
                </span>
              </button>
              <button className="linkish dim q-remove" aria-label="remove" onClick={() => p.remove(i)}>
                ×
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Full-width bar along the bottom. */
export default function PlayerBar() {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
  const shown = useShown();
  const [open, setOpen] = useState(false);
  if (!p.current) return null;
  const c = p.current;
  const pct = p.duration ? (p.time / p.duration) * 100 : 0;

  return (
    <div className="player" role="region" aria-label={t.nowPlaying}>
      {open && (
        <div className="player-queue">
          <div className="player-queue-head">
            <span>
              {t.upNext} · {Math.max(0, p.queue.length - p.index - 1)}
            </span>
            <span>
              <button className="linkish" onClick={p.clearUpcoming} {...tip(t.clearUpNext)}>
                {t.clearQueue}
              </button>
              <button className="linkish" onClick={() => setOpen(false)}>
                {t.close}
              </button>
            </span>
          </div>
          <QueueList />
        </div>
      )}
      <div className="player-progress" aria-hidden="true">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="player-row">
        {c.image && (
          <button className="player-art-btn" onClick={() => showPlayer(p)} {...tip(t.nowPlaying)}>
            <Art className="player-art" src={c.image} alt="" />
          </button>
        )}
        <div className="player-meta">
          <Link to={href(c.path)} className="player-title">
            <Marquee>{shown.title(c)}</Marquee>
          </Link>
          <div className="player-sub">
            <Marquee>
              <NowLine />
            </Marquee>
          </div>
        </div>
        <Controls />
        <Seek />
        <Volume variant="bar" />
        <div className="player-tools">
          <button className="icon-btn hide-mobile" onClick={() => setOpen((o) => !o)} aria-expanded={open} {...tip(t.upNext)}>
            <QueueIcon /> <span className="small">{Math.max(0, p.queue.length - p.index - 1)}</span>
          </button>
          <button className="icon-btn" onClick={() => p.setFullOpen(true)} {...tip(t.fullPlayer, 'full')} aria-label={t.fullPlayer}>
            <MaximizeIcon />
          </button>
          <button className="icon-btn show-panel-btn panel-only" onClick={() => p.setDock('panel')} {...tip(t.dockPanel, 'mini')} aria-label={t.dockPanel}>
            <PanelRightIcon />
          </button>
          <button className="icon-btn player-close" onClick={() => p.close()} {...tip(t.closePlayer)} aria-label={t.closePlayer}>
            <CloseIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

/** After the player is closed: "Player closed · Undo" for a few seconds. */
export function ClosedToast() {
  const p = usePlayer();
  const t = useT();
  const { closed, forgetClosed, current } = p;
  useEffect(() => {
    if (!closed) return;
    const id = setTimeout(forgetClosed, 8000);
    return () => clearTimeout(id);
  }, [closed, forgetClosed]);
  // playing something new means there's nothing to undo
  useEffect(() => {
    if (current && closed) forgetClosed();
  }, [current, closed, forgetClosed]);
  if (!closed) return null;
  return (
    <div className="closed-toast" role="status">
      <span>{t.playerClosed}</span>
      <button className="linkish" onClick={p.undoClose}>
        {t.undo}
      </button>
      <button className="icon-btn" onClick={forgetClosed} aria-label={t.close}>
        <CloseIcon />
      </button>
    </div>
  );
}

/** Minimized: a small card at the bottom of the left sidebar. */
export function SidePlayer() {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
  const shown = useShown();
  if (!p.current) return null;
  const c = p.current;
  const pct = p.duration ? (p.time / p.duration) * 100 : 0;
  return (
    <div className="side-player" role="region" aria-label={t.nowPlaying}>
      <div className="side-player-top">
        {c.image && (
          <button className="player-art-btn" onClick={() => p.setDock('panel')} {...tip(t.dockPanel, 'mini')}>
            <Art src={c.image} alt="" />
          </button>
        )}
        <div className="player-meta">
          <Link to={href(c.path)} className="player-title">
            <Marquee>{shown.title(c)}</Marquee>
          </Link>
          <div className="player-sub">
            <Marquee>
              <NowLine />
            </Marquee>
          </div>
        </div>
        {/* the only place the player closes: shrink it to this card first */}
        <button className="icon-btn player-close side-player-close" onClick={() => p.close()} {...tip(t.closePlayer)} aria-label={t.closePlayer}>
          <CloseIcon />
        </button>
      </div>
      <input
        className="side-player-seek"
        type="range"
        min={0}
        max={p.duration || 0}
        step={1}
        value={p.time}
        onChange={(e) => p.seek(Number(e.target.value))}
        aria-label="seek"
        style={{ backgroundSize: `${pct}% 100%` }}
      />
      {/* times under the bar, not beside the buttons: a long mix's 2:15:32 would push them off the card */}
      <div className="side-player-times time">
        <span>{fmtTime(p.time)}</span>
        <span>{fmtTime(p.duration)}</span>
      </div>
      <div className="side-player-row">
        <span aria-hidden="true" />
        <Controls size="sm" />
        <span className="side-player-tools">
          <button className="icon-btn" onClick={() => p.setFullOpen(true)} {...tip(t.fullPlayer, 'full')} aria-label={t.fullPlayer}>
            <MaximizeIcon />
          </button>
          <button className="icon-btn" onClick={() => p.setDock('panel')} {...tip(t.dockPanel, 'mini')} aria-label={t.dockPanel}>
            <PanelRightIcon />
          </button>
        </span>
      </div>
    </div>
  );
}

/** Shuffle button that offers the shuffle modes in a small pop-up. */
export interface ShuffleOption {
  key: string;
  label: string;
  hint: string;
  run: () => void;
}

/** Shuffle button with a menu of what to shuffle: the site-wide modes, or a page's own options. */
export function ShuffleMenu({ label, className = 'tool-btn', onPicked, options }: { label?: string; className?: string; onPicked?: () => void; options?: ShuffleOption[] }) {
  const t = useT();
  const shuffle = useShuffle();
  const modes = useShuffleModes();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close, true);
    };
  }, [open]);
  return (
    <div className="shuffle-menu" ref={ref}>
      <button className={`${className} shuffle-btn`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" {...(open ? { 'aria-label': t.shuffle } : tip(t.shuffle))}>
        <ShuffleIcon className={label ? 'ico' : undefined} />
        {label && <> {label}</>}
      </button>
      {open && (
        <div className="shuffle-pop" role="menu" aria-label={t.shuffleWhat}>
          <div className="sp-head">{t.shuffleWhat}</div>
          {(options ?? modes.map((m) => ({ key: m.mode, label: m.label, hint: m.hint, run: () => shuffle(m.mode) }))).map((m) => (
            <button
              key={m.key}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                m.run();
                onPicked?.();
              }}
            >
              <span className="mt-icon">
                {m.key === 'songs' ? <NoteIcon /> : m.key === 'mixes' || m.key === 'whole' ? <DiscIcon /> : m.key === 'tracks' ? <TracksIcon /> : <ShuffleIcon />}
              </span>
              <span className="sp-text">
                <span className="sp-label">{m.label}</span>
                <span className="sp-hint">{m.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Phones (and ⇱ on desktop): the player as a full-screen sheet. */
export function FullPlayer() {
  const p = usePlayer();
  return p.fullOpen ? <PlayerPanel variant="sheet" /> : null;
}

/** Desktop: the player as a right-hand column that stays open while you browse. */
export function DockPlayer() {
  const p = usePlayer();
  return p.dock === 'panel' && p.current ? <PlayerPanel variant="dock" /> : null;
}

const DOCK_MIN = 352; // 22rem: the panel's narrowest
const PAGE_MIN = 440; // keep at least this much page beside it; drag past and it goes full screen

/**
 * Drag the panel's left edge to widen it (remembered). Pull it far enough
 * that the page would get too narrow and letting go opens full screen instead.
 */
function useDockResize() {
  const p = usePlayer();
  const [width, setWidth] = useState(() => Math.max(DOCK_MIN, Number(localStorage.getItem('tmw.dockW')) || DOCK_MIN));
  const [state, setState] = useState<null | 'drag' | 'full'>(null);
  const maxWidth = () => {
    const side = document.querySelector('.shell:not(.side-hidden) .side')?.getBoundingClientRect().width ?? 0;
    return window.innerWidth - side - PAGE_MIN;
  };
  const save = (w: number) => {
    setWidth(w);
    localStorage.setItem('tmw.dockW', String(Math.round(w)));
  };
  // Keep it within the window when the window shrinks
  useEffect(() => {
    const fit = () => setWidth((w) => Math.max(DOCK_MIN, Math.min(w, maxWidth())));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = width;
    let last = start;
    let full = false;
    setState('drag');
    document.body.classList.add('is-col-resizing');
    const move = (ev: PointerEvent) => {
      const want = window.innerWidth - ev.clientX;
      full = want > maxWidth();
      setState(full ? 'full' : 'drag');
      if (!full) {
        last = Math.max(DOCK_MIN, want);
        setWidth(last);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-col-resizing');
      setState(null);
      if (full) {
        setWidth(start);
        p.setFullOpen(true);
      } else save(last);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 96 : 32;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation(); // not a seek
      save(Math.max(DOCK_MIN, Math.min(maxWidth(), width + (e.key === 'ArrowLeft' ? step : -step))));
    }
  };
  return { width, state, onPointerDown, onKeyDown, reset: () => save(DOCK_MIN) };
}

/**
 * The big player: art, controls, then the mix's tracklist following along or
 * the queue. One layout, shown as a full-screen sheet or a docked column.
 */
/** Just the art: the cover as big as the window, like a poster. Moving the pointer (or a tap) brings the
 *  controls back for a moment; a click on the picture, or Esc, returns to the full player. */
function Poster({ src, title, onExit }: { src: string; title: string; onExit: () => void }) {
  const t = useT();
  const [awake, setAwake] = useState(true);
  const timer = useRef<number | undefined>(undefined);
  const wake = () => {
    setAwake(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), 2500);
  };
  useEffect(() => {
    wake();
    return () => window.clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`poster${awake ? '' : ' is-idle'}`} onPointerMove={wake} onPointerDown={wake} onKeyDown={wake}>
      <Art
        className="poster-art"
        src={src}
        size={1200}
        srcSet={`${encodeURI(decodeURI(thumb(src, 1200)))} 1200w, ${encodeURI(decodeURI(src))} 2400w`}
        sizes="96vmin"
        alt={title}
        role="button"
        tabIndex={0}
        aria-label={t.leaveArt}
        onClick={onExit}
        onKeyDown={(e) => e.key === 'Enter' && onExit()}
      />
      <div className="poster-bar">
        <div className="poster-title">
          <NowLine />
        </div>
        <div className="full-sub">{title}</div>
        <Seek />
        <Controls size="sm" />
        <span className="poster-btns">
          <ScreenButton />
          <button className="icon-btn" onClick={onExit} aria-label={t.leaveArt} data-tip={t.leaveArt}>
            <CloseIcon />
          </button>
        </span>
      </div>
    </div>
  );
}

function PlayerPanel({ variant }: { variant: 'sheet' | 'dock' }) {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
  const shuffle = useShuffle();
  const modes = useShuffleModes();
  const a = useArchive();
  const shown = useShown();
  const { pane, setPane } = p;
  const root = useRef<HTMLDivElement>(null);
  const sheet = variant === 'sheet';
  // Short windows (phone on its side, a small desktop window): the list is tucked away unless asked for
  const [listOn, setListOn] = useState(() => localStorage.getItem('tmw.sheetList') === '1');
  const toggleList = () =>
    setListOn((on) => {
      localStorage.setItem('tmw.sheetList', on ? '0' : '1');
      return !on;
    });
  const drag = useDockResize();
  const [poster, setPoster] = useState(false);
  // leaving the full-screen player leaves the browser's full screen too
  useEffect(() => (sheet ? () => void (document.fullscreenElement && document.exitFullscreen().catch(() => undefined)) : undefined), [sheet]);
  const tone = useArtTone(sheet ? p.current?.image : undefined); // full screen: a solid colour from the cover
  const posterRef = useRef(poster);
  posterRef.current = poster;

  useEffect(() => {
    if (!sheet) return;
    // Space, arrows, F and M are handled site-wide (Layout); the sheet just closes on Esc
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.fullscreenElement) return;
      if (posterRef.current) setPoster(false);
      else p.setFullOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [sheet, p]);

  // Keep the playing track in view. Scroll only the list: scrollIntoView would
  // also scroll the page (or the overlay) around it.
  useEffect(() => {
    if (!p.currentTrack) return;
    const li = root.current?.querySelector<HTMLElement>(`[data-n="${p.currentTrack.n}"]`);
    // The list scrolls on its own, except on phones where the whole sheet does
    let list = li?.closest('.full-list') as HTMLElement | null;
    if (list && list.scrollHeight <= list.clientHeight) list = li?.closest('.full-body') as HTMLElement | null;
    if (!li || !list) return;
    const top = li.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    if (top < list.scrollTop || top + li.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTo({ top: Math.max(0, top - list.clientHeight / 3), behavior: 'smooth' });
  }, [p.currentTrack, pane]);

  const c = p.current;
  const tracks = c?.tracks ?? [];
  // Playing one track cut from a mix: offer to keep going with the whole mix
  // A song with lyrics: the first tab shows them instead of a tracklist
  const lyrics = !tracks.length && c?.kind === 'song' ? (a.songs.find((x) => x.accession === baseId(c.id))?.lyrics ?? '').trim() : '';
  const firstTab = tracks.length > 0 || !!lyrics;
  const showTracks = pane === 'tracks' && firstTab;

  return (
    <div
      ref={root}
      className={`full-player is-${variant}${sheet && !listOn ? ' list-off' : ''}${!sheet && drag.state ? ` is-resizing${drag.state === 'full' ? ' will-full' : ''}` : ''}${tone ? ' has-tone' : ''}`}
      role={sheet ? 'dialog' : 'region'}
      aria-label={sheet ? t.fullPlayer : t.nowPlaying}
      style={(sheet ? (tone ? { '--art-h': tone.h, '--art-s': `${tone.s}%` } : undefined) : { '--dock-w': `${drag.width}px` }) as React.CSSProperties | undefined}
    >
      {!sheet && (
        <div
          className="dock-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label={t.resizePanel}
          aria-valuenow={drag.width}
          tabIndex={0}
          data-tip={t.resizePanel}
          onPointerDown={drag.onPointerDown}
          onDoubleClick={drag.reset}
          onKeyDown={drag.onKeyDown}
        />
      )}
      {!sheet && drag.state === 'full' && <div className="dock-full-hint" data-label={t.releaseFull} role="status">
          {t.releaseFull}
        </div>}
      {!sheet && c?.image && <div className="full-bg" style={{ backgroundImage: `url("${thumb(c.image, 480)}")` }} />}
      {sheet && poster && c?.image ? (
        <Poster src={c.image} title={c.title} onExit={() => setPoster(false)} />
      ) : (
        <>
      <header className="full-head">
        {sheet ? (
          <Link to={href('/')} className="site-title full-brand" aria-label={t.siteTitle} onClick={() => p.setFullOpen(false)}>
            <Logo />
            <span>{t.archive}</span>
          </Link>
        ) : (
          <span className="dim small">{t.nowPlaying}</span>
        )}
        <span className="full-head-actions">
          {c && !sheet && (
            <ShareButton
              className="icon-btn"
              url={href(c.path) + (p.currentTrack ? `?t=${p.currentTrack.n}` : '')}
              title={p.currentTrack ? (shown.hidden(c, p.currentTrack.n) ? c.title : [p.currentTrack.title, shown.artist(p.currentTrack.artist)].filter(Boolean).join(' — ')) : c.title}
              label={p.currentTrack ? t.shareTrack : t.share}
            />
          )}
          {sheet ? (
            <>
              {/* Short windows: show or hide the list */}
              <button className={`icon-btn list-toggle${listOn ? ' is-on' : ''}`} onClick={toggleList} aria-pressed={listOn} {...tip(listOn ? t.hideList : t.showList)}>
                <QueueIcon />
              </button>
              {/* Desktop: leave full screen for the side panel or the mini player. Phones: just close. */}
              <button
                className="icon-btn hide-mobile"
                onClick={() => {
                  p.setDock('mini');
                  p.setFullOpen(false);
                }}
                {...tip(t.dockMini, 'mini')}
              >
                <MiniIcon />
              </button>
              <button
                className="icon-btn hide-mobile panel-only"
                onClick={() => {
                  p.setDock('panel');
                  p.setFullOpen(false);
                }}
                {...tip(t.dockPanel, 'mini')}
              >
                <PanelRightIcon />
              </button>
              <button className="icon-btn" onClick={() => p.setFullOpen(false)} {...tip(t.exitFull, 'full')} aria-label={t.exitFull}>
                <RestoreIcon className="hide-mobile" />
                <CloseIcon className="show-mobile" />
              </button>
            </>
          ) : (
            <>
              {/* Right-most is the close-like action: tuck the panel away into the mini player */}
              <button className="icon-btn" onClick={() => p.setFullOpen(true)} {...tip(t.fullPlayer, 'full')}>
                <MaximizeIcon />
              </button>
              <button className="icon-btn" onClick={() => p.setDock('mini')} {...tip(t.dockMini, 'mini')}>
                <MiniIcon />
              </button>
            </>
          )}
        </span>
      </header>

      {!c ? (
        <div className="full-empty">
          <p className="dim">{t.shuffleWhat}</p>
          {modes.map((m) => (
            <p key={m.mode}>
              <button className="play-btn" onClick={() => shuffle(m.mode)}>
                <ShuffleIcon className="ico" /> {m.label}
              </button>{' '}
              <span className="dim small">{m.hint}</span>
            </p>
          ))}
        </div>
      ) : (
        <div className="full-body">
          <div className="full-now">
            {c.image && !sheet ? (
              // The side panel: hover the cover for an expand icon (and the cover itself opens full screen)
              <span className="art-hover">
                <Art className="full-art" src={c.image} size={480} role="button" tabIndex={0} aria-label={t.fullPlayer} onClick={() => p.setFullOpen(true)} onKeyDown={(e) => e.key === 'Enter' && p.setFullOpen(true)} alt="" />
                <button className="art-expand" onClick={() => p.setFullOpen(true)} aria-label={t.fullPlayer} tabIndex={-1}>
                  <MaximizeIcon />
                </button>
              </span>
            ) : c.image ? (
              // Full screen, the art is huge: a sharp screen takes the original over the 1200 thumbnail
              <Art className="full-art" src={c.image} size={sheet ? 1200 : 480} {...(sheet ? { role: 'button', tabIndex: 0, 'aria-label': t.justArt, onClick: () => setPoster(true), onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && setPoster(true), srcSet: `${encodeURI(decodeURI(thumb(c.image, 1200)))} 1200w, ${encodeURI(decodeURI(c.image))} 2400w`, sizes: '(max-width: 52rem) 92vw, 70vh' } : {})} alt="" />
            ) : (
              <div className="full-art noart" />
            )}
            {sheet && p.currentTrack ? (
              <div className="full-meta has-track">
                <div className="full-title">
                  <Marquee>
                    <NowLine />
                  </Marquee>
                </div>
                <Link to={href(c.path)} className="full-sub full-from" onClick={() => p.setFullOpen(false)}>
                  <Marquee>{shown.title(c)}</Marquee>
                </Link>
              </div>
            ) : (
              <div className="full-meta">
                <Link to={href(c.path)} className="full-title" onClick={() => p.setFullOpen(false)}>
                  <Marquee>{shown.title(c)}</Marquee>
                </Link>
                <div className="full-sub">
                  <Marquee>
                    <NowLine />
                  </Marquee>
                </div>
              </div>
            )}
            <Seek />
            {sheet ? (
              // Share at the left of the transport, the browser's full screen at the right
              <div className="full-ctrl-row">
                {c && (
                  <ShareButton
                    className="icon-btn ctrl-share"
                    url={href(c.path) + (p.currentTrack ? `?t=${p.currentTrack.n}` : '')}
                    title={p.currentTrack ? (shown.hidden(c, p.currentTrack.n) ? c.title : [p.currentTrack.title, shown.artist(p.currentTrack.artist)].filter(Boolean).join(' — ')) : c.title}
                    label={p.currentTrack ? t.shareTrack : t.share}
                  />
                )}
                <Controls size="lg" />
                <ScreenButton className="icon-btn ctrl-screen" />
              </div>
            ) : (
              <Controls size="md" />
            )}
            <Volume variant="row" />
          </div>

          <div className="full-side">
            <div className="full-tabs">
              <div className="seg small">
                <button className={showTracks ? 'is-on' : ''} onClick={() => setPane('tracks')} disabled={!firstTab}>
                  {lyrics ? t.lyrics : t.tracklist}
                  {tracks.length ? ` · ${tracks.length}` : ''}
                </button>
                <button className={!showTracks ? 'is-on' : ''} onClick={() => setPane('queue')}>
                  {t.upNext} · {Math.max(0, p.queue.length - p.index - 1)}
                </button>
              </div>
              <ShuffleMenu onPicked={() => setPane('queue')} />
            </div>
            <div className="full-list">
              {showTracks && lyrics ? (
                <div className="full-lyrics">{lyrics}</div>
              ) : showTracks ? (
                <ol className="full-tracks">
                  {tracks.map((tr) => (
                    <li key={tr.n} data-n={tr.n} className={p.currentTrack?.n === tr.n ? 'is-current' : ''}>
                      <button className="linkish" onClick={() => isTime(tr.time) && p.seek(toSeconds(tr.time))} disabled={!isTime(tr.time)}>
                        <span className="acc">{String(tr.n).padStart(2, '0')}</span>
                        <span className="ft-main">
                          {shown.hidden(c, tr.n) ? (
                            <span className="ft-title is-covered">• • •</span>
                          ) : (
                            <>
                              <span className="ft-artist">{shown.artist(tr.artist)}</span>
                              <span className="ft-title">{tr.title}</span>
                            </>
                          )}
                        </span>
                        <span className="acc">{showTime(tr.time)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <QueueList head />
              )}
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
