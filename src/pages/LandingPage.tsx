import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { AppRoute } from '../components/TopBar.tsx';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
  onTrackLookup: (trackingCode: string) => void;
}

export function LandingPage({ onNavigate, onTrackLookup }: LandingPageProps) {
  const [trackingInput, setTrackingInput] = useState('');
  const [heroImgError, setHeroImgError] = useState(false);
  const [portImgError, setPortImgError] = useState(false);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackingInput.trim().toUpperCase();
    if (!cleaned) return;
    onTrackLookup(cleaned);
  };

  return (
    <main className="bg-slate-50">
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-6 pt-10 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 md:p-10">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Cross-Border Fleet Operations · ISO 28000 Security
              </p>
              <h1
                className="mt-4 font-bold tracking-tight text-slate-900 leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                Real-time route precision from hub to customs border.
              </h1>
              <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
                Meridian Freight optimizes multi-stop delivery sequences in seconds, streams live
                driver coordinates to dispatchers and receivers, and settles cross-border VAT and
                import duties in local currency.
              </p>
            </div>

            <div className="mt-8 space-y-4">
              <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-3">
                <label htmlFor="hero-track-input" className="sr-only">
                  Tracking Number
                </label>
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="hero-track-input"
                    type="text"
                    placeholder="Enter tracking code (e.g. MF-8841-DE)"
                    value={trackingInput}
                    onChange={(e) => setTrackingInput(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50 border border-slate-300 rounded-lg font-[var(--font-mono)] focus:bg-white focus:outline-2 focus:outline-blue-700"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-3 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
                >
                  Track Shipment
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                <span>Live sample shipments:</span>
                <button
                  type="button"
                  onClick={() => onTrackLookup('MF-8841-DE')}
                  className="font-[var(--font-mono)] text-blue-700 hover:underline font-medium"
                >
                  MF-8841-DE (Border VAT Due)
                </button>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <button
                  type="button"
                  onClick={() => onTrackLookup('MF-9024-UK')}
                  className="font-[var(--font-mono)] text-blue-700 hover:underline font-medium"
                >
                  MF-9024-UK (Receiver Pay)
                </button>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <button
                  type="button"
                  onClick={() => onTrackLookup('MF-3309-CA')}
                  className="font-[var(--font-mono)] text-blue-700 hover:underline font-medium"
                >
                  MF-3309-CA (Signed POD)
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 relative">
              {!heroImgError ? (
                <img
                  src="/src/assets/images/hero_logistics_corridor_1798489501080.jpg"
                  alt="Meridian Freight electric cargo vans staged at an automated glass distribution hub at dawn"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[320px] bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center p-8 text-slate-200">
                  <p className="text-sm font-medium">Meridian Freight European & Global Fleet Hub</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 text-white">
                <p className="text-xs text-slate-200">Frankfurt Hub · Automated Bay Dispatch</p>
                <p className="text-sm font-medium mt-1">
                  Electric last-mile fleet synchronized via WebSocket telemetry and offline field caching.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column KPI Strip directly below hero */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums">
              99.4%
            </div>
            <div className="mt-1 text-xs text-slate-600">
              On-time border clearance across 12 corridors (Q4 2026)
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums">
              24.8%
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Average route distance saved with 2-opt dispatch
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums">
              10 Currencies
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Multi-currency card, SEPA bank, and wallet checkout
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums">
              100%
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Offline POD signature capture with automatic queue sync
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities + Claim-to-Proof Customs Port */}
      <section className="max-w-7xl mx-auto px-6 py-12 border-t border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
                Built for uninterrupted cross-border dispatch
              </h2>
              <p className="mt-2 text-base text-slate-600 max-w-2xl">
                Every stage from route calculation to customs duty collection and digital proof of
                delivery operates on a single verifiable ledger.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              <div className="py-5">
                <h3 className="text-base font-semibold text-slate-900">
                  01. Dynamic 2-Opt Route Optimization
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Dispatchers re-sequence active drops in real time using Haversine nearest-neighbor
                  and 2-opt edge refinement, broadcasting updated stop orders straight to drivers.
                </p>
              </div>
              <div className="py-5">
                <h3 className="text-base font-semibold text-slate-900">
                  02. Country-Specific VAT, Duties & Receiver Settlement
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Calculates import VAT, harmonized tariffs, and de minimis exemptions dynamically by
                  destination country. Senders can prepay or assign shipping and border taxes to the
                  receiver.
                </p>
              </div>
              <div className="py-5">
                <h3 className="text-base font-semibold text-slate-900">
                  03. In-App Messaging, SMS, Email & Push Alerts
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Customers and drivers coordinate directly inside each shipment thread while
                  automated dispatch triggers send SMS and email customs updates.
                </p>
              </div>
              <div className="py-5">
                <h3 className="text-base font-semibold text-slate-900">
                  04. Digital Signature, Photo POD & Offline Resilience
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Drivers and receivers sign directly on canvas and attach photo proof of delivery.
                  When cellular coverage drops, updates queue locally and sync automatically.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/quote')}
                className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors"
              >
                Calculate Duty & Book Shipment
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="px-5 py-2.5 bg-white border border-slate-300 text-slate-900 text-sm font-semibold rounded-lg hover:bg-slate-100 transition-colors"
              >
                Open Operations Console
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              {!portImgError ? (
                <img
                  src="/src/assets/images/customs_freight_port_1798489502579.jpg"
                  alt="International intermodal freight terminal and customs inspection lane"
                  referrerPolicy="no-referrer"
                  onError={() => setPortImgError(true)}
                  className="w-full h-72 object-cover"
                />
              ) : (
                <div className="w-full h-72 bg-slate-800 flex items-center justify-center text-slate-200 text-sm">
                  Cross-Border Customs Terminal
                </div>
              )}
              <div className="p-6">
                <h3 className="text-sm font-semibold text-slate-900">
                  Zero-Surprise Border Clearance
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  When a sender leaves shipping or import duties unpaid, receivers receive an instant
                  SMS and email payment link to clear customs in EUR, GBP, USD, JPY, or local
                  currency before final-mile arrival.
                </p>
              </div>
            </div>

            {/* Attributable Testimonials */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-start gap-4">
                <img
                  src="/src/assets/images/avatar_dispatcher_ops_1798489500945.jpg"
                  alt="Hannah Lindqvist, Head of European Dispatch"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-200"
                />
                <div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    “Switching border duty settlement to receiver-side checkout cut our Munich
                    customs hold duration from 36 hours to under 20 minutes.”
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Hannah Lindqvist · Head of European Dispatch, NordLogix GmbH
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-4 flex items-start gap-4">
                <img
                  src="/src/assets/images/avatar_driver_lead_1798489500617.jpg"
                  alt="David Mercer, Senior Fleet Courier"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-200"
                />
                <div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    “Offline POD capture means basement loading docks never block our route—the
                    signature and photo sync the moment the van exits the garage.”
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    David Mercer · Lead Route Courier, Meridian EV Fleet
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-900">Meridian Freight</div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onNavigate('/track')} className="hover:text-slate-900">
              Track Shipment
            </button>
            <button type="button" onClick={() => onNavigate('/quote')} className="hover:text-slate-900">
              Duty Calculator
            </button>
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-slate-900">
              Operations Login
            </button>
          </div>
          <div>© 2026 Meridian Freight Logistics</div>
        </div>
      </footer>
    </main>
  );
}
