import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Art from '../components/Art';
import type { Archive, Mix } from '../content/types';
import { api } from './api';

interface Props {
  data: { archive: Archive; published: Record<string, boolean> };
  onSaved: () => Promise<void>;
}
type Body = { name: string; rename?: string; blurb?: string; blurb_ja?: string; add?: string[]; remove?: string[] };
type Run = (body: Body, done: string) => Promise<boolean>;

const byDate = (x: Mix, y: Mix) => x.date.localeCompare(y.date) || x.accession.localeCompare(y.accession, undefined, { numeric: true });

/** Admin › Series: the mix series, what there is to say about each, and which mixes are in them */
export default function SeriesAdmin({ data, onSaved }: Props) {
  const a = data.archive;
  const [params, setParams] = useSearchParams();
  const open = params.get('name') ?? '';
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [fresh, setFresh] = useState('');
  const names = [...new Set([...a.mixes.map((m) => m.series ?? ''), ...(a.series ?? []).map((s) => s.name)])].filter(Boolean).sort((x, y) => x.localeCompare(y));
  const run: Run = async (body, done) => {
    setBusy(true);
    setMsg(null);
    try {
      await api('/series', { method: 'POST', body: JSON.stringify(body) });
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
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = fresh.trim();
    if (!name) return;
    if (names.some((n) => n.toLowerCase() === name.toLowerCase())) return setMsg({ text: 'That series is already there.', bad: true });
    if (await run({ name }, `“${name}” added. Now put some mixes in it.`)) {
      setFresh('');
      setParams({ name });
    }
  };

  return (
    <div className="series-admin">
      <h1>
        Series <span className="dim small">{names.length}</span>
      </h1>
      {msg && <p className={msg.bad ? 'admin-error' : 'small'}>{msg.text}</p>}
      {open && names.includes(open) ? (
        <Editor key={open} name={open} data={data} busy={busy} run={run} back={() => setParams({})} go={(name) => setParams({ name })} />
      ) : (
        <>
          <section className="admin-card">
            <h2 className="admin-card-title">New series <span className="dim small">name it, then put mixes in it</span></h2>
          <form className="sa-add" onSubmit={create}>
            <input value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder="Name a new series" aria-label="New series name" />
            <button className="play-btn small" disabled={busy || !fresh.trim()}>
              + New series
            </button>
          </form>
          </section>
          <section className="admin-card">
            <h2 className="admin-card-title">All series <span className="dim small">{names.length}</span></h2>
          <ul className="artists-list">
            {names.map((n) => {
              const count = a.mixes.filter((m) => m.series === n).length;
              const note = (a.series ?? []).find((s) => s.name === n);
              return (
                <li key={n}>
                  <Link to={`/admin/series?name=${encodeURIComponent(n)}`}>{n}</Link>
                  <span className="dim small">
                    {count === 1 ? '1 mix' : `${count} mixes`} · {note?.blurb || note?.blurb_ja ? 'has a blurb' : 'no blurb yet'}
                  </span>
                </li>
              );
            })}
          </ul>
          </section>
        </>
      )}
    </div>
  );
}

function Editor({ name, data, busy, run, back, go }: { name: string; data: Props['data']; busy: boolean; run: Run; back: () => void; go: (n: string) => void }) {
  const a = data.archive;
  const note = (a.series ?? []).find((s) => s.name === name);
  const saved = { blurb: note?.blurb ?? '', blurb_ja: note?.blurb_ja ?? '' };
  const [f, setF] = useState(saved);
  const [add, setAdd] = useState('');
  const [rename, setRename] = useState('');
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const mine = a.mixes.filter((m) => m.series === name).sort(byDate);
  const label = (m: Mix) => `${m.title} (${m.accession})${m.series ? ` — now in ${m.series}` : ''}`;
  const chosen = a.mixes.find((m) => label(m) === add);
  const addIt = async () => {
    if (!chosen) return;
    // A mix is in one series at a time
    if (chosen.series && !confirm(`Move “${chosen.title}” from ${chosen.series} to ${name}?`)) return;
    if (await run({ name, add: [chosen.accession] }, `Added “${chosen.title}”.`)) setAdd('');
  };
  const renameIt = async () => {
    const to = rename.trim();
    if (!confirm(`Rename “${name}” to “${to}” on every mix in it?`)) return;
    if (await run({ name, rename: to }, `Renamed to “${to}”.`)) go(to);
  };
  return (
    <div className="artist-edit">
      <p className="small">
        <button className="linkish" onClick={() => (!dirty || confirm('Leave without saving the blurb?')) && back()}>
          ← All series
        </button>{' '}
        ·{' '}
        <a href={`/en/mixes?series=${encodeURIComponent(name)}`} target="_blank" rel="noopener">
          View on the site ↗
        </a>
      </p>
      <h2 className="admin-page-name">{name}</h2>
      <section className="admin-card">
        <h2 className="admin-card-title">About this series <span className="dim small">shown on the site when Mixes is filtered to it</span></h2>
      <label>
        <span className="fl">English</span>
        <textarea rows={5} value={f.blurb} onChange={(e) => setF({ ...f, blurb: e.target.value })} placeholder="Where the idea came from, the rules you gave yourself, who they were for…" />
      </label>
      <label>
        <span className="fl">日本語 (optional)</span>
        <textarea rows={4} value={f.blurb_ja} onChange={(e) => setF({ ...f, blurb_ja: e.target.value })} />
      </label>
      <p>
        <button className="play-btn" disabled={busy || !dirty} onClick={() => run({ name, ...f }, 'Saved. The site picks it up within a minute.')}>
          Save
        </button>
      </p>
      </section>

      <section className="admin-card">
      <h2 className="admin-card-title">Mixes in it <span className="dim small">{mine.length}</span></h2>
      <div className="sa-add">
        <input list="series-mixes" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add a mix: type its name" aria-label="Mix to add" />
        <datalist id="series-mixes">
          {a.mixes
            .filter((m) => m.series !== name)
            .sort((x, y) => x.title.localeCompare(y.title))
            .map((m) => (
              <option key={m.accession} value={label(m)} />
            ))}
        </datalist>
        <button className="play-btn small" disabled={busy || !chosen} onClick={addIt}>
          + Add
        </button>
      </div>
      <ul className="sa-list">
        {mine.map((m) => (
          <li key={m.accession}>
            {m.image ? <Art src={m.image} alt="" loading="lazy" /> : <span className="noart" />}
            <span className="sa-main">
              <Link to={`/admin/mixes/${m.accession}`}>{m.title}</Link>
              <span className="dim small">
                {m.date || 'undated'}
                {data.published[m.accession] === false && ' · draft'}
              </span>
            </span>
            <button className="tool-btn small" disabled={busy} onClick={() => run({ name, remove: [m.accession] }, `Took “${m.title}” out.`)}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      </section>

      <section className="admin-card">
      <details>
        <summary className="small">Rename the series</summary>
        <p className="artists-filter">
          <input value={rename} onChange={(e) => setRename(e.target.value)} placeholder={`Rename “${name}” to…`} aria-label="New series name" />
          <button className="tool-btn small" disabled={busy || !rename.trim() || rename.trim() === name} onClick={renameIt}>
            Rename
          </button>
        </p>
      </details>
      </section>
    </div>
  );
}
