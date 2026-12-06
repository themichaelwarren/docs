import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ArchiveProvider } from './content/ArchiveContext';
import { PlayerProvider } from './player/PlayerContext';
import { preferredLang } from './i18n/lang';
import Layout from './components/Layout';
import Home from './pages/Home';
import { Bands, Mixes, News, Reads, Songs } from './pages/Shelves';
import { BandDetail, MixDetail, NewsDetail, SongDetail } from './pages/Detail';
import { Catalogue, TagPage, TagsIndex, YearPage, YearsIndex } from './pages/Index';
import { About, Contact } from './pages/Static';
import NotFound from './pages/NotFound';
import './styles.css';

const AdminApp = lazy(() => import('./admin/AdminApp'));

/** /songs/2023-02-07-oddball-rising(.html) → /en/songs/oddball-rising, and any lang-less path → preferred lang */
function Legacy() {
  const loc = useLocation();
  const path = loc.pathname
    .replace(/\.html$/, '')
    .replace(/^\/(songs|mixes)\/\d{4}(?:-\d{2}-\d{2})?-(.+)$/i, (_, k, s) => `/${k}/${s.toLowerCase()}`)
    .replace(/^\/articles$/, '/reads');
  return <Navigate to={`/${preferredLang()}${path === '/' ? '' : path}${loc.search}${loc.hash}`} replace />;
}

function LangGate() {
  const { lang } = useParams();
  if (lang !== 'en' && lang !== 'ja') return <Legacy />;
  return <Layout />;
}

createRoot(document.getElementById('root')!).render(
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
            <Route path="/:lang" element={<LangGate />}>
              <Route index element={<Home />} />
              <Route path="news" element={<News />} />
              <Route path="news/:slug" element={<NewsDetail />} />
              <Route path="songs" element={<Songs />} />
              <Route path="songs/:slug" element={<SongDetail />} />
              <Route path="mixes" element={<Mixes />} />
              <Route path="mixes/:slug" element={<MixDetail />} />
              <Route path="bands" element={<Bands />} />
              <Route path="bands/:slug" element={<BandDetail />} />
              <Route path="reads" element={<Reads />} />
              <Route path="catalogue" element={<Catalogue />} />
              <Route path="tags" element={<TagsIndex />} />
              <Route path="tags/:tag" element={<TagPage />} />
              <Route path="years" element={<YearsIndex />} />
              <Route path="years/:year" element={<YearPage />} />
              <Route path="about" element={<About />} />
              <Route path="contact" element={<Contact />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="*" element={<Legacy />} />
          </Routes>
        </PlayerProvider>
      </ArchiveProvider>
    </BrowserRouter>
  </StrictMode>,
);
