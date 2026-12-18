import { useEffect, useMemo, useState } from 'react';
import type { Archive } from '../content/types';
import { api } from './api';

type Obj = [key: string, size: number, original?: string];
/** R2's free allowance, and what each GB past it costs a month (US dollars, as of 2026) */
const FREE_GB = 10;
const PER_GB = 0.015;
const MEDIA = 'https://media.themichaelwarren.com/';

const gb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB` : `${Math.ceil(n / 1e3)} KB`);
const unescape = (s: string) =>
  s.replace(/(%[0-9A-Fa-f]{2})+/g, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
function kind(key: string) {
  if (key.startsWith('thumbs/')) return 'Thumbnails';
  if (/\.(mp3|m4a|wav|aac|flac|ogg)$/i.test(key)) return key.startsWith('mixes/') ? 'Mix audio' : 'Other audio';
  return /\.(jpe?g|png|gif|webp|heic|svg)$/i.test(key) ? 'Pictures' : 'Other';
}

/** Admin › Storage: how much the media bucket holds, against Cloudflare's free allowance */
export default function StorageAdmin({ archive }: { archive: Archive }) {
  const [objs, setObjs] = useState<Obj[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api<{ objects: Obj[] }>('/storage')
      .then((r) => setObjs(r.objects))
      .catch((e) => setErr((e as Error).message));
  }, []);
  const used = useMemo(() => unescape(JSON.stringify(archive)), [archive]);

  if (err) return <p className="admin-error">{err}</p>;
  if (!objs) return <p className="dim">Counting the files…</p>;
  const total = objs.reduce((n, [, s]) => n + s, 0);
  const over = Math.max(0, total / 1e9 - FREE_GB);
  const kinds = new Map<string, [number, number]>();
  for (const [k, s] of objs) {
    const [n, size] = kinds.get(kind(k)) ?? [0, 0];
    kinds.set(kind(k), [n + 1, size + s]);
  }
  const biggest = [...objs].sort((a, b) => b[1] - a[1]).slice(0, 15);
  const unused = objs.filter(([k]) => !k.startsWith('thumbs/') && !used.includes(k)).sort((a, b) => b[1] - a[1]);
  const spare = unused.reduce((n, [, s]) => n + s, 0);
  const file = ([k, s, was]: Obj) => (
    <li key={k}>
      <a href={MEDIA + k.split('/').map(encodeURIComponent).join('/')} target="_blank" rel="noopener">
        {k}
      </a>
      <span className="dim small">
        {was && `was ${was} · `}
        {gb(s)}
      </span>
    </li>
  );

  return (
    <div className="storage-admin">
      <h1>Storage</h1>
      <p className="dim small">The media bucket (audio and pictures), against Cloudflare’s free allowance.</p>
      <section className="admin-card">
        <h2 className="admin-card-title">How full it is</h2>
      <p className="storage-total">
        <b>{gb(total)}</b>{' '}
        <span className="dim">
          of {FREE_GB} GB free · {objs.length.toLocaleString()} files
        </span>
      </p>
      <div className={`storage-bar${over ? ' is-over' : ''}`} role="img" aria-label={`${gb(total)} of ${FREE_GB} GB`}>
        <span style={{ width: `${Math.min(100, (total / 1e9 / FREE_GB) * 100)}%` }} />
      </div>
      <p className="small">
        {over
          ? `${over.toFixed(2)} GB over the free allowance: about $${(over * PER_GB).toFixed(2)} a month. Nothing stops working.`
          : `${(FREE_GB - total / 1e9).toFixed(2)} GB left before it starts to cost anything.`}{' '}
        <span className="dim">
          Past {FREE_GB} GB, each GB is about ${PER_GB.toFixed(3)} a month; downloads are free.
        </span>
      </p>

      <ul className="artists-list">
        {[...kinds]
          .sort((a, b) => b[1][1] - a[1][1])
          .map(([k, [n, s]]) => (
            <li key={k}>
              <span>{k}</span>
              <span className="dim small">
                {n.toLocaleString()} files · {gb(s)}
              </span>
            </li>
          ))}
      </ul>

      </section>

      <section className="admin-card">
      <h2 className="admin-card-title">Biggest files</h2>
      <ul className="artists-list storage-files">{biggest.map(file)}</ul>
      </section>

      <section className="admin-card">
      <h2 className="admin-card-title">
        Not linked from anything{' '}
        <span className="dim small">
          · {unused.length} files, {gb(spare)}
        </span>
      </h2>
      <p className="dim small">No entry or setting points at these. Some may be old versions that are safe to delete; check first, since something outside the site could still link to one.</p>
      {unused.length ? <ul className="artists-list storage-files">{unused.slice(0, 100).map(file)}</ul> : <p className="dim small">None.</p>}
      </section>
    </div>
  );
}
