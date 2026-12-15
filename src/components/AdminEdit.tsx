import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { useLang } from '../i18n/lang';
import { EditIcon } from './icons';

/** Set when this browser signs in to the admin, removed on Sign out. It only decides whether the pencil shows. */
export const ADMIN_MARK = 'tmw.admin';

/** The admin page for a public path (without /en or /ja): the entry's editor, the section's list, else the dashboard */
export function adminPathFor(rest: string, entries: Record<string, { slug: string; accession: string }[]>): string {
  const [, section = '', slug] = rest.split('/');
  if (section === 'artists') return `/admin/artists${slug ? `?name=${encodeURIComponent(decodeURIComponent(slug))}` : ''}`;
  if (section in entries) {
    const e = slug ? entries[section].find((x) => x.slug === decodeURIComponent(slug)) : undefined;
    return `/admin/${section}${e ? `/${e.accession}` : ''}`;
  }
  const pages: Record<string, string> = {
    '': '/admin/front',
    about: '/admin/about',
    start: '/admin/start',
    repeats: '/admin/repeats',
    contact: '/admin/inbox',
    shows: '/admin/shows',
    'went-to': '/admin/went',
    heroes: '/admin/heroes',
    reads: '/admin/reads',
    tags: '/admin/tags',
    plays: '/admin/plays',
  };
  return pages[section] ?? '/admin';
}

/**
 * A pencil on the public pages, only in a browser that has signed in to the admin: it opens whatever
 * you're looking at in the admin. Just a link (the server checks every admin request itself).
 */
export default function AdminEdit({ className = '' }: { className?: string }) {
  const a = useArchive();
  const lang = useLang();
  const { pathname, search } = useLocation();
  const read = () => typeof localStorage !== 'undefined' && !!localStorage.getItem(ADMIN_MARK);
  const [show, setShow] = useState(read);
  // Signing in or out in another tab updates this one too
  useEffect(() => {
    const onStorage = () => setShow(read());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  if (!show) return null;
  const rest = pathname.replace(/^\/(en|ja)(?=\/|$)/, '').replace(/\/+$/, '');
  // Mixes filtered to a series: the pencil edits that series
  const series = rest === '/mixes' ? new URLSearchParams(search).get('series') : null;
  const to = series ? `/admin/series?name=${encodeURIComponent(series)}` : adminPathFor(rest, { news: a.news, songs: a.songs, mixes: a.mixes, albums: a.albums ?? [], bands: a.bands, projects: a.projects ?? [] });
  const label = lang === 'ja' ? 'このページを編集' : 'Edit this page';
  return (
    <Link to={to} className={`admin-edit ${className}`.trim()} title={label} aria-label={label}>
      <EditIcon />
    </Link>
  );
}
