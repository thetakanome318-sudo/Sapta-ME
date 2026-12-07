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

export interface SvgPoint {
  x: number;
  y: number;
}

/**
 * Evaluate Catmull-Rom spline points into dense sampled polyline points
 * (used for smooth PDF export and precise auto-snapping onto curved roads).
 */
export function sampleSmoothPolyline<T extends SvgPoint>(
  points: T[],
  subdivisionsPerSegment = 8
): Array<{ x: number; y: number; lat?: number; lng?: number }> {
  if (points.length <= 2) {
    return points.map((p) => {
      const maybeGeo = p as SvgPoint & { lat?: number; lng?: number };
      return {
        x: p.x,
        y: p.y,
        ...(maybeGeo.lat !== undefined && maybeGeo.lng !== undefined
          ? { lat: maybeGeo.lat, lng: maybeGeo.lng }
          : {}),
      };
    });
  }

  const out: Array<{ x: number; y: number; lat?: number; lng?: number }> = [];
  const n = points.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)] as SvgPoint & { lat?: number; lng?: number };
    const p1 = points[i] as SvgPoint & { lat?: number; lng?: number };
    const p2 = points[i + 1] as SvgPoint & { lat?: number; lng?: number };
    const p3 = points[Math.min(n - 1, i + 2)] as SvgPoint & { lat?: number; lng?: number };

    const hasGeo =
      p1.lat !== undefined &&
      p1.lng !== undefined &&
      p2.lat !== undefined &&
      p2.lng !== undefined;

    for (let step = 0; step < subdivisionsPerSegment; step++) {
      const t = step / subdivisionsPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      out.push({
        x,
        y,
        ...(hasGeo
          ? {
              lat: p1.lat! + (p2.lat! - p1.lat!) * t,
              lng: p1.lng! + (p2.lng! - p1.lng!) * t,
            }
          : {}),
      });
    }
  }

  const last = points[n - 1] as SvgPoint & { lat?: number; lng?: number };
  out.push({
    x: last.x,
    y: last.y,
    ...(last.lat !== undefined && last.lng !== undefined
      ? { lat: last.lat, lng: last.lng }
      : {}),
  });
  return out;
}

/**
 * Build smooth SVG path string (`M ... C ...`) passing through all polyline vertices.
 */
export function buildSmoothSvgPath(points: SvgPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export interface RoadSnapCandidate {
  id: string;
  points: Array<{ x: number; y: number; lat?: number; lng?: number }>;
  smoothCurve?: boolean;
}

export interface SnapSvgResult {
  x: number;
  y: number;
  roadId: string;
  distancePx: number;
  lat?: number;
  lng?: number;
}

/**
 * Snap an SVG canvas point onto the nearest point along any road polyline or smooth curve.
 * `offsetPx`: 0 = right on center line, negative = left shoulder, positive = right shoulder.
 */
export function snapSvgPointToRoads(
  pt: SvgPoint,
  roads: RoadSnapCandidate[],
  maxDistancePx = Infinity,
  offsetPx = 0
): SnapSvgResult | null {
  let best: SnapSvgResult | null = null;
  let bestDist = maxDistancePx;

  for (const road of roads) {
    if (!road.points || road.points.length < 2) continue;
    const pts =
      road.smoothCurve !== false && road.points.length >= 3
        ? sampleSmoothPolyline(road.points, 6)
        : road.points;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) continue;

      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
      const projX = a.x + t * dx;
      const projY = a.y + t * dy;
      const d = Math.hypot(pt.x - projX, pt.y - projY);

      if (d <= bestDist) {
        bestDist = d;
        const len = Math.sqrt(lenSq) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const finalX = Math.round(projX + nx * offsetPx);
        const finalY = Math.round(projY + ny * offsetPx);

        const hasGeo =
          a.lat !== undefined &&
          a.lng !== undefined &&
          b.lat !== undefined &&
          b.lng !== undefined;

        best = {
          x: finalX,
          y: finalY,
          roadId: road.id,
          distancePx: d,
          ...(hasGeo && offsetPx === 0
            ? {
                lat: Number((a.lat! + t * (b.lat! - a.lat!)).toFixed(6)),
                lng: Number((a.lng! + t * (b.lng! - a.lng!)).toFixed(6)),
              }
            : {}),
        };
      }
    }
  }

  return best;
}

/**
 * Order poles along a natural geographical chain (Nearest-Neighbor starting from an extremity)
 * so sequential cable spans & automatic roads follow the actual route without criss-crossing.
 */
export function sortNodesByNearestNeighbor<
  T extends { id: string; x: number; y: number; lat?: number; lng?: number }
>(nodes: T[]): T[] {
  if (nodes.length <= 2) return [...nodes];

  // Pick a clear geographic/canvas starting endpoint (leftmost-topmost vertex)
  let startIdx = 0;
  for (let i = 1; i < nodes.length; i++) {
    const cur = nodes[i];
    const best = nodes[startIdx];
    if (cur.x + cur.y * 0.35 < best.x + best.y * 0.35) {
      startIdx = i;
    }
  }

  const remaining = new Set<number>(nodes.map((_, idx) => idx));
  const ordered: T[] = [];
  let currentIdx = startIdx;

  while (remaining.size > 0) {
    remaining.delete(currentIdx);
    const cur = nodes[currentIdx];
    ordered.push(cur);

    let nextIdx = -1;
    let bestScore = Infinity;
    for (const candidateIdx of remaining) {
      const cand = nodes[candidateIdx];
      const d =
        cur.lat !== undefined &&
        cur.lng !== undefined &&
        cand.lat !== undefined &&
        cand.lng !== undefined
          ? calcDistanceMeters({ lat: cur.lat, lng: cur.lng }, { lat: cand.lat, lng: cand.lng })
          : Math.hypot(cand.x - cur.x, cand.y - cur.y);
      if (d < bestScore) {
        bestScore = d;
        nextIdx = candidateIdx;
      }
    }
    if (nextIdx === -1) break;
    currentIdx = nextIdx;
  }

  return ordered;
}
