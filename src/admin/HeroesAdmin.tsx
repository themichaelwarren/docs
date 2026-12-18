import { useState } from 'react';
import type { Archive, Hero } from '../content/types';
import Art from '../components/Art';
import { api, resizeToJpeg, upload, uploadThumbs } from './api';
import { useDragSort } from './useDragSort';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}

/** Longest side of a hero photo, in px. */
const MAX_SIDE = 1600;

type Field = 'name' | 'name_ja' | 'years' | 'note' | 'note_ja' | 'credit' | 'credit_url';

/**
 * The Hero Wall (the sheet's heroes tab): a photo, name, note and photo credit for each person, in wall order.
 * Teachers are heroes marked as teachers. Fields save when you leave them; photos are shrunk to a JPEG
 * (no camera or GPS metadata) before upload.
 */
export default function HeroesAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  // While a move saves, the list shows the new order already
  const [moved, setMoved] = useState<Hero[] | null>(null);
  const list = moved ?? data.archive.heroes ?? [];
  const on = list.filter((h) => data.published[h.accession] !== false).length;
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');

  const call = async (body: object, label = 'Saving') => {
    setErr(null);
    setBusy(label);
    try {
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'heroes', ...body }) });
      await onSaved();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };
  const save = (h: Hero, row: Record<string, string>) => call({ row: { accession: h.accession, ...row } });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const order = String(list.reduce((m, h) => Math.max(m, h.order), 0) + 10);
    if (await call({ row: { name: name.trim(), order, published: 'FALSE' } }, 'Adding')) setName('');
  };

  // Drag (or ↑/↓ on the grip) to reorder. The moved hero gets an order number between its new neighbours, so a move is
  // one save; if the neighbours share a number, everyone is renumbered 10, 20, 30…
  const moveTo = async (from: number, to: number) => {
    const next = [...list];
    const [h] = next.splice(from, 1);
    next.splice(to, 0, h);
    const before = next[to - 1], after = next[to + 1];
    const rows =
      before && after && before.order === after.order
        ? next.map((x, j) => ({ accession: x.accession, order: String((j + 1) * 10) })).filter((r, j) => Number(r.order) !== next[j].order)
        : [{ accession: h.accession, order: String(before && after ? (before.order + after.order) / 2 : before ? before.order + 10 : after.order > 0 ? after.order / 2 : after.order - 10) }];
    setMoved(next);
    setBusy('Moving');
    setErr(null);
    try {
      for (const row of rows) await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'heroes', row }) });
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setMoved(null);
      setBusy(null);
    }
  };
  const sort = useDragSort(list.length, moveTo, !!busy);

  const photo = async (h: Hero, f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return;
    setErr(null);
    setBusy(`Uploading a photo of ${h.name}`);
    try {
      const jpeg = new File([await resizeToJpeg(f, MAX_SIDE, 0.85)], 'hero.jpg', { type: 'image/jpeg' });
      const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'hero';
      const key = `images/heroes/${slug}-${Date.now().toString(36)}.jpg`;
      const url = await upload(key, jpeg, () => undefined);
      await uploadThumbs(key, jpeg).catch((x) => console.warn('thumbnails', x));
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: 'heroes', row: { accession: h.accession, image: url } }) });
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const box = (h: Hero, k: Field, placeholder: string, rows = 1) => (
    <textarea
      key={k}
      className={`heroes-${k}`}
      rows={rows}
      lang={k.endsWith('_ja') ? 'ja' : undefined}
      defaultValue={h[k]}
      placeholder={placeholder}
      aria-label={placeholder}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && rows === 1) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => e.target.value.trim() !== h[k].trim() && save(h, { [k]: e.target.value })}
    />
  );

  return (
    <div className="heroes-admin">
      <h1>
        Heroes <span className="dim small">{list.length}</span>{' '}
        <a className="small" href="/en/heroes" target="_blank" rel="noopener">
          /en/heroes ↗
        </a>
      </h1>
      <p className="dim small">
        The Hero Wall, in this order; {on} of {list.length} show on the wall. Teachers are heroes ticked as teachers. Click a photo to replace it. A credit is good
        manners, but it isn’t permission: use your own photos, ones you’ve been allowed to use, or openly licensed ones (Wikimedia Commons usually asks for the
        credit and license).
      </p>
      {busy && (
        <p className="admin-toast" role="status">
          {busy}…
        </p>
      )}
      {err && <p className="admin-error">{err}</p>}
      <section className="admin-card">
        <h2 className="admin-card-title">Add a hero <span className="dim small">a name first; the rest after</span></h2>
      <form className="heroes-add" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="New hero’s name" />
        <button className="play-btn small" disabled={!name.trim() || !!busy}>
          + Add a hero
        </button>
      </form>
      </section>

      <ol className={`heroes-list ${sort.listClass}`} ref={sort.list}>
        {list.map((h, i) => {
          const live = data.published[h.accession] !== false;
          return (
            <li key={h.accession} className={`${live ? '' : 'is-off'} ${sort.rowClass(i)}`}>
              <span className="heroes-grip">{sort.grip(i)}</span>
              <label className="heroes-photo" title={h.image ? 'Replace the photo' : 'Add a photo'}>
                {h.image ? <Art src={h.image} alt={h.name} loading="lazy" /> : <span>+ Photo</span>}
                <input type="file" accept="image/*" hidden onChange={(e) => (photo(h, e.target.files?.[0]), (e.target.value = ''))} />
              </label>
              <div className="heroes-fields">
                <div className="heroes-row">
                  {box(h, 'name', 'Name')}
                  {box(h, 'name_ja', '名前')}
                  {box(h, 'years', 'Years (optional)')}
                </div>
                <div className="heroes-row">
                  {box(h, 'note', 'Note (Markdown, optional)', 3)}
                  {box(h, 'note_ja', 'メモ（任意）', 3)}
                </div>
                <div className="heroes-row">
                  {box(h, 'credit', 'Photo credit')}
                  {box(h, 'credit_url', 'Photo source URL')}
                </div>
                <div className="heroes-meta">
                  <span className="acc">{h.accession}</span>
                  <label className="small">
                    <input type="checkbox" checked={live} onChange={(e) => save(h, { published: e.target.checked ? 'TRUE' : 'FALSE' })} /> Show on the wall
                  </label>
                  <label className="small">
                    <input type="checkbox" checked={h.group === 'teachers'} onChange={(e) => save(h, { group: e.target.checked ? 'teachers' : '' })} /> Teacher
                  </label>
                  <a className="small" href={`/en/heroes?h=${h.accession}`} target="_blank" rel="noopener">
                    Preview
                  </a>
                  <button className="linkish dim small" onClick={() => confirm(`Delete ${h.name}?`) && call({ row: { accession: h.accession }, remove: true }, 'Deleting')}>
                    Delete
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
