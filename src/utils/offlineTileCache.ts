import { latLngToTile } from './geoUtils';

export type OfflineTileLayer = 'osm' | 'satellite';

const DB_NAME = 'sm_offline_map_tiles_v1';
const STORE_NAME = 'tiles';
const DB_VERSION = 1;

interface StoredTile {
  key: string;
  layer: OfflineTileLayer;
  z: number;
  x: number;
  y: number;
  blob: Blob;
  size: number;
  cachedAt: number;
}

function openTileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function buildTileKey(layer: OfflineTileLayer, z: number, x: number, y: number): string {
  return `${layer}/${z}/${x}/${y}`;
}

export function getRemoteTileUrl(layer: OfflineTileLayer, z: number, x: number, y: number): string {
  if (layer === 'satellite') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

export async function getTileBlobFromCache(
  layer: OfflineTileLayer,
  z: number,
  x: number,
  y: number
): Promise<Blob | null> {
  try {
    const db = await openTileDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(buildTileKey(layer, z, x, y));
      req.onsuccess = () => {
        const record = req.result as StoredTile | undefined;
        resolve(record?.blob || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveTileBlobToCache(
  layer: OfflineTileLayer,
  z: number,
  x: number,
  y: number,
  blob: Blob
): Promise<void> {
  try {
    const db = await openTileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const item: StoredTile = {
        key: buildTileKey(layer, z, x, y),
        layer,
        z,
        x,
        y,
        blob,
        size: blob.size,
        cachedAt: Date.now(),
      };
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function getTileCacheStats(): Promise<{ count: number; totalBytes: number }> {
  try {
    const db = await openTileDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredTile[];
        const totalBytes = rows.reduce((acc, r) => acc + (r.size || 0), 0);
        resolve({ count: rows.length, totalBytes });
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0 });
    });
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export async function clearTileCache(): Promise<void> {
  try {
    const db = await openTileDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export interface DownloadTilesOptions {
  centerLat: number;
  centerLng: number;
  minZoom?: number;
  maxZoom?: number;
  radiusKm?: number;
  layer: OfflineTileLayer;
  onProgress?: (done: number, total: number, downloaded: number) => void;
  signal?: AbortSignal;
}

export function listAreaTiles(
  centerLat: number,
  centerLng: number,
  minZoom: number,
  maxZoom: number,
  radiusKm: number
): { z: number; x: number; y: number }[] {
  const latDelta = radiusKm / 110.574;
  const lngDelta = radiusKm / (111.32 * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180)));

  const north = centerLat + latDelta;
  const south = centerLat - latDelta;
  const east = centerLng + lngDelta;
  const west = centerLng - lngDelta;

  const tiles: { z: number; x: number; y: number }[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const topLeft = latLngToTile(north, west, z);
    const bottomRight = latLngToTile(south, east, z);
    const maxTileIndex = Math.pow(2, z) - 1;
    const minX = Math.max(0, Math.min(topLeft.x, bottomRight.x));
    const maxX = Math.min(maxTileIndex, Math.max(topLeft.x, bottomRight.x));
    const minY = Math.max(0, Math.min(topLeft.y, bottomRight.y));
    const maxY = Math.min(maxTileIndex, Math.max(topLeft.y, bottomRight.y));

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        tiles.push({ z, x, y });
      }
    }
  }
  return tiles;
}

export async function downloadAreaTiles({
  centerLat,
  centerLng,
  minZoom = 12,
  maxZoom = 16,
  radiusKm = 3,
  layer,
  onProgress,
  signal,
}: DownloadTilesOptions): Promise<{ total: number; downloaded: number; skipped: number }> {
  const tileList = listAreaTiles(centerLat, centerLng, minZoom, maxZoom, radiusKm);
  let done = 0;
  let downloaded = 0;
  let skipped = 0;

  // Cap batch size gently so we never overload tile servers or IndexedDB
  const cappedTiles = tileList.slice(0, 450);
  const total = cappedTiles.length;

  const concurrency = 4;
  let index = 0;

  async function worker() {
    while (index < total) {
      if (signal?.aborted) break;
      const current = cappedTiles[index++];
      if (!current) break;

      const existing = await getTileBlobFromCache(layer, current.z, current.x, current.y);
      if (existing) {
        skipped++;
      } else {
        try {
          const url = getRemoteTileUrl(layer, current.z, current.x, current.y);
          const res = await fetch(url, { mode: 'cors', signal });
          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 0) {
              await saveTileBlobToCache(layer, current.z, current.x, current.y, blob);
              downloaded++;
            }
          }
        } catch {
          // Ignore individual tile failure if offline or aborted
        }
      }
      done++;
      onProgress?.(done, total, downloaded);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { total, downloaded, skipped };
}
