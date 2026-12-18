import { useState } from 'react';
import { Link } from 'react-router-dom';
import Art from '../components/Art';
import type { Archive, Mix, NewsPost, Song } from '../content/types';
import { START_TAG } from '../content/util';
import { api } from './api';

interface Props {
  data: { archive: Archive; published: Record<string, boolean> };
  onSaved: () => Promise<void>;
}
type Entry = Song | Mix | NewsPost;
const TAB = { song: 'songs', mix: 'mixes', news: 'news' } as const;
const KIND = { song: 'Song', mix: 'Mix', news: 'News' } as const;

/** What's under "A few to begin with" on Start here (entries tagged start-here): take off, or add */
export default function StartAdmin({ data, onSaved }: Props) {
  const a = data.archive;
  const all: Entry[] = [...a.mixes, ...a.songs, ...a.news];
  const on = all.filter((e) => e.tags.includes(START_TAG));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [add, setAdd] = useState('');
  const label = (e: Entry) => `${KIND[e.kind]}: ${e.title} (${e.accession})`;

  const setTag = async (e: Entry, wanted: boolean) => {
    setBusy(true);
    setErr('');
    try {
      const tags = [...e.tags.filter((x) => x !== START_TAG), ...(wanted ? [START_TAG] : [])];
      // only the tags change: everything else on the row is left as it is
      await api('/save', { method: 'POST', body: JSON.stringify({ tab: TAB[e.kind], row: { accession: e.accession, tags: tags.join(', ') } }) });
      await onSaved();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const chosen = all.find((e) => label(e) === add);
  const row = (e: Entry, action?: React.ReactNode) => (
    <li key={e.accession}>
      {'image' in e && e.image ? <Art src={e.image} alt="" loading="lazy" /> : <span className="noart" />}
      <span className="sa-main">
        <Link to={`/admin/${TAB[e.kind]}/${e.accession}`}>{e.title}</Link>
        <span className="dim small">
          {KIND[e.kind]} · {e.date}
          {data.published[e.accession] === false && ' · draft, not shown'}
        </span>
      </span>
      {action}
    </li>
  );
  const newest = <T extends Song | Mix>(xs: T[]) => xs.filter((e) => e.audio && data.published[e.accession] !== false).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);

  return (
    <div className="start-admin">
      <h1>
        Start here{' '}
        <a className="small" href="/en/start" target="_blank" rel="noopener">
          /en/start ↗
        </a>
      </h1>
      <p className="dim small">“A few to begin with” on the public page. The three listen buttons and the latest news above it take care of themselves.</p>
      {err && <p className="admin-error">{err}</p>}

      <section className="admin-card">
        <h2 className="admin-card-title">Add to the list <span className="dim small">a mix, a song or a news post</span></h2>
      <p className="sa-add">
        <input list="start-entries" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add a mix, song or news post: type its name" aria-label="Entry to add" />
        <datalist id="start-entries">
          {all
            .filter((e) => !e.tags.includes(START_TAG) && data.published[e.accession] !== false)
            .map((e) => (
              <option key={e.accession} value={label(e)} />
            ))}
        </datalist>
        <button className="play-btn small" disabled={busy || !chosen} onClick={() => chosen && setTag(chosen, true).then(() => setAdd(''))}>
          + Add
        </button>
      </p>
      </section>

      <section className="admin-card">
        <h2 className="admin-card-title">On Start here now <span className="dim small">{on.length || 'nothing picked, so the newest are shown'}</span></h2>
      {on.length ? (
        <ul className="sa-list">
          {on.map((e) =>
            row(
              e,
              <button className="tool-btn small" disabled={busy} onClick={() => setTag(e, false)}>
                Remove
              </button>,
            ),
          )}
        </ul>
      ) : (
        <>
          <p className="small">Nothing is picked, so the page shows the newest mixes and songs that have audio. These are what’s on it now; add your own to replace them all.</p>
          <ul className="sa-list">{[...newest(a.mixes), ...newest(a.songs)].map((e) => row(e))}</ul>
        </>
      )}
      </section>
    </div>
  );
}
