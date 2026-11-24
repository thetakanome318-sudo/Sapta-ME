import { MapPoint, MapTrack } from '../types';
import { LatLngPoint, calcDistanceMeters, calcPathDistanceMeters } from './geoUtils';

export type MapBaseLayer = 'satellite' | 'street';
export type CircuitFilterMode = 'all' | 'jtm' | 'jtr' | 'topology';
export type CircuitVoltageClass = 'JTM 20kV' | 'JTR 380V' | 'Feeder Span';

export interface ElectricalCircuitPath {
  id: string;
  label: string;
  voltageClass: CircuitVoltageClass;
  source: 'track' | 'topology';
  points: LatLngPoint[];
  distanceMeters: number;
  color: string;
  glowColor: string;
  dashed: boolean;
}

export interface ElectricalCircuitOverlayData {
  paths: ElectricalCircuitPath[];
  totalMeters: number;
  jtmMeters: number;
  jtrMeters: number;
  topologyMeters: number;
  substationCount: number;
  transformerCount: number;
  poleCount: number;
}

const MAX_AUTO_SPAN_METERS = 15000;

export function classifyTrackVoltage(track: MapTrack): CircuitVoltageClass {
  const haystack = `${track.name} ${track.description || ''}`.toLowerCase();
  if (/\b(jtm|20\s?kv|sutm|sktm|feeder|penyulang|mv)\b/.test(haystack)) {
    return 'JTM 20kV';
  }
  if (/\b(jtr|380\s?v|220\s?v|sutr|sktr|lv|sambungan|sr)\b/.test(haystack)) {
    return 'JTR 380V';
  }
  return track.type === 'Measurement' ? 'JTM 20kV' : 'JTR 380V';
}

/**
 * Builds directed downstream electrical feeder spans connecting tagged
 * Gardu -> Trafo -> Tiang waypoints using Prim's Minimum Spanning Forest
 * bounded by MAX_AUTO_SPAN_METERS so separate project islands are not bridged.
 */
export function buildElectricalTopologyPaths(points: MapPoint[]): ElectricalCircuitPath[] {
  const electricalNodes = points.filter(
    (p) => p.category === 'Gardu' || p.category === 'Trafo' || p.category === 'Tiang'
  );
  if (electricalNodes.length < 2) return [];

  // Prioritize Gardu as root sources, then Trafo, then Tiang
  const priority = (cat?: string) => (cat === 'Gardu' ? 0 : cat === 'Trafo' ? 1 : 2);
  const sorted = [...electricalNodes].sort((a, b) => priority(a.category) - priority(b.category));

  const visited = new Set<string>();
  const spans: ElectricalCircuitPath[] = [];

  for (const root of sorted) {
    if (visited.has(root.id)) continue;
    visited.add(root.id);

    // Grow a connected component from this root
    while (true) {
      let bestFrom: MapPoint | null = null;
      let bestTo: MapPoint | null = null;
      let bestDist = Infinity;

      for (const u of sorted) {
        if (!visited.has(u.id)) continue;
        for (const v of sorted) {
          if (visited.has(v.id)) continue;
          const d = calcDistanceMeters(u, v);
          if (d <= MAX_AUTO_SPAN_METERS && d < bestDist) {
            bestDist = d;
            bestFrom = u;
            bestTo = v;
          }
        }
      }

      if (!bestFrom || !bestTo) break;
      visited.add(bestTo.id);

      spans.push({
        id: `topo-${bestFrom.id}-${bestTo.id}`,
        label: `${bestFrom.name} -> ${bestTo.name}`,
        voltageClass: 'Feeder Span',
        source: 'topology',
        points: [
          { lat: bestFrom.lat, lng: bestFrom.lng },
          { lat: bestTo.lat, lng: bestTo.lng },
        ],
        distanceMeters: bestDist,
        color: '#facc15',
        glowColor: 'rgba(250, 204, 21, 0.32)',
        dashed: true,
      });
    }
  }

  return spans;
}

export function buildElectricalCircuitOverlay(
  points: MapPoint[],
  tracks: MapTrack[],
  filter: CircuitFilterMode
): ElectricalCircuitOverlayData {
  const substationCount = points.filter((p) => p.category === 'Gardu').length;
  const transformerCount = points.filter((p) => p.category === 'Trafo').length;
  const poleCount = points.filter((p) => p.category === 'Tiang').length;

  const trackPaths: ElectricalCircuitPath[] = tracks
    .filter((t) => t.points && t.points.length >= 2)
    .map((trk) => {
      const voltageClass = classifyTrackVoltage(trk);
      const isJtm = voltageClass === 'JTM 20kV';
      return {
        id: `circuit-${trk.id}`,
        label: trk.name,
        voltageClass,
        source: 'track' as const,
        points: trk.points.map((p) => ({ lat: p.lat, lng: p.lng })),
        distanceMeters: trk.distanceMeters || calcPathDistanceMeters(trk.points),
        color: isJtm ? '#f97316' : '#06b6d4',
        glowColor: isJtm ? 'rgba(249, 115, 22, 0.35)' : 'rgba(6, 182, 212, 0.32)',
        dashed: !isJtm,
      };
    });

  const topologyPaths = buildElectricalTopologyPaths(points);

  const allPaths = [...trackPaths, ...topologyPaths];

  const jtmMeters = allPaths
    .filter((p) => p.voltageClass === 'JTM 20kV')
    .reduce((acc, p) => acc + p.distanceMeters, 0);
  const jtrMeters = allPaths
    .filter((p) => p.voltageClass === 'JTR 380V')
    .reduce((acc, p) => acc + p.distanceMeters, 0);
  const topologyMeters = allPaths
    .filter((p) => p.voltageClass === 'Feeder Span')
    .reduce((acc, p) => acc + p.distanceMeters, 0);

  const filteredPaths = allPaths.filter((p) => {
    if (filter === 'all') return true;
    if (filter === 'jtm') return p.voltageClass === 'JTM 20kV';
    if (filter === 'jtr') return p.voltageClass === 'JTR 380V';
    return p.voltageClass === 'Feeder Span';
  });

  return {
    paths: filteredPaths,
    totalMeters: filteredPaths.reduce((acc, p) => acc + p.distanceMeters, 0),
    jtmMeters,
    jtrMeters,
    topologyMeters,
    substationCount,
    transformerCount,
    poleCount,
  };
}
