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
          {tab === 'cleanup' ? <Cleanup todo={todo} artists={artists} busy={busy} run={run} /> : <All archive={archive} artists={artists} busy={busy} run={run} />}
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
        <section className="admin-card">
          <h2 className="admin-card-title">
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
        <section className="admin-card">
          <h2 className="admin-card-title">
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

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#', '日'];
/** Filed like a record shop: by the EN name when there is one, "The" ignored; Japanese without one under 日 */
const sortName = (archive: Archive, name: string) => (artistInfo(archive, name)?.name_en || name).replace(/^the\s+/i, '');
const letterOf = (s: string) => {
  const c = s.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase();
  if (c >= 'A' && c <= 'Z') return c;
  return /[\u3040-\u30ff\u4e00-\u9fff]/.test(c) ? '日' : '#';
};
const SORTS = [
  ['tracks', 'Most tracks'],
  ['az', 'A–Z'],
  ['za', 'Z–A'],
] as const;

function All({ archive, artists, busy, run }: { archive: Archive; artists: Map<string, ArtistTracks>; busy: boolean; run: Run }) {
  // Sort, letter and search live in the address, so coming back from an artist keeps your place
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const letter = params.get('letter') ?? '';
  const sort = params.get('sort') ?? 'tracks';
  const unwritten = params.get('unwritten') !== '0';
  const [max, setMax] = useState(60);
  const [typed, setTyped] = useState<Record<string, string>>({}); // EN names being filled in
  const fill = Object.entries(typed).filter(([, v]) => v.trim());
  const saveNames = async () => {
    if (await run(() => post('/artist', { many: fill.map(([artist, name_en]) => ({ artist, name_en })) }), `Saved ${fill.length === 1 ? 'the name' : `${fill.length} names`}.`)) setTyped({});
  };
  const filling = letter === '日';
  const set = (k: string, v: string) => {
    setMax(60);
    setParams(
      (p) => {
        p.set('tab', 'all');
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );
  };
  const pool = [...artists.values()].filter((x) => {
    const i = artistInfo(archive, x.name);
    if (unwritten && !filling && !q && (i?.blurb || i?.blurb_ja)) return false;
    return !q || [x.name, i?.name_en, i?.name_ja].join(' ').toLowerCase().includes(q.toLowerCase());
  });
  const have = new Set(pool.map((x) => letterOf(sortName(archive, x.name))));
  const abc = (a: ArtistTracks, b: ArtistTracks) => sortName(archive, a.name).localeCompare(sortName(archive, b.name), 'ja', { sensitivity: 'base', numeric: true });
  const list = pool
    .filter((x) => !letter || letterOf(sortName(archive, x.name)) === letter)
    .sort((a, b) => (sort === 'az' ? abc(a, b) : sort === 'za' ? abc(b, a) : b.count - a.count || abc(a, b)));
  const back = (name: string) => {
    const p = new URLSearchParams(params);
    p.set('name', artistSlug(name));
    return `/admin/artists?${p}`;
  };
  return (
    <>
      <section className="admin-card">
        <h2 className="admin-card-title">Find <span className="dim small">search, sort and jump by letter</span></h2>
      <p className="artists-filter">
        <input type="search" value={q} onChange={(e) => set('q', e.target.value)} placeholder="Find an artist" aria-label="Find an artist" />
        <span className="seg" role="group" aria-label="Sort">
          {SORTS.map(([k, label]) => (
            <button key={k} className={sort === k ? 'is-on' : ''} aria-pressed={sort === k} onClick={() => set('sort', k === 'tracks' ? '' : k)}>
              {label}
            </button>
          ))}
        </span>
        <label className="small">
          <input type="checkbox" checked={unwritten} onChange={(e) => set('unwritten', e.target.checked ? '' : '0')} /> Only those without a note
        </label>
      </p>
      <p className="artist-letters" role="group" aria-label="Jump to a letter">
        <button className={letter ? '' : 'is-on'} onClick={() => set('letter', '')}>
          All
        </button>
        {LETTERS.map((l) => (
          <button key={l} className={letter === l ? 'is-on' : ''} disabled={!have.has(l)} onClick={() => set('letter', letter === l ? '' : l)} title={l === '日' ? 'Japanese names still without an EN name' : undefined}>
            {l === '日' ? '日 · no EN name' : l}
          </button>
        ))}
      </p>
      </section>

      <section className="admin-card">
      <p className="dim small">
        {list.length === 1 ? '1 artist' : `${list.length} artists`}
        {filling && ' without an EN name: type as many as you like, then Save (or press Enter).'}
      </p>
      <ul className="artists-list">
        {list.slice(0, max).map((x) => {
          const en = artistInfo(archive, x.name)?.name_en;
          return (
            <li key={x.name} className={filling ? 'is-filling' : undefined}>
              <span>
                <Link to={back(x.name)}>{en || x.name}</Link>
                {en && en !== x.name && <span className="dim small"> {x.name}</span>}
              </span>
              {filling && (
                <input
                  value={typed[x.name] ?? ''}
                  onChange={(e) => setTyped((t) => ({ ...t, [x.name]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && fill.length && !busy && saveNames()}
                  placeholder="EN name"
                  aria-label={`EN name for ${x.name}`}
                />
              )}
              <span className="dim small">
                {plural(x.count)} · {x.mixes.length} {x.mixes.length === 1 ? 'mix' : 'mixes'}
              </span>
            </li>
          );
        })}
      </ul>
      {filling && (
        <p>
          <button className="play-btn small" onClick={saveNames} disabled={busy || !fill.length}>
            Save {fill.length || ''} {fill.length === 1 ? 'name' : 'names'}
          </button>
        </p>
      )}
      {list.length > max && (
        <button className="linkish small" onClick={() => setMax(max + 100)}>
          Show more ({list.length - max} left)
        </button>
      )}
      </section>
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
  const [params] = useSearchParams();
  const keep = () => {
    const p = new URLSearchParams(params);
    p.delete('name');
    p.set('tab', 'all');
    return Object.fromEntries(p);
  };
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
        <button className="linkish" onClick={() => go(keep())}>
          ← All artists
        </button>{' '}
        · <a href={`/en${artistPath(x.name)}`}>View page ↗</a>
      </p>
      <h2 className="admin-page-name">{x.name}</h2>
      <p className="dim small">
        {plural(x.count)} in {x.mixes.length} {x.mixes.length === 1 ? 'mix' : 'mixes'} · <a href="#in-mixes" onClick={(e) => (e.preventDefault(), document.getElementById('in-mixes')?.scrollIntoView({ behavior: 'smooth' }))}>see them ↓</a>
      </p>
      <section className="admin-card">
        <h2 className="admin-card-title">Your note <span className="dim small">from memory, in your own words</span></h2>
      <label>
        <span className="fl">What you know about them</span>
        <textarea rows={6} value={f.blurb} onChange={set('blurb')} placeholder="From memory: where you first heard them, a show you saw, why they keep turning up…" />
      </label>
      <label>
        <span className="fl">日本語 (optional)</span>
        <textarea rows={4} value={f.blurb_ja} onChange={set('blurb_ja')} />
      </label>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Links and names <span className="dim small">where to support them, and how they’re shown</span></h2>
      <label>
        <span className="fl">Links to support them</span>
        <span className="dim small">one per line: Bandcamp first, then their own site</span>
        <textarea rows={3} value={f.links} onChange={set('links')} placeholder="https://…bandcamp.com" />
      </label>
      <div className="clean-fields">
        <label>
          <span className="fl">EN name</span>
          <input value={f.name_en} onChange={set('name_en')} placeholder={x.name} />
        </label>
        <label>
          <span className="fl">JA name</span>
          <input value={f.name_ja} onChange={set('name_ja')} placeholder={x.name} />
        </label>
      </div>
      <p>
        <button className="play-btn" onClick={save} disabled={busy || !dirty}>
          Save
        </button>
      </p>
      </section>

      <section id="in-mixes" className="admin-card">
        <h2 className="admin-card-title">In the mixes</h2>
        <ul className="edit-mixes">
          {[...x.mixes]
            .sort((a, b) => (!a.m.date !== !b.m.date ? (a.m.date ? -1 : 1) : a.m.date.localeCompare(b.m.date)))
            .map(({ m, tracks }) => (
              <li key={m.accession}>
                <div className="em-head">
                  {/* a new tab, so a half-written note stays put */}
                  <a href={`/en/mixes/${m.slug}`} target="_blank" rel="noopener">
                    {m.title} ↗
                  </a>
                  <span className="dim small">{m.date.slice(0, 4)}</span>
                  <Link className="small" to={`/admin/mixes/${m.accession}`} onClick={(e) => dirty && !confirm('Leave without saving your note?') && e.preventDefault()}>
                    edit mix
                  </Link>
                </div>
                <ul>
                  {tracks.map((t) => (
                    <li key={t.n}>
                      <span className="dim small">{String(t.n).padStart(2, '0')}</span>
                      <a href={`/en/mixes/${m.slug}#t${t.n}`} target="_blank" rel="noopener">
                        {t.title || x.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
        </ul>
      </section>
      <section className="admin-card">
      <details>
        <summary className="small"><b>Spelling</b> <span className="dim">merge another spelling in, or rename this one</span></summary>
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
      </section>
    </div>
  );
}
