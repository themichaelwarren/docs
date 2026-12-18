import { useEffect, useRef, useState } from 'react';
import type { Archive } from '../content/types';
import { keyTip, MOD } from '../components/Shortcuts';
import { api, upload, uploadThumbs } from './api';

type Stop = { years: string; place: string; place_ja: string };
interface State {
  now: string;
  now_ja: string;
  now_date: string;
  bio: string;
  bio_ja: string;
  image: string;
  image_source: string;
  image_source_url: string;
  image_file: string;
  timeline: Stop[];
  epigraph: string;
  epigraph_by: string;
  instagram: string;
}

const fromArchive = (a: Archive): State => ({
  now: a.about.now ?? '',
  now_ja: a.about.now_ja ?? '',
  now_date: a.about.now_date ?? '',
  bio: a.about.bio,
  bio_ja: a.about.bio_ja,
  image: a.about.image,
  image_source: a.about.image_source ?? '',
  image_source_url: a.about.image_source_url ?? '',
  image_file: a.about.image_file ?? '',
  timeline: a.about.timeline.map((s) => ({ years: s.years, place: s.place, place_ja: s.place_ja ?? '' })),
  epigraph: a.site.epigraph,
  epigraph_by: a.site.epigraph_by,
  instagram: a.site.instagram,
});

/**
 * About (English and Japanese, each its own page on the site) and the few site-wide settings that
 * live beside it in the sheet's site tab: the home page epigraph and the Instagram link.
 */
export default function AboutAdmin({ archive, onSaved }: { archive: Archive; onSaved: () => Promise<void> }) {
  const [s, setS] = useState<State>(() => fromArchive(archive));
  const saved = useRef(JSON.stringify(fromArchive(archive)));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const was = JSON.parse(saved.current) as State;
  const changed = (Object.keys(s) as (keyof State)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(was[k]));
  const dirty = changed.length > 0;
  const LABEL: Record<keyof State, string> = { now: 'Now (English)', now_ja: 'Now (日本語)', now_date: 'Now date', bio: 'Bio (English)', bio_ja: 'Bio (日本語)', image: 'Photo', image_source: 'Photo source', image_source_url: 'Photo source link', image_file: 'Photo file', timeline: 'Timeline', epigraph: 'Epigraph', epigraph_by: 'Epigraph by', instagram: 'Instagram' };
  const set = <K extends keyof State>(k: K, v: State[K]) => setS((x) => ({ ...x, [k]: v }));
  const setStop = (i: number, patch: Partial<Stop>) => set('timeline', s.timeline.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  const moveStop = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= s.timeline.length) return;
    const t = [...s.timeline];
    [t[i], t[j]] = [t[j], t[i]];
    set('timeline', t);
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    if (!dirty || busy) return;
    setBusy('Saving…');
    setMsg(null);
    try {
      const timeline = s.timeline
        .filter((t) => t.years.trim() || t.place.trim())
        .map((t) => ({ years: t.years.trim(), place: t.place.trim(), ...(t.place_ja.trim() ? { place_ja: t.place_ja.trim() } : {}) }));
      // A changed Now is dated today, unless the date was set by hand
      const nowChanged = s.now !== was.now || s.now_ja !== was.now_ja;
      const now_date = nowChanged && s.now_date === was.now_date ? new Date().toLocaleDateString('sv-SE') : s.now_date;
      await api('/site', {
        method: 'POST',
        body: JSON.stringify({
          values: {
            about_now: s.now,
            about_now_ja: s.now_ja,
            about_now_date: now_date,
            about_bio: s.bio,
            about_bio_ja: s.bio_ja,
            about_image: s.image,
            about_image_source: s.image_source.trim(),
            about_image_source_url: s.image_source_url.trim(),
            about_image_file: s.image_file,
            about_timeline: JSON.stringify(timeline),
            epigraph: s.epigraph,
            epigraph_by: s.epigraph_by,
            instagram: s.instagram,
          },
        }),
      });
      const done = { ...s, now_date };
      setS(done);
      saved.current = JSON.stringify(done);
      await onSaved();
      setMsg({ ok: true, text: 'Saved. The site updates within about a minute.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  // ⌘S saves here too
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onPhoto = async (file: File) => {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const key = `images/about/profile-${Date.now().toString(36)}.${ext}`;
    setBusy('Uploading photo…');
    try {
      const url = await upload(key, file, () => undefined);
      await uploadThumbs(key, file).catch((e) => console.warn('thumbnails', e));
      set('image', url);
      set('image_file', file.name);
      setMsg(null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const dirtyCls = (k: keyof State) => `admin-field${changed.includes(k) ? ' is-dirty' : ''}`;

  return (
    <div className="admin-editor about-admin">
      <h1>About</h1>
      <p className="dim small">
        The English and Japanese pages each show their own bio (<a href="/en/about" target="_blank" rel="noopener">/en/about ↗</a> ·{' '}
        <a href="/ja/about" target="_blank" rel="noopener">
          /ja/about ↗
        </a>
        ); if one is empty, that page falls back to the other. Markdown; <code>---</code> draws a divider.
      </p>

      <section className="admin-card">
        <h2 className="admin-card-title">Now</h2>
      
      <p className="dim small">
        What you’re up to these days, at the top of About. Markdown. Saving a change dates it today; set the date by hand to keep an older one. Leave both
        empty to hide it.
      </p>
      <div className="about-bios">
        <div className={dirtyCls('now')}>
          <label htmlFor="f-now">Now · English</label>
          <textarea id="f-now" rows={5} value={s.now} onChange={(e) => set('now', e.target.value)} />
        </div>
        <div className={dirtyCls('now_ja')}>
          <label htmlFor="f-now-ja">いま · 日本語</label>
          <textarea id="f-now-ja" rows={5} lang="ja" value={s.now_ja} onChange={(e) => set('now_ja', e.target.value)} />
        </div>
      </div>
      <div className={dirtyCls('now_date')}>
        <label htmlFor="f-now-date">As of</label>
        <input id="f-now-date" type="date" value={s.now_date} onChange={(e) => set('now_date', e.target.value)} />
      </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Bio <span className="dim small">English and Japanese, each its own page</span></h2>
      
      <div className="about-bios">
        <div className={dirtyCls('bio')}>
          <label htmlFor="f-bio">Bio · English</label>
          <textarea id="f-bio" rows={16} value={s.bio} onChange={(e) => set('bio', e.target.value)} />
        </div>
        <div className={dirtyCls('bio_ja')}>
          <label htmlFor="f-bio-ja">プロフィール · 日本語</label>
          <textarea id="f-bio-ja" rows={16} lang="ja" value={s.bio_ja} onChange={(e) => set('bio_ja', e.target.value)} />
        </div>
      </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Photo <span className="dim small">and where it came from</span></h2>
      <div className={dirtyCls('image')}>
        <div className="admin-file">
          {s.image && <img src={s.image} alt="" />}
          <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onPhoto(e.target.files[0])} />
          {s.image && (
            <button className="linkish dim small" onClick={() => set('image', '')}>
              remove
            </button>
          )}
        </div>
        {s.image_file && <div className="dim small">Uploaded as: {s.image_file}</div>}
      </div>
      <div className={dirtyCls('image_source')}>
        <label htmlFor="f-img-source">Photo source</label>
        <input id="f-img-source" value={s.image_source} onChange={(e) => set('image_source', e.target.value)} placeholder="Where the photo came from, or who took it" />
        <div className="dim small">Shows small and muted under the photo, as “Source: …”.</div>
      </div>
      <div className={dirtyCls('image_source_url')}>
        <label htmlFor="f-img-source-url">Photo source link</label>
        <input id="f-img-source-url" type="url" value={s.image_source_url} onChange={(e) => set('image_source_url', e.target.value)} placeholder="https://…" />
      </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Timeline <span className="dim small">where you lived, by year</span></h2>
      <div className={dirtyCls('timeline')}>
        <table className="admin-table about-timeline">
          <thead>
            <tr>
              <th>Years</th>
              <th>Place</th>
              <th>場所 (日本語)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {s.timeline.map((t, i) => (
              <tr key={i}>
                <td>
                  <input value={t.years} placeholder="2023–" onChange={(e) => setStop(i, { years: e.target.value })} aria-label="Years" />
                </td>
                <td>
                  <input value={t.place} placeholder="Tokyo" onChange={(e) => setStop(i, { place: e.target.value })} aria-label="Place" />
                </td>
                <td>
                  <input value={t.place_ja} placeholder="東京" lang="ja" onChange={(e) => setStop(i, { place_ja: e.target.value })} aria-label="場所" />
                </td>
                <td className="nowrap">
                  <button className="linkish dim" onClick={() => moveStop(i, -1)} disabled={i === 0} {...keyTip('Move up')}>
                    ↑
                  </button>
                  <button className="linkish dim" onClick={() => moveStop(i, 1)} disabled={i === s.timeline.length - 1} {...keyTip('Move down')}>
                    ↓
                  </button>
                  <button className="linkish dim" onClick={() => set('timeline', s.timeline.filter((_, k) => k !== i))} {...keyTip('Remove')}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="linkish small" onClick={() => set('timeline', [...s.timeline, { years: '', place: '', place_ja: '' }])}>
          + Add a row
        </button>
      </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">Site <span className="dim small">home page line and Instagram</span></h2>
      
      <div className={dirtyCls('epigraph')}>
        <label htmlFor="f-epigraph">Home page epigraph</label>
        <textarea id="f-epigraph" rows={3} value={s.epigraph} onChange={(e) => set('epigraph', e.target.value)} />
      </div>
      <div className={dirtyCls('epigraph_by')}>
        <label htmlFor="f-epigraph-by">Epigraph by</label>
        <input id="f-epigraph-by" value={s.epigraph_by} onChange={(e) => set('epigraph_by', e.target.value)} />
      </div>
      <div className={dirtyCls('instagram')}>
        <label htmlFor="f-instagram">Instagram</label>
        <input id="f-instagram" type="url" value={s.instagram} onChange={(e) => set('instagram', e.target.value)} />
      </div>
      </section>

      <div className={`admin-savebar${dirty ? ' is-dirty' : ''}`}>
        <button className="play-btn" onClick={save} disabled={!!busy || !dirty} {...keyTip(dirty ? 'Save to the Sheet' : 'Nothing to save', `${MOD}S`)}>
          {dirty ? `Save ${changed.length} change${changed.length === 1 ? '' : 's'}` : 'Saved ✓'}
        </button>
        {dirty && !busy && (
          <button
            className="linkish dim"
            onClick={() => {
              if (confirm('Discard your unsaved changes?')) setS(JSON.parse(saved.current));
            }}
          >
            Discard
          </button>
        )}
        {busy ? (
          <span className="dim">{busy}</span>
        ) : dirty ? (
          <span className="savebar-pending">
            <span className="dot" aria-hidden="true" /> Unsaved: {changed.map((k) => LABEL[k]).join(', ')}
          </span>
        ) : (
          msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>
        )}
        {msg && !msg.ok && dirty && <span className="admin-error">{msg.text}</span>}
      </div>
    </div>
  );
}
