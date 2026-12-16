/// <reference types="@types/google.maps" />
import React, { useEffect, useRef } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  MapCameraChangedEvent,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LatLngPoint } from '../utils/geoUtils';

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
export const HAS_ASBUILT_GOOGLE_MAPS_KEY = Boolean(API_KEY) && !API_KEY.startsWith('MY_');

// Minimal clean road-only map style (hides noisy icons/POI labels when desired)
const ROAD_ONLY_MAP_STYLES: google.maps.MapTypeStyle[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f8fafc' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];

export interface MapSearchResult {
  name: string;
  address?: string;
  lat: number;
  lng: number;
}

export interface MapBridgeHandle {
  searchPlace: (query: string) => Promise<MapSearchResult[]>;
  computeRoadPathAlongCoords: (waypoints: LatLngPoint[]) => Promise<LatLngPoint[]>;
  panByPixels: (dx: number, dy: number) => void;
  stepZoom: (delta: number) => void;
}

interface InnerMapBridgeProps {
  sheetId?: string;
  cameraJumpToken?: number;
  center: LatLngPoint;
  zoom: number;
  mapTypeId: 'roadmap' | 'satellite' | 'hybrid';
  roadOnlyStyle: boolean;
  interactive: boolean;
  onCameraChange: (center: LatLngPoint, zoom: number) => void;
  onCameraIdle?: () => void;
  onQuotaOrError?: (msg: string) => void;
  bridgeRef: React.MutableRefObject<MapBridgeHandle | null>;
}

const InnerMapBridge: React.FC<InnerMapBridgeProps> = ({
  sheetId,
  cameraJumpToken = 0,
  center,
  zoom,
  mapTypeId,
  roadOnlyStyle,
  interactive,
  onCameraChange,
  onCameraIdle,
  onQuotaOrError,
  bridgeRef,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');

  const onErrorRef = useRef(onQuotaOrError);
  onErrorRef.current = onQuotaOrError;
  const onIdleRef = useRef(onCameraIdle);
  onIdleRef.current = onCameraIdle;
  const onCameraChangeRef = useRef(onCameraChange);
  onCameraChangeRef.current = onCameraChange;

  const lastAppliedRef = useRef<{
    sheetId?: string;
    token: number;
    lat: number;
    lng: number;
    zoom: number;
  } | null>(null);
  const suppressEchoUntilRef = useRef<number>(0);

  // Atomically sync Google Map camera whenever map mounts, sheet changes, or programmatic jump occurs
  useEffect(() => {
    if (!map) return;
    const prev = lastAppliedRef.current;
    const sheetChanged = prev?.sheetId !== sheetId;
    const tokenChanged = prev?.token !== cameraJumpToken;
    const movedSignificantly =
      !prev ||
      Math.abs(prev.lat - center.lat) > 1e-6 ||
      Math.abs(prev.lng - center.lng) > 1e-6 ||
      Math.abs(prev.zoom - zoom) > 1e-3;

    if (!sheetChanged && !tokenChanged && !movedSignificantly) return;

    const mapCenter = map.getCenter();
    const mapZoom = map.getZoom();
    const diffFromMap =
      sheetChanged ||
      tokenChanged ||
      !mapCenter ||
      Math.abs(mapCenter.lat() - center.lat) > 1.5e-5 ||
      Math.abs(mapCenter.lng() - center.lng) > 1.5e-5 ||
      mapZoom === undefined ||
      Math.abs(mapZoom - zoom) > 0.04;

    lastAppliedRef.current = {
      sheetId,
      token: cameraJumpToken,
      lat: center.lat,
      lng: center.lng,
      zoom,
    };

    if (diffFromMap) {
      suppressEchoUntilRef.current = Date.now() + 420;
      const targetCenter = { lat: center.lat, lng: center.lng };
      if (typeof map.moveCamera === 'function') {
        map.moveCamera({ center: targetCenter, zoom });
      } else {
        map.setCenter(targetCenter);
        map.setZoom(zoom);
      }
    }
  }, [map, sheetId, cameraJumpToken, center.lat, center.lng, zoom]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      if (Date.now() < suppressEchoUntilRef.current) return;
      onIdleRef.current?.();
    });
    return () => {
      listener.remove();
    };
  }, [map]);

  // Expose manual on-demand Place search, Routes road extraction, and quick pan/zoom helpers
  useEffect(() => {
    bridgeRef.current = {
      panByPixels: (dx: number, dy: number) => {
        if (!map) return;
        suppressEchoUntilRef.current = 0;
        map.panBy(dx, dy);
      },
      stepZoom: (delta: number) => {
        if (!map) return;
        suppressEchoUntilRef.current = 0;
        const curZoom = map.getZoom() ?? zoom;
        const nextZoom = Math.max(4, Math.min(21, Number((curZoom + delta).toFixed(2))));
        map.setZoom(nextZoom);
      },
      searchPlace: async (query: string): Promise<MapSearchResult[]> => {
        const trimmed = query.trim();
        if (!trimmed) return [];
        if (!placesLib?.Place) {
          throw new Error('Layanan pencarian lokasi Google Maps masih dimuat. Silakan coba sebentar lagi.');
        }
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: trimmed,
            fields: ['displayName', 'formattedAddress', 'location'],
            language: 'id',
            region: 'ID',
            maxResultCount: 5,
            locationBias: { lat: center.lat, lng: center.lng },
          });
          const results: MapSearchResult[] = [];
          for (const p of places || []) {
            const loc = p.location;
            if (!loc) continue;
            const rawLoc = loc as unknown as {
              lat: number | (() => number);
              lng: number | (() => number);
            };
            const lat = typeof rawLoc.lat === 'function' ? rawLoc.lat() : Number(rawLoc.lat);
            const lng = typeof rawLoc.lng === 'function' ? rawLoc.lng() : Number(rawLoc.lng);
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
              results.push({
                name: p.displayName || trimmed,
                address: p.formattedAddress || undefined,
                lat,
                lng,
              });
            }
          }
          return results;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal mencari lokasi di Google Maps.';
          onErrorRef.current?.(msg);
          throw err;
        }
      },

      computeRoadPathAlongCoords: async (waypoints: LatLngPoint[]): Promise<LatLngPoint[]> => {
        if (waypoints.length < 2) {
          throw new Error('Minimal 2 tiang berkoordinat peta untuk mengikuti jalan.');
        }
        if (!routesLib?.Route) {
          throw new Error('Layanan rute jalan Google Maps belum siap.');
        }
        try {
          // Routes API supports up to 25 intermediates cleanly; sample evenly if more
          let sampled = waypoints;
          if (waypoints.length > 25) {
            sampled = [waypoints[0]];
            const step = (waypoints.length - 1) / 24;
            for (let i = 1; i < 24; i++) {
              sampled.push(waypoints[Math.round(i * step)]);
            }
            sampled.push(waypoints[waypoints.length - 1]);
          }
          const origin = { lat: sampled[0].lat, lng: sampled[0].lng };
          const destination = {
            lat: sampled[sampled.length - 1].lat,
            lng: sampled[sampled.length - 1].lng,
          };
          const intermediates: google.maps.routes.Waypoint[] = sampled
            .slice(1, -1)
            .map((pt) => ({ location: { lat: pt.lat, lng: pt.lng } }));

          const result = await routesLib.Route.computeRoutes({
            origin,
            destination,
            ...(intermediates.length > 0 ? { intermediates } : {}),
            travelMode: 'DRIVING' as google.maps.TravelMode,
            fields: ['path', 'distanceMeters'],
          });

          const firstRoute = result?.routes?.[0];
          const rawPath = firstRoute?.path || [];
          const out: LatLngPoint[] = [];
          for (const pt of rawPath) {
            const rawPt = pt as unknown as {
              lat: number | (() => number);
              lng: number | (() => number);
            };
            const lat = typeof rawPt.lat === 'function' ? rawPt.lat() : Number(rawPt.lat);
            const lng = typeof rawPt.lng === 'function' ? rawPt.lng() : Number(rawPt.lng);
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
              out.push({ lat, lng });
            }
          }

          if (out.length < 2) {
            throw new Error('Tidak ditemukan jalur jalan raya di rute tiang ini.');
          }
          return out;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal mengambil jalur jalan dari peta.';
          onErrorRef.current?.(msg);
          throw err;
        }
      },
    };
  }, [bridgeRef, map, placesLib, routesLib, center.lat, center.lng, zoom]);

  const handleCameraChanged = (ev: MapCameraChangedEvent) => {
    const c = ev.detail.center;
    const z = ev.detail.zoom;
    if (!c || !Number.isFinite(z)) return;
    if (Date.now() < suppressEchoUntilRef.current) return;
    lastAppliedRef.current = {
      sheetId,
      token: cameraJumpToken,
      lat: c.lat,
      lng: c.lng,
      zoom: z,
    };
    onCameraChangeRef.current({ lat: c.lat, lng: c.lng }, z);
  };

  return (
    <GoogleMap
      defaultCenter={center}
      defaultZoom={zoom}
      isFractionalZoomEnabled
      mapTypeId={mapTypeId}
      styles={mapTypeId === 'roadmap' && roadOnlyStyle ? ROAD_ONLY_MAP_STYLES : undefined}
      gestureHandling={interactive ? 'greedy' : 'none'}
      disableDefaultUI
      clickableIcons={false}
      keyboardShortcuts={false}
      onCameraChanged={handleCameraChanged}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
    />
  );
};

interface AsbuiltMapCanvasBridgeProps {
  sheetId?: string;
  cameraJumpToken?: number;
  center: LatLngPoint;
  zoom: number;
  mapTypeId: 'roadmap' | 'satellite' | 'hybrid';
  roadOnlyStyle: boolean;
  interactive: boolean;
  opacity: number;
  onCameraChange: (center: LatLngPoint, zoom: number) => void;
  onCameraIdle?: () => void;
  onQuotaOrError?: (msg: string) => void;
  bridgeRef: React.MutableRefObject<MapBridgeHandle | null>;
}

export const AsbuiltMapCanvasBridge: React.FC<AsbuiltMapCanvasBridgeProps> = ({
  sheetId,
  cameraJumpToken,
  center,
  zoom,
  mapTypeId,
  roadOnlyStyle,
  interactive,
  opacity,
  onCameraChange,
  onCameraIdle,
  onQuotaOrError,
  bridgeRef,
}) => {
  if (!HAS_ASBUILT_GOOGLE_MAPS_KEY) {
    return null;
  }

  return (
    <div
      className="w-full h-full transition-opacity duration-200"
      style={{ opacity: Math.max(0.15, Math.min(1, opacity)) }}
    >
      <APIProvider apiKey={API_KEY} language="id" region="ID" libraries={['routes', 'places']}>
        <InnerMapBridge
          sheetId={sheetId}
          cameraJumpToken={cameraJumpToken}
          center={center}
          zoom={zoom}
          mapTypeId={mapTypeId}
          roadOnlyStyle={roadOnlyStyle}
          interactive={interactive}
          onCameraChange={onCameraChange}
          onCameraIdle={onCameraIdle}
          onQuotaOrError={onQuotaOrError}
          bridgeRef={bridgeRef}
        />
      </APIProvider>
    </div>
  );
};
