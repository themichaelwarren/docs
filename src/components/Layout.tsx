import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BlindIcon, GlobeIcon, MoonIcon, PauseIcon, PlayIcon, SearchIcon, ShuffleIcon, SidebarIcon, SunIcon } from './icons';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useArchive, useArchiveLive } from '../content/ArchiveContext';
import { allEntries, day, SUPPORT_URL } from '../content/util';
import { useHref, useLang, useSwitchLang, useT } from '../i18n/lang';
import PlayerBar, { ClosedToast, DockPlayer, FullPlayer, ShuffleMenu, SidePlayer, useShuffle, useShuffleModes } from '../player/PlayerBar';
import { usePlayer } from '../player/PlayerContext';
import { setBlindEverywhere, useBlind } from '../player/blind';
import { useChangelogDot } from '../content/changelogSeen';
import SearchDialog, { type SearchAction } from './SearchDialog';
import { Logo } from './bits';
import AdminEdit from './AdminEdit';
import ShortcutsSheet, { SHORTCUTS, siteGroups, tip } from './Shortcuts';
import Tooltips from './Tooltips';
import Sidebar from './Sidebar';
import { useTheme, type Theme } from './theme';

/** Desktop window too narrow for sidebar + page + the docked player panel side by side. */
function useCrowded(panelOpen: boolean) {
  const [crowded, setCrowded] = useState(false);
  useEffect(() => {
    if (!panelOpen) return setCrowded(false);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const check = () => {
      const w = window.innerWidth;
      const panel = document.querySelector('.full-player.is-dock')?.getBoundingClientRect().width || 22 * rem;
      // 60rem and under, the panel is already replaced by the bottom bar
      setCrowded(w > 60 * rem && w < 17 * rem + panel + 42 * rem);
    };
    check();
    // the panel may mount just after this runs; watch it once it's there (it can be dragged wider)
    const ro = new ResizeObserver(check);
    const raf = requestAnimationFrame(() => {
      const el = document.querySelector('.full-player.is-dock');
      if (el) ro.observe(el);
    });
    window.addEventListener('resize', check);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [panelOpen]);
  return crowded;
}

export default function Layout() {
  const t = useT();
  const blindState = useBlind();
  // lit when blind is on for every mix, or for any single mix opened from a blind link
  const blindActive = blindState.on || !!blindState.links?.length;
  const lang = useLang();
  const href = useHref();
  const sw = useSwitchLang();
  const loc = useLocation();
  const a = useArchive();
  const live = useArchiveLive();
  const newLog = useChangelogDot(a.changelog, /\/changelog\/?$/.test(loc.pathname));
  // newest edit anywhere in the archive (shows carry no date of their own on the site)
  const lastChange = allEntries(a).reduce((m, e) => ((e.updated ?? '') > m ? (e.updated ?? '') : m), '');
  const player = usePlayer();
  const [theme, setTheme, shownTheme] = useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const closeKeys = useCallback(() => setKeysOpen(false), []);
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const [sideHidden, setSideHidden] = useState(() => localStorage.getItem('tmw.side') === 'hidden');
  const [peek, setPeek] = useState(false);
  const shuffle = useShuffle();
  const shuffleModes = useShuffleModes();
  // With the player panel open on a narrow desktop window, tuck the sidebar away so the page keeps
  // room to read. Not saved: widen the window (or close the panel) and it comes back.
  const crowded = useCrowded(!!player.current && player.dock === 'panel');
  const [forceSide, setForceSide] = useState(false);
  const autoHidden = crowded && !sideHidden && !forceSide;
  const hidden = sideHidden || autoHidden;
  useEffect(() => {
    if (!crowded) setForceSide(false);
  }, [crowded]);
  const toggleSide = () => {
    setPeek(false);
    if (crowded && !sideHidden) return setForceSide((f) => !f); // just for now, while it's tight
    setSideHidden((h) => {
      localStorage.setItem('tmw.side', h ? 'shown' : 'hidden');
      return !h;
    });
  };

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

  // Keyboard shortcuts (listed in Shortcuts.tsx; ? shows them all)
  const live$ = useRef({ player, toggleSide });
  live$.current = { player, toggleSide };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = /INPUT|TEXTAREA|SELECT/.test(el?.tagName) || el?.isContentEditable;
      const mod = e.metaKey || e.ctrlKey;
      const { player: p, toggleSide: side } = live$.current;
      if (mod && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (mod && e.key === '\\') {
        e.preventDefault();
        side();
        return;
      }
      if (typing || mod || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const run = (f: () => void) => {
        e.preventDefault();
        f();
      };
      if (key === '/') return run(() => setSearchOpen(true));
      if (key === '[') return run(side);
      if (key === '?') return run(() => setKeysOpen((o) => !o));
      if (!p.current) return;
      // Space on a focused button or link should still press it
      if (key === ' ' && /BUTTON|A/.test(el?.tagName)) return;
      if (key === ' ' || key === 'k') return run(p.toggle);
      if (key === 'ArrowLeft') return run(e.shiftKey ? p.prev : () => p.seek(Math.max(0, p.time - 15)));
      if (key === 'ArrowRight') return run(e.shiftKey ? p.next : () => p.seek(Math.min(p.duration, p.time + 15)));
      if (e.shiftKey && key === 'ArrowUp' && p.canVolume) return run(() => p.setVolume(p.volume + 0.1));
      if (e.shiftKey && key === 'ArrowDown' && p.canVolume) return run(() => p.setVolume(p.volume - 0.1));
      if (key === 'p') return run(p.prev);
      if (key === 'n') return run(p.next);
      if (key === 'f') return run(() => p.setFullOpen(!p.fullOpen));
      if (key === 'm') return run(() => (p.fullOpen ? p.setFullOpen(false) : p.setDock(p.dock === 'panel' ? 'mini' : 'panel')));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The toggle names what it switches *to*: in light mode it offers Dark.
  // (Auto, following the system, is still in search: type "auto".)
  const flipTo = shownTheme === 'dark' ? 'light' : 'dark';
  const flipLabel = flipTo === 'dark' ? t.dark : t.light;
  const flipIcon = flipTo === 'dark' ? <MoonIcon className="ico" /> : <SunIcon className="ico" />;
  const flipTheme = () => setTheme(flipTo);

  // Search doubles as a command palette: theme, language, shuffle
  const searchActions = useMemo<SearchAction[]>(
    () => [
      { id: 'theme:dark', title: `${t.theme}: ${t.dark} ☾`, keywords: 'dark mode night theme ダーク テーマ 暗い', sub: theme === 'dark' ? '✓' : undefined },
      { id: 'theme:light', title: `${t.theme}: ${t.light} ☀`, keywords: 'light mode day theme ライト テーマ 明るい', sub: theme === 'light' ? '✓' : undefined },
      { id: 'theme:system', title: `${t.theme}: ${t.system} ◐`, keywords: 'auto system mode theme 自動 テーマ', sub: theme === 'system' ? '✓' : undefined },
      { id: 'lang', title: sw.other === 'ja' ? '日本語で表示' : 'View in English', keywords: 'language japanese english 言語 日本語 英語 nihongo' },
      ...shuffleModes.map((m) => ({ id: `shuffle:${m.mode}`, title: `${t.shuffle}: ${m.label}`, sub: m.hint, keywords: 'shuffle random play radio シャッフル ランダム' })),
    ],
    [t, theme, sw.other, shuffleModes]
  );
  const runAction = (id: string) => {
    if (id.startsWith('theme:')) setTheme(id.slice(6) as Theme);
    else if (id === 'lang') sw.go();
    else if (id.startsWith('shuffle:')) shuffle(id.slice(8) as Parameters<typeof shuffle>[0]);
  };

  return (
    <div
      className={`shell${player.current ? ' has-player' : ''}${navOpen ? ' nav-open' : ''}${hidden ? ' side-hidden' : ''}${peek ? ' side-peek' : ''}${
        player.current ? (player.dock === 'panel' ? ' dock-panel' : hidden ? ' dock-bar' : ' dock-mini') : ''
      }`}
    >
      {hidden && <div className="side-edge" onMouseEnter={() => setPeek(true)} aria-hidden="true" />}
      <aside className="side" onMouseLeave={() => setPeek(false)}>
        <div className="side-head">
          <Link to={href('/')} className="site-title" aria-label={t.siteTitle} title={t.siteTitle}>
            <Logo />
            <span>{t.archive}</span>
          </Link>
          <span className="side-head-actions">
            <AdminEdit className="head-edit" />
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
            <div className="menu-shuffle">
              <div className="ms-head">
                <ShuffleIcon className="ico" /> {t.shuffle}
              </div>
              {shuffleModes.map((m) => (
                <button
                  key={m.mode}
                  className="ms-btn"
                  onClick={() => {
                    setNavOpen(false);
                    shuffle(m.mode);
                  }}
                >
                  <span className="ms-label">{m.label}</span>
                  <span className="ms-hint">{m.hint}</span>
                </button>
              ))}
            </div>
            <button className={`menu-tile${blindActive ? ' is-on' : ''}`} aria-pressed={blindActive} onClick={() => setBlindEverywhere(!blindActive)}>
              <span className="mt-icon">
                <BlindIcon />
              </span>
              <span className="mt-label">{blindActive ? t.blindOn : t.listenBlind}</span>
              <span className="mt-hint">{blindActive ? t.blindTopOn : t.blindTopOff}</span>
            </button>
            <button className="menu-tile" onClick={sw.go} lang={sw.other}>
              <span className="mt-icon">
                <GlobeIcon />
              </span>
              <span className="mt-label">{sw.other === 'ja' ? '日本語' : 'English'}</span>
              <span className="mt-hint">{t.langHint}</span>
            </button>
            <button className="menu-tile" onClick={flipTheme}>
              <span className="mt-icon">{flipIcon}</span>
              <span className="mt-label">{flipLabel}</span>
              <span className="mt-hint">{t.theme}</span>
            </button>
          </div>
          <Sidebar onNavigate={closeNav} />
          <div className="side-foot dim small">
            {!/\/(mixes|artists|repeats)(\/|$)/.test(loc.pathname) && (
              <a className="side-support" href={SUPPORT_URL} target="_blank" rel="noopener">
                ☕ {t.chipIn}
              </a>
            )}
            {lastChange && (
              <div title={lang === 'ja' ? 'アーカイブの最終更新日' : 'When anything in the archive last changed'}>
                {t.updated} {day(lastChange)}
              </div>
            )}
            <div>
              <Link to={href('/changelog')} onClick={closeNav}>
                {t.changelog}
                {newLog && (
                  <>
                    <span className="new-dot" aria-hidden="true" />
                    <span className="sr-only"> ({t.changelogNew})</span>
                  </>
                )}
              </Link>
            </div>
            {!live && <div title={lang === 'ja' ? '最新の内容を読み込めず、保存版を表示中' : 'Couldn’t load the latest content; showing the built-in copy'}>○ {lang === 'ja' ? 'オフライン版' : 'offline copy'}</div>}
            <button className="linkish dim keys-link" onClick={() => setKeysOpen(true)}>
              <kbd>?</kbd> {SHORTCUTS.help[lang]}
            </button>
          </div>
        </div>
        {player.dock === 'mini' && !hidden && <SidePlayer />}
      </aside>

      <div className="main">
        <header className="topbar">
          {hidden && (
            <Link to={href('/')} className="top-logo show-desktop" aria-label={t.siteTitle} title={t.siteTitle}>
              <Logo />
            </Link>
          )}
          <button
            className="side-toggle icon-btn show-desktop"
            onClick={toggleSide}
            {...tip(hidden ? t.showSidebar : t.hideSidebar, 'sidebar')}
            aria-label={hidden ? t.showSidebar : t.hideSidebar}
          >
            <SidebarIcon />
          </button>
          <button className="search-btn" onClick={() => setSearchOpen(true)}>
            <span className="search-label">
              <SearchIcon className="search-ico" /> <span className="hide-mobile">{t.search}</span>
              <span className="show-mobile">{t.searchShort}</span>
            </span>
            <kbd>/</kbd>
          </button>
          <div className="top-actions">
            <ShuffleMenu label={t.shuffle} className="linkish" />
            <button className={`linkish blind-top${blindActive ? ' is-on' : ''}`} aria-pressed={blindActive} data-tip={blindActive ? t.blindTopOn : t.blindTopOff} onClick={() => setBlindEverywhere(!blindActive)}>
              <BlindIcon className="ico" /> <span className="hide-mobile">{t.blindTop}</span>
            </button>
            <button className="linkish" onClick={sw.go} lang={sw.other}>
              <GlobeIcon className="ico" />{' '}
              {sw.other === 'ja' ? '日本語' : 'English'}
            </button>
            <button className="linkish" onClick={flipTheme} title={t.theme}>
              {flipIcon} <span className="hide-mobile">{flipLabel}</span>
            </button>
            <AdminEdit />
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>

        <footer className="foot dim small">
          {/* Not on mix pages (those are other people's songs, and this asks for money), nor on About, which says it already */}
          {!/\/(mixes|artists|repeats|about)(\/|$)/.test(loc.pathname) && (
            <p className="foot-support">
              {t.supportFoot}<a href={SUPPORT_URL} target="_blank" rel="noopener">{t.supportFootLink}</a>{t.supportFootEnd}
            </p>
          )}
          © 2004–{new Date().getFullYear()} Michael Warren · <Link to={href('/contact')}>{t.contact}</Link>
        </footer>
      </div>

      <DockPlayer />
      <PlayerBar />
      <FullPlayer />
      <Tooltips />
      <ShortcutsSheet
        open={keysOpen}
        onClose={closeKeys}
        title={SHORTCUTS.help[lang]}
        groups={siteGroups(lang)}
        note={lang === 'ja' ? '入力欄にいる間は、⌘付きのもの以外は効きません。' : 'Single keys work whenever you’re not typing in a box.'}
      />
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} actions={searchActions} onAction={runAction} />
      <ClosedToast />
    </div>
  );
}
