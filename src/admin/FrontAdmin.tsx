import { useEffect, useRef, useState } from 'react';
import { GripIcon } from '../components/icons';
import { tip } from '../components/Shortcuts';
import { Link } from 'react-router-dom';
import type { Archive } from '../content/types';
import { BUILT_IN, DEFAULT_FRONT, type FrontBg, type FrontLink, isOutside, pageNames } from '../content/front';
import { allEntries, pathOf } from '../content/util';
import { api } from './api';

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
  const [saved, setSaved] = useState(() => JSON.stringify([start(), site.front_bg ?? '']));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify([links, bg]) !== saved;

  const set = (i: number, patch: Partial<FrontLink>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // Reorder as in the player's Up next: drag the grip (or ↑/↓ on it). The item lands where k other rows sit above it.
  const moveTo = (from: number, to: number) =>
    setLinks((ls) => {
      if (to < 0 || to >= ls.length || to === from) return ls;
      const out = [...ls];
      const [it] = out.splice(from, 1);
      out.splice(to, 0, it);
      return out;
    });
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; k: number } | null>(null);
  const overK = (y: number, from: number) => {
    let k = 0;
    list.current?.querySelectorAll<HTMLElement>(':scope > li').forEach((r, j) => {
      if (j === from) return;
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) k++;
    });
    return k;
  };
  // Near the window's top or bottom edge while dragging, the page scrolls (the list is longer than the screen)
  const pointerY = useRef(0);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  useEffect(() => {
    if (!drag) return;
    let raf = 0;
    const step = () => {
      const y = pointerY.current;
      const edge = 70;
      const v = y < edge ? -Math.ceil((edge - y) / 5) : y > window.innerHeight - edge ? Math.ceil((y - (window.innerHeight - edge)) / 5) : 0;
      if (v) {
        window.scrollBy(0, v);
        const d = dragRef.current;
        if (d) {
          const k = overK(y, d.from);
          if (k !== d.k) setDrag({ ...d, k });
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusGrip = (i: number) => requestAnimationFrame(() => list.current?.querySelectorAll<HTMLElement>('.q-grip')[i]?.focus());
  // The row that shows the drop line, and on which side
  let lineAt = -1;
  let lineAfter = false;
  if (drag && drag.k !== drag.from) {
    const others = links.map((_, j) => j).filter((j) => j !== drag.from);
    if (drag.k < others.length) lineAt = others[drag.k];
    else (lineAt = others[others.length - 1]), (lineAfter = true);
  }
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
      await api('/site', { method: 'POST', body: JSON.stringify({ values: { front_links: JSON.stringify(clean), front_bg: bg } }) });
      setSaved(JSON.stringify([links, bg]));
      await onSaved();
      setMsg({ ok: true, text: 'Saved. The front page updates within about a minute.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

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

      <h2>Background</h2>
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

      <h2>Links</h2>
      <ol className={`front-links${drag ? ' is-dragging' : ''}`} ref={list}>
        {links.map((l, i) => {
          const own = l.to === 'instagram' ? ['Instagram', 'Instagram'] : names.get(l.to.trim());
          return (
            <li
              key={i}
              className={[l.on === false && 'is-off', drag?.from === i && 'is-drag', lineAt === i && (lineAfter ? 'drop-after' : 'drop-before')].filter(Boolean).join(' ')}
            >
              <span className="front-handle">
                <button
                  type="button"
                  className="q-grip"
                  {...tip('Drag to reorder · ↑/↓ to move')}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    pointerY.current = e.clientY;
                    setDrag({ from: i, k: i });
                  }}
                  onPointerMove={(e) => {
                    if (!drag) return;
                    pointerY.current = e.clientY;
                    const k = overK(e.clientY, drag.from);
                    if (k !== drag.k) setDrag({ ...drag, k });
                  }}
                  onPointerUp={() => {
                    if (drag) moveTo(drag.from, drag.k);
                    setDrag(null);
                  }}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => {
                    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
                    if (to < 0 || to >= links.length) return;
                    e.preventDefault();
                    moveTo(i, to);
                    focusGrip(to);
                  }}
                >
                  <GripIcon />
                </button>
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

      <p>
        <button className="play-btn" onClick={save} disabled={!dirty || busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>{' '}
        {msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>}
      </p>
    </div>
  );
}
