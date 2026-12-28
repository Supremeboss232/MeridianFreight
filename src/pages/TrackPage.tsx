import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FileText,
  Mail,
  MessageSquare,
  Search,
  Truck,
} from 'lucide-react';
import { FleetMap } from '../components/FleetMap.tsx';
import { PaymentCheckoutPanel } from '../components/PaymentCheckoutPanel.tsx';
import { formatMoney } from '../lib/customs.ts';
import { HUB_DEPOT } from '../lib/seedData.ts';
import type {
  DriverUnit,
  InvoiceRecord,
  PaymentMethod,
  ShipmentRecord,
} from '../lib/types.ts';

interface TrackPageProps {
  initialTrackingCode?: string;
}

export function TrackPage({ initialTrackingCode = 'MF-8841-DE' }: TrackPageProps) {
  const [queryCode, setQueryCode] = useState(initialTrackingCode);
  const [shipment, setShipment] = useState<ShipmentRecord | null>(null);
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [drivers, setDrivers] = useState<DriverUnit[]>([]);
  const [allShipments, setAllShipments] = useState<ShipmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const loadFleetAndShipment = async (code: string) => {
    setLoading(true);
    setError(null);
    setStatusFeedback(null);
    try {
      const [fleetRes, trackRes] = await Promise.all([
        fetch('/api/public/fleet-overview'),
        fetch(`/api/public/track/${encodeURIComponent(code.trim().toUpperCase())}`),
      ]);

      if (fleetRes.ok) {
        const fleetData = (await fleetRes.json()) as {
          drivers: DriverUnit[];
          shipments: ShipmentRecord[];
        };
        setDrivers(fleetData.drivers);
        setAllShipments(fleetData.shipments);
      }

      if (!trackRes.ok) {
        const errPayload = (await trackRes.json()) as { error?: string };
        setShipment(null);
        setInvoice(null);
        setError(errPayload.error || 'Shipment not found.');
      } else {
        const trackData = (await trackRes.json()) as {
          shipment: ShipmentRecord;
          invoice: InvoiceRecord | null;
        };
        setShipment(trackData.shipment);
        setInvoice(trackData.invoice);
      }
    } catch {
      setError('Unable to reach tracking service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setQueryCode(initialTrackingCode);
    void loadFleetAndShipment(initialTrackingCode);
  }, [initialTrackingCode]);

  // Real-time WebSocket subscription for live driver coordinates & shipment status updates
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as {
          event: string;
          payload: {
            drivers?: DriverUnit[];
            shipments?: ShipmentRecord[];
            shipment?: ShipmentRecord;
          };
        };
        if (parsed.event === 'drivers:telemetry' && parsed.payload.drivers) {
          setDrivers(parsed.payload.drivers);
        }
        if (parsed.event === 'fleet:init') {
          if (parsed.payload.drivers) setDrivers(parsed.payload.drivers);
          if (parsed.payload.shipments) setAllShipments(parsed.payload.shipments);
        }
        if (parsed.event === 'shipment:updated' && parsed.payload.shipment) {
          const updated = parsed.payload.shipment;
          setAllShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          setShipment((curr) => (curr && curr.id === updated.id ? updated : curr));
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryCode.trim()) return;
    void loadFleetAndShipment(queryCode);
  };

  const handleReceiverPay = async (method: Exclude<PaymentMethod, 'unpaid'>) => {
    if (!shipment) return;
    setPaying(true);
    setStatusFeedback(null);
    try {
      const resp = await fetch(
        `/api/public/track/${encodeURIComponent(shipment.trackingCode)}/pay`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentMethod: method }),
        },
      );
      const data = (await resp.json()) as {
        shipment?: ShipmentRecord;
        invoice?: InvoiceRecord;
        error?: string;
      };
      if (!resp.ok) {
        setError(data.error || 'Payment authorization failed.');
        return;
      }
      if (data.shipment) setShipment(data.shipment);
      if (data.invoice) setInvoice(data.invoice);
      setStatusFeedback(
        'Payment confirmed. Customs clearance released and invoice marked paid.',
      );
    } finally {
      setPaying(false);
    }
  };

  const toggleAlertPref = async (field: 'smsEnabled' | 'emailEnabled') => {
    if (!shipment) return;
    const nextSms = field === 'smsEnabled' ? !shipment.smsEnabled : shipment.smsEnabled;
    const nextEmail = field === 'emailEnabled' ? !shipment.emailEnabled : shipment.emailEnabled;
    const resp = await fetch(
      `/api/public/track/${encodeURIComponent(shipment.trackingCode)}/notifications`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smsEnabled: nextSms, emailEnabled: nextEmail }),
      },
    );
    if (resp.ok) {
      const data = (await resp.json()) as { shipment: ShipmentRecord };
      setShipment(data.shipment);
      setStatusFeedback(
        `Notification preferences saved (${nextSms ? 'SMS On' : 'SMS Off'} · ${
          nextEmail ? 'Email On' : 'Email Off'
        }).`,
      );
    }
  };

  const steps: Array<{ key: ShipmentRecord['status']; label: string }> = [
    { key: 'pending', label: 'Booked' },
    { key: 'in_transit', label: 'In Transit' },
    { key: 'border_hold', label: 'Customs Border' },
    { key: 'out_for_delivery', label: 'Out for Delivery' },
    { key: 'delivered', label: 'Delivered' },
  ];

  const activeStepIndex = shipment
    ? Math.max(
        0,
        steps.findIndex((st) => st.key === shipment.status),
      )
    : 0;

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
            Live Shipment Tracking & Border Clearance
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect live GPS fleet progress, manage SMS/email alerts, or settle unpaid shipping and
            import duties.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 w-full md:w-auto">
          <label htmlFor="track-lookup" className="sr-only">
            Tracking Code
          </label>
          <div className="relative flex-1 md:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="track-lookup"
              type="text"
              value={queryCode}
              onChange={(e) => setQueryCode(e.target.value)}
              placeholder="MF-8841-DE"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-[var(--font-mono)]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Lookup
          </button>
        </form>
      </div>

      {/* Quick sample selector */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <span className="font-medium text-slate-700">Active Shipments:</span>
        {['MF-8841-DE', 'MF-9024-UK', 'MF-4410-US', 'MF-7192-JP', 'MF-3309-CA'].map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => {
              setQueryCode(code);
              void loadFleetAndShipment(code);
            }}
            className={`px-3 py-1 rounded-md font-[var(--font-mono)] border transition-colors ${
              shipment?.trackingCode === code
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {code}
          </button>
        ))}
      </div>

      {statusFeedback && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{statusFeedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl text-sm"
        >
          {error}
        </div>
      )}

      {loading && !shipment ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
          Loading shipment telemetry...
        </div>
      ) : shipment ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Map + Timeline + POD */}
          <div className="lg:col-span-8 space-y-6">
            <FleetMap
              depot={HUB_DEPOT}
              drivers={drivers}
              shipments={allShipments}
              selectedTrackingCode={shipment.trackingCode}
              onSelectShipment={(s) => {
                setQueryCode(s.trackingCode);
                void loadFleetAndShipment(s.trackingCode);
              }}
            />

            {/* Shipment Milestone Progression */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 font-[var(--font-mono)]">
                    {shipment.trackingCode} · {shipment.serviceTier.replace('_', ' ').toUpperCase()}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    {shipment.originCity}, {shipment.originCountry} → {shipment.destCity},{' '}
                    {shipment.destCountry}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Assigned Driver: {shipment.driverName} · Weight: {shipment.weightKg} kg · ETA:{' '}
                    <span className="font-[var(--font-mono)] tabular-nums">
                      {new Date(shipment.etaIso).toLocaleString()}
                    </span>
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">Current State</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    {shipment.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2 pt-2">
                {steps.map((st, idx) => {
                  const done = idx <= activeStepIndex;
                  return (
                    <div key={st.key} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full ${
                          done
                            ? shipment.status === 'border_hold' && idx === activeStepIndex
                              ? 'bg-amber-600'
                              : 'bg-blue-700'
                            : 'bg-slate-200'
                        }`}
                      />
                      <div
                        className={`text-xs font-medium ${
                          done ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {st.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Proof of Delivery Receipt if Delivered */}
            {shipment.pod && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">
                    Verified Proof of Delivery
                  </h3>
                  <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Signed {new Date(shipment.pod.capturedAt).toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
                    <div className="text-xs text-slate-500 mb-2">
                      Digital Signature · {shipment.pod.signerName}
                    </div>
                    <img
                      src={shipment.pod.signatureDataUrl}
                      alt={`Signature by ${shipment.pod.signerName}`}
                      className="h-20 w-full object-contain bg-white border border-slate-200 rounded"
                    />
                  </div>
                  {shipment.pod.photoDataUrl && (
                    <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
                      <div className="text-xs text-slate-500 mb-2">Delivery Photo Verification</div>
                      <img
                        src={shipment.pod.photoDataUrl}
                        alt="Proof of delivery parcel photo"
                        referrerPolicy="no-referrer"
                        className="h-20 w-full object-cover rounded border border-slate-200"
                      />
                    </div>
                  )}
                </div>
                {shipment.pod.notes && (
                  <p className="text-xs text-slate-600">Handover Note: {shipment.pod.notes}</p>
                )}
              </div>
            )}
          </div>

          {/* Right 4 cols: Customs/Shipping Settlement + Notifications + Invoice */}
          <div className="lg:col-span-4 space-y-6">
            {shipment.paymentStatus !== 'paid' && shipment.totalDue > 0 ? (
              <div className="space-y-4">
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs text-amber-950 space-y-1">
                    <div className="font-semibold">
                      {shipment.paymentStatus === 'shipping_due_receiver'
                        ? 'Receiver Shipping & Border Charges Due'
                        : 'Border VAT & Customs Duty Due from Receiver'}
                    </div>
                    <p className="text-amber-900">
                      {shipment.paymentStatus === 'shipping_due_receiver'
                        ? 'The sender elected receiver-pays shipping & border duties. Settle now to complete delivery.'
                        : 'Shipping was prepaid by the sender, but destination VAT & import duties remain unpaid.'}
                    </p>
                  </div>
                </div>

                <PaymentCheckoutPanel
                  title="Receiver Border & Freight Settlement"
                  amount={shipment.totalDue}
                  currency={shipment.currency}
                  breakdownRows={[
                    ...(shipment.shippingPaidBy === 'receiver'
                      ? [{ label: 'Unpaid Freight Shipping', value: shipment.shippingFee }]
                      : []),
                    {
                      label: `Destination VAT (${Math.round(shipment.vatRate * 100)}%)`,
                      value: shipment.vatAmount,
                    },
                    {
                      label: `Customs Import Duty (${(shipment.dutyRate * 100).toFixed(1)}%)`,
                      value: shipment.dutyAmount,
                    },
                  ]}
                  onConfirmPayment={handleReceiverPay}
                  submitting={paying}
                />
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  All Freight & Customs Charges Settled
                </div>
                <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex justify-between">
                    <span>Shipping ({shipment.shippingPaidBy})</span>
                    <span className="font-[var(--font-mono)] tabular-nums">
                      {formatMoney(shipment.shippingFee, shipment.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>VAT ({Math.round(shipment.vatRate * 100)}%)</span>
                    <span className="font-[var(--font-mono)] tabular-nums">
                      {formatMoney(shipment.vatAmount, shipment.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Customs Duty</span>
                    <span className="font-[var(--font-mono)] tabular-nums">
                      {formatMoney(shipment.dutyAmount, shipment.currency)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* SMS & Email Notification Preferences */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Automated Tracking Alerts
                </h3>
              </div>
              <div className="space-y-3 text-sm">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-slate-700">
                    <MessageSquare className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    SMS Border & Delivery Alerts
                  </span>
                  <input
                    type="checkbox"
                    checked={shipment.smsEnabled}
                    onChange={() => void toggleAlertPref('smsEnabled')}
                    className="w-4 h-4 accent-blue-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-slate-700">
                    <Mail className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    Email Invoice & Status Updates
                  </span>
                  <input
                    type="checkbox"
                    checked={shipment.emailEnabled}
                    onChange={() => void toggleAlertPref('emailEnabled')}
                    className="w-4 h-4 accent-blue-700"
                  />
                </label>
              </div>
            </div>

            {/* Automated Invoice Summary */}
            {invoice && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <FileText className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    {invoice.invoiceNumber}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      invoice.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {invoice.status === 'paid' ? 'Paid' : 'Unpaid'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Payer: {invoice.payerType === 'receiver' ? 'Receiver' : 'Sender'} · Currency:{' '}
                  {invoice.currency}
                </p>
                <div className="pt-2 border-t border-slate-100 flex justify-between text-sm font-semibold text-slate-900">
                  <span>Invoice Total</span>
                  <span className="font-[var(--font-mono)] tabular-nums">
                    {formatMoney(invoice.totalAmount, invoice.currency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
