import React, { useState } from 'react';
import { CheckCircle2, FileSignature, FileText } from 'lucide-react';
import { ChatThreadPanel } from './ChatThreadPanel.tsx';
import { PaymentCheckoutPanel } from './PaymentCheckoutPanel.tsx';
import { SignaturePadModal } from './SignaturePadModal.tsx';
import { formatMoney } from '../lib/customs.ts';
import type {
  InvoiceRecord,
  PaymentMethod,
  ShipmentMessage,
  ShipmentRecord,
} from '../lib/types.ts';

interface PortalViewProps {
  shipments: ShipmentRecord[];
  invoices: InvoiceRecord[];
  messagesByShipment: Record<string, ShipmentMessage[]>;
  onSendMessage: (shipmentId: string, body: string) => Promise<void>;
  onSettlePayment: (trackingCode: string, method: Exclude<PaymentMethod, 'unpaid'>) => Promise<void>;
  onSubmitPod: (
    shipmentId: string,
    payload: { signerName: string; signatureDataUrl: string; photoDataUrl?: string; notes?: string },
  ) => Promise<void>;
}

export function PortalView({
  shipments,
  invoices,
  messagesByShipment,
  onSendMessage,
  onSettlePayment,
  onSubmitPod,
}: PortalViewProps) {
  const [selectedId, setSelectedId] = useState<string>(shipments[0]?.id ?? '');
  const [podTarget, setPodTarget] = useState<ShipmentRecord | null>(null);
  const [paying, setPaying] = useState(false);

  const selected = shipments.find((s) => s.id === selectedId) ?? shipments[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Customer & Receiver Portal</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track assigned deliveries, pay border duties, chat with couriers, and sign digitally.
          </p>
        </div>
      </div>

      {shipments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          No active shipments assigned to your account yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Shipment List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Your Shipments ({shipments.length})
            </div>
            <div className="divide-y divide-slate-100">
              {shipments.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full px-4 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                    selected?.id === s.id ? 'bg-blue-50/70' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-[var(--font-mono)] text-xs font-semibold text-slate-900">
                      {s.trackingCode}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        s.status === 'delivered'
                          ? 'text-emerald-700'
                          : s.paymentStatus !== 'paid'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {s.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-800 mt-1">
                    {s.originCity} → {s.destCity}, {s.destCountry}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Driver: {s.driverName} ·{' '}
                    {s.totalDue > 0
                      ? `Due: ${formatMoney(s.totalDue, s.currency)}`
                      : 'Settled'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Detail + Chat + Receiver Sign/Pay */}
          {selected && (
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-[var(--font-mono)] text-xs text-slate-500">
                    {selected.trackingCode} · Receiver: {selected.receiverName}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {selected.destCity}, {selected.destCountry}
                  </h3>
                </div>
                {selected.status !== 'delivered' ? (
                  <button
                    type="button"
                    onClick={() => setPodTarget(selected)}
                    className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <FileSignature className="w-4 h-4" aria-hidden="true" />
                    Sign for Package
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Signed & Delivered
                  </span>
                )}
              </div>

              {selected.paymentStatus !== 'paid' && selected.totalDue > 0 && (
                <PaymentCheckoutPanel
                  title="Settle Outstanding Shipping / Border Duty"
                  amount={selected.totalDue}
                  currency={selected.currency}
                  breakdownRows={[
                    ...(selected.shippingPaidBy === 'receiver'
                      ? [{ label: 'Freight Shipping', value: selected.shippingFee }]
                      : []),
                    { label: 'Destination VAT', value: selected.vatAmount },
                    { label: 'Import Duty', value: selected.dutyAmount },
                  ]}
                  onConfirmPayment={async (method) => {
                    setPaying(true);
                    try {
                      await onSettlePayment(selected.trackingCode, method);
                    } finally {
                      setPaying(false);
                    }
                  }}
                  submitting={paying}
                />
              )}

              <ChatThreadPanel
                trackingCode={selected.trackingCode}
                messages={messagesByShipment[selected.id] ?? []}
                onSendMessage={(body) => onSendMessage(selected.id, body)}
              />

              {/* Invoices table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  Billing & Customs Invoices
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Invoice</th>
                        <th className="py-2.5 px-4 font-medium">Tracking</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-[var(--font-mono)] text-slate-900">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-4 font-[var(--font-mono)] text-slate-600">
                            {inv.trackingCode}
                          </td>
                          <td className="py-2.5 px-4 font-medium">
                            <span
                              className={
                                inv.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-[var(--font-mono)] tabular-nums text-slate-900">
                            {formatMoney(inv.totalAmount, inv.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {podTarget && (
        <SignaturePadModal
          shipment={podTarget}
          onClose={() => setPodTarget(null)}
          onSubmit={(payload) => onSubmitPod(podTarget.id, payload)}
        />
      )}
    </div>
  );
}
