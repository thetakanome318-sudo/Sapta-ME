import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Plus, Minus, Compass, Grid, Layers } from 'lucide-react';
import { MapPoint, MapPointCategory, MapTrack, MapTrackPoint } from '../types';
import {
  LatLngPoint,
  calcBearingDegrees,
  calcDistanceMeters,
  formatDistance,
  getCardinalDirection,
  latLngToWorldPixel,
  metersPerPixel,
  worldPixelToLatLng,
} from '../utils/geoUtils';
import {
  OfflineTileLayer,
  buildTileKey,
  getRemoteTileUrl,
  getTileBlobFromCache,
  saveTileBlobToCache,
} from '../utils/offlineTileCache';
import { ElectricalCircuitOverlayData } from '../utils/circuitOverlayUtils';

interface OfflineGarminMapProps {
  center: LatLngPoint;
  zoom: number;
  onCenterChange: (c: LatLngPoint) => void;
  onZoomChange: (z: number) => void;
  points: MapPoint[];
  tracks: MapTrack[];
  measurePath: LatLngPoint[];
  activeTrackPath: MapTrackPoint[];
  userGps: {
    lat: number;
    lng: number;
    accuracy?: number;
    heading?: number | null;
  } | null;
  mode: 'tag' | 'measure' | 'track' | 'view';
  tileLayer: OfflineTileLayer;
  showCircuitOverlay?: boolean;
  circuitOverlayData?: ElectricalCircuitOverlayData;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  isOnline: boolean;
  selectedPointId?: string | null;
  onMapClick: (latLng: LatLngPoint) => void;
  onSelectPoint: (point: MapPoint) => void;
}

const CATEGORY_COLORS: Record<MapPointCategory, string> = {
  Waypoint: '#f59e0b',
  Tiang: '#38bdf8',
  Gardu: '#a855f7',
  Trafo: '#fb923c',
  Kendala: '#f43f5e',
};

const TILE_SIZE = 256;

export const OfflineGarminMap: React.FC<OfflineGarminMapProps> = ({
  center,
  zoom,
  onCenterChange,
  onZoomChange,
  points,
  tracks,
  measurePath,
  activeTrackPath,
  userGps,
  mode,
  tileLayer,
  showCircuitOverlay = false,
  circuitOverlayData,
  showGrid: controlledShowGrid,
  onToggleGrid,
  isOnline,
  selectedPointId,
  onMapClick,
  onSelectPoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 800, height: 600 });
  const [internalShowGrid, setInternalShowGrid] = useState(true);
  const showGrid = controlledShowGrid !== undefined ? controlledShowGrid : internalShowGrid;
  const handleToggleGrid = () => {
    if (onToggleGrid) onToggleGrid();
    else setInternalShowGrid((v) => !v);
  };
  const [hoverLatLng, setHoverLatLng] = useState<LatLngPoint | null>(null);
  const [tileTick, setTileTick] = useState(0);

  // In-memory image bitmap/HTMLImageElement cache keyed by `${layer}/${z}/${x}/${y}`
  const tileImagesRef = useRef<Record<string, HTMLImageElement | 'loading' | 'failed'>>({});
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startCenter: LatLngPoint;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startCenter: center,
    moved: false,
  });

  // ResizeObserver to track canvas container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const loadTileImage = useCallback(
    async (layer: OfflineTileLayer, z: number, x: number, y: number) => {
      const key = buildTileKey(layer, z, x, y);
      if (tileImagesRef.current[key]) return;
      tileImagesRef.current[key] = 'loading';

      // 1. Check IndexedDB offline cache first
      const cachedBlob = await getTileBlobFromCache(layer, z, x, y);
      if (cachedBlob) {
        const objUrl = URL.createObjectURL(cachedBlob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          tileImagesRef.current[key] = img;
          setTileTick((t) => t + 1);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          tileImagesRef.current[key] = 'failed';
        };
        img.src = objUrl;
        return;
      }

      // 2. If offline and not cached, stop cleanly (grid fallback remains sharp)
      if (!isOnline) {
        tileImagesRef.current[key] = 'failed';
        return;
      }

      // 3. Online: fetch with CORS & opportunistically cache to IndexedDB
      try {
        const url = getRemoteTileUrl(layer, z, x, y);
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) {
          tileImagesRef.current[key] = 'failed';
          return;
        }
        const blob = await res.blob();
        await saveTileBlobToCache(layer, z, x, y, blob);
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          tileImagesRef.current[key] = img;
          setTileTick((t) => t + 1);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          tileImagesRef.current[key] = 'failed';
        };
        img.src = objUrl;
      } catch {
        tileImagesRef.current[key] = 'failed';
      }
    },
    [isOnline]
  );

  // Convert LatLng -> canvas screen coords
  const toScreen = useCallback(
    (lat: number, lng: number) => {
      const cWorld = latLngToWorldPixel(center.lat, center.lng, zoom);
      const pWorld = latLngToWorldPixel(lat, lng, zoom);
      return {
        x: size.width / 2 + (pWorld.x - cWorld.x),
        y: size.height / 2 + (pWorld.y - cWorld.y),
      };
    },
    [center, zoom, size]
  );

  // Convert canvas screen coords -> LatLng
  const toLatLng = useCallback(
    (sx: number, sy: number): LatLngPoint => {
      const cWorld = latLngToWorldPixel(center.lat, center.lng, zoom);
      const wx = cWorld.x + (sx - size.width / 2);
      const wy = cWorld.y + (sy - size.height / 2);
      return worldPixelToLatLng(wx, wy, zoom);
    },
    [center, zoom, size]
  );

  // Main Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Tactical dark Garmin background
    ctx.fillStyle = '#07111e';
    ctx.fillRect(0, 0, size.width, size.height);

    // 2. Render cached/live map tiles
    const intZoom = Math.max(2, Math.min(18, Math.round(zoom)));
    const tileCount = Math.pow(2, intZoom);
    const centerWorld = latLngToWorldPixel(center.lat, center.lng, intZoom);
    const zoomScale = Math.pow(2, zoom - intZoom);

    const halfW = size.width / 2 / zoomScale;
    const halfH = size.height / 2 / zoomScale;
    const minTileX = Math.floor((centerWorld.x - halfW) / TILE_SIZE);
    const maxTileX = Math.floor((centerWorld.x + halfW) / TILE_SIZE);
    const minTileY = Math.max(0, Math.floor((centerWorld.y - halfH) / TILE_SIZE));
    const maxTileY = Math.min(tileCount - 1, Math.floor((centerWorld.y + halfH) / TILE_SIZE));

    let anyTileDrawn = false;
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      const wrappedX = ((tx % tileCount) + tileCount) % tileCount;
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        const key = buildTileKey(tileLayer, intZoom, wrappedX, ty);
        const cached = tileImagesRef.current[key];
        const drawX = size.width / 2 + (tx * TILE_SIZE - centerWorld.x) * zoomScale;
        const drawY = size.height / 2 + (ty * TILE_SIZE - centerWorld.y) * zoomScale;
        const drawSize = TILE_SIZE * zoomScale;

        if (cached && cached !== 'loading' && cached !== 'failed') {
          ctx.drawImage(cached, drawX, drawY, drawSize + 0.6, drawSize + 0.6);
          anyTileDrawn = true;
        } else if (!cached) {
          loadTileImage(tileLayer, intZoom, wrappedX, ty);
        }
      }
    }

    // Slight dark vignette over tiles so Garmin pins & lines pop cleanly
    if (anyTileDrawn) {
      ctx.fillStyle = 'rgba(7, 17, 30, 0.22)';
      ctx.fillRect(0, 0, size.width, size.height);
    }

    // 3. Garmin Coordinate Graticule Grid
    if (showGrid || !anyTileDrawn) {
      const topLeft = toLatLng(0, 0);
      const bottomRight = toLatLng(size.height, size.width);
      const latSpan = Math.abs(topLeft.lat - bottomRight.lat);
      const rawStep = latSpan / 5;
      const steps = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5];
      const step = steps.find((s) => s >= rawStep) || 5;

      ctx.strokeStyle = anyTileDrawn ? 'rgba(148, 163, 184, 0.22)' : 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 1;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = anyTileDrawn ? 'rgba(226, 232, 240, 0.72)' : 'rgba(125, 211, 252, 0.65)';

      const startLng = Math.floor(topLeft.lng / step) * step;
      for (let lng = startLng; lng <= bottomRight.lng + step; lng += step) {
        const pt = toScreen(center.lat, lng);
        ctx.beginPath();
        ctx.moveTo(pt.x, 0);
        ctx.lineTo(pt.x, size.height);
        ctx.stroke();
        if (pt.x > 30 && pt.x < size.width - 50) {
          ctx.fillText(`${lng.toFixed(step < 0.01 ? 4 : 3)}°`, pt.x + 4, size.height - 8);
        }
      }

      const startLat = Math.floor(bottomRight.lat / step) * step;
      for (let lat = startLat; lat <= topLeft.lat + step; lat += step) {
        const pt = toScreen(lat, center.lng);
        ctx.beginPath();
        ctx.moveTo(0, pt.y);
        ctx.lineTo(size.width, pt.y);
        ctx.stroke();
        if (pt.y > 70 && pt.y < size.height - 30) {
          ctx.fillText(`${lat.toFixed(step < 0.01 ? 4 : 3)}°`, 8, pt.y - 4);
        }
      }
    }

    // Helper to draw a polyline path
    const drawPolyline = (
      path: LatLngPoint[],
      color: string,
      width: number,
      dashed = false
    ) => {
      if (path.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([8, 6]);
      ctx.beginPath();
      path.forEach((pt, idx) => {
        const s = toScreen(pt.lat, pt.lng);
        if (idx === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();
      ctx.restore();
    };

    // 4. Saved Tracks & Measurements (rendered cleanly when Circuit Overlay is off)
    if (!showCircuitOverlay) {
      tracks.forEach((trk) => {
        const color = trk.type === 'Tracklog' ? '#10b981' : '#38bdf8';
        drawPolyline(trk.points, color, 3, trk.type === 'Measurement');
        const start = toScreen(trk.points[0].lat, trk.points[0].lng);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(start.x, start.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 4B. Custom Electrical Circuit Paths Overlay
    if (showCircuitOverlay && circuitOverlayData) {
      circuitOverlayData.paths.forEach((circuit) => {
        if (circuit.points.length < 2) return;

        // Outer electric glow halo
        drawPolyline(circuit.points, circuit.glowColor, 8, false);
        // Core conductor stroke
        drawPolyline(circuit.points, circuit.color, circuit.voltageClass === 'JTM 20kV' ? 3.5 : 2.5, circuit.dashed);

        // Segment directional power-flow chevron arrows & span labels
        for (let i = 0; i < circuit.points.length - 1; i++) {
          const a = circuit.points[i];
          const b = circuit.points[i + 1];
          const sA = toScreen(a.lat, a.lng);
          const sB = toScreen(b.lat, b.lng);
          const dx = sB.x - sA.x;
          const dy = sB.y - sA.y;
          const segPx = Math.hypot(dx, dy);

          if (segPx < 24) continue;
          const midX = (sA.x + sB.x) / 2;
          const midY = (sA.y + sB.y) / 2;
          const angle = Math.atan2(dy, dx);

          // Power-flow arrow
          ctx.save();
          ctx.translate(midX, midY);
          ctx.rotate(angle);
          ctx.fillStyle = circuit.color;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-4, -4.5);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-4, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // Compact span readout when zoomed in and segment is wide enough
          if (zoom >= 14 && segPx >= 72) {
            const segDist = calcDistanceMeters(a, b);
            const shortType =
              circuit.voltageClass === 'JTM 20kV'
                ? 'JTM'
                : circuit.voltageClass === 'JTR 380V'
                  ? 'JTR'
                  : 'Span';
            const label = `${formatDistance(segDist)} · ${shortType}`;
            ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
            const tw = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.strokeStyle = circuit.color;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.roundRect(midX - tw / 2 - 5, midY - 19, tw + 10, 14, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, midX, midY - 12);
          }
        }
      });

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // Node busbar rings on Gardu & Trafo assets
      points.forEach((pt) => {
        if (pt.category !== 'Gardu' && pt.category !== 'Trafo') return;
        const s = toScreen(pt.lat, pt.lng);
        if (s.x < -40 || s.x > size.width + 40 || s.y < -40 || s.y > size.height + 40) return;
        ctx.save();
        ctx.strokeStyle = pt.category === 'Gardu' ? '#c084fc' : '#fb923c';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }

    // 5. Active GPS Tracklog Recording
    if (activeTrackPath.length >= 2) {
      drawPolyline(activeTrackPath, '#22c55e', 4, false);
    }

    // 6. Active Distance Measurement Path + Segment Labels
    if (measurePath.length > 0) {
      drawPolyline(measurePath, '#3b82f6', 3.5, false);

      // Per-segment distance + azimuth callout
      for (let i = 0; i < measurePath.length - 1; i++) {
        const a = measurePath[i];
        const b = measurePath[i + 1];
        const sA = toScreen(a.lat, a.lng);
        const sB = toScreen(b.lat, b.lng);
        const midX = (sA.x + sB.x) / 2;
        const midY = (sA.y + sB.y) / 2;
        const segDist = calcDistanceMeters(a, b);
        const bearing = calcBearingDegrees(a, b);
        const label = `${formatDistance(segDist)} · ${Math.round(bearing)}° ${getCardinalDirection(bearing)}`;

        ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(midX - tw / 2 - 6, midY - 10, tw + 12, 18, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, midX, midY - 1);
      }

      // Vertices
      measurePath.forEach((pt, idx) => {
        const s = toScreen(pt.lat, pt.lng);
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), s.x, s.y - 12);
      });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    // 7. Waypoints (MapPoint)
    points.forEach((pt) => {
      const s = toScreen(pt.lat, pt.lng);
      if (s.x < -60 || s.x > size.width + 60 || s.y < -60 || s.y > size.height + 60) return;

      const cat: MapPointCategory = pt.category || 'Waypoint';
      const color = CATEGORY_COLORS[cat] || '#f59e0b';
      const isSelected = selectedPointId === pt.id;

      // Halo for selected
      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer marker pin circle
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner dot
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Label tag
      ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
      const textWidth = ctx.measureText(pt.name).width;
      const boxW = Math.min(textWidth + 12, 160);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = isSelected ? '#f59e0b' : 'rgba(100, 116, 139, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(s.x - boxW / 2, s.y - 29, boxW, 17, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.name.slice(0, 24), s.x, s.y - 20.5);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    });

    // 8. Live GPS User Cursor
    if (userGps) {
      const gpsScreen = toScreen(userGps.lat, userGps.lng);
      const mpp = metersPerPixel(userGps.lat, zoom);
      const accRadius = userGps.accuracy ? Math.min(140, Math.max(12, userGps.accuracy / mpp)) : 18;

      // Accuracy circle
      ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gpsScreen.x, gpsScreen.y, accRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Center beacon
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(gpsScreen.x, gpsScreen.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [
    size,
    center,
    zoom,
    tileLayer,
    showCircuitOverlay,
    circuitOverlayData,
    showGrid,
    points,
    tracks,
    measurePath,
    activeTrackPath,
    userGps,
    selectedPointId,
    tileTick,
    toScreen,
    toLatLng,
    loadTileImage,
  ]);

  // Scale bar calculation
  const mpp = metersPerPixel(center.lat, zoom);
  const targetMeters = mpp * 100;
  const niceValues = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const scaleMeters = niceValues.find((v) => v >= targetMeters) || 100000;
  const scalePx = Math.max(40, Math.min(160, scaleMeters / mpp));

  // Pointer Events (Pan + Click)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startCenter: center,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      setHoverLatLng(toLatLng(e.clientX - rect.left, e.clientY - rect.top));
    }

    const drag = dragStateRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }

    if (drag.moved) {
      const startWorld = latLngToWorldPixel(drag.startCenter.lat, drag.startCenter.lng, zoom);
      const nextCenter = worldPixelToLatLng(startWorld.x - dx, startWorld.y - dy, zoom);
      onCenterChange(nextCenter);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    dragStateRef.current.active = false;
    if (!drag.moved) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      // Check if user tapped an existing waypoint first (within 16px)
      const hitPoint = points.find((pt) => {
        const s = toScreen(pt.lat, pt.lng);
        return Math.hypot(s.x - sx, s.y - sy) <= 16;
      });

      if (hitPoint && mode === 'view') {
        onSelectPoint(hitPoint);
        return;
      }

      if (hitPoint && mode === 'tag') {
        onSelectPoint(hitPoint);
        return;
      }

      const latLng = toLatLng(sx, sy);
      onMapClick(latLng);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const nextZoom = Math.max(4, Math.min(18, zoom + delta));
    if (nextZoom !== zoom) {
      onZoomChange(nextZoom);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full bg-slate-950 select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragStateRef.current.active = false;
          setHoverLatLng(null);
        }}
        onWheel={handleWheel}
        className={`w-full h-full touch-none ${
          mode === 'tag' || mode === 'measure' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Garmin Compass & Grid Controls (Bottom Right above HUD) */}
      <div className="absolute right-4 bottom-20 z-10 flex flex-col gap-2">
        <div className="flex flex-col bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-xl overflow-hidden shadow-xl">
          <button
            onClick={() => onZoomChange(Math.min(18, zoom + 1))}
            className="p-2.5 text-slate-200 hover:bg-slate-800 hover:text-amber-400 transition-colors border-b border-slate-800"
            title="Perbesar (Zoom In)"
          >
            <Plus className="w-4 h-4" />
          </button>
          <div className="px-2 py-1 text-center text-[10px] font-mono font-bold text-amber-400 bg-slate-950/70">
            Z{Math.round(zoom)}
          </div>
          <button
            onClick={() => onZoomChange(Math.max(4, zoom - 1))}
            className="p-2.5 text-slate-200 hover:bg-slate-800 hover:text-amber-400 transition-colors border-t border-slate-800"
            title="Perkecil (Zoom Out)"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleToggleGrid}
          className={`p-2.5 rounded-xl border backdrop-blur-md shadow-xl transition-colors ${
            showGrid
              ? 'bg-amber-400/20 border-amber-400/50 text-amber-400'
              : 'bg-slate-900/90 border-slate-700 text-slate-400 hover:text-white'
          }`}
          title="Tampilkan / Sembunyikan Grid Koordinat Garmin"
        >
          <Grid className="w-4 h-4" />
        </button>
      </div>

      {/* Garmin Scale Bar & Cursor Readout (Bottom Left) */}
      <div className="absolute left-4 bottom-6 z-10 pointer-events-none flex flex-col gap-1.5">
        <div className="flex items-center gap-3 px-3 py-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-xl">
          <div className="flex items-center gap-1.5 text-amber-400">
            <Compass className="w-4 h-4" />
            <span className="text-[10px] font-black tracking-wider">N ↑</span>
          </div>
          <div className="h-4 w-px bg-slate-700" />
          <div>
            <div className="text-[10px] font-mono tabular-nums font-bold text-slate-200 mb-0.5">
              {formatDistance(scaleMeters)}
            </div>
            <div
              className="h-1.5 border-x-2 border-b-2 border-amber-400"
              style={{ width: `${scalePx}px` }}
            />
          </div>
          <div className="hidden sm:block h-4 w-px bg-slate-700" />
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono tabular-nums text-slate-300">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>{tileLayer === 'satellite' ? 'Satelit' : 'Jalan (OSM)'}</span>
            {showCircuitOverlay && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-amber-400 font-semibold">Sirkuit Listrik</span>
              </>
            )}
          </div>
        </div>

        {hoverLatLng && (
          <div className="px-2.5 py-1 bg-slate-950/85 border border-slate-800 rounded-lg text-[10px] font-mono tabular-nums text-slate-300 w-fit">
            Kursor: {hoverLatLng.lat.toFixed(6)}, {hoverLatLng.lng.toFixed(6)}
          </div>
        )}
      </div>
    </div>
  );
};
