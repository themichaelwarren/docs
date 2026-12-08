import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Archive, Show } from '../content/types';
import { keyTip, MOD } from '../components/Shortcuts';
import { api } from './api';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}
type Form = { date: string; city: string; venue: string; bands: string[]; event: string; setlist: string; notes: string; published: boolean };

const EMPTY: Form = { date: '', city: '', venue: '', bands: [], event: '', setlist: '', notes: '', published: true };
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const toForm = (s: Show, published: boolean): Form => ({ date: s.date, city: s.city, venue: s.venue, bands: [...s.bands], event: s.event, setlist: s.setlist, notes: s.notes, published });
const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

/** Acts on any bill: bands in the archive's order first, then other names (Solo…) by how often they played. */
function actsByUse(shows: Show[], a: Archive) {
  const n = new Map<string, number>();
  for (const s of shows) for (const b of s.bands) n.set(b, (n.get(b) ?? 0) + 1);
  const bands = a.bands.map((b) => b.slug).filter((k) => n.has(k));
  const rest = [...n].filter(([k]) => !bands.includes(k)).sort((x, y) => y[1] - x[1]).map(([k]) => k);
  return [...bands, ...rest];
}

/** Values already used in a column, most used first, for the inputs' suggestions. */
function used(shows: Show[], pick: (s: Show) => string) {
  const n = new Map<string, number>();
  for (const s of shows) {
    const v = pick(s).trim();
    if (v) n.set(v, (n.get(v) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** Unsaved edits in the open show form, so switching shows can ask first. */
const dirtyRef = { current: false };
type Opener = (acc: string | null, from?: string) => void;

/** The shows tab: a filterable table with a drawer editor (?edit=SHOW-012 or ?edit=new); /admin/shows/SHOW-012 is the full page. */
export default function ShowsAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const { acc } = useParams();
  return acc ? <ShowEditor key={acc} data={data} acc={acc} onSaved={onSaved} /> : <ShowTable data={data} onSaved={onSaved} />;
}

function ShowTable({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const shows = data.archive.shows ?? [];
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const band = params.get('band') ?? '';
  const year = params.get('year') ?? '';
  const [busy, setBusy] = useState<string | null>(null);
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
  const bandName = (slug: string) => data.archive.bands.find((b) => b.slug === slug)?.title ?? slug;
  const acts = actsByUse(shows, data.archive);
  const years = [...new Set(shows.map((s) => s.date.slice(0, 4)))].sort().reverse();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = shows.filter(
    (s) =>
      (!band || s.bands.includes(band)) &&
      (!year || s.date.startsWith(year)) &&
      words.every((w) => [s.accession, s.date, s.venue, s.city, s.event, s.bands.map(bandName).join(' '), s.setlist, s.notes].join(' ').toLowerCase().includes(w)),
  );
  const unnumbered = shows.filter((s) => !s.accession).length;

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
    document.querySelector('.shows-admin tbody tr.is-sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const number = async () => {
    setBusy('Numbering…');
    try {
      await api('/shows/number', { method: 'POST' });
      await onSaved();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`admin-split${editing ? ' has-drawer' : ''}`}>
    <div className="shows-admin admin-split-list">
      <h1>
        Shows <span className="dim small">{shows.length}</span>{' '}
        <button className="play-btn small" onClick={() => open('new')} {...keyTip('Add a show')}>
          + New show
        </button>
      </h1>
      <p className="dim small">
        The sheet’s <code>shows</code> tab. Band pages list their shows, and <a href="/en/shows" target="_blank" rel="noopener">/shows ↗</a> lists them all. Rows can also be typed straight into the sheet: leave <em>accession</em> blank and number them here.
      </p>
      {unnumbered > 0 && (
        <p className="admin-note">
          {unnumbered} show{unnumbered === 1 ? '' : 's'} added in the sheet without a number.{' '}
          <button className="tool-btn small" onClick={number} disabled={!!busy}>
            {busy ?? `Number ${unnumbered === 1 ? 'it' : 'them'}`}
          </button>
        </p>
      )}
      <div className="admin-tools shows-admin-tools">
        <input type="search" placeholder={`Filter ${shows.length} shows…`} value={q} onChange={(e) => set('q', e.target.value)} />
        <select value={band} onChange={(e) => set('band', e.target.value)} aria-label="Band">
          <option value="">Every act</option>
          {acts.map((b) => (
            <option key={b} value={b}>
              {bandName(b)} ({shows.filter((s) => s.bands.includes(b)).length})
            </option>
          ))}
        </select>
        <select value={year} onChange={(e) => set('year', e.target.value)} aria-label="Year">
          <option value="">Every year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {(q || band || year) && <span className="dim small">{list.length} shown</span>}
      </div>
      <table className="admin-table">
        <thead>
          <tr>
            <th className="nowrap">No.</th>
            <th className="nowrap">Date</th>
            <th>Venue</th>
            <th className="hide-narrow">City</th>
            <th>Acts</th>
            <th className="hide-narrow">Event</th>
            <th className="nowrap" title="Setlist / notes">Set</th>
          </tr>
        </thead>
        <tbody>
          {list.map((s, i) => {
            const draft = s.accession && data.published[s.accession] === false;
            const to = s.accession ? `/admin/shows/${s.accession}` : '';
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
                      {s.venue || <span className="dim">(no venue)</span>}
                    </Link>
                  ) : (
                    s.venue
                  )}
                  {draft && <span className="badge small"> draft</span>}
                </td>
                <td className="dim hide-narrow">{s.city}</td>
                <td className="small">{s.bands.map(bandName).join(', ')}</td>
                <td className="dim small hide-narrow">{s.event}</td>
                <td className="dim small">{[s.setlist.trim() && `${s.setlist.trim().split('\n').length} songs`, s.notes.trim() && 'notes'].filter(Boolean).join(' · ')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
      {editing && (
        <aside className="admin-drawer" aria-label={`Edit ${editing}`}>
          <ShowEditor key={`${editing}/${params.get('from') ?? ''}`} data={data} acc={editing} onSaved={onSaved} drawer={open} />
        </aside>
      )}
    </div>
  );
}

function ShowEditor({ data, acc, onSaved, drawer }: { data: Data; acc: string; onSaved: () => Promise<void>; drawer?: Opener }) {
  const nav = useNavigate();
  const shows = data.archive.shows ?? [];
  const isNew = acc === 'new';
  const existing = isNew ? undefined : shows.find((s) => s.accession === acc);
  const [params] = useSearchParams();
  // "Save & add another" carries the city, venue, acts and event into the next blank form
  const carried: Form = useMemo(() => {
    const c = params.get('from');
    const src = c ? shows.find((s) => s.accession === c) : undefined;
    return src ? { ...EMPTY, date: src.date.slice(0, 8), city: src.city, venue: src.venue, bands: [...src.bands], event: src.event } : EMPTY;
  }, [params, shows]);
  const initial = existing ? toForm(existing, data.published[existing.accession] !== false) : carried;
  const [f, setF] = useState<Form>(initial);
  const saved = useRef(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [other, setOther] = useState('');
  const dirty = !same(f, saved.current);
  dirtyRef.current = dirty;
  useEffect(() => () => void (dirtyRef.current = false), []);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const cities = useMemo(() => used(shows, (s) => s.city), [shows]);
  const venues = useMemo(() => used(shows, (s) => s.venue), [shows]);
  const events = useMemo(() => used(shows, (s) => s.event), [shows]);
  const known = useMemo(() => actsByUse(shows, data.archive), [shows, data.archive]);
  // every band in the archive (even with no shows yet), then the other acts, then any just typed here
  const acts = [...new Set([...data.archive.bands.map((b) => b.slug), ...known, ...f.bands])].map((k) => ({ key: k, label: data.archive.bands.find((b) => b.slug === k)?.title ?? k }));
  // the city last used with this venue, to fill in when the city is empty
  const venueCity = (v: string) => shows.find((s) => s.venue === v && s.city)?.city ?? '';

  const sorted = useMemo(() => [...shows].filter((s) => s.accession).sort((a, b) => a.date.localeCompare(b.date) || a.accession.localeCompare(b.accession)), [shows]);
  const at = existing ? sorted.findIndex((s) => s.accession === existing.accession) : -1;
  const prev = at > 0 ? sorted[at - 1] : undefined;
  const next = at >= 0 && at < sorted.length - 1 ? sorted[at + 1] : undefined;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async (then: 'stay' | 'another' | 'list' = 'stay') => {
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
        city: f.city,
        venue: f.venue,
        bands: f.bands.join(', '),
        event: f.event,
        setlist: f.setlist
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('\n'),
        notes: f.notes,
        published: f.published ? 'TRUE' : 'FALSE',
        ...(existing ? { accession: existing.accession } : {}),
      };
      const r = await api<{ saved: { accession: string } }>('/save', { method: 'POST', body: JSON.stringify({ tab: 'shows', row }) });
      saved.current = f;
      dirtyRef.current = false;
      await onSaved();
      const a = r.saved.accession;
      if (then === 'another') drawer ? drawer('new', a) : nav(`/admin/shows/new?from=${a}`);
      else if (then === 'list') drawer ? drawer(null) : nav('/admin/shows');
      else if (isNew) drawer ? drawer(a) : nav(`/admin/shows/${a}`, { replace: true });
      else setMsg({ ok: true, text: 'Saved. The site updates within about a minute.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!existing || !confirm(`Delete ${existing.accession} (${existing.date}, ${existing.venue || existing.city}) from the sheet? This can’t be undone here.`)) return;
    setBusy('Deleting…');
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'shows', row: { accession: existing.accession }, remove: true }) });
      saved.current = f;
      dirtyRef.current = false;
      await onSaved();
      if (drawer) drawer(null);
      else nav('/admin/shows');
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

  if (!isNew && !existing) return <p>No show {acc}. <Link to="/admin/shows">All shows</Link></p>;

  const toggle = (k: string) => set('bands', f.bands.includes(k) ? f.bands.filter((b) => b !== k) : [...f.bands, k]);
  const addOther = () => {
    const v = other.trim();
    if (v && !f.bands.includes(v)) set('bands', [...f.bands, v]);
    setOther('');
  };
  const setlistN = f.setlist.split('\n').filter((l) => l.trim()).length;

  return (
    <div className={`admin-editor show-editor${drawer ? ' in-drawer' : ''}`}>
      {drawer ? (
        <p className="crumbs drawer-head">
          <span className="acc">{existing?.accession ?? 'new'}</span>
          {existing && (
            <>
              {prev && (
                <button className="linkish small" onClick={() => drawer(prev.accession)} {...keyTip('Earlier show')}>
                  ← {prev.date}
                </button>
              )}
              {next && (
                <button className="linkish small" onClick={() => drawer(next.accession)} {...keyTip('Later show')}>
                  {next.date} →
                </button>
              )}
              <Link to={`/admin/shows/${existing.accession}`} className="dim small" {...keyTip('Open this show as a full page')}>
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
          <Link to="/admin">Admin</Link> / <Link to="/admin/shows">Shows</Link> / {existing?.accession ?? 'new'}
          {existing && (
            <span className="show-editor-nav">
              {prev ? <Link to={`/admin/shows/${prev.accession}`}>← {prev.date}</Link> : <span />}
              {next && <Link to={`/admin/shows/${next.accession}`}>{next.date} →</Link>}
            </span>
          )}
        </div>
      )}
      <h1>{existing ? `${f.venue || f.city || 'Show'}` : 'New show'}</h1>
      {existing && <p className="dim small">{existing.accession} · {f.date}</p>}

      <datalist id="show-cities">
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="show-venues">
        {venues.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="show-events">
        {events.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <div className="admin-form">
        <div className="show-editor-row">
          <div className="admin-field">
            <label htmlFor="s-date">Date</label>
            <input id="s-date" value={f.date} placeholder="2018-07-28" onChange={(e) => set('date', e.target.value)} autoFocus={isNew} aria-invalid={!!f.date && !DATE_RE.test(f.date.trim())} />
            <div className="dim small">YYYY-MM-DD, or 2018-07 / 2018 when unsure</div>
          </div>
          <div className="admin-field">
            <label htmlFor="s-venue">Venue</label>
            <input
              id="s-venue"
              list="show-venues"
              value={f.venue}
              onChange={(e) => {
                const v = e.target.value;
                setF((x) => ({ ...x, venue: v, city: x.city || venueCity(v) }));
              }}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="s-city">City</label>
            <input id="s-city" list="show-cities" value={f.city} placeholder="Hirosaki, Japan" onChange={(e) => set('city', e.target.value)} />
          </div>
        </div>

        <div className="admin-field">
          <label>Acts</label>
          <div className="show-acts admin-show-acts">
            {acts.map((x) => (
              <button type="button" key={x.key} className={f.bands.includes(x.key) ? 'is-on' : ''} aria-pressed={f.bands.includes(x.key)} onClick={() => toggle(x.key)}>
                {x.label}
              </button>
            ))}
            <input
              value={other}
              placeholder="+ other act"
              onChange={(e) => setOther(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addOther();
                }
              }}
              onBlur={addOther}
              aria-label="Add another act"
            />
          </div>
          <div className="dim small">Bands link to their pages. Anything else (Solo, a duo) is shown as written.</div>
        </div>

        <div className="admin-field">
          <label htmlFor="s-event">Event</label>
          <input id="s-event" list="show-events" value={f.event} placeholder="Festival, tour or show name" onChange={(e) => set('event', e.target.value)} />
        </div>

        <div className="admin-field">
          <label htmlFor="s-setlist">
            Setlist {setlistN > 0 && <span className="dim small">{setlistN} songs</span>}
          </label>
          <textarea id="s-setlist" rows={Math.min(18, Math.max(5, setlistN + 2))} value={f.setlist} placeholder={'One song per line\nFirst song\nSecond song'} onChange={(e) => set('setlist', e.target.value)} />
        </div>

        <div className="admin-field">
          <label htmlFor="s-notes">Notes</label>
          <textarea id="s-notes" rows={4} value={f.notes} placeholder="Markdown: who else played, a link to photos or a recording…" onChange={(e) => set('notes', e.target.value)} />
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
            Delete this show
          </button>
        </p>
      )}

      <div className={`admin-savebar${dirty ? ' is-dirty' : ''}`}>
        <button className="play-btn" onClick={() => save()} disabled={!!busy || (!dirty && !isNew)} {...keyTip(dirty ? 'Save to the Sheet' : 'Nothing to save', `${MOD}S`)}>
          {dirty || isNew ? 'Save' : 'Saved ✓'}
        </button>
        <button className="tool-btn" onClick={() => save('another')} disabled={!!busy || (!dirty && !isNew)} {...keyTip('Save, then a new show with the same venue, city and acts', `${MOD}⇧S`)}>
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
