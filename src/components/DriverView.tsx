import React, { useState } from 'react';
import { Camera, CheckCircle2, CloudOff, RefreshCw, Truck, Wifi } from 'lucide-react';
import { ChatThreadPanel } from './ChatThreadPanel.tsx';
import { SignaturePadModal } from './SignaturePadModal.tsx';
import type { ShipmentMessage, ShipmentRecord, ShipmentStatus } from '../lib/types.ts';

interface DriverViewProps {
  shipments: ShipmentRecord[];
  messagesByShipment: Record<string, ShipmentMessage[]>;
  isOffline: boolean;
  pendingOfflineCount: number;
  onToggleOffline: () => void;
  onFlushOfflineQueue: () => Promise<void>;
  onUpdateStatus: (shipmentId: string, status: ShipmentStatus) => Promise<void>;
  onSendMessage: (shipmentId: string, body: string) => Promise<void>;
  onSubmitPod: (
    shipmentId: string,
    payload: { signerName: string; signatureDataUrl: string; photoDataUrl?: string; notes?: string },
  ) => Promise<void>;
}

export function DriverView({
  shipments,
  messagesByShipment,
  isOffline,
  pendingOfflineCount,
  onToggleOffline,
  onFlushOfflineQueue,
  onUpdateStatus,
  onSendMessage,
  onSubmitPod,
}: DriverViewProps) {
  const ordered = [...shipments].sort((a, b) => a.routeStopOrder - b.routeStopOrder);
  const [selectedId, setSelectedId] = useState<string>(ordered[0]?.id ?? '');
  const [podTarget, setPodTarget] = useState<ShipmentRecord | null>(null);

  const selected = ordered.find((s) => s.id === selectedId) ?? ordered[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Driver Field Console</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Optimized delivery sequence, offline field queueing, and digital POD capture.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {pendingOfflineCount > 0 && (
            <button
              type="button"
              onClick={() => void onFlushOfflineQueue()}
              disabled={isOffline}
              className="px-3.5 py-2 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Sync {pendingOfflineCount} Queued Update{pendingOfflineCount > 1 ? 's' : ''}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleOffline}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
              isOffline
                ? 'bg-amber-600 border-amber-700 text-white'
                : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
            }`}
          >
            {isOffline ? (
              <>
                <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
                Offline Mode Active (Go Online)
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                Online · Simulate Offline
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Assigned Route Stops ({ordered.length})
          </div>
          <div className="divide-y divide-slate-100">
            {ordered.map((s, index) => (
              <div
                key={s.id}
                className={`p-4 flex items-center justify-between gap-4 ${
                  selected?.id === s.id ? 'bg-blue-50/70' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-[var(--font-mono)] font-bold text-slate-900">
                      {s.status === 'delivered' ? 'DONE' : `STOP #${s.routeStopOrder || index + 1}`}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-[var(--font-mono)] text-slate-600">{s.trackingCode}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                    {s.destCity}, {s.destCountry} — {s.receiverName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Status: {s.status.replace(/_/g, ' ')}
                    {s.totalDue > 0 ? ' · Receiver duty balance pending' : ''}
                  </div>
                </button>

                {s.status !== 'delivered' ? (
                  <button
                    type="button"
                    onClick={() => setPodTarget(s)}
                    className="px-3 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    Capture POD
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Delivered
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {selected && (
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-[var(--font-mono)] text-xs text-slate-500">
                    {selected.trackingCode}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {selected.destCity}, {selected.destCountry}
                  </h3>
                </div>
                <Truck className="w-5 h-5 text-blue-700" aria-hidden="true" />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">
                  Advance Delivery Status (triggers automated SMS/Push)
                </span>
                <div className="flex flex-wrap gap-2">
                  {(['in_transit', 'border_hold', 'out_for_delivery'] as ShipmentStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={selected.status === 'delivered'}
                        onClick={() => void onUpdateStatus(selected.id, st)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          selected.status === st
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        } disabled:opacity-40`}
                      >
                        {st.replace(/_/g, ' ')}
                      </button>
                    ),
                  )}
                </div>
              </div>
            </div>

            <ChatThreadPanel
              trackingCode={selected.trackingCode}
              messages={messagesByShipment[selected.id] ?? []}
              onSendMessage={(body) => onSendMessage(selected.id, body)}
              isOffline={isOffline}
            />
          </div>
        )}
      </div>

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
