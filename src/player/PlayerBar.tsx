import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtTime } from '../content/util';
import { useHref, useT } from '../i18n/lang';
import { usePlayer } from './PlayerContext';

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
          <ol>
            {p.queue.map((q, i) => (
              <li key={q.id} className={i === p.index ? 'is-current' : ''}>
                <button className="linkish" onClick={() => p.jump(i)}>
                  <span className="acc">{q.id}</span> {q.title}
                </button>
                <button className="linkish dim" aria-label="remove" onClick={() => p.remove(i)}>
                  ×
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="player-progress" aria-hidden="true">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="player-row">
        {c.image && <img className="player-art" src={c.image} alt="" />}
        <div className="player-meta">
          <Link to={href(c.path)} className="player-title">
            {c.title}
          </Link>
          <div className="player-sub">
            {p.currentTrack ? (
              <>
                <span className="acc">{String(p.currentTrack.n).padStart(2, '0')}</span> {p.currentTrack.artist} — {p.currentTrack.title}
              </>
            ) : (
              c.subtitle
            )}
          </div>
        </div>
        <div className="player-controls">
          <button onClick={p.prev} aria-label="previous" disabled={p.index === 0 && p.time < 5}>
            ⏮
          </button>
          <button className="player-play" onClick={p.toggle} aria-label={p.playing ? t.pause : t.play}>
            {p.buffering && p.playing ? '…' : p.playing ? '❚❚' : '▶'}
          </button>
          <button onClick={p.next} aria-label="next" disabled={p.index + 1 >= p.queue.length}>
            ⏭
          </button>
        </div>
        <div className="player-seek">
          <span className="time">{fmtTime(p.time)}</span>
          <input
            type="range"
            min={0}
            max={p.duration || 0}
            step={1}
            value={p.time}
            onChange={(e) => p.seek(Number(e.target.value))}
            aria-label="seek"
          />
          <span className="time">{fmtTime(p.duration)}</span>
        </div>
        <button className="player-queue-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          ☰ {p.queue.length}
        </button>
      </div>
    </div>
  );
}
