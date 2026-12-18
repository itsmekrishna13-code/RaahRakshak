import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/ToastContainer';
import { AppProvider, useApp } from './context/AppContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DecisionMakingPage } from './pages/DecisionMakingPage';
import { FutureScopePage } from './pages/FutureScopePage';
import { HelpPage } from './pages/HelpPage';
import { LiveInvestigationPage } from './pages/LiveInvestigationPage';
import { LoginIntroPage } from './pages/LoginIntroPage';
import { MapPage } from './pages/MapPage';
import { Panorama360Page } from './pages/Panorama360Page';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudioPage } from './pages/StudioPage';

const AppRoutes: React.FC = () => {
  const { isAuthenticated } = useApp();

  if (!isAuthenticated) {
    return (
      <>
        <Routes>
          <Route path="*" element={<LoginIntroPage />} />
        </Routes>
        <ToastContainer />
      </>
    );
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/live" element={<LiveInvestigationPage />} />
        <Route path="/360" element={<Panorama360Page />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/decisions" element={<DecisionMakingPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/future-scope" element={<FutureScopePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
