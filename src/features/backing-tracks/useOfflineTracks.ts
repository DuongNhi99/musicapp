import { create } from 'zustand';
import { TRACKS, getTrack } from '@/data/backing-tracks/tracks';
import { listSavedTrackIds, offlineSupported, removeTrackOffline, saveTrackOffline, TrackFileError } from '@/services/backing-tracks/offlineCache';
import { tr } from '@/i18n';

export type OfflineStatus = 'unknown' | 'not-saved' | 'saving' | 'saved' | 'error' | 'unsupported';

export interface OfflineEntry {
  status: OfflineStatus;
  progress: number;
  error?: string;
}

interface OfflineState {
  entries: Record<string, OfflineEntry>;
  scanned: boolean;
  scan: () => Promise<void>;
  save: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/** Per-track "Save offline" status, backed by Cache Storage (see services/backing-tracks/offlineCache.ts). */
export const useOfflineTracks = create<OfflineState>((set, get) => {
  const put = (id: string, e: OfflineEntry) => set({ entries: { ...get().entries, [id]: e } });
  return {
    entries: {},
    scanned: false,
    scan: async () => {
      if (!offlineSupported()) {
        set({ scanned: true, entries: Object.fromEntries(TRACKS.map((t) => [t.id, { status: 'unsupported' as const, progress: 0 }])) });
        return;
      }
      const saved = await listSavedTrackIds(TRACKS);
      const cur = get().entries;
      const entries: Record<string, OfflineEntry> = {};
      for (const t of TRACKS) entries[t.id] = cur[t.id]?.status === 'saving' ? cur[t.id] : { status: saved.has(t.id) ? 'saved' : 'not-saved', progress: saved.has(t.id) ? 1 : 0 };
      set({ entries, scanned: true });
    },
    save: async (id) => {
      const t = getTrack(id);
      if (!t || get().entries[id]?.status === 'saving') return;
      put(id, { status: 'saving', progress: 0 });
      try {
        await saveTrackOffline(t, (p) => put(id, { status: 'saving', progress: p }));
        put(id, { status: 'saved', progress: 1 });
      } catch (e) {
        put(id, { status: 'error', progress: 0, error: e instanceof TrackFileError ? e.message : tr('Saving failed. Please try again.') });
      }
    },
    remove: async (id) => {
      const t = getTrack(id);
      if (!t) return;
      await removeTrackOffline(t).catch(() => undefined);
      put(id, { status: 'not-saved', progress: 0 });
    },
  };
});

/** Lazily scan Cache Storage once. */
export function ensureOfflineScan() {
  const s = useOfflineTracks.getState();
  if (!s.scanned) void s.scan();
}
