import React, { useMemo, useState } from 'react';
import { Bell, Download, Route, TrendingUp } from 'lucide-react';
import { FleetMap } from './FleetMap.tsx';
import { formatMoney } from '../lib/customs.ts';
import type { RouteOptimizationResult } from '../lib/routing.ts';
import type {
  DriverUnit,
  GeoPoint,
  InvoiceRecord,
  NotificationItem,
  ShipmentRecord,
} from '../lib/types.ts';

interface AdminViewProps {
  depot: GeoPoint;
  drivers: DriverUnit[];
  shipments: ShipmentRecord[];
  invoices: InvoiceRecord[];
  notifications: NotificationItem[];
  lastOptimization: RouteOptimizationResult | null;
  optimizing: boolean;
  onOptimizeRoutes: () => Promise<void>;
}

export function AdminView({
  depot,
  drivers,
  shipments,
  invoices,
  notifications,
  lastOptimization,
  optimizing,
  onOptimizeRoutes,
}: AdminViewProps) {
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'paid' | 'unpaid'>('all');

  const analytics = useMemo(() => {
    const total = shipments.length || 1;
    const delivered = shipments.filter((s) => s.status === 'delivered').length;
    const cleared = shipments.filter((s) => s.paymentStatus === 'paid').length;
    const totalBilledUsdEq = invoices.reduce((acc, inv) => acc + inv.totalAmount, 0);
    return {
      totalShipments: shipments.length,
      deliveredCount: delivered,
      clearanceRatePct: Math.round((cleared / total) * 100),
      activeVehicles: drivers.filter((d) => d.status === 'active').length,
      totalBilled: Math.round(totalBilledUsdEq * 100) / 100,
    };
  }, [shipments, invoices, drivers]);

  const filteredInvoices = useMemo(() => {
    if (invoiceFilter === 'all') return invoices;
    return invoices.filter((inv) => inv.status === invoiceFilter);
  }, [invoices, invoiceFilter]);

  const downloadCsv = () => {
    const header = 'InvoiceNumber,TrackingCode,Currency,Subtotal,VAT,Duty,Total,Status,Method\n';
    const rows = filteredInvoices
      .map(
        (i) =>
          `${i.invoiceNumber},${i.trackingCode},${i.currency},${i.subtotal},${i.vatAmount},${i.dutyAmount},${i.totalAmount},${i.status},${i.paymentMethod}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'meridian-freight-invoices.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const corridorMetrics = useMemo(() => {
    const grouped: Record<string, number> = {};
    shipments.forEach((s) => {
      grouped[s.destCountry] = (grouped[s.destCountry] ?? 0) + 1;
    });
    return Object.entries(grouped);
  }, [shipments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Dispatcher Command & Fleet Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time 2-opt route solver, multi-currency billing ledger, and SMS/email dispatch log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onOptimizeRoutes()}
          disabled={optimizing}
          className="px-4 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Route className="w-4 h-4" aria-hidden="true" />
          {optimizing ? 'Optimizing Stop Sequence...' : 'Optimize Routes (2-Opt)'}
        </button>
      </div>

      {lastOptimization && (
        <div
          role="status"
          className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-sm text-blue-950"
        >
          <div>
            <span className="font-semibold">Route Optimization Applied:</span>{' '}
            <span className="font-[var(--font-mono)] tabular-nums">
              {lastOptimization.originalDistanceKm} km → {lastOptimization.optimizedDistanceKm} km
            </span>
          </div>
          <div className="text-xs font-[var(--font-mono)] tabular-nums text-blue-800">
            Saved {lastOptimization.distanceSavedKm} km ({lastOptimization.efficiencyGainPct}%) ·{' '}
            {lastOptimization.estimatedMinutesSaved} min · {lastOptimization.co2SavedKg} kg CO2
          </div>
        </div>
      )}

      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Shipments</div>
          <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums mt-1">
            {analytics.totalShipments}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Border Tax Clearance Rate</div>
          <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums mt-1">
            {analytics.clearanceRatePct}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Fleet Vehicles</div>
          <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums mt-1">
            {analytics.activeVehicles}/{drivers.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Delivered with Digital POD</div>
          <div className="text-2xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums mt-1">
            {analytics.deliveredCount}
          </div>
        </div>
      </div>

      {/* Live Fleet Map + Corridor Volume Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <FleetMap depot={depot} drivers={drivers} shipments={shipments} showOptimizedPath />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <TrendingUp className="w-4 h-4 text-blue-700" aria-hidden="true" />
            Destination Corridor Volume
          </div>
          <div className="space-y-3">
            {corridorMetrics.map(([country, count]) => {
              const pct = Math.round((count / Math.max(1, shipments.length)) * 100);
              return (
                <div key={country} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{country} Corridor</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-slate-900">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Automated Invoicing Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Automated Invoicing & Customs Ledger
            </h3>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'paid', 'unpaid'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInvoiceFilter(f)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    invoiceFilter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={downloadCsv}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-medium">Invoice #</th>
                <th className="py-3 px-4 font-medium">Tracking</th>
                <th className="py-3 px-4 font-medium">Payer</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">VAT</th>
                <th className="py-3 px-4 font-medium text-right">Duty</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-[var(--font-mono)] text-slate-900 font-medium">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3 px-4 font-[var(--font-mono)] text-slate-600">
                    {inv.trackingCode}
                  </td>
                  <td className="py-3 px-4 text-slate-700 capitalize">{inv.payerType}</td>
                  <td className="py-3 px-4 text-slate-600">{inv.paymentMethod.replace(/_/g, ' ')}</td>
                  <td className="py-3 px-4 font-semibold">
                    <span className={inv.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-[var(--font-mono)] tabular-nums">
                    {formatMoney(inv.vatAmount, inv.currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-[var(--font-mono)] tabular-nums">
                    {formatMoney(inv.dutyAmount, inv.currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-[var(--font-mono)] tabular-nums font-semibold text-slate-900">
                    {formatMoney(inv.totalAmount, inv.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SMS / Email / Push Dispatch Audit */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Bell className="w-4 h-4 text-blue-700" aria-hidden="true" />
          Automated SMS, Email & Push Dispatch Log
        </div>
        <div className="divide-y divide-slate-100">
          {notifications.slice(0, 8).map((n) => (
            <div key={n.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900">{n.title}</span>{' '}
                <span className="text-slate-500">
                  · {n.channel.toUpperCase()} · {n.recipientLabel}
                </span>
                <p className="text-slate-600 mt-0.5">{n.message}</p>
              </div>
              <span className="font-[var(--font-mono)] text-slate-400 tabular-nums">
                {new Date(n.createdAt).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
