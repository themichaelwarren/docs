import { useEffect, useState } from 'react';
import { PauseIcon, PlayIcon, SearchIcon, ShuffleIcon } from './icons';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useArchive, useArchiveLive } from '../content/ArchiveContext';
import { stamp } from '../content/util';
import { useHref, useLang, useSwitchLang, useT } from '../i18n/lang';
import PlayerBar, { FullPlayer, SidePlayer, useRadio, useTrackRadio } from '../player/PlayerBar';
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
  const [sideHidden, setSideHidden] = useState(() => localStorage.getItem('tmw.side') === 'hidden');
  const [peek, setPeek] = useState(false);
  const radio = useRadio();
  const trackRadio = useTrackRadio();
  const toggleSide = () =>
    setSideHidden((h) => {
      localStorage.setItem('tmw.side', h ? 'shown' : 'hidden');
      setPeek(false);
      return !h;
    });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Phone menu is a full-screen sheet: don't scroll the page behind it
  useEffect(() => {
    document.body.style.overflow = navOpen ? 'hidden' : '';
  }, [navOpen]);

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
      } else if (e.key === '[' && !typing && !e.metaKey && !e.ctrlKey) {
        toggleSide();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const themeLabel = { system: t.system, light: t.light, dark: t.dark }[theme];

  return (
    <div
      className={`shell${player.current ? ' has-player' : ''}${navOpen ? ' nav-open' : ''}${sideHidden ? ' side-hidden' : ''}${peek ? ' side-peek' : ''}${
        player.dock === 'side' && !sideHidden ? ' dock-side' : ''
      }`}
    >
      {sideHidden && <div className="side-edge" onMouseEnter={() => setPeek(true)} aria-hidden="true" />}
      <aside className="side" onMouseLeave={() => setPeek(false)}>
        <div className="side-head">
          <Link to={href('/')} className="site-title">
            {t.siteTitle}
          </Link>
          <button className="side-toggle" onClick={toggleSide} title={`${sideHidden ? t.showSidebar : t.hideSidebar} ( [ )`} aria-label={sideHidden ? t.showSidebar : t.hideSidebar}>
            {sideHidden ? '⇥' : '⇤'}
          </button>
          <span className="side-head-actions">
            <button className="head-search" onClick={() => setSearchOpen(true)} aria-label={t.search}>
              <SearchIcon />
            </button>
            <button className="menu-btn" onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen}>
              {navOpen ? '×' : '≡'} <span className="sr">{t.menu}</span>
            </button>
          </span>
        </div>
        <div className="side-body">
          {/* Phones: the top bar's controls live here as big tiles */}
          <div className="menu-tiles">
            <button
              className={`menu-tile${player.current ? '' : ' is-wide'}`}
              onClick={() => {
                setNavOpen(false);
                setSearchOpen(true);
              }}
            >
              <span className="mt-icon">
                <SearchIcon />
              </span>
              <span className="mt-label">{t.searchShort}</span>
              <span className="mt-hint">{t.searchHint}</span>
            </button>
            {player.current && (
              <button
                className="menu-tile is-radio"
                onClick={() => {
                  setNavOpen(false);
                  player.setFullOpen(true);
                }}
              >
                <span className="mt-icon">{player.playing ? <PauseIcon /> : <PlayIcon />}</span>
                <span className="mt-label">{t.nowPlaying}</span>
                <span className="mt-hint">{player.current.title}</span>
              </button>
            )}
            <button
              className="menu-tile"
              onClick={() => {
                setNavOpen(false);
                radio();
              }}
            >
              <span className="mt-icon">
                <ShuffleIcon />
              </span>
              <span className="mt-label">{t.radio}</span>
              <span className="mt-hint">{t.radioHint}</span>
            </button>
            <button
              className="menu-tile"
              onClick={() => {
                setNavOpen(false);
                trackRadio();
              }}
            >
              <span className="mt-icon">
                <ShuffleIcon />
              </span>
              <span className="mt-label">{t.trackRadio}</span>
              <span className="mt-hint">{t.tracksHint}</span>
            </button>
            <button className="menu-tile" onClick={sw.go} lang={sw.other}>
              <span className="mt-icon">{sw.other === 'ja' ? 'あ' : 'A'}</span>
              <span className="mt-label">{sw.other === 'ja' ? '日本語' : 'English'}</span>
              <span className="mt-hint">{t.langHint}</span>
            </button>
            <button className="menu-tile" onClick={() => setTheme(nextTheme[theme])}>
              <span className="mt-icon">{theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'}</span>
              <span className="mt-label">{themeLabel}</span>
              <span className="mt-hint">{t.theme}</span>
            </button>
          </div>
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
        {player.dock === 'side' && !sideHidden && <SidePlayer />}
      </aside>

      <div className="main">
        <header className="topbar">
          {sideHidden && (
            <button className="side-toggle show-desktop" onClick={toggleSide} title={`${t.showSidebar} ( [ )`} aria-label={t.showSidebar}>
              ⇥
            </button>
          )}
          <button className="search-btn" onClick={() => setSearchOpen(true)}>
            <span className="search-label">
              <SearchIcon className="search-ico" /> <span className="hide-mobile">{t.search}</span>
              <span className="show-mobile">{t.searchShort}</span>
            </span>
            <kbd>/</kbd>
          </button>
          <div className="top-actions">
            <button className="linkish" onClick={radio} title={t.radioHint}>
              <ShuffleIcon className="ico" /> {t.radio}
            </button>
            <button className="linkish" onClick={trackRadio} title={t.tracksHint}>
              <ShuffleIcon className="ico" /> {t.trackRadio}
            </button>
            <button className="linkish" onClick={sw.go} lang={sw.other}>
              {sw.other === 'ja' ? '日本語' : 'English'}
            </button>
            <button className="linkish" onClick={() => setTheme(nextTheme[theme])} title={t.theme}>
              {theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'} <span className="hide-mobile">{themeLabel}</span>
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
      <FullPlayer />
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
