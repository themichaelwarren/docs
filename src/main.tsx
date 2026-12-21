import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArchiveProvider } from './content/ArchiveContext';
import { PlayerProvider } from './player/PlayerContext';
import { preferredLang } from './i18n/lang';
import Layout from './components/Layout';
import Home from './pages/Home';
import StartHere from './pages/StartHere';
import { Albums, Bands, Mixes, News, Reads, Songs } from './pages/Shelves';
import Shows from './pages/Shows';
import WentTo from './pages/WentTo';
import Splash from './pages/Splash';
import LifeExperiments from './pages/LifeExperiments';
import Heroes from './pages/Heroes';
import Changelog from './pages/Changelog';
import Projects, { ProjectDetail } from './pages/Projects';
import Plays from './pages/Plays';
import { AlbumDetail, BandDetail, MixDetail, NewsDetail, SongDetail } from './pages/Detail';
import { Catalogue, TagPage, TagsIndex, YearPage, YearsIndex } from './pages/Index';
import { About, Contact } from './pages/Static';
import ArtistPage from './pages/Artist';
import Repeats from './pages/Repeats';
import NotFound from './pages/NotFound';
import './styles.css';

const AdminApp = lazy(() => import('./admin/AdminApp'));

/** /songs/2023-02-07-oddball-rising(.html) → /en/songs/oddball-rising, and any lang-less path → preferred lang */
/** /en/admin/… and /ja/admin/… → /admin/… (the admin is language-independent) */
function ToAdmin() {
  const loc = useLocation();
  return <Navigate to={loc.pathname.replace(/^\/(en|ja)/, '') + loc.search} replace />;
}

function Legacy() {
  const loc = useLocation();
  const path = loc.pathname
    .replace(/\.html$/, '')
    .replace(/^\/(songs|mixes)\/\d{4}(?:-\d{2}-\d{2})?-(.+)$/i, (_, k, s) => `/${k}/${s.toLowerCase()}`)
    .replace(/^\/articles$/, '/reads');
  return <Navigate to={`/${preferredLang()}${path === '/' ? '' : path}${loc.search}${loc.hash}`} replace />;
}

// One root per page: if this module runs again (a dev hot reload), render into the same root
// instead of starting a second app whose player would play over the first.
const w = window as unknown as { __tmwRoot?: ReturnType<typeof createRoot> };
w.__tmwRoot ??= createRoot(document.getElementById('root')!);
w.__tmwRoot.render(
  <StrictMode>
    <BrowserRouter>
      <ArchiveProvider>
        <PlayerProvider>
          <Routes>
            <Route path="/" element={<Legacy />} />
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={null}>
                  <AdminApp />
                </Suspense>
              }
            />
            {(["en", "ja"] as const).map((l) => (
              <Route key={l} path={`/${l}`}>
                <Route index element={<Splash />} />
                <Route element={<Layout />}>
                <Route path="now" element={<Home />} />
                <Route path="start" element={<StartHere />} />
                <Route path="news" element={<News />} />
                <Route path="news/:slug" element={<NewsDetail />} />
                <Route path="songs" element={<Songs />} />
                <Route path="songs/:slug" element={<SongDetail />} />
                <Route path="albums" element={<Albums />} />
                <Route path="albums/:slug" element={<AlbumDetail />} />
                <Route path="mixes" element={<Mixes />} />
                <Route path="mixes/:slug" element={<MixDetail />} />
                <Route path="artists/:slug" element={<ArtistPage />} />
                <Route path="repeats" element={<Repeats />} />
                <Route path="bands" element={<Bands />} />
                <Route path="bands/:slug" element={<BandDetail />} />
                <Route path="shows" element={<Shows />} />
                <Route path="went-to" element={<WentTo />} />
                <Route path="life-experiments" element={<LifeExperiments />} />
                <Route path="heroes" element={<Heroes />} />
                <Route path="changelog" element={<Changelog />} />
                <Route path="projects" element={<Projects />} />
                <Route path="plays" element={<Plays />} />
                <Route path="projects/:slug" element={<ProjectDetail />} />
                <Route path="reads" element={<Reads />} />
                <Route path="catalog" element={<Catalogue />} />
                <Route path="catalogue" element={<Navigate to="../catalog" replace />} />
                <Route path="tags" element={<TagsIndex />} />
                <Route path="tags/:tag" element={<TagPage />} />
                <Route path="years" element={<YearsIndex />} />
                <Route path="years/:year" element={<YearPage />} />
                <Route path="about" element={<About />} />
                <Route path="contact" element={<Contact />} />
                <Route path="admin/*" element={<ToAdmin />} />
                <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            ))}
            <Route path="*" element={<Legacy />} />
          </Routes>
        </PlayerProvider>
      </ArchiveProvider>
    </BrowserRouter>
  </StrictMode>,
);
