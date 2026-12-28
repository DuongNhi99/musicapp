import { Link } from 'react-router-dom';
import { Heart, ListPlus, Pause, Play, Layers, Disc3 } from 'lucide-react';
import { Badge } from '@/components/ui/display';
import { IconButton } from '@/components/ui/Button';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { prettyNote, formatTime, formatTimeSignature } from '@/services/backing-tracks/timing';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from '../useBackingTrackPlayer';
import { toggleFavorite } from '../useTrackLibrary';
import { TrackCover } from './TrackCover';
import { OfflineBadge } from './OfflineControls';
import { tr } from '@/i18n';

export function StemsBadge({ track }: { track: BackingTrack }) {
  return track.stems.length ? (
    <Badge tone="amber" className="gap-1">
      <Layers className="h-3 w-3" /> {tr('{count} stems', { count: track.stems.length })}
    </Badge>
  ) : (
    <Badge>
      <Disc3 className="h-3 w-3" /> {tr('Full mix only')}
    </Badge>
  );
}

/** Phones: a compact row (cover, facts, actions). From sm up: a cover card. */
export function TrackCard({ track, favorite, onAddToPlaylist, reason, queue }: { track: BackingTrack; favorite: boolean; onAddToPlaylist: (t: BackingTrack) => void; reason?: string; queue?: string[] }) {
  const currentId = useBackingTrackPlayer((s) => s.track?.id);
  const isPlaying = useBackingTrackPlayer((s) => s.isPlaying);
  const status = useBackingTrackPlayer((s) => s.status);
  const open = useBackingTrackPlayer((s) => s.open);
  const togglePlay = useBackingTrackPlayer((s) => s.togglePlay);
  const isCurrent = currentId === track.id;
  const playingThis = isCurrent && isPlaying;

  return (
    <article className={cn('card group flex overflow-hidden transition-colors sm:flex-col', isCurrent && 'ring-1 ring-amber/50')}>
      <div className="relative w-20 shrink-0 sm:w-full">
        <Link to={`/backing-tracks/${track.id}`} className="block h-full" aria-label={tr('{title} details', { title: track.title })}>
          <TrackCover track={track} rounded="rounded-none" className="w-full max-sm:aspect-auto max-sm:h-full" label={false} />
        </Link>
        <button
          type="button"
          onClick={() => (isCurrent ? void togglePlay() : void open(track.id, { autoplay: true, queue }))}
          aria-label={playingThis ? tr('Pause {title}', { title: track.title }) : tr('Play {title}', { title: track.title })}
          className="absolute inset-0 m-auto grid h-12 w-12 place-items-center sm:inset-auto sm:bottom-3 sm:right-3 sm:m-0 rounded-full bg-amber text-on-amber shadow-lg transition-transform hover:scale-105 active:scale-95"
        >
          {isCurrent && status === 'loading' ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-on-amber border-t-transparent" /> : playingThis ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>
        <div className="absolute left-1 top-1 flex flex-wrap gap-1 sm:left-3 sm:top-3">
          <OfflineBadge trackId={track.id} />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2 pl-3 pr-2 sm:gap-2 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link to={`/backing-tracks/${track.id}`} className="block truncate font-bold text-fg hover:text-amber">
              {track.title}
            </Link>
            <p className="truncate text-xs text-muted">
              {track.genre} · {track.mood}
            </p>
          </div>
          <div className="-mr-1 -mt-1 flex shrink-0">
            <IconButton size="sm" label={favorite ? tr('Remove from favorites') : tr('Add to favorites')} active={favorite} onClick={() => void toggleFavorite(track.id)}>
              <Heart className={cn('h-5 w-5 sm:h-4 sm:w-4', favorite && 'fill-current')} />
            </IconButton>
            <IconButton size="sm" label={tr('Add to playlist')} onClick={() => onAddToPlaylist(track)}>
              <ListPlus className="h-5 w-5 sm:h-4 sm:w-4" />
            </IconButton>
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-3 sm:grid sm:grid-cols-4 sm:gap-1 sm:text-center">
          {[
            [tr('Key'), `${prettyNote(track.key)}${track.mode === 'minor' ? 'm' : ''}`],
            ['BPM', String(track.bpm)],
            [tr('Time'), formatTimeSignature(track)],
            [tr('Len'), formatTime(track.durationSec)],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-1 sm:block sm:rounded-lg sm:bg-elevated sm:px-1 sm:py-1.5">
              <dt className={cn('text-3xs font-bold uppercase text-subtle sm:not-sr-only sm:tracking-wider', k !== 'BPM' && 'sr-only')}>{k}</dt>
              <dd className="font-mono text-xs font-semibold text-fg">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-1">
          <StemsBadge track={track} />
          <Badge tone={track.difficulty === 'Easy' ? 'green' : track.difficulty === 'Medium' ? 'blue' : 'red'}>{tr(track.difficulty)}</Badge>
          {reason && <span className="truncate text-2xs text-subtle">{reason}</span>}
        </div>
      </div>
    </article>
  );
}
