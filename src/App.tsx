import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { TopBar, type AppRoute } from './components/TopBar.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { QuotePage } from './pages/QuotePage.tsx';
import { SecureWorkspace } from './pages/SecureWorkspace.tsx';
import { TrackPage } from './pages/TrackPage.tsx';

function parsePath(pathname: string): AppRoute {
  if (
    pathname === '/track' ||
    pathname === '/quote' ||
    pathname === '/portal' ||
    pathname === '/driver' ||
    pathname === '/admin' ||
    pathname === '/login'
  ) {
    return pathname;
  }
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parsePath(window.location.pathname));
  const [trackingCode, setTrackingCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code')?.toUpperCase() || 'MF-8841-DE';
  });

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePath(window.location.pathname));
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) setTrackingCode(code.toUpperCase());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute, nextTrackingCode?: string) => {
    setRoute(nextRoute);
    if (nextTrackingCode) {
      setTrackingCode(nextTrackingCode);
    }
    const targetUrl =
      nextRoute === '/track' && (nextTrackingCode || trackingCode)
        ? `/track?code=${encodeURIComponent(nextTrackingCode || trackingCode)}`
        : nextRoute;
    window.history.pushState({}, '', targetUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackLookup = (code: string) => {
    navigate('/track', code);
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
          <TopBar currentRoute={route} onNavigate={(r) => navigate(r)} />

          <div className="flex-1">
            {route === '/' && (
              <LandingPage onNavigate={(r) => navigate(r)} onTrackLookup={handleTrackLookup} />
            )}
            {route === '/track' && <TrackPage initialTrackingCode={trackingCode} />}
            {route === '/quote' && <QuotePage onBookedTrack={handleTrackLookup} />}
            {route === '/login' && <LoginPage onNavigate={(r) => navigate(r)} />}
            {(route === '/portal' || route === '/driver' || route === '/admin') && (
              <SecureWorkspace activeRoute={route} onNavigate={(r) => navigate(r)} />
            )}
          </div>
        </div>
      </AuthProvider>
    </ErrorBoundary>
  );
}
