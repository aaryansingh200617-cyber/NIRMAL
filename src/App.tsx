import { Component, lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import { AppProvider } from './context/AppContext';
import { EnvironmentProvider } from './context/EnvironmentContext';

const Landing = lazy(() => import('./pages/Landing'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const AirQuality = lazy(() => import('./pages/AirQuality'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Indoor = lazy(() => import('./pages/Indoor'));
const Planner = lazy(() => import('./pages/Planner'));
const MapPage = lazy(() => import('./pages/MapPage'));
const Family = lazy(() => import('./pages/Family'));
const Learn = lazy(() => import('./pages/Learn'));
const Impact = lazy(() => import('./pages/Impact'));
const Settings = lazy(() => import('./pages/Settings'));

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-2xl">Something went wrong</h1>
        <p className="mt-2 text-muted">Reload the page to try again.</p>
        <button type="button" className="mt-4 rounded-full bg-primary px-5 py-2 font-medium text-white" onClick={() => window.location.reload()}>Reload</button>
      </main>
    );
  }
}

const NotFound = () => (
  <main className="mx-auto max-w-md p-8 text-center">
    <h1 className="text-2xl">Page not found</h1>
    <Link to="/app" className="mt-3 inline-block font-medium text-primary-dark underline">Go to your dashboard</Link>
  </main>
);

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <EnvironmentProvider>
            <Suspense fallback={<p className="p-8 text-center text-muted" role="status">Loading…</p>}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Navigate to="/app" replace />} />
                <Route path="/signup" element={<Navigate to="/app" replace />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/app" element={<AppLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="air" element={<AirQuality />} />
                  <Route path="assistant" element={<Assistant />} />
                  <Route path="indoor" element={<Indoor />} />
                  <Route path="planner" element={<Planner />} />
                  <Route path="map" element={<MapPage />} />
                  <Route path="family" element={<Family />} />
                  <Route path="learn" element={<Learn />} />
                  <Route path="impact" element={<Impact />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </EnvironmentProvider>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
