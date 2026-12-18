import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { entryKey, trackKey, usePlays } from '../content/plays';
import type { Archive, Mix, Playable } from '../content/types';
import { isTime, pathOf, toSeconds } from '../content/util';
import { api } from './api';
import { clearLog, readLog } from '../player/log';

type Day = [day: string, whole: number, tracks: number];
type Place = [country: string, region: string, total: number, recent: number];
const countryName = new Intl.DisplayNames(['en'], { type: 'region' });
const flag = (c: string) => String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0)));

/** Where listens came from: countries, each opening to its prefectures or states */
function Places({ places }: { places: Place[] }) {
  const by = new Map<string, { total: number; recent: number; regions: [string, number][] }>();
  for (const [c, region, total, recent] of places) {
    const x = by.get(c) ?? { total: 0, recent: 0, regions: [] };
    x.total += total;
    x.recent += recent;
    x.regions.push([region || 'not known', total]);
    by.set(c, x);
  }
  const rows = [...by].sort((a, b) => b[1].total - a[1].total);
  if (!rows.length) return <p className="dim">Nothing yet.</p>;
  return (
    <div className="places">
      {rows.map(([c, x]) => (
        <details key={c}>
          <summary>
            <span aria-hidden="true">{flag(c)}</span> {countryName.of(c)} <b>{x.total.toLocaleString()}</b>
            <span className="dim small"> · {x.recent.toLocaleString()} in the last 30 days</span>
          </summary>
          <ul className="small">
            {x.regions
              .sort((a, b) => b[1] - a[1])
              .map(([r, n]) => (
                <li key={r}>
                  {r} <span className="dim">{n.toLocaleString()}</span>
                </li>
              ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
const DAYS = 90;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const short = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Plays per day for the last 90 days: one measure at a time (whole entries, or tracks), bars with a hover readout */
function DayChart({ days, measure }: { days: Day[]; measure: 1 | 2 }) {
  const [hover, setHover] = useState<number | null>(null);
  const series = useMemo(() => {
    const by = new Map(days.map((d) => [d[0], d]));
    const out: { day: string; n: number }[] = [];
    const today = new Date();
    for (let i = DAYS - 1; i >= 0; i--) {
      const d = iso(new Date(today.getTime() - i * 864e5));
      out.push({ day: d, n: by.get(d)?.[measure] ?? 0 });
    }
    return out;
  }, [days, measure]);
  const max = Math.max(1, ...series.map((x) => x.n));
  const W = DAYS * 10;
  const H = 120;
  const what = measure === 1 ? 'play' : 'track play';
  const h = hover != null ? series[hover] : null;
  return (
    <figure className="plays-chart">
      <p className="plays-readout small" aria-live="polite">
        {h ? (
          <>
            <b>{short(h.day)}</b> · {plural(h.n, what)}
          </>
        ) : (
          <span className="dim">{series.some((x) => x.n) ? <>Hover a day for its count · busiest day {plural(Math.max(...series.map((x) => x.n)), what)}</> : `No ${what}s in the last ${DAYS} days`}</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${what}s per day, last ${DAYS} days`} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H} y2={H} className="pc-base" />
        {series.map((x, i) => {
          const bh = x.n ? Math.max(3, (x.n / max) * (H - 6)) : 0;
          return (
            <g key={x.day} onMouseEnter={() => setHover(i)}>
              {/* the hit target is the whole column, bigger than the bar */}
              <rect x={i * 10} y="0" width="10" height={H} className="pc-hit" />
              {bh > 0 && <rect x={i * 10 + 1} y={H - bh} width="8" height={bh} rx="2" className={`pc-bar${hover === i ? ' is-on' : ''}`} />}
            </g>
          );
        })}
        {[0, Math.floor(DAYS / 2), DAYS - 1].map((i) => (
          <text key={i} x={i * 10 + 5} y={H + 14} textAnchor={i === 0 ? 'start' : i === DAYS - 1 ? 'end' : 'middle'} className="pc-axis">
            {short(series[i].day)}
          </text>
        ))}
      </svg>
    </figure>
  );
}

/** One mix's track plays by position, so a drop-off shows */
function Reach({ mix, plays }: { mix: Mix; plays: (k: string) => number }) {
  const [hover, setHover] = useState<number | null>(null);
  const tracks = [...mix.tracks].sort((a, b) => (isTime(a.time) && isTime(b.time) ? toSeconds(a.time) - toSeconds(b.time) : a.n - b.n));
  const counts = tracks.map((tr) => plays(trackKey(mix, tr)));
  // A very long mix (500, 1000): tracks grouped into at most 60 bars, so each stays visible
  const per = Math.ceil(tracks.length / 60);
  const cols = Array.from({ length: Math.ceil(tracks.length / per) }, (_, c) => ({ from: c * per, to: Math.min(tracks.length, (c + 1) * per) - 1, n: counts.slice(c * per, (c + 1) * per).reduce((x, y) => x + y, 0) }));
  const max = Math.max(1, ...cols.map((c) => c.n));
  const col = hover != null ? cols[hover] : null;
  const label = !col
    ? `${tracks.length} tracks${per > 1 ? `, ${per} to a bar` : ''}`
    : per > 1
      ? `Tracks ${col.from + 1}–${col.to + 1} · ${plural(col.n, 'play')}`
      : `${col.from + 1}. ${[tracks[col.from].artist, tracks[col.from].title].filter(Boolean).join(' – ')} · ${plural(col.n, 'play')}`;
  return (
    <li>
      <span className="reach-head">
        <Link to={`/admin/mixes/${mix.accession}`}>{mix.title}</Link>
        <span className="dim small">
          {plural(plays(entryKey(mix)), 'play')} · first track {counts[0] ?? 0} · last track {counts[counts.length - 1] ?? 0}
        </span>
      </span>
      <span className="reach-bars" onMouseLeave={() => setHover(null)} aria-label={`Track plays in order: ${cols.map((c) => c.n).join(', ')}`}>
        {cols.map((c, i) => (
          <span key={i} className={`reach-col${hover === i ? ' is-on' : ''}`} onMouseEnter={() => setHover(i)}>
            <span className="reach-bar" style={{ height: c.n ? `${Math.max(8, (c.n / max) * 100)}%` : 0 }} />
          </span>
        ))}
      </span>
      <span className="reach-readout small dim">{label}</span>
    </li>
  );
}

/** This device's player log (newest first): what happened before a stop or a wrong lock-screen title */
function DeviceLog() {
  const [lines, setLines] = useState(readLog);
  const [copied, setCopied] = useState(false);
  const text = lines.map((l) => l.join('  ')).join('\n');
  const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return (
    <section className="admin-card">
      <h2>
        This device’s player log
        <span className="seg small">
          <button onClick={() => setLines(readLog())}>Refresh</button>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(text).then(() => setCopied(true));
            }}
            disabled={!lines.length}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={() => {
              clearLog();
              setLines([]);
            }}
            disabled={!lines.length}
          >
            Clear
          </button>
        </span>
      </h2>
      <p className="dim small">
        What the player on this phone or computer did, newest first: plays, pauses, stalls, errors, reloads, and each title sent to the lock screen and CarPlay. Kept on this device only (last 300
        lines), never sent anywhere.
      </p>
      {lines.length ? (
        <ol className="device-log small">
          {[...lines].reverse().map(([at, ev, detail], i) => (
            <li key={i} className={`dl-${ev}`}>
              <span className="dim">{when(at)}</span> <b>{ev}</b> {detail}
            </li>
          ))}
        </ol>
      ) : (
        <p className="dim">Nothing logged on this device yet.</p>
      )}
    </section>
  );
}

export default function PlaysAdmin({ archive, published }: { archive: Archive; published: Record<string, boolean> }) {
  const stats = usePlays();
  const [days, setDays] = useState<Day[] | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [measure, setMeasure] = useState<1 | 2>(1);
  useEffect(() => {
    api<{ days: Day[]; places?: Place[] }>('/plays')
      .then((r) => (setDays(r.days), setPlaces(r.places ?? [])))
      .catch((e) => setErr((e as Error).message));
  }, []);

  const plays = (k: string) => stats?.counts.get(k)?.[0] ?? 0;
  const live = (e: Playable) => published[e.accession] !== false;

  const sum = (from: number, to: number, m: 1 | 2) => {
    const a = iso(new Date(Date.now() - from * 864e5)), b = iso(new Date(Date.now() - to * 864e5));
    return (days ?? []).filter((d) => d[0] > a && d[0] <= b).reduce((s, d) => s + d[m], 0);
  };
  const week = sum(7, 0, measure), lastWeek = sum(14, 7, measure), month = sum(30, 0, measure);
  const allTime = (days ?? []).reduce((s, d) => s + d[measure], 0);

  // Mixes whose tracks have been heard, most played first
  const reached = archive.mixes
    .filter((m) => live(m) && m.audio && m.tracks.some((tr) => plays(trackKey(m, tr)) > 0))
    .sort((a, b) => plays(entryKey(b)) - plays(entryKey(a)) || b.tracks.reduce((s, tr) => s + plays(trackKey(b, tr)), 0) - a.tracks.reduce((s, tr) => s + plays(trackKey(a, tr)), 0));

  const never = (
    [
      ['Songs', archive.songs, 'songs'],
      ['Mixes', archive.mixes, 'mixes'],
      ['Albums', archive.albums ?? [], 'albums'],
    ] as [string, Playable[], string][]
  ).map(([label, list, tab]) => [label, list.filter((e) => live(e) && e.audio && !plays(entryKey(e))), tab] as const);

  return (
    <div className="admin-page plays-admin">
      <h1>Plays</h1>
      <p className="dim small">
        Public play counts, as on the site’s <a href="/en/plays">Most played</a> page. A play is 30 seconds of listening (or most of a short track); a track inside a mix counts once it’s heard
        the same way. Nothing here says who listened.
      </p>
      {err && <p className="admin-error">{err}</p>}

      <section className="admin-card">
        <h2>
          Plays over time
          <span className="seg small">
            <button className={measure === 1 ? 'is-on' : ''} aria-pressed={measure === 1} onClick={() => setMeasure(1)}>
              Songs, mixes, albums
            </button>
            <button className={measure === 2 ? 'is-on' : ''} aria-pressed={measure === 2} onClick={() => setMeasure(2)}>
              Tracks inside mixes
            </button>
          </span>
        </h2>
        {!days ? (
          <p className="dim">Loading…</p>
        ) : (
          <>
            <div className="plays-tiles">
              <div>
                <b>{week.toLocaleString()}</b>
                <span className="dim small">
                  last 7 days{lastWeek || week ? ` · ${week >= lastWeek ? '+' : '−'}${Math.abs(week - lastWeek)} vs the week before` : ''}
                </span>
              </div>
              <div>
                <b>{month.toLocaleString()}</b>
                <span className="dim small">last 30 days</span>
              </div>
              <div>
                <b>{allTime.toLocaleString()}</b>
                <span className="dim small">since {days[0] ? short(days[0][0]) : 'the start'}</span>
              </div>
            </div>
            <DayChart days={days} measure={measure} />
          </>
        )}
      </section>

      <section className="admin-card">
        <h2>Where people listen from</h2>
        <p className="dim small">
          Countries and regions, as Cloudflare places each listen (VPNs and phone networks can put people elsewhere). December 9–12, 2026 were filled in afterwards from Cloudflare’s request
          records, countries only. Not tied to what was played; no addresses are kept.
        </p>
        {places ? <Places places={places} /> : <p className="dim">Loading…</p>}
      </section>

      <section className="admin-card">
        <h2>How far people get into a mix</h2>
        <p className="dim small">
          Each bar is one track, in order; its height is how often that track was heard. A falling line is where listeners stop. Tracks played on their own (from a shuffle or a
          search) count too, so it’s a rough guide, not exact.
        </p>
        {!stats ? (
          <p className="dim">Loading…</p>
        ) : reached.length ? (
          <ul className="reach-list">
            {reached.slice(0, 20).map((m) => (
              <Reach key={m.accession} mix={m} plays={plays} />
            ))}
          </ul>
        ) : (
          <p className="dim">No tracks heard yet.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>Never played</h2>
        <p className="dim small">Published, with audio, and nobody has listened yet.</p>
        {!stats ? (
          <p className="dim">Loading…</p>
        ) : (
          never.map(([label, list, tab]) =>
            list.length ? (
              <details key={label} className="never-group">
                <summary>
                  {label} <span className="dim">{list.length}</span>
                </summary>
                <ul className="never-list small">
                  {list.map((e) => (
                    <li key={e.accession}>
                      <Link to={`/admin/${tab}/${e.accession}`}>{e.title}</Link> <span className="dim">{e.date.slice(0, 4)}</span>{' '}
                      <a href={`/en${pathOf(e)}`} className="dim">
                        view
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p key={label} className="dim small">
                {label}: every one has been played.
              </p>
            ),
          )
        )}
      </section>

      <DeviceLog />
    </div>
  );
}
