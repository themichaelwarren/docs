import { useEffect, useRef, useState } from 'react';
import type { Track } from '../content/types';
import { fmtMark, fmtTime, isTime, toSeconds } from '../content/util';
import { usePlayer } from '../player/PlayerContext';
import { keyTip, tip } from '../components/Shortcuts';

/**
 * Mark-while-listening: play the mix here and hit M (or the big button) as
 * each track starts — the time lands on the next track in the list. Times can
 * be nudged (±1s coarse, ±0.1s fine), clicked to jump there and check, or re-marked.
 *
 * Keys while the tool is open (and you're not typing in a field):
 *   M / Enter  mark the next track      Space  play / pause
 *   ← / →      back / forward 5s        ⇧← / ⇧→  1s
 *   , / .      nudge the active row 0.1s earlier / later    < / >  1s
 *   Z          undo the last mark
 * The active row is the one last marked, nudged, set or clicked.
 */
export default function MarkTool({ src, tracks, setTracks }: { src: string; tracks: Track[]; setTracks: (fn: (t: Track[]) => Track[]) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const site = usePlayer();
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [history, setHistory] = useState<{ i: number; prev: string; added: boolean }[]>([]);
  const [active, setActive] = useState(-1);

  // Next track to mark = first one after track 1 without a time (track 1 is 0:00)
  const nextIdx = (() => {
    const i = tracks.findIndex((t, k) => k > 0 && !isTime(t.time));
    return i >= 0 ? i : tracks.length;
  })();

  // Stop the site player so the two don't play over each other
  useEffect(() => {
    if (site.playing) site.toggle();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Track 1 starts at the top of the mix
    if (tracks.length && !isTime(tracks[0].time)) setTracks((ts) => ts.map((t, k) => (k === 0 ? { ...t, time: '0:00' } : t)));
  }, [tracks.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const seek = (t: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || t, t));
    setTime(el.currentTime);
  };

  // Computed from the current tracklist (no nested state updates, so a
  // mark is applied exactly once)
  const mark = () => {
    const el = audio.current;
    if (!el) return;
    const stamp = fmtMark(el.currentTime);
    const i = nextIdx;
    setActive(i);
    if (i < tracks.length) {
      setHistory((h) => [...h, { i, prev: tracks[i].time, added: false }]);
      setTracks((ts) => ts.map((t, k) => (k === i ? { ...t, time: stamp } : t)));
    } else {
      // Ran out of rows: add one so the title can be filled in after
      setHistory((h) => [...h, { i, prev: '', added: true }]);
      setTracks((ts) => [...ts, { n: ts.length + 1, artist: '', title: '', time: stamp }]);
    }
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setActive(-1);
    setTracks((ts) => (last.added ? ts.filter((_, k) => k !== last.i) : ts.map((t, k) => (k === last.i ? { ...t, time: last.prev } : t))));
  };

  const setNow = (i: number) => {
    const el = audio.current;
    if (!el) return;
    setActive(i);
    setHistory((h) => [...h, { i, prev: tracks[i].time, added: false }]);
    setTracks((ts) => ts.map((t, k) => (k === i ? { ...t, time: fmtMark(el.currentTime) } : t)));
  };

  const nudge = (i: number, d: number) => {
    setActive(i);
    setTracks((ts) => ts.map((t, k) => (k === i && isTime(t.time) ? { ...t, time: fmtMark(Math.max(0, toSeconds(t.time) + d)) } : t)));
  };
  const jumpTo = (i: number) => {
    setActive(i);
    seek(toSeconds(tracks[i].time));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = audio.current;
      if (!el) return;
      if (e.key === 'm' || e.key === 'M' || e.key === 'Enter') {
        e.preventDefault();
        mark();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (el.paused) el.play();
        else el.pause();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(el.currentTime - (e.shiftKey ? 1 : 5));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seek(el.currentTime + (e.shiftKey ? 1 : 5));
      } else if ((e.key === ',' || e.key === '.' || e.key === '<' || e.key === '>') && active >= 0 && active < tracks.length) {
        e.preventDefault();
        const coarse = e.key === '<' || e.key === '>';
        const later = e.key === '.' || e.key === '>';
        nudge(active, (later ? 1 : -1) * (coarse ? 1 : 0.1));
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate]);

  const next = tracks[nextIdx];

  return (
    <div className="mark-tool">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <div className="mark-transport">
        <button className="tool-btn" onClick={() => seek(time - 5)} {...keyTip('Back 5s (⇧ 1s)', '←')}>
          −5s
        </button>
        <button className="play-btn" onClick={() => (audio.current?.paused ? audio.current.play() : audio.current?.pause())} {...keyTip(playing ? 'Pause' : 'Play', 'Space')}>
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button className="tool-btn" onClick={() => seek(time + 5)} {...keyTip('Forward 5s (⇧ 1s)', '→')}>
          +5s
        </button>
        <span className="mark-clock">
          {fmtTime(time)} <span className="dim">/ {fmtTime(duration)}</span>
        </span>
        <select value={rate} onChange={(e) => setRate(Number(e.target.value))} {...keyTip('Playback speed')} className="mark-rate">
          {[1, 1.25, 1.5, 2].map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </div>
      <input className="mark-scrub" type="range" min={0} max={duration || 0} step={0.1} value={time} onChange={(e) => seek(Number(e.target.value))} aria-label="scrub" />
      <div className="mark-main">
        <button className="mark-btn" onClick={mark} {...keyTip('Stamp the next track at the current time', 'M')}>
          <span className="mark-btn-label">Mark ⏎ M</span>
          <span className="mark-btn-next">
            {next ? (
              <>
                {String(nextIdx + 1).padStart(2, '0')} {next.artist || next.title ? `${next.artist} — ${next.title}` : '(untitled)'}
              </>
            ) : (
              'adds a new row'
            )}
          </span>
        </button>
        <button className="linkish small" onClick={undo} disabled={!history.length} {...keyTip('Undo the last mark', 'Z')}>
          ↶ Undo (Z)
        </button>
      </div>
      <p className="dim small">
        Space play/pause · ←/→ 5s · ⇧←/⇧→ 1s · marks land to the tenth of a second · −1s −.1 / +.1 +1s nudge a time · <kbd>,</kbd> <kbd>.</kbd> nudge the
        highlighted row 0.1s, <kbd>&lt;</kbd> <kbd>&gt;</kbd> 1s · click a time to jump there and check it · ⌖ sets a row to the current time
      </p>
      <MarkRows tracks={tracks} nextIdx={nextIdx} active={active} time={time} onJump={jumpTo} onSetNow={setNow} onNudge={nudge} />
    </div>
  );
}

/** A time split so every row lines up: "4:45" gets an invisible ".0" to match "4:45.3". */
function MarkTime({ value }: { value: string }) {
  const m = /^(.*?)(\.\d)?$/.exec(value)!;
  return (
    <>
      {m[1]}
      <span className={m[2] ? '' : 'ghost'}>{m[2] ?? '.0'}</span>
    </>
  );
}

function MarkRows({
  tracks,
  nextIdx,
  active,
  time,
  onJump,
  onSetNow,
  onNudge,
}: {
  tracks: Track[];
  nextIdx: number;
  active: number;
  time: number;
  onJump: (i: number) => void;
  onSetNow: (i: number) => void;
  onNudge: (i: number, d: number) => void;
}) {
  // Which row is playing now
  let playingIdx = -1;
  tracks.forEach((t, i) => {
    if (isTime(t.time) && toSeconds(t.time) <= time + 0.25) playingIdx = i;
  });
  // The time slot is as wide as the longest time ("1:02:03.4"), so nothing shifts as times change
  const widest = Math.max(4, ...tracks.map((t) => (isTime(t.time) ? t.time.replace(/\.\d+$/, '').length : 0)));
  const nudges = (i: number, sign: 1 | -1, disabled: boolean) =>
    ([1, 0.1] as const)
      .slice()
      .sort((a, b) => (sign < 0 ? b - a : a - b))
      .map((d) => {
        const label = `${sign < 0 ? '−' : '+'}${d === 1 ? '1s' : '.1'}`;
        return (
          <button key={d} className={`mark-nudge${d === 1 ? ' is-coarse' : ''}`} onClick={() => onNudge(i, sign * d)} disabled={disabled} {...tip(`${sign < 0 ? 'Earlier' : 'Later'} ${d === 1 ? '1 second' : '0.1 second'}`)}>
            {label}
          </button>
        );
      });
  return (
    <ol className="mark-rows" style={{ '--time-w': `${widest + 2}ch` } as React.CSSProperties}>
      {tracks.map((t, i) => (
        <li key={i} className={`${i === nextIdx ? 'is-next' : ''}${i === playingIdx ? ' is-playing' : ''}${i === active ? ' is-active' : ''}`}>
          <span className="acc">{String(i + 1).padStart(2, '0')}</span>
          <span className="mark-row-name">
            {t.artist || t.title ? (
              <>
                {t.artist} — {t.title}
              </>
            ) : (
              <span className="dim">(untitled)</span>
            )}
          </span>
          <span className="mark-row-time">
            {nudges(i, -1, !isTime(t.time))}
            {isTime(t.time) ? (
              <button className="linkish mark-time" onClick={() => onJump(i)} {...keyTip('Jump here to check it')}>
                <MarkTime value={t.time} />
              </button>
            ) : (
              <span className="dim mark-time">—:—</span>
            )}
            {nudges(i, 1, !isTime(t.time))}
            <button className="linkish" onClick={() => onSetNow(i)} {...tip('Set to the current time')}>
              ⌖
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}
