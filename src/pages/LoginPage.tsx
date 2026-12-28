import React from 'react';
import { Lock, ShieldCheck, Truck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AppRoute } from '../components/TopBar.tsx';

interface LoginPageProps {
  onNavigate: (route: AppRoute) => void;
  requestedArea?: string;
}

export function LoginPage({ onNavigate, requestedArea }: LoginPageProps) {
  const { user, role, authError, signInWithGoogle } = useAuth();

  if (user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-emerald-700">Authenticated Session Active</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Welcome, {user.displayName || user.email}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Verified role: <span className="font-semibold text-slate-900">{role.toUpperCase()}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/portal')}
              className="p-4 border border-slate-200 rounded-lg text-left hover:border-blue-700 transition-colors"
            >
              <div className="text-sm font-semibold text-slate-900">Customer Portal</div>
              <div className="text-xs text-slate-500 mt-1">Shipments, invoices & driver chat</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/driver')}
              className="p-4 border border-slate-200 rounded-lg text-left hover:border-blue-700 transition-colors"
            >
              <div className="text-sm font-semibold text-slate-900">Driver Console</div>
              <div className="text-xs text-slate-500 mt-1">Stop sequence, offline sync & POD</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="p-4 border border-slate-200 rounded-lg text-left hover:border-blue-700 transition-colors"
            >
              <div className="text-sm font-semibold text-slate-900">Admin Command</div>
              <div className="text-xs text-slate-500 mt-1">Route optimizer, analytics & RBAC</div>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
        <div className="md:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Role-Based Secure Workspace
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-3 tracking-tight">
              {requestedArea
                ? `Sign in to access ${requestedArea}`
                : 'Sign in to Meridian Freight Operations'}
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Protected user, driver, and administrator consoles verify your Google identity token
              and enforce strict Firestore and server-side access rules.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            {authError && (
              <p role="alert" className="text-xs text-red-700 font-medium">
                {authError}
              </p>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full px-5 py-3 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Continue with Google
            </button>

            <p className="text-xs text-slate-500 text-center">
              Verified emails enforce PII isolation and role-scoped route, POD, and invoice access.
            </p>
          </div>
        </div>

        <div className="md:col-span-5 bg-slate-900 text-slate-100 rounded-xl p-8 space-y-6">
          <h2 className="text-base font-semibold">Protected Access Tiers</h2>
          <div className="space-y-4 text-xs text-slate-300">
            <div className="flex items-start gap-3">
              <UserCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">Customer & Receiver Portal</div>
                <p className="mt-0.5">
                  View personal shipments, settle border duties, chat with drivers, and sign POD.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">Driver Field Console</div>
                <p className="mt-0.5">
                  Access optimized stop routes, queue deliveries offline, and capture digital POD.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">Admin & Dispatcher Command</div>
                <p className="mt-0.5">
                  Run 2-opt route optimization, inspect multi-currency analytics, and manage RBAC.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
