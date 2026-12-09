import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import seed from '../data/seed.json';
import type { Archive } from './types';

/**
 * The archive loads instantly from the bundled seed (migrated from the old
 * Jekyll site), then swaps in the live copy from /api/content once the
 * Google Sheet backend exists. If the API is missing or fails, the seed stays.
 */
interface State {
  archive: Archive;
  live: boolean;
  /** The live copy has arrived, or failed to: until then "not found" may just mean "not loaded yet". */
  settled: boolean;
}
const ArchiveCtx = createContext<State>({ archive: seed as Archive, live: false, settled: false });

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
    return data ? { archive: data, live: true, settled: true } : { archive: seed as Archive, live: false, settled: false };
  });

  useEffect(() => {
    if (state.live) return;
    let cancelled = false;
    fetch('/api/content', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null))
      .then((data: Archive | null) => {
        if (!cancelled) setState((s) => (data?.songs ? { archive: data, live: true, settled: true } : { ...s, settled: true }));
      })
      .catch(() => !cancelled && setState((s) => ({ ...s, settled: true })));
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <ArchiveCtx.Provider value={state}>{children}</ArchiveCtx.Provider>;
}

export const useArchive = () => useContext(ArchiveCtx).archive;
export const useArchiveLive = () => useContext(ArchiveCtx).live;
export const useArchiveSettled = () => useContext(ArchiveCtx).settled;
