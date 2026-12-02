import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { LanguageProvider } from './i18n/LanguageContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { SiteContentProvider } from './context/SiteContentContext';
import { Layout } from './components/layout/Layout';
import { Home } from './pages/Home';
import { TmcToolsPage } from './pages/TmcToolsPage';
import { ArchivePage } from './pages/ArchivePage';
import { WorldMapPage } from './pages/WorldMapPage';
import { ChunkLoaderPage } from './pages/ChunkLoaderPage';
import { EnchantingPage } from './pages/EnchantingPage';
import { ServerStatusPage } from './pages/ServerStatusPage';
import { StaffPage } from './pages/StaffPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { TimelinePage } from './pages/TimelinePage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { SECRET_LAB_PATH, SecretHotkeyListener } from './_secret_lab/secretGate';

const SecretRankLabPage = React.lazy(() => import('./_secret_lab/SecretRankLabPage'));

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AdminAuthProvider>
        <SiteContentProvider>
          <Router>
            <SecretHotkeyListener />
            <Layout>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<PlaceholderPage title="About" />} />
                <Route path="/members" element={<PlaceholderPage title="Members" />} />
                <Route path="/members/:id" element={<PlaceholderPage title="Member Profile" />} />
                <Route path="/projects" element={<PlaceholderPage title="Projects" />} />
                <Route path="/projects/:id" element={<PlaceholderPage title="Project Detail" />} />
                <Route path="/gallery" element={<PlaceholderPage title="Gallery" />} />
                <Route path="/timeline" element={<TimelinePage />} />
                <Route path="/world" element={<WorldMapPage />} />
                <Route path="/tools/storage" element={<TmcToolsPage />} />
                <Route path="/tools/calculators" element={<TmcToolsPage />} />
                <Route path="/tools/chunk-loader" element={<ChunkLoaderPage />} />
                <Route path="/tools/enchanting" element={<EnchantingPage />} />
                <Route path="/tools/archive" element={<ArchivePage />} />
                <Route path="/tools/status" element={<ServerStatusPage />} />
                <Route path="/staff" element={<StaffPage />} />
                <Route path="/classifica" element={<LeaderboardPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route
                  path={SECRET_LAB_PATH}
                  element={
                    <React.Suspense fallback={null}>
                      <SecretRankLabPage />
                    </React.Suspense>
                  }
                />
                <Route path="*" element={<Home />} />
              </Routes>
            </Layout>
          </Router>
        </SiteContentProvider>
      </AdminAuthProvider>
    </LanguageProvider>
  );
};

export default App;
