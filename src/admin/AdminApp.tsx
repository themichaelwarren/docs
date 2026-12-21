import { ChartIcon, LayoutIcon, MoonIcon, NoteIcon, PenIcon, SunIcon, TicketIcon } from '../components/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Archive, Track } from '../content/types';
import { allTags, audioParts, day, isTime, stamp, START_TAG } from '../content/util';
import MarkTool from './MarkTool';
import Art from '../components/Art';
import UploadPanel, { type UploadState } from './UploadPanel';
import ImportMixes from './ImportMixes';
import AboutAdmin from './AboutAdmin';
import InboxAdmin, { loadMessages } from './InboxAdmin';
import PlaysAdmin from './PlaysAdmin';
import StartAdmin from './StartAdmin';
import RepeatsAdmin from './RepeatsAdmin';
import StorageAdmin from './StorageAdmin';
import SeriesAdmin from './SeriesAdmin';
import ArtistsAdmin from './ArtistsAdmin';
import { ADMIN_MARK } from '../components/AdminEdit';
import ShowsAdmin from './ShowsAdmin';
import WentAdmin from './WentAdmin';
import ImagesAdmin from './ImagesAdmin';
import ThoughtsAdmin from './ThoughtsAdmin';
import ChangelogAdmin from './ChangelogAdmin';
import FrontAdmin from './FrontAdmin';
import HeroesAdmin from './HeroesAdmin';
import { GalleryField, MarkdownField } from './MediaFields';
import ShortcutsSheet, { keyTip, MOD, type ShortcutGroup } from '../components/Shortcuts';
import Tooltips from '../components/Tooltips';
import { Logo } from '../components/bits';
import { useTheme, type Theme } from '../components/theme';
import { api, clearToken, getToken, GOOGLE_CLIENT_ID, onAuthExpired, parseTracklist, rememberEmail, setToken, signInHint, signOut, tokenExpiry, upload, uploadThumbs } from './api';

type Tab = 'news' | 'songs' | 'albums' | 'mixes' | 'bands' | 'projects' | 'reads';
/** Tabs whose entries carry a tracklist (in the sheet's tracks tab). */
const TRACKED: Tab[] = ['mixes', 'albums'];
type Row = Record<string, string>;
interface AdminData {
  archive: Archive;
  published: Record<string, boolean>;
}

const TAB_LABEL: Record<Tab, string> = {
  news: 'News',
  songs: 'Songs',
  albums: 'Albums',
  mixes: 'Mixes',
  bands: 'Bands',
  projects: 'Projects',
  reads: 'Reads',
};
const PUBLIC_PATH: Record<Tab, string> = {
  news: 'news',
  songs: 'songs',
  albums: 'albums',
  mixes: 'mixes',
  bands: 'bands',
  projects: 'projects',
  reads: 'reads',
};

interface Field {
  name: string;
  label: string;
  type?: 'text' | 'date' | 'textarea' | 'markdown' | 'tags' | 'image' | 'audio' | 'checkbox' | 'number' | 'band' | 'url' | 'choice' | 'gallery' | 'series';
  options?: string[];
  hint?: string;
  ja?: boolean;
}

/** The editor's groups, in order: what a field belongs to is decided by its name */
const GROUPS = [
  { id: 'basics', title: 'The basics', sub: 'name, date and what it belongs to' },
  { id: 'media', title: 'Media and credit', sub: 'audio, pictures and where they came from' },
  { id: 'words', title: 'Words', sub: 'descriptions, notes and text' },
  { id: 'private', title: 'Private notes', sub: 'only you see these' },
] as const;
type GroupId = (typeof GROUPS)[number]['id'];
const groupOf = (f: Field): GroupId => {
  if (f.name === 'admin_notes') return 'private';
  if (f.type === 'image' || f.type === 'audio' || f.type === 'gallery' || f.name.startsWith('image_')) return 'media';
  if (/^(description|summary|notes|body|note)/.test(f.name) || f.name === 'lyrics') return 'words';
  return 'basics';
};

const FIELDS: Record<Tab, Field[]> = {
  news: [
    { name: 'title', label: 'Title' },
    { name: 'title_ja', label: 'タイトル', ja: true },
    { name: 'date', label: 'Date', type: 'date' },
    {
      name: 'body',
      label: 'Body',
      type: 'markdown',
      hint: 'Markdown. Link to archive pages with /songs/slug or /mixes/slug.',
    },
    { name: 'body_ja', label: '本文', type: 'markdown', ja: true },
    { name: 'tags', label: 'Tags', type: 'tags' },
  ],
  songs: [
    { name: 'title', label: 'Title' },
    { name: 'title_ja', label: 'タイトル', ja: true },
    { name: 'date', label: 'Release / recording date', type: 'date' },
    { name: 'audio', label: 'Audio', type: 'audio' },
    { name: 'image', label: 'Artwork', type: 'image' },
    { name: 'image_source', label: 'Image source', hint: 'Where the picture came from. Shows small and muted under it on the site, as “Source: …”.' },
    { name: 'image_source_url', label: 'Image source link', type: 'url' },
    {
      name: 'description',
      label: 'One-line description',
      hint: 'Shows under the title — a lyric works well.',
    },
    { name: 'description_ja', label: '一言', ja: true },
    { name: 'tags', label: 'Tags', type: 'tags' },
    { name: 'band', label: 'Band', type: 'band' },
    { name: 'notes', label: 'Notes', type: 'markdown' },
    { name: 'notes_ja', label: 'メモ', type: 'markdown', ja: true },
    { name: 'lyrics', label: 'Lyrics', type: 'textarea' },
    { name: 'admin_notes', label: 'Private notes', type: 'textarea', hint: 'Only you see this: where you found it, what it came from. Never shown on the site.' },
  ],
  albums: [
    { name: 'title', label: 'Title' },
    { name: 'title_ja', label: 'タイトル', ja: true },
    { name: 'date', label: 'Release date', type: 'date', hint: 'A year (2007) is fine.' },
    { name: 'format', label: 'Type', type: 'choice', options: ['LP', 'EP'] },
    { name: 'band', label: 'Band', type: 'band' },
    { name: 'role', label: 'My part', hint: 'e.g. guitar, vocals, producer' },
    { name: 'audio', label: 'Audio', type: 'audio', hint: 'One file for the whole record; the tracklist times jump into it.' },
    { name: 'image', label: 'Cover', type: 'image' },
    { name: 'image_source', label: 'Image source', hint: 'Where the picture came from. Shows small and muted under it on the site, as “Source: …”.' },
    { name: 'image_source_url', label: 'Image source link', type: 'url' },
    { name: 'link', label: 'Listen / buy link', type: 'url' },
    { name: 'description', label: 'One-line description' },
    { name: 'description_ja', label: '一言', ja: true },
    { name: 'tags', label: 'Tags', type: 'tags' },
    { name: 'notes', label: 'Notes', type: 'markdown' },
    { name: 'notes_ja', label: 'メモ', type: 'markdown', ja: true },
    { name: 'admin_notes', label: 'Private notes', type: 'textarea', hint: 'Only you see this: where you found it, what it came from. Never shown on the site.' },
  ],
  mixes: [
    { name: 'title', label: 'Title' },
    { name: 'title_ja', label: 'タイトル', ja: true },
    { name: 'date', label: 'Date', type: 'date' },
    { name: 'series', label: 'Series', type: 'series', hint: 'Mixes that belong together share a name, e.g. STAY HOME' },
    { name: 'audio', label: 'Audio', type: 'audio' },
    { name: 'image', label: 'Artwork', type: 'image' },
    { name: 'image_source', label: 'Image source', hint: 'Where the picture came from. Shows small and muted under it on the site, as “Source: …”.' },
    { name: 'image_source_url', label: 'Image source link', type: 'url' },
    { name: 'description', label: 'One-line description' },
    { name: 'description_ja', label: '一言', ja: true },
    { name: 'tags', label: 'Tags', type: 'tags' },
    { name: 'notes', label: 'Notes', type: 'markdown' },
    { name: 'notes_ja', label: 'メモ', type: 'markdown', ja: true },
    { name: 'admin_notes', label: 'Private notes', type: 'textarea', hint: 'Only you see this: where you found it, what it came from. Never shown on the site.' },
  ],
  bands: [
    { name: 'title', label: 'Name' },
    { name: 'title_ja', label: '名前', ja: true },
    { name: 'years', label: 'Years', hint: 'e.g. 2004–2008' },
    { name: 'order', label: 'Order in list', type: 'number' },
    { name: 'description', label: 'Description', type: 'markdown' },
    { name: 'description_ja', label: '説明', type: 'markdown', ja: true },
    { name: 'url', label: 'Website', type: 'url' },
  ],
  projects: [
    { name: 'title', label: 'Title' },
    { name: 'title_ja', label: 'タイトル', ja: true },
    { name: 'years', label: 'Years', hint: 'e.g. 2012–2019, or 2025–' },
    { name: 'role', label: 'My part', hint: 'e.g. Organiser, Design and build' },
    { name: 'role_ja', label: '担当', ja: true },
    { name: 'image', label: 'Cover', type: 'image' },
    { name: 'image_source', label: 'Image source', hint: 'Where the picture came from. Shows small and muted under it on the site, as “Source: …”.' },
    { name: 'image_source_url', label: 'Image source link', type: 'url' },
    { name: 'link', label: 'Its own site', type: 'url' },
    { name: 'band', label: 'Band', type: 'band', hint: 'If it’s about one of the bands: their page links back here.' },
    { name: 'summary', label: 'Summary', type: 'textarea', hint: 'A line or two, for the card and the top of the page.' },
    { name: 'summary_ja', label: '概要', type: 'textarea', ja: true },
    { name: 'body', label: 'The story', type: 'markdown', hint: 'Markdown. What it was, what I did, how it went. Insert images anywhere.' },
    { name: 'body_ja', label: '本文', type: 'markdown', ja: true },
    { name: 'gallery', label: 'More photos', type: 'gallery', hint: 'Shown as a strip under the story.' },
    { name: 'tags', label: 'Tags', type: 'tags', hint: 'Songs, mixes, albums and news with any of these tags are listed as related.' },
    { name: 'order', label: 'Order in list', type: 'number' },
  ],
  reads: [
    { name: 'title', label: 'Title' },
    { name: 'url', label: 'URL', type: 'url' },
    { name: 'note', label: 'Note' },
  ],
};

// ---------- sign-in ----------

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (o: {
            client_id: string;
            scope: string;
            callback: (r: { access_token?: string; expires_in?: number | string; error?: string; error_description?: string }) => void;
            error_callback?: (e: { type?: string }) => void;
          }) => { requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void };
        };
      };
    };
  }
}

function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Google sign-in'));
    document.head.appendChild(s);
  });
}

type OnToken = (token: string, expiresIn: number) => void;
/**
 * A click that signs in with Google. No prompt and a hint of who was last here, so for an admin who has
 * signed in before, the window opens and closes by itself: no account picker.
 */
function useGoogleSignIn(onToken: OnToken) {
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string>();
  const client = useRef<{ requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void } | null>(null);
  useEffect(() => {
    loadGis()
      .then(() => {
        client.current = window.google!.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: 'openid email',
          callback: (r) => (r.access_token ? onToken(r.access_token, Number(r.expires_in ?? 3600)) : setProblem(r.error_description || r.error || 'Sign-in didn’t finish')),
          error_callback: (e) => setProblem(e.type === 'popup_failed_to_open' ? 'The browser blocked Google’s window: allow pop-ups for this site and try again.' : 'Sign-in didn’t finish: try again.'),
        });
        setReady(true);
      })
      .catch((e) => setProblem((e as Error).message));
  }, [onToken]);
  const signIn = () => {
    setProblem(undefined);
    client.current?.requestAccessToken({ prompt: '', login_hint: signInHint() });
  };
  return { ready, problem, signIn };
}

function SignIn({ onToken, error }: { onToken: OnToken; error?: string }) {
  const g = useGoogleSignIn(onToken);
  return (
    <div className="admin-signin">
      <h1>Archive admin</h1>
      <p className="dim">Sign in with an admin Google account.</p>
      <button className="play-btn" onClick={g.signIn} disabled={!g.ready}>
        Sign in with Google
      </button>
      {(g.problem || error) && <p className="admin-error">{g.problem || error}</p>}
    </div>
  );
}

/**
 * Google sign-ins last an hour. When ours runs out, this sits above the page instead of
 * swapping it for the sign-in screen, so whatever is open in an editor stays put: one click and Save
 * works again.
 */
function ReauthBanner({ onToken, error }: { onToken: OnToken; error?: string }) {
  const g = useGoogleSignIn(onToken);
  return (
    <div className="admin-banner" role="alert">
      <span>
        Your sign-in ran out (Google sign-ins last an hour). Nothing you typed is lost: sign in again, then save.
        {(g.problem || error) && <span className="admin-error"> {g.problem || error}</span>}
      </span>
      <button className="play-btn small" onClick={g.signIn} disabled={!g.ready}>
        Sign in again
      </button>
    </div>
  );
}

// ---------- shell ----------

/** A group in the admin sidebar: an icon and a big heading, folds away (remembered), and is open whenever the page you're on is inside it */
function NavSection({ id, label, icon, paths, children }: { id: string; label: string; icon: React.ReactNode; paths: string[]; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const key = 'tmw.admin.folded';
  const [folded, setFolded] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      return [];
    }
  });
  const inside = paths.some((x) => pathname === `/admin/${x}` || pathname.startsWith(`/admin/${x}/`));
  const open = !folded.includes(id) || inside;
  const toggle = () => {
    const next = open ? [...folded.filter((x) => x !== id), id] : folded.filter((x) => x !== id);
    setFolded(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return (
    <div className={`admin-nav-section${open ? ' is-open' : ''}`}>
      <button className="admin-nav-head" onClick={toggle} aria-expanded={open}>
        <span className="nh-icon" aria-hidden="true">
          {icon}
        </span>
        <span>{label}</span>
        <span className="nh-chev" aria-hidden="true">
          ›
        </span>
      </button>
      {open && <div className="admin-nav-items">{children}</div>}
    </div>
  );
}

export default function AdminApp() {
  const [token, setTok] = useState(getToken());
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [data, setData] = useState<AdminData | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [, setTheme, shownTheme] = useTheme();
  const [unread, setUnread] = useState<number | null>(null);
  const flipTo = shownTheme === 'dark' ? 'light' : 'dark';
  const toggleKeys = useCallback(() => setKeysOpen((o) => !o), []);
  useLocation(); // re-render on navigation so the sidebar's "C" hints follow the section
  const closeKeys = useCallback(() => setKeysOpen(false), []);
  useAdminKeys(toggleKeys);

  const onToken = useCallback((t: string, expiresIn: number) => {
    setToken(t, expiresIn);
    setTok(t);
    setError(undefined);
  }, []);

  const reload = useCallback(() => api<AdminData>('/archive').then(setData), []);

  // Sign-in running out mid-session: flag it (a timer for the hour, any 401, or coming back to
  // the tab after the laptop slept) and show the banner, keeping the page as it is.
  const [expired, setExpired] = useState(false);
  const [reauthError, setReauthError] = useState<string>();
  const [signedAt, setSignedAt] = useState(0);
  useEffect(() => onAuthExpired(() => setExpired(true)), []);
  useEffect(() => {
    if (!me) return;
    const check = () => setExpired(!getToken());
    const exp = tokenExpiry();
    const t = exp ? window.setTimeout(check, Math.max(0, exp - Date.now() - 30_000)) : undefined;
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [me, signedAt]);
  const onReauth = useCallback((t: string, expiresIn: number) => {
    setToken(t, expiresIn);
    api<{ email: string }>('/me')
      .then(() => {
        setExpired(false);
        setReauthError(undefined);
        setSignedAt(Date.now());
      })
      .catch((e) => {
        clearToken();
        setReauthError(e.message);
      });
  }, []);

  useEffect(() => {
    document.title = 'Admin — MW Archive';
    if (!token) return;
    api<{ email: string }>('/me')
      .then((r) => {
        setMe(r.email);
        rememberEmail(r.email);
        localStorage.setItem(ADMIN_MARK, '1'); // this browser is the admin's: the public pages show the edit pencil
        loadMessages()
          .then((m) => setUnread(m.filter((x) => x.status === 'new').length))
          .catch(() => setUnread(0));
        return reload();
      })
      .catch((e) => {
        setError(e.message);
        setTok(null);
      });
  }, [token, reload]);

  if (!token || !me) return token && !error ? <div className="admin-signin dim">Checking…</div> : <SignIn onToken={onToken} error={error} />;

  const tabLink = (t: Tab) => (
    <NavLink to={`/admin/${t}`} {...keyTip(TAB_LABEL[t], GO[t[0]] === `/admin/${t}` ? `G ${t[0].toUpperCase()}` : undefined)}>
      <span>{TAB_LABEL[t]}</span>
      {data && <span className="count">{entries(data, t).length}</span>}
    </NavLink>
  );
  return (
    <div className="admin admin-shell">
      <aside className="admin-side">
        <div className="side-head">
          <Link to="/admin" className="site-title" {...keyTip('Dashboard', 'G H')}>
            <Logo />
            <span>Admin</span>
          </Link>
        </div>
        <nav className="admin-nav" aria-label="Sections">
          <NavLink to="/admin" end {...keyTip('Dashboard', 'G H')}>
            Dashboard
          </NavLink>
          <NavLink to="/admin/inbox" {...keyTip('Messages from the Contact form', 'G I')}>
            <span>Inbox</span>
            {!!unread && <span className="count is-unread">{unread}</span>}
          </NavLink>
          <NavSection id="music" label="Music" icon={<NoteIcon />} paths={['mixes', 'series', 'artists', 'songs', 'albums', 'bands', 'tags', 'repeats']}>
          {tabLink('albums')}
          <NavLink to="/admin/artists" {...keyTip('Artists in the mixes: clean up spellings, write about them')}>
            Artists
          </NavLink>
          {tabLink('bands')}
          {tabLink('mixes')}
          <NavLink to="/admin/repeats" {...keyTip('The words on the Repeats page')}>
            Repeats
          </NavLink>
          <NavLink to="/admin/series" {...keyTip('Mix series: blurbs, and which mixes are in them')}>
            Series
          </NavLink>
          {tabLink('songs')}
          <NavLink to="/admin/tags" {...keyTip('Japanese tag names', 'G T')}>
            <span>Tags</span>
            {data && (
              <span className="count" title="have a Japanese name">
                {Object.keys(data.archive.tags_ja ?? {}).length}/{allTags(data.archive).length}
              </span>
            )}
          </NavLink>
          </NavSection>
          <NavSection id="writing" label="Writing" icon={<PenIcon />} paths={['news', 'projects', 'reads', 'about']}>
          <NavLink to="/admin/about" {...keyTip('About page and site settings', 'G A')}>
            <span>About</span>
          </NavLink>
          {tabLink('news')}
          {tabLink('projects')}
          {tabLink('reads')}
          </NavSection>
          <NavSection id="live" label="Live" icon={<TicketIcon />} paths={['shows', 'went']}>
          <NavLink to="/admin/shows" {...keyTip('Every show played')}>
            <span>Shows</span>
            {data && <span className="count">{data.archive.shows?.length ?? 0}</span>}
          </NavLink>
          <NavLink to="/admin/went" {...keyTip('Concerts you went to')}>
            <span>Went to</span>
            {data && <span className="count">{data.archive.went?.length ?? 0}</span>}
          </NavLink>
          </NavSection>
          <NavSection id="site" label="The site" icon={<LayoutIcon />} paths={['front', 'start', 'heroes', 'images', 'thoughts', 'changelog']}>
          <NavLink to="/admin/front" {...keyTip('Front page: links and background')}>
            <span>Front page</span>
          </NavLink>
          <NavLink to="/admin/heroes" {...keyTip('The Hero Wall, teachers included')}>
            <span>Heroes</span>
            {data && <span className="count">{data.archive.heroes?.length ?? 0}</span>}
          </NavLink>
          <NavLink to="/admin/images" {...keyTip('Front-page backgrounds')}>
            <span>Images</span>
            {data && <span className="count">{data.archive.images?.length ?? 0}</span>}
          </NavLink>
          <NavLink to="/admin/start" {...keyTip('What’s under “A few to begin with” on Start here')}>
            Start here
          </NavLink>
          <NavLink to="/admin/thoughts" {...keyTip('Front-page lines: quotes, ideals, thoughts')}>
            <span>Thoughts</span>
            {data && <span className="count">{data.archive.thoughts?.length ?? 0}</span>}
          </NavLink>
          <NavLink to="/admin/changelog" {...keyTip('What changed on the site, shown on /changelog')}>
            <span>Changelog</span>
            {data && <span className="count">{data.archive.changelog?.length ?? 0}</span>}
          </NavLink>
          </NavSection>
          <NavSection id="stats" label="Numbers" icon={<ChartIcon />} paths={['plays', 'storage']}>
          <NavLink to="/admin/plays" {...keyTip('Play counts: over time, how far people get, never played')}>
            Plays
          </NavLink>
          <NavLink to="/admin/storage" {...keyTip('How full the media bucket is')}>
            Storage
          </NavLink>
          </NavSection>
          <div className="admin-nav-new">
            {(
              [
                ['news', 'News post'],
                ['mixes', 'Mix'],
                ['songs', 'Song'],
                ['albums', 'Album'],
              ] as const
            ).map(([t, label]) => (
              <Link key={t} to={`/admin/${t}/new`} {...newTip(t, label)}>
                + {label}
              </Link>
            ))}
            <Link to="/admin/shows/new" {...keyTip('Add a show')}>
              + Show
            </Link>
            <Link to="/admin/import" {...keyTip('Add many mixes from tracklist files')}>
              + Import tracklists
            </Link>
          </div>
        </nav>
        <div className="side-foot dim small">
          <div className="admin-me" title={me}>
            {me}
          </div>
          <button className="linkish dim keys-link" onClick={toggleKeys} {...keyTip('Show every shortcut', '?')}>
            <kbd>?</kbd> Keyboard shortcuts
          </button>
        </div>
      </aside>
      <div className="admin-body">
        <header className="admin-top">
          {data && <AdminSearch data={data} onTheme={setTheme} />}
          <div className="top-actions admin-actions">
            <a className="linkish" href="/en" {...keyTip('Open the public site')}>
              View site ↗
            </a>
            <button
              className="linkish"
              onClick={() => {
                signOut();
                localStorage.removeItem(ADMIN_MARK);
                setTok(null);
                setMe(null);
              }}
            >
              Sign out
            </button>
            <button className="linkish theme-link" onClick={() => setTheme(flipTo)} {...keyTip(`Switch to ${flipTo} mode (same setting as the public site)`)}>
              {flipTo === 'dark' ? <MoonIcon className="ico" /> : <SunIcon className="ico" />} <span className="hide-mobile">{flipTo === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </header>
      <Tooltips />
      <ShortcutsSheet
        open={keysOpen}
        onClose={closeKeys}
        title="Keyboard shortcuts"
        groups={ADMIN_KEYS}
        note="Single keys work whenever you’re not typing in a field; ⌘ ones work anywhere."
      />
      {expired && <ReauthBanner onToken={onReauth} error={reauthError} />}
      <main className="admin-main">
        {!data ? (
          <p className="dim">Loading the archive…</p>
        ) : (
          <Routes>
            <Route index element={<Dashboard data={data} />} />
            <Route path="tags" element={<TagsAdmin data={data} onSaved={reload} />} />
            <Route path="import" element={<ImportMixes archive={data.archive} onSaved={reload} />} />
            <Route path="about" element={<AboutAdmin archive={data.archive} onSaved={reload} />} />
            <Route path="inbox" element={<InboxAdmin onCount={setUnread} />} />
            <Route path="plays" element={<PlaysAdmin archive={data.archive} published={data.published} />} />
            <Route path="artists" element={<ArtistsAdmin archive={data.archive} onSaved={reload} />} />
            <Route path="shows" element={<ShowsAdmin data={data} onSaved={reload} />} />
            <Route path="shows/:acc" element={<ShowsAdmin data={data} onSaved={reload} />} />
            <Route path="went" element={<WentAdmin data={data} onSaved={reload} />} />
            <Route path="went/:acc" element={<WentAdmin data={data} onSaved={reload} />} />
            <Route path="heroes" element={<HeroesAdmin data={data} onSaved={reload} />} />
            <Route path="front" element={<FrontAdmin data={data} onSaved={reload} />} />
            <Route path="start" element={<StartAdmin data={data} onSaved={reload} />} />
            <Route path="repeats" element={<RepeatsAdmin archive={data.archive} onSaved={reload} />} />
            <Route path="storage" element={<StorageAdmin archive={data.archive} />} />
            <Route path="series" element={<SeriesAdmin data={data} onSaved={reload} />} />
            <Route path="images" element={<ImagesAdmin data={data} onSaved={reload} />} />
            <Route path="thoughts" element={<ThoughtsAdmin data={data} onSaved={reload} />} />
            <Route path="changelog" element={<ChangelogAdmin data={data} onSaved={reload} />} />
            <Route path=":tab" element={<List data={data} onSaved={reload} />} />
            <Route path=":tab/new" element={<KeyedEditor data={data} onSaved={reload} />} />
            <Route path=":tab/:acc" element={<KeyedEditor data={data} onSaved={reload} />} />
          </Routes>
        )}
      </main>
      </div>
    </div>
  );
}

// ---------- keyboard ----------

/** Unsaved edits in the open editor: going elsewhere by shortcut asks first. */
const unsaved = { current: false };

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement;
  return /INPUT|TEXTAREA|SELECT/.test(el?.tagName) || el?.isContentEditable;
};

/** ⌘S (Ctrl+S) runs the latest save, even while typing in a field. */
function useSaveKey(save: () => void) {
  const ref = useRef(save);
  ref.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        ref.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** "New mix" etc.: C makes one from inside that section, so show C only there. */
function newTip(t: Tab, label: string) {
  const here = location.pathname.startsWith(`/admin/${t}`);
  return keyTip(`New ${label.toLowerCase()}`, here ? 'C' : undefined);
}

const GO: Record<string, string> = { h: '/admin', n: '/admin/news', s: '/admin/songs', m: '/admin/mixes', b: '/admin/bands', r: '/admin/reads', t: '/admin/tags', i: '/admin/inbox', a: '/admin/about' };

const ADMIN_KEYS: ShortcutGroup[] = [
  {
    title: 'Anywhere',
    items: [
      { keys: [`${MOD}K`, '/'], label: 'Search everything' },
      { keys: ['G H'], label: 'Dashboard' },
      { keys: ['G N', 'G S', 'G M'], label: 'News, Songs, Mixes' },
      { keys: ['G B', 'G R', 'G T'], label: 'Bands, Reads, Tags' },
      { keys: ['G I', 'G A'], label: 'Inbox, About' },
      { keys: ['C'], label: 'New entry in this section' },
      { keys: ['?'], label: 'These shortcuts' },
    ],
  },
  {
    title: 'Lists',
    items: [
      { keys: ['J', 'K'], label: 'Next / previous row' },
      { keys: ['Enter', 'O'], label: 'Open the row' },
      { keys: ['F'], label: 'Filter the list' },
    ],
  },
  {
    title: 'Editing',
    items: [
      { keys: [`${MOD}S`], label: 'Save (entries, About, tag names)' },
      { keys: ['Esc'], label: 'Leave the field you’re typing in' },
    ],
  },
];

/** Site-wide admin keys: G-then-letter to jump, C for new, ? for the list. */
function useAdminKeys(onHelp: () => void) {
  const nav = useNavigate();
  const loc = useLocation();
  const locRef = useRef(loc.pathname);
  locRef.current = loc.pathname;
  useEffect(() => {
    let g = 0; // time G was pressed
    const go = (to: string) => {
      if (unsaved.current && !confirm('Leave without saving your changes?')) return;
      nav(to);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTyping(e)) {
        (e.target as HTMLElement).blur();
        return;
      }
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (g && Date.now() - g < 1200 && GO[k]) {
        e.preventDefault();
        g = 0;
        return go(GO[k]);
      }
      g = 0;
      if (k === 'g') g = Date.now();
      else if (e.key === '?') {
        e.preventDefault();
        onHelp();
      } else if (k === 'c') {
        const tab = /^\/admin\/(news|songs|mixes|bands|reads)/.exec(locRef.current)?.[1];
        if (tab) {
          e.preventDefault();
          go(`/admin/${tab}/new`);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, onHelp]);
}

// ---------- lists ----------

function entries(data: AdminData, tab: Tab): Row[] {
  return (data.archive[tab] as unknown as Row[]) ?? [];
}

/** The to-do list: what's missing across the archive, each linking to the filtered list. */
function Dashboard({ data }: { data: AdminData }) {
  const sections = Object.keys(TAB_LABEL) as Tab[];
  const all = sections.flatMap((tab) => (entries(data, tab) as Ent[]).map((e) => ({ tab, e, n: needs(data, tab, e) })));
  const count = (tab: Tab, k: Need) => all.filter((x) => x.tab === tab && x.n.includes(k)).length;
  const tags = allTags(data.archive);
  const tagsMissing = tags.filter(([t]) => !data.archive.tags_ja?.[t]).length;

  const cards: { n: number; label: string; to: string; hint: string; warn?: boolean }[] = [
    { n: all.filter((x) => x.n.includes('draft')).length, label: 'Drafts', to: '', hint: 'not on the site yet' },
    { n: count('mixes', 'times'), label: 'Mixes missing times', to: '/admin/mixes?need=times', hint: 'tracks without a start time', warn: true },
    { n: count('mixes', 'tracks'), label: 'Mixes without a tracklist', to: '/admin/mixes?need=tracks', hint: 'paste or type one in', warn: true },
    { n: count('songs', 'audio') + count('mixes', 'audio'), label: 'No audio', to: count('songs', 'audio') ? '/admin/songs?need=audio' : '/admin/mixes?need=audio', hint: 'songs and mixes', warn: true },
    { n: count('songs', 'art') + count('mixes', 'art'), label: 'No artwork', to: count('songs', 'art') ? '/admin/songs?need=art' : '/admin/mixes?need=art', hint: 'songs and mixes' },
    { n: count('songs', 'lyrics'), label: 'Songs without lyrics', to: '/admin/songs?need=lyrics', hint: 'shown in the player’s Lyrics tab' },
    { n: count('news', 'ja'), label: 'News without Japanese', to: '/admin/news?need=ja', hint: 'title in Japanese' },
    { n: count('songs', 'ja'), label: 'Songs without Japanese', to: '/admin/songs?need=ja', hint: 'title in Japanese' },
    { n: count('mixes', 'ja'), label: 'Mixes without Japanese', to: '/admin/mixes?need=ja', hint: 'title in Japanese' },
    { n: tagsMissing, label: 'Tags without Japanese', to: '/admin/tags?missing', hint: `${tags.length - tagsMissing} of ${tags.length} done` },
  ];
  const open = cards.filter((c) => c.n > 0);
  const done = cards.filter((c) => c.n === 0);

  const untimed = all
    .filter((x) => x.tab === 'mixes' && x.n.includes('times'))
    .map((x) => ({ ...x, left: (x.e.tracks as Track[]).filter((t) => !isTime(t.time)).length, total: (x.e.tracks as Track[]).length }))
    .sort((p, q) => q.left - p.left)
    .slice(0, 6);
  const drafts = all.filter((x) => x.n.includes('draft'));
  const recent = all
    .filter((x) => x.e.updated)
    .sort((p, q) => String(q.e.updated).localeCompare(String(p.e.updated)))
    .slice(0, 8);

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>Needs attention</h1>
        <div className="admin-new">
          <Link className="play-btn" to="/admin/news/new" {...newTip('news', 'News post')}>
            + News post
          </Link>
          <Link className="play-btn" to="/admin/mixes/new" {...newTip('mixes', 'Mix')}>
            + Mix
          </Link>
          <Link className="play-btn" to="/admin/songs/new" {...newTip('songs', 'Song')}>
            + Song
          </Link>
        </div>
      </header>

      {open.length ? (
        <div className="dash-cards">
          {open.map((c) => {
            const body = (
              <>
                <span className="dc-n">{c.n}</span>
                <span className="dc-label">{c.label}</span>
                <span className="dc-hint">{c.hint}</span>
              </>
            );
            return c.to ? (
              <Link key={c.label} to={c.to} className={`dash-card${c.warn ? ' is-warn' : ''}`}>
                {body}
              </Link>
            ) : (
              <a key={c.label} href="#drafts" className="dash-card">
                {body}
              </a>
            );
          })}
        </div>
      ) : (
        <p className="admin-ok">Nothing missing. Everything has its times, art, audio and Japanese.</p>
      )}
      {done.length > 0 && <p className="dim small">All done: {done.map((c) => c.label.toLowerCase()).join(' · ')}</p>}

      <div className="dash-cols">
        {untimed.length > 0 && (
          <section className="admin-card">
            <h2>Mark times next</h2>
            <p className="dim small">Most untimed tracks first. Open one and use Mark while it plays.</p>
            <ul className="dash-list">
              {untimed.map(({ e, left, total }) => (
                <li key={e.accession}>
                  <Link to={`/admin/mixes/${e.accession}`}>{e.title}</Link>
                  <span className="dash-meter" title={`${total - left} of ${total} timed`}>
                    <span style={{ width: `${((total - left) / total) * 100}%` }} />
                  </span>
                  <span className="dim small nowrap">{left} untimed</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="admin-card">
          <h2>Recently edited</h2>
          <ul className="dash-list">
            {recent.map(({ tab, e }) => (
              <li key={e.accession}>
                <Link to={`/admin/${tab}/${e.accession}`}>{e.title || '(untitled)'}</Link>
                <span className="acc">{e.accession}</span>
                <span className="dim small nowrap">{day(e.updated)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {drafts.length > 0 && (
        <section id="drafts" className="admin-card">
          <h2>Drafts</h2>
          <ul className="dash-list">
            {drafts.map(({ tab, e }) => (
              <li key={e.accession}>
                <Link to={`/admin/${tab}/${e.accession}`}>{e.title || '(untitled)'}</Link>
                <span className="acc">{e.accession}</span>
                <span className="dim small nowrap">{TAB_LABEL[tab]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="dim small">Saved changes show on the site within about a minute. Everything is stored in the Google Sheet; files go to media.themichaelwarren.com.</p>
    </div>
  );
}

type Ent = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What an entry still needs, for the status column and the quick filters. */
type Need = 'draft' | 'ja' | 'art' | 'audio' | 'times' | 'tracks' | 'lyrics';
const NEED_LABEL: Record<Need, string> = {
  draft: 'Draft',
  ja: 'No Japanese',
  art: 'No artwork',
  audio: 'No audio',
  times: 'Missing times',
  tracks: 'No tracklist',
  lyrics: 'No lyrics',
};
const isNeed = (s: string | null): s is Need => !!s && s in NEED_LABEL;

function needs(data: AdminData, tab: Tab, e: Ent): Need[] {
  const out: Need[] = [];
  if (data.published[e.accession] === false) out.push('draft');
  if (tab !== 'reads' && !e.title_ja) out.push('ja');
  if ((tab === 'songs' || tab === 'mixes' || tab === 'albums' || tab === 'projects') && !e.image) out.push('art');
  if ((tab === 'songs' || tab === 'mixes') && !e.audio) out.push('audio');
  if (tab === 'mixes' && (e.tracks ?? []).some((t: Track) => !isTime(t.time))) out.push('times');
  if (tab === 'mixes' && !(e.tracks ?? []).length) out.push('tracks');
  if (tab === 'songs' && !String(e.lyrics ?? '').trim()) out.push('lyrics');
  return out;
}

type SortKey = 'accession' | 'title' | 'date' | 'updated';
const SORT_LABEL: Record<SortKey, string> = { date: 'Date', title: 'Title', accession: 'No.', updated: 'Updated' };
/** Sections with artwork can be shown as a wall of covers as well as the table. */
const HAS_ART: Tab[] = ['mixes', 'songs', 'albums', 'projects'];
type ListView = 'table' | 'wall';

/** Sortable, filterable list of one section's entries. */
function EntryTable({ data, tab, limit, tools = true, editing, onOpen }: { data: AdminData; tab: Tab; limit?: number; tools?: boolean; editing?: string | null; onOpen?: (acc: string) => void }) {
  const [q, setQ] = useState('');
  const [params] = useSearchParams();
  const [need, setNeed] = useState<Need | 'all'>(() => (tools && isNeed(params.get('need')) ? (params.get('need') as Need) : 'all'));
  const [sel, setSel] = useState(-1);
  const nav = useNavigate();
  const canWall = tools && HAS_ART.includes(tab);
  const [view, setViewState] = useState<ListView>(() => {
    if (!canWall) return 'table';
    const v = params.get('view') ?? localStorage.getItem(`tmw.admin.view.${tab}`);
    return v === 'wall' ? 'wall' : 'table';
  });
  const setView = (v: ListView) => {
    localStorage.setItem(`tmw.admin.view.${tab}`, v);
    setViewState(v);
  };
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: tab === 'reads' ? 'accession' : 'date',
    desc: true,
  });
  const all = entries(data, tab) as Ent[];
  const withNeeds = all.map((e) => ({ e, n: needs(data, tab, e) }));
  const counts = Object.fromEntries((Object.keys(NEED_LABEL) as Need[]).map((k) => [k, withNeeds.filter((x) => x.n.includes(k)).length]));
  const term = q.trim().toLowerCase();
  let rows = withNeeds.filter(
    ({ e, n }) =>
      (need === 'all' || n.includes(need)) &&
      (!term ||
        [e.accession, e.title, e.title_ja, e.slug, ...(e.tags ?? [])].some((v) =>
          String(v ?? '')
            .toLowerCase()
            .includes(term),
        )),
  );
  const val = (e: Ent, k: SortKey) => String((k === 'updated' ? e.updated : k === 'title' ? e.title?.toLowerCase() : e[k]) ?? '');
  rows = [...rows].sort((x, y) => {
    const c = val(x.e, sort.key).localeCompare(val(y.e, sort.key), undefined, {
      numeric: true,
    });
    return sort.desc ? -c : c;
  });
  if (limit) rows = rows.slice(0, limit);

  // J/K move through the rows, Enter/O opens one, F jumps to the filter
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  // the keyboard selection follows whatever is open in the drawer
  useEffect(() => {
    if (editing) setSel(rowsRef.current.findIndex((r) => r.e.accession === editing));
  }, [editing]);
  // a click opens the drawer (⌘/Ctrl-click or middle-click still opens the full page in a new tab)
  const openClick = (acc: string) => (ev: React.MouseEvent) => {
    if (!onOpen || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
    ev.preventDefault();
    onOpen(acc);
  };
  useEffect(() => setSel(-1), [q, need, sort]);
  useEffect(() => {
    if (!tools) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const list = rowsRef.current;
      if (k === 'j' || k === 'k') {
        e.preventDefault();
        // with the drawer open, J/K step from the entry being edited and open the next one
        const from = editingRef.current ? list.findIndex((r) => r.e.accession === editingRef.current) : sel;
        const n = Math.max(0, Math.min(list.length - 1, (from < 0 && k === 'k' ? list.length : from) + (k === 'j' ? 1 : -1)));
        document.querySelectorAll('.admin-table tbody tr, .admin-wall > li')[n]?.scrollIntoView({ block: 'nearest' });
        setSel(n);
        if (editingRef.current && list[n] && onOpenRef.current) onOpenRef.current(list[n].e.accession);
      } else if ((e.key === 'Enter' || k === 'o') && sel >= 0 && list[sel]) {
        e.preventDefault();
        if (onOpenRef.current) onOpenRef.current(list[sel].e.accession);
        else nav(`/admin/${tab}/${list[sel].e.accession}`);
      } else if (k === 'f') {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('.admin-tools input[type="search"]')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tools, sel, tab, nav]);
  const th = (k: SortKey, label: string, cls = '') => (
    <th className={cls}>
      <button
        className={`th-sort${sort.key === k ? ' is-on' : ''}`}
        onClick={() =>
          setSort((s) => ({
            key: k,
            desc: s.key === k ? !s.desc : k !== 'title',
          }))
        }
      >
        {label} {sort.key === k ? (sort.desc ? '↓' : '↑') : ''}
      </button>
    </th>
  );
  const shown = (Object.keys(NEED_LABEL) as Need[]).filter((k) => counts[k] > 0);
  return (
    <>
      {tools && (
        <div className="admin-tools">
          <input type="search" placeholder={`Filter ${all.length} ${TAB_LABEL[tab].toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="admin-chips">
            <button className={need === 'all' ? 'is-on' : ''} onClick={() => setNeed('all')}>
              All <span className="n">{all.length}</span>
            </button>
            {shown.map((k) => (
              <button key={k} className={need === k ? 'is-on' : ''} onClick={() => setNeed(need === k ? 'all' : k)}>
                {NEED_LABEL[k]} <span className="n">{counts[k]}</span>
              </button>
            ))}
          </span>
          {canWall && (
            <span className="admin-view">
              <span className="seg small" role="group" aria-label="View">
                {(['table', 'wall'] as const).map((v) => (
                  <button key={v} className={view === v ? 'is-on' : ''} aria-pressed={view === v} onClick={() => setView(v)}>
                    {v === 'table' ? 'Table' : 'Wall'}
                  </button>
                ))}
              </span>
              {(
                <label className="small dim admin-wall-sort">
                  Sort{' '}
                  <select value={sort.key} onChange={(e) => setSort({ key: e.target.value as SortKey, desc: e.target.value !== 'title' })}>
                    {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SORT_LABEL[k]}
                      </option>
                    ))}
                  </select>{' '}
                  <button className="linkish" onClick={() => setSort((x) => ({ ...x, desc: !x.desc }))} aria-label={sort.desc ? 'Descending' : 'Ascending'}>
                    {sort.desc ? '↓' : '↑'}
                  </button>
                </label>
              )}
            </span>
          )}
        </div>
      )}
      {view === 'wall' ? (
        <ul className="admin-wall">
          {rows.map(({ e, n }, i) => (
            <li key={e.accession} className={`${i === sel ? 'is-sel' : ''}${n.includes('draft') ? ' is-draft' : ''}${e.accession === editing ? ' is-open' : ''}`}>
              <Link to={`/admin/${tab}/${e.accession}`} className="aw-link" onClick={openClick(e.accession)}>
                <span className="aw-art">
                  {e.image ? <Art src={String(e.image)} alt="" loading="lazy" /> : <span className="aw-noart">No art</span>}
                  {n.includes('draft') && <span className="aw-flag">Draft</span>}
                </span>
                <span className="aw-top">
                  <span className="acc">{e.accession}</span>
                  <span className="dim">{e.date || '—'}</span>
                </span>
                <span className="aw-title">{e.title || '(untitled)'}</span>
              </Link>
              <span className="at-status">
                {n
                  .filter((k) => k !== 'draft' && k !== 'art')
                  .map((k) => (
                    <span key={k} className={`need need-${k}`}>
                      {k === 'times' ? `${(e.tracks as Track[]).filter((t) => !isTime(t.time)).length} untimed` : NEED_LABEL[k]}
                    </span>
                  ))}
              </span>
            </li>
          ))}
          {!rows.length && <li className="dim">Nothing matches.</li>}
        </ul>
      ) : (
      <table className="admin-table">
        {tools && (
          <thead>
            <tr>
              {th('accession', 'No.')}
              {th('title', 'Title')}
              {tab !== 'reads' && th('date', 'Date', 'nowrap')}
              <th>Status</th>
              {tab !== 'reads' && th('updated', 'Updated', 'nowrap hide-narrow')}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(({ e, n }, i) => (
            <tr
              key={e.accession}
              className={`${i === sel ? 'is-sel' : ''}${e.accession === editing ? ' is-open' : ''}${onOpen ? ' is-clickable' : ''}`}
              onClick={(ev) => {
                if (onOpen && !(ev.target as HTMLElement).closest('a, button, input')) onOpen(e.accession);
              }}
            >
              <td className="acc nowrap">{e.accession}</td>
              <td className="at-title">
                <Link to={`/admin/${tab}/${e.accession}`} onClick={openClick(e.accession)}>
                  {e.title || '(untitled)'}
                </Link>
                {e.title_ja && (
                  <span className="dim small" lang="ja">
                    {e.title_ja}
                  </span>
                )}
              </td>
              {tab !== 'reads' && <td className="dim nowrap">{e.date ?? ''}</td>}
              <td>
                <span className="at-status">
                  {n.map((k) => (
                    <span key={k} className={`need need-${k}`}>
                      {k === 'times' ? `${(e.tracks as Track[]).filter((t) => !isTime(t.time)).length} untimed` : NEED_LABEL[k]}
                    </span>
                  ))}
                </span>
              </td>
              {tab !== 'reads' && <td className="dim nowrap small hide-narrow">{e.updated ? day(e.updated) : ''}</td>}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={5} className="dim">
                Nothing matches.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      )}
    </>
  );
}

/** Numbers follow dates (undated first, then oldest → newest)? */
function numberedByDate(list: { accession: string; date?: string }[]) {
  const num = (a: string) => Number(/-(\d+)$/.exec(a)?.[1] ?? 1e9);
  const sorted = [...list].sort((a, b) => {
    const da = (a.date ?? '').trim(), db = (b.date ?? '').trim();
    if (!da !== !db) return da ? 1 : -1;
    return da.localeCompare(db) || num(a.accession) - num(b.accession);
  });
  return sorted.every((e, i) => num(e.accession) === i + 1);
}

/** Shown when backfilled entries have left the numbers out of date order. */
function RenumberButton({ data, tab, onSaved, onDone }: { data: AdminData; tab: 'mixes' | 'songs'; onSaved: () => Promise<void>; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const list = entries(data, tab) as { accession: string; date?: string }[];
  if (numberedByDate(list)) return null;
  const go = async () => {
    if (unsaved.current && !confirm('Leave without saving your changes?')) return;
    if (!confirm(`Renumber all ${list.length} ${TAB_LABEL[tab].toLowerCase()} by date? ${tab === 'mixes' ? 'MIX' : 'SONG'}-001 becomes the oldest (undated ones first) and the newest gets the highest number. Page addresses don’t change.`)) return;
    setBusy(true);
    try {
      unsaved.current = false;
      onDone();
      await api('/renumber', { method: 'POST', body: JSON.stringify({ tab }) });
      await onSaved();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button className="tool-btn small" onClick={go} disabled={busy} {...keyTip('Numbers are out of date order (new old entries were added). Renumber so the oldest is 001.')}>
      {busy ? 'Renumbering…' : '↻ Renumber by date'}
    </button>
  );
}

function List({ data, onSaved }: { data: AdminData; onSaved: () => Promise<void> }) {
  const tab = useParams().tab as Tab;
  const [params, setParams] = useSearchParams();
  const editing = params.get('edit');
  const openEdit = useCallback(
    (acc: string | null) => {
      if (acc === editing) return;
      if (unsaved.current && !confirm('Leave without saving your changes?')) return;
      unsaved.current = false;
      setParams(
        (p) => {
          if (acc) p.set('edit', acc);
          else p.delete('edit');
          return p;
        },
        { replace: true },
      );
    },
    [editing, setParams],
  );
  // Esc closes the drawer (when not typing in it)
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTyping(e) && !document.querySelector('.queue-pop, [role=dialog]')) openEdit(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, openEdit]);
  if (!FIELDS[tab]) return <p>Unknown section.</p>;
  return (
    <div className={`admin-split${editing ? ' has-drawer' : ''}`}>
      <div className="admin-split-list">
      <h1>
        {TAB_LABEL[tab]}{' '}
        <Link className="play-btn small" to={`/admin/${tab}/new`}>
          + New
        </Link>{' '}
        {tab === 'mixes' && (
          <Link className="tool-btn small" to="/admin/import">
            + Import tracklists
          </Link>
        )}{' '}
        {(tab === 'mixes' || tab === 'songs') && <RenumberButton data={data} tab={tab} onSaved={onSaved} onDone={() => openEdit(null)} />}
      </h1>
      <EntryTable key={tab} data={data} tab={tab} editing={editing} onOpen={openEdit} />
      </div>
      {editing && (
        <aside className="admin-drawer" aria-label={`Edit ${editing}`}>
          <Editor key={editing} data={data} onSaved={onSaved} tabIn={tab} accIn={editing} drawer={{ onClose: () => openEdit(null) }} />
        </aside>
      )}
    </div>
  );
}

/** Header search across every section (and mix tracklists); Enter opens the editor. */
/** Places and actions the admin search offers before any entries: jump to a section, or start a new entry. */
const NEW_LABEL: Record<Tab, string> = { news: 'News post', songs: 'Song', albums: 'Album', mixes: 'Mix', bands: 'Band', projects: 'Project', reads: 'Read' };
const COMMANDS: { tag: string; title: string; sub: string; href: string; words: string }[] = [
  { tag: 'Go', title: 'Dashboard', sub: 'G H', href: '/admin', words: 'home needs attention todo' },
  ...(Object.keys(TAB_LABEL) as Tab[]).map((t) => ({ tag: 'Go', title: TAB_LABEL[t], sub: GO[t[0]] === `/admin/${t}` ? `G ${t[0].toUpperCase()}` : '', href: `/admin/${t}`, words: 'list section' })),
  { tag: 'Go', title: 'Tags', sub: 'G T · Japanese names', href: '/admin/tags', words: 'translate japanese' },
  { tag: 'Go', title: 'Inbox', sub: 'G I · Contact form messages', href: '/admin/inbox', words: 'messages contact mail' },
  { tag: 'Go', title: 'Artists', sub: 'Clean up names, write about artists', href: '/admin/artists', words: 'artists bands clean up merge spelling blurb' },
  { tag: 'Go', title: 'Start here', sub: 'A few to begin with', href: '/admin/start', words: 'start here picks featured' },
  { tag: 'Go', title: 'Series', sub: 'Mix series and their blurbs', href: '/admin/series', words: 'series mixes blurb' },
  { tag: 'Go', title: 'Storage', sub: 'How much the media bucket holds', href: '/admin/storage', words: 'storage space size bucket r2 files' },
  { tag: 'Go', title: 'Repeats', sub: 'The words on the Repeats page', href: '/admin/repeats', words: 'repeats blurb' },
  { tag: 'Go', title: 'Plays', sub: 'Play counts and listening', href: '/admin/plays', words: 'plays stats analytics listens most played' },
  { tag: 'Go', title: 'About', sub: 'G A · bio, photo, timeline, site settings', href: '/admin/about', words: 'profile bio settings epigraph instagram プロフィール' },
  { tag: 'New', title: 'Import tracklists', sub: 'many mixes from .txt files (SongShift)', href: '/admin/import', words: 'bulk upload txt songshift playlist mixes add' },
  ...(Object.keys(TAB_LABEL) as Tab[]).map((t) => ({ tag: 'New', title: NEW_LABEL[t], sub: `new entry in ${TAB_LABEL[t]}`, href: `/admin/${t}/new`, words: `add create + ${TAB_LABEL[t]}` })),
  { tag: 'Go', title: 'View site', sub: 'themichaelwarren.com', href: '/', words: 'public open' },
  { tag: 'Theme', title: 'Dark ☾', sub: 'dark mode', href: 'theme:dark', words: 'theme night ダーク' },
  { tag: 'Theme', title: 'Light ☀', sub: 'light mode', href: 'theme:light', words: 'theme day ライト' },
  { tag: 'Theme', title: 'Auto', sub: 'follow the system', href: 'theme:system', words: 'theme system auto' },
];

function AdminSearch({ data, onTheme }: { data: AdminData; onTheme: (t: Theme) => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const term = q.trim().toLowerCase();
  const hits: { tab: Tab; e: Ent; sub: string }[] = [];
  if (term) {
    for (const tab of Object.keys(TAB_LABEL) as Tab[])
      for (const e of entries(data, tab) as Ent[]) {
        const fields = [e.accession, e.title, e.title_ja, e.slug, ...(e.tags ?? [])].map((v) => String(v ?? '').toLowerCase());
        if (fields.some((f) => f.includes(term)))
          hits.push({
            tab,
            e,
            sub: [e.title_ja, e.date].filter(Boolean).join(' · '),
          });
        else {
          const tr = (e.tracks as Track[] | undefined)?.find((t) => `${t.artist} ${t.title}`.toLowerCase().includes(term));
          if (tr)
            hits.push({
              tab,
              e,
              sub: `track ${tr.n}: ${tr.artist} — ${tr.title}`,
            });
        }
      }
  }
  type Row = { key: string; tag: string; title: string; sub: string; href: string };
  const cmds: Row[] = COMMANDS.filter((c) => !term || `${c.tag} ${c.title} ${c.words}`.toLowerCase().includes(term)).map((c) => ({ key: c.href, ...c }));
  const rows: Row[] = hits.map((h) => ({ key: h.e.accession, tag: h.e.accession, title: h.e.title, sub: h.sub, href: `/admin/${h.tab}/${h.e.accession}` }));
  const list = [...(term ? cmds.slice(0, 6) : cmds), ...rows].slice(0, term ? 12 : cmds.length);
  const go = (i: number) => {
    const h = list[i];
    if (!h) return;
    if (h.href.startsWith('theme:')) onTheme(h.href.slice(6) as Theme);
    else if (h.href.startsWith('/admin')) nav(h.href);
    else location.assign(h.href);
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="admin-search">
      <input
        ref={input}
        type="search"
        value={q}
        placeholder="Search everything  /"
        onChange={(e) => {
          setQ(e.target.value);
          setSel(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSel((s) => Math.min(s + 1, list.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSel((s) => Math.max(s - 1, 0));
          } else if (e.key === 'Enter') go(sel);
          else if (e.key === 'Escape') {
            setQ('');
            input.current?.blur();
          }
        }}
        aria-label="Search the archive"
      />
      {open && (
        <ol className="admin-search-hits">
          {!list.length && <li className="dim">Nothing found.</li>}
          {list.map((h, i) => (
            <li key={h.key} className={(i === sel ? 'is-sel' : '') + (h.tag === 'Go' || h.tag === 'New' ? ' is-cmd' : '')} onMouseEnter={() => setSel(i)} onMouseDown={() => go(i)}>
              <span className="acc">{h.tag}</span>
              <span className="ash-main">
                <span>{h.title}</span>
                {h.sub && <span className="dim small">{h.sub}</span>}
              </span>
            </li>
          ))}
          {term && cmds.length + hits.length > list.length && <li className="dim small">+ {cmds.length + hits.length - list.length} more — keep typing</li>}
        </ol>
      )}
    </div>
  );
}

// ---------- tags ----------

/** Every tag with a box for its Japanese name. Saved to the sheet's "tags" tab. */
function TagsAdmin({ data, onSaved }: { data: AdminData; onSaved: () => Promise<void> }) {
  const saved = data.archive.tags_ja ?? {};
  const tags = allTags(data.archive);
  const [ja, setJa] = useState<Record<string, string>>(saved);
  const [filter, setFilter] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(() => new URLSearchParams(location.search).has('missing'));
  const [sort, setSort] = useState<'count' | 'az'>('count');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const changed = tags.filter(([t]) => (ja[t] ?? '').trim() !== (saved[t] ?? '')).length;
  const done = tags.filter(([t]) => (ja[t] ?? '').trim()).length;
  let rows = tags.filter(([t]) => (!filter || t.includes(filter.toLowerCase()) || (ja[t] ?? '').includes(filter)) && (!onlyMissing || !(saved[t] ?? '')));
  if (sort === 'az') rows = [...rows].sort((x, y) => x[0].localeCompare(y[0]));

  // Leaving with unsaved names: ask first
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      // Only tags still in use; empty boxes drop out
      const out = Object.fromEntries(tags.map(([t]) => [t, (ja[t] ?? '').trim()]).filter(([, v]) => v));
      const n = await api<{ saved: number }>('/tags', {
        method: 'POST',
        body: JSON.stringify({ tags: out }),
      });
      await onSaved();
      setMsg({
        ok: true,
        text: `Saved ${n.saved} Japanese names. The site updates within about a minute.`,
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  useSaveKey(() => {
    if (changed && !busy) save();
  });

  return (
    <div className="admin-tags-page">
      <h1>
        Tags{' '}
        <span className="dim small">
          {done} of {tags.length} have a Japanese name
        </span>
      </h1>
      <p className="dim small">
        The Japanese site shows these names wherever a tag appears; tags left empty stay in English. Links keep using the English tag, so nothing breaks. Rename
        or merge English tags on the entries themselves.
      </p>
      <div className="admin-card">
      <div className="admin-tags-tools">
        <input type="search" placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <label className="small">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only missing
        </label>
        <span className="seg small">
          <button className={sort === 'count' ? 'is-on' : ''} onClick={() => setSort('count')}>
            Most used
          </button>
          <button className={sort === 'az' ? 'is-on' : ''} onClick={() => setSort('az')}>
            A–Z
          </button>
        </span>
      </div>
      <table className="catalogue compact admin-tag-table">
        <thead>
          <tr>
            <th>Tag</th>
            <th>Used</th>
            <th>日本語</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([t, n]) => {
            const dirty = (ja[t] ?? '').trim() !== (saved[t] ?? '');
            return (
              <tr key={t} className={dirty ? 'is-dirty' : ''}>
                <td>
                  <a href={`/en/tags/${encodeURIComponent(t)}`} target="_blank" rel="noopener">
                    #{t}
                  </a>
                </td>
                <td className="dim">{n}</td>
                <td>
                  <input
                    lang="ja"
                    value={ja[t] ?? ''}
                    placeholder="—"
                    onChange={(e) => setJa((m) => ({ ...m, [t]: e.target.value }))}
                    onKeyDown={(e) => {
                      // Enter moves down the list, like a spreadsheet
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        const inputs = [...document.querySelectorAll<HTMLInputElement>('.admin-tag-table input')];
                        inputs[inputs.indexOf(e.currentTarget) + (e.shiftKey ? -1 : 1)]?.focus();
                      }
                    }}
                    aria-label={`Japanese name for ${t}`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <div className="admin-savebar">
        <button className="play-btn" onClick={save} disabled={busy || !changed} {...keyTip('Save Japanese names', `${MOD}S`)}>
          {changed ? `Save ${changed} change${changed === 1 ? '' : 's'}` : 'Saved'}
        </button>
        {busy && <span className="dim">Saving…</span>}
        {msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>}
      </div>
    </div>
  );
}

// ---------- editor ----------

const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // JST date

const slugify = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * The editor reads its entry into state once, so it must start fresh for each
 * entry: keyed by the URL, going from one entry to another (search, links)
 * loads the new one instead of keeping the old form under the new address.
 */
function KeyedEditor(props: { data: AdminData; onSaved: () => Promise<void> }) {
  const { tab, acc } = useParams();
  return <Editor key={`${tab}/${acc ?? 'new'}`} {...props} />;
}

function Editor({ data, onSaved, tabIn, accIn, drawer }: { data: AdminData; onSaved: () => Promise<void>; tabIn?: Tab; accIn?: string; drawer?: { onClose: () => void } }) {
  const params = useParams();
  const tab = (tabIn ?? params.tab) as Tab;
  const acc = accIn ?? params.acc;
  const nav = useNavigate();
  const existing = acc ? entries(data, tab).find((e) => e.accession === acc) : undefined;
  const [row, setRow] = useState<Row>(() => {
    // A new project starts as a draft: it's a page to write before it goes up
    if (!existing) return { date: today(), published: tab === 'projects' ? 'FALSE' : 'TRUE' };
    const r: Row = {};
    for (const [k, v] of Object.entries(existing)) if (typeof v === 'string' || typeof v === 'number') r[k] = String(v);
    if (Array.isArray((existing as Record<string, unknown>).tags)) r.tags = ((existing as Record<string, unknown>).tags as string[]).join(', ');
    // A project's photo strip: its list of photos, and the credit for each
    const strip = (existing as unknown as { gallery?: string[]; gallery_credits?: object }).gallery;
    if (Array.isArray(strip)) r.gallery = strip.join('\n');
    const credits = (existing as unknown as { gallery_credits?: object }).gallery_credits;
    if (credits && Object.keys(credits).length) r.gallery_sources = JSON.stringify(credits);
    r.published = data.published[existing.accession] === false ? 'FALSE' : 'TRUE';
    return r;
  });
  const [tracks, setTracks] = useState<Track[]>(() => (TRACKED.includes(tab) && existing ? ((existing as unknown as { tracks: Track[] }).tracks ?? []) : []));
  const [paste, setPaste] = useState('');
  // An album's lines are titles with their length, e.g. "Oh Wow 3:45" (a mix's are "0:00 Artist - Title")
  const parsePasted = (txt: string) =>
    tab === 'albums'
      ? parseTracklist(txt).map((x) => {
          const t = x.title ? x : { ...x, title: x.artist, artist: '' };
          const m = /^(.*?)[\s(\[\-–—]+(\d{1,2}:\d{2}(?::\d{2})?)[)\]]?\s*$/.exec(t.title);
          return m && !t.time ? { ...t, title: m[1].trim(), time: m[2] } : t;
        })
      : parseTracklist(txt);
  const isAlbum = tab === 'albums';
  const [marking, setMarking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [up, setUp] = useState<UploadState | null>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  const uploading = !!up && up.phase !== 'done';
  const [showJa, setShowJa] = useState(() => FIELDS[tab]?.some((f) => f.ja && row[f.name]));
  const saveRef = useRef<() => void>(() => undefined);
  useSaveKey(() => saveRef.current());
  // What was last loaded or saved, to tell whether there are unsaved edits
  const snapshot = useRef(JSON.stringify({ row, tracks }));
  const dirty = JSON.stringify({ row, tracks }) !== snapshot.current;
  unsaved.current = dirty;
  // Which fields differ from the saved version (for the save bar and the marks beside fields)
  const savedState = JSON.parse(snapshot.current) as { row: Row; tracks: Track[] };
  const changedFields = dirty
    ? Object.keys({ ...savedState.row, ...row }).filter((k) => (savedState.row[k] ?? '') !== (row[k] ?? ''))
    : [];
  const tracksChanged = dirty && JSON.stringify(savedState.tracks) !== JSON.stringify(tracks);
  const fieldLabel = (k: string) => (k === 'published' ? 'Published' : k === 'gallery_sources' ? 'Photo credits' : k.endsWith('_file') ? 'File name' : FIELDS[tab]?.find((f) => f.name === k)?.label ?? k);
  const changedLabels = [...changedFields.map(fieldLabel), ...(tracksChanged ? ['Tracklist'] : [])];
  const nChanged = changedLabels.length;
  const discard = () => {
    if (!confirm('Discard your unsaved changes?')) return;
    setRow(savedState.row);
    setTracks(savedState.tracks);
    setMsg(null);
  };
  useEffect(() => () => void (unsaved.current = false), []);
  useEffect(() => {
    if (!dirty && !uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, uploading]);
  // Leaving the editor stops an upload that's still going
  useEffect(() => () => uploadAbort.current?.abort(), []);

  if (!FIELDS[tab]) return <p>Unknown section.</p>;
  if (acc && !existing) return <p>{acc} not found.</p>;

  const set = (k: string, v: string) => setRow((r) => ({ ...r, [k]: v }));
  const slugBase = row.slug || slugify(row.title || '') || 'untitled';

  const doUpload = async (field: 'audio' | 'image', file: File) => {
    const ext = (file.name.split('.').pop() || (field === 'audio' ? 'mp3' : 'jpg')).toLowerCase();
    const stamp36 = Date.now().toString(36);
    const key =
      field === 'audio' ? `${tab}/${row.date || today()}-${slugBase}-${stamp36}.${ext}` : `images/${tab}/${row.date || today()}-${slugBase}-${stamp36}.${ext}`;
    const ctl = new AbortController();
    uploadAbort.current = ctl;
    const started = Date.now();
    setUp({ field, name: file.name, loaded: 0, total: file.size, started, phase: 'upload' });
    setMsg(null);
    try {
      const url = await upload(
        key,
        file,
        ({ loaded, total }) =>
          !ctl.signal.aborted && setUp({ field, name: file.name, loaded, total, started, phase: loaded >= total && total > 0 ? 'finishing' : 'upload' }),
        ctl.signal,
      );
      if (field === 'image') {
        setUp((u) => u && { ...u, loaded: u.total, phase: 'thumbs' });
        // The site falls back to the original if this fails, so don't block on it
        await uploadThumbs(key, file).catch((e) => console.warn('thumbnails', e));
      }
      set(field, url);
      set(`${field}_file`, file.name); // the name it had on this computer, for reference
      setUp((u) => u && { ...u, loaded: u.total, phase: 'done' });
    } catch (e) {
      setUp(null);
      const cancelled = (e as Error).name === 'AbortError';
      setMsg({ ok: false, text: cancelled ? `Upload of ${file.name} cancelled.` : `Upload failed: ${(e as Error).message}` });
    } finally {
      if (uploadAbort.current === ctl) uploadAbort.current = null;
    }
  };
  const cancelUpload = () => {
    if (confirm('Stop this upload?')) uploadAbort.current?.abort();
  };

  const save = async () => {
    setBusy('Saving…');
    setMsg(null);
    try {
      const body: Record<string, unknown> = {
        tab,
        row: { ...row, accession: existing?.accession ?? '' },
      };
      if (TRACKED.includes(tab)) body.tracks = tracks;
      const { saved } = await api<{ saved: Row }>('/save', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      snapshot.current = JSON.stringify({ row, tracks });
      unsaved.current = false;
      setUp((u) => (u?.phase === 'done' ? null : u));
      await onSaved();
      setMsg({
        ok: true,
        text: `Saved ${saved.accession} at ${stamp(saved.updated)} JST.`,
      });
      if (!existing) nav(`/admin/${tab}/${saved.accession}`, { replace: true });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  saveRef.current = () => {
    if (!busy && !uploading) save();
  };

  const fields = FIELDS[tab].filter((f) => showJa || !f.ja);
  const publicUrl = existing && tab !== 'reads' ? `/en/${PUBLIC_PATH[tab]}/${existing.slug}` : null;

  return (
    <div className={`admin-editor${drawer ? ' in-drawer' : ''}`}>
      {drawer ? (
        <p className="crumbs drawer-head">
          <span className="acc">{existing?.accession}</span>
          <Link to={`/admin/${tab}/${existing?.accession ?? ''}`} className="dim small" {...keyTip('Open this entry as a full page')}>
            Full page ↗
          </Link>
          <button className="icon-btn drawer-close" onClick={drawer.onClose} {...keyTip('Close', 'Esc')} aria-label="Close">
            ×
          </button>
        </p>
      ) : (
        <p className="crumbs">
          <Link to="/admin">Admin</Link> / <Link to={`/admin/${tab}`}>{TAB_LABEL[tab]}</Link> / {existing?.accession ?? 'new'}
        </p>
      )}
      <h1>{row.title || `New ${TAB_LABEL[tab].toLowerCase().replace(/s$/, '')}`}</h1>
      {existing && (
        <dl className="record">
          <div>
            <dt>No.</dt>
            <dd className="acc">{existing.accession}</dd>
          </div>
          <div>
            <dt>filed</dt>
            <dd>{stamp(existing.added)}</dd>
          </div>
          <div>
            <dt>updated</dt>
            <dd>{stamp(existing.updated)} JST</dd>
          </div>
          {publicUrl && (
            <div>
              <dd>
                <a href={publicUrl} target="_blank" rel="noopener">
                  view on site ↗
                </a>
              </dd>
            </div>
          )}
        </dl>
      )}

      <label className="admin-ja-toggle small">
        <input type="checkbox" checked={!!showJa} onChange={(e) => setShowJa(e.target.checked)} /> Show Japanese fields 日本語
      </label>

      {(() => {
        const cards = GROUPS.map((g) => ({ ...g, list: fields.filter((f) => groupOf(f) === g.id) })).filter((g) => g.list.length);
        const jump = (id: string) => document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const field = (f: Field) => (
          <div key={f.name} className={`admin-field${f.ja ? ' is-ja' : ''}${changedFields.includes(f.name) ? ' is-dirty' : ''}`}>
            <label htmlFor={`f-${f.name}`}>{f.label}</label>
            <FieldInput
              f={f}
              value={row[f.name] ?? ''}
              onChange={(v) => set(f.name, v)}
              onFile={(file) => doUpload(f.type as 'audio' | 'image', file)}
              uploading={uploading}
              data={data}
              folder={`${tab}/${slugBase || 'new'}`}
              extra={row.gallery_sources ?? ''}
              onExtra={(v) => set('gallery_sources', v)}
            />
            {up && up.field === f.name && <UploadPanel up={up} onCancel={cancelUpload} />}
            {f.hint && <div className="dim small">{f.hint}</div>}
            {(f.type === 'image' || f.type === 'audio') && row[`${f.name}_file`] && <div className="dim small">Uploaded as: {row[`${f.name}_file`]}</div>}
          </div>
        );
        return (
          <>
            {!drawer && (cards.length > 1 || TRACKED.includes(tab)) && (
              <nav className="admin-jump" aria-label="Sections of this page">
                {cards.map((g) => (
                  <button key={g.id} type="button" onClick={() => jump(g.id)}>
                    {g.title}
                  </button>
                ))}
                {TRACKED.includes(tab) && (
                  <button type="button" onClick={() => jump('tracks')}>
                    Tracklist
                  </button>
                )}
                {tab !== 'reads' && (
                  <button type="button" onClick={() => jump('publish')}>
                    Publishing
                  </button>
                )}
              </nav>
            )}
            {cards.map((g) => (
              <section key={g.id} id={`card-${g.id}`} className={`admin-card${g.id === 'private' ? ' is-private' : ''}`}>
                <h2 className="admin-card-title">
                  {g.title} <span className="dim small">{g.sub}</span>
                </h2>
                <div className="admin-form">{g.list.map(field)}</div>
              </section>
            ))}
            {tab !== 'reads' && (
              <section id="card-publish" className="admin-card">
                <h2 className="admin-card-title">
                  Publishing <span className="dim small">the address, and whether it’s live</span>
                </h2>
                <div className="admin-form">
                  <div className="admin-field">
                    <label htmlFor="f-slug">URL slug</label>
                    <input id="f-slug" value={row.slug ?? ''} placeholder={slugBase} onChange={(e) => set('slug', slugify(e.target.value))} />
                    <div className="dim small">
                      /{PUBLIC_PATH[tab]}/{row.slug || slugBase}
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-check">
                      <input type="checkbox" checked={row.published !== 'FALSE'} onChange={(e) => set('published', e.target.checked ? 'TRUE' : 'FALSE')} /> Published
                    </label>
                    <div className="dim small">Untick to keep it as a draft that only shows here.</div>
                  </div>
                </div>
              </section>
            )}
          </>
        );
      })()}

      {TRACKED.includes(tab) && (
        <section id="card-tracks" className={`admin-tracks admin-card${tracksChanged ? ' is-dirty' : ''}`}>
          <h2>
            Tracklist <span className="dim small">{tracks.length}</span>
          </h2>
          <textarea
            rows={4}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={
              isAlbum
                ? 'Paste a tracklist — one song per line with its length, e.g.\nOh Wow 3:45\nor rows copied from a spreadsheet'
                : 'Paste a tracklist — one track per line, e.g.\n0:00 Stars - Set Yourself On Fire\nor rows copied from a spreadsheet / markdown table'
            }
          />
          <div className="actions">
            <button className="linkish" disabled={!paste.trim()} onClick={() => (setTracks(parsePasted(paste)), setPaste(''))}>
              Replace tracklist with pasted
            </button>
            <button
              className="linkish"
              disabled={!paste.trim()}
              onClick={() => (
                setTracks((t) =>
                  [...t, ...parsePasted(paste)].map((x, i) => ({
                    ...x,
                    n: i + 1,
                  })),
                ),
                setPaste('')
              )}
            >
              Append pasted
            </button>
            <button className="linkish" onClick={() => setTracks((t) => [...t, { n: t.length + 1, artist: '', title: '', time: '' }])}>
              + Add row
            </button>
            {!isAlbum && (
            <button
              className="linkish"
              disabled={!tracks.some((t, i) => i > 0 && t.time)}
              onClick={() =>
                confirm('Clear every start time after track 1, to mark them again?') && setTracks((ts) => ts.map((t, i) => (i === 0 ? t : { ...t, time: '' })))
              }
            >
              Clear times
            </button>
            )}
          </div>
          {isAlbum ? (
            <p className="dim small">Times here are each song’s length (3:45). With one audio file for the whole album, the site adds them up to jump to each song.</p>
          ) : (
          <div className="mark-toggle">
            {row.audio ? (
              <button className={marking ? 'tool-btn is-on' : 'play-btn'} onClick={() => setMarking((m) => !m)}>
                {marking ? 'Close the marking tool' : '⌖ Mark times while listening'}
              </button>
            ) : (
              <span className="dim small">Upload the audio to mark start times while listening.</span>
            )}
          </div>
          )}
          {!isAlbum && marking && row.audio && <MarkTool src={row.audio} tracks={tracks} setTracks={setTracks} />}
          <table className="tracks admin-track-table">
            <tbody>
              {tracks.map((t, i) => (
                <tr key={i}>
                  <td className="acc">{String(i + 1).padStart(2, '0')}</td>
                  {(['artist', 'title', 'time'] as const).map((k) => (
                    <td key={k}>
                      <input
                        value={t[k]}
                        placeholder={isAlbum ? (k === 'time' ? 'length (3:45)' : k === 'artist' ? 'artist (if not the band)' : k) : k}
                        onChange={(e) => setTracks((ts) => ts.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                      />
                    </td>
                  ))}
                  <td>
                    <button className="linkish dim" onClick={() => setTracks((ts) => ts.filter((_, j) => j !== i).map((x, j) => ({ ...x, n: j + 1 })))}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <div className={`admin-savebar${dirty ? ' is-dirty' : ''}`}>
        <button
          className="play-btn"
          onClick={save}
          disabled={!!busy || uploading || (!!existing && !dirty)}
          {...keyTip(uploading ? 'Wait for the upload to finish' : dirty || !existing ? 'Save to the Sheet' : 'Nothing to save', `${MOD}S`)}
        >
          {!existing ? 'Save to archive' : dirty ? `Save ${nChanged} change${nChanged === 1 ? '' : 's'}` : 'Saved ✓'}
        </button>
        {existing && dirty && !busy && (
          <button className="linkish dim" onClick={discard}>
            Discard
          </button>
        )}
        {busy ? (
          <span className="dim">{busy}</span>
        ) : uploading ? (
          <span className="dim">Uploading {up.name}… you can keep editing; save once it’s done.</span>
        ) : existing && dirty ? (
          <span className="savebar-pending">
            <span className="dot" aria-hidden="true" /> Unsaved: {changedLabels.join(', ')}
          </span>
        ) : (
          msg && <span className={msg.ok ? 'admin-ok' : 'admin-error'}>{msg.text}</span>
        )}
        {msg && !msg.ok && dirty && <span className="admin-error">{msg.text}</span>}
      </div>
    </div>
  );
}

function FieldInput({
  f,
  value,
  onChange,
  onFile,
  uploading = false,
  data,
  folder = 'misc/photo',
  extra = '',
  onExtra,
}: {
  f: Field;
  value: string;
  onChange: (v: string) => void;
  onFile: (file: File) => void;
  uploading?: boolean;
  data: AdminData;
  /** Where photos put into text or a gallery go: images/<folder>-<stamp>.jpg */
  folder?: string;
  /** A second value that travels with this field (a gallery's credits) */
  extra?: string;
  onExtra?: (v: string) => void;
}) {
  const id = `f-${f.name}`;
  switch (f.type) {
    case 'date':
      return <input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return <input id={id} type="number" value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'textarea':
      return <textarea id={id} rows={f.name.startsWith('summary') ? 3 : 14} value={value} onChange={(e) => onChange(e.target.value)} lang={f.ja ? 'ja' : undefined} />;
    case 'markdown':
      return <MarkdownField id={id} rows={f.name.startsWith('body') ? 16 : 8} value={value} onChange={onChange} ja={f.ja} folder={folder} />;
    case 'gallery':
      return <GalleryField value={value} onChange={onChange} folder={folder} credits={extra} onCredits={onExtra} />;
    case 'choice':
      return (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {f.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case 'series': {
      // Suggest the series already in use, so the same name is typed the same way
      const names = [...new Set(data.archive.mixes.map((m) => m.series ?? '').filter(Boolean))].sort();
      return (
        <>
          <input id={id} value={value} list={`${id}-list`} onChange={(e) => onChange(e.target.value)} />
          <datalist id={`${id}-list`}>
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </>
      );
    }
    case 'band':
      return (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {data.archive.bands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.title}
            </option>
          ))}
        </select>
      );
    case 'audio':
    case 'image':
      return (
        <div className="admin-file">
          {f.type === 'image' && value && <img src={value} alt="" />}
          {f.type === 'audio' && value && <audio controls preload="none" src={audioParts(value)[0]?.src} />}
          <input
            type="file"
            accept={f.type === 'audio' ? 'audio/*' : 'image/*'}
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              e.target.value = '';
            }}
          />
          {/* A mix in several files lists them one per line ("0:00:00 URL", then a line with the total length) */}
          {f.type === 'audio' && value.includes('\n') ? (
            <>
              <textarea id={id} value={value} rows={Math.min(14, value.split('\n').length + 1)} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
              <p className="dim small">
                {audioParts(value).length} files, played one after another as one mix. Each line: where the file starts in the mix, then its URL; the last line is the
                mix's total length.
              </p>
            </>
          ) : (
            <input id={id} value={value} placeholder="…or paste a URL" onChange={(e) => onChange(e.target.value)} />
          )}
        </div>
      );
    case 'tags': {
      const current = value
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      const suggestions = allTags(data.archive).filter(([tag]) => !current.includes(tag));
      return (
        <div className="admin-tags">
          <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="comma, separated" />
          <div className="admin-tag-suggest">
            <button
              type="button"
              className={`start-flag${current.includes(START_TAG) ? ' is-on' : ''}`}
              onClick={() => onChange((current.includes(START_TAG) ? current.filter((x) => x !== START_TAG) : [...current, START_TAG]).join(', '))}
              {...keyTip('Show this on the public Start here page (tag: start-here)')}
            >
              {current.includes(START_TAG) ? '★ On Start here' : '☆ Add to Start here'}
            </button>
            {suggestions.slice(0, 40).map(([tag, n]) => (
              <button key={tag} type="button" className="linkish small" onClick={() => onChange([...current, tag].join(', '))} title={`used ${n}×`}>
                +{tag}
                {n > 1 && <span className="dim"> {n}</span>}
              </button>
            ))}
          </div>
        </div>
      );
    }
    default:
      return <input id={id} type={f.type === 'url' ? 'url' : 'text'} value={value} onChange={(e) => onChange(e.target.value)} lang={f.ja ? 'ja' : undefined} />;
  }
}
