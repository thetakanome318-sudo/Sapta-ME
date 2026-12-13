import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import {
  AsbuiltCalloutStyle,
  AsbuiltLine,
  AsbuiltLineKind,
  AsbuiltMapGeoAnchor,
  AsbuiltNode,
  AsbuiltNodeKind,
  AsbuiltRoadPath,
  AsbuiltRoadPoint,
  AsbuiltWorkStatus,
} from '../types';
import {
  latLngToWorldPixel,
  snapSvgPointToRoads,
  sortNodesByNearestNeighbor,
} from './geoUtils';

export interface ParsedKmlPointFeature {
  name: string;
  description: string;
  lat: number;
  lng: number;
  kindHint?: AsbuiltNodeKind;
}

export interface ParsedKmlLineFeature {
  name: string;
  description: string;
  coords: Array<{ lat: number; lng: number }>;
  isRoad: boolean;
  lineKindHint?: AsbuiltLineKind;
}

export interface ParsedKmlPreview {
  fileName: string;
  points: ParsedKmlPointFeature[];
  lines: ParsedKmlLineFeature[];
  roadCount: number;
  networkLineCount: number;
  totalTrackMeters: number;
}

export interface AsbuiltKmlImportOptions {
  canvasWidth: number;
  canvasHeight: number;
  workStatus: AsbuiltWorkStatus;
  defaultNodeKind: AsbuiltNodeKind;
  defaultLineKind: AsbuiltLineKind;
  calloutStyle: AsbuiltCalloutStyle;
  defaultPoleHeight: string;
  balloonColor: string;
  autoGenerateRoad: boolean;
  createPolesFromLineVertices: boolean;
  connectPolesSequentially: boolean;
  autoSpanMeters: boolean;
  snapPolesToRoad?: boolean;
  snapOffsetPx?: number;
  showMapAfterImport?: boolean;
}

export interface ConvertedAsbuiltFromKml {
  nodes: AsbuiltNode[];
  lines: AsbuiltLine[];
  roads: AsbuiltRoadPath[];
  totalMeters: number;
  mapAnchor?: AsbuiltMapGeoAnchor;
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function parseKmlCoordString(raw: string): Array<{ lat: number; lng: number }> {
  const tokens = (raw || '').trim().split(/\s+/);
  const out: Array<{ lat: number; lng: number }> = [];
  for (const tok of tokens) {
    const parts = tok.split(',').map((p) => Number(p.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      const lng = parts[0];
      const lat = parts[1];
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        out.push({ lat, lng });
      }
    }
  }
  return out;
}

function detectNodeKindFromText(text: string): AsbuiltNodeKind | undefined {
  const t = text.toLowerCase();
  if (/\b(power\s*house|gardu\s*hubung|\bph\b)\b/i.test(t)) return 'power-house';
  if (/\b(bangunan|gedung|kantor|rumah|pos)\b/i.test(t)) return 'bangunan';
  if (/\b(cubicle\s*incoming|incoming)\b/i.test(t)) return 'cubicle-incoming';
  if (/\b(cubicle\s*outgoing|outgoing)\b/i.test(t)) return 'cubicle-outgoing';
  if (/\b(pmcb)\b/i.test(t)) return 'pmcb';
  if (/\b(lbs|load\s*break)\b/i.test(t)) return 'lbs';
  if (/\b(fco|fuse\s*cut\s*out|cut\s*out)\b/i.test(t)) return 'fco';
  if (/\b(arrester|lightning\s*arrester|\bla\b)\b/i.test(t)) return 'arrester';
  if (/\b(recloser)\b/i.test(t)) return 'recloser';
  if (/\b(ds|disconnecting\s*switch)\b/i.test(t)) return 'ds';
  if (/\b(gardu\s*portal|portal)\b/i.test(t)) return 'gardu-portal';
  if (/\b(gardu|trafo|trf|cantol)\b/i.test(t)) return 'gardu-cantol';
  if (/\b(jtr|sutr|tr\b|tr-?\d|lvtc)\b/i.test(t)) return 'tiang-tr';
  if (/\b(jtm|sutm|tm\b|tm-?\d|a3cs)\b/i.test(t)) return 'tiang-tm';
  return undefined;
}

function detectIsRoadFromText(text: string): boolean {
  return /\b(jalan|jln|jl\.|road|rd\.|akses|koridor|ruas|gang|gg\.|highway|street)\b/i.test(
    text
  );
}

function detectLineKindFromText(text: string): AsbuiltLineKind | undefined {
  if (/\b(sutr|jtr|lvtc|tic|220v|380v|tr)\b/i.test(text)) return 'sutr';
  if (/\b(sutm|jtm|a3cs|20kv|tm)\b/i.test(text)) return 'sutm';
  return undefined;
}

function parsePoleLabelParts(
  name: string,
  fallbackIndex: number,
  defaultHeight: string,
  kind: AsbuiltNodeKind
): { code: string; poleIndex: string; poleTotal: string; bottomText: string } {
  const trimmed = (name || '').trim();
  const defaultCodeMap: Record<AsbuiltNodeKind, string> = {
    'tiang-tm': 'TM1',
    'tiang-tr': 'TR1',
    'gardu-cantol': 'GD',
    'gardu-portal': 'GD',
    bangunan: 'BGN',
    'power-house': 'PH',
    'cubicle-incoming': 'INC',
    'cubicle-outgoing': 'OUT',
    pmcb: 'PMCB',
    lbs: 'LBS',
    fco: 'FCO',
    arrester: 'LA',
    recloser: 'REC',
    ds: 'DS',
  };
  const defaultCode = defaultCodeMap[kind] || 'TR1';

  // Match patterns like "40/12", "40 | 12", "40-12", "T40 / 12"
  const pairMatch = /(?:^[a-zA-Z]*\s*)?(\d{1,4})\s*[\/|\-]\s*(\d{1,3})\b/.exec(trimmed);
  if (pairMatch) {
    return {
      code: defaultCode,
      poleIndex: pairMatch[1],
      poleTotal: pairMatch[2],
      bottomText: '',
    };
  }

  // Match single pole number anywhere (e.g. "Tiang 28", "T-12", "28")
  const singleNumMatch = /\b(\d{1,4})\b/.exec(trimmed);
  const heightMatch = /\b(9|11|12|13|14)\s*m\b/i.exec(trimmed);
  const poleIndex = singleNumMatch ? singleNumMatch[1] : String(fallbackIndex);
  const poleTotal = heightMatch ? heightMatch[1] : defaultHeight || '12';

  // Short code if non-numeric text looks like TM1 / TR2 / GD1
  const codeMatch = /\b(TM\d*|TR\d*|GD\d*)\b/i.exec(trimmed);
  const code = codeMatch ? codeMatch[1].toUpperCase() : defaultCode;

  return {
    code,
    poleIndex,
    poleTotal,
    bottomText: '',
  };
}

export async function parseAsbuiltKmlOrKmzFile(file: File): Promise<ParsedKmlPreview> {
  const lower = file.name.toLowerCase();
  let kmlText = '';

  if (lower.endsWith('.kmz')) {
    const zip = await JSZip.loadAsync(file);
    const kmlEntry =
      zip.file('doc.kml') ||
      Object.values(zip.files).find((f) => !f.dir && f.name.toLowerCase().endsWith('.kml'));
    if (!kmlEntry) {
      throw new Error('File KMZ tidak berisi dokumen .kml');
    }
    kmlText = await kmlEntry.async('string');
  } else if (lower.endsWith('.kml') || lower.endsWith('.xml')) {
    kmlText = await file.text();
  } else {
    throw new Error('Format file harus .kml atau .kmz');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(kmlText, 'text/xml');
  const placemarks = doc.getElementsByTagName('Placemark');

  const points: ParsedKmlPointFeature[] = [];
  const lines: ParsedKmlLineFeature[] = [];

  for (let i = 0; i < placemarks.length; i++) {
    const pm = placemarks[i];
    const name = (pm.getElementsByTagName('name')[0]?.textContent || `Titik ${i + 1}`).trim();
    const desc = (pm.getElementsByTagName('description')[0]?.textContent || '').trim();
    const combinedText = `${name} ${desc}`;

    // Extract ALL <Point> elements (works inside MultiGeometry too)
    const ptNodes = pm.getElementsByTagName('Point');
    for (let p = 0; p < ptNodes.length; p++) {
      const coordEl = ptNodes[p].getElementsByTagName('coordinates')[0];
      if (!coordEl?.textContent) continue;
      const parsed = parseKmlCoordString(coordEl.textContent);
      if (parsed.length > 0) {
        points.push({
          name,
          description: desc,
          lat: parsed[0].lat,
          lng: parsed[0].lng,
          kindHint: detectNodeKindFromText(combinedText),
        });
      }
    }

    // Extract ALL <LineString> elements (works inside MultiGeometry too)
    const lineNodes = pm.getElementsByTagName('LineString');
    for (let l = 0; l < lineNodes.length; l++) {
      const coordEl = lineNodes[l].getElementsByTagName('coordinates')[0];
      if (!coordEl?.textContent) continue;
      const coords = parseKmlCoordString(coordEl.textContent);
      if (coords.length >= 2) {
        lines.push({
          name,
          description: desc,
          coords,
          isRoad: detectIsRoadFromText(combinedText),
          lineKindHint: detectLineKindFromText(combinedText),
        });
      }
    }

    // Extract <gx:Track> coordinates if present
    const trackNodes = pm.getElementsByTagName('gx:Track');
    for (let t = 0; t < trackNodes.length; t++) {
      const gxCoords = trackNodes[t].getElementsByTagName('gx:coord');
      const coords: Array<{ lat: number; lng: number }> = [];
      for (let c = 0; c < gxCoords.length; c++) {
        const parts = (gxCoords[c].textContent || '').trim().split(/\s+/).map(Number);
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          coords.push({ lng: parts[0], lat: parts[1] });
        }
      }
      if (coords.length >= 2) {
        lines.push({
          name,
          description: desc,
          coords,
          isRoad: detectIsRoadFromText(combinedText),
          lineKindHint: detectLineKindFromText(combinedText),
        });
      }
    }
  }

  if (points.length === 0 && lines.length === 0) {
    throw new Error('Tidak ada koordinat Point atau LineString yang ditemukan di file KML/KMZ.');
  }

  let totalTrackMeters = 0;
  for (const ln of lines) {
    for (let k = 1; k < ln.coords.length; k++) {
      totalTrackMeters += haversineMeters(ln.coords[k - 1], ln.coords[k]);
    }
  }

  if (totalTrackMeters === 0 && points.length >= 2) {
    for (let k = 1; k < points.length; k++) {
      totalTrackMeters += haversineMeters(points[k - 1], points[k]);
    }
  }

  const roadCount = lines.filter((l) => l.isRoad).length;
  const networkLineCount = lines.length - roadCount;

  return {
    fileName: file.name,
    points,
    lines,
    roadCount,
    networkLineCount,
    totalTrackMeters: Math.round(totalTrackMeters),
  };
}

function downsampleLineForRoad(
  pts: Array<{ x: number; y: number; lat?: number; lng?: number }>,
  minPxGap = 12
): AsbuiltRoadPoint[] {
  const pick = (p: { x: number; y: number; lat?: number; lng?: number }): AsbuiltRoadPoint => ({
    x: Math.round(p.x),
    y: Math.round(p.y),
    ...(p.lat !== undefined && p.lng !== undefined ? { lat: p.lat, lng: p.lng } : {}),
  });
  if (pts.length <= 2) return pts.map(pick);
  const out: AsbuiltRoadPoint[] = [pick(pts[0])];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= minPxGap) {
      out.push(pick(pts[i]));
    }
  }
  out.push(pick(pts[pts.length - 1]));
  return out;
}

export function convertKmlPreviewToAsbuilt(
  preview: ParsedKmlPreview,
  options: AsbuiltKmlImportOptions
): ConvertedAsbuiltFromKml {
  const { canvasWidth, canvasHeight } = options;

  // Gather all coordinates for unified bounding box projection
  const allCoords: Array<{ lat: number; lng: number }> = [];
  preview.points.forEach((p) => allCoords.push({ lat: p.lat, lng: p.lng }));
  preview.lines.forEach((l) => l.coords.forEach((c) => allCoords.push(c)));

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const c of allCoords) {
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lng < minLng) minLng = c.lng;
    if (c.lng > maxLng) maxLng = c.lng;
  }

  const centerLat = allCoords.length > 0 && Number.isFinite(minLat) ? (minLat + maxLat) / 2 : -5.6;
  const centerLng = allCoords.length > 0 && Number.isFinite(minLng) ? (minLng + maxLng) / 2 : 132.7;

  let fitZoom = 17;
  if (allCoords.length > 0 && Number.isFinite(minLat) && Number.isFinite(maxLng)) {
    const nw0 = latLngToWorldPixel(maxLat, minLng, 0);
    const se0 = latLngToWorldPixel(minLat, maxLng, 0);
    const spanX0 = Math.max(1e-7, Math.abs(se0.x - nw0.x));
    const spanY0 = Math.max(1e-7, Math.abs(se0.y - nw0.y));
    const zoomX = Math.log2((canvasWidth * 0.78) / spanX0);
    const zoomY = Math.log2((canvasHeight * 0.78) / spanY0);
    const rawFit = Math.min(zoomX, zoomY);
    fitZoom = Number.isFinite(rawFit) ? Math.max(12, Math.min(19.5, Number(rawFit.toFixed(2)))) : 17;
  }

  const worldCenter = latLngToWorldPixel(centerLat, centerLng, fitZoom);
  const project = (c: { lat: number; lng: number }): { x: number; y: number } => {
    const wp = latLngToWorldPixel(c.lat, c.lng, fitZoom);
    return {
      x: Math.round(canvasWidth / 2 + (wp.x - worldCenter.x)),
      y: Math.round(canvasHeight / 2 + (wp.y - worldCenter.y)),
    };
  };

  const stamp = Date.now().toString().slice(-6);
  const nodes: AsbuiltNode[] = [];
  const lines: AsbuiltLine[] = [];
  const roads: AsbuiltRoadPath[] = [];
  let totalMeters = 0;

  // 1. Convert explicit Point placemarks into poles (cap at 280 for Firestore rules limit 300)
  preview.points.slice(0, 280).forEach((pt, idx) => {
    const pos = project(pt);
    const kind = pt.kindHint || options.defaultNodeKind;
    const parts = parsePoleLabelParts(pt.name, idx + 1, options.defaultPoleHeight, kind);
    nodes.push({
      id: `N-KML-${stamp}-${idx + 1}`,
      kind,
      workStatus: options.workStatus,
      x: pos.x,
      y: pos.y,
      code: parts.code,
      poleIndex: parts.poleIndex,
      poleTotal: parts.poleTotal,
      label: pt.name,
      hasGrounding: false,
      groundingDir: 'bottom',
      calloutDx: 0,
      calloutDy: idx % 2 === 0 ? -36 : 36,
      calloutStyle: options.calloutStyle,
      balloonBottomText: parts.bottomText,
      balloonColor: options.balloonColor,
      lat: pt.lat,
      lng: pt.lng,
    });
  });

  // 2. Process explicit Road LineStrings (styled as flexible smooth gray road corridors)
  preview.lines
    .filter((l) => l.isRoad)
    .slice(0, 40)
    .forEach((roadLine, idx) => {
      const projectedPts = downsampleLineForRoad(
        roadLine.coords.map((c) => {
          const p = project(c);
          return { x: p.x, y: p.y, lat: c.lat, lng: c.lng };
        }),
        10
      );
      if (projectedPts.length >= 2) {
        roads.push({
          id: `RD-KML-${stamp}-${idx + 1}`,
          name: roadLine.name || `Jalan ${idx + 1}`,
          points: projectedPts,
          width: 24,
          showCenterline: false,
          color: '#CBD5E1',
          borderColor: '#94A3B8',
          smoothCurve: true,
          opacity: 0.9,
        });
      }
    });

  // 3. Process Network LineStrings & Auto-Extract Poles if needed
  const networkLines = preview.lines.filter((l) => !l.isRoad);

  // If no Point placemarks exist and createPolesFromLineVertices is on, extract pole nodes from track vertices
  if (nodes.length === 0 && networkLines.length > 0 && options.createPolesFromLineVertices) {
    let poleCounter = 1;
    networkLines.forEach((nl) => {
      // Collapse vertices closer than 15 meters so dense GPS tracks create realistic spans
      const kept: Array<{ lat: number; lng: number }> = [];
      for (const c of nl.coords) {
        if (kept.length === 0 || haversineMeters(kept[kept.length - 1], c) >= 15) {
          kept.push(c);
        }
      }
      if (
        nl.coords.length >= 2 &&
        kept.length > 0 &&
        haversineMeters(kept[kept.length - 1], nl.coords[nl.coords.length - 1]) > 5
      ) {
        kept.push(nl.coords[nl.coords.length - 1]);
      }

      kept.slice(0, 260 - nodes.length).forEach((coord) => {
        const pos = project(coord);
        const idxNum = poleCounter++;
        nodes.push({
          id: `N-KML-${stamp}-${idxNum}`,
          kind: options.defaultNodeKind,
          workStatus: options.workStatus,
          x: pos.x,
          y: pos.y,
          code: options.defaultNodeKind === 'tiang-tm' ? 'TM1' : 'TR1',
          poleIndex: String(idxNum),
          poleTotal: options.defaultPoleHeight || '12',
          hasGrounding: false,
          groundingDir: 'bottom',
          calloutDx: 0,
          calloutDy: idxNum % 2 === 1 ? -36 : 36,
          calloutStyle: options.calloutStyle,
          balloonBottomText: '',
          balloonColor: options.balloonColor,
          lat: coord.lat,
          lng: coord.lng,
        });
      });
    });
  }

  // 3b. Ensure flexible gray road corridor exists early so pole auto-snapping can align to it
  if (options.autoGenerateRoad && roads.length === 0) {
    if (networkLines.length > 0) {
      networkLines.slice(0, 15).forEach((nl, idx) => {
        const roadPts = downsampleLineForRoad(
          nl.coords.map((c) => {
            const p = project(c);
            return { x: p.x, y: p.y, lat: c.lat, lng: c.lng };
          }),
          14
        );
        if (roadPts.length >= 2) {
          roads.push({
            id: `RD-AUTO-${stamp}-${idx + 1}`,
            name: nl.name || 'Bentangan Jalan Eksisting',
            points: roadPts,
            width: 24,
            showCenterline: false,
            color: '#CBD5E1',
            borderColor: '#94A3B8',
            smoothCurve: true,
            opacity: 0.9,
          });
        }
      });
    } else if (nodes.length >= 2) {
      const orderedForRoad = sortNodesByNearestNeighbor(nodes);
      const roadPts = downsampleLineForRoad(
        orderedForRoad.map((n) => ({ x: n.x, y: n.y, lat: n.lat, lng: n.lng })),
        14
      );
      if (roadPts.length >= 2) {
        roads.push({
          id: `RD-AUTO-${stamp}-1`,
          name: 'Bentangan Jalan Eksisting',
          points: roadPts,
          width: 24,
          showCenterline: false,
          color: '#CBD5E1',
          borderColor: '#94A3B8',
          smoothCurve: true,
          opacity: 0.9,
        });
      }
    }
  }

  // 3c. Auto-Snap Pole Coordinates onto Imported/Generated Road Polylines for Accurate Placement
  if (options.snapPolesToRoad !== false && roads.length > 0 && nodes.length > 0) {
    const maxSnapDistPx = Math.max(45, Math.min(canvasWidth, canvasHeight) * 0.14);
    const snapOffsetPx = options.snapOffsetPx ?? 0;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const snapped = snapSvgPointToRoads(
        { x: nd.x, y: nd.y },
        roads,
        maxSnapDistPx,
        snapOffsetPx
      );
      if (snapped) {
        nd.x = Math.max(20, Math.min(canvasWidth - 20, snapped.x));
        nd.y = Math.max(20, Math.min(canvasHeight - 20, snapped.y));
        if (snapped.lat !== undefined && snapped.lng !== undefined) {
          nd.lat = snapped.lat;
          nd.lng = snapped.lng;
        }
      }
    }
  }

  // Helper to find closest AsbuiltNode within pixel/meter tolerance
  const findNearestNode = (coord: { lat: number; lng: number }, pos: { x: number; y: number }): AsbuiltNode | undefined => {
    let best: AsbuiltNode | undefined;
    let bestScore = Infinity;
    for (const nd of nodes) {
      if (nd.lat !== undefined && nd.lng !== undefined) {
        const dMeters = haversineMeters(coord, { lat: nd.lat, lng: nd.lng });
        if (dMeters <= 28 && dMeters < bestScore) {
          bestScore = dMeters;
          best = nd;
        }
      } else {
        const dPx = Math.hypot(nd.x - pos.x, nd.y - pos.y);
        if (dPx <= 22 && dPx < bestScore) {
          bestScore = dPx;
          best = nd;
        }
      }
    }
    return best;
  };

  let lineSeq = 1;
  const connectedNodeIds = new Set<string>();

  if (networkLines.length > 0) {
    networkLines.forEach((nl) => {
      const kind = nl.lineKindHint || options.defaultLineKind;
      // Reduce overly dense GPS vertices while preserving path bends & snapped poles
      const vertices: Array<{ lat: number; lng: number }> = [];
      for (let i = 0; i < nl.coords.length; i++) {
        const c = nl.coords[i];
        if (
          i === 0 ||
          i === nl.coords.length - 1 ||
          haversineMeters(vertices[vertices.length - 1], c) >= 12
        ) {
          vertices.push(c);
        }
      }

      for (let k = 1; k < vertices.length && lines.length < 380; k++) {
        const c1 = vertices[k - 1];
        const c2 = vertices[k];
        const p1 = project(c1);
        const p2 = project(c2);
        const n1 = findNearestNode(c1, p1);
        const n2 = findNearestNode(c2, p2);
        if (n1 && n2 && n1.id === n2.id) continue;

        // Check if any pole nodes lie along this segment between p1 and p2
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const segLenSq = dx * dx + dy * dy;
        const intermediate: Array<{ node: AsbuiltNode; t: number }> = [];

        if (segLenSq > 25 && nodes.length > 0) {
          const segLen = Math.sqrt(segLenSq);
          for (const nd of nodes) {
            if (nd.id === n1?.id || nd.id === n2?.id) continue;
            const t = ((nd.x - p1.x) * dx + (nd.y - p1.y) * dy) / segLenSq;
            if (t > 0.02 && t < 0.98) {
              const projX = p1.x + t * dx;
              const projY = p1.y + t * dy;
              const perpPx = Math.hypot(nd.x - projX, nd.y - projY);
              const geoClose =
                nd.lat !== undefined && nd.lng !== undefined
                  ? haversineMeters(
                      { lat: c1.lat + t * (c2.lat - c1.lat), lng: c1.lng + t * (c2.lng - c1.lng) },
                      { lat: nd.lat, lng: nd.lng }
                    ) <= 30
                  : false;
              if (perpPx <= Math.max(22, segLen * 0.1) || geoClose) {
                intermediate.push({ node: nd, t });
              }
            }
          }
          intermediate.sort((a, b) => a.t - b.t);
        }

        const chain: Array<{ x: number; y: number; node?: AsbuiltNode; coord: { lat: number; lng: number } }> = [
          { x: n1 ? n1.x : p1.x, y: n1 ? n1.y : p1.y, node: n1, coord: n1?.lat !== undefined && n1?.lng !== undefined ? { lat: n1.lat, lng: n1.lng } : c1 },
          ...intermediate.map((item) => ({
            x: item.node.x,
            y: item.node.y,
            node: item.node,
            coord:
              item.node.lat !== undefined && item.node.lng !== undefined
                ? { lat: item.node.lat, lng: item.node.lng }
                : { lat: c1.lat + item.t * (c2.lat - c1.lat), lng: c1.lng + item.t * (c2.lng - c1.lng) },
          })),
          { x: n2 ? n2.x : p2.x, y: n2 ? n2.y : p2.y, node: n2, coord: n2?.lat !== undefined && n2?.lng !== undefined ? { lat: n2.lat, lng: n2.lng } : c2 },
        ];

        for (let m = 1; m < chain.length && lines.length < 380; m++) {
          const prevPt = chain[m - 1];
          const currPt = chain[m];
          if (prevPt.node && currPt.node && prevPt.node.id === currPt.node.id) continue;
          const spanM = Math.round(haversineMeters(prevPt.coord, currPt.coord));
          totalMeters += spanM;

          if (prevPt.node) connectedNodeIds.add(prevPt.node.id);
          if (currPt.node) connectedNodeIds.add(currPt.node.id);

          lines.push({
            id: `L-KML-${stamp}-${lineSeq++}`,
            kind,
            workStatus: options.workStatus,
            fromNodeId: prevPt.node?.id,
            toNodeId: currPt.node?.id,
            x1: prevPt.x,
            y1: prevPt.y,
            x2: currPt.x,
            y2: currPt.y,
            label: '',
            lengthMeters: options.autoSpanMeters && spanM > 0 ? spanM : undefined,
          });
        }
      }
    });
  }

  // Fallback / supplement: connect consecutive ordered poles if no network lines OR unconnected poles remain
  if (options.connectPolesSequentially && nodes.length >= 2) {
    const unconnectedNodes =
      lines.length === 0
        ? sortNodesByNearestNeighbor(nodes)
        : sortNodesByNearestNeighbor(nodes.filter((n) => !connectedNodeIds.has(n.id)));

    if (lines.length === 0 && unconnectedNodes.length >= 2) {
      for (let i = 1; i < unconnectedNodes.length && lines.length < 380; i++) {
        const prev = unconnectedNodes[i - 1];
        const curr = unconnectedNodes[i];
        const spanM =
          prev.lat !== undefined &&
          prev.lng !== undefined &&
          curr.lat !== undefined &&
          curr.lng !== undefined
            ? Math.max(
                1,
                Math.round(
                  haversineMeters({ lat: prev.lat, lng: prev.lng }, { lat: curr.lat, lng: curr.lng })
                )
              )
            : 0;
        totalMeters += spanM;
        lines.push({
          id: `L-KML-${stamp}-${lineSeq++}`,
          kind: options.defaultLineKind,
          workStatus: options.workStatus,
          fromNodeId: prev.id,
          toNodeId: curr.id,
          x1: prev.x,
          y1: prev.y,
          x2: curr.x,
          y2: curr.y,
          label: '',
          lengthMeters: options.autoSpanMeters && spanM > 0 ? spanM : undefined,
        });
      }
    }
  }

  // 4. Smart perpendicular balloon offsets along cable / road direction to avoid overlapping
  const orderedForCallout = sortNodesByNearestNeighbor(nodes);
  const offsetMap = new Map<string, { dx: number; dy: number }>();
  orderedForCallout.forEach((node, idx) => {
    let dirX = 1;
    let dirY = 0;
    const prev = orderedForCallout[idx - 1];
    const next = orderedForCallout[idx + 1];
    if (prev && next) {
      dirX = next.x - prev.x;
      dirY = next.y - prev.y;
    } else if (next) {
      dirX = next.x - node.x;
      dirY = next.y - node.y;
    } else if (prev) {
      dirX = node.x - prev.x;
      dirY = node.y - prev.y;
    }
    const mag = Math.hypot(dirX, dirY) || 1;
    const perpX = -dirY / mag;
    const perpY = dirX / mag;
    const side = idx % 2 === 0 ? -1 : 1;
    const dist = options.calloutStyle === 'balon' ? 35 : 30;
    offsetMap.set(node.id, {
      dx: Math.round(perpX * side * dist),
      dy: Math.round(perpY * side * dist),
    });
  });
  nodes.forEach((node) => {
    const off = offsetMap.get(node.id);
    if (off) {
      node.calloutDx = off.dx;
      node.calloutDy = off.dy;
    }
  });

  let mapAnchor: AsbuiltMapGeoAnchor | undefined;
  if (allCoords.length > 0 && Number.isFinite(minLat) && Number.isFinite(maxLng)) {
    mapAnchor = {
      enabled: true,
      showMap: options.showMapAfterImport !== false,
      centerLat,
      centerLng,
      zoom: fitZoom,
      mapTypeId: 'satellite',
      mapOpacity: 0.85,
    };
  }

  return {
    nodes,
    lines,
    roads,
    totalMeters,
    mapAnchor,
  };
}
