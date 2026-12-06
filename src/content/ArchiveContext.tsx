import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import seed from '../data/seed.json';
import type { Archive } from './types';

/**
 * The archive loads instantly from the bundled seed (migrated from the old
 * Jekyll site), then swaps in the live copy from /api/content once the
 * Google Sheet backend exists. If the API is missing or fails, the seed stays.
 */
const ArchiveCtx = createContext<{ archive: Archive; live: boolean }>({ archive: seed as Archive, live: false });

export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ archive: seed as Archive, live: false });

  useEffect(() => {
    if (import.meta.env.VITE_LIVE_CONTENT !== '1') return; // set once /api/content (Sheets) exists
    let cancelled = false;
    fetch('/api/content', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null))
      .then((data: Archive | null) => {
        if (!cancelled && data?.songs) setState({ archive: data, live: true });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return <ArchiveCtx.Provider value={state}>{children}</ArchiveCtx.Provider>;
}

export const useArchive = () => useContext(ArchiveCtx).archive;
export const useArchiveLive = () => useContext(ArchiveCtx).live;
