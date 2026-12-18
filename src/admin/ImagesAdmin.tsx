import { useRef, useState } from 'react';
import type { Archive, Picture } from '../content/types';
import Art from '../components/Art';
import { api, resizeToJpeg, upload, uploadThumbs } from './api';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}

/** Longest side of an uploaded background, in px (big enough for a full-screen background, small enough to load fast). */
const MAX_SIDE = 2400;

/**
 * Front-page backgrounds (the sheet's images tab): the front page picks one of the ones switched on, at random.
 * Uploads are shrunk in the browser to a JPEG (no camera or GPS metadata) before they go to the media bucket.
 */
export default function ImagesAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const list = data.archive.images ?? [];
  const on = list.filter((p) => data.published[p.accession] !== false).length;
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    setErr(null);
    try {
      for (const [i, f] of imgs.entries()) {
        setBusy(`Uploading ${i + 1} of ${imgs.length}: ${f.name}`);
        const jpeg = new File([await resizeToJpeg(f, MAX_SIDE, 0.85)], 'bg.jpg', { type: 'image/jpeg' });
        const base = f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';
        const key = `images/backgrounds/${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}-${base}.jpg`;
        const url = await upload(key, jpeg, () => undefined, undefined, f.name);
        await uploadThumbs(key, jpeg).catch((e) => console.warn('thumbnails', e));
        await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'images', row: { image: url, image_file: f.name, caption: '', caption_ja: '', published: 'TRUE' } }) });
      }
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const save = async (p: Picture, row: Record<string, string>) => {
    setErr(null);
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'images', row: { accession: p.accession, ...row } }) });
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const remove = async (p: Picture) => {
    if (!confirm(`Take ${p.accession} off the list? (The file stays in the media bucket.)`)) return;
    setErr(null);
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'images', row: { accession: p.accession }, remove: true }) });
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div
      className={`images-admin${over ? ' is-over' : ''}`}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add([...e.dataTransfer.files]);
      }}
    >
      <h1>
        Images <span className="dim small">{list.length}</span>{' '}
        <button className="play-btn small" onClick={() => input.current?.click()} disabled={!!busy}>
          + Add photos
        </button>
      </h1>
      <p className="dim small">
        Backgrounds for the front page: each visit picks one of the {on} switched on, at random (
        <a href="/en" target="_blank" rel="noopener">
          /en ↗
        </a>
        ). Drop photos anywhere here, or use + Add photos. They’re shrunk to {MAX_SIDE}px JPEGs first, which also drops camera and location data.
      </p>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => (add([...(e.target.files ?? [])]), (e.target.value = ''))} />
      {busy && (
        <p className="admin-toast" role="status">
          {busy}…
        </p>
      )}
      {err && <p className="admin-error">{err}</p>}
      {list.length === 0 && !busy ? (
        <button className="images-drop" onClick={() => input.current?.click()}>
          Drop photos here, or click to choose
        </button>
      ) : (
        <ul className="images-grid">
          {list.map((p) => {
            const live = data.published[p.accession] !== false;
            return (
              <li key={p.accession} className={live ? '' : 'is-off'}>
                <a href={`/en?bg=${p.accession}`} target="_blank" rel="noopener" title="See it on the front page">
                  <Art src={p.image} alt={p.caption} loading="lazy" />
                </a>
                <div className="images-meta">
                  <span className="acc">{p.accession}</span>
                  <label className="small">
                    <input type="checkbox" checked={live} onChange={(e) => save(p, { published: e.target.checked ? 'TRUE' : 'FALSE' })} /> On the front page
                  </label>
                </div>
                {(['caption', 'caption_ja'] as const).map((k) => (
                  <input
                    key={k}
                    className="images-caption"
                    lang={k === 'caption_ja' ? 'ja' : undefined}
                    defaultValue={p[k]}
                    placeholder={k === 'caption' ? 'Caption (optional)' : 'キャプション（任意）'}
                    aria-label={k === 'caption' ? 'Caption' : 'Japanese caption'}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => e.target.value !== p[k] && save(p, { [k]: e.target.value })}
                  />
                ))}
                <button className="linkish dim small" onClick={() => remove(p)}>
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
