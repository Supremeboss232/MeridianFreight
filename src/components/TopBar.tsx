import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export type AppRoute = '/' | '/track' | '/quote' | '/portal' | '/driver' | '/admin' | '/login';

interface TopBarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function TopBar({ currentRoute, onNavigate }: TopBarProps) {
  const { user, role, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const workspaceRoute: AppRoute =
    role === 'admin' ? '/admin' : role === 'driver' ? '/driver' : '/portal';

  const handleNav = (route: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-[var(--font-display)] focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          Meridian Freight
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
              currentRoute === '/' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            Overview
          </a>
          <a
            href="/track"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/track');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
              currentRoute === '/track' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            Track Shipment
          </a>
          <a
            href="/quote"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/quote');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
              currentRoute === '/quote' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            Duty Calculator
          </a>
          <a
            href={workspaceRoute}
            onClick={(e) => {
              e.preventDefault();
              handleNav(workspaceRoute);
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
              currentRoute === '/portal' || currentRoute === '/driver' || currentRoute === '/admin'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700'
                : ''
            }`}
          >
            Operations
          </a>
        </nav>

        {/* Zone 3: 1 primary action (+ mobile menu toggle on small viewports) */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/login')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-slate-200 bg-white px-6 py-3 flex flex-col gap-2 text-sm font-medium text-slate-700"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
            className="py-2 hover:text-slate-900"
          >
            Overview
          </a>
          <a
            href="/track"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/track');
            }}
            className="py-2 hover:text-slate-900"
          >
            Track Shipment
          </a>
          <a
            href="/quote"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/quote');
            }}
            className="py-2 hover:text-slate-900"
          >
            Duty Calculator
          </a>
          <a
            href={workspaceRoute}
            onClick={(e) => {
              e.preventDefault();
              handleNav(workspaceRoute);
            }}
            className="py-2 hover:text-slate-900"
          >
            Operations
          </a>
        </nav>
      )}
    </header>
  );
}
