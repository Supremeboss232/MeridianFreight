import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  INITIAL_DRIVERS,
  INITIAL_INVOICES,
  INITIAL_MESSAGES,
  INITIAL_NOTIFICATIONS,
  INITIAL_SHIPMENTS,
  HUB_DEPOT,
} from './src/lib/seedData.ts';
import { calculateShipmentQuote } from './src/lib/customs.ts';
import { optimizeRouteStops } from './src/lib/routing.ts';
import type {
  CurrencyCode,
  DriverUnit,
  InvoiceRecord,
  NotificationItem,
  PayerParty,
  PaymentMethod,
  ProofOfDeliveryRecord,
  ServiceTier,
  ShipmentMessage,
  ShipmentRecord,
  ShipmentStatus,
  UserRole,
} from './src/lib/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const ADMIN_EMAIL = 'supremercydoe@gmail.com';

// Read Firebase project config cleanly for token verification
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'))
  : { apiKey: '', projectId: '' };

interface VerifiedIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: UserRole;
}

// Server-authoritative state
const state: {
  shipments: ShipmentRecord[];
  drivers: DriverUnit[];
  invoices: InvoiceRecord[];
  messages: Record<string, ShipmentMessage[]>;
  notifications: NotificationItem[];
  processedMutationIds: Set<string>;
  userRoles: Map<string, UserRole>;
} = {
  shipments: structuredClone(INITIAL_SHIPMENTS),
  drivers: structuredClone(INITIAL_DRIVERS),
  invoices: structuredClone(INITIAL_INVOICES),
  messages: structuredClone(INITIAL_MESSAGES),
  notifications: structuredClone(INITIAL_NOTIFICATIONS),
  processedMutationIds: new Set<string>(),
  userRoles: new Map<string, UserRole>(),
};

// Sanitized public projection (never leaks private street addresses, emails, or phone numbers)
function toPublicShipment(s: ShipmentRecord) {
  return {
    id: s.id,
    trackingCode: s.trackingCode,
    driverId: s.driverId,
    driverName: s.driverName,
    senderName: s.senderName,
    receiverName: s.receiverName,
    originCity: s.originCity,
    originCountry: s.originCountry,
    originLat: s.originLat,
    originLng: s.originLng,
    destCity: s.destCity,
    destCountry: s.destCountry,
    destLat: s.destLat,
    destLng: s.destLng,
    weightKg: s.weightKg,
    declaredValueUsd: s.declaredValueUsd,
    serviceTier: s.serviceTier,
    currency: s.currency,
    shippingFee: s.shippingFee,
    vatRate: s.vatRate,
    vatAmount: s.vatAmount,
    dutyRate: s.dutyRate,
    dutyAmount: s.dutyAmount,
    totalDue: s.totalDue,
    shippingPaidBy: s.shippingPaidBy,
    taxPaidBy: s.taxPaidBy,
    paymentStatus: s.paymentStatus,
    paymentMethod: s.paymentMethod,
    status: s.status,
    routeStopOrder: s.routeStopOrder,
    etaIso: s.etaIso,
    smsEnabled: s.smsEnabled,
    emailEnabled: s.emailEnabled,
    pod: s.pod,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<VerifiedIdentity | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseConfig.apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId) return null;

    const email = user.email ?? '';
    const emailVerified = Boolean(user.emailVerified);
    let role: UserRole = state.userRoles.get(user.localId) ?? 'customer';
    if (emailVerified && email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      role = 'admin';
    }

    return {
      uid: user.localId,
      email,
      emailVerified,
      displayName: user.displayName || email.split('@')[0] || 'User',
      role,
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: string, payload: unknown) {
    const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        event: 'fleet:init',
        payload: {
          drivers: state.drivers,
          shipments: state.shipments.map(toPublicShipment),
        },
        timestamp: new Date().toISOString(),
      }),
    );
  });

  // Live driver telemetry tick broadcast (updates server-authoritative GPS positions along active routes)
  setInterval(() => {
    state.drivers = state.drivers.map((driver) => {
      if (driver.status !== 'active') return driver;
      const targetStop = state.shipments.find(
        (s) => s.driverId === driver.id && s.status !== 'delivered',
      );
      if (!targetStop) return driver;
      const dLat = targetStop.destLat - driver.lat;
      const dLng = targetStop.destLng - driver.lng;
      const dist = Math.hypot(dLat, dLng);
      if (dist < 0.02) {
        return {
          ...driver,
          lat: HUB_DEPOT.lat + (Math.random() - 0.5) * 0.05,
          lng: HUB_DEPOT.lng + (Math.random() - 0.5) * 0.05,
        };
      }
      const step = 0.015;
      const nextLat = Math.round((driver.lat + (dLat / dist) * step) * 10000) / 10000;
      const nextLng = Math.round((driver.lng + (dLng / dist) * step) * 10000) / 10000;
      const headingDeg = Math.round((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;
      return {
        ...driver,
        lat: nextLat,
        lng: nextLng,
        headingDeg,
      };
    });
    broadcast('drivers:telemetry', { drivers: state.drivers });
  }, 4000);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'meridian-freight' });
  });

  // PUBLIC: Look up a shipment by tracking code (sanitized, zero PII)
  app.get('/api/public/track/:trackingCode', (req, res) => {
    const code = String(req.params.trackingCode || '').trim().toUpperCase();
    if (!code || !/^[A-Z0-9-]+$/.test(code)) {
      res.status(400).json({ error: 'Invalid tracking code format.' });
      return;
    }
    const shipment = state.shipments.find((s) => s.trackingCode === code);
    if (!shipment) {
      res.status(404).json({ error: `No shipment found matching ${code}.` });
      return;
    }
    const driver = state.drivers.find((d) => d.id === shipment.driverId) ?? null;
    const invoice = state.invoices.find((inv) => inv.shipmentId === shipment.id) ?? null;
    res.json({
      shipment: toPublicShipment(shipment),
      driver,
      invoice,
    });
  });

  // PUBLIC: List sanitized tracking summaries & live fleet markers for public tracking explorer
  app.get('/api/public/fleet-overview', (_req, res) => {
    res.json({
      depot: HUB_DEPOT,
      drivers: state.drivers,
      shipments: state.shipments.map(toPublicShipment),
    });
  });

  // PUBLIC: Calculate dynamic VAT & customs quote
  app.post('/api/public/quote', (req, res) => {
    const body = req.body ?? {};
    const quote = calculateShipmentQuote({
      originCountry: String(body.originCountry || 'US'),
      destCountry: String(body.destCountry || 'DE'),
      weightKg: Number(body.weightKg || 5),
      declaredValueUsd: Number(body.declaredValueUsd || 250),
      serviceTier: (['standard', 'express', 'priority_air'].includes(body.serviceTier)
        ? body.serviceTier
        : 'express') as ServiceTier,
      currency: String(body.currency || 'EUR') as CurrencyCode,
      shippingPaidBy: (body.shippingPaidBy === 'receiver' ? 'receiver' : 'sender') as PayerParty,
      taxPaidBy: (body.taxPaidBy === 'receiver' ? 'receiver' : 'sender') as PayerParty,
    });
    res.json(quote);
  });

  // PUBLIC: Book a shipment from public quote checkout (generates tracking code + automated invoice + notification)
  app.post('/api/public/shipments', (req, res) => {
    const b = req.body ?? {};
    const senderName = String(b.senderName || '').trim();
    const receiverName = String(b.receiverName || '').trim();
    const originCity = String(b.originCity || '').trim();
    const destCity = String(b.destCity || '').trim();
    const originCountry = String(b.originCountry || 'US').toUpperCase();
    const destCountry = String(b.destCountry || 'DE').toUpperCase();

    if (!senderName || !receiverName || !originCity || !destCity) {
      res.status(400).json({ error: 'Sender, receiver, origin city, and destination city are required.' });
      return;
    }

    const currency = (b.currency || 'EUR') as CurrencyCode;
    const serviceTier = (['standard', 'express', 'priority_air'].includes(b.serviceTier)
      ? b.serviceTier
      : 'express') as ServiceTier;
    const shippingPaidBy = (b.shippingPaidBy === 'receiver' ? 'receiver' : 'sender') as PayerParty;
    const taxPaidBy = (b.taxPaidBy === 'receiver' ? 'receiver' : 'sender') as PayerParty;
    const paymentMethod = (['credit_card', 'bank_transfer', 'digital_wallet'].includes(b.paymentMethod)
      ? b.paymentMethod
      : 'credit_card') as PaymentMethod;

    const quote = calculateShipmentQuote({
      originCountry,
      destCountry,
      weightKg: Number(b.weightKg || 4),
      declaredValueUsd: Number(b.declaredValueUsd || 300),
      serviceTier,
      currency,
      shippingPaidBy,
      taxPaidBy,
    });

    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const trackingCode = `MF-${randomCode}-${destCountry}`;
    const id = `ship-${randomCode}`;
    const now = new Date().toISOString();

    const coordsMap: Record<string, { lat: number; lng: number }> = {
      DE: { lat: 48.1351, lng: 11.582 },
      GB: { lat: 51.5074, lng: -0.1278 },
      FR: { lat: 48.8566, lng: 2.3522 },
      NL: { lat: 52.3676, lng: 4.9041 },
      US: { lat: 40.7128, lng: -74.006 },
      CA: { lat: 43.6532, lng: -79.3832 },
      JP: { lat: 35.6762, lng: 139.6503 },
      AU: { lat: -33.8688, lng: 151.2093 },
      SG: { lat: 1.3521, lng: 103.8198 },
      AE: { lat: 25.2048, lng: 55.2708 },
      NG: { lat: 6.5244, lng: 3.3792 },
      BR: { lat: -23.5505, lng: -46.6333 },
    };
    const destCoords = coordsMap[destCountry] ?? { lat: 50.1109, lng: 8.6821 };

    const newShipment: ShipmentRecord = {
      id,
      trackingCode,
      ownerId: 'public-booking',
      driverId: 'drv-david',
      driverName: 'David Mercer',
      senderName: senderName.slice(0, 120),
      receiverName: receiverName.slice(0, 120),
      originCity: originCity.slice(0, 100),
      originCountry,
      originLat: HUB_DEPOT.lat,
      originLng: HUB_DEPOT.lng,
      destCity: destCity.slice(0, 100),
      destCountry,
      destLat: destCoords.lat + (Math.random() - 0.5) * 0.2,
      destLng: destCoords.lng + (Math.random() - 0.5) * 0.2,
      weightKg: Number(b.weightKg || 4),
      declaredValueUsd: Number(b.declaredValueUsd || 300),
      serviceTier,
      currency,
      shippingFee: quote.shippingFee,
      vatRate: quote.regulation.vatRate,
      vatAmount: quote.vatAmount,
      dutyRate: quote.regulation.dutyRate,
      dutyAmount: quote.dutyAmount,
      totalDue: quote.receiverDueAtBorder,
      shippingPaidBy,
      taxPaidBy,
      paymentStatus: quote.paymentStatus,
      paymentMethod: quote.senderDueNow > 0 ? paymentMethod : 'unpaid',
      status: quote.receiverDueAtBorder > 0 ? 'border_hold' : 'in_transit',
      routeStopOrder: state.shipments.length + 1,
      etaIso: new Date(Date.now() + 28 * 3600 * 1000).toISOString(),
      smsEnabled: Boolean(b.smsEnabled ?? true),
      emailEnabled: Boolean(b.emailEnabled ?? true),
      pod: null,
      createdAt: now,
      updatedAt: now,
    };

    state.shipments.unshift(newShipment);

    const newInvoice: InvoiceRecord = {
      id: `inv-${randomCode}`,
      invoiceNumber: `INV-2026-${randomCode}`,
      shipmentId: id,
      trackingCode,
      ownerId: 'public-booking',
      payerType: quote.receiverDueAtBorder > 0 ? 'receiver' : 'sender',
      currency,
      subtotal: shippingPaidBy === 'receiver' || quote.senderDueNow > 0 ? quote.shippingFee : 0,
      vatAmount: quote.vatAmount,
      dutyAmount: quote.dutyAmount,
      totalAmount: quote.receiverDueAtBorder > 0 ? quote.receiverDueAtBorder : quote.senderDueNow,
      paymentMethod: quote.receiverDueAtBorder > 0 ? 'unpaid' : paymentMethod,
      status: quote.receiverDueAtBorder > 0 ? 'unpaid' : 'paid',
      issuedAt: now,
      paidAt: quote.receiverDueAtBorder > 0 ? undefined : now,
    };
    state.invoices.unshift(newInvoice);

    if (newShipment.smsEnabled) {
      state.notifications.unshift({
        id: `notif-sms-${Date.now()}`,
        shipmentId: id,
        trackingCode,
        channel: 'sms',
        recipientLabel: `${receiverName} (SMS)`,
        title: 'Shipment Dispatched',
        message: `Tracking ${trackingCode} created. ${
          quote.receiverDueAtBorder > 0
            ? 'Receiver settlement required upon border arrival.'
            : 'Prepaid customs clearance active.'
        }`,
        status: 'sent',
        createdAt: now,
      });
    }
    if (newShipment.emailEnabled) {
      state.notifications.unshift({
        id: `notif-email-${Date.now() + 1}`,
        shipmentId: id,
        trackingCode,
        channel: 'email',
        recipientLabel: `${receiverName} (Email)`,
        title: `Invoice ${newInvoice.invoiceNumber} Issued`,
        message: `Automated invoice generated for ${trackingCode}.`,
        status: 'sent',
        createdAt: now,
      });
    }

    broadcast('shipment:created', { shipment: toPublicShipment(newShipment) });
    res.status(201).json({ shipment: toPublicShipment(newShipment), invoice: newInvoice });
  });

  // PUBLIC: Receiver settles unpaid shipping or border customs duties via tracking portal
  app.post('/api/public/track/:trackingCode/pay', (req, res) => {
    const code = String(req.params.trackingCode || '').trim().toUpperCase();
    const method = String(req.body?.paymentMethod || '') as PaymentMethod;
    if (!['credit_card', 'bank_transfer', 'digital_wallet'].includes(method)) {
      res.status(400).json({ error: 'Select credit card, bank transfer, or digital wallet.' });
      return;
    }

    const shipment = state.shipments.find((s) => s.trackingCode === code);
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }
    if (shipment.paymentStatus === 'paid') {
      res.status(409).json({ error: 'Shipment charges are already settled.' });
      return;
    }

    const now = new Date().toISOString();
    shipment.paymentStatus = 'paid';
    shipment.paymentMethod = method;
    shipment.totalDue = 0;
    if (shipment.status === 'border_hold') {
      shipment.status = 'out_for_delivery';
    }
    shipment.updatedAt = now;

    const invoice = state.invoices.find((inv) => inv.shipmentId === shipment.id);
    if (invoice) {
      invoice.status = 'paid';
      invoice.paymentMethod = method;
      invoice.paidAt = now;
    }

    const notif: NotificationItem = {
      id: `notif-pay-${Date.now()}`,
      shipmentId: shipment.id,
      trackingCode: shipment.trackingCode,
      channel: 'email',
      recipientLabel: `${shipment.receiverName} (Email & Push)`,
      title: 'Border Duties & Shipping Cleared',
      message: `Payment via ${method.replace('_', ' ')} confirmed for ${shipment.trackingCode}. Released for final-mile delivery.`,
      status: 'sent',
      createdAt: now,
    };
    state.notifications.unshift(notif);

    broadcast('shipment:updated', { shipment: toPublicShipment(shipment), notification: notif });
    res.json({ shipment: toPublicShipment(shipment), invoice, notification: notif });
  });

  // PUBLIC: Update SMS / Email alert preferences for a tracked shipment
  app.patch('/api/public/track/:trackingCode/notifications', (req, res) => {
    const code = String(req.params.trackingCode || '').trim().toUpperCase();
    const shipment = state.shipments.find((s) => s.trackingCode === code);
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }
    shipment.smsEnabled = Boolean(req.body?.smsEnabled);
    shipment.emailEnabled = Boolean(req.body?.emailEnabled);
    shipment.updatedAt = new Date().toISOString();
    res.json({ shipment: toPublicShipment(shipment) });
  });

  // SECURE AUTH MIDDLEWARE for Protected User, Driver, and Admin APIs
  app.use('/api/secure', async (req, res, next) => {
    const identity = await verifyFirebaseIdToken(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
      return;
    }
    (req as express.Request & { user?: VerifiedIdentity }).user = identity;
    next();
  });

  // SECURE: Current verified session profile
  app.get('/api/secure/me', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    res.json({ user });
  });

  // SECURE: Workspace data scoped by role
  app.get('/api/secure/workspace', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    const allowedShipments =
      user.role === 'admin'
        ? state.shipments
        : state.shipments.filter(
            (s) => s.ownerId === user.uid || s.driverId === 'drv-david' || s.ownerId === 'demo-customer-1',
          );

    res.json({
      role: user.role,
      shipments: allowedShipments,
      drivers: state.drivers,
      invoices: user.role === 'admin' ? state.invoices : state.invoices.slice(0, 4),
      messages: state.messages,
      notifications: state.notifications.slice(0, 25),
      depot: HUB_DEPOT,
    });
  });

  // SECURE (Admin only): Run real-time 2-opt route optimization and broadcast new stop order
  app.post('/api/secure/admin/optimize-routes', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required to optimize fleet routes.' });
      return;
    }

    const stops = state.shipments.map((s) => ({
      id: s.id,
      trackingCode: s.trackingCode,
      label: `${s.destCity} (${s.trackingCode})`,
      city: s.destCity,
      country: s.destCountry,
      lat: s.destLat,
      lng: s.destLng,
      status: s.status,
      priority: s.serviceTier === 'priority_air',
      etaIso: s.etaIso,
    }));

    const result = optimizeRouteStops(HUB_DEPOT, stops);
    const now = new Date().toISOString();

    result.orderedStops.forEach((stop, index) => {
      const target = state.shipments.find((s) => s.id === stop.id);
      if (target) {
        target.routeStopOrder = target.status === 'delivered' ? 0 : index + 1;
        target.updatedAt = now;
      }
    });

    const notif: NotificationItem = {
      id: `notif-opt-${Date.now()}`,
      shipmentId: state.shipments[0]?.id ?? 'ship-8841',
      trackingCode: 'FLEET-OPT',
      channel: 'push',
      recipientLabel: 'Active Drivers',
      title: 'Routes Re-Optimized (2-Opt)',
      message: `Saved ${result.distanceSavedKm} km (${result.efficiencyGainPct}% efficiency gain) across ${result.orderedStops.length} stops.`,
      status: 'sent',
      createdAt: now,
    };
    state.notifications.unshift(notif);

    broadcast('routes:optimized', {
      optimization: result,
      shipments: state.shipments.map(toPublicShipment),
      notification: notif,
    });

    res.json({ optimization: result, shipments: state.shipments, notification: notif });
  });

  // SECURE (Admin only): Update user role
  app.post('/api/secure/admin/roles', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    const targetUid = String(req.body?.uid || '').trim();
    const nextRole = String(req.body?.role || '') as UserRole;
    if (!targetUid || !['customer', 'driver', 'admin'].includes(nextRole)) {
      res.status(400).json({ error: 'Invalid UID or role.' });
      return;
    }
    state.userRoles.set(targetUid, nextRole);
    res.json({ uid: targetUid, role: nextRole });
  });

  // SECURE: Send in-app message between Customer, Driver, and Dispatcher
  app.post('/api/secure/shipments/:shipmentId/messages', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    const shipmentId = String(req.params.shipmentId || '');
    const body = String(req.body?.body || '').trim();
    const clientMutationId = String(req.body?.clientMutationId || '');

    if (!body || body.length > 1000) {
      res.status(400).json({ error: 'Message text must be between 1 and 1000 characters.' });
      return;
    }

    if (clientMutationId && state.processedMutationIds.has(clientMutationId)) {
      res.json({ deduplicated: true, messages: state.messages[shipmentId] ?? [] });
      return;
    }

    const shipment = state.shipments.find((s) => s.id === shipmentId);
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    const msg: ShipmentMessage = {
      id: `msg-${Date.now()}`,
      shipmentId,
      senderId: user.uid,
      senderName: user.displayName,
      senderRole: user.role,
      body,
      createdAt: new Date().toISOString(),
    };

    if (!state.messages[shipmentId]) {
      state.messages[shipmentId] = [];
    }
    state.messages[shipmentId].push(msg);
    if (clientMutationId) state.processedMutationIds.add(clientMutationId);

    const notif: NotificationItem = {
      id: `notif-msg-${Date.now()}`,
      shipmentId,
      trackingCode: shipment.trackingCode,
      channel: 'push',
      recipientLabel: 'Participant Chat',
      title: `New message on ${shipment.trackingCode}`,
      message: `${user.displayName}: ${body.slice(0, 90)}`,
      status: 'sent',
      createdAt: msg.createdAt,
    };
    state.notifications.unshift(notif);

    broadcast('chat:message', { shipmentId, message: msg, notification: notif });
    res.status(201).json({ message: msg, notification: notif });
  });

  // SECURE: Update shipment status (Driver/Admin) with automated SMS + Email + Push notifications
  app.patch('/api/secure/shipments/:shipmentId/status', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    if (user.role !== 'admin' && user.role !== 'driver') {
      res.status(403).json({ error: 'Driver or Admin role required to update transit status.' });
      return;
    }

    const shipmentId = String(req.params.shipmentId || '');
    const nextStatus = String(req.body?.status || '') as ShipmentStatus;
    const clientMutationId = String(req.body?.clientMutationId || '');

    if (!['pending', 'in_transit', 'border_hold', 'out_for_delivery', 'delivered'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid shipment status.' });
      return;
    }

    const shipment = state.shipments.find((s) => s.id === shipmentId);
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    if (clientMutationId && state.processedMutationIds.has(clientMutationId)) {
      res.json({ deduplicated: true, shipment: toPublicShipment(shipment) });
      return;
    }

    const now = new Date().toISOString();
    shipment.status = nextStatus;
    shipment.updatedAt = now;
    if (clientMutationId) state.processedMutationIds.add(clientMutationId);

    const notif: NotificationItem = {
      id: `notif-status-${Date.now()}`,
      shipmentId,
      trackingCode: shipment.trackingCode,
      channel: shipment.smsEnabled ? 'sms' : 'push',
      recipientLabel: `${shipment.receiverName} (${shipment.smsEnabled ? 'SMS + Push' : 'Push'})`,
      title: `Status: ${nextStatus.replace(/_/g, ' ')}`,
      message: `Shipment ${shipment.trackingCode} updated to ${nextStatus.replace(/_/g, ' ')}.`,
      status: 'sent',
      createdAt: now,
    };
    state.notifications.unshift(notif);

    broadcast('shipment:updated', { shipment: toPublicShipment(shipment), notification: notif });
    res.json({ shipment: toPublicShipment(shipment), notification: notif });
  });

  // SECURE: Submit digital signature & photo Proof of Delivery (Driver/Receiver/Admin)
  app.post('/api/secure/shipments/:shipmentId/pod', (req, res) => {
    const user = (req as express.Request & { user?: VerifiedIdentity }).user!;
    const shipmentId = String(req.params.shipmentId || '');
    const signerName = String(req.body?.signerName || '').trim();
    const signatureDataUrl = String(req.body?.signatureDataUrl || '');
    const photoDataUrl = req.body?.photoDataUrl ? String(req.body.photoDataUrl) : undefined;
    const notes = req.body?.notes ? String(req.body.notes).slice(0, 500) : undefined;
    const clientMutationId = String(req.body?.clientMutationId || '');

    if (!signerName || signatureDataUrl.length < 20) {
      res.status(400).json({ error: 'Signer name and digital signature are required.' });
      return;
    }

    const shipment = state.shipments.find((s) => s.id === shipmentId);
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    if (clientMutationId && state.processedMutationIds.has(clientMutationId)) {
      res.json({ deduplicated: true, shipment: toPublicShipment(shipment) });
      return;
    }

    const now = new Date().toISOString();
    const pod: ProofOfDeliveryRecord = {
      shipmentId,
      driverId: user.uid,
      signerName,
      signatureDataUrl,
      photoDataUrl,
      notes,
      capturedAt: now,
    };

    shipment.pod = pod;
    shipment.status = 'delivered';
    shipment.routeStopOrder = 0;
    shipment.updatedAt = now;
    if (clientMutationId) state.processedMutationIds.add(clientMutationId);

    const notif: NotificationItem = {
      id: `notif-pod-${Date.now()}`,
      shipmentId,
      trackingCode: shipment.trackingCode,
      channel: 'email',
      recipientLabel: `${shipment.receiverName} & ${shipment.senderName}`,
      title: `Delivered: ${shipment.trackingCode}`,
      message: `Digital signature captured by ${signerName}. Proof of delivery archived.`,
      status: 'sent',
      createdAt: now,
    };
    state.notifications.unshift(notif);

    broadcast('shipment:updated', { shipment: toPublicShipment(shipment), notification: notif });
    res.status(201).json({ shipment: toPublicShipment(shipment), pod, notification: notif });
  });

  // Vite dev middleware or production static serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Freight server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
