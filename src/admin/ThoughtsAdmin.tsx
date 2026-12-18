import { useState } from 'react';
import type { Archive, Thought } from '../content/types';
import { api } from './api';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}

type Field = 'text' | 'text_ja' | 'by';

/**
 * Lines for the front page (the sheet's thoughts tab): quotes, ideals, thoughts. Each visit shows one of the
 * ones switched on, at random, in the visitor's language (English when there's no Japanese, and the other way round).
 */
export default function ThoughtsAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const list = data.archive.thoughts ?? [];
  const on = list.filter((p) => data.published[p.accession] !== false).length;
  const [draft, setDraft] = useState({ text: '', text_ja: '', by: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null); // the line being previewed

  const call = async (body: object) => {
    setErr(null);
    setBusy(true);
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'thoughts', ...body }) });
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
    if (!draft.text.trim() && !draft.text_ja.trim()) return;
    if (await call({ row: { ...draft, published: 'TRUE' } })) setDraft({ text: '', text_ja: '', by: '' });
  };
  const save = (p: Thought, row: Record<string, string>) => call({ row: { accession: p.accession, ...row } });
  const remove = (p: Thought) => confirm(`Delete ${p.accession}?`) && call({ row: { accession: p.accession }, remove: true });

  const box = (k: Field, value: string, onChange?: (v: string) => void, onCommit?: (v: string) => void) => (
    <textarea
      key={k}
      className={`thoughts-${k}`}
      rows={k === 'by' ? 1 : 2}
      lang={k === 'text_ja' ? 'ja' : undefined}
      placeholder={k === 'text' ? 'English' : k === 'text_ja' ? '日本語' : 'By (optional)'}
      aria-label={k === 'text' ? 'English' : k === 'text_ja' ? 'Japanese' : 'By'}
      {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : { defaultValue: value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && onCommit) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => onCommit && e.target.value.trim() !== value && onCommit(e.target.value)}
    />
  );

  return (
    <div className="thoughts-admin">
      <h1>
        Thoughts <span className="dim small">{list.length}</span>
      </h1>
      <p className="dim small">
        Quotes, ideals, thoughts: the front page shows one of the {on} switched on, at random (
        <a href="/en" target="_blank" rel="noopener">
          /en ↗
        </a>
        ). A line with only one language shows in both.
      </p>
      {err && <p className="admin-error">{err}</p>}
      <section className="admin-card">
        <h2 className="admin-card-title">Add a line <span className="dim small">English, Japanese and who said it</span></h2>
      <form className="thoughts-row thoughts-new" onSubmit={add}>
        {box('text', draft.text, (v) => setDraft((d) => ({ ...d, text: v })))}
        {box('text_ja', draft.text_ja, (v) => setDraft((d) => ({ ...d, text_ja: v })))}
        {box('by', draft.by, (v) => setDraft((d) => ({ ...d, by: v })))}
        <button className="play-btn small" disabled={busy || (!draft.text.trim() && !draft.text_ja.trim())}>
          + Add
        </button>
      </form>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">The lines <span className="dim small">{on} of {list.length} on the front page</span></h2>
      <ul className="thoughts-list">
        {[...list].reverse().map((p) => {
          const live = data.published[p.accession] !== false;
          return (
            <li key={p.accession} className={`thoughts-row${live ? '' : ' is-off'}`}>
              {(['text', 'text_ja', 'by'] as const).map((k) => box(k, p[k], undefined, (v) => save(p, { [k]: v })))}
              <div className="thoughts-meta">
                <span className="acc">{p.accession}</span>
                <label className="small">
                  <input type="checkbox" checked={live} onChange={(e) => save(p, { published: e.target.checked ? 'TRUE' : 'FALSE' })} /> On
                </label>
                <button className="linkish small" aria-expanded={peek === p.accession} onClick={() => setPeek(peek === p.accession ? null : p.accession)}>
                  {peek === p.accession ? 'Hide preview' : 'Preview'}
                </button>
                <button className="linkish dim small" onClick={() => remove(p)}>
                  Delete
                </button>
              </div>
              {peek === p.accession && (
                <div className="thought-preview">
                  {/* as the front page draws it, once for each language it's written in */}
                  {[...new Set([p.text, p.text_ja].map((x) => x.trim()).filter(Boolean))].map((text) => (
                    <p key={text} className="splash-box splash-line">
                      {text}
                      {p.by && <span className="splash-by">{p.by}</span>}
                    </p>
                  ))}
                  <a className="small" href={`/en?line=${p.accession}`} target="_blank" rel="noopener">
                    Open on the front page ↗
                  </a>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      </section>
    </div>
  );
}
