export interface LatLngPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6371008.8;
const TILE_SIZE = 256;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/**
 * Haversine geodesic distance in meters (100% offline capable).
 */
export function calcDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Total cumulative distance of a polyline path in meters.
 */
export function calcPathDistanceMeters(points: LatLngPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += calcDistanceMeters(points[i], points[i + 1]);
  }
  return total;
}

/**
 * Initial forward azimuth bearing from point A to point B in degrees (0-360°).
 */
export function calcBearingDegrees(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function getCardinalDirection(deg: number): string {
  const dirs = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

export function formatCoordsDD(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function toDMSPart(val: number, posChar: string, negChar: string): string {
  const hemi = val >= 0 ? posChar : negChar;
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${String(deg).padStart(2, '0')}°${String(min).padStart(2, '0')}'${sec.padStart(4, '0')}"${hemi}`;
}

export function formatCoordsDMS(lat: number, lng: number): string {
  return `${toDMSPart(lat, 'N', 'S')} ${toDMSPart(lng, 'E', 'W')}`;
}

/**
 * Web Mercator projection helpers for offline canvas & tile grid
 */
export function clampLat(lat: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

export function latLngToWorldPixel(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const siny = Math.sin(toRad(clamped));
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + siny) / (1 - siny)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPixelToLatLng(px: number, py: number, zoom: number): LatLngPoint {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (px / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * py) / scale;
  const lat = toDeg(Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return {
    lat: clampLat(lat),
    lng: Math.max(-180, Math.min(180, lng)),
  };
}

export function latLngToTile(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const latRad = toRad(clamped);
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos(toRad(lat))) / Math.pow(2, zoom);
}
