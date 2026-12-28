import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShipmentQuote, convertFromUsd, formatMoney } from './customs.ts';
import { haversineKm, optimizeRouteStops } from './routing.ts';
import { enqueueOfflineMutation, removeSyncedMutation } from './offlineQueue.ts';
import type { GeoPoint, OfflineMutation, RouteStop } from './types.ts';

test('calculates Germany VAT & duty when declared value exceeds de minimis and receiver pays taxes', () => {
  const quote = calculateShipmentQuote({
    originCountry: 'US',
    destCountry: 'DE',
    weightKg: 5,
    declaredValueUsd: 500,
    serviceTier: 'express',
    currency: 'EUR',
    shippingPaidBy: 'sender',
    taxPaidBy: 'receiver',
  });

  assert.equal(quote.deMinimisApplied, false);
  assert.ok(quote.dutyAmount > 0, 'duty should be applied above EUR 150');
  assert.ok(quote.vatAmount > 0, 'VAT should be calculated on CIF + duty');
  assert.equal(quote.senderDueNow, quote.shippingFee);
  assert.equal(
    quote.receiverDueAtBorder,
    Math.round((quote.dutyAmount + quote.vatAmount) * 100) / 100,
  );
  assert.equal(quote.paymentStatus, 'border_duty_due_receiver');
});

test('applies US Section 321 de minimis exemption at or below $800 USD', () => {
  const quote = calculateShipmentQuote({
    originCountry: 'GB',
    destCountry: 'US',
    weightKg: 2,
    declaredValueUsd: 650,
    serviceTier: 'standard',
    currency: 'USD',
    shippingPaidBy: 'receiver',
    taxPaidBy: 'receiver',
  });

  assert.equal(quote.deMinimisApplied, true);
  assert.equal(quote.dutyAmount, 0);
  assert.equal(quote.vatAmount, 0);
  assert.equal(quote.receiverDueAtBorder, quote.shippingFee);
  assert.equal(quote.paymentStatus, 'shipping_due_receiver');
});

test('multi-currency conversion and formatting respects zero-decimal currencies', () => {
  const jpy = convertFromUsd(100, 'JPY');
  assert.equal(jpy, 15140);
  assert.equal(formatMoney(jpy, 'JPY'), '¥15,140');
});

test('route optimizer reduces crossed-path tour distance using 2-opt', () => {
  const depot: GeoPoint = { lat: 52.52, lng: 13.405 }; // Berlin
  const zigZagStops: RouteStop[] = [
    { id: '1', trackingCode: 'MF-1', label: 'Munich', city: 'Munich', country: 'DE', lat: 48.1351, lng: 11.582, status: 'in_transit', etaIso: '2026-12-28T15:00:00Z' },
    { id: '2', trackingCode: 'MF-2', label: 'Leipzig', city: 'Leipzig', country: 'DE', lat: 51.3397, lng: 12.3731, status: 'in_transit', etaIso: '2026-12-28T14:00:00Z' },
    { id: '3', trackingCode: 'MF-3', label: 'Hamburg', city: 'Hamburg', country: 'DE', lat: 53.5511, lng: 9.9937, status: 'in_transit', etaIso: '2026-12-28T16:00:00Z' },
    { id: '4', trackingCode: 'MF-4', label: 'Nuremberg', city: 'Nuremberg', country: 'DE', lat: 49.4521, lng: 11.0767, status: 'in_transit', etaIso: '2026-12-28T17:00:00Z' },
  ];

  const result = optimizeRouteStops(depot, zigZagStops);
  assert.ok(
    result.optimizedDistanceKm < result.originalDistanceKm,
    `expected ${result.optimizedDistanceKm} < ${result.originalDistanceKm}`,
  );
  assert.ok(result.distanceSavedKm > 100);
  assert.equal(result.orderedStops.length, 4);
  assert.ok(haversineKm(depot, zigZagStops[1]) < haversineKm(depot, zigZagStops[0]));
});

test('offline queue deduplicates mutations idempotently and removes synced items', () => {
  const m1: OfflineMutation = {
    clientMutationId: 'mut-1',
    type: 'pod_submit',
    shipmentId: 'ship-1',
    payload: { signerName: 'Elena Vance' },
    createdAt: '2026-12-28T12:00:00Z',
  };

  const q1 = enqueueOfflineMutation([], m1);
  const q2 = enqueueOfflineMutation(q1, m1);
  assert.equal(q2.length, 1);

  const q3 = removeSyncedMutation(q2, 'mut-1');
  assert.equal(q3.length, 0);
});
