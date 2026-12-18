import { useRef, useState } from 'react';
import Art from '../components/Art';
import { resizeToJpeg, upload, uploadThumbs } from './api';

/** Longest side of a photo put into text or a gallery, in px. */
const MAX_SIDE = 2000;

/** Shrink a photo to a JPEG (no camera or GPS metadata), upload it and its thumbnails under images/<folder>/, and return its URL. */
async function uploadPhoto(file: File, folder: string) {
  const blob = await resizeToJpeg(file, MAX_SIDE, 0.85);
  const jpeg = new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  const key = `images/${folder}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`;
  const url = await upload(key, jpeg, () => undefined, undefined, file.name); // kept with the file: the name it had
  await uploadThumbs(key, jpeg).catch((e) => console.warn('thumbnails', e));
  return url;
}

/** A Markdown box with "Insert image": the photo is uploaded and lands in the text where the cursor is. */
export function MarkdownField({ id, value, onChange, ja, rows, folder }: { id: string; value: string; onChange: (v: string) => void; ja?: boolean; rows: number; folder: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [src, setSrc] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const insert = async (files: FileList | null) => {
    const list = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const at = box.current?.selectionStart ?? value.length;
    setBusy(true);
    setErr('');
    try {
      const urls: string[] = [];
      for (const f of list) urls.push(await uploadPhoto(f, folder));
      const credit = [src.trim(), srcUrl.trim()].filter(Boolean).join(' | ').replace(/"/g, "'");
      const md = urls.map((u) => `![](${u}${credit ? ` "${credit}"` : ''})`).join('\n\n');
      setSrc('');
      setSrcUrl('');
      const before = value.slice(0, at).replace(/\s*$/, '');
      const after = value.slice(at).replace(/^\s*/, '');
      onChange([before, md, after].filter(Boolean).join('\n\n'));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="md-field">
      <textarea ref={box} id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} lang={ja ? 'ja' : undefined} />
      <div className="md-field-tools small">
        <input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="Source (optional)" aria-label="Source of the image to insert" disabled={busy} />
        <input value={srcUrl} onChange={(e) => setSrcUrl(e.target.value)} placeholder="Source link (optional)" aria-label="Source link of the image to insert" disabled={busy} />
        <label className={`linkish${busy ? ' is-busy' : ''}`}>
          {busy ? 'Uploading…' : '+ Insert image'}
          <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => (insert(e.target.files), (e.target.value = ''))} />
        </label>
        <span className="dim">goes in where the cursor is; the source applies to the images you pick. Edit it later in the title: ![](link "label | link")</span>
        {err && <span className="admin-error">{err}</span>}
      </div>
    </div>
  );
}

/** A row of photos (one URL per line in the sheet): add several at once, × to remove, ←/→ to reorder. */
export function GalleryField({ value, onChange, folder, credits = '', onCredits }: { value: string; onChange: (v: string) => void; folder: string; credits?: string; onCredits?: (v: string) => void }) {
  const urls = value.split(/\s+/).filter(Boolean);
  const by: Record<string, { label?: string; url?: string }> = (() => {
    try {
      return JSON.parse(credits || '{}');
    } catch {
      return {};
    }
  })();
  const setCredit = (photo: string, patch: { label?: string; url?: string }) => {
    const next = { ...by, [photo]: { ...by[photo], ...patch } };
    // only photos still in the strip, and only what has something in it
    const keep = Object.fromEntries(Object.entries(next).filter(([u, c]) => urls.includes(u) && (c.label?.trim() || c.url?.trim())));
    onCredits?.(Object.keys(keep).length ? JSON.stringify(keep) : '');
  };
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const set = (xs: string[]) => onChange(xs.join('\n'));
  const add = async (files: FileList | null) => {
    const list = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    setErr('');
    const out = [...urls];
    try {
      for (let i = 0; i < list.length; i++) {
        setBusy(`Uploading ${i + 1} of ${list.length}…`);
        out.push(await uploadPhoto(list[i], folder));
        set(out);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= urls.length) return;
    const xs = [...urls];
    [xs[i], xs[j]] = [xs[j], xs[i]];
    set(xs);
  };
  return (
    <div className="gallery-field">
      {urls.length > 0 && (
        <ul>
          {urls.map((u, i) => (
            <li key={u}>
              <Art src={u} alt="" loading="lazy" />
              {onCredits && (
                <>
                  <input className="gallery-source" value={by[u]?.label ?? ''} onChange={(e) => setCredit(u, { label: e.target.value })} placeholder="Source" aria-label="Photo source" />
                  <input className="gallery-source" type="url" value={by[u]?.url ?? ''} onChange={(e) => setCredit(u, { url: e.target.value })} placeholder="Source link" aria-label="Photo source link" />
                </>
              )}
              <span className="gallery-tools">
                <button type="button" className="linkish" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move left">
                  ←
                </button>
                <button type="button" className="linkish" onClick={() => move(i, 1)} disabled={i === urls.length - 1} aria-label="Move right">
                  →
                </button>
                <button type="button" className="linkish" onClick={() => set(urls.filter((_, j) => j !== i))} aria-label="Remove">
                  ×
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <label className="linkish small">
        {busy || '+ Add photos'}
        <input type="file" accept="image/*" multiple hidden disabled={!!busy} onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
      </label>
      {err && <span className="admin-error small"> {err}</span>}
    </div>
  );
}
