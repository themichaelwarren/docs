import { useState } from 'react';
import { useDragSort } from './useDragSort';
import { Link } from 'react-router-dom';
import type { Archive } from '../content/types';
import { BUILT_IN, DEFAULT_FRONT, type FrontBg, type FrontLink, isOutside, pageNames } from '../content/front';
import { allEntries, pathOf } from '../content/util';
import { api, resizeToJpeg, upload, uploadThumbs } from './api';
import { thumb } from '../content/util';

interface Data {
  archive: Archive;
  published: Record<string, boolean>;
}

/**
 * The front page (/en, /ja): which links it shows and in what order, their names, and where the background
 * comes from. Photos and the random lines have their own pages (Images, Thoughts). Saved to the site tab.
 */
export default function FrontAdmin({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const site = data.archive.site;
  const start = () => (site.front_links?.length ? site.front_links : DEFAULT_FRONT).map((l) => ({ ...l, on: l.on !== false }));
  const [links, setLinks] = useState<FrontLink[]>(start);
  const [bg, setBg] = useState<FrontBg | ''>(site.front_bg ?? '');
  const [share, setShare] = useState(site.share_image ?? '');
  const [saved, setSaved] = useState(() => JSON.stringify([start(), site.front_bg ?? '', site.share_image ?? '']));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify([links, bg, share]) !== saved;

  const set = (i: number, patch: Partial<FrontLink>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // Drag the grip (or ↑/↓ on it) to reorder: see useDragSort
  const moveTo = (from: number, to: number) =>
    setLinks((ls) => {
      if (to < 0 || to >= ls.length || to === from) return ls;
      const out = [...ls];
      const [it] = out.splice(from, 1);
      out.splice(to, 0, it);
      return out;
    });
  const sort = useDragSort(links.length, moveTo);
  // Every page in the site, for the link box's suggestions: type part of a name or a path and pick one
  const names = pageNames(data.archive);
  const KIND: Record<string, string> = { song: 'Song', mix: 'Mix', album: 'Album', band: 'Band', news: 'News' };
  const suggestions = [
    ...Object.entries(BUILT_IN).map(([to, [en]]) => ({ to, label: `Page: ${en}` })),
    ...allEntries(data.archive)
      .filter((e) => data.published[e.accession] !== false)
      .map((e) => ({ to: pathOf(e), label: `${KIND[e.kind] ?? e.kind}: ${e.title}${e.title_ja && e.title_ja !== e.title ? ` / ${e.title_ja}` : ''}` }))
      .sort((x, y) => x.label.localeCompare(y.label)),
  ];
  // A name typed or pasted in place of a path ("Peace of Mind") becomes the page's path when it matches exactly one page
  const resolve = (i: number, v: string) => {
    const q = v.trim().toLowerCase();
    if (!q || q.startsWith('/') || isOutside(q) || q === 'instagram') return;
    const hits = [...names].filter(([, [en, ja]]) => en.toLowerCase() === q || ja.toLowerCase() === q);
    if (hits.length === 1) set(i, { to: hits[0][0] });
  };
  // Built-in pages not on the list yet, to add back with one click
  const missing = Object.keys(BUILT_IN).filter((to) => !links.some((l) => l.to === to));

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const clean = links
        .filter((l) => l.to.trim())
        .map((l) => ({
          to: l.to.trim(),
          ...(l.label?.trim() ? { label: l.label.trim() } : {}),
          ...(l.label_ja?.trim() ? { label_ja: l.label_ja.trim() } : {}),
          ...(l.on === false ? { on: false } : {}),
        }));
      await api('/site', { method: 'POST', body: JSON.stringify({ values: { front_links: JSON.stringify(clean), front_bg: bg, share_image: share } }) });
      setSaved(JSON.stringify([links, bg, share]));
      await onSaved();
      setMsg({ ok: true, text: 'Saved. The front page updates within about a minute.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  // ---------- the share picture ----------
  const WALL = '/img/hero-wall-2012.jpg';
  const newest = [...data.archive.mixes, ...data.archive.songs]
    .filter((e) => e.image && data.published[e.accession] !== false)
    .sort((x, y) => y.date.localeCompare(x.date))[0];
  const photos = (data.archive.images ?? []).filter((p) => data.published[p.accession] !== false);
  const own = share && share !== WALL && !photos.some((p) => p.image === share);
  const pickFile = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    setMsg(null);
    try {
      const jpeg = new File([await resizeToJpeg(f, 2000, 0.86)], 'share.jpg', { type: 'image/jpeg' });
      const key = `images/share/${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}.jpg`;
      const url = await upload(key, jpeg, () => undefined);
      await uploadThumbs(key, jpeg).catch((e) => console.warn('thumbnails', e));
      setShare(url);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setUploading(false);
    }
  };
  const shown = share ? (share === WALL ? WALL : thumb(share, 480)) : newest ? thumb(newest.image, 480) : '';
  const tile = (value: string, src: string, label: string) => (
    <button key={value || 'newest'} type="button" className={`share-tile${share === value ? ' is-on' : ''}`} aria-pressed={share === value} onClick={() => setShare(value)} title={label}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="noart" />}
      <span className="small">{label}</span>
    </button>
  );

  return (
    <div className="front-admin">
      <h1>
        Front page{' '}
        <a className="small" href="/en" target="_blank" rel="noopener">
          /en ↗
        </a>
      </h1>
      <p className="dim small">
        The links on the front page, top to bottom. Start typing a page’s name in a link box and pick it from the list; leave the name empty to use the
        page’s own name. A link can also be an outside URL (opens in a new tab). The language switch always comes last. Photos are on <Link to="/admin/images">Images</Link>, the random lines on{' '}
        <Link to="/admin/thoughts">Thoughts</Link>.
      </p>

      <section className="admin-card">
        <h2 className="admin-card-title">Background</h2>
      
      <div className="front-bg">
        {(
          [
            ['', 'Photos (mix covers until there are any)'],
            ['photos', 'Photos only'],
            ['mixes', 'Mix covers only'],
            ['both', 'Photos and mix covers'],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className="small">
            <input type="radio" name="front-bg" checked={bg === v} onChange={() => setBg(v)} /> {label}
          </label>
        ))}
      </div>
      <p className="dim small">A mix cover’s caption links to its mix.</p>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Share picture</h2>
      
      <p className="dim small">What shows when someone shares themichaelwarren.com in a chat or on social media. Wide pictures fit best: square ones may be cropped. Apps that have already seen the link can keep the old picture for a while.</p>
      {shown && <img className="share-preview" src={shown} alt="The chosen share picture" />}
      <div className="share-tiles">
        {tile('', newest ? thumb(newest.image, 480) : '', 'Newest cover (changes as you add)')}
        {tile(WALL, WALL, 'Hero Wall collage')}
        {photos.map((p) => tile(p.image, thumb(p.image, 480), p.caption || p.accession))}
        {own && tile(share, thumb(share, 480), 'Uploaded picture')}
      </div>
      <p className="small">
        <label className="linkish">
          {uploading ? 'Uploading…' : '+ Upload another picture'}
          <input type="file" accept="image/*" hidden disabled={uploading} onChange={(e) => pickFile(e.target.files?.[0])} />
        </label>
      </p>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Links <span className="dim small">top to bottom on the front page</span></h2>
      
      <ol className={`front-links ${sort.listClass}`} ref={sort.list}>
        {links.map((l, i) => {
          const own = l.to === 'instagram' ? ['Instagram', 'Instagram'] : names.get(l.to.trim());
          return (
            <li
              key={i}
              className={`${l.on === false ? 'is-off' : ''} ${sort.rowClass(i)}`}
            >
              <span className="front-handle">
                {sort.grip(i)}
                <input type="checkbox" checked={l.on !== false} onChange={(e) => set(i, { on: e.target.checked })} aria-label="Show" title="Show on the front page" />
              </span>
              <input
                className="front-to"
                list="front-pages"
                value={l.to}
                placeholder="Type a page name, /path or https://…"
                aria-label="Link"
                onChange={(e) => set(i, { to: e.target.value })}
                onBlur={(e) => resolve(i, e.target.value)}
              />
              <input value={l.label ?? ''} placeholder={own?.[0] ?? 'Name'} aria-label="Name" onChange={(e) => set(i, { label: e.target.value })} />
              <input lang="ja" value={l.label_ja ?? ''} placeholder={own?.[1] ?? '名前'} aria-label="Japanese name" onChange={(e) => set(i, { label_ja: e.target.value })} />
              <span className="front-tools">
                <button className="linkish dim" onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove">
                  ×
                </button>
              </span>
              {l.to.trim() && !isOutside(l.to) && l.to !== 'instagram' && !l.to.startsWith('/') && <span className="admin-error small">Pick a page from the list, or start with / or https://</span>}
              {/^\/(songs|mixes|albums|bands|news)\/[^/?#]+$/.test(l.to.trim()) && !names.has(l.to.trim()) && <span className="front-warn dim small">No page at this path: check it</span>}
            </li>
          );
        })}
      </ol>
      <datalist id="front-pages">
        {suggestions.map((s) => (
          <option key={s.to} value={s.to} label={s.label} />
        ))}
      </datalist>
      <p className="front-add small">
        <button className="linkish" onClick={() => setLinks((ls) => [...ls, { to: '', on: true }])}>
          + Add a link
        </button>
        {missing.map((to) => (
          <button key={to} className="linkish dim" onClick={() => setLinks((ls) => [...ls, { to, on: true }])}>
            + {BUILT_IN[to][0]}
          </button>
        ))}
        {!links.some((l) => l.to === 'instagram') && (
          <button className="linkish dim" onClick={() => setLinks((ls) => [...ls, { to: 'instagram', label: 'Instagram', on: true }])}>
            + Instagram
          </button>
        )}
        <button className="linkish dim" onClick={() => setLinks(DEFAULT_FRONT.map((l) => ({ ...l, on: true })))}>
          Reset to the built-in list
        </button>
      </p>
      </section>

      <p>
        <button className="play-btn" onClick={save} disabled={!dirty || busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>{' '}
        {msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>}
      </p>
    </div>
  );
}
