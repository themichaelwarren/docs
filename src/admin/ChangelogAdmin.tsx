import { useState } from 'react';
import type { Archive, ChangeEntry } from '../content/types';
import { api } from './api';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}

const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // JST date
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

/**
 * What changed on the site (the sheet's changelog tab), shown on the public /changelog, a heading for each day.
 * Short plain lines for visitors; Markdown works. "Add several" takes one line each: date | English | 日本語.
 */
export default function ChangelogAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const list = data.archive.changelog ?? [];
  const on = list.filter((p) => data.published[p.accession] !== false).length;
  const [draft, setDraft] = useState({ date: today(), text: '', text_ja: '' });
  const [bulk, setBulk] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const post = (body: object) => api('/save', { method: 'POST', body: JSON.stringify({ tab: 'changelog', ...body }) });
  const call = async (fn: () => Promise<unknown>) => {
    setErr(null);
    setNote(null);
    setBusy(true);
    try {
      await fn();
      await onSaved();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDate(draft.date)) return setErr('The date should look like 2026-12-18');
    if (!draft.text.trim() && !draft.text_ja.trim()) return;
    if (await call(() => post({ row: { ...draft, published: 'TRUE' } }))) setDraft((d) => ({ ...d, text: '', text_ja: '' }));
  };

  // one line each, oldest first so the numbering follows the dates; one at a time (each save reads and rewrites the tab)
  const lines = bulk
    .split('\n')
    .map((l) => l.split('|').map((x) => x.trim()))
    .filter((p) => p[0] || p[1]);
  const bad = lines.filter((p) => !isDate(p[0]) || (!p[1] && !p[2]));
  const addMany = async () => {
    if (bad.length) return setErr(`Line ${lines.indexOf(bad[0]) + 1} needs a date like 2026-12-18 and some text`);
    const sorted = [...lines].sort((x, y) => x[0].localeCompare(y[0]));
    const ok = await call(async () => {
      for (const [date, text = '', text_ja = ''] of sorted) await post({ row: { date, text, text_ja, published: 'TRUE' } });
    });
    if (ok) {
      setBulk('');
      setNote(`Added ${sorted.length}`);
    }
  };

  const save = (p: ChangeEntry, row: Record<string, string>) => call(() => post({ row: { accession: p.accession, ...row } }));
  const remove = (p: ChangeEntry) => confirm(`Delete ${p.accession}?`) && call(() => post({ row: { accession: p.accession }, remove: true }));

  const box = (p: ChangeEntry, k: 'date' | 'text' | 'text_ja') => (
    <textarea
      key={`${p.accession}${k}${p[k]}`}
      className={`thoughts-${k === 'text_ja' ? 'text_ja' : 'text'}${k === 'date' ? ' changelog-date' : ''}`}
      rows={k === 'date' ? 1 : 2}
      lang={k === 'text_ja' ? 'ja' : undefined}
      defaultValue={p[k]}
      aria-label={k === 'date' ? 'Date' : k === 'text' ? 'English' : 'Japanese'}
      placeholder={k === 'date' ? '2026-12-18' : k === 'text' ? 'English' : '日本語'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v === p[k]) return;
        if (k === 'date' && !isDate(v)) return setErr('The date should look like 2026-12-18');
        save(p, { [k]: v });
      }}
    />
  );

  return (
    <div className="thoughts-admin changelog-admin">
      <h1>
        Changelog <span className="dim small">{list.length}</span>
      </h1>
      <p className="dim small">
        What changed on the site, in plain words for visitors. It shows on{' '}
        <a href="/en/changelog" target="_blank" rel="noopener">
          /en/changelog ↗
        </a>
        , newest day first. A line with only one language shows in both. Markdown works.
      </p>
      {err && <p className="admin-error">{err}</p>}
      {note && <p className="admin-ok">{note}</p>}

      <section className="admin-card">
        <h2 className="admin-card-title">
          Add an entry <span className="dim small">the date, then English and Japanese</span>
        </h2>
        <form className="thoughts-row thoughts-new" onSubmit={add}>
          <input className="changelog-date" value={draft.date} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} aria-label="Date" placeholder="2026-12-18" />
          <textarea className="thoughts-text" rows={2} value={draft.text} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} placeholder="English" aria-label="English" />
          <textarea className="thoughts-text_ja" rows={2} lang="ja" value={draft.text_ja} onChange={(e) => setDraft((d) => ({ ...d, text_ja: e.target.value }))} placeholder="日本語" aria-label="Japanese" />
          <button className="play-btn small" disabled={busy || (!draft.text.trim() && !draft.text_ja.trim())}>
            + Add
          </button>
        </form>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">
          Add several <span className="dim small">one per line: date | English | 日本語</span>
        </h2>
        <textarea className="changelog-bulk" rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'2026-12-18 | A source credit under pictures. | 画像の下に出典を表示します。'} aria-label="Several entries" />
        <p>
          <button className="play-btn small" onClick={addMany} disabled={busy || !lines.length}>
            {busy ? 'Adding…' : `Add ${lines.length || ''} ${lines.length === 1 ? 'entry' : 'entries'}`}
          </button>
        </p>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">
          The entries <span className="dim small">{on} of {list.length} showing</span>
        </h2>
        <ul className="thoughts-list">
          {list.map((p) => {
            const live = data.published[p.accession] !== false;
            return (
              <li key={p.accession} className={`thoughts-row${live ? '' : ' is-off'}`}>
                {box(p, 'date')}
                {box(p, 'text')}
                {box(p, 'text_ja')}
                <div className="thoughts-meta">
                  <span className="acc">{p.accession}</span>
                  <label className="small">
                    <input type="checkbox" checked={live} onChange={(e) => save(p, { published: e.target.checked ? 'TRUE' : 'FALSE' })} /> Shown
                  </label>
                  <button className="linkish dim small" onClick={() => remove(p)}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
