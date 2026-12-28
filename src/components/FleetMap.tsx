import React, { useMemo, useState } from 'react';
import { Navigation, ShieldAlert, Truck, Warehouse } from 'lucide-react';
import type { DriverUnit, GeoPoint, ShipmentRecord } from '../lib/types.ts';

interface FleetMapProps {
  depot: GeoPoint;
  drivers: DriverUnit[];
  shipments: ShipmentRecord[];
  selectedTrackingCode?: string;
  onSelectShipment?: (shipment: ShipmentRecord) => void;
  showOptimizedPath?: boolean;
}

export function FleetMap({
  depot,
  drivers,
  shipments,
  selectedTrackingCode,
  onSelectShipment,
  showOptimizedPath = true,
}: FleetMapProps) {
  const [regionScope, setRegionScope] = useState<'europe' | 'global'>('europe');

  const bounds = useMemo(() => {
    if (regionScope === 'europe') {
      return { minLat: 45.5, maxLat: 55.2, minLng: -2.5, maxLng: 15.5 };
    }
    return { minLat: -35, maxLat: 60, minLng: -85, maxLng: 150 };
  }, [regionScope]);

  const project = (lat: number, lng: number) => {
    const width = 800;
    const height = 400;
    const padX = 48;
    const padY = 40;
    const x =
      padX + ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (height - padY * 2);
    return {
      x: Math.max(24, Math.min(width - 24, x)),
      y: Math.max(24, Math.min(height - 24, y)),
    };
  };

  const visibleShipments = useMemo(() => {
    if (regionScope === 'global') return shipments;
    return shipments.filter(
      (s) =>
        s.destLat >= bounds.minLat - 2 &&
        s.destLat <= bounds.maxLat + 2 &&
        s.destLng >= bounds.minLng - 2 &&
        s.destLng <= bounds.maxLng + 2,
    );
  }, [shipments, regionScope, bounds]);

  const orderedRoutePoints = useMemo(() => {
    const active = [...visibleShipments]
      .filter((s) => s.status !== 'delivered')
      .sort((a, b) => a.routeStopOrder - b.routeStopOrder);
    return [depot, ...active.map((s) => ({ lat: s.destLat, lng: s.destLng }))].map((pt) =>
      project(pt.lat, pt.lng),
    );
  }, [depot, visibleShipments, bounds]);

  const polylinePoints = orderedRoutePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const depotPt = project(depot.lat, depot.lng);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Live Fleet & Route Telemetry</h3>
          <p className="text-xs text-slate-500">
            Frankfurt Air Hub · {drivers.length} active vehicles · {visibleShipments.length} corridor stops
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setRegionScope('europe')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              regionScope === 'europe'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Europe Corridor
          </button>
          <button
            type="button"
            onClick={() => setRegionScope('global')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              regionScope === 'global'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Global Network
          </button>
        </div>
      </div>

      <div className="relative bg-slate-900">
        <svg
          data-testid="fleet-route-map"
          viewBox="0 0 800 400"
          className="w-full h-[320px] md:h-[380px] block select-none"
          role="img"
          aria-label="Live fleet route map showing hub depot, stops, and active drivers"
        >
          <defs>
            <pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="800" height="400" fill="#0F172A" />
          <rect width="800" height="400" fill="url(#gridPattern)" />

          {/* Corridor route lines */}
          {showOptimizedPath && orderedRoutePoints.length > 1 && (
            <polyline
              points={polylinePoints}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity="0.85"
            />
          )}

          {/* Origin-to-Dest dashed arc for selected shipment */}
          {visibleShipments
            .filter((s) => s.trackingCode === selectedTrackingCode)
            .map((s) => {
              const p1 = project(s.originLat, s.originLng);
              const p2 = project(s.destLat, s.destLng);
              return (
                <line
                  key={`arc-${s.id}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#F59E0B"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              );
            })}

          {/* Hub Depot Marker */}
          <g transform={`translate(${depotPt.x}, ${depotPt.y})`}>
            <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
            <text
              x="0"
              y="-17"
              textAnchor="middle"
              fill="#E2E8F0"
              stroke="#0F172A"
              strokeWidth="4"
              paintOrder="stroke"
              fontSize="11"
              fontWeight="600"
              fontFamily="Public Sans, sans-serif"
            >
              HUB · Frankfurt
            </text>
          </g>

          {/* Shipment Stop Pins */}
          {visibleShipments.map((s) => {
            const pt = project(s.destLat, s.destLng);
            const isSelected = s.trackingCode === selectedTrackingCode;
            const fillColor =
              s.status === 'delivered'
                ? '#16A34A'
                : s.status === 'border_hold'
                  ? '#D97706'
                  : '#0284C7';
            const labelAbove = s.destCity === 'Hamburg';
            return (
              <g
                key={s.id}
                transform={`translate(${pt.x}, ${pt.y})`}
                className="cursor-pointer"
                onClick={() => onSelectShipment?.(s)}
              >
                {isSelected && (
                  <circle r="18" fill="none" stroke="#F8FAFC" strokeWidth="1.5" opacity="0.7" />
                )}
                <circle r="11" fill={fillColor} stroke="#FFFFFF" strokeWidth="2" />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {s.status === 'delivered' ? '✓' : s.routeStopOrder || '•'}
                </text>
                <text
                  x="0"
                  y={labelAbove ? -17 : 24}
                  textAnchor="middle"
                  fill={isSelected ? '#FFFFFF' : '#CBD5E1'}
                  stroke="#0F172A"
                  strokeWidth="4"
                  paintOrder="stroke"
                  fontSize="10.5"
                  fontWeight={isSelected ? '700' : '500'}
                  fontFamily="Public Sans, sans-serif"
                >
                  {s.destCity} ({s.trackingCode})
                </text>
              </g>
            );
          })}

          {/* Live Driver Vehicles */}
          {drivers.map((d) => {
            const pt = project(d.lat, d.lng);
            return (
              <g key={d.id} transform={`translate(${pt.x}, ${pt.y})`}>
                <rect
                  x="-14"
                  y="-10"
                  width="28"
                  height="20"
                  rx="4"
                  fill="#F8FAFC"
                  stroke="#1D4ED8"
                  strokeWidth="2"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {d.vehicleCode.slice(-2)}
                </text>
                <text
                  x="0"
                  y="-16"
                  textAnchor="middle"
                  fill="#93C5FD"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="Public Sans, sans-serif"
                >
                  {d.name} · {d.speedKmh} km/h
                </text>
              </g>
            );
          })}
        </svg>

        {/* Clean static map legend */}
        <div className="px-5 py-2.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center gap-6 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Warehouse className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            Hub Depot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            Live Vehicle
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            Customs / Duty Hold
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            Delivered
          </span>
        </div>
      </div>
    </div>
  );
}
