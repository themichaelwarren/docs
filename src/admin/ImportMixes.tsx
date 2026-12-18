import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Archive, Mix } from '../content/types';
import { api, parseSongShift, parseTracklist } from './api';

type Track = { n: number; artist: string; title: string; time: string };

/** One thing read from a dropped file: a tracklist file, or one row of a mix list (CSV). */
interface Source {
  id: string;
  file: string;
  title: string;
  description: string;
  date: string; // "2010", "2010-07" or "2010-07-14" as written; "" when unknown
  tracks: Track[];
  fromList: boolean;
}

interface Candidate extends Source {
  existing?: Mix; // a mix with this title is already in the archive
  fill?: boolean; // …and it has no tracklist yet: these tracks fill it in
  dupeOf?: string; // the same title appears earlier in this batch
  listed?: boolean; // a tracklist file that the mix list also names (its date comes from there)
  on: boolean;
}

type Edit = Partial<Pick<Candidate, 'title' | 'description' | 'date' | 'on'>>;

const norm = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9぀-ヿ一-鿿]/g, '');
/**
 * Same mix? Equal titles, or (loose: a file's own title against the list or the archive) one starts with
 * the other ("I'd Like to Thank the Guy" ~ "… – 30 Songs For 30 Years"). The list's rows are only ever
 * compared exactly: "STAY LIGHT #2" and "STAY LIGHT - 2 discs" are two mixes.
 */
const sameTitle = (a: string, b: string, loose = true) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || (loose && Math.min(x.length, y.length) >= 12 && (x.startsWith(y) || y.startsWith(x))));
};

/** "2010" → 2010-01-01, "2010-07" → 2010-07-01 (the Sheet's way for a month-only date); full dates as they are. */
const fullDate = (d: string) => {
  const s = d.trim();
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};

/** Minimal CSV: quoted cells, commas and newlines inside quotes. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** A dropped file → sources: a mix list CSV gives one per row (Title, and Year or Date); anything else is one tracklist. */
async function read(file: File): Promise<Source[]> {
  const text = (await file.text()).replace(/^﻿/, '');
  const name = file.name.replace(/\.(txt|text|md|csv|tsv)$/i, '').trim();
  if (/\.csv$/i.test(file.name)) {
    const [head = [], ...rows] = csvRows(text);
    const col = (re: RegExp) => head.findIndex((h) => re.test(h.trim()));
    const t = col(/^(title|name|mix)$/i);
    const d = col(/^(year|date)$/i);
    if (t >= 0)
      return rows
        .map((r, i) => ({ id: `${file.name}#${i}`, file: file.name, title: (r[t] ?? '').trim(), description: '', date: d >= 0 ? (r[d] ?? '').trim() : '', tracks: [], fromList: true }))
        .filter((s) => s.title);
  }
  const ss = parseSongShift(text);
  if (ss) return [{ id: file.name, file: file.name, title: ss.title.trim() || name, description: ss.description, date: '', tracks: ss.tracks, fromList: false }];
  return [{ id: file.name, file: file.name, title: name, description: '', date: '', tracks: parseTracklist(text), fromList: false }];
}

/**
 * Import tracklists: drop tracklist files (and a mix list CSV, for dates and the mixes that have no
 * tracklist yet), check what's new, and add them all as draft mixes in one go.
 */
export default function ImportMixes({ archive, onSaved }: { archive: Archive; onSaved: () => Promise<void> }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [made, setMade] = useState<{ accession: string; title: string; tracks: number; filled?: boolean }[]>([]);

  const add = async (files: FileList | File[]) => {
    // macOS "._name" files are Finder metadata, not tracklists
    const list = [...files].filter((f) => !f.name.startsWith('.') && (f.type.startsWith('text') || /\.(txt|text|md|csv|tsv)$/i.test(f.name)));
    const parsed = (await Promise.all(list.map(read))).flat();
    setSources((prev) => [...prev, ...parsed.filter((p) => !prev.some((x) => x.id === p.id))]);
    setMsg(null);
  };

  // Tracklist files first (a list row naming the same mix lends it its date), then list-only mixes
  const items: Candidate[] = useMemo(() => {
    const files = sources.filter((s) => !s.fromList).map((s) => ({ ...s }));
    const listed = new Set<string>();
    const listOnly: Source[] = [];
    for (const row of sources.filter((s) => s.fromList)) {
      const f = files.find((x) => sameTitle(x.title, row.title));
      if (f) {
        listed.add(f.id);
        if (!f.date) f.date = row.date;
      } else listOnly.push(row);
    }
    const out: Candidate[] = [];
    for (const s of [...files.sort((a, b) => a.title.localeCompare(b.title)), ...listOnly]) {
      const existing = archive.mixes.find((m) => sameTitle(m.title, s.title, !s.fromList));
      const dupeOf = out.find((c) => sameTitle(c.title, s.title, false))?.file;
      const fill = !!existing && !existing.tracks.length && !dupeOf && s.tracks.length > 0;
      const base: Candidate = { ...s, existing, fill, dupeOf, listed: listed.has(s.id), on: fill || (!existing && !dupeOf) };
      out.push({ ...base, ...edits[s.id] });
    }
    return out;
  }, [sources, edits, archive.mixes]);

  const set = (id: string, patch: Edit) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...patch } }));
  const usable = (c: Candidate) => (!c.existing || !!c.fill) && !c.dupeOf;
  const chosen = items.filter((c) => c.on && c.title.trim() && usable(c));
  const withTracks = chosen.filter((c) => !c.fill && c.tracks.length).length;
  const titleOnly = chosen.filter((c) => !c.fill && !c.tracks.length).length;
  const fillOn = chosen.filter((c) => c.fill).length;
  const counts = {
    files: items.filter((c) => !c.fromList && !c.existing && !c.dupeOf).length,
    list: items.filter((c) => c.fromList && !c.existing && !c.dupeOf).length,
    fill: items.filter((c) => c.fill).length,
    here: items.filter((c) => (c.existing && !c.fill) || c.dupeOf).length,
  };
  const setAllListOnly = (on: boolean) => setEdits((e) => ({ ...e, ...Object.fromEntries(items.filter((c) => c.fromList && usable(c)).map((c) => [c.id, { ...e[c.id], on }])) }));

  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ imported: { accession: string; title: string; tracks: number; filled?: boolean }[] }>('/import', {
        method: 'POST',
        body: JSON.stringify({
          mixes: chosen.map((c) =>
            c.fill
              ? { accession: c.existing!.accession, tracks: c.tracks }
              : { title: c.title.trim(), description: c.description.trim(), date: fullDate(c.date), tracks: c.tracks },
          ),
        }),
      });
      await onSaved();
      setMade(r.imported);
      setSources([]);
      setEdits({});
      const nAdded = r.imported.filter((m) => !m.filled).length;
      const nFilled = r.imported.length - nAdded;
      setMsg({
        ok: true,
        text: [nAdded && `Added ${nAdded} mixes as drafts (off the public site until you publish each one).`, nFilled && `Filled in the tracklist of ${nFilled} existing mix${nFilled > 1 ? 'es' : ''}.`]
          .filter(Boolean)
          .join(' '),
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const label = [withTracks && `${withTracks} with tracklists`, titleOnly && `${titleOnly} title-only`, fillOn && `fill in ${fillOn}`].filter(Boolean).join(' + ');

  return (
    <div className="import">
      <h1>Import tracklists</h1>
      <p className="dim">
        Drop tracklist files here (SongShift <code>.txt</code> exports, or any text tracklist), and optionally a mix list <code>.csv</code> with Title and Year
        columns: it dates the tracklists it names, and adds the mixes that have no tracklist yet. Everything comes in as a <strong>draft</strong>; add artwork and
        audio later in each mix. Mixes already in the archive are left alone (one with an empty tracklist gets it filled in).
      </p>

      <label
        className={`import-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
      >
        <input type="file" multiple accept=".txt,.text,.md,.csv,.tsv,text/plain,text/csv" onChange={(e) => e.target.files && add(e.target.files)} hidden />
        <strong>Drop .txt tracklists (and a mix list .csv) here</strong>
        <span className="dim small">or click to choose; add more any time</span>
      </label>

      {items.length > 0 && (
        <>
          <p className="small">
            <strong>{counts.files} new with tracklists</strong>
            {counts.list > 0 && (
              <>
                {' '}
                · <strong>{counts.list} new from the list</strong> (title and date only:{' '}
                <button className="linkish" onClick={() => setAllListOnly(true)}>
                  all
                </button>{' '}
                /{' '}
                <button className="linkish" onClick={() => setAllListOnly(false)}>
                  none
                </button>
                )
              </>
            )}
            {counts.fill > 0 && (
              <>
                {' '}
                · <strong>{counts.fill} to fill in</strong> (here, no tracklist yet)
              </>
            )}{' '}
            · {counts.here} already here (left alone) ·{' '}
            <button
              className="linkish"
              onClick={() => {
                setSources([]);
                setEdits({});
              }}
            >
              clear
            </button>
          </p>
          <div className="admin-card import-card">
          <table className="admin-table import-table">
            <thead>
              <tr>
                <th></th>
                <th>Title</th>
                <th>Date</th>
                <th>One-line description</th>
                <th>Tracks</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => {
                const locked = !!c.existing;
                const badDate = !!c.date.trim() && !fullDate(c.date);
                return (
                  <Fragment key={c.id}>
                    <tr className={c.on && usable(c) ? '' : 'is-off'}>
                      <td>
                        <input type="checkbox" checked={c.on && usable(c)} disabled={!usable(c)} onChange={(e) => set(c.id, { on: e.target.checked })} aria-label={`Import ${c.title}`} />
                      </td>
                      <td>
                        <input className="import-input" value={c.title} disabled={locked} onChange={(e) => set(c.id, { title: e.target.value })} aria-label="Title" />
                      </td>
                      <td>
                        <input
                          className={`import-input import-date${badDate ? ' is-bad' : ''}`}
                          value={c.date}
                          placeholder="year?"
                          disabled={locked}
                          onChange={(e) => set(c.id, { date: e.target.value })}
                          aria-label="Date"
                          title={badDate ? 'Use 2010, 2010-07 or 2010-07-14' : c.date ? `Saved as ${fullDate(c.date)}` : 'Unknown for now'}
                        />
                      </td>
                      <td>
                        <input className="import-input" value={c.description} placeholder="—" disabled={locked} onChange={(e) => set(c.id, { description: e.target.value })} aria-label="Description" />
                      </td>
                      <td>
                        {c.tracks.length ? (
                          <button className="linkish" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                            {c.tracks.length} {open === c.id ? '▾' : '▸'}
                          </button>
                        ) : (
                          <span className="dim">—</span>
                        )}
                      </td>
                      <td className="small">
                        {c.fill ? (
                          <span className="admin-ok">
                            Fill in{' '}
                            <Link to={`/admin/mixes/${c.existing!.accession}`} target="_blank">
                              {c.existing!.accession}
                            </Link>
                            ’s empty tracklist
                          </span>
                        ) : c.existing ? (
                          <span className="dim">
                            Already here:{' '}
                            <Link to={`/admin/mixes/${c.existing.accession}`} target="_blank">
                              {c.existing.accession}
                            </Link>{' '}
                            ({c.existing.tracks.length} tracks)
                          </span>
                        ) : c.dupeOf ? (
                          <span className="dim">Same mix as {c.dupeOf}</span>
                        ) : c.fromList ? (
                          <span className="dim">New, from the list (no tracklist yet)</span>
                        ) : (
                          <span className="admin-ok">New{c.listed ? ' · on the list' : ''}</span>
                        )}
                      </td>
                    </tr>
                    {open === c.id && (
                      <tr className="import-tracks">
                        <td></td>
                        <td colSpan={5}>
                          <ol>
                            {c.tracks.map((t) => (
                              <li key={t.n}>
                                {t.artist} — {t.title}
                              </li>
                            ))}
                          </ol>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          </div>
          <div className="admin-savebar">
            <button className="play-btn" disabled={busy || !chosen.length} onClick={run}>
              {busy ? 'Importing…' : label ? `Import ${label}` : 'Import'}
            </button>
            {msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>}
          </div>
        </>
      )}

      {!items.length && msg && <p className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</p>}
      {made.length > 0 && (
        <ul className="import-made small">
          {made.map((m) => (
            <li key={m.accession}>
              <Link to={`/admin/mixes/${m.accession}`}>
                {m.accession} · {m.title}
              </Link>{' '}
              <span className="dim">
                ({m.tracks} tracks{m.filled ? ', tracklist filled in' : ''})
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
