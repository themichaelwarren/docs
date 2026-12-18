import { useState } from 'react';
import type { Archive } from '../content/types';
import { STRINGS } from '../i18n/strings';
import { api } from './api';

/** Admin › Repeats: the words at the top of the Repeats page (saved to the site tab) */
export default function RepeatsAdmin({ archive, onSaved }: { archive: Archive; onSaved: () => Promise<void> }) {
  const saved = { repeats_blurb: archive.site.repeats_blurb ?? '', repeats_blurb_ja: archive.site.repeats_blurb_ja ?? '' };
  const [f, setF] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api('/site', { method: 'POST', body: JSON.stringify({ values: f }) });
      await onSaved();
      setMsg({ text: 'Saved. The page picks it up within a minute.' });
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="artist-edit">
      <h1>
        Repeats{' '}
        <a className="small" href="/en/repeats" target="_blank" rel="noopener">
          /en/repeats ↗
        </a>
      </h1>
      <p className="dim small">The words under “Why do I like this song so much?”. Leave a box empty to use the line that’s there now (shown faintly). Markdown works.</p>
      <section className="admin-card">
        <h2 className="admin-card-title">The words on the page</h2>
      <label>
        <span className="fl">English</span>
        <textarea rows={6} value={f.repeats_blurb} onChange={(e) => setF({ ...f, repeats_blurb: e.target.value })} placeholder={STRINGS.en.repeatsBlurb} />
      </label>
      <label>
        <span className="fl">日本語 (optional)</span>
        <textarea rows={5} value={f.repeats_blurb_ja} onChange={(e) => setF({ ...f, repeats_blurb_ja: e.target.value })} placeholder={STRINGS.ja.repeatsBlurb} />
      </label>
      <p>
        <button className="play-btn" disabled={busy || !dirty} onClick={save}>
          Save
        </button>{' '}
        {msg && <span className={msg.bad ? 'admin-error' : 'small'}>{msg.text}</span>}
      </p>
      </section>
    </div>
  );
}
