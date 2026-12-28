import type { BackingTrack } from './types';
import { tr } from '@/i18n';

/**
 * Offline storage for backing tracks.
 *
 * Track audio is deliberately NOT precached by the service worker (see
 * vite.config.ts). Instead users press "Save offline", which downloads the
 * files the player actually uses into a dedicated Cache Storage bucket. The
 * player reads through `fetchTrackFile`, which checks this cache first, so
 * saved tracks play with no network at all.
 */
export const TRACK_CACHE = 'musora-tracks-v1';

export type TrackErrorKind = 'offline' | 'not-found' | 'http' | 'network' | 'decode' | 'quota' | 'unsupported' | 'aborted';

export class TrackFileError extends Error {
  constructor(
    public kind: TrackErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'TrackFileError';
  }
}

export function trackFileUrl(file: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return new URL(`${base.replace(/\/?$/, '/')}${file.replace(/^\//, '')}`, window.location.origin).href;
}

/** Files needed for playback: real stems when present, otherwise the full mix. */
export function playbackFiles(track: BackingTrack): { file: string; bytes: number }[] {
  return track.stems.length ? track.stems.map((s) => ({ file: s.file, bytes: s.bytes })) : [{ file: track.mix.file, bytes: track.mix.bytes }];
}

export function playbackBytes(track: BackingTrack): number {
  return playbackFiles(track).reduce((a, f) => a + f.bytes, 0);
}

export function offlineSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window && window.isSecureContext;
}

async function openCache(): Promise<Cache> {
  if (!offlineSupported()) throw new TrackFileError('unsupported', tr('Offline saving needs a secure (https) connection and a browser with Cache Storage.'));
  return caches.open(TRACK_CACHE);
}

export async function isTrackSaved(track: BackingTrack): Promise<boolean> {
  if (!offlineSupported()) return false;
  try {
    const cache = await caches.open(TRACK_CACHE);
    for (const f of playbackFiles(track)) if (!(await cache.match(trackFileUrl(f.file)))) return false;
    return true;
  } catch {
    return false;
  }
}

function isHtml(res: Response) {
  return (res.headers.get('content-type') || '').includes('text/html');
}

/** Network fetch with friendly errors. Dev servers answer unknown paths with index.html — treat that as 404. */
async function networkFetch(url: string, signal?: AbortSignal): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new TrackFileError('offline', tr("You're offline and this track isn't saved for offline use. Reconnect, or save it offline next time you're online."));
  }
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new TrackFileError('aborted', tr('Loading was cancelled.'));
    throw new TrackFileError('network', tr("The track couldn't be downloaded. Check your connection and try again."));
  }
  if (res.status === 404 || (res.ok && isHtml(res))) throw new TrackFileError('not-found', tr('The audio file for this track is missing (404). Try regenerating the demo library.'));
  if (!res.ok) throw new TrackFileError('http', tr('The server returned an error ({status}) for this track.', { status: res.status }));
  return res;
}

/** Cache-first fetch of one track file as an ArrayBuffer. */
export async function fetchTrackFile(file: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const url = trackFileUrl(file);
  if (offlineSupported()) {
    try {
      const hit = await caches.match(url, { cacheName: TRACK_CACHE });
      if (hit) return await hit.arrayBuffer();
    } catch {
      /* fall through to network */
    }
  }
  const res = await networkFetch(url, signal);
  return res.arrayBuffer();
}

function isQuotaError(e: unknown): boolean {
  const n = (e as DOMException)?.name;
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || (e as DOMException)?.code === 22;
}

/**
 * Download every playback file of a track into Cache Storage.
 * Reports progress 0..1 (by bytes). On failure, partial files are removed.
 */
export async function saveTrackOffline(track: BackingTrack, onProgress: (frac: number) => void, signal?: AbortSignal): Promise<void> {
  const cache = await openCache();
  const files = playbackFiles(track);
  const total = files.reduce((a, f) => a + f.bytes, 0) || 1;
  let done = 0;
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota && est.usage !== undefined && est.quota - est.usage < total * 1.2) {
      throw new TrackFileError('quota', tr('Not enough storage space: this track needs about {total} MB. Remove other offline tracks or free up space.', { total: (total / 1048576).toFixed(1) }));
    }
    void navigator.storage?.persist?.().catch(() => undefined);
    onProgress(0);
    for (const f of files) {
      const url = trackFileUrl(f.file);
      const res = await networkFetch(url, signal);
      const chunks: Uint8Array[] = [];
      if (res.body) {
        const reader = res.body.getReader();
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          if (value) {
            chunks.push(value);
            done += value.byteLength;
            onProgress(Math.min(0.99, done / total));
          }
        }
      } else {
        const buf = new Uint8Array(await res.arrayBuffer());
        chunks.push(buf);
        done += buf.byteLength;
        onProgress(Math.min(0.99, done / total));
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
      await cache.put(url, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(blob.size) } }));
    }
    onProgress(1);
  } catch (e) {
    await removeTrackOffline(track).catch(() => undefined);
    if (e instanceof TrackFileError) throw e;
    if (isQuotaError(e)) throw new TrackFileError('quota', tr('Your device ran out of storage space for offline tracks. Remove other saved tracks or free up space.'));
    if ((e as Error)?.name === 'AbortError') throw new TrackFileError('aborted', tr('Download cancelled.'));
    throw new TrackFileError('network', tr('Saving failed. Check your connection and try again.'));
  }
}

export async function removeTrackOffline(track: BackingTrack): Promise<void> {
  if (!offlineSupported()) return;
  const cache = await caches.open(TRACK_CACHE);
  await Promise.all([track.mix.file, ...track.stems.map((s) => s.file)].map((f) => cache.delete(trackFileUrl(f))));
}

/** Ids of tracks fully saved offline. */
export async function listSavedTrackIds(tracks: BackingTrack[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (!offlineSupported()) return out;
  for (const t of tracks) if (await isTrackSaved(t)) out.add(t.id);
  return out;
}
