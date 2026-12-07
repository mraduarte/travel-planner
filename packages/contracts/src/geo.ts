const EARTH_RADIUS_M = 6_371_000;

export interface LatLng {
  lat: number;
  lng: number;
}

/** Distância em linha reta (fórmula de Haversine), em metros. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)));
}

/** Ruas não são retas: fator médio entre linha reta e percurso real em áreas urbanas. */
export const DETOUR_FACTOR = 1.3;
const WALK_KMH = 4.5;
const TRANSIT_KMH = 18;
const TRANSIT_OVERHEAD_MIN = 10;
/** Acima disso, a estimativa assume transporte (metrô, ônibus, táxi) em vez de caminhada. */
export const WALK_LIMIT_METERS = 2_000;

export interface TravelEstimate {
  meters: number;
  minutes: number;
  mode: 'walk' | 'transit';
  source: 'estimate';
}

/** Estimativa de deslocamento entre dois pontos, sempre identificada como estimativa. */
export function estimateTravel(a: LatLng, b: LatLng): TravelEstimate {
  const meters = Math.round(haversineMeters(a, b) * DETOUR_FACTOR);
  if (meters <= WALK_LIMIT_METERS) {
    return {
      meters,
      minutes: Math.max(1, Math.round((meters / 1000 / WALK_KMH) * 60)),
      mode: 'walk',
      source: 'estimate',
    };
  }
  return {
    meters,
    minutes: Math.round((meters / 1000 / TRANSIT_KMH) * 60) + TRANSIT_OVERHEAD_MIN,
    mode: 'transit',
    source: 'estimate',
  };
}

const CAR_KMH = 30;

/** Estimativa para um modo fixo (a pé ou de carro), usada quando o roteador não responde. */
export function estimateLeg(
  a: LatLng,
  b: LatLng,
  mode: 'foot' | 'car',
): { meters: number; minutes: number } {
  const meters = Math.round(haversineMeters(a, b) * DETOUR_FACTOR);
  const kmh = mode === 'foot' ? WALK_KMH : CAR_KMH;
  return { meters, minutes: Math.max(1, Math.round((meters / 1000 / kmh) * 60)) };
}
