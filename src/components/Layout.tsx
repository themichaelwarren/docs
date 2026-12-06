import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useArchive, useArchiveLive } from '../content/ArchiveContext';
import { stamp } from '../content/util';
import { useHref, useLang, useSwitchLang, useT } from '../i18n/lang';
import PlayerBar from '../player/PlayerBar';
import { usePlayer } from '../player/PlayerContext';
import SearchDialog from './SearchDialog';
import Sidebar from './Sidebar';

type Theme = 'light' | 'dark' | 'system';

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('tmw.theme') as Theme) || 'system');
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
    };
    apply();
    if (theme === 'system') localStorage.removeItem('tmw.theme');
    else localStorage.setItem('tmw.theme', theme);
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return [theme, setTheme] as const;
}

export default function Layout() {
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const sw = useSwitchLang();
  const loc = useLocation();
  const a = useArchive();
  const live = useArchiveLive();
  const player = usePlayer();
  const [theme, setTheme] = useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setNavOpen(false);
  }, [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const themeLabel = { system: t.system, light: t.light, dark: t.dark }[theme];

  return (
    <div className={`shell${player.current ? ' has-player' : ''}${navOpen ? ' nav-open' : ''}`}>
      <aside className="side">
        <div className="side-head">
          <Link to={href('/')} className="site-title">
            {t.siteTitle}
          </Link>
          <button className="menu-btn" onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen}>
            {navOpen ? '×' : '≡'} <span className="sr">{t.menu}</span>
          </button>
        </div>
        <div className="side-body">
          <Sidebar onNavigate={() => setNavOpen(false)} />
          <div className="side-foot dim small">
            <div>
              {a.songs.length + a.mixes.length + a.news.length + a.bands.length} {t.entries}
            </div>
            <div title={a.source}>
              {live ? '● live' : '○ seed'} · {stamp(a.generated)}
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="search-btn" onClick={() => setSearchOpen(true)}>
            <span>⌕ {t.search}</span>
            <kbd>/</kbd>
          </button>
          <div className="top-actions">
            <button className="linkish" onClick={sw.go} lang={sw.other}>
              {sw.other === 'ja' ? '日本語' : 'English'}
            </button>
            <button className="linkish" onClick={() => setTheme(nextTheme[theme])} title={t.theme}>
              {theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'} {themeLabel}
            </button>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>

        <footer className="foot dim small">
          © 2004–{new Date().getFullYear()} Michael Warren ·{' '}
          <a href={a.site.instagram} target="_blank" rel="noopener">
            Instagram
          </a>
        </footer>
      </div>

      <PlayerBar />
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
