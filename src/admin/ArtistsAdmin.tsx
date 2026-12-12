import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { allArtists, artistInfo, artistPath, artistSlug, suggestions, type ArtistTracks, type Suggestion } from '../content/artists';
import type { Archive } from '../content/types';
import { api } from './api';

interface Props {
  archive: Archive;
  onSaved: () => Promise<void>;
}
type Merge = { keep: string; from: string[]; name_en?: string; name_ja?: string };

const post = (path: string, body: object) => api(path, { method: 'POST', body: JSON.stringify(body) });
const mixesOf = (x: ArtistTracks) => x.mixes.slice(0, 3).map((m) => m.m.title).join(', ') + (x.mixes.length > 3 ? ` +${x.mixes.length - 3}` : '');

/** Admin › Artists: tidy the spellings across the mixes, and write about the artists */
export default function ArtistsAdmin({ archive, onSaved }: Props) {
  const [params, setParams] = useSearchParams();
  const artists = useMemo(() => allArtists(archive.mixes), [archive]);
  const todo = useMemo(() => suggestions(archive), [archive]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      await onSaved();
      setMsg({ text: done });
      return true;
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const want = params.get('name');
  const editing = want
    ? [...artists.values()].filter((x) => [x.name, artistInfo(archive, x.name)?.name_en, artistInfo(archive, x.name)?.name_ja].some((n) => n && artistSlug(n) === want)).sort((a, b) => b.count - a.count)[0]
    : undefined;
  const tab = params.get('tab') ?? (todo.length ? 'cleanup' : 'all');
  const go = (p: Record<string, string>) => setParams(p);

  return (
    <div className="admin-page artists-admin">
      <h1>
        Artists <span className="dim small">{artists.size}</span>
      </h1>
      {msg && <p className={msg.bad ? 'admin-error' : 'small'}>{msg.text}</p>}
      {editing ? (
        <Editor key={editing.name} x={editing} archive={archive} artists={artists} busy={busy} run={run} go={go} />
      ) : (
        <>
          <span className="seg" role="group">
            <button className={tab === 'cleanup' ? 'is-on' : ''} onClick={() => go({ tab: 'cleanup' })}>
              Clean up · {todo.length}
            </button>
            <button className={tab === 'all' ? 'is-on' : ''} onClick={() => go({ tab: 'all' })}>
              Write
            </button>
          </span>
          {tab === 'cleanup' ? <Cleanup todo={todo} artists={artists} busy={busy} run={run} /> : <All archive={archive} artists={artists} />}
        </>
      )}
    </div>
  );
}

type Run = (fn: () => Promise<unknown>, done: string) => Promise<boolean>;

function Cleanup({ todo, artists, busy, run }: { todo: Suggestion[]; artists: Map<string, ArtistTracks>; busy: boolean; run: Run }) {
  const sure = todo.filter((s) => s.sure);
  const maybe = todo.filter((s) => !s.sure);
  const mergeOf = (s: Suggestion): Merge => ({ keep: s.keep, from: s.names, name_en: s.name_en, name_ja: s.name_ja });
  const all = () => {
    if (!confirm(`Merge all ${sure.length} likely ones, each to the proposed spelling?`)) return;
    run(() => post('/artists/merge', { merges: sure.map(mergeOf) }), `Merged ${sure.length}.`);
  };
  if (!todo.length) return <p className="dim">Nothing to clean up. New spellings show up here after you add mixes.</p>;
  return (
    <>
      <p className="dim small">
        Merging rewrites the name in the tracklists and moves its play counts. The sheet keeps a version history if you need to undo. “Not the same” hides a pair for good.
      </p>
      {sure.length > 0 && (
        <section>
          <h2>
            Likely the same <span className="dim small">· {sure.length}</span>
            <button className="play-btn small" onClick={all} disabled={busy}>
              Merge all
            </button>
          </h2>
          {sure.map((s) => (
            <Card key={s.id} s={s} artists={artists} busy={busy} run={run} />
          ))}
        </section>
      )}
      {maybe.length > 0 && (
        <section>
          <h2>
            Your call <span className="dim small">· {maybe.length}</span>
          </h2>
          {maybe.map((s) => (
            <Card key={s.id} s={s} artists={artists} busy={busy} run={run} />
          ))}
        </section>
      )}
    </>
  );
}

function Card({ s, artists, busy, run }: { s: Suggestion; artists: Map<string, ArtistTracks>; busy: boolean; run: Run }) {
  const [keep, setKeep] = useState(s.keep);
  const [en, setEn] = useState(s.name_en ?? '');
  const [ja, setJa] = useState(s.name_ja ?? '');
  const japanese = s.names.some((n) => /[぀-ヿ一-鿿]/.test(n)) || !!(en || ja);
  const merge = () =>
    run(() => post('/artists/merge', { merges: [{ keep, from: s.names, name_en: en || undefined, name_ja: ja || undefined }] }), `Now “${keep}”.`);
  const apart = () => run(() => post('/artist', { artist: s.names[0], not_same: s.names.slice(1) }), 'Kept apart.');
  return (
    <div className="clean-card">
      <ul className="small">
        {s.names.map((n) => (
          <li key={n}>
            <button className={`toggle-chip${keep === n ? ' is-on' : ''}`} onClick={() => setKeep(n)} title="Use this spelling">
              {n}
            </button>
            <span className="dim">
              {plural(artists.get(n)?.count ?? 0)} · {artists.get(n) && mixesOf(artists.get(n)!)}
            </span>
          </li>
        ))}
      </ul>
      <div className="clean-fields">
        <label className="small">
          Spelling to keep
          <input value={keep} onChange={(e) => setKeep(e.target.value)} />
        </label>
        {japanese && (
          <>
            <label className="small">
              EN name
              <input value={en} onChange={(e) => setEn(e.target.value)} placeholder="shown on the English site" />
            </label>
            <label className="small">
              JA name
              <input value={ja} onChange={(e) => setJa(e.target.value)} placeholder="shown on the Japanese site" />
            </label>
          </>
        )}
      </div>
      <p className="clean-actions">
        <button className="play-btn small" onClick={merge} disabled={busy || !keep.trim()}>
          Merge
        </button>
        {s.names.length > 1 && (
          <button className="tool-btn small" onClick={apart} disabled={busy}>
            Not the same
          </button>
        )}
        <span className="dim small">{s.why}</span>
      </p>
    </div>
  );
}
const plural = (n: number) => (n === 1 ? '1 track' : `${n} tracks`);

function All({ archive, artists }: { archive: Archive; artists: Map<string, ArtistTracks> }) {
  const [q, setQ] = useState('');
  const [unwritten, setUnwritten] = useState(true);
  const [max, setMax] = useState(60);
  const list = [...artists.values()]
    .filter((x) => {
      const i = artistInfo(archive, x.name);
      if (unwritten && !q && (i?.blurb || i?.blurb_ja)) return false;
      return !q || [x.name, i?.name_en, i?.name_ja].join(' ').toLowerCase().includes(q.toLowerCase());
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return (
    <>
      <p className="artists-filter">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an artist" aria-label="Find an artist" />
        <label className="small">
          <input type="checkbox" checked={unwritten} onChange={(e) => setUnwritten(e.target.checked)} /> Only those without a note
        </label>
      </p>
      <ul className="artists-list">
        {list.slice(0, max).map((x) => (
          <li key={x.name}>
            <Link to={`/admin/artists?name=${encodeURIComponent(artistSlug(x.name))}`}>{x.name}</Link>
            <span className="dim small">
              {plural(x.count)} · {x.mixes.length} {x.mixes.length === 1 ? 'mix' : 'mixes'}
            </span>
          </li>
        ))}
      </ul>
      {list.length > max && (
        <button className="linkish small" onClick={() => setMax(max + 100)}>
          Show more ({list.length - max} left)
        </button>
      )}
    </>
  );
}

function Editor({ x, archive, artists, busy, run, go }: { x: ArtistTracks; archive: Archive; artists: Map<string, ArtistTracks>; busy: boolean; run: Run; go: (p: Record<string, string>) => void }) {
  const info = artistInfo(archive, x.name);
  const saved = { name_en: info?.name_en ?? '', name_ja: info?.name_ja ?? '', blurb: info?.blurb ?? '', blurb_ja: info?.blurb_ja ?? '', links: (info?.links ?? []).join('\n') };
  const [f, setF] = useState(saved);
  const [other, setOther] = useState('');
  const [rename, setRename] = useState('');
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const set = (k: keyof typeof saved) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((d) => ({ ...d, [k]: e.target.value }));
  const save = () => run(() => post('/artist', { artist: x.name, ...f }), 'Saved. The site picks it up within a minute.');
  const mergeIn = async () => {
    if (!confirm(`Merge “${other}” into “${x.name}”?`)) return;
    if (await run(() => post('/artists/merge', { merges: [{ keep: x.name, from: [other] }] }), `“${other}” is now “${x.name}”.`)) setOther('');
  };
  const renameTo = async () => {
    const to = rename.trim();
    if (!confirm(`Rename “${x.name}” to “${to}” in every tracklist?`)) return;
    if (await run(() => post('/artists/merge', { merges: [{ keep: to, from: [x.name] }] }), `Renamed to “${to}”.`)) go({ name: artistSlug(to) });
  };
  return (
    <div className="artist-edit">
      <p className="small">
        <button className="linkish" onClick={() => go({ tab: 'all' })}>
          ← All artists
        </button>{' '}
        · <a href={`/en${artistPath(x.name)}`}>View page ↗</a>
      </p>
      <h2>{x.name}</h2>
      <p className="dim small">
        {plural(x.count)} in {x.mixes.length} {x.mixes.length === 1 ? 'mix' : 'mixes'}:{' '}
        {x.mixes.map(({ m, tracks }) => `${m.title} (${tracks.map((t) => t.title).join(', ')})`).join(' · ')}
      </p>
      <label>
        What you know about them
        <textarea rows={6} value={f.blurb} onChange={set('blurb')} placeholder="From memory: where you first heard them, a show you saw, why they keep turning up…" />
      </label>
      <label>
        日本語 (optional)
        <textarea rows={4} value={f.blurb_ja} onChange={set('blurb_ja')} />
      </label>
      <label>
        Links to support them (one per line: Bandcamp first, then their own site)
        <textarea rows={3} value={f.links} onChange={set('links')} placeholder="https://…bandcamp.com" />
      </label>
      <div className="clean-fields">
        <label>
          EN name
          <input value={f.name_en} onChange={set('name_en')} placeholder={x.name} />
        </label>
        <label>
          JA name
          <input value={f.name_ja} onChange={set('name_ja')} placeholder={x.name} />
        </label>
      </div>
      <p>
        <button className="play-btn" onClick={save} disabled={busy || !dirty}>
          Save
        </button>
      </p>
      <details>
        <summary className="small">Spelling</summary>
        <datalist id="artist-names">
          {[...artists.keys()].filter((n) => n !== x.name).map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <p className="artists-filter">
          <input list="artist-names" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Another spelling of this artist" aria-label="Another spelling to merge in" />
          <button className="tool-btn small" onClick={mergeIn} disabled={busy || !artists.has(other)}>
            Merge it in
          </button>
        </p>
        <p className="artists-filter">
          <input value={rename} onChange={(e) => setRename(e.target.value)} placeholder={`Rename “${x.name}” to…`} aria-label="New spelling" />
          <button className="tool-btn small" onClick={renameTo} disabled={busy || !rename.trim() || rename.trim() === x.name}>
            Rename
          </button>
        </p>
      </details>
    </div>
  );
}
