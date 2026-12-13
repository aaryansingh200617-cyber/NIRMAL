import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout, { Logo } from './components/layout/AppLayout';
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

function NotFound() {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = 'Page not found · NIRMAL';
    headingRef.current?.focus();
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center p-6 text-center">
      <Logo className="mb-6" />
      <svg viewBox="0 0 180 100" className="mb-4 w-44 text-primary" fill="none" aria-hidden="true">
        <circle cx="90" cy="50" r="42" fill="#DDF4E8" />
        <path d="M58 58C68 38 112 38 122 58" stroke="#16845B" strokeWidth="4" strokeLinecap="round" />
        <circle cx="90" cy="34" r="5" fill="#16845B" />
      </svg>
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold outline-none">
        We couldn’t find that page
      </h1>
      <p className="mt-2 text-sm text-muted">
        The link may have moved, or the address might be mistyped.
      </p>
      <nav aria-label="Helpful links" className="mt-6 flex flex-wrap justify-center gap-3 text-sm font-medium">
        <Link to="/app" className="rounded-full bg-primary px-5 py-2.5 text-white hover:bg-primary-dark">
          Go to dashboard
        </Link>
        <Link to="/app/air" className="rounded-full border border-line bg-surface px-5 py-2.5 text-ink hover:bg-bg">
          Air Quality
        </Link>
        <Link to="/" className="rounded-full border border-line bg-surface px-5 py-2.5 text-ink hover:bg-bg">
          Landing page
        </Link>
      </nav>
    </main>
  );
}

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
