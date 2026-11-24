/// <reference types="@types/google.maps" />
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  MapPin,
  Ruler,
  Trash2,
  Navigation,
  Layers,
  X,
  MousePointer2,
  List,
  Crosshair,
  FileCode,
  FileArchive,
  Upload,
  Wifi,
  WifiOff,
  DownloadCloud,
  RefreshCw,
  Radio,
  Square,
  Undo2,
  Save,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Route,
  Compass,
  Zap,
  Globe,
  Map as MapIcon,
  Grid,
  Search,
  Maximize2,
  Minimize2,
  Database,
  FileText,
  Download,
  FolderKanban,
  Link2,
} from 'lucide-react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { LocationTag, MapPoint, MapPointCategory, MapTrack, MapTrackPoint, SpbjContract } from '../types';
import { subscribeMapPoints, subscribeMapTracks } from '../services/firestoreSync';
import {
  flushPendingMapSyncQueue,
  loadCachedMapPoints,
  loadCachedMapTracks,
  loadPendingSyncQueue,
  mergePointsWithQueue,
  mergeTracksWithQueue,
  removeMapPointOfflineFirst,
  removeMapTrackOfflineFirst,
  saveMapPointOfflineFirst,
  saveMapTrackOfflineFirst,
} from '../services/mapOfflineStorage';
import {
  LatLngPoint,
  calcBearingDegrees,
  calcDistanceMeters,
  calcPathDistanceMeters,
  formatCoordsDD,
  formatCoordsDMS,
  formatDistance,
  getCardinalDirection,
} from '../utils/geoUtils';
import {
  OfflineTileLayer,
  clearTileCache,
  downloadAreaTiles,
  getTileCacheStats,
} from '../utils/offlineTileCache';
import {
  exportMapToGeoJSON,
  exportMapToKML,
  exportMapToKMZ,
  importGeoFile,
} from '../utils/kmlKmzUtils';
import {
  CircuitFilterMode,
  ElectricalCircuitOverlayData,
  ElectricalCircuitPath,
  buildElectricalCircuitOverlay,
} from '../utils/circuitOverlayUtils';
import { OfflineGarminMap } from './OfflineGarminMap';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

const MAP_ID = 'DEMO_MAP_ID';
const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const HAS_GOOGLE_KEY = Boolean(API_KEY) && !API_KEY.startsWith('MY_');

const DEFAULT_CENTER: LatLngPoint = { lat: -5.6, lng: 132.7 };

const CATEGORY_BADGE: Record<MapPointCategory, string> = {
  Waypoint: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Tiang: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  Gardu: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  Trafo: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  Kendala: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

const CATEGORY_PIN_COLOR: Record<MapPointCategory, string> = {
  Waypoint: '#f59e0b',
  Tiang: '#38bdf8',
  Gardu: '#a855f7',
  Trafo: '#fb923c',
  Kendala: '#f43f5e',
};

type EnginePreference = 'auto' | 'google' | 'garmin-offline';
type ToolMode = 'tag' | 'measure' | 'track' | 'view';

interface WaypointModalState {
  open: boolean;
  editingId: string | null;
  spbjId: string;
  name: string;
  category: MapPointCategory;
  lat: string;
  lng: string;
  altitude?: number;
  accuracy?: number;
  description: string;
}

interface MapMakerViewProps {
  locationTags?: LocationTag[];
  spbjList?: SpbjContract[];
}

const SELECTED_SPBJ_STORAGE_KEY = 'sm_map_selected_spbj_v1';

export const MapMakerView: React.FC<MapMakerViewProps> = ({ locationTags = [], spbjList = [] }) => {
  const isOnline = useOnlineStatus();

  // Active SPBJ scope (persisted locally for seamless offline field sessions)
  const [selectedSpbjId, setSelectedSpbjId] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_SPBJ_STORAGE_KEY) || 'all';
    } catch {
      return 'all';
    }
  });

  // Data state (hydrated immediately from localStorage cache for 100% instant offline start)
  const [points, setPoints] = useState<MapPoint[]>(() => loadCachedMapPoints());
  const [tracks, setTracks] = useState<MapTrack[]>(() => loadCachedMapTracks());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => loadPendingSyncQueue().length);
  const [isSyncing, setIsSyncing] = useState(false);

  // Map view, engine & toggleable layer control state
  const [enginePref, setEnginePref] = useState<EnginePreference>('auto');
  const [mapsQuotaFailed, setMapsQuotaFailed] = useState(false);
  const [mapTypeId, setMapTypeId] = useState<'satellite' | 'roadmap'>(() => {
    try {
      const saved = localStorage.getItem('sm_map_layer_prefs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.mapTypeId === 'roadmap' || parsed.mapTypeId === 'satellite') {
          return parsed.mapTypeId;
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return 'satellite';
  });
  const [showCircuitOverlay, setShowCircuitOverlay] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sm_map_layer_prefs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.showCircuitOverlay === 'boolean') {
          return parsed.showCircuitOverlay;
        }
      }
    } catch {
      // Ignore
    }
    return true;
  });
  const [circuitFilter, setCircuitFilter] = useState<CircuitFilterMode>(() => {
    try {
      const saved = localStorage.getItem('sm_map_layer_prefs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (['all', 'jtm', 'jtr', 'topology'].includes(parsed.circuitFilter)) {
          return parsed.circuitFilter as CircuitFilterMode;
        }
      }
    } catch {
      // Ignore
    }
    return 'all';
  });
  const [showGrid, setShowGrid] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sm_map_layer_prefs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.showGrid === 'boolean') return parsed.showGrid;
      }
    } catch {
      // Ignore
    }
    return true;
  });
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const layerControlRef = useRef<HTMLDivElement>(null);

  const [center, setCenter] = useState<LatLngPoint>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState<number>(13);
  const [mode, setMode] = useState<ToolMode>('tag');

  // Measurement & Tracklog state
  const [measurePath, setMeasurePath] = useState<LatLngPoint[]>([]);
  const [isRecordingTrack, setIsRecordingTrack] = useState(false);
  const [activeTrackPath, setActiveTrackPath] = useState<MapTrackPoint[]>([]);

  // GPS Telemetry state
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'searching' | 'locked' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string>('');
  const [userGps, setUserGps] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    altitude?: number | null;
    heading?: number | null;
    speed?: number | null;
  } | null>(null);
  const [coordFormat, setCoordFormat] = useState<'DD' | 'DMS'>('DD');

  // Panels, Quick Jump & Modals state
  const [showList, setShowList] = useState(false);
  const [listTab, setListTab] = useState<'spbj' | 'points' | 'tracks'>('spbj');
  const [spbjExpanded, setSpbjExpanded] = useState(false);
  const [spbjFileFormat, setSpbjFileFormat] = useState<Record<string, 'kml' | 'kmz' | 'geojson'>>({});
  const [assignTargetSpbjId, setAssignTargetSpbjId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [jumpQuery, setJumpQuery] = useState('');
  const [emptyHintDismissed, setEmptyHintDismissed] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null);

  const [waypointModal, setWaypointModal] = useState<WaypointModalState>({
    open: false,
    editingId: null,
    spbjId: '',
    name: '',
    category: 'Waypoint',
    lat: '',
    lng: '',
    description: '',
  });

  const [saveTrackModal, setSaveTrackModal] = useState<{
    open: boolean;
    spbjId: string;
    type: 'Measurement' | 'Tracklog';
    name: string;
    description: string;
    points: MapTrackPoint[];
  }>({
    open: false,
    spbjId: '',
    type: 'Measurement',
    name: '',
    description: '',
    points: [],
  });

  const [confirmDelete, setConfirmDelete] = useState<{
    open: boolean;
    entity: 'point' | 'track';
    id: string;
    name: string;
  } | null>(null);

  // Offline Tile Download modal state
  const [showTileModal, setShowTileModal] = useState(false);
  const [tileStats, setTileStats] = useState<{ count: number; totalBytes: number }>({ count: 0, totalBytes: 0 });
  const [downloadLayer, setDownloadLayer] = useState<OfflineTileLayer>('satellite');
  const [downloadRadiusKm, setDownloadRadiusKm] = useState<number>(3);
  const [downloadProgress, setDownloadProgress] = useState<{
    active: boolean;
    done: number;
    total: number;
    downloaded: number;
  }>({ active: false, done: 0, total: 0, downloaded: 0 });
  const abortControllerRef = useRef<AbortController | null>(null);

  // Toast notice
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTargetSpbjRef = useRef<string | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  // Quota & API key failure listener -> seamless switch to Garmin Offline Plotter
  useEffect(() => {
    const onQuota = () => {
      setMapsQuotaFailed(true);
      setEnginePref('garmin-offline');
      showToast('Google Maps tidak tersedia, beralih ke Garmin Offline Plotter.', 'info');
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, [showToast]);

  // Persist layer control settings locally for offline sessions
  useEffect(() => {
    try {
      localStorage.setItem(
        'sm_map_layer_prefs_v1',
        JSON.stringify({ mapTypeId, showCircuitOverlay, circuitFilter, showGrid })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [mapTypeId, showCircuitOverlay, circuitFilter, showGrid]);

  // Close Layer Control popover on outside pointer down
  useEffect(() => {
    if (!showLayerMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      if (layerControlRef.current && !layerControlRef.current.contains(ev.target as Node)) {
        setShowLayerMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showLayerMenu]);

  // Persist active SPBJ selection and validate against loaded contracts
  useEffect(() => {
    if (selectedSpbjId !== 'all' && spbjList.length > 0 && !spbjList.some((s) => s.id === selectedSpbjId)) {
      setSelectedSpbjId('all');
      return;
    }
    try {
      localStorage.setItem(SELECTED_SPBJ_STORAGE_KEY, selectedSpbjId);
    } catch {
      // Ignore storage write errors
    }
  }, [selectedSpbjId, spbjList]);

  const spbjById = useMemo(() => {
    const map: Record<string, SpbjContract> = {};
    for (const s of spbjList) {
      map[s.id] = s;
    }
    return map;
  }, [spbjList]);

  const spbjLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of spbjList) {
      map[s.id] = `${s.spbjNumber} — ${s.projectName}`;
    }
    return map;
  }, [spbjList]);

  const formatSpbjShort = useCallback(
    (spbjId?: string) => {
      if (!spbjId) return '';
      const spbj = spbjById[spbjId];
      if (!spbj) return spbjId;
      return `${spbj.spbjNumber} · ${spbj.projectName}`;
    },
    [spbjById]
  );

  // Scope points, tracks & SPBJ tags by currently selected SPBJ
  const visiblePoints = useMemo(
    () => (selectedSpbjId === 'all' ? points : points.filter((p) => p.spbjId === selectedSpbjId)),
    [points, selectedSpbjId]
  );

  const visibleTracks = useMemo(
    () => (selectedSpbjId === 'all' ? tracks : tracks.filter((t) => t.spbjId === selectedSpbjId)),
    [tracks, selectedSpbjId]
  );

  const scopedLocationTags = useMemo(
    () => (selectedSpbjId === 'all' ? locationTags : locationTags.filter((t) => t.spbjId === selectedSpbjId)),
    [locationTags, selectedSpbjId]
  );

  // Electrical Circuit Paths overlay computation (scoped to visible SPBJ data)
  const circuitOverlayData = useMemo(
    () => buildElectricalCircuitOverlay(visiblePoints, visibleTracks, circuitFilter),
    [visiblePoints, visibleTracks, circuitFilter]
  );

  // Should we render Google Maps or Offline Garmin Plotter?
  const useGoogleMaps =
    enginePref === 'google'
      ? isOnline && HAS_GOOGLE_KEY && !mapsQuotaFailed
      : enginePref === 'auto'
        ? isOnline && HAS_GOOGLE_KEY && !mapsQuotaFailed
        : false;

  // Firestore real-time subscription + offline queue merge
  useEffect(() => {
    let unsubPoints = () => {};
    let unsubTracks = () => {};
    try {
      unsubPoints = subscribeMapPoints((remote) => {
        setPoints(mergePointsWithQueue(remote));
      });
      unsubTracks = subscribeMapTracks((remote) => {
        setTracks(mergeTracksWithQueue(remote));
      });
    } catch {
      // Offline / cache fallback already loaded
    }
    return () => {
      unsubPoints();
      unsubTracks();
    };
  }, []);

  // Auto-flush offline sync queue when connection returns
  const handleManualSync = useCallback(async () => {
    if (!navigator.onLine) {
      showToast('Perangkat masih offline. Data tersimpan aman di memori lokal.', 'info');
      return;
    }
    setIsSyncing(true);
    try {
      const res = await flushPendingMapSyncQueue();
      setPendingSyncCount(res.remaining);
      if (res.synced > 0) {
        showToast(`${res.synced} data lapangan berhasil disinkronkan ke Cloud.`, 'success');
      } else if (res.remaining === 0) {
        showToast('Semua data sudah tersinkron dengan Cloud.', 'success');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      handleManualSync();
    }
  }, [isOnline, pendingSyncCount, handleManualSync]);

  // Continuous GPS watchPosition (works 100% offline on phone/laptop GPS hardware!)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsError('Browser tidak mendukung GPS');
      return;
    }

    setGpsStatus('searching');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const fix = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
        };
        setUserGps(fix);
        setGpsStatus('locked');
        setGpsError('');

        // Append to active GPS Tracklog if recording & moved > 6 meters
        setActiveTrackPath((prev) => {
          if (!isRecordingTrack) return prev;
          const nextPt: MapTrackPoint = {
            lat: fix.lat,
            lng: fix.lng,
            altitude: fix.altitude ?? undefined,
            timestamp: new Date().toISOString(),
          };
          if (prev.length === 0) return [nextPt];
          const last = prev[prev.length - 1];
          if (calcDistanceMeters(last, nextPt) >= 6) {
            return [...prev, nextPt];
          }
          return prev;
        });
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === 1
            ? 'Izin GPS ditolak'
            : err.code === 2
              ? 'Sinyal GPS tidak tersedia'
              : 'Timeout mencari GPS'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isRecordingTrack]);

  // Refresh tile cache stats when modal opens
  const refreshTileStats = useCallback(async () => {
    const stats = await getTileCacheStats();
    setTileStats(stats);
  }, []);

  useEffect(() => {
    if (showTileModal) {
      refreshTileStats();
    }
  }, [showTileModal, refreshTileStats]);

  // Derived distance calculations (100% Haversine, works offline & online)
  const totalDistance = calcPathDistanceMeters(measurePath);
  const lastSegmentDistance =
    measurePath.length >= 2
      ? calcDistanceMeters(measurePath[measurePath.length - 2], measurePath[measurePath.length - 1])
      : 0;
  const lastSegmentBearing =
    measurePath.length >= 2
      ? calcBearingDegrees(measurePath[measurePath.length - 2], measurePath[measurePath.length - 1])
      : null;

  const activeTrackDistance = calcPathDistanceMeters(activeTrackPath);

  // Handlers
  const focusCoordinates = useCallback((coords: LatLngPoint[]) => {
    if (coords.length === 0) return;
    if (coords.length === 1) {
      setCenter({ lat: coords[0].lat, lng: coords[0].lng });
      setZoom(16);
      return;
    }
    const lats = coords.map((c) => c.lat);
    const lngs = coords.map((c) => c.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    setCenter({ lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 });
    const maxSpan = Math.max(maxLat - minLat, maxLng - minLng);
    const nextZoom =
      maxSpan < 0.005 ? 17 : maxSpan < 0.02 ? 15 : maxSpan < 0.08 ? 13 : maxSpan < 0.3 ? 11 : 9;
    setZoom(nextZoom);
  }, []);

  const handleSelectSpbjScope = (nextId: string) => {
    setSelectedSpbjId(nextId);
    setSelectedPoint(null);
    if (nextId === 'all') {
      const allCoords: LatLngPoint[] = [
        ...points.map((p) => ({ lat: p.lat, lng: p.lng })),
        ...tracks.flatMap((t) => t.points.map((pt) => ({ lat: pt.lat, lng: pt.lng }))),
      ];
      if (allCoords.length > 0) focusCoordinates(allCoords);
      return;
    }
    const nextPts = points.filter((p) => p.spbjId === nextId);
    const nextTrks = tracks.filter((t) => t.spbjId === nextId);
    const spbjCoords: LatLngPoint[] = [
      ...nextPts.map((p) => ({ lat: p.lat, lng: p.lng })),
      ...nextTrks.flatMap((t) => t.points.map((pt) => ({ lat: pt.lat, lng: pt.lng }))),
    ];
    if (spbjCoords.length > 0) {
      focusCoordinates(spbjCoords);
    } else {
      const tagCoords = locationTags
        .filter((t) => t.spbjId === nextId && Number.isFinite(t.lat) && Number.isFinite(t.lng))
        .map((t) => ({ lat: t.lat, lng: t.lng }));
      if (tagCoords.length > 0) focusCoordinates(tagCoords);
    }
  };

  const openNewWaypointModal = (lat: number, lng: number, accuracy?: number, altitude?: number | null) => {
    const activeSpbj = selectedSpbjId !== 'all' ? selectedSpbjId : '';
    setWaypointModal({
      open: true,
      editingId: null,
      spbjId: activeSpbj,
      name: `WP-${String(visiblePoints.length + 1).padStart(3, '0')}`,
      category: 'Waypoint',
      lat: lat.toFixed(6),
      lng: lng.toFixed(6),
      accuracy,
      altitude: altitude ?? undefined,
      description: '',
    });
  };

  const openEditWaypointModal = (pt: MapPoint) => {
    setWaypointModal({
      open: true,
      editingId: pt.id,
      spbjId: pt.spbjId || '',
      name: pt.name,
      category: pt.category || 'Waypoint',
      lat: pt.lat.toFixed(6),
      lng: pt.lng.toFixed(6),
      accuracy: pt.accuracy,
      altitude: pt.altitude,
      description: pt.description || '',
    });
  };

  const handleSaveWaypoint = async (e: React.FormEvent) => {
    e.preventDefault();
    const latNum = parseFloat(waypointModal.lat);
    const lngNum = parseFloat(waypointModal.lng);
    if (!waypointModal.name.trim() || Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      showToast('Nama titik dan koordinat Lat/Lng harus valid.', 'error');
      return;
    }

    const existing = waypointModal.editingId
      ? points.find((p) => p.id === waypointModal.editingId)
      : undefined;

    const chosenSpbjId = waypointModal.spbjId.trim().slice(0, 128) || undefined;

    const point: MapPoint = {
      id: existing ? existing.id : `WP-${Date.now()}`,
      spbjId: chosenSpbjId,
      name: waypointModal.name.trim(),
      lat: Math.max(-90, Math.min(90, latNum)),
      lng: Math.max(-180, Math.min(180, lngNum)),
      timestamp: existing ? existing.timestamp : new Date().toISOString(),
      type: 'Waypoint',
      category: waypointModal.category,
      altitude: waypointModal.altitude,
      accuracy: waypointModal.accuracy,
      description: waypointModal.description.trim() || undefined,
    };

    const { nextPoints, pendingCount } = await saveMapPointOfflineFirst(point, points);
    setPoints(nextPoints);
    setPendingSyncCount(pendingCount);
    if (selectedSpbjId === 'all' || point.spbjId === selectedSpbjId) {
      setSelectedPoint(point);
    } else {
      setSelectedPoint(null);
    }
    setWaypointModal((prev) => ({ ...prev, open: false }));
    const spbjTag = point.spbjId ? ` [${spbjById[point.spbjId]?.spbjNumber || point.spbjId}]` : '';
    showToast(
      isOnline
        ? `Titik "${point.name}"${spbjTag} tersimpan & disinkronkan.`
        : `Titik "${point.name}"${spbjTag} tersimpan offline (antri sync Cloud).`,
      'success'
    );
  };

  const handleTagCurrentGps = () => {
    if (userGps) {
      setCenter({ lat: userGps.lat, lng: userGps.lng });
      setZoom((z) => Math.max(z, 16));
      openNewWaypointModal(userGps.lat, userGps.lng, userGps.accuracy, userGps.altitude);
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const fix = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            altitude: pos.coords.altitude,
            heading: pos.coords.heading,
            speed: pos.coords.speed,
          };
          setUserGps(fix);
          setGpsStatus('locked');
          setCenter({ lat: fix.lat, lng: fix.lng });
          setZoom((z) => Math.max(z, 16));
          openNewWaypointModal(fix.lat, fix.lng, fix.accuracy, fix.altitude);
        },
        () => {
          showToast('Tidak dapat membaca sinyal GPS. Pastikan izin lokasi aktif.', 'error');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  };

  const handleCenterOnGps = () => {
    if (userGps) {
      setCenter({ lat: userGps.lat, lng: userGps.lng });
      setZoom((z) => Math.max(z, 16));
      showToast('Peta dipusatkan ke posisi GPS Anda.', 'info');
    } else {
      showToast('Menunggu kunci sinyal GPS perangkat...', 'info');
    }
  };

  const handleMapClick = (latLng: LatLngPoint) => {
    if (mode === 'tag') {
      openNewWaypointModal(latLng.lat, latLng.lng);
    } else if (mode === 'measure') {
      setMeasurePath((prev) => [...prev, latLng]);
    } else if (mode === 'view') {
      setSelectedPoint(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.entity === 'point') {
      const { nextPoints, pendingCount } = await removeMapPointOfflineFirst(confirmDelete.id, points);
      setPoints(nextPoints);
      setPendingSyncCount(pendingCount);
      if (selectedPoint?.id === confirmDelete.id) setSelectedPoint(null);
      showToast(`Titik "${confirmDelete.name}" dihapus.`, 'info');
    } else {
      const { nextTracks, pendingCount } = await removeMapTrackOfflineFirst(confirmDelete.id, tracks);
      setTracks(nextTracks);
      setPendingSyncCount(pendingCount);
      showToast(`Jalur "${confirmDelete.name}" dihapus.`, 'info');
    }
    setConfirmDelete(null);
  };

  const handleToggleTracklog = () => {
    if (!isRecordingTrack) {
      const initialPts: MapTrackPoint[] = userGps
        ? [
            {
              lat: userGps.lat,
              lng: userGps.lng,
              altitude: userGps.altitude ?? undefined,
              timestamp: new Date().toISOString(),
            },
          ]
        : [];
      setActiveTrackPath(initialPts);
      setIsRecordingTrack(true);
      setMode('track');
      showToast('Perekaman GPS Tracklog dimulai. Bergeraklah untuk merekam jejak.', 'success');
    } else {
      setIsRecordingTrack(false);
      if (activeTrackPath.length >= 2) {
        setSaveTrackModal({
          open: true,
          spbjId: selectedSpbjId !== 'all' ? selectedSpbjId : '',
          type: 'Tracklog',
          name: `Tracklog-${new Date().toLocaleDateString('id-ID')}`,
          description: '',
          points: activeTrackPath,
        });
      } else {
        setActiveTrackPath([]);
        showToast('Tracklog dihentikan (< 2 titik koordinat).', 'info');
      }
    }
  };

  const handleOpenSaveMeasurement = () => {
    if (measurePath.length < 2) return;
    setSaveTrackModal({
      open: true,
      spbjId: selectedSpbjId !== 'all' ? selectedSpbjId : '',
      type: 'Measurement',
      name: `Ukur-Jalur-${visibleTracks.length + 1}`,
      description: '',
      points: measurePath.map((p) => ({ ...p })),
    });
  };

  const handleConfirmSaveTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveTrackModal.name.trim() || saveTrackModal.points.length < 2) return;

    const chosenSpbjId = saveTrackModal.spbjId.trim().slice(0, 128) || undefined;

    const track: MapTrack = {
      id: `TRK-${Date.now()}`,
      spbjId: chosenSpbjId,
      name: saveTrackModal.name.trim(),
      points: saveTrackModal.points,
      distanceMeters: calcPathDistanceMeters(saveTrackModal.points),
      timestamp: new Date().toISOString(),
      type: saveTrackModal.type,
      description: saveTrackModal.description.trim() || undefined,
    };

    const { nextTracks, pendingCount } = await saveMapTrackOfflineFirst(track, tracks);
    setTracks(nextTracks);
    setPendingSyncCount(pendingCount);
    setSaveTrackModal((prev) => ({ ...prev, open: false, points: [] }));

    if (saveTrackModal.type === 'Tracklog') {
      setActiveTrackPath([]);
    }
    showToast(`Jalur "${track.name}" (${formatDistance(track.distanceMeters)}) berhasil disimpan.`, 'success');
  };

  const buildExportMeta = () => {
    const activeContract = selectedSpbjId !== 'all' ? spbjById[selectedSpbjId] : undefined;
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const safeSlug = activeContract
      ? activeContract.spbjNumber.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
      : '';
    const baseFilename = safeSlug ? `map_${safeSlug}_${dateSuffix}` : `map_maker_garmin_${dateSuffix}`;
    const docName = activeContract
      ? `${activeContract.spbjNumber} — ${activeContract.projectName}`
      : 'Map Maker GPS - PT Sapta Manunggal Karya ME';
    return { baseFilename, docName };
  };

  const handleExportKML = () => {
    if (visiblePoints.length === 0 && visibleTracks.length === 0 && measurePath.length < 2) {
      showToast('Belum ada waypoint atau jalur pengukuran untuk diekspor pada SPBJ ini.', 'error');
      return;
    }
    const { baseFilename, docName } = buildExportMeta();
    exportMapToKML(visiblePoints, visibleTracks, measurePath, baseFilename, docName, spbjLabelMap);
    showToast(`Berhasil ekspor .KML (${visiblePoints.length} titik, ${visibleTracks.length} jalur).`, 'success');
  };

  const handleExportKMZ = async () => {
    if (visiblePoints.length === 0 && visibleTracks.length === 0 && measurePath.length < 2) {
      showToast('Belum ada waypoint atau jalur pengukuran untuk diekspor pada SPBJ ini.', 'error');
      return;
    }
    const { baseFilename, docName } = buildExportMeta();
    await exportMapToKMZ(visiblePoints, visibleTracks, measurePath, baseFilename, docName, spbjLabelMap);
    showToast(`Berhasil ekspor .KMZ (${visiblePoints.length} titik, ${visibleTracks.length} jalur).`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      importTargetSpbjRef.current = null;
      return;
    }
    try {
      const explicitTarget = importTargetSpbjRef.current;
      const defaultSpbj =
        explicitTarget !== null
          ? explicitTarget || undefined
          : selectedSpbjId !== 'all'
            ? selectedSpbjId
            : undefined;
      const { points: impPoints, tracks: impTracks } = await importGeoFile(file, defaultSpbj);
      let nextPoints = points;
      let nextTracks = tracks;
      let pending = pendingSyncCount;

      for (const pt of impPoints) {
        const res = await saveMapPointOfflineFirst(pt, nextPoints);
        nextPoints = res.nextPoints;
        pending = res.pendingCount;
      }
      for (const trk of impTracks) {
        const res = await saveMapTrackOfflineFirst(trk, nextTracks);
        nextTracks = res.nextTracks;
        pending = res.pendingCount;
      }
      setPoints(nextPoints);
      setTracks(nextTracks);
      setPendingSyncCount(pending);

      const firstLoc = impPoints[0] || impTracks[0]?.points[0];
      if (firstLoc) {
        setCenter({ lat: firstLoc.lat, lng: firstLoc.lng });
        setZoom(14);
      }

      const spbjSuffix = defaultSpbj ? ` ke SPBJ ${spbjById[defaultSpbj]?.spbjNumber || defaultSpbj}` : '';
      showToast(
        `Impor ${file.name} berhasil${spbjSuffix}: ${impPoints.length} waypoint & ${impTracks.length} jalur dimuat.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca file KML/KMZ/GeoJSON.', 'error');
    } finally {
      importTargetSpbjRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportForSpbj = async (
    targetId: string | 'unassigned',
    format: 'kml' | 'kmz' | 'geojson'
  ) => {
    const spbjPoints =
      targetId === 'unassigned'
        ? points.filter((p) => !p.spbjId)
        : points.filter((p) => p.spbjId === targetId);
    const spbjTracks =
      targetId === 'unassigned'
        ? tracks.filter((t) => !t.spbjId)
        : tracks.filter((t) => t.spbjId === targetId);

    if (spbjPoints.length === 0 && spbjTracks.length === 0) {
      showToast('Belum ada titik atau jalur pada SPBJ ini untuk diekspor.', 'error');
      return;
    }

    const contract = targetId === 'unassigned' ? undefined : spbjById[targetId];
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const safeSlug = contract
      ? contract.spbjNumber.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
      : 'umum_tanpa_spbj';
    const baseFilename = `map_${safeSlug}_${dateSuffix}`;
    const docName = contract
      ? `${contract.spbjNumber} — ${contract.projectName}`
      : 'Data Map Maker (Umum / Tanpa SPBJ)';

    if (format === 'kml') {
      exportMapToKML(spbjPoints, spbjTracks, [], baseFilename, docName, spbjLabelMap);
    } else if (format === 'kmz') {
      await exportMapToKMZ(spbjPoints, spbjTracks, [], baseFilename, docName, spbjLabelMap);
    } else {
      exportMapToGeoJSON(spbjPoints, spbjTracks, [], baseFilename, spbjLabelMap);
    }
    showToast(
      `Berhasil unduh .${format.toUpperCase()} (${spbjPoints.length} titik, ${spbjTracks.length} jalur).`,
      'success'
    );
  };

  const handleTriggerImportForSpbj = (targetId: string) => {
    importTargetSpbjRef.current = targetId;
    fileInputRef.current?.click();
  };

  const handleAssignUnassignedToSpbj = async () => {
    const targetId = assignTargetSpbjId.trim().slice(0, 128);
    if (!targetId) {
      showToast('Pilih kontrak SPBJ tujuan terlebih dahulu.', 'error');
      return;
    }
    const orphanPoints = points.filter((p) => !p.spbjId);
    const orphanTracks = tracks.filter((t) => !t.spbjId);
    if (orphanPoints.length === 0 && orphanTracks.length === 0) return;

    let nextPoints = points;
    let nextTracks = tracks;
    let pending = pendingSyncCount;

    for (const pt of orphanPoints) {
      const res = await saveMapPointOfflineFirst({ ...pt, spbjId: targetId }, nextPoints);
      nextPoints = res.nextPoints;
      pending = res.pendingCount;
    }
    for (const trk of orphanTracks) {
      const res = await saveMapTrackOfflineFirst({ ...trk, spbjId: targetId }, nextTracks);
      nextTracks = res.nextTracks;
      pending = res.pendingCount;
    }

    setPoints(nextPoints);
    setTracks(nextTracks);
    setPendingSyncCount(pending);
    setAssignTargetSpbjId('');
    showToast(
      `${orphanPoints.length} titik & ${orphanTracks.length} jalur ditautkan ke ${spbjById[targetId]?.spbjNumber || targetId}.`,
      'success'
    );
  };

  const handleStartTileDownload = async () => {
    if (!isOnline) {
      showToast('Download peta area membutuhkan koneksi internet terlebih dahulu.', 'error');
      return;
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setDownloadProgress({ active: true, done: 0, total: 1, downloaded: 0 });

    const targetCenter = userGps ? { lat: userGps.lat, lng: userGps.lng } : center;
    try {
      const res = await downloadAreaTiles({
        centerLat: targetCenter.lat,
        centerLng: targetCenter.lng,
        minZoom: 12,
        maxZoom: 16,
        radiusKm: downloadRadiusKm,
        layer: downloadLayer,
        signal: controller.signal,
        onProgress: (done, total, downloaded) => {
          setDownloadProgress({ active: true, done, total, downloaded });
        },
      });
      await refreshTileStats();
      showToast(
        `Cache offline siap: ${res.downloaded} tile baru diunduh (${res.skipped} sudah tersimpan).`,
        'success'
      );
    } finally {
      setDownloadProgress((prev) => ({ ...prev, active: false }));
      abortControllerRef.current = null;
    }
  };

  const handleClearTileCache = async () => {
    await clearTileCache();
    await refreshTileStats();
    showToast('Cache peta offline dibersihkan.', 'info');
  };

  // Quick coordinate jump ("-5.60, 132.70") or waypoint/track search
  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = jumpQuery.trim();
    if (!raw) return;

    const coordMatch = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setCenter({ lat, lng });
        setZoom(16);
        showToast(`Peta diarahkan ke ${lat.toFixed(5)}, ${lng.toFixed(5)}`, 'success');
        return;
      }
    }

    const q = raw.toLowerCase();
    const matchedPoint = visiblePoints.find(
      (p) => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)
    );
    if (matchedPoint) {
      setCenter({ lat: matchedPoint.lat, lng: matchedPoint.lng });
      setZoom((z) => Math.max(z, 16));
      setSelectedPoint(matchedPoint);
      showToast(`Menampilkan titik "${matchedPoint.name}"`, 'success');
      return;
    }

    const matchedTrack = visibleTracks.find((t) => t.name.toLowerCase().includes(q));
    if (matchedTrack && matchedTrack.points.length > 0) {
      setCenter({ lat: matchedTrack.points[0].lat, lng: matchedTrack.points[0].lng });
      setZoom((z) => Math.max(z, 15));
      showToast(`Menampilkan jalur "${matchedTrack.name}"`, 'success');
      return;
    }

    showToast('Koordinat atau nama titik tidak ditemukan. Format contoh: -5.605, 132.712', 'error');
  };

  // Center & zoom map to fit all saved waypoints and tracks in active SPBJ scope
  const handleFitAll = () => {
    const allCoords: LatLngPoint[] = [
      ...visiblePoints.map((p) => ({ lat: p.lat, lng: p.lng })),
      ...visibleTracks.flatMap((t) => t.points.map((pt) => ({ lat: pt.lat, lng: pt.lng }))),
    ];
    if (allCoords.length === 0) {
      if (userGps) {
        setCenter({ lat: userGps.lat, lng: userGps.lng });
        setZoom(16);
      } else {
        setCenter(DEFAULT_CENTER);
        setZoom(13);
      }
      showToast('Belum ada titik tersimpan pada filter SPBJ ini.', 'info');
      return;
    }

    focusCoordinates(allCoords);
    showToast(`Peta difokuskan ke ${visiblePoints.length} titik & ${visibleTracks.length} jalur.`, 'info');
  };

  // Import points from SPBJ Location Tagging into Map Maker (offline-first & Firestore rules safe)
  const handleImportFromSpbjTags = async (explicitSpbjId?: string) => {
    const tagsToImport = explicitSpbjId
      ? locationTags.filter((t) => t.spbjId === explicitSpbjId)
      : scopedLocationTags;
    if (!tagsToImport || tagsToImport.length === 0) {
      showToast('Belum ada data titik di menu Tagging Lokasi untuk SPBJ ini.', 'info');
      return;
    }

    const mapTagCategory = (type: LocationTag['type']): MapPointCategory => {
      if (type === 'Substation') return 'Gardu';
      if (type === 'Pole') return 'Tiang';
      if (type === 'Transformer') return 'Trafo';
      return 'Waypoint';
    };

    let nextPoints = points;
    let pending = pendingSyncCount;
    let importedCount = 0;

    for (const tag of tagsToImport) {
      if (
        !Number.isFinite(tag.lat) ||
        !Number.isFinite(tag.lng) ||
        tag.lat < -90 ||
        tag.lat > 90 ||
        tag.lng < -180 ||
        tag.lng > 180
      ) {
        continue;
      }

      const safeId = `SPBJ-${tag.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 128);
      const safeSpbjId = tag.spbjId ? tag.spbjId.trim().slice(0, 128) : undefined;
      const duplicate = nextPoints.some(
        (p) =>
          p.id === safeId ||
          (Math.abs(p.lat - tag.lat) < 0.00001 &&
            Math.abs(p.lng - tag.lng) < 0.00001 &&
            p.name === tag.name)
      );
      if (duplicate) continue;

      const point: MapPoint = {
        id: safeId,
        spbjId: safeSpbjId,
        name: (tag.name?.trim() || `Aset-${tag.id}`).slice(0, 200),
        lat: tag.lat,
        lng: tag.lng,
        timestamp: new Date().toISOString(),
        type: 'Waypoint',
        category: mapTagCategory(tag.type),
        description: `Impor SPBJ (${tag.spbjId || '-'}) · Status: ${tag.status}`.slice(0, 1000),
      };

      const res = await saveMapPointOfflineFirst(point, nextPoints);
      nextPoints = res.nextPoints;
      pending = res.pendingCount;
      importedCount++;
    }

    setPoints(nextPoints);
    setPendingSyncCount(pending);

    if (importedCount > 0) {
      const targetFilter = explicitSpbjId || selectedSpbjId;
      const targetPoints =
        targetFilter === 'all' ? nextPoints : nextPoints.filter((p) => p.spbjId === targetFilter);
      const first = targetPoints[0] || nextPoints[0];
      if (first) {
        setCenter({ lat: first.lat, lng: first.lng });
        setZoom(14);
      }
      showToast(`${importedCount} titik aset SPBJ berhasil dimuat ke Map Maker.`, 'success');
    } else {
      showToast('Semua titik dari Tagging SPBJ sudah ada di Map Maker.', 'info');
    }
  };

  // Monitoring summary per SPBJ + unassigned legacy group
  const spbjMonitoringRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spbjList
      .map((spbj) => {
        const pts = points.filter((p) => p.spbjId === spbj.id);
        const trks = tracks.filter((t) => t.spbjId === spbj.id);
        const tags = locationTags.filter((t) => t.spbjId === spbj.id);
        const totalMeters = trks.reduce((acc, t) => acc + (t.distanceMeters || 0), 0);
        const garduCount = pts.filter((p) => p.category === 'Gardu').length;
        const trafoCount = pts.filter((p) => p.category === 'Trafo').length;
        const tiangCount = pts.filter((p) => p.category === 'Tiang').length;
        const kendalaCount = pts.filter((p) => p.category === 'Kendala').length;
        return {
          spbj,
          points: pts,
          tracks: trks,
          tagsCount: tags.length,
          totalMeters,
          garduCount,
          trafoCount,
          tiangCount,
          kendalaCount,
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.spbj.spbjNumber.toLowerCase().includes(q) ||
          row.spbj.projectName.toLowerCase().includes(q) ||
          row.spbj.up3Name.toLowerCase().includes(q)
        );
      });
  }, [spbjList, points, tracks, locationTags, searchQuery]);

  const unassignedSummary = useMemo(() => {
    const pts = points.filter((p) => !p.spbjId);
    const trks = tracks.filter((t) => !t.spbjId);
    const totalMeters = trks.reduce((acc, t) => acc + (t.distanceMeters || 0), 0);
    return { points: pts, tracks: trks, totalMeters };
  }, [points, tracks]);

  const filteredPoints = visiblePoints.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.category || 'Waypoint').toLowerCase().includes(searchQuery.toLowerCase()) ||
      formatSpbjShort(p.spbjId).toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredTracks = visibleTracks.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      formatSpbjShort(t.spbjId).toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col h-[calc(100vh-116px)] min-h-[560px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative">
      <input
        type="file"
        ref={fileInputRef}
        accept=".kml,.kmz,.geojson,.json,application/geo+json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Top Garmin GPS Telemetry & Connectivity Strip */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
        {/* Online / Offline & Sync Status */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
              isOnline
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? 'ONLINE' : 'OFFLINE MODE'}</span>
          </div>

          {pendingSyncCount > 0 && (
            <button
              onClick={handleManualSync}
              disabled={isSyncing || !isOnline}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[11px] font-bold hover:bg-amber-400/25 disabled:opacity-50 transition-colors"
              title="Sinkronkan perubahan offline ke Cloud"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{pendingSyncCount} Pending Sync</span>
            </button>
          )}

          {/* Map Engine Switcher */}
          <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px] font-bold">
            <button
              onClick={() => setEnginePref('auto')}
              className={`px-2 py-1 rounded-md transition-colors ${
                enginePref === 'auto' ? 'bg-slate-800 text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              Auto
            </button>
            <button
              onClick={() => setEnginePref('google')}
              disabled={!isOnline || !HAS_GOOGLE_KEY || mapsQuotaFailed}
              className={`px-2 py-1 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                enginePref === 'google' ? 'bg-slate-800 text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
              title={
                HAS_GOOGLE_KEY
                  ? 'Peta Satelit Google Maps (Online)'
                  : 'Google Maps API Key belum aktif, gunakan Garmin Offline + Esri/OSM'
              }
            >
              Google Maps
            </button>
            <button
              onClick={() => setEnginePref('garmin-offline')}
              className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                enginePref === 'garmin-offline' || !useGoogleMaps
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Plotter Garmin Offline + Cache Tile Satelit/OSM"
            >
              Garmin Offline
            </button>
          </div>

          {/* Per-SPBJ Active Scope & Input Selector */}
          <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
            <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <select
              aria-label="Filter dan Input per SPBJ"
              value={selectedSpbjId}
              onChange={(e) => handleSelectSpbjScope(e.target.value)}
              className="bg-transparent text-[11px] font-semibold text-slate-100 focus:outline-none max-w-[180px] sm:max-w-[230px] truncate cursor-pointer"
              title="Pilih SPBJ aktif untuk filter peta sekaligus default input titik & jalur baru"
            >
              <option value="all" className="bg-slate-900 text-slate-100">
                Semua SPBJ ({points.length + tracks.length})
              </option>
              {spbjList.map((s) => {
                const countForSpbj =
                  points.filter((p) => p.spbjId === s.id).length +
                  tracks.filter((t) => t.spbjId === s.id).length;
                return (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                    {s.spbjNumber} — {s.projectName} ({countForSpbj})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Quick Coordinate / Waypoint Jump */}
          <form onSubmit={handleQuickJump} className="hidden md:flex items-center gap-1">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder="Cari titik / -5.60, 132.70"
                className="w-40 lg:w-48 pl-7 pr-2 py-1 bg-slate-950 border border-slate-800 rounded-lg text-[11px] font-mono tabular-nums text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Cari
            </button>
          </form>

          <button
            type="button"
            onClick={handleFitAll}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
            title="Fokuskan kamera ke seluruh titik & jalur"
          >
            <Maximize2 className="w-3 h-3 text-amber-400" />
            <span className="hidden sm:inline">Fit Peta</span>
          </button>
        </div>

        {/* Live Garmin GPS Coordinate Telemetry */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setCoordFormat((f) => (f === 'DD' ? 'DMS' : 'DD'))}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200 hover:border-amber-400/40 transition-colors"
            title="Klik untuk ganti format koordinat DD / DMS Garmin"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                gpsStatus === 'locked'
                  ? 'bg-cyan-400 animate-pulse'
                  : gpsStatus === 'searching'
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-rose-500'
              }`}
            />
            {userGps ? (
              <span>
                {coordFormat === 'DD'
                  ? formatCoordsDD(userGps.lat, userGps.lng)
                  : formatCoordsDMS(userGps.lat, userGps.lng)}
                {typeof userGps.accuracy === 'number' && (
                  <span className="text-cyan-400 ml-1.5">±{Math.round(userGps.accuracy)}m</span>
                )}
                {typeof userGps.altitude === 'number' && (
                  <span className="text-slate-400 ml-1.5 hidden md:inline">
                    {Math.round(userGps.altitude)} mdpl
                  </span>
                )}
              </span>
            ) : (
              <span className="text-slate-400">{gpsError || 'Mencari sinyal GPS...'}</span>
            )}
          </button>

          <button
            onClick={() => setShowTileModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[11px] font-bold transition-colors"
            title="Unduh peta area untuk pemakaian 100% tanpa sinyal"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            <span>Peta Offline</span>
          </button>
        </div>
      </div>

      {/* Main Workspace: Map Viewport + Docked Monitoring SPBJ & Data Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className={`flex-1 relative overflow-hidden min-w-0 ${showList && spbjExpanded ? 'hidden' : 'block'}`}>
        {/* Toast Feedback */}
        {toast && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
            <div
              className={`flex items-center gap-2 px-4 py-2 rounded-xl shadow-2xl border text-xs font-bold ${
                toast.type === 'success'
                  ? 'bg-emerald-950/95 text-emerald-200 border-emerald-500/50'
                  : toast.type === 'error'
                    ? 'bg-rose-950/95 text-rose-200 border-rose-500/50'
                    : 'bg-slate-900/95 text-slate-100 border-slate-700'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : toast.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <Compass className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        {/* Top Floating Garmin Toolbar */}
        <div className="absolute top-3 left-3 right-3 z-10 flex flex-col lg:flex-row gap-2 pointer-events-none">
          {/* Primary Action Modes */}
          <div className="flex items-center flex-wrap gap-1.5 p-1.5 bg-slate-900/92 backdrop-blur-md rounded-xl border border-slate-700/80 shadow-2xl pointer-events-auto">
            <button
              onClick={() => setMode('tag')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'tag'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" /> Tagging
            </button>

            <button
              onClick={() => setMode('measure')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'measure'
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" /> Ukur Jarak
            </button>

            <button
              onClick={handleToggleTracklog}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                isRecordingTrack
                  ? 'bg-rose-600 text-white shadow-md animate-pulse'
                  : mode === 'track'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {isRecordingTrack ? <Square className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
              <span>{isRecordingTrack ? 'Stop Rekam' : 'Tracklog'}</span>
            </button>

            <button
              onClick={() => setMode('view')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'view'
                  ? 'bg-slate-700 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" /> Jelajah
            </button>

            <div className="w-px h-5 bg-slate-700 mx-0.5" />

            <button
              onClick={handleTagCurrentGps}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition-all"
              title="Tandai koordinat GPS Anda saat ini"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tag GPS Saya</span>
            </button>

            <button
              onClick={handleCenterOnGps}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 transition-colors"
              title="Pusatkan ke GPS"
            >
              <Navigation className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right: KML/KMZ Export & Import + Layer + Waypoint Drawer */}
          <div className="flex items-center flex-wrap gap-1.5 p-1.5 bg-slate-900/92 backdrop-blur-md rounded-xl border border-slate-700/80 shadow-2xl pointer-events-auto lg:ml-auto">
            <button
              onClick={handleExportKML}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors"
              title="Ekspor titik & jalur ke format .KML"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>Export KML</span>
            </button>

            <button
              onClick={handleExportKMZ}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 border border-orange-500/30 text-xs font-bold transition-colors"
              title="Ekspor titik & jalur terkompresi .KMZ (Google Earth / Garmin)"
            >
              <FileArchive className="w-3.5 h-3.5" />
              <span>Export KMZ</span>
            </button>

            <button
              onClick={() => handleTriggerImportForSpbj(selectedSpbjId !== 'all' ? selectedSpbjId : '')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-colors"
              title="Impor file .KML, .KMZ, atau .GeoJSON (Bisa Online & Offline)"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Import KML/GeoJSON</span>
            </button>

            <div className="w-px h-5 bg-slate-700 mx-0.5" />

            {/* Toggleable Layer Control Trigger & Popover */}
            <div ref={layerControlRef} className="relative">
              <button
                type="button"
                onClick={() => setShowLayerMenu((v) => !v)}
                aria-expanded={showLayerMenu}
                aria-haspopup="dialog"
                className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                  showLayerMenu || showCircuitOverlay
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
                title="Kontrol Layer Peta: Satelit, Jalan & Overlay Sirkuit Listrik"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {mapTypeId === 'satellite' ? 'Satelit' : 'Jalan'}
                </span>
                {showCircuitOverlay && (
                  <Zap className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showLayerMenu && (
                <div
                  role="dialog"
                  aria-label="Kontrol Layer Peta"
                  className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-4 z-40 text-white space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-amber-400" />
                      <h3 className="text-xs font-bold text-slate-100">Kontrol Layer Peta</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLayerMenu(false)}
                      className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      aria-label="Tutup Kontrol Layer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Base Map View Switcher */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-slate-400">Tampilan Peta Dasar</p>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setMapTypeId('satellite')}
                        aria-pressed={mapTypeId === 'satellite'}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          mapTypeId === 'satellite'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 shrink-0" />
                        <span>Satelit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapTypeId('roadmap')}
                        aria-pressed={mapTypeId === 'roadmap'}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          mapTypeId === 'roadmap'
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <MapIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Jalan (Street)</span>
                      </button>
                    </div>
                  </div>

                  {/* Custom Overlay Toggles */}
                  <div className="space-y-3 border-t border-slate-800 pt-3">
                    <p className="text-[11px] font-semibold text-slate-400">Overlay Kustom</p>

                    {/* Electrical Circuit Paths Overlay Toggle */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>Jalur Sirkuit Listrik</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Feeder JTM 20kV, JTR 380V &amp; koneksi antar tiang
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showCircuitOverlay}
                          aria-label="Aktifkan Overlay Jalur Sirkuit Listrik"
                          onClick={() => setShowCircuitOverlay((v) => !v)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                            showCircuitOverlay
                              ? 'bg-amber-400 border-amber-300'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 transition-transform ${
                              showCircuitOverlay ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {showCircuitOverlay && (
                        <div className="space-y-2.5 pt-1">
                          {/* Circuit Voltage / Source Sub-Filter */}
                          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                            {(
                              [
                                { id: 'all', label: 'Semua' },
                                { id: 'jtm', label: 'JTM' },
                                { id: 'jtr', label: 'JTR' },
                                { id: 'topology', label: 'Tiang' },
                              ] as { id: CircuitFilterMode; label: string }[]
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setCircuitFilter(tab.id)}
                                className={`py-1.5 px-1.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                  circuitFilter === tab.id
                                    ? 'bg-slate-800 text-amber-300'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          {/* Electrical Circuit Legend & Tabular Readout */}
                          <div className="space-y-1.5 text-[11px] text-slate-300 font-mono tabular-nums">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-2 font-sans">
                                <span className="inline-block w-4 h-0.5 bg-orange-500" aria-hidden="true" />
                                JTM 20kV / Feeder
                              </span>
                              <span className="text-orange-300">{formatDistance(circuitOverlayData.jtmMeters)}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-2 font-sans">
                                <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-cyan-400" aria-hidden="true" />
                                JTR 380V / Track
                              </span>
                              <span className="text-cyan-300">{formatDistance(circuitOverlayData.jtrMeters)}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-2 font-sans">
                                <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-yellow-400" aria-hidden="true" />
                                Topologi Gardu–Tiang
                              </span>
                              <span className="text-yellow-300">{formatDistance(circuitOverlayData.topologyMeters)}</span>
                            </div>
                            <div className="pt-1 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1.5 font-sans">
                              <span>{circuitOverlayData.substationCount} Gardu</span>
                              <span aria-hidden="true">·</span>
                              <span>{circuitOverlayData.transformerCount} Trafo</span>
                              <span aria-hidden="true">·</span>
                              <span>{circuitOverlayData.poleCount} Tiang</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Garmin Coordinate Grid Toggle */}
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                          <Grid className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>Grid Koordinat Garmin</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Garis lintang/bujur pada mode Plotter Offline
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showGrid}
                        aria-label="Aktifkan Grid Koordinat Garmin"
                        onClick={() => setShowGrid((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          showGrid
                            ? 'bg-sky-500 border-sky-400'
                            : 'bg-slate-800 border-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 transition-transform ${
                            showGrid ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (showList && listTab === 'spbj') {
                  setShowList(false);
                  setSpbjExpanded(false);
                } else {
                  setListTab('spbj');
                  setShowList(true);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                showList && listTab === 'spbj'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'bg-slate-800 text-amber-300 border border-amber-400/30 hover:bg-slate-700'
              }`}
              title="Buka Daftar Monitoring per SPBJ & Pilihan File KML/KMZ/GeoJSON"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span className="tabular-nums">Monitoring SPBJ ({spbjList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (showList && listTab !== 'spbj') {
                  setShowList(false);
                  setSpbjExpanded(false);
                } else {
                  setListTab('points');
                  setSpbjExpanded(false);
                  setShowList(true);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                showList && listTab !== 'spbj'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="tabular-nums">Data ({visiblePoints.length + visibleTracks.length})</span>
            </button>
          </div>
        </div>

        {/* Distance Measurement HUD Card */}
        {mode === 'measure' && (
          <div className="absolute top-28 sm:top-20 left-3 z-10 w-68 p-3.5 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-blue-500/50">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-blue-400">
                <Ruler className="w-4 h-4" />
                <span className="text-[10px] font-black uppercase tracking-widest">
                  Ukur Jarak Garmin
                </span>
              </div>
              {measurePath.length > 0 && (
                <button
                  onClick={() => setMeasurePath([])}
                  className="p-1 text-slate-400 hover:text-white rounded"
                  title="Reset pengukuran"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {measurePath.length === 0 ? (
              <p className="text-xs text-slate-300">
                Ketuk 2 atau lebih titik di peta untuk mengukur jarak total & sudut azimuth.
              </p>
            ) : (
              <div className="space-y-2">
                <div>
                  <p className="text-2xl font-black tracking-tight text-white">
                    {totalDistance >= 1000
                      ? (totalDistance / 1000).toFixed(3)
                      : totalDistance.toFixed(1)}
                    <span className="text-xs font-bold text-blue-400 ml-1.5">
                      {totalDistance >= 1000 ? 'KM' : 'M'}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {measurePath.length} titik ukur
                    {lastSegmentBearing !== null && (
                      <span className="text-sky-300 ml-2">
                        · Segmen terakhir: {formatDistance(lastSegmentDistance)} (
                        {Math.round(lastSegmentBearing)}° {getCardinalDirection(lastSegmentBearing)})
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => setMeasurePath((prev) => prev.slice(0, -1))}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-[11px] font-bold text-slate-200 transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Undo
                  </button>
                  {measurePath.length >= 2 && (
                    <button
                      onClick={handleOpenSaveMeasurement}
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-[11px] font-bold text-white transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" /> Simpan Jalur
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Tracklog HUD Card */}
        {isRecordingTrack && (
          <div className="absolute top-28 sm:top-20 left-3 z-10 w-68 p-3.5 bg-emerald-950/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-emerald-500/60">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <Radio className="w-4 h-4 animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-widest">
                  Rekam Tracklog Aktif
                </span>
              </div>
            </div>
            <p className="text-2xl font-black tracking-tight">
              {formatDistance(activeTrackDistance)}
            </p>
            <p className="text-[11px] text-emerald-200/80 mb-2">
              {activeTrackPath.length} titik GPS terekam otomatis
            </p>
            <button
              onClick={handleToggleTracklog}
              className="w-full py-1.5 px-3 bg-rose-600 hover:bg-rose-500 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" /> Selesai & Simpan Tracklog
            </button>
          </div>
        )}

        {/* Selected Waypoint Quick Floating Card */}
        {selectedPoint && !showList && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-md bg-slate-900/95 backdrop-blur-md border border-amber-400/40 rounded-2xl p-3.5 shadow-2xl text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11px] font-semibold text-amber-300 shrink-0">
                    {selectedPoint.category || 'Waypoint'}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <h4 className="text-sm font-bold truncate">{selectedPoint.name}</h4>
                </div>
                {selectedPoint.spbjId && (
                  <p className="text-[11px] text-sky-300 font-medium truncate mb-0.5">
                    SPBJ: {formatSpbjShort(selectedPoint.spbjId)}
                  </p>
                )}
                <p className="text-[11px] font-mono tabular-nums text-slate-300">
                  {coordFormat === 'DD'
                    ? formatCoordsDD(selectedPoint.lat, selectedPoint.lng)
                    : formatCoordsDMS(selectedPoint.lat, selectedPoint.lng)}
                </p>
                {selectedPoint.description && (
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{selectedPoint.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => openEditWaypointModal(selectedPoint)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400"
                  title="Edit Titik"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setConfirmDelete({
                      open: true,
                      entity: 'point',
                      id: selectedPoint.id,
                      name: selectedPoint.name,
                    })
                  }
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-rose-400"
                  title="Hapus Titik"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedPoint(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick-Start Empty Helper when no waypoints or tracks exist in active scope */}
        {!emptyHintDismissed && visiblePoints.length === 0 && visibleTracks.length === 0 && measurePath.length === 0 && !showList && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-lg bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl p-3.5 shadow-2xl text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-amber-400">
                  {selectedSpbjId === 'all'
                    ? 'Siap Pemetaan Lapangan (Online & Offline)'
                    : `Input Peta SPBJ: ${formatSpbjShort(selectedSpbjId)}`}
                </p>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Ketuk area peta untuk menandai titik lokasi ({mode === 'tag' ? 'Mode Tagging aktif' : 'pilih Tagging'}), ukur jarak jalur, atau impor file KML/KMZ/GeoJSON{selectedSpbjId !== 'all' ? ' khusus untuk SPBJ ini' : ''}.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleTagCurrentGps}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold transition-colors whitespace-nowrap"
                  >
                    Tag Posisi GPS Saya
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTriggerImportForSpbj(selectedSpbjId !== 'all' ? selectedSpbjId : '')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors whitespace-nowrap"
                  >
                    Impor KML / GeoJSON
                  </button>
                  {scopedLocationTags.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleImportFromSpbjTags()}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      Muat {scopedLocationTags.length} Titik SPBJ
                    </button>
                  )}
                  {selectedSpbjId !== 'all' && points.length + tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectSpbjScope('all')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      Lihat Semua SPBJ ({points.length + tracks.length})
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmptyHintDismissed(true)}
                className="p-1 text-slate-400 hover:text-white rounded-md shrink-0"
                aria-label="Tutup panduan cepat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Map Renderer: Online Google Maps OR Offline Garmin Plotter */}
        <div className="w-full h-full">
          {useGoogleMaps ? (
            <APIProvider apiKey={API_KEY}>
              <GoogleMapBridge
                center={center}
                zoom={zoom}
                onCenterChange={setCenter}
                onZoomChange={setZoom}
                mapTypeId={mapTypeId}
                showCircuitOverlay={showCircuitOverlay}
                circuitOverlayData={circuitOverlayData}
                points={visiblePoints}
                tracks={visibleTracks}
                measurePath={measurePath}
                activeTrackPath={activeTrackPath}
                userGps={userGps}
                onMapClick={handleMapClick}
                onSelectPoint={setSelectedPoint}
              />
            </APIProvider>
          ) : (
            <OfflineGarminMap
              center={center}
              zoom={zoom}
              onCenterChange={setCenter}
              onZoomChange={setZoom}
              points={visiblePoints}
              tracks={visibleTracks}
              measurePath={measurePath}
              activeTrackPath={activeTrackPath}
              userGps={userGps}
              mode={mode}
              tileLayer={mapTypeId === 'satellite' ? 'satellite' : 'osm'}
              showCircuitOverlay={showCircuitOverlay}
              circuitOverlayData={circuitOverlayData}
              showGrid={showGrid}
              onToggleGrid={() => setShowGrid((v) => !v)}
              isOnline={isOnline}
              selectedPointId={selectedPoint?.id}
              onMapClick={handleMapClick}
              onSelectPoint={setSelectedPoint}
            />
          )}
        </div>
        </div>

        {/* Docked Side Panel: Monitoring Per SPBJ (with File Selector) + Waypoints + Tracks */}
        {showList && (
          <aside
            className={`${
              spbjExpanded
                ? 'w-full'
                : listTab === 'spbj'
                  ? 'w-full sm:w-[460px] lg:w-[490px]'
                  : 'w-full sm:w-88 lg:w-96'
            } shrink-0 bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col z-30 absolute inset-y-0 right-0 lg:static`}
          >
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-white">
                  <FolderKanban className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wider truncate">
                    {listTab === 'spbj' ? 'Monitoring & File per SPBJ' : 'Data Lapangan Garmin'}
                  </h3>
                </div>
                {selectedSpbjId !== 'all' && (
                  <p className="text-[10px] text-amber-300 truncate mt-0.5">
                    Filter Aktif: {formatSpbjShort(selectedSpbjId)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {listTab === 'spbj' && (
                  <button
                    type="button"
                    onClick={() => setSpbjExpanded((v) => !v)}
                    className="hidden lg:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                    title={spbjExpanded ? 'Kembali ke tampilan berdampingan peta' : 'Perluas tabel monitoring SPBJ'}
                  >
                    {spbjExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span>{spbjExpanded ? 'Tampil Peta' : 'Tabel Penuh'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowList(false);
                    setSpbjExpanded(false);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded-lg"
                  aria-label="Tutup panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3-Tab Switcher + Search */}
            <div className="p-2.5 border-b border-slate-800 space-y-2">
              <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setListTab('spbj')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-colors tabular-nums whitespace-nowrap ${
                    listTab === 'spbj' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Per SPBJ ({spbjList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setListTab('points');
                    setSpbjExpanded(false);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-colors tabular-nums whitespace-nowrap ${
                    listTab === 'points' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Waypoints ({visiblePoints.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setListTab('tracks');
                    setSpbjExpanded(false);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-colors tabular-nums whitespace-nowrap ${
                    listTab === 'tracks' ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Jalur ({visibleTracks.length})
                </button>
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  listTab === 'spbj'
                    ? 'Cari nomor SPBJ, nama pekerjaan, atau UP3...'
                    : 'Cari nama titik, kategori, atau SPBJ...'
                }
                className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />

              {listTab !== 'spbj' && scopedLocationTags.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleImportFromSpbjTags()}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Muat {scopedLocationTags.length} Titik Tagging SPBJ</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {listTab === 'spbj' ? (
                <>
                  {/* Filter Reset Banner when viewing single SPBJ */}
                  {selectedSpbjId !== 'all' && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-xs">
                      <span className="text-amber-200 truncate">
                        Peta sedang difilter: <strong>{formatSpbjShort(selectedSpbjId)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectSpbjScope('all')}
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Tampilkan Semua
                      </button>
                    </div>
                  )}

                  {/* Legacy / Unassigned Points & Tracks Card */}
                  {(unassignedSummary.points.length > 0 || unassignedSummary.tracks.length > 0) && (
                    <div className="p-3 rounded-xl bg-slate-800/60 border border-amber-500/40 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-amber-300">
                            Titik &amp; Jalur Umum (Belum Terkait SPBJ)
                          </p>
                          <p className="text-[11px] text-slate-300 font-mono tabular-nums mt-0.5">
                            {unassignedSummary.points.length} Titik · {unassignedSummary.tracks.length} Jalur
                            {unassignedSummary.totalMeters > 0
                              ? ` · ${formatDistance(unassignedSummary.totalMeters)}`
                              : ''}
                          </p>
                        </div>
                        {/* Side-by-side File Options */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            aria-label="Pilih format file data umum"
                            value={spbjFileFormat['unassigned'] || 'kmz'}
                            onChange={(e) =>
                              setSpbjFileFormat((prev) => ({
                                ...prev,
                                unassigned: e.target.value as 'kml' | 'kmz' | 'geojson',
                              }))
                            }
                            className="px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-[11px] font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
                          >
                            <option value="kmz">.KMZ</option>
                            <option value="kml">.KML</option>
                            <option value="geojson">.GeoJSON</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              handleExportForSpbj('unassigned', spbjFileFormat['unassigned'] || 'kmz')
                            }
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold whitespace-nowrap"
                            title="Unduh file peta data umum"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh</span>
                          </button>
                        </div>
                      </div>

                      {spbjList.length > 0 && (
                        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-700/70">
                          <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <select
                            aria-label="Pilih SPBJ tujuan untuk menautkan titik umum"
                            value={assignTargetSpbjId}
                            onChange={(e) => setAssignTargetSpbjId(e.target.value)}
                            className="flex-1 min-w-0 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-[11px] text-slate-100 focus:outline-none focus:border-amber-400"
                          >
                            <option value="">Tautkan semua data umum ke SPBJ...</option>
                            {spbjList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.spbjNumber} — {s.projectName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleAssignUnassignedToSpbj}
                            disabled={!assignTargetSpbjId}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            Tautkan
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Per-SPBJ Monitoring List + Side-by-Side File Picker */}
                  {spbjMonitoringRows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-48 text-slate-500 text-center px-4">
                      <FolderKanban className="w-9 h-9 mb-2 opacity-40" />
                      <p className="text-xs font-semibold">Tidak ada SPBJ yang cocok dengan pencarian</p>
                    </div>
                  ) : (
                    spbjMonitoringRows.map((row) => {
                      const isActive = selectedSpbjId === row.spbj.id;
                      const chosenFmt = spbjFileFormat[row.spbj.id] || 'kmz';
                      const hasMapData = row.points.length > 0 || row.tracks.length > 0;
                      const assetBreakdown = [
                        row.garduCount > 0 ? `Gardu ${row.garduCount}` : '',
                        row.trafoCount > 0 ? `Trafo ${row.trafoCount}` : '',
                        row.tiangCount > 0 ? `Tiang ${row.tiangCount}` : '',
                        row.kendalaCount > 0 ? `Kendala ${row.kendalaCount}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <div
                          key={row.spbj.id}
                          className={`p-3 rounded-xl border transition-colors ${
                            isActive
                              ? 'bg-amber-400/10 border-amber-400/60'
                              : 'bg-slate-800/50 border-slate-700/80 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            {/* Left: Monitoring Info per SPBJ (click to select & focus on map) */}
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectSpbjScope(row.spbj.id);
                                if (spbjExpanded) setSpbjExpanded(false);
                              }}
                              className="min-w-0 flex-1 text-left group"
                              title="Klik untuk memfokuskan peta & input ke SPBJ ini"
                            >
                              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-amber-300">
                                <span className="truncate font-bold group-hover:underline">
                                  {row.spbj.spbjNumber}
                                </span>
                                <span className="text-slate-600 shrink-0" aria-hidden="true">·</span>
                                <span className="text-slate-400 shrink-0 font-sans">{row.spbj.up3Name}</span>
                              </div>
                              <h4 className="text-xs font-semibold text-white truncate mt-0.5">
                                {row.spbj.projectName}
                              </h4>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-slate-300 font-mono tabular-nums">
                                <span className={row.points.length > 0 ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                                  {row.points.length} Titik
                                </span>
                                <span className="text-slate-600 font-sans" aria-hidden="true">·</span>
                                <span className={row.tracks.length > 0 ? 'text-sky-300 font-semibold' : 'text-slate-400'}>
                                  {row.tracks.length} Jalur
                                </span>
                                {row.totalMeters > 0 && (
                                  <>
                                    <span className="text-slate-600 font-sans" aria-hidden="true">·</span>
                                    <span className="text-amber-300">{formatDistance(row.totalMeters)}</span>
                                  </>
                                )}
                                {assetBreakdown && (
                                  <>
                                    <span className="text-slate-600 font-sans" aria-hidden="true">·</span>
                                    <span className="text-slate-400 font-sans">{assetBreakdown}</span>
                                  </>
                                )}
                              </div>
                            </button>

                            {/* Right: Side-by-Side File Picker + Unduh / Impor / Peta */}
                            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                              <div className="flex items-center gap-1.5">
                                <select
                                  aria-label={`Pilih file ekspor untuk ${row.spbj.spbjNumber}`}
                                  value={chosenFmt}
                                  onChange={(e) =>
                                    setSpbjFileFormat((prev) => ({
                                      ...prev,
                                      [row.spbj.id]: e.target.value as 'kml' | 'kmz' | 'geojson',
                                    }))
                                  }
                                  className="px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-[11px] font-semibold text-slate-100 focus:outline-none focus:border-amber-400 cursor-pointer"
                                  title="Pilih format file (.KMZ / .KML / .GeoJSON)"
                                >
                                  <option value="kmz">File .KMZ</option>
                                  <option value="kml">File .KML</option>
                                  <option value="geojson">File .GeoJSON</option>
                                </select>

                                <button
                                  type="button"
                                  disabled={!hasMapData}
                                  onClick={() => handleExportForSpbj(row.spbj.id, chosenFmt)}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition-colors disabled:opacity-35 whitespace-nowrap"
                                  title={
                                    hasMapData
                                      ? `Unduh file .${chosenFmt.toUpperCase()} untuk ${row.spbj.spbjNumber}`
                                      : 'Belum ada titik/jalur untuk diunduh'
                                  }
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Unduh</span>
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleTriggerImportForSpbj(row.spbj.id)}
                                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[10px] font-semibold transition-colors whitespace-nowrap"
                                  title="Impor KML/KMZ/GeoJSON langsung ke SPBJ ini"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Impor File</span>
                                </button>

                                {row.tagsCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleImportFromSpbjTags(row.spbj.id)}
                                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[10px] font-semibold transition-colors whitespace-nowrap"
                                    title={`Muat ${row.tagsCount} titik dari Tagging Lokasi SPBJ ini`}
                                  >
                                    <Database className="w-3 h-3" />
                                    <span>Tag ({row.tagsCount})</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectSpbjScope(row.spbj.id);
                                    if (spbjExpanded) setSpbjExpanded(false);
                                  }}
                                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors whitespace-nowrap ${
                                    isActive
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                                  }`}
                                  title="Filter & fokus peta ke SPBJ ini"
                                >
                                  {isActive ? 'Aktif' : 'Buka Peta'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              ) : listTab === 'points' ? (
                filteredPoints.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 text-slate-500 text-center px-4">
                    <MapPin className="w-9 h-9 mb-2 opacity-40" />
                    <p className="text-xs font-semibold">
                      {selectedSpbjId === 'all'
                        ? 'Belum ada waypoint tersimpan'
                        : 'Belum ada waypoint untuk SPBJ ini'}
                    </p>
                  </div>
                ) : (
                  filteredPoints.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        setCenter({ lat: p.lat, lng: p.lng });
                        setZoom((z) => Math.max(z, 16));
                        setSelectedPoint(p);
                      }}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        selectedPoint?.id === p.id
                          ? 'bg-amber-400/10 border-amber-400/50'
                          : 'bg-slate-800/50 border-slate-700/80 hover:border-amber-400/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                              {p.category || 'Waypoint'}
                            </span>
                            <span className="text-slate-600 text-[10px]" aria-hidden="true">·</span>
                            <h4 className="text-white text-xs font-bold truncate">{p.name}</h4>
                          </div>
                          {p.spbjId && (
                            <p className="text-[10px] text-sky-300 font-medium truncate mb-0.5">
                              {formatSpbjShort(p.spbjId)}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-300 font-mono tabular-nums">
                            {coordFormat === 'DD'
                              ? formatCoordsDD(p.lat, p.lng)
                              : formatCoordsDMS(p.lat, p.lng)}
                          </p>
                          {p.description && (
                            <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">{p.description}</p>
                          )}
                          <p className="text-[9px] text-slate-500 mt-1">
                            {new Date(p.timestamp).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => openEditWaypointModal(p)}
                            className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-700 rounded-lg"
                            title="Edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              setConfirmDelete({ open: true, entity: 'point', id: p.id, name: p.name })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : filteredTracks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-slate-500 text-center px-4">
                  <Route className="w-9 h-9 mb-2 opacity-40" />
                  <p className="text-xs font-semibold">
                    {selectedSpbjId === 'all'
                      ? 'Belum ada jalur ukur / tracklog tersimpan'
                      : 'Belum ada jalur ukur / tracklog untuk SPBJ ini'}
                  </p>
                </div>
              ) : (
                filteredTracks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      if (t.points.length > 0) {
                        setCenter({ lat: t.points[0].lat, lng: t.points[0].lng });
                        setZoom((z) => Math.max(z, 15));
                      }
                    }}
                    className="p-3 bg-slate-800/50 rounded-xl border border-slate-700/80 hover:border-blue-400/50 cursor-pointer transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-[10px] font-semibold text-sky-300 shrink-0">{t.type}</span>
                          <span className="text-slate-600 text-[10px]" aria-hidden="true">·</span>
                          <h4 className="text-white text-xs font-bold truncate">{t.name}</h4>
                        </div>
                        {t.spbjId && (
                          <p className="text-[10px] text-amber-300 font-medium truncate mb-0.5">
                            {formatSpbjShort(t.spbjId)}
                          </p>
                        )}
                        <p className="text-xs font-bold text-amber-400 tabular-nums">
                          {formatDistance(t.distanceMeters)} · {t.points.length} titik
                        </p>
                        <p className="text-[9px] text-slate-500 mt-1">
                          {new Date(t.timestamp).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDelete({ open: true, entity: 'track', id: t.id, name: t.name });
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg"
                        title="Hapus Jalur"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Modal: Create / Edit Waypoint (Replaces window.prompt) */}
      {waypointModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveWaypoint}
            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-white"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold">
                  {waypointModal.editingId ? 'Edit Titik Waypoint' : 'Simpan Titik Waypoint Garmin'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWaypointModal((prev) => ({ ...prev, open: false }))}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Kontrak SPBJ
                </label>
                <select
                  value={waypointModal.spbjId}
                  onChange={(e) => setWaypointModal((p) => ({ ...p, spbjId: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">— Umum / Tanpa SPBJ —</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Nama Titik / Lokasi *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={waypointModal.name}
                  onChange={(e) => setWaypointModal((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Contoh: Tiang JTM T-14 atau Gardu B2"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Kategori Aset
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['Waypoint', 'Tiang', 'Gardu', 'Trafo', 'Kendala'] as MapPointCategory[]).map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => setWaypointModal((p) => ({ ...p, category: cat }))}
                      className={`py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                        waypointModal.category === cat
                          ? 'bg-amber-400 text-slate-950 border-amber-400'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                    Latitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={waypointModal.lat}
                    onChange={(e) => setWaypointModal((p) => ({ ...p, lat: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                    Longitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={waypointModal.lng}
                    onChange={(e) => setWaypointModal((p) => ({ ...p, lng: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Catatan Lapangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={waypointModal.description}
                  onChange={(e) => setWaypointModal((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Keterangan konstruksi, kondisi akses, dll..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWaypointModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Titik
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Save Measured Path or Tracklog */}
      {saveTrackModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSaveTrack}
            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-white"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Route className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold">
                  Simpan {saveTrackModal.type === 'Tracklog' ? 'GPS Tracklog' : 'Jalur Pengukuran'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSaveTrackModal((p) => ({ ...p, open: false }))}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">Total Panjang Jalur</span>
                <span className="text-base font-black text-amber-400">
                  {formatDistance(calcPathDistanceMeters(saveTrackModal.points))} ({saveTrackModal.points.length} titik)
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Kontrak SPBJ
                </label>
                <select
                  value={saveTrackModal.spbjId}
                  onChange={(e) => setSaveTrackModal((p) => ({ ...p, spbjId: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">— Umum / Tanpa SPBJ —</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Nama Jalur / Feeder *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={saveTrackModal.name}
                  onChange={(e) => setSaveTrackModal((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Catatan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={saveTrackModal.description}
                  onChange={(e) => setSaveTrackModal((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveTrackModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Jalur
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Offline Area Tile Cache Downloader */}
      {showTileModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-white">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DownloadCloud className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold">Unduh Peta Area untuk Offline</h3>
              </div>
              <button
                onClick={() => {
                  abortControllerRef.current?.abort();
                  setShowTileModal(false);
                }}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Simpan potongan peta area proyek ke perangkat saat online agar citra satelit / peta jalan tetap tampil di mode <strong>Garmin Offline</strong> ketika di lapangan tanpa sinyal.
              </p>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Cache Tersimpan di Perangkat</span>
                <span className="font-mono font-bold text-emerald-400">
                  {tileStats.count} tile ({(tileStats.totalBytes / (1024 * 1024)).toFixed(2)} MB)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                    Sumber Peta Offline
                  </label>
                  <select
                    value={downloadLayer}
                    onChange={(e) => setDownloadLayer(e.target.value as OfflineTileLayer)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="satellite">Satelit (Esri Imagery)</option>
                    <option value="osm">Peta Jalan (OpenStreetMap)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                    Radius Area
                  </label>
                  <select
                    value={downloadRadiusKm}
                    onChange={(e) => setDownloadRadiusKm(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value={1.5}>1.5 KM (Ringan)</option>
                    <option value={3}>3 KM (Standar Proyek)</option>
                    <option value={5}>5 KM (Area Luas)</option>
                  </select>
                </div>
              </div>

              {downloadProgress.active && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-mono text-sky-300">
                    <span>Mengunduh tile peta...</span>
                    <span>
                      {downloadProgress.done} / {downloadProgress.total}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{
                        width: `${Math.round((downloadProgress.done / Math.max(1, downloadProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                onClick={handleClearTileCache}
                disabled={downloadProgress.active || tileStats.count === 0}
                className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold disabled:opacity-40"
              >
                Hapus Cache
              </button>
              <div className="flex items-center gap-2">
                {downloadProgress.active ? (
                  <button
                    onClick={() => abortControllerRef.current?.abort()}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-white"
                  >
                    Hentikan
                  </button>
                ) : (
                  <button
                    onClick={handleStartTileDownload}
                    disabled={!isOnline}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" /> Unduh Area Sekarang
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete (Replaces window.confirm) */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-bold">Konfirmasi Hapus</h3>
            </div>
            <p className="text-xs text-slate-300">
              Hapus {confirmDelete.entity === 'point' ? 'waypoint' : 'jalur'}{' '}
              <strong className="text-white">"{confirmDelete.name}"</strong>? Tindakan ini tidak dapat
              dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Bridge component for Google Maps online mode with polylines + electrical circuit overlay + GPS cursor + camera sync
const GoogleMapBridge: React.FC<{
  center: LatLngPoint;
  zoom: number;
  onCenterChange: (c: LatLngPoint) => void;
  onZoomChange: (z: number) => void;
  mapTypeId: string;
  showCircuitOverlay: boolean;
  circuitOverlayData: ElectricalCircuitOverlayData;
  points: MapPoint[];
  tracks: MapTrack[];
  measurePath: LatLngPoint[];
  activeTrackPath: MapTrackPoint[];
  userGps: { lat: number; lng: number; accuracy?: number } | null;
  onMapClick: (latLng: LatLngPoint) => void;
  onSelectPoint: (pt: MapPoint) => void;
}> = ({
  center,
  zoom,
  onCenterChange,
  onZoomChange,
  mapTypeId,
  showCircuitOverlay,
  circuitOverlayData,
  points,
  tracks,
  measurePath,
  activeTrackPath,
  userGps,
  onMapClick,
  onSelectPoint,
}) => {
  return (
    <GoogleMap
      mapId={MAP_ID}
      center={center}
      zoom={zoom}
      onCameraChanged={(ev) => {
        onCenterChange(ev.detail.center);
        onZoomChange(ev.detail.zoom);
      }}
      mapTypeId={mapTypeId}
      onClick={(e) => {
        if (e.detail.latLng) {
          onMapClick({ lat: e.detail.latLng.lat, lng: e.detail.latLng.lng });
        }
      }}
      disableDefaultUI
      gestureHandling={'greedy'}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
    >
      {/* Saved Waypoints */}
      {points.map((p) => {
        const pinColor = CATEGORY_PIN_COLOR[p.category || 'Waypoint'] || '#f59e0b';
        const isPowerSource = showCircuitOverlay && (p.category === 'Gardu' || p.category === 'Trafo');
        return (
          <AdvancedMarker
            key={p.id}
            position={{ lat: p.lat, lng: p.lng }}
            title={p.name}
            onClick={() => onSelectPoint(p)}
          >
            <div className="relative group cursor-pointer">
              <div
                className={`w-5 h-5 bg-slate-900 rounded-full border-2 flex items-center justify-center shadow-lg group-hover:scale-125 transition-transform ${
                  isPowerSource ? 'ring-2 ring-amber-400/70 ring-offset-1 ring-offset-slate-950' : ''
                }`}
                style={{ borderColor: pinColor }}
              >
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: pinColor }} />
              </div>
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-0.5 bg-slate-900/95 text-white text-[10px] font-bold rounded shadow-xl border border-slate-700 whitespace-nowrap pointer-events-none">
                {p.name}
              </div>
            </div>
          </AdvancedMarker>
        );
      })}

      {/* Live GPS Cursor */}
      {userGps && (
        <AdvancedMarker position={{ lat: userGps.lat, lng: userGps.lng }} title="Posisi GPS Anda">
          <div className="relative flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-cyan-400/25 border border-cyan-300 animate-ping absolute" />
            <div className="w-4 h-4 rounded-full bg-cyan-400 border-2 border-white shadow-lg relative" />
          </div>
        </AdvancedMarker>
      )}

      {/* Measurement Vertices */}
      {measurePath.map((pos, idx) => (
        <AdvancedMarker key={`measure-${idx}`} position={pos}>
          <div className="w-3.5 h-3.5 bg-blue-500 border-2 border-white rounded-full shadow-lg flex items-center justify-center text-[8px] font-bold text-white">
            {idx + 1}
          </div>
        </AdvancedMarker>
      ))}

      {/* Saved Tracks (when circuit overlay is off) */}
      {!showCircuitOverlay &&
        tracks.map((trk) => (
          <GooglePolyline
            key={trk.id}
            path={trk.points}
            color={trk.type === 'Tracklog' ? '#10b981' : '#38bdf8'}
          />
        ))}

      {/* Custom Electrical Circuit Paths Overlay */}
      {showCircuitOverlay &&
        circuitOverlayData.paths.map((circuit) => (
          <GoogleCircuitPolyline key={circuit.id} circuit={circuit} />
        ))}

      {/* Active GPS Tracklog */}
      {activeTrackPath.length > 1 && (
        <GooglePolyline path={activeTrackPath} color="#22c55e" />
      )}

      {/* Active Distance Measurement */}
      {measurePath.length > 1 && <GooglePolyline path={measurePath} color="#3b82f6" />}
    </GoogleMap>
  );
};

const GooglePolyline: React.FC<{ path: LatLngPoint[]; color: string }> = ({ path, color }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    const poly = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: color,
      strokeOpacity: 1.0,
      strokeWeight: 3.5,
      map,
    });
    return () => {
      poly.setMap(null);
    };
  }, [map, path, color]);

  return null;
};

const GoogleCircuitPolyline: React.FC<{ circuit: ElectricalCircuitPath }> = ({ circuit }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || circuit.points.length < 2) return;

    const halo = new google.maps.Polyline({
      path: circuit.points,
      geodesic: true,
      strokeColor: circuit.color,
      strokeOpacity: 0.28,
      strokeWeight: 8,
      map,
    });

    const icons: google.maps.IconSequence[] = [
      {
        icon: {
          path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 2.8,
          strokeColor: '#0f172a',
          strokeWeight: 1,
          fillColor: circuit.color,
          fillOpacity: 1,
        },
        offset: '50%',
        repeat: '90px',
      },
    ];

    if (circuit.dashed) {
      icons.unshift({
        icon: {
          path: 'M 0,-1 0,1',
          strokeOpacity: 1,
          strokeColor: circuit.color,
          scale: 2.5,
        },
        offset: '0',
        repeat: '14px',
      });
    }

    const conductor = new google.maps.Polyline({
      path: circuit.points,
      geodesic: true,
      strokeColor: circuit.color,
      strokeOpacity: circuit.dashed ? 0 : 0.95,
      strokeWeight: circuit.voltageClass === 'JTM 20kV' ? 3.5 : 2.5,
      icons,
      map,
    });

    return () => {
      halo.setMap(null);
      conductor.setMap(null);
    };
  }, [map, circuit]);

  return null;
};
