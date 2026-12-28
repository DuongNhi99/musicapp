import { useEffect } from 'react';
import { CheckCircle2, CloudDownload, Loader2, Trash2, AlertTriangle, CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/display';
import { toast } from '@/components/feedback/toast';
import { playbackBytes } from '@/services/backing-tracks/offlineCache';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { ensureOfflineScan, useOfflineTracks } from '../useOfflineTracks';
import { tr } from '@/i18n';

const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

export function useOfflineEntry(trackId: string) {
  useEffect(() => ensureOfflineScan(), []);
  return useOfflineTracks((s) => s.entries[trackId]) ?? { status: 'unknown' as const, progress: 0 };
}

/** Small status badge for cards. */
export function OfflineBadge({ trackId }: { trackId: string }) {
  const e = useOfflineEntry(trackId);
  if (e.status === 'saved')
    return (
      <Badge tone="green">
        <CheckCircle2 className="h-3 w-3" /> {tr('Offline')}
      </Badge>
    );
  if (e.status === 'saving')
    return (
      <Badge tone="blue">
        <Loader2 className="h-3 w-3 animate-spin" /> {Math.round(e.progress * 100)}%
      </Badge>
    );
  return null;
}

/** Full control: save / progress / saved (remove) / error (retry). */
export function OfflineButton({ track, size = 'md' }: { track: BackingTrack; size?: 'sm' | 'md' }) {
  const e = useOfflineEntry(track.id);
  const save = useOfflineTracks((s) => s.save);
  const remove = useOfflineTracks((s) => s.remove);
  const bytes = playbackBytes(track);

  if (e.status === 'unsupported')
    return (
      <Button size={size} variant="ghost" disabled icon={<CloudOff className="h-4 w-4" />} title={tr('Offline saving needs https and Cache Storage support')}>
        {tr('Offline unavailable')}
      </Button>
    );
  if (e.status === 'saving')
    return (
      <Button size={size} variant="blue" disabled icon={<Loader2 className="h-4 w-4 animate-spin" />} aria-live="polite">
        {tr('Saving… {progress}%', { progress: Math.round(e.progress * 100) })}
      </Button>
    );
  if (e.status === 'saved')
    return (
      <Button
        size={size}
        variant="secondary"
        icon={<Trash2 className="h-4 w-4" />}
        onClick={async () => {
          await remove(track.id);
          toast.info(tr('Offline copy removed'), track.title);
        }}
        title={tr('Saved for offline use — click to remove the offline copy')}
      >
        <span className="inline-flex items-center gap-1 text-green">
          <CheckCircle2 className="h-4 w-4" /> {tr('Saved')}
        </span>
        <span className="text-muted">{tr('· Remove')}</span>
      </Button>
    );
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size={size}
        variant={e.status === 'error' ? 'danger' : 'secondary'}
        icon={e.status === 'error' ? <AlertTriangle className="h-4 w-4" /> : <CloudDownload className="h-4 w-4" />}
        onClick={async () => {
          await save(track.id);
          const after = useOfflineTracks.getState().entries[track.id];
          if (after?.status === 'saved') toast.success(tr('Saved for offline'), `${track.title} · ${mb(bytes)}`);
          else if (after?.error) toast.error(tr('Could not save offline'), after.error);
        }}
        disabled={e.status === 'unknown'}
      >
        {e.status === 'error' ? tr('Retry save') : tr('Save offline')} <span className="font-mono text-xs text-muted">{mb(bytes)}</span>
      </Button>
      {e.status === 'error' && e.error && <p className="max-w-xs text-xs text-red">{e.error}</p>}
    </div>
  );
}
