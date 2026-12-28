import React, { useCallback, useEffect, useState } from 'react';
import { Bell, LayoutDashboard, ShieldAlert, Truck, User } from 'lucide-react';
import { AdminView } from '../components/AdminView.tsx';
import { DriverView } from '../components/DriverView.tsx';
import { PortalView } from '../components/PortalView.tsx';
import type { AppRoute } from '../components/TopBar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { enqueueOfflineMutation, removeSyncedMutation } from '../lib/offlineQueue.ts';
import type { RouteOptimizationResult } from '../lib/routing.ts';
import { HUB_DEPOT } from '../lib/seedData.ts';
import type {
  DriverUnit,
  GeoPoint,
  InvoiceRecord,
  NotificationItem,
  OfflineMutation,
  PaymentMethod,
  ShipmentMessage,
  ShipmentRecord,
  ShipmentStatus,
} from '../lib/types.ts';
import { LoginPage } from './LoginPage.tsx';

interface SecureWorkspaceProps {
  activeRoute: '/portal' | '/driver' | '/admin';
  onNavigate: (route: AppRoute) => void;
}

const OFFLINE_STORAGE_KEY = 'meridian_offline_mutations_v1';

export function SecureWorkspace({ activeRoute, onNavigate }: SecureWorkspaceProps) {
  const { authReady, user, idToken, role } = useAuth();
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [drivers, setDrivers] = useState<DriverUnit[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [messagesByShipment, setMessagesByShipment] = useState<Record<string, ShipmentMessage[]>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [depot, setDepot] = useState<GeoPoint>(HUB_DEPOT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [lastOptimization, setLastOptimization] = useState<RouteOptimizationResult | null>(null);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState<OfflineMutation[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineMutation[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineQueue]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!idToken) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/secure/workspace', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) {
        const errData = (await resp.json()) as { error?: string };
        setError(errData.error || 'Unable to load secure workspace.');
        return;
      }
      const data = (await resp.json()) as {
        shipments: ShipmentRecord[];
        drivers: DriverUnit[];
        invoices: InvoiceRecord[];
        messages: Record<string, ShipmentMessage[]>;
        notifications: NotificationItem[];
        depot: GeoPoint;
      };
      setShipments(data.shipments);
      setDrivers(data.drivers);
      setInvoices(data.invoices);
      setMessagesByShipment(data.messages);
      setNotifications(data.notifications);
      setDepot(data.depot);
    } catch {
      setError('Network error while loading secure workspace.');
    } finally {
      setLoading(false);
    }
  }, [idToken]);

  useEffect(() => {
    if (user && idToken) {
      void loadWorkspace();
    }
  }, [user, idToken, loadWorkspace]);

  // WebSocket live telemetry, chat, and push notifications
  useEffect(() => {
    if (!user) return;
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
            shipmentId?: string;
            message?: ShipmentMessage;
            notification?: NotificationItem;
            optimization?: RouteOptimizationResult;
          };
        };

        if (parsed.event === 'drivers:telemetry' && parsed.payload.drivers) {
          setDrivers(parsed.payload.drivers);
        }
        if (parsed.event === 'shipment:updated' && parsed.payload.shipment) {
          const updated = parsed.payload.shipment;
          setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        }
        if (parsed.event === 'routes:optimized' && parsed.payload.shipments) {
          setShipments(parsed.payload.shipments);
          if (parsed.payload.optimization) setLastOptimization(parsed.payload.optimization);
        }
        if (parsed.event === 'chat:message' && parsed.payload.shipmentId && parsed.payload.message) {
          const sid = parsed.payload.shipmentId;
          const msg = parsed.payload.message;
          setMessagesByShipment((prev) => {
            const list = prev[sid] ?? [];
            if (list.some((m) => m.id === msg.id)) return prev;
            return { ...prev, [sid]: [...list, msg] };
          });
        }
        if (parsed.payload.notification) {
          const notif = parsed.payload.notification;
          setNotifications((prev) =>
            prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev],
          );
          setLiveToast(`${notif.title} — ${notif.message}`);
        }
      } catch {
        // ignore invalid frames
      }
    };
    return () => ws.close();
  }, [user]);

  const flushOfflineQueue = useCallback(async () => {
    if (!idToken || isOffline || offlineQueue.length === 0) return;
    let remaining = [...offlineQueue];

    for (const mut of offlineQueue) {
      try {
        if (mut.type === 'status_update') {
          const res = await fetch(`/api/secure/shipments/${mut.shipmentId}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ ...mut.payload, clientMutationId: mut.clientMutationId }),
          });
          if (res.ok) remaining = removeSyncedMutation(remaining, mut.clientMutationId);
        } else if (mut.type === 'pod_submit') {
          const res = await fetch(`/api/secure/shipments/${mut.shipmentId}/pod`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ ...mut.payload, clientMutationId: mut.clientMutationId }),
          });
          if (res.ok) remaining = removeSyncedMutation(remaining, mut.clientMutationId);
        } else if (mut.type === 'chat_message') {
          const res = await fetch(`/api/secure/shipments/${mut.shipmentId}/messages`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ ...mut.payload, clientMutationId: mut.clientMutationId }),
          });
          if (res.ok) remaining = removeSyncedMutation(remaining, mut.clientMutationId);
        }
      } catch {
        break;
      }
    }

    setOfflineQueue(remaining);
    if (remaining.length < offlineQueue.length) {
      setLiveToast('Offline field updates synchronized cleanly.');
      await loadWorkspace();
    }
  }, [idToken, isOffline, offlineQueue, loadWorkspace]);

  useEffect(() => {
    if (!isOffline && offlineQueue.length > 0 && idToken) {
      void flushOfflineQueue();
    }
  }, [isOffline, offlineQueue.length, idToken, flushOfflineQueue]);

  if (!authReady) {
    return (
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
          Verifying secure session...
        </div>
      </main>
    );
  }

  // Strict auth gate: unauthenticated users are directed to sign in
  if (!user) {
    const areaLabel =
      activeRoute === '/admin'
        ? 'Admin & Dispatcher Command'
        : activeRoute === '/driver'
          ? 'Driver Field Console'
          : 'Customer & Receiver Portal';
    return <LoginPage onNavigate={onNavigate} requestedArea={areaLabel} />;
  }

  // Strict RBAC gate for Admin Command
  if (activeRoute === '/admin' && role !== 'admin') {
    return (
      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="inline-flex items-center gap-2 text-red-700 text-sm font-semibold">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            403 · Administrator Privileges Required
          </div>
          <p className="text-sm text-slate-600">
            Your signed-in account ({user.email}) has the <span className="font-semibold">{role}</span> role.
            Fleet route optimization and billing administration require an Administrator account.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/portal')}
            className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
          >
            Return to Customer Portal
          </button>
        </div>
      </main>
    );
  }

  const handleSendMessage = async (shipmentId: string, body: string) => {
    const clientMutationId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (isOffline) {
      setOfflineQueue((q) =>
        enqueueOfflineMutation(q, {
          clientMutationId,
          type: 'chat_message',
          shipmentId,
          payload: { body },
          createdAt: new Date().toISOString(),
        }),
      );
      return;
    }

    const res = await fetch(`/api/secure/shipments/${shipmentId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ body, clientMutationId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { message: ShipmentMessage };
      setMessagesByShipment((prev) => {
        const list = prev[shipmentId] ?? [];
        if (list.some((m) => m.id === data.message.id)) return prev;
        return { ...prev, [shipmentId]: [...list, data.message] };
      });
    }
  };

  const handleUpdateStatus = async (shipmentId: string, status: ShipmentStatus) => {
    const clientMutationId = `st-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (isOffline) {
      setOfflineQueue((q) =>
        enqueueOfflineMutation(q, {
          clientMutationId,
          type: 'status_update',
          shipmentId,
          payload: { status },
          createdAt: new Date().toISOString(),
        }),
      );
      setShipments((prev) => prev.map((s) => (s.id === shipmentId ? { ...s, status } : s)));
      return;
    }

    const res = await fetch(`/api/secure/shipments/${shipmentId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ status, clientMutationId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { shipment: ShipmentRecord };
      setShipments((prev) => prev.map((s) => (s.id === shipmentId ? data.shipment : s)));
    }
  };

  const handleSubmitPod = async (
    shipmentId: string,
    payload: { signerName: string; signatureDataUrl: string; photoDataUrl?: string; notes?: string },
  ) => {
    const clientMutationId = `pod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (isOffline) {
      setOfflineQueue((q) =>
        enqueueOfflineMutation(q, {
          clientMutationId,
          type: 'pod_submit',
          shipmentId,
          payload,
          createdAt: new Date().toISOString(),
        }),
      );
      setShipments((prev) =>
        prev.map((s) => (s.id === shipmentId ? { ...s, status: 'delivered' } : s)),
      );
      return;
    }

    const res = await fetch(`/api/secure/shipments/${shipmentId}/pod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ ...payload, clientMutationId }),
    });
    if (!res.ok) {
      const errData = (await res.json()) as { error?: string };
      throw new Error(errData.error || 'Failed to submit proof of delivery.');
    }
    const data = (await res.json()) as { shipment: ShipmentRecord };
    setShipments((prev) => prev.map((s) => (s.id === shipmentId ? data.shipment : s)));
  };

  const handleSettlePayment = async (
    trackingCode: string,
    method: Exclude<PaymentMethod, 'unpaid'>,
  ) => {
    const res = await fetch(`/api/public/track/${encodeURIComponent(trackingCode)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentMethod: method }),
    });
    if (res.ok) {
      await loadWorkspace();
    }
  };

  const handleOptimizeRoutes = async () => {
    if (!idToken) return;
    setOptimizing(true);
    try {
      const res = await fetch('/api/secure/admin/optimize-routes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          optimization: RouteOptimizationResult;
          shipments: ShipmentRecord[];
        };
        setLastOptimization(data.optimization);
        setShipments(data.shipments);
      }
    } finally {
      setOptimizing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Workspace Sidebar (240px equivalent on desktop) */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="px-2 pb-3 border-b border-slate-100">
            <div className="text-xs text-slate-500">Signed in as</div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {user.displayName || user.email}
            </div>
            <div className="text-xs text-blue-700 font-medium capitalize mt-0.5">{role} access</div>
          </div>

          <nav aria-label="Workspace Sections" className="space-y-1">
            <button
              type="button"
              onClick={() => onNavigate('/portal')}
              className={`w-full px-3 py-2.5 text-sm font-medium rounded-lg flex items-center gap-2.5 transition-colors ${
                activeRoute === '/portal'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <User className="w-4 h-4" aria-hidden="true" />
              Customer Portal
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/driver')}
              className={`w-full px-3 py-2.5 text-sm font-medium rounded-lg flex items-center gap-2.5 transition-colors ${
                activeRoute === '/driver'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Truck className="w-4 h-4" aria-hidden="true" />
              Driver Console
            </button>

            {role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className={`w-full px-3 py-2.5 text-sm font-medium rounded-lg flex items-center gap-2.5 transition-colors ${
                  activeRoute === '/admin'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                Admin Command
              </button>
            )}
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <div className="lg:col-span-9 space-y-6">
          {liveToast && (
            <div
              role="status"
              className="bg-slate-900 text-white px-4 py-3 rounded-xl text-xs flex items-center justify-between gap-4"
            >
              <span className="inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                {liveToast}
              </span>
              <button
                type="button"
                onClick={() => setLiveToast(null)}
                className="text-slate-300 hover:text-white font-medium"
              >
                Dismiss
              </button>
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

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading workspace telemetry...
            </div>
          ) : activeRoute === '/admin' ? (
            <AdminView
              depot={depot}
              drivers={drivers}
              shipments={shipments}
              invoices={invoices}
              notifications={notifications}
              lastOptimization={lastOptimization}
              optimizing={optimizing}
              onOptimizeRoutes={handleOptimizeRoutes}
            />
          ) : activeRoute === '/driver' ? (
            <DriverView
              shipments={shipments}
              messagesByShipment={messagesByShipment}
              isOffline={isOffline}
              pendingOfflineCount={offlineQueue.length}
              onToggleOffline={() => setIsOffline((v) => !v)}
              onFlushOfflineQueue={flushOfflineQueue}
              onUpdateStatus={handleUpdateStatus}
              onSendMessage={handleSendMessage}
              onSubmitPod={handleSubmitPod}
            />
          ) : (
            <PortalView
              shipments={shipments}
              invoices={invoices}
              messagesByShipment={messagesByShipment}
              onSendMessage={handleSendMessage}
              onSettlePayment={handleSettlePayment}
              onSubmitPod={handleSubmitPod}
            />
          )}
        </div>
      </div>
    </div>
  );
}
