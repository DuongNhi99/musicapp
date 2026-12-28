import { type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Maximize2, X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { formatTime } from '@/services/backing-tracks/timing';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from './useBackingTrackPlayer';
import { PlayPauseButton } from './components/Transport';
import { TrackCover } from './components/TrackCover';
import { tr } from '@/i18n';

/**
 * Persistent compact player shown while a backing track is loaded. Rendered
 * globally by AppLayout, so playback controls stay available on every route
 * (backing-track playback intentionally persists across navigation).
 *
 * Mobile: sits directly above the bottom nav (+ safe area).
 * md+: floating bar in the bottom-right corner of the content area.
 * Hidden on /jam-studio, which is the expanded player.
 */
export function MiniPlayer() {
  const location = useLocation();
  const track = useBackingTrackPlayer((s) => s.track);
  const status = useBackingTrackPlayer((s) => s.status);
  const error = useBackingTrackPlayer((s) => s.error);
  const position = useBackingTrackPlayer((s) => s.position);
  const duration = useBackingTrackPlayer((s) => s.duration);
  const speed = useBackingTrackPlayer((s) => s.speed);
  const countIn = useBackingTrackPlayer((s) => s.countIn);
  const loopMode = useBackingTrackPlayer((s) => s.loopMode);
  const close = useBackingTrackPlayer((s) => s.close);
  const seek = useBackingTrackPlayer((s) => s.seek);

  if (!track || location.pathname.startsWith('/jam-studio')) return null;
  const frac = duration ? Math.min(1, position / duration) : 0;

  const onSeek = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * duration);
  };

  return (
    <div
      role="region"
      aria-label={tr('Now playing')}
      className={cn(
        'fixed z-40 animate-slide-up',
        'inset-x-2 bottom-[calc(var(--bottomnav)+0.5rem)]',
        'md:inset-x-auto md:bottom-4 md:right-4 md:w-[min(560px,calc(100vw-2rem-232px))] md:min-w-[380px]',
      )}
    >
      <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface/95 shadow-2xl backdrop-blur">
        {/* progress (tap/click to seek) */}
        <div
          className="group relative h-1.5 cursor-pointer bg-elevated-2 after:absolute after:inset-x-0 after:-top-1 after:h-4 after:content-['']"
          onPointerDown={onSeek}
          role="slider"
          aria-label={tr('Seek')}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(position)}
          aria-valuetext={tr('{time} of {time2}', { time: formatTime(position), time2: formatTime(duration) })}
          tabIndex={-1}
        >
          <div className="h-full bg-amber" style={{ width: `${frac * 100}%` }} />
        </div>
        <div className="flex items-center gap-2 p-2 sm:gap-3">
          <Link to={`/jam-studio?track=${track.id}`} className="shrink-0" aria-label={tr('Open Jam Studio')}>
            <TrackCover track={track} className="h-11 w-11" rounded="rounded-lg" label={false} />
          </Link>
          <Link to={`/jam-studio?track=${track.id}`} className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{track.title}</span>
            <span className="block truncate text-xs text-muted">
              {status === 'error' ? (
                <span className="inline-flex items-center gap-1 text-red">
                  <AlertTriangle className="h-3 w-3" /> {error ?? tr('Could not load')}
                </span>
              ) : status === 'loading' ? (
                tr('Loading…')
              ) : countIn > 0 ? (
                <span className="font-bold text-amber">{tr('Count-in {countIn}', { countIn })}</span>
              ) : (
                <>
                  <span className="font-mono">
                    {formatTime(position)} / {formatTime(duration)}
                  </span>
                  <span className="px-1">·</span>
                  <span className="font-mono">{Math.round(track.bpm * speed)} BPM</span>
                  {loopMode !== 'off' && <span className="text-amber"> · {loopMode === 'ab' ? tr('A–B loop') : tr('repeat')}</span>}
                </>
              )}
            </span>
          </Link>
          <PlayPauseButton size="md" />
          <Link
            to={`/jam-studio?track=${track.id}`}
            className="hidden h-tap-md w-tap-md shrink-0 place-items-center rounded-xl text-muted hover:bg-elevated hover:text-fg min-[380px]:grid"
            aria-label={tr('Open Jam Studio')}
            title={tr('Open Jam Studio')}
          >
            <Maximize2 className="h-5 w-5" />
          </Link>
          <IconButton label={tr('Stop and close player')} onClick={close}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
