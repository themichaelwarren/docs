import { useEffect, useRef, useState } from 'react';
import Art from '../components/Art';
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, ShuffleIcon } from '../components/icons';
import Marquee from '../components/Marquee';
import { Link } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { fmtTime, thumb, toSeconds } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer, type PlayerItem } from './PlayerContext';
import { toItem, trackItems } from './toItem';

/** Shuffle every playable song + mix in the archive into the queue. */
export function useRadio() {
  const a = useArchive();
  const lang = useLang();
  const p = usePlayer();
  return () => {
    const all = [...a.songs, ...a.mixes].filter((e) => e.audio).map((e) => toItem(e, lang));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    p.playList(all);
    p.setFullOpen(true);
  };
}

/** Shuffle every timed track from every mix (each plays just its stretch of the mix file). */
export function useTrackRadio() {
  const a = useArchive();
  const lang = useLang();
  const p = usePlayer();
  return () => {
    const all = a.mixes.flatMap((m) => trackItems(m, lang));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    p.playList(all);
    p.setFullOpen(true);
  };
}

function Controls({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const p = usePlayer();
  const t = useT();
  return (
    <div className={`player-controls is-${size}`}>
      <button onClick={p.prev} aria-label="previous" disabled={p.index === 0 && p.time < 5}>
        <PrevIcon />
      </button>
      <button className="player-play" onClick={p.toggle} aria-label={p.playing ? t.pause : t.play}>
        {p.buffering && p.playing ? '…' : p.playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button onClick={p.next} aria-label="next" disabled={p.index + 1 >= p.queue.length}>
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

function NowLine() {
  const p = usePlayer();
  const c = p.current!;
  return p.currentTrack ? (
    <>
      <span className="acc">{String(p.currentTrack.n).padStart(2, '0')}</span> {p.currentTrack.artist} — {p.currentTrack.title}
    </>
  ) : (
    <>{c.subtitle}</>
  );
}

/** Second line for a queued item: artist · mix for a track, kind · date otherwise. */
function queueSub(q: PlayerItem, t: ReturnType<typeof useT>) {
  if (q.start != null) return q.subtitle;
  const date = q.subtitle.split(' · ')[1] ?? '';
  return [q.kind === 'mix' ? t.kindMix : t.kindSong, date].filter(Boolean).join(' · ');
}

function QueueList({ onPick }: { onPick?: () => void }) {
  const p = usePlayer();
  const t = useT();
  return (
    <ol className="queue-list">
      {p.queue.map((q, i) => (
        <li key={q.id + i} className={i === p.index ? 'is-current' : ''}>
          <button
            className="linkish"
            onClick={() => {
              p.jump(i);
              onPick?.();
            }}
          >
            {q.image ? <Art className="q-art" src={q.image} alt="" loading="lazy" /> : <span className="q-art noart" />}
            <span className="q-text">
              <span className="q-title">{q.title}</span>
              <span className="q-sub">{queueSub(q, t)}</span>
            </span>
          </button>
          <button className="linkish dim q-remove" aria-label="remove" onClick={() => p.remove(i)}>
            ×
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Full-width bar along the bottom. */
export default function PlayerBar() {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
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
              {t.upNext} · {p.queue.length}
            </span>
            <span>
              <button className="linkish" onClick={p.clear}>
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
          <button className="player-art-btn" onClick={() => p.setFullOpen(true)} title={t.fullPlayer}>
            <Art className="player-art" src={c.image} alt="" />
          </button>
        )}
        <div className="player-meta">
          <Link to={href(c.path)} className="player-title">
            <Marquee>{c.title}</Marquee>
          </Link>
          <div className="player-sub">
            <Marquee>
              <NowLine />
            </Marquee>
          </div>
        </div>
        <Controls />
        <Seek />
        <div className="player-tools">
          <button className="tool-btn hide-mobile" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={t.upNext}>
            ☰ {p.queue.length}
          </button>
          <button className="tool-btn hide-mobile" onClick={() => p.setDock('side')} title={t.dockSide}>
            ⇤
          </button>
          <button className="tool-btn" onClick={() => p.setFullOpen(true)} title={t.fullPlayer}>
            ⇱
          </button>
        </div>
      </div>
    </div>
  );
}

/** Compact card at the bottom of the sidebar. */
export function SidePlayer() {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
  if (!p.current) return null;
  const c = p.current;
  const pct = p.duration ? (p.time / p.duration) * 100 : 0;
  return (
    <div className="side-player" role="region" aria-label={t.nowPlaying}>
      <div className="side-player-top">
        {c.image && (
          <button className="player-art-btn" onClick={() => p.setFullOpen(true)} title={t.fullPlayer}>
            <Art src={c.image} alt="" />
          </button>
        )}
        <div className="player-meta">
          <Link to={href(c.path)} className="player-title">
            <Marquee>{c.title}</Marquee>
          </Link>
          <div className="player-sub">
            <Marquee>
              <NowLine />
            </Marquee>
          </div>
        </div>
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
      <div className="side-player-row">
        <span className="time">
          {fmtTime(p.time)} / {fmtTime(p.duration)}
        </span>
        <Controls size="sm" />
        <span className="side-player-tools">
          <button className="tool-btn" onClick={() => p.setDock('bar')} title={t.dockBar}>
            ⇩
          </button>
          <button className="tool-btn" onClick={() => p.setFullOpen(true)} title={t.fullPlayer}>
            ⇱
          </button>
        </span>
      </div>
    </div>
  );
}

/** Shuffle button that offers the two shuffle modes in a small pop-up. */
function ShuffleMenu({ onPick }: { onPick: (mode: 'radio' | 'tracks') => void }) {
  const t = useT();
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
  const choose = (mode: 'radio' | 'tracks') => {
    setOpen(false);
    onPick(mode);
  };
  return (
    <div className="shuffle-menu" ref={ref}>
      <button className="tool-btn shuffle-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t.shuffle} title={t.shuffle}>
        <ShuffleIcon />
      </button>
      {open && (
        <div className="shuffle-pop" role="menu">
          <button role="menuitem" onClick={() => choose('radio')}>
            <span className="mt-icon">
              <ShuffleIcon />
            </span>
            <span className="sp-text">
              <span className="sp-label">{t.radio}</span>
              <span className="sp-hint">{t.radioHint}</span>
            </span>
          </button>
          <button role="menuitem" onClick={() => choose('tracks')}>
            <span className="mt-icon">
              <ShuffleIcon />
            </span>
            <span className="sp-text">
              <span className="sp-label">{t.trackRadio}</span>
              <span className="sp-hint">{t.tracksHint}</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/** Full-screen "radio" view: big art, the mix's tracklist following along, the queue. */
export function FullPlayer() {
  const p = usePlayer();
  const t = useT();
  const href = useHref();
  const radio = useRadio();
  const trackRadio = useTrackRadio();
  const [pane, setPane] = useState<'tracks' | 'queue'>('tracks');

  useEffect(() => {
    if (!p.fullOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
      if (e.key === 'Escape') p.setFullOpen(false);
      else if (e.key === ' ') {
        e.preventDefault();
        p.toggle();
      } else if (e.key === 'ArrowRight') p.seek(Math.min(p.duration, p.time + 15));
      else if (e.key === 'ArrowLeft') p.seek(Math.max(0, p.time - 15));
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [p.fullOpen, p]);

  // Keep the playing track in view. Scroll only the list: scrollIntoView would
  // also scroll the (overflow: hidden) overlay and push the header off screen.
  useEffect(() => {
    if (!p.fullOpen || !p.currentTrack) return;
    const li = document.getElementById(`full-t${p.currentTrack.n}`);
    // Desktop scrolls the list; phones scroll the whole body
    let list = li?.closest('.full-list') as HTMLElement | null;
    if (list && list.scrollHeight <= list.clientHeight) list = li?.closest('.full-body') as HTMLElement | null;
    if (!li || !list) return;
    const top = li.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    if (top < list.scrollTop || top + li.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTo({ top: Math.max(0, top - list.clientHeight / 3), behavior: 'smooth' });
  }, [p.fullOpen, p.currentTrack]);

  if (!p.fullOpen) return null;
  const c = p.current;
  const tracks = c?.tracks ?? [];
  const showTracks = pane === 'tracks' && tracks.length > 0;

  return (
    <div className="full-player" role="dialog" aria-label={t.fullPlayer}>
      {c?.image && <div className="full-bg" style={{ backgroundImage: `url("${thumb(c.image, 480)}")` }} />}
      <header className="full-head">
        <span className="dim small">{t.siteTitle}</span>
        <span className="full-head-actions">
          <button className="tool-btn" onClick={() => p.setFullOpen(false)} aria-label={t.close}>
            ✕
          </button>
        </span>
      </header>

      {!c ? (
        <div className="full-empty">
          <p>
            <button className="play-btn" onClick={radio}>
              <ShuffleIcon className="ico" /> {t.radio}
            </button>{' '}
            <span className="dim small">{t.radioHint}</span>
          </p>
          <p>
            <button className="play-btn" onClick={trackRadio}>
              <ShuffleIcon className="ico" /> {t.trackRadio}
            </button>{' '}
            <span className="dim small">{t.tracksHint}</span>
          </p>
        </div>
      ) : (
        <div className="full-body">
          <div className="full-now">
            {c.image ? <Art className="full-art" src={c.image} size={1200} alt="" /> : <div className="full-art noart" />}
            <div className="full-meta">
              <Link to={href(c.path)} className="full-title" onClick={() => p.setFullOpen(false)}>
                <Marquee>{c.title}</Marquee>
              </Link>
              <div className="full-sub">
                <Marquee>
                  <NowLine />
                </Marquee>
              </div>
            </div>
            <Seek />
            <Controls size="lg" />
          </div>

          <div className="full-side">
            <div className="full-tabs">
              <div className="seg small">
                <button className={showTracks ? 'is-on' : ''} onClick={() => setPane('tracks')} disabled={!tracks.length}>
                  {t.tracklist}
                  {tracks.length ? ` · ${tracks.length}` : ''}
                </button>
                <button className={!showTracks ? 'is-on' : ''} onClick={() => setPane('queue')}>
                  {t.upNext} · {p.queue.length}
                </button>
              </div>
              <ShuffleMenu
                onPick={(mode) => {
                  if (mode === 'radio') radio();
                  else trackRadio();
                  setPane('queue');
                }}
              />
            </div>
            <div className="full-list">
              {showTracks ? (
                <ol className="full-tracks">
                  {tracks.map((tr) => (
                    <li key={tr.n} id={`full-t${tr.n}`} className={p.currentTrack?.n === tr.n ? 'is-current' : ''}>
                      <button className="linkish" onClick={() => p.seek(toSeconds(tr.time))}>
                        <span className="acc">{String(tr.n).padStart(2, '0')}</span>
                        <span className="ft-main">
                          <span className="ft-artist">{tr.artist}</span>
                          <span className="ft-title">{tr.title}</span>
                        </span>
                        <span className="acc">{tr.time}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <QueueList />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
