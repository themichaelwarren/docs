import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Archive } from './types';

/**
 * The archive comes inlined in the page by the Worker (live from the Google Sheet), so the first paint
 * is current. Without it the app fetches /api/content, and only if that fails too does it load the
 * bundled seed (src/data/seed.json, its own chunk; refresh it with scripts/refresh-seed.mjs).
 */
interface State {
  archive: Archive;
  live: boolean;
  /** The live copy has arrived, or failed to: until then "not found" may just mean "not loaded yet". */
  settled: boolean;
}
const EMPTY: Archive = { generated: '', source: '', site: { epigraph: '', epigraph_by: '', contact_form: '', instagram: '' }, about: { timeline: [], bio: '', bio_ja: '', image: '' }, news: [], songs: [], mixes: [], bands: [], reads: [] };
const ArchiveCtx = createContext<State>({ archive: EMPTY, live: false, settled: false });

/** The copy the Worker inlined into the page, if any. */
function inlined(): Archive | null {
  try {
    const el = document.getElementById('archive-data');
    const data = el?.textContent ? (JSON.parse(el.textContent) as Archive) : null;
    return data?.songs ? data : null;
  } catch {
    return null;
  }
}

export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(() => {
    const data = inlined();
    return data ? { archive: data, live: true, settled: true } : { archive: EMPTY, live: false, settled: false };
  });

  useEffect(() => {
    if (state.live) return;
    let cancelled = false;
    fetch('/api/content', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null))
      .then((data: Archive | null) => {
        if (!data?.songs) throw new Error('no archive');
        if (!cancelled) setState({ archive: data, live: true, settled: true });
      })
      .catch(async () => {
        const seed = (await import('../data/seed.json')).default as unknown as Archive;
        if (!cancelled) setState({ archive: seed, live: false, settled: true });
      });
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <ArchiveCtx.Provider value={state}>{children}</ArchiveCtx.Provider>;
}

export const useArchive = () => useContext(ArchiveCtx).archive;
export const useArchiveLive = () => useContext(ArchiveCtx).live;
export const useArchiveSettled = () => useContext(ArchiveCtx).settled;
