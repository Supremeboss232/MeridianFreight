import type { GeoPoint, RouteStop } from './types.ts';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function calculateTourDistanceKm(depot: GeoPoint, stops: RouteStop[]): number {
  if (stops.length === 0) return 0;
  let total = haversineKm(depot, stops[0]);
  for (let i = 0; i < stops.length - 1; i++) {
    total += haversineKm(stops[i], stops[i + 1]);
  }
  return Math.round(total * 100) / 100;
}

export interface RouteOptimizationResult {
  orderedStops: RouteStop[];
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceSavedKm: number;
  efficiencyGainPct: number;
  estimatedMinutesSaved: number;
  co2SavedKg: number;
}

export function optimizeRouteStops(
  depot: GeoPoint,
  stops: RouteStop[],
): RouteOptimizationResult {
  if (stops.length <= 1) {
    const dist = calculateTourDistanceKm(depot, stops);
    return {
      orderedStops: [...stops],
      originalDistanceKm: dist,
      optimizedDistanceKm: dist,
      distanceSavedKm: 0,
      efficiencyGainPct: 0,
      estimatedMinutesSaved: 0,
      co2SavedKg: 0,
    };
  }

  const originalDistanceKm = calculateTourDistanceKm(depot, stops);

  // Separate already-delivered stops so historical sequence stays intact
  const delivered = stops.filter((s) => s.status === 'delivered');
  const active = stops.filter((s) => s.status !== 'delivered');

  if (active.length <= 1) {
    const orderedStops = [...delivered, ...active];
    const optimizedDistanceKm = calculateTourDistanceKm(depot, orderedStops);
    return {
      orderedStops,
      originalDistanceKm,
      optimizedDistanceKm,
      distanceSavedKm: Math.max(0, Math.round((originalDistanceKm - optimizedDistanceKm) * 100) / 100),
      efficiencyGainPct: 0,
      estimatedMinutesSaved: 0,
      co2SavedKg: 0,
    };
  }

  // Step 1: Nearest Neighbor greedy construction starting from depot
  const remaining = [...active];
  const tour: RouteStop[] = [];
  let cursor: GeoPoint = depot;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const dist = haversineKm(cursor, candidate);
      const priorityWeight = candidate.priority ? 0.72 : 1.0;
      const score = dist * priorityWeight;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    tour.push(chosen);
    cursor = chosen;
  }

  // Step 2: 2-Opt local search refinement
  let improved = true;
  let iterations = 0;
  while (improved && iterations < 50) {
    improved = false;
    iterations++;
    for (let i = 0; i < tour.length - 1; i++) {
      for (let j = i + 1; j < tour.length; j++) {
        const candidateTour = twoOptSwap(tour, i, j);
        const currentDist = calculateTourDistanceKm(depot, tour);
        const candidateDist = calculateTourDistanceKm(depot, candidateTour);
        if (candidateDist + 0.05 < currentDist) {
          tour.splice(0, tour.length, ...candidateTour);
          improved = true;
        }
      }
    }
  }

  const orderedStops = [...delivered, ...tour];
  const optimizedDistanceKm = calculateTourDistanceKm(depot, orderedStops);
  const distanceSavedKm = Math.max(0, Math.round((originalDistanceKm - optimizedDistanceKm) * 100) / 100);
  const efficiencyGainPct =
    originalDistanceKm > 0
      ? Math.max(0, Math.round((distanceSavedKm / originalDistanceKm) * 1000) / 10)
      : 0;
  const estimatedMinutesSaved = Math.round((distanceSavedKm / 55) * 60);
  const co2SavedKg = Math.round(distanceSavedKm * 0.24 * 100) / 100;

  return {
    orderedStops,
    originalDistanceKm,
    optimizedDistanceKm,
    distanceSavedKm,
    efficiencyGainPct,
    estimatedMinutesSaved,
    co2SavedKg,
  };
}

function twoOptSwap(tour: RouteStop[], i: number, j: number): RouteStop[] {
  const prefix = tour.slice(0, i);
  const reversed = tour.slice(i, j + 1).reverse();
  const suffix = tour.slice(j + 1);
  return [...prefix, ...reversed, ...suffix];
}
