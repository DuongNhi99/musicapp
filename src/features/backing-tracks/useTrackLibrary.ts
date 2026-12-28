import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Playlist } from '@/services/storage/db';
import { getTrack } from '@/data/backing-tracks/tracks';
import { tr } from '@/i18n';

export function useFavorites() {
  const rows = useLiveQuery(() => db.trackFavorites.toArray(), []);
  const ids = useMemo(() => new Set((rows ?? []).map((r) => r.trackId)), [rows]);
  return { favorites: ids, loaded: rows !== undefined };
}

export async function toggleFavorite(trackId: string): Promise<boolean> {
  const existing = await db.trackFavorites.get(trackId);
  if (existing) {
    await db.trackFavorites.delete(trackId);
    return false;
  }
  await db.trackFavorites.put({ trackId, createdAt: Date.now() });
  return true;
}

/** Most recent play per track (newest first). */
export function useRecentlyPlayed(limit = 12) {
  const rows = useLiveQuery(() => db.trackHistory.orderBy('playedAt').reverse().limit(200).toArray(), []);
  return useMemo(() => {
    const seen = new Set<string>();
    const out: { trackId: string; playedAt: number }[] = [];
    for (const r of rows ?? []) {
      if (seen.has(r.trackId) || !getTrack(r.trackId)) continue;
      seen.add(r.trackId);
      out.push({ trackId: r.trackId, playedAt: r.playedAt });
      if (out.length >= limit) break;
    }
    return { recent: out, loaded: rows !== undefined };
  }, [rows, limit]);
}

export async function clearHistory() {
  await db.trackHistory.clear();
}

export function usePlaylists() {
  const rows = useLiveQuery(() => db.playlists.orderBy('createdAt').toArray(), []);
  return { playlists: rows ?? [], loaded: rows !== undefined };
}

export async function createPlaylist(name: string, trackIds: string[] = []): Promise<number> {
  const now = Date.now();
  return (await db.playlists.add({ name: name.trim() || tr('Untitled playlist'), trackIds, createdAt: now, updatedAt: now })) as number;
}

export async function renamePlaylist(id: number, name: string) {
  await db.playlists.update(id, { name: name.trim() || tr('Untitled playlist'), updatedAt: Date.now() });
}

export async function deletePlaylist(id: number) {
  await db.playlists.delete(id);
}

export async function addToPlaylist(id: number, trackId: string): Promise<boolean> {
  const p = await db.playlists.get(id);
  if (!p) return false;
  if (p.trackIds.includes(trackId)) return false;
  await db.playlists.update(id, { trackIds: [...p.trackIds, trackId], updatedAt: Date.now() });
  return true;
}

export async function removeFromPlaylist(id: number, index: number) {
  const p = await db.playlists.get(id);
  if (!p) return;
  await db.playlists.update(id, { trackIds: p.trackIds.filter((_, i) => i !== index), updatedAt: Date.now() });
}

export async function moveInPlaylist(id: number, from: number, to: number) {
  const p = await db.playlists.get(id);
  if (!p || to < 0 || to >= p.trackIds.length) return;
  const ids = [...p.trackIds];
  const [x] = ids.splice(from, 1);
  ids.splice(to, 0, x);
  await db.playlists.update(id, { trackIds: ids, updatedAt: Date.now() });
}

export function playlistTrackIds(p: Playlist): string[] {
  return p.trackIds.filter((id) => getTrack(id));
}
