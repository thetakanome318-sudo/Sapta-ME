import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { MapPoint, MapPointCategory, MapTrack, MapTrackPoint } from '../types';
import { calcPathDistanceMeters, formatDistance } from './geoUtils';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getKmlColorForCategory(category?: MapPointCategory): string {
  // KML color format: aabbggrr
  switch (category) {
    case 'Tiang':
      return 'fff6823b'; // sky/blue
    case 'Gardu':
      return 'fff65c8b'; // violet
    case 'Trafo':
      return 'ff1673f9'; // orange
    case 'Kendala':
      return 'ff5e3ff4'; // rose/red
    default:
      return 'ff0b9ef5'; // amber
  }
}

function sanitizeSpbjId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, 128);
}

export function buildKmlDocument(
  points: MapPoint[],
  tracks: MapTrack[],
  activeMeasurePath: { lat: number; lng: number }[] = [],
  documentName = 'Map Maker GPS - PT Sapta Manunggal Karya ME',
  spbjLabelMap: Record<string, string> = {}
): string {
  const waypointPlacemarks = points
    .map((p) => {
      const alt = typeof p.altitude === 'number' ? p.altitude : 0;
      const cat = p.category || 'Waypoint';
      const spbjLabel = p.spbjId ? spbjLabelMap[p.spbjId] || p.spbjId : '';
      const descParts = [
        ...(spbjLabel ? [`SPBJ: ${spbjLabel}`] : []),
        `Kategori: ${cat}`,
        `Koordinat: ${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`,
        `Waktu: ${new Date(p.timestamp).toLocaleString('id-ID')}`,
      ];
      if (typeof p.accuracy === 'number') descParts.push(`Akurasi GPS: ±${Math.round(p.accuracy)} m`);
      if (p.description) descParts.push(`Catatan: ${p.description}`);

      const spbjDataXml = p.spbjId
        ? `\n        <Data name="spbjId"><value>${escapeXml(p.spbjId)}</value></Data>`
        : '';

      return `    <Placemark>
      <name>${escapeXml(p.name)}</name>
      <description>${escapeXml(descParts.join('\n'))}</description>
      <Style>
        <IconStyle>
          <color>${getKmlColorForCategory(cat)}</color>
          <scale>1.1</scale>
          <Icon><href>http://maps.google.com/mapfiles/kml/paddle/ylw-circle.png</href></Icon>
        </IconStyle>
      </Style>
      <ExtendedData>
        <Data name="category"><value>${escapeXml(cat)}</value></Data>
        <Data name="timestamp"><value>${escapeXml(p.timestamp)}</value></Data>${spbjDataXml}
      </ExtendedData>
      <Point>
        <coordinates>${p.lng},${p.lat},${alt}</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  const allTracks: MapTrack[] = [...tracks];
  if (activeMeasurePath.length >= 2) {
    allTracks.unshift({
      id: `MEASURE-ACTIVE-${Date.now()}`,
      name: 'Pengukuran Jarak Aktif',
      points: activeMeasurePath,
      distanceMeters: calcPathDistanceMeters(activeMeasurePath),
      timestamp: new Date().toISOString(),
      type: 'Measurement',
      description: 'Jalur pengukuran aktif saat ekspor',
    });
  }

  const trackPlacemarks = allTracks
    .filter((t) => t.points.length >= 2)
    .map((t) => {
      const coordsStr = t.points
        .map((pt) => `${pt.lng},${pt.lat},${typeof pt.altitude === 'number' ? pt.altitude : 0}`)
        .join(' ');
      const lineColor = t.type === 'Tracklog' ? 'ff81b910' : 'fff6823b'; // emerald or blue
      const spbjLabel = t.spbjId ? spbjLabelMap[t.spbjId] || t.spbjId : '';
      const desc = `${spbjLabel ? `SPBJ: ${spbjLabel} | ` : ''}Tipe: ${t.type} | Panjang: ${formatDistance(t.distanceMeters)} (${t.distanceMeters.toFixed(1)} m)${
        t.description ? ` | ${t.description}` : ''
      }`;
      const spbjDataXml = t.spbjId
        ? `\n      <ExtendedData><Data name="spbjId"><value>${escapeXml(t.spbjId)}</value></Data></ExtendedData>`
        : '';

      return `    <Placemark>
      <name>${escapeXml(t.name)}</name>
      <description>${escapeXml(desc)}</description>${spbjDataXml}
      <Style>
        <LineStyle>
          <color>${lineColor}</color>
          <width>4</width>
        </LineStyle>
      </Style>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>${coordsStr}</coordinates>
      </LineString>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(documentName)}</name>
    <description>Diekspor dari Map Maker GPS (Online &amp; Offline) PT Sapta Manunggal Karya</description>
    <Folder>
      <name>Waypoints (${points.length})</name>
${waypointPlacemarks}
    </Folder>
    <Folder>
      <name>Jalur &amp; Pengukuran Jarak (${allTracks.length})</name>
${trackPlacemarks}
    </Folder>
  </Document>
</kml>`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMapToKML(
  points: MapPoint[],
  tracks: MapTrack[],
  activeMeasurePath: { lat: number; lng: number }[] = [],
  baseFilename = `map_maker_garmin_${new Date().toISOString().slice(0, 10)}`,
  documentName?: string,
  spbjLabelMap: Record<string, string> = {}
): void {
  const kmlContent = buildKmlDocument(
    points,
    tracks,
    activeMeasurePath,
    documentName || 'Map Maker GPS - PT Sapta Manunggal Karya ME',
    spbjLabelMap
  );
  const blob = new Blob([kmlContent], { type: 'application/vnd.google-earth.kml+xml;charset=utf-8' });
  triggerDownload(blob, `${baseFilename}.kml`);
}

export async function exportMapToKMZ(
  points: MapPoint[],
  tracks: MapTrack[],
  activeMeasurePath: { lat: number; lng: number }[] = [],
  baseFilename = `map_maker_garmin_${new Date().toISOString().slice(0, 10)}`,
  documentName?: string,
  spbjLabelMap: Record<string, string> = {}
): Promise<void> {
  const kmlContent = buildKmlDocument(
    points,
    tracks,
    activeMeasurePath,
    documentName || 'Map Maker GPS - PT Sapta Manunggal Karya ME',
    spbjLabelMap
  );
  const zip = new JSZip();
  zip.file('doc.kml', kmlContent);
  const kmzBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerDownload(kmzBlob, `${baseFilename}.kmz`);
}

export function buildGeoJsonDocument(
  points: MapPoint[],
  tracks: MapTrack[],
  activeMeasurePath: { lat: number; lng: number }[] = [],
  spbjLabelMap: Record<string, string> = {}
): string {
  const features: Record<string, unknown>[] = [];

  for (const p of points) {
    const coords = typeof p.altitude === 'number' ? [p.lng, p.lat, p.altitude] : [p.lng, p.lat];
    features.push({
      type: 'Feature',
      id: p.id,
      properties: {
        name: p.name,
        category: p.category || 'Waypoint',
        type: p.type,
        spbjId: p.spbjId || null,
        spbj: p.spbjId ? spbjLabelMap[p.spbjId] || p.spbjId : null,
        accuracy: typeof p.accuracy === 'number' ? p.accuracy : null,
        timestamp: p.timestamp,
        description: p.description || null,
      },
      geometry: {
        type: 'Point',
        coordinates: coords,
      },
    });
  }

  const allTracks: MapTrack[] = [...tracks];
  if (activeMeasurePath.length >= 2) {
    allTracks.unshift({
      id: `MEASURE-ACTIVE-${Date.now()}`,
      name: 'Pengukuran Jarak Aktif',
      points: activeMeasurePath,
      distanceMeters: calcPathDistanceMeters(activeMeasurePath),
      timestamp: new Date().toISOString(),
      type: 'Measurement',
      description: 'Jalur pengukuran aktif saat ekspor',
    });
  }

  for (const t of allTracks) {
    if (t.points.length < 2) continue;
    features.push({
      type: 'Feature',
      id: t.id,
      properties: {
        name: t.name,
        type: t.type,
        distanceMeters: Math.round(t.distanceMeters * 100) / 100,
        spbjId: t.spbjId || null,
        spbj: t.spbjId ? spbjLabelMap[t.spbjId] || t.spbjId : null,
        timestamp: t.timestamp,
        description: t.description || null,
      },
      geometry: {
        type: 'LineString',
        coordinates: t.points.map((pt) =>
          typeof pt.altitude === 'number' ? [pt.lng, pt.lat, pt.altitude] : [pt.lng, pt.lat]
        ),
      },
    });
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features,
    },
    null,
    2
  );
}

export function exportMapToGeoJSON(
  points: MapPoint[],
  tracks: MapTrack[],
  activeMeasurePath: { lat: number; lng: number }[] = [],
  baseFilename = `map_maker_garmin_${new Date().toISOString().slice(0, 10)}`,
  spbjLabelMap: Record<string, string> = {}
): void {
  const geojson = buildGeoJsonDocument(points, tracks, activeMeasurePath, spbjLabelMap);
  const blob = new Blob([geojson], { type: 'application/geo+json;charset=utf-8' });
  triggerDownload(blob, `${baseFilename}.geojson`);
}

function sanitizeName(raw: unknown, fallback: string): string {
  const str = typeof raw === 'string' ? raw.trim() : raw != null ? String(raw).trim() : '';
  const finalStr = str || fallback;
  return finalStr.slice(0, 200);
}

function sanitizeDescription(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, 1000);
}

function normalizeCategory(raw: unknown): MapPointCategory {
  if (typeof raw !== 'string') return 'Waypoint';
  const v = raw.trim().toLowerCase();
  if (v === 'tiang' || v.includes('pole')) return 'Tiang';
  if (v === 'gardu' || v.includes('substation')) return 'Gardu';
  if (v === 'trafo' || v.includes('transformer')) return 'Trafo';
  if (v === 'kendala' || v.includes('hazard') || v.includes('obstacle') || v.includes('issue')) {
    return 'Kendala';
  }
  return 'Waypoint';
}

function downsampleTrackPoints(points: MapTrackPoint[], maxPoints = 2500): MapTrackPoint[] {
  if (points.length <= maxPoints) return points;
  const sampled: MapTrackPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    sampled.push(points[Math.round(i * step)]);
  }
  sampled.push(points[points.length - 1]);
  return sampled;
}

function parseCoordinateTuples(coordText: string): MapTrackPoint[] {
  const tokens = coordText.trim().split(/\s+/);
  const coords: MapTrackPoint[] = [];
  for (const token of tokens) {
    const parts = token.split(',');
    if (parts.length < 2) continue;
    const lng = parseFloat(parts[0]);
    const lat = parseFloat(parts[1]);
    const alt = parts.length >= 3 ? parseFloat(parts[2]) : undefined;
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      coords.push({
        lat,
        lng,
        altitude: alt !== undefined && !Number.isNaN(alt) ? alt : undefined,
      });
    }
  }
  return coords;
}

export function parseKmlText(kmlText: string, defaultSpbjId?: string): { points: MapPoint[]; tracks: MapTrack[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(kmlText, 'text/xml');
  const placemarks = doc.getElementsByTagName('Placemark');
  const points: MapPoint[] = [];
  const tracks: MapTrack[] = [];
  const now = Date.now();
  const fallbackSpbj = sanitizeSpbjId(defaultSpbjId);

  for (let i = 0; i < placemarks.length; i++) {
    const pm = placemarks[i];
    const name = sanitizeName(pm.getElementsByTagName('name')[0]?.textContent, `Titik Impor ${i + 1}`);
    const desc = sanitizeDescription(pm.getElementsByTagName('description')[0]?.textContent);

    let category: MapPointCategory = 'Waypoint';
    let parsedSpbjId: string | undefined = fallbackSpbj;
    const dataNodes = pm.getElementsByTagName('Data');
    for (let d = 0; d < dataNodes.length; d++) {
      const attrName = dataNodes[d].getAttribute('name');
      const val = dataNodes[d].getElementsByTagName('value')[0]?.textContent;
      if (attrName === 'category') {
        category = normalizeCategory(val);
      } else if (attrName === 'spbjId') {
        parsedSpbjId = sanitizeSpbjId(val) || fallbackSpbj;
      }
    }

    // Check Point
    const pointNode = pm.getElementsByTagName('Point')[0];
    if (pointNode) {
      const coordNode = pointNode.getElementsByTagName('coordinates')[0];
      if (coordNode?.textContent) {
        const parsed = parseCoordinateTuples(coordNode.textContent);
        if (parsed.length > 0) {
          points.push({
            id: `WP-IMP-${now}-${i}`,
            spbjId: parsedSpbjId,
            name,
            lat: parsed[0].lat,
            lng: parsed[0].lng,
            altitude: parsed[0].altitude,
            timestamp: new Date().toISOString(),
            type: 'Waypoint',
            category,
            description: desc,
          });
        }
      }
    }

    // Check LineString
    const lineNode = pm.getElementsByTagName('LineString')[0];
    if (lineNode) {
      const coordNode = lineNode.getElementsByTagName('coordinates')[0];
      if (coordNode?.textContent) {
        const parsed = downsampleTrackPoints(parseCoordinateTuples(coordNode.textContent));
        if (parsed.length >= 2) {
          tracks.push({
            id: `TRK-IMP-${now}-${i}`,
            spbjId: parsedSpbjId,
            name,
            points: parsed,
            distanceMeters: calcPathDistanceMeters(parsed),
            timestamp: new Date().toISOString(),
            type: 'Tracklog',
            description: desc,
          });
        }
      }
    }
  }

  return { points, tracks };
}

function toValidTrackPoint(coord: unknown): MapTrackPoint | null {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lng = Number(coord[0]);
  const lat = Number(coord[1]);
  const alt = coord.length >= 3 && coord[2] !== null && coord[2] !== undefined ? Number(coord[2]) : undefined;
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return {
    lat,
    lng,
    altitude: alt !== undefined && Number.isFinite(alt) ? alt : undefined,
  };
}

function toValidTrackPoints(coords: unknown): MapTrackPoint[] {
  if (!Array.isArray(coords)) return [];
  const list: MapTrackPoint[] = [];
  for (const c of coords) {
    const pt = toValidTrackPoint(c);
    if (pt) list.push(pt);
  }
  return downsampleTrackPoints(list);
}

function extractGeoJsonDescription(props: Record<string, unknown> | null | undefined): string | undefined {
  if (!props || typeof props !== 'object') return undefined;
  const direct =
    props.description ?? props.desc ?? props.notes ?? props.catatan ?? props.keterangan ?? props.remark;
  if (typeof direct === 'string' && direct.trim()) {
    return sanitizeDescription(direct);
  }
  // Summarize non-name scalar attributes from GIS layers
  const ignoredKeys = new Set(['name', 'Name', 'NAME', 'title', 'label', 'nama', 'category', 'kategori']);
  const summary = Object.entries(props)
    .filter(([k, v]) => !ignoredKeys.has(k) && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'))
    .slice(0, 8)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' | ');
  return sanitizeDescription(summary);
}

export function parseGeoJsonText(jsonText: string, defaultSpbjId?: string): { points: MapPoint[]; tracks: MapTrack[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Format file GeoJSON tidak valid (JSON rusak).');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur GeoJSON tidak dikenali.');
  }

  const points: MapPoint[] = [];
  const tracks: MapTrack[] = [];
  const baseTime = Date.now();
  const fallbackSpbj = sanitizeSpbjId(defaultSpbjId);
  let seq = 0;

  const processGeometry = (
    geometry: Record<string, unknown> | null | undefined,
    props: Record<string, unknown> | null | undefined,
    fallbackId?: string | number
  ) => {
    if (!geometry || typeof geometry !== 'object') return;
    const geomType = geometry.type;
    const rawName =
      props?.name ??
      props?.Name ??
      props?.NAME ??
      props?.title ??
      props?.label ??
      props?.nama ??
      props?.id ??
      fallbackId;
    const category = normalizeCategory(
      props?.category ?? props?.kategori ?? props?.type ?? props?.jenis ?? props?.asset_type
    );
    const spbjId = sanitizeSpbjId(props?.spbjId ?? props?.spbj_id) || fallbackSpbj;
    const description = extractGeoJsonDescription(props);
    const timestamp = new Date().toISOString();

    if (geomType === 'Point') {
      const pt = toValidTrackPoint(geometry.coordinates);
      if (pt) {
        const idx = seq++;
        points.push({
          id: `WP-GJ-${baseTime}-${idx}`,
          spbjId,
          name: sanitizeName(rawName, `GeoJSON Point ${points.length + 1}`),
          lat: pt.lat,
          lng: pt.lng,
          altitude: pt.altitude,
          timestamp,
          type: 'Waypoint',
          category,
          description,
        });
      }
      return;
    }

    if (geomType === 'MultiPoint' && Array.isArray(geometry.coordinates)) {
      const baseTitle = sanitizeName(rawName, `GeoJSON MultiPoint`);
      geometry.coordinates.forEach((coord, subIdx) => {
        const pt = toValidTrackPoint(coord);
        if (pt) {
          const idx = seq++;
          points.push({
            id: `WP-GJ-${baseTime}-${idx}`,
            spbjId,
            name: sanitizeName(`${baseTitle} #${subIdx + 1}`, `GeoJSON Point ${points.length + 1}`),
            lat: pt.lat,
            lng: pt.lng,
            altitude: pt.altitude,
            timestamp,
            type: 'Waypoint',
            category,
            description,
          });
        }
      });
      return;
    }

    if (geomType === 'LineString') {
      const linePts = toValidTrackPoints(geometry.coordinates);
      if (linePts.length >= 2) {
        const idx = seq++;
        tracks.push({
          id: `TRK-GJ-${baseTime}-${idx}`,
          spbjId,
          name: sanitizeName(rawName, `GeoJSON Jalur ${tracks.length + 1}`),
          points: linePts,
          distanceMeters: calcPathDistanceMeters(linePts),
          timestamp,
          type: 'Tracklog',
          description,
        });
      }
      return;
    }

    if (geomType === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
      const baseTitle = sanitizeName(rawName, `GeoJSON MultiLine`);
      geometry.coordinates.forEach((lineCoords, subIdx) => {
        const linePts = toValidTrackPoints(lineCoords);
        if (linePts.length >= 2) {
          const idx = seq++;
          tracks.push({
            id: `TRK-GJ-${baseTime}-${idx}`,
            spbjId,
            name: sanitizeName(`${baseTitle} #${subIdx + 1}`, `GeoJSON Jalur ${tracks.length + 1}`),
            points: linePts,
            distanceMeters: calcPathDistanceMeters(linePts),
            timestamp,
            type: 'Tracklog',
            description,
          });
        }
      });
      return;
    }

    if (geomType === 'Polygon' && Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0) {
      const exteriorRing = toValidTrackPoints(geometry.coordinates[0]);
      if (exteriorRing.length >= 2) {
        const idx = seq++;
        tracks.push({
          id: `TRK-GJ-${baseTime}-${idx}`,
          spbjId,
          name: sanitizeName(rawName, `GeoJSON Area ${tracks.length + 1}`),
          points: exteriorRing,
          distanceMeters: calcPathDistanceMeters(exteriorRing),
          timestamp,
          type: 'Measurement',
          description: sanitizeDescription(description ? `[Polygon] ${description}` : '[Polygon Area]'),
        });
      }
      return;
    }

    if (geomType === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
      const baseTitle = sanitizeName(rawName, `GeoJSON Area`);
      geometry.coordinates.forEach((polyRings, subIdx) => {
        if (Array.isArray(polyRings) && polyRings.length > 0) {
          const exteriorRing = toValidTrackPoints(polyRings[0]);
          if (exteriorRing.length >= 2) {
            const idx = seq++;
            tracks.push({
              id: `TRK-GJ-${baseTime}-${idx}`,
              spbjId,
              name: sanitizeName(`${baseTitle} #${subIdx + 1}`, `GeoJSON Area ${tracks.length + 1}`),
              points: exteriorRing,
              distanceMeters: calcPathDistanceMeters(exteriorRing),
              timestamp,
              type: 'Measurement',
              description: sanitizeDescription(description ? `[Polygon] ${description}` : '[Polygon Area]'),
            });
          }
        }
      });
      return;
    }

    if (geomType === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
      geometry.geometries.forEach((childGeom, childIdx) => {
        if (childGeom && typeof childGeom === 'object') {
          processGeometry(childGeom as Record<string, unknown>, props, `${fallbackId ?? 'GC'}-${childIdx + 1}`);
        }
      });
    }
  };

  const root = parsed as Record<string, unknown>;
  if (root.type === 'FeatureCollection') {
    if (!Array.isArray(root.features)) {
      throw new Error('GeoJSON FeatureCollection tidak memiliki array features.');
    }
    root.features.forEach((feat, idx) => {
      if (feat && typeof feat === 'object') {
        const f = feat as Record<string, unknown>;
        processGeometry(
          f.geometry as Record<string, unknown> | null | undefined,
          (f.properties as Record<string, unknown> | null | undefined) || undefined,
          (f.id as string | number | undefined) ?? idx + 1
        );
      }
    });
  } else if (root.type === 'Feature') {
    processGeometry(
      root.geometry as Record<string, unknown> | null | undefined,
      (root.properties as Record<string, unknown> | null | undefined) || undefined,
      root.id as string | number | undefined
    );
  } else if (typeof root.type === 'string') {
    processGeometry(root, undefined, 1);
  } else {
    throw new Error('Objek GeoJSON harus bertipe FeatureCollection, Feature, atau Geometry.');
  }

  if (points.length === 0 && tracks.length === 0) {
    throw new Error('File GeoJSON tidak mengandung koordinat Point, LineString, atau Polygon yang valid.');
  }

  return { points, tracks };
}

export async function importGeoFile(
  file: File,
  defaultSpbjId?: string
): Promise<{ points: MapPoint[]; tracks: MapTrack[] }> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.kmz')) {
    const zip = await JSZip.loadAsync(file);
    const kmlEntry =
      zip.file('doc.kml') ||
      Object.values(zip.files).find((f) => !f.dir && f.name.toLowerCase().endsWith('.kml'));
    if (!kmlEntry) {
      throw new Error('File KMZ tidak berisi dokumen .kml');
    }
    const text = await kmlEntry.async('string');
    return parseKmlText(text, defaultSpbjId);
  }

  const text = await file.text();
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    return parseGeoJsonText(text, defaultSpbjId);
  }

  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseGeoJsonText(text, defaultSpbjId);
  }

  return parseKmlText(text, defaultSpbjId);
}

export const importKmlOrKmzFile = importGeoFile;

