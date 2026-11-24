import { MapPoint, MapTrack } from '../types';
import {
  upsertMapPoint,
  deleteMapPoint,
  upsertMapTrack,
  deleteMapTrack,
} from './firestoreSync';

const POINTS_CACHE_KEY = 'sm_map_points_cache_v1';
const TRACKS_CACHE_KEY = 'sm_map_tracks_cache_v1';
const SYNC_QUEUE_KEY = 'sm_map_sync_queue_v1';

export type PendingSyncOp =
  | { id: string; entity: 'point'; action: 'upsert'; payload: MapPoint; queuedAt: string }
  | { id: string; entity: 'point'; action: 'delete'; queuedAt: string }
  | { id: string; entity: 'track'; action: 'upsert'; payload: MapTrack; queuedAt: string }
  | { id: string; entity: 'track'; action: 'delete'; queuedAt: string };

export function loadCachedMapPoints(): MapPoint[] {
  try {
    const raw = localStorage.getItem(POINTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedMapPoints(points: MapPoint[]): void {
  try {
    localStorage.setItem(POINTS_CACHE_KEY, JSON.stringify(points));
  } catch {
    // Ignore storage full errors
  }
}

export function loadCachedMapTracks(): MapTrack[] {
  try {
    const raw = localStorage.getItem(TRACKS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedMapTracks(tracks: MapTrack[]): void {
  try {
    localStorage.setItem(TRACKS_CACHE_KEY, JSON.stringify(tracks));
  } catch {
    // Ignore storage full errors
  }
}

export function loadPendingSyncQueue(): PendingSyncOp[] {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingSyncQueue(queue: PendingSyncOp[]): void {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore
  }
}

export function enqueueSyncOp(op: PendingSyncOp): PendingSyncOp[] {
  const queue = loadPendingSyncQueue();
  // Replace older pending op for the same entity+id
  const filtered = queue.filter((q) => !(q.entity === op.entity && q.id === op.id));
  const next = [...filtered, op];
  savePendingSyncQueue(next);
  return next;
}

/**
 * Merges remote Firestore points with any pending offline local changes
 * so offline edits are never clobbered before they finish syncing.
 */
export function mergePointsWithQueue(remotePoints: MapPoint[]): MapPoint[] {
  const queue = loadPendingSyncQueue().filter((q) => q.entity === 'point');
  const map: Record<string, MapPoint> = {};
  for (const pt of remotePoints) {
    map[pt.id] = pt;
  }
  for (const op of queue) {
    if (op.action === 'upsert') {
      map[op.id] = op.payload;
    } else if (op.action === 'delete') {
      delete map[op.id];
    }
  }
  const merged = Object.values(map).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  saveCachedMapPoints(merged);
  return merged;
}

export function mergeTracksWithQueue(remoteTracks: MapTrack[]): MapTrack[] {
  const queue = loadPendingSyncQueue().filter((q) => q.entity === 'track');
  const map: Record<string, MapTrack> = {};
  for (const tr of remoteTracks) {
    map[tr.id] = tr;
  }
  for (const op of queue) {
    if (op.action === 'upsert') {
      map[op.id] = op.payload;
    } else if (op.action === 'delete') {
      delete map[op.id];
    }
  }
  const merged = Object.values(map).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  saveCachedMapTracks(merged);
  return merged;
}

export async function saveMapPointOfflineFirst(
  point: MapPoint,
  currentPoints: MapPoint[]
): Promise<{ nextPoints: MapPoint[]; pendingCount: number }> {
  const exists = currentPoints.some((p) => p.id === point.id);
  const nextPoints = exists
    ? currentPoints.map((p) => (p.id === point.id ? point : p))
    : [point, ...currentPoints];
  saveCachedMapPoints(nextPoints);

  if (navigator.onLine) {
    try {
      await upsertMapPoint(point);
      return { nextPoints, pendingCount: loadPendingSyncQueue().length };
    } catch {
      const q = enqueueSyncOp({
        id: point.id,
        entity: 'point',
        action: 'upsert',
        payload: point,
        queuedAt: new Date().toISOString(),
      });
      return { nextPoints, pendingCount: q.length };
    }
  }

  const q = enqueueSyncOp({
    id: point.id,
    entity: 'point',
    action: 'upsert',
    payload: point,
    queuedAt: new Date().toISOString(),
  });
  return { nextPoints, pendingCount: q.length };
}

export async function removeMapPointOfflineFirst(
  id: string,
  currentPoints: MapPoint[]
): Promise<{ nextPoints: MapPoint[]; pendingCount: number }> {
  const nextPoints = currentPoints.filter((p) => p.id !== id);
  saveCachedMapPoints(nextPoints);

  if (navigator.onLine) {
    try {
      await deleteMapPoint(id);
      return { nextPoints, pendingCount: loadPendingSyncQueue().length };
    } catch {
      const q = enqueueSyncOp({
        id,
        entity: 'point',
        action: 'delete',
        queuedAt: new Date().toISOString(),
      });
      return { nextPoints, pendingCount: q.length };
    }
  }

  const q = enqueueSyncOp({
    id,
    entity: 'point',
    action: 'delete',
    queuedAt: new Date().toISOString(),
  });
  return { nextPoints, pendingCount: q.length };
}

export async function saveMapTrackOfflineFirst(
  track: MapTrack,
  currentTracks: MapTrack[]
): Promise<{ nextTracks: MapTrack[]; pendingCount: number }> {
  const exists = currentTracks.some((t) => t.id === track.id);
  const nextTracks = exists
    ? currentTracks.map((t) => (t.id === track.id ? track : t))
    : [track, ...currentTracks];
  saveCachedMapTracks(nextTracks);

  if (navigator.onLine) {
    try {
      await upsertMapTrack(track);
      return { nextTracks, pendingCount: loadPendingSyncQueue().length };
    } catch {
      const q = enqueueSyncOp({
        id: track.id,
        entity: 'track',
        action: 'upsert',
        payload: track,
        queuedAt: new Date().toISOString(),
      });
      return { nextTracks, pendingCount: q.length };
    }
  }

  const q = enqueueSyncOp({
    id: track.id,
    entity: 'track',
    action: 'upsert',
    payload: track,
    queuedAt: new Date().toISOString(),
  });
  return { nextTracks, pendingCount: q.length };
}

export async function removeMapTrackOfflineFirst(
  id: string,
  currentTracks: MapTrack[]
): Promise<{ nextTracks: MapTrack[]; pendingCount: number }> {
  const nextTracks = currentTracks.filter((t) => t.id !== id);
  saveCachedMapTracks(nextTracks);

  if (navigator.onLine) {
    try {
      await deleteMapTrack(id);
      return { nextTracks, pendingCount: loadPendingSyncQueue().length };
    } catch {
      const q = enqueueSyncOp({
        id,
        entity: 'track',
        action: 'delete',
        queuedAt: new Date().toISOString(),
      });
      return { nextTracks, pendingCount: q.length };
    }
  }

  const q = enqueueSyncOp({
    id,
    entity: 'track',
    action: 'delete',
    queuedAt: new Date().toISOString(),
  });
  return { nextTracks, pendingCount: q.length };
}

export async function flushPendingMapSyncQueue(): Promise<{ synced: number; remaining: number }> {
  const queue = loadPendingSyncQueue();
  if (queue.length === 0 || !navigator.onLine) {
    return { synced: 0, remaining: queue.length };
  }

  const remaining: PendingSyncOp[] = [];
  let synced = 0;

  for (const op of queue) {
    try {
      if (op.entity === 'point') {
        if (op.action === 'upsert') await upsertMapPoint(op.payload);
        else await deleteMapPoint(op.id);
      } else {
        if (op.action === 'upsert') await upsertMapTrack(op.payload);
        else await deleteMapTrack(op.id);
      }
      synced++;
    } catch {
      remaining.push(op);
    }
  }

  savePendingSyncQueue(remaining);
  return { synced, remaining: remaining.length };
}
