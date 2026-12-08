import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Archive, Went } from '../content/types';
import { keyTip, MOD } from '../components/Shortcuts';
import { api } from './api';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}
type Form = { date: string; artists: string; venue: string; city: string; link: string; notes: string; published: boolean };

const EMPTY: Form = { date: '', artists: '', venue: '', city: '', link: '', notes: '', published: true };
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const toForm = (s: Went, published: boolean): Form => ({ date: s.date, artists: s.artists.join(' / '), venue: s.venue, city: s.city, link: s.link, notes: s.notes, published });
const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

function used(list: Went[], pick: (s: Went) => string) {
  const n = new Map<string, number>();
  for (const s of list) {
    const v = pick(s).trim();
    if (v) n.set(v, (n.get(v) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** Unsaved edits in the open form, so switching rows can ask first. */
const dirtyRef = { current: false };
type Opener = (acc: string | null, from?: string) => void;

/** The went tab (concerts gone to): a filterable table with a drawer editor (?edit=WENT-012 or ?edit=new). */
export default function WentAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const { acc } = useParams();
  return acc ? <WentEditor key={acc} data={data} acc={acc} onSaved={onSaved} /> : <WentTable data={data} onSaved={onSaved} />;
}

function WentTable({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const list0 = data.archive.went ?? [];
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const year = params.get('year') ?? '';
  const [sel, setSel] = useState(-1);
  const editing = params.get('edit');
  const open: Opener = useCallback(
    (acc, from) => {
      if (acc === params.get('edit') && !from) return;
      if (dirtyRef.current && !confirm('Leave without saving your changes?')) return;
      dirtyRef.current = false;
      setParams(
        (p) => {
          if (acc) p.set('edit', acc);
          else p.delete('edit');
          if (from) p.set('from', from);
          else p.delete('from');
          return p;
        },
        { replace: true },
      );
    },
    [params, setParams],
  );
  const openRef = useRef(open);
  openRef.current = open;
  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );
  const years = [...new Set(list0.map((s) => s.date.slice(0, 4)))].sort().reverse();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = list0.filter(
    (s) => (!year || s.date.startsWith(year)) && words.every((w) => [s.accession, s.date, s.venue, s.city, s.artists.join(' '), s.notes].join(' ').toLowerCase().includes(w)),
  );

  // J / K move through rows (and, with the drawer open, open the next one); Enter opens; Esc closes
  const listRef = useRef(list);
  listRef.current = list;
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const selRef = useRef(sel);
  selRef.current = sel;
  useEffect(() => {
    const i = list.findIndex((s) => s.accession === editing);
    if (editing && i >= 0) setSel(i);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      const l = listRef.current;
      if (e.key === 'j' || e.key === 'k') {
        const ed = editingRef.current;
        const from = ed && ed !== 'new' ? l.findIndex((s) => s.accession === ed) : selRef.current;
        const n = Math.max(0, Math.min(l.length - 1, (from < 0 && e.key === 'k' ? l.length : from) + (e.key === 'j' ? 1 : -1)));
        setSel(n);
        if (ed && l[n]?.accession) openRef.current(l[n].accession);
      } else if (e.key === 'Enter') {
        const s = l[selRef.current];
        if (s?.accession) openRef.current(s.accession);
      } else if (e.key === 'Escape' && editingRef.current) {
        openRef.current(null);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.querySelector('.went-admin tbody tr.is-sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);
  void onSaved;

  return (
    <div className={`admin-split${editing ? ' has-drawer' : ''}`}>
      <div className="shows-admin went-admin admin-split-list">
        <h1>
          Went to <span className="dim small">{list0.length}</span>{' '}
          <button className="play-btn small" onClick={() => open('new')} {...keyTip('Add a concert you went to')}>
            + New
          </button>
        </h1>
        <p className="dim small">
          Concerts you went to, from the sheet’s <code>went</code> tab: listed on{' '}
          <a href="/en/went-to" target="_blank" rel="noopener">
            /went-to ↗
          </a>
          . The shows you played are under Shows.
        </p>
        <div className="admin-tools shows-admin-tools">
          <input type="search" placeholder={`Filter ${list0.length} concerts…`} value={q} onChange={(e) => set('q', e.target.value)} />
          <select value={year} onChange={(e) => set('year', e.target.value)} aria-label="Year">
            <option value="">Every year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          {(q || year) && <span className="dim small">{list.length} shown</span>}
        </div>
        <table className="admin-table">
          <thead>
            <tr>
              <th className="nowrap">No.</th>
              <th className="nowrap">Date</th>
              <th>Artists</th>
              <th>Venue</th>
              <th className="hide-narrow">City</th>
              <th className="nowrap">Link</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s, i) => {
              const draft = s.accession && data.published[s.accession] === false;
              const to = s.accession ? `/admin/went/${s.accession}` : '';
              return (
                <tr
                  key={s.accession || `${s.date}-${s.venue}-${i}`}
                  className={`${i === sel ? 'is-sel' : ''}${draft ? ' is-draft' : ''}${s.accession && s.accession === editing ? ' is-open' : ''}${to ? ' is-clickable' : ''}`}
                  onClick={(ev) => {
                    if (!s.accession || (ev.target as HTMLElement).closest('a')) return;
                    setSel(i);
                    open(s.accession);
                  }}
                >
                  <td className="acc nowrap">{s.accession || <span className="dim">new</span>}</td>
                  <td className="nowrap">{s.date}</td>
                  <td>
                    {to ? (
                      <Link
                        to={to}
                        onClick={(ev) => {
                          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
                          ev.preventDefault();
                          setSel(i);
                          open(s.accession);
                        }}
                      >
                        {s.artists.join(' / ') || <span className="dim">(no artists)</span>}
                      </Link>
                    ) : (
                      s.artists.join(' / ')
                    )}
                    {draft && <span className="badge small"> draft</span>}
                  </td>
                  <td className="small">{s.venue}</td>
                  <td className="dim small hide-narrow">{s.city}</td>
                  <td className="small">
                    {s.link && (
                      <a href={s.link} target="_blank" rel="noopener" title={s.link}>
                        ↗
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editing && (
        <aside className="admin-drawer" aria-label={`Edit ${editing}`}>
          <WentEditor key={`${editing}/${params.get('from') ?? ''}`} data={data} acc={editing} onSaved={onSaved} drawer={open} />
        </aside>
      )}
    </div>
  );
}

function WentEditor({ data, acc, onSaved, drawer }: { data: Data; acc: string; onSaved: () => Promise<void>; drawer?: Opener }) {
  const nav = useNavigate();
  const all = data.archive.went ?? [];
  const isNew = acc === 'new';
  const existing = isNew ? undefined : all.find((s) => s.accession === acc);
  const [params] = useSearchParams();
  // "Save & add another" carries the date's year/month, venue and city into the next blank form
  const carried: Form = useMemo(() => {
    const c = params.get('from');
    const src = c ? all.find((s) => s.accession === c) : undefined;
    return src ? { ...EMPTY, date: src.date.slice(0, 8), venue: src.venue, city: src.city } : EMPTY;
  }, [params, all]);
  const initial = existing ? toForm(existing, data.published[existing.accession] !== false) : carried;
  const [f, setF] = useState<Form>(initial);
  const saved = useRef(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = !same(f, saved.current);
  dirtyRef.current = dirty;
  useEffect(() => () => void (dirtyRef.current = false), []);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const cities = useMemo(() => used(all, (s) => s.city), [all]);
  const venues = useMemo(() => used(all, (s) => s.venue), [all]);
  const venueCity = (v: string) => all.find((s) => s.venue === v && s.city)?.city ?? '';

  const sorted = useMemo(() => [...all].filter((s) => s.accession).sort((a, b) => a.date.localeCompare(b.date) || a.accession.localeCompare(b.accession)), [all]);
  const at = existing ? sorted.findIndex((s) => s.accession === existing.accession) : -1;
  const prev = at > 0 ? sorted[at - 1] : undefined;
  const next = at >= 0 && at < sorted.length - 1 ? sorted[at + 1] : undefined;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async (then: 'stay' | 'another' = 'stay') => {
    if (busy) return;
    if (!DATE_RE.test(f.date.trim())) {
      setMsg({ ok: false, text: 'Date must look like 2018-07-28 (or 2018-07, or 2018).' });
      return;
    }
    setBusy('Saving…');
    setMsg(null);
    try {
      const row: Record<string, string> = {
        date: f.date.trim(),
        artists: f.artists
          .split(/\s+\/\s+/)
          .map((x) => x.trim())
          .filter(Boolean)
          .join(' / '),
        venue: f.venue,
        city: f.city,
        link: f.link.trim(),
        notes: f.notes,
        published: f.published ? 'TRUE' : 'FALSE',
        ...(existing ? { accession: existing.accession } : {}),
      };
      const r = await api<{ saved: { accession: string } }>('/save', { method: 'POST', body: JSON.stringify({ tab: 'went', row }) });
      saved.current = f;
      dirtyRef.current = false;
      await onSaved();
      const a = r.saved.accession;
      if (then === 'another') drawer ? drawer('new', a) : nav(`/admin/went/new?from=${a}`);
      else if (isNew) drawer ? drawer(a) : nav(`/admin/went/${a}`, { replace: true });
      else setMsg({ ok: true, text: 'Saved. The site updates within about a minute.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!existing || !confirm(`Delete ${existing.accession} (${existing.date}, ${existing.artists.join(' / ')}) from the sheet? This can’t be undone here.`)) return;
    setBusy('Deleting…');
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'went', row: { accession: existing.accession }, remove: true }) });
      saved.current = f;
      dirtyRef.current = false;
      await onSaved();
      if (drawer) drawer(null);
      else nav('/admin/went');
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      setBusy(null);
    }
  };

  // ⌘S saves; ⌘⇧S saves and starts another
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current(e.shiftKey ? 'another' : 'stay');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!isNew && !existing)
    return (
      <p>
        No concert {acc}. <Link to="/admin/went">All of them</Link>
      </p>
    );

  return (
    <div className={`admin-editor show-editor${drawer ? ' in-drawer' : ''}`}>
      {drawer ? (
        <p className="crumbs drawer-head">
          <span className="acc">{existing?.accession ?? 'new'}</span>
          {existing && (
            <>
              {prev && (
                <button className="linkish small" onClick={() => drawer(prev.accession)} {...keyTip('Earlier')}>
                  ← {prev.date}
                </button>
              )}
              {next && (
                <button className="linkish small" onClick={() => drawer(next.accession)} {...keyTip('Later')}>
                  {next.date} →
                </button>
              )}
              <Link to={`/admin/went/${existing.accession}`} className="dim small" {...keyTip('Open as a full page')}>
                Full page ↗
              </Link>
            </>
          )}
          <button className="icon-btn drawer-close" onClick={() => drawer(null)} {...keyTip('Close', 'Esc')} aria-label="Close">
            ×
          </button>
        </p>
      ) : (
        <div className="crumbs small">
          <Link to="/admin">Admin</Link> / <Link to="/admin/went">Went to</Link> / {existing?.accession ?? 'new'}
        </div>
      )}
      <h1>{existing ? f.artists || 'Concert' : 'New concert'}</h1>
      {existing && (
        <p className="dim small">
          {existing.accession} · {f.date}
        </p>
      )}

      <datalist id="went-cities">
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="went-venues">
        {venues.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <div className="admin-form">
        <div className="admin-field">
          <label htmlFor="w-artists">Artists</label>
          <input id="w-artists" value={f.artists} placeholder="Green Day / Superdrag" onChange={(e) => set('artists', e.target.value)} autoFocus={isNew} />
          <div className="dim small">Headliner first; separate them with “ / ” (spaces around it, so +/- stays one band)</div>
        </div>
        <div className="show-editor-row">
          <div className="admin-field">
            <label htmlFor="w-date">Date</label>
            <input id="w-date" value={f.date} placeholder="1997-11-26" onChange={(e) => set('date', e.target.value)} aria-invalid={!!f.date && !DATE_RE.test(f.date.trim())} />
            <div className="dim small">YYYY-MM-DD, or 1997-11 / 1997 when unsure</div>
          </div>
          <div className="admin-field">
            <label htmlFor="w-venue">Venue</label>
            <input
              id="w-venue"
              list="went-venues"
              value={f.venue}
              onChange={(e) => {
                const v = e.target.value;
                setF((x) => ({ ...x, venue: v, city: x.city || venueCity(v) }));
              }}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="w-city">City</label>
            <input id="w-city" list="went-cities" value={f.city} placeholder="Minneapolis, MN" onChange={(e) => set('city', e.target.value)} />
          </div>
        </div>
        <div className="admin-field">
          <label htmlFor="w-link">Link</label>
          <input id="w-link" value={f.link} placeholder="https://www.setlist.fm/…" onChange={(e) => set('link', e.target.value)} />
          <div className="dim small">A setlist, Songkick page, photos…</div>
        </div>
        <div className="admin-field">
          <label htmlFor="w-notes">Notes</label>
          <textarea id="w-notes" rows={4} value={f.notes} placeholder="Markdown: who you went with, what they played…" onChange={(e) => set('notes', e.target.value)} />
        </div>
        <div className="admin-field">
          <label>
            <input type="checkbox" checked={f.published} onChange={(e) => set('published', e.target.checked)} /> Published
          </label>
          <div className="dim small">Untick to keep it off the site.</div>
        </div>
      </div>

      {existing && (
        <p className="dim small">
          <button className="linkish dim small show-delete" onClick={remove} disabled={!!busy}>
            Delete this concert
          </button>
        </p>
      )}

      <div className={`admin-savebar${dirty ? ' is-dirty' : ''}`}>
        <button className="play-btn" onClick={() => save()} disabled={!!busy || (!dirty && !isNew)} {...keyTip(dirty ? 'Save to the Sheet' : 'Nothing to save', `${MOD}S`)}>
          {dirty || isNew ? 'Save' : 'Saved ✓'}
        </button>
        <button className="tool-btn" onClick={() => save('another')} disabled={!!busy || (!dirty && !isNew)} {...keyTip('Save, then a new one at the same venue', `${MOD}⇧S`)}>
          Save &amp; add another
        </button>
        {dirty && !busy && (
          <button
            className="linkish dim"
            onClick={() => {
              if (confirm('Discard your unsaved changes?')) setF(saved.current);
            }}
          >
            Discard
          </button>
        )}
        {busy ? <span className="dim">{busy}</span> : msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>}
      </div>
    </div>
  );
}
