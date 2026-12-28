import { FastForward, Loader2, Pause, Play, Repeat, Repeat1, Rewind, SkipBack, SkipForward, Square, Volume1, Volume2, VolumeX } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { Slider } from '@/components/ui/controls';
import { formatTime } from '@/services/backing-tracks/timing';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from '../useBackingTrackPlayer';
import { tr } from '@/i18n';

export function PlayPauseButton({ size = 'lg', className }: { size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const isPlaying = useBackingTrackPlayer((s) => s.isPlaying);
  const status = useBackingTrackPlayer((s) => s.status);
  const togglePlay = useBackingTrackPlayer((s) => s.togglePlay);
  const loading = status === 'loading';
  const dims = size === 'xl' ? 'h-16 w-16' : size === 'lg' ? 'h-tap-lg w-tap-lg' : 'h-tap-md w-tap-md';
  const icon = size === 'xl' ? 'h-7 w-7' : 'h-5 w-5';
  return (
    <button
      type="button"
      onClick={() => void togglePlay()}
      disabled={loading}
      aria-label={isPlaying ? tr('Pause') : tr('Play')}
      title={isPlaying ? tr('Pause (Space)') : tr('Play (Space)')}
      className={cn('grid shrink-0 place-items-center rounded-full bg-amber text-on-amber shadow-lg transition-transform hover:brightness-110 active:scale-95 disabled:opacity-60', dims, className)}
    >
      {loading ? <Loader2 className={cn(icon, 'animate-spin')} /> : isPlaying ? <Pause className={icon} /> : <Play className={cn(icon, 'ml-0.5')} />}
    </button>
  );
}

const REPEAT_LABEL = { off: tr('Repeat off'), track: tr('Repeat whole track'), ab: tr('Loop A–B section') } as const;

function StopAndRepeat({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const loopMode = useBackingTrackPlayer((s) => s.loopMode);
  const status = useBackingTrackPlayer((s) => s.status);
  const { stop, cycleRepeat } = useBackingTrackPlayer.getState();
  return (
    <>
      <IconButton size={size} label={tr('Stop')} onClick={stop} disabled={status === 'loading' || status === 'idle' || status === 'error'}>
        <Square className="h-4.5 w-4.5" />
      </IconButton>
      <IconButton size={size} label={`${REPEAT_LABEL[loopMode]} (L)`} active={loopMode !== 'off'} onClick={cycleRepeat}>
        {loopMode === 'ab' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
      </IconButton>
    </>
  );
}

/** Player buttons and volume. Phones get two rows: the five main buttons, then stop, repeat and volume. */
export function TransportControls({ compact = false }: { compact?: boolean }) {
  const queue = useBackingTrackPlayer((s) => s.queue);
  const queueIndex = useBackingTrackPlayer((s) => s.queueIndex);
  const status = useBackingTrackPlayer((s) => s.status);
  const { prev, next, seekBy } = useBackingTrackPlayer.getState();
  const disabled = status === 'loading' || status === 'idle' || status === 'error';
  const size = 'lg';
  const main = (
    <>
      <IconButton size={size} label={tr('Previous / restart')} onClick={() => void prev()} disabled={disabled}>
        <SkipBack className="h-5 w-5" />
      </IconButton>
      <IconButton size={size} label={tr('Back 5 seconds (←)')} onClick={() => seekBy(-5)} disabled={disabled}>
        <Rewind className="h-5 w-5" />
      </IconButton>
      <PlayPauseButton size="xl" />
      <IconButton size={size} label={tr('Forward 5 seconds (→)')} onClick={() => seekBy(5)} disabled={disabled}>
        <FastForward className="h-5 w-5" />
      </IconButton>
      <IconButton size={size} label={tr('Next track')} onClick={() => void next()} disabled={queueIndex >= queue.length - 1}>
        <SkipForward className="h-5 w-5" />
      </IconButton>
    </>
  );
  if (compact)
    return (
      <div className="w-full space-y-3">
        <div className="mx-auto flex max-w-sm items-center justify-between">{main}</div>
        <div className="mx-auto flex max-w-sm items-center gap-1">
          <StopAndRepeat />
          <VolumeControl className="ml-auto min-w-0" />
        </div>
      </div>
    );
  return (
    <>
      <div className="flex items-center justify-center gap-2">
        {main}
        <StopAndRepeat size={size} />
      </div>
      <VolumeControl />
    </>
  );
}

export function TimeReadout({ className }: { className?: string }) {
  const position = useBackingTrackPlayer((s) => s.position);
  const duration = useBackingTrackPlayer((s) => s.duration);
  return (
    <div className={cn('font-mono text-xs text-muted tabular', className)}>
      <span className="text-fg">{formatTime(position)}</span> / {formatTime(duration)}
    </div>
  );
}

export function VolumeControl({ className }: { className?: string }) {
  const volume = useBackingTrackPlayer((s) => s.volume);
  const muted = useBackingTrackPlayer((s) => s.muted);
  const { setVolume, toggleMute } = useBackingTrackPlayer.getState();
  const Icon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <IconButton label={muted ? tr('Unmute track (M)') : tr('Mute track (M)')} active={muted} onClick={toggleMute}>
        <Icon className="h-5 w-5" />
      </IconButton>
      <Slider label={tr('Track volume')} hideLabel min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={setVolume} className="w-28 sm:w-36" format={(v) => `${Math.round(v * 100)}%`} />
    </div>
  );
}
