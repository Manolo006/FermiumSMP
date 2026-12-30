import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { LanguageProvider } from './i18n/LanguageContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { SiteContentProvider } from './context/SiteContentContext';
import { Layout } from './components/layout/Layout';
import { Home } from './pages/Home';
import { SECRET_LAB_PATH, SecretHotkeyListener } from './_secret_lab/secretGate';

const TmcToolsPage = React.lazy(() =>
  import('./pages/TmcToolsPage').then((m) => ({ default: m.TmcToolsPage }))
);
const ArchivePage = React.lazy(() =>
  import('./pages/ArchivePage').then((m) => ({ default: m.ArchivePage }))
);
const WorldMapPage = React.lazy(() =>
  import('./pages/WorldMapPage').then((m) => ({ default: m.WorldMapPage }))
);
const ChunkLoaderPage = React.lazy(() =>
  import('./pages/ChunkLoaderPage').then((m) => ({ default: m.ChunkLoaderPage }))
);
const EnchantingPage = React.lazy(() =>
  import('./pages/EnchantingPage').then((m) => ({ default: m.EnchantingPage }))
);
const ServerStatusPage = React.lazy(() =>
  import('./pages/ServerStatusPage').then((m) => ({ default: m.ServerStatusPage }))
);
const StaffPage = React.lazy(() =>
  import('./pages/StaffPage').then((m) => ({ default: m.StaffPage }))
);
const LeaderboardPage = React.lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const TimelinePage = React.lazy(() =>
  import('./pages/TimelinePage').then((m) => ({ default: m.TimelinePage }))
);
const PlaceholderPage = React.lazy(() =>
  import('./pages/PlaceholderPage').then((m) => ({ default: m.PlaceholderPage }))
);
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
                  element={<SecretRankLabPage />}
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
