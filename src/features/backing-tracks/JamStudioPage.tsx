import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Heart, Keyboard, Maximize, Minimize, RefreshCw, Sparkles, WifiOff, Play } from 'lucide-react';
import { Button, ButtonLink, IconButton } from '@/components/ui/Button';
import { Badge, Kbd, PageHeader } from '@/components/ui/display';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/feedback/States';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { useIsDesktop, useIsMobile, useOnline } from '@/hooks/useMediaQuery';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { TRACKS, getTrack } from '@/data/backing-tracks/tracks';
import { backingTrackService } from '@/services/backing-tracks/BackingTrackService';
import { formatKey, formatTimeSignature, snapToBeat } from '@/services/backing-tracks/timing';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from './useBackingTrackPlayer';
import { useBeatClock } from './usePlayhead';
import { toggleFavorite, useFavorites } from './useTrackLibrary';
import { TrackCover } from './components/TrackCover';
import { StemsBadge } from './components/TrackCard';
import { BeatIndicator, Waveform } from './components/Waveform';
import { TimeReadout, TransportControls, VolumeControl } from './components/Transport';
import { LoopPanel, MetronomePanel, PlayAlongDisplay, PracticePanel, QueuePanel, StemMixer, TempoPitchPanel } from './components/JamPanels';
import { ChordChart } from './components/ChordChart';
import { OfflineButton } from './components/OfflineControls';
import { transposeChord } from '@/services/backing-tracks/timing';
import { tr } from '@/i18n';

export default function JamStudioPage() {
  usePracticeActivity('backing-track');
  const [params] = useSearchParams();
  const wanted = params.get('track');
  const track = useBackingTrackPlayer((s) => s.track);
  const status = useBackingTrackPlayer((s) => s.status);
  const open = useBackingTrackPlayer((s) => s.open);

  // ?track=<id> loads that track (without autoplay — browsers require a gesture to start audio)
  useEffect(() => {
    if (wanted && getTrack(wanted) && useBackingTrackPlayer.getState().track?.id !== wanted) void open(wanted);
  }, [wanted, open]);

  if (!track) {
    if (wanted && !getTrack(wanted)) return <EmptyState title={tr('Track not found')} description={tr("There's no backing track with id “{wanted}”.", { wanted })} action={<ButtonLink to="/backing-tracks">{tr('Browse tracks')}</ButtonLink>} />;
    return <NoTrack loading={status === 'loading'} />;
  }
  return <Studio track={track} />;
}

function NoTrack({ loading }: { loading: boolean }) {
  const open = useBackingTrackPlayer((s) => s.open);
  if (loading) return <LoadingBlock label={tr('Loading track…')} />;
  return (
    <div>
      <PageHeader icon={<Sparkles className="h-5 w-5" />} title={tr('Jam Studio')} subtitle={tr('Pick a backing track to start jamming.')} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {TRACKS.map((t) => (
          <button key={t.id} type="button" onClick={() => void open(t.id, { autoplay: true, queue: TRACKS.map((x) => x.id) })} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 text-left hover:border-line-strong">
            <TrackCover track={t} className="h-12 w-12" rounded="rounded-lg" label={false} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{t.title}</span>
              <span className="block truncate text-xs text-muted">
                {t.genre} · <span className="font-mono">{t.bpm} BPM</span>
              </span>
            </span>
            <Play className="ml-auto h-4 w-4 shrink-0 text-amber" />
          </button>
        ))}
      </div>
    </div>
  );
}

function useFullscreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [native, setNative] = useState(false);
  const [pseudo, setPseudo] = useState(false);
  useEffect(() => {
    const on = () => setNative(document.fullscreenElement === ref.current && !!ref.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => {
    if (!pseudo) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPseudo(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [pseudo]);
  const toggle = useCallback(async () => {
    if (native) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (pseudo) {
      setPseudo(false);
      return;
    }
    const el = ref.current;
    if (el && document.fullscreenEnabled && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        /* fall back */
      }
    }
    setPseudo(true); // e.g. iOS Safari: no element fullscreen → full-viewport overlay
  }, [native, pseudo]);
  return { ref, isFullscreen: native || pseudo, pseudo, toggle };
}

function Studio({ track }: { track: BackingTrack }) {
  const status = useBackingTrackPlayer((s) => s.status);
  const error = useBackingTrackPlayer((s) => s.error);
  const peaks = useBackingTrackPlayer((s) => s.peaks);
  const countIn = useBackingTrackPlayer((s) => s.countIn);
  const practiceMode = useBackingTrackPlayer((s) => s.practiceMode);
  const speed = useBackingTrackPlayer((s) => s.speed);
  const transpose = useBackingTrackPlayer((s) => s.transpose);
  const { retry, togglePlay, seekBy, toggleMute, setA, setB, setLoopMode } = useBackingTrackPlayer.getState();
  const clock = useBeatClock(track);
  const { favorites } = useFavorites();
  const isMobile = useIsMobile();
  const isDesktop = useIsDesktop();
  const online = useOnline();
  const { ref, isFullscreen, pseudo, toggle } = useFullscreen<HTMLDivElement>();
  const [snap, setSnap] = useState(true);
  const fav = favorites.has(track.id);

  const posForMarker = () => (snap ? snapToBeat(track, backingTrackService.getPosition()) : backingTrackService.getPosition());

  useGlobalKeys({
    onDown: (e) => {
      const t = e.target as HTMLElement | null;
      const onRange = t instanceof HTMLInputElement && t.type === 'range';
      switch (e.key) {
        case ' ':
        case 'Spacebar':
          e.preventDefault();
          // blur focused buttons so the key-up doesn't also "click" them
          if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
          void togglePlay();
          break;
        case 'ArrowLeft':
          if (onRange) return;
          e.preventDefault();
          seekBy(-5);
          break;
        case 'ArrowRight':
          if (onRange) return;
          e.preventDefault();
          seekBy(5);
          break;
        case 'm':
        case 'M':
          toggleMute();
          break;
        case 'l':
        case 'L': {
          const st = useBackingTrackPlayer.getState();
          setLoopMode(st.loopMode !== 'off' ? 'off' : st.abA !== null && st.abB !== null ? 'ab' : 'track');
          break;
        }
        case '[':
          setA(posForMarker());
          break;
        case ']':
          setB(posForMarker());
          break;
      }
    },
  });

  const display = (s: string) => transposeChord(s, transpose, track.key, track.mode);
  const loading = status === 'loading';

  return (
    <div ref={ref} className={cn(isFullscreen && 'overflow-y-auto bg-bg p-3 sm:p-6', pseudo && 'fixed inset-0 z-[70] pt-safe pb-safe')}>
      {/* header */}
      <section className="card mb-4 flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
        <TrackCover track={track} className="h-16 w-16 sm:h-24 sm:w-24" label={!isMobile} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-subtle">{tr('Jam Studio')}</p>
          <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-2xl">
            <Link to={`/backing-tracks/${track.id}`} className="hover:text-amber">
              {track.title}
            </Link>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <Badge tone="blue">{track.genre}</Badge>
            <Badge>
              <span className="font-mono">{track.bpm} BPM</span>
              {speed !== 1 && <span className="font-mono text-amber">→ {Math.round(track.bpm * speed * 10) / 10}</span>}
            </Badge>
            <Badge>{formatKey(track)}</Badge>
            <Badge>
              <span className="font-mono">{formatTimeSignature(track)}</span>
            </Badge>
            {!isMobile && <StemsBadge track={track} />}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
          <IconButton label={fav ? tr('Remove from favorites') : tr('Add to favorites')} active={fav} onClick={() => void toggleFavorite(track.id)}>
            <Heart className={cn('h-5 w-5', fav && 'fill-current')} />
          </IconButton>
          <IconButton label={isFullscreen ? tr('Exit full screen') : tr('Full screen')} onClick={() => void toggle()}>
            {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </IconButton>
        </div>
      </section>

      {status === 'error' && (
        <ErrorState
          className="mb-4"
          title={online ? tr("This track couldn't be loaded") : tr('Track unavailable offline')}
          description={error ?? undefined}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon={<RefreshCw className="h-4 w-4" />} onClick={() => void retry()}>
                {tr('Try again')}
              </Button>
              <ButtonLink to="/backing-tracks" variant="ghost">
                {tr('Choose another track')}
              </ButtonLink>
            </div>
          }
        />
      )}
      {!online && status !== 'error' && (
        <p className="mb-3 flex items-center gap-2 text-xs text-muted">
          <WifiOff className="h-4 w-4" /> {tr('Offline — playing from your device if this track was saved offline.')}
        </p>
      )}

      <div className={cn('grid gap-4', isDesktop && 'grid-cols-[minmax(0,1fr)_360px]')}>
        <div className="min-w-0 space-y-4">
          {/* waveform + transport */}
          <section className="card relative p-3 sm:p-4" aria-label={tr('Player')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <BeatIndicator track={track} clock={clock} />
              <TimeReadout />
            </div>
            {loading ? <LoadingBlock label={tr('Loading & decoding audio…')} className="h-[120px]" /> : <Waveform track={track} peaks={peaks} clock={clock} height={isMobile ? 72 : 104} compact={isMobile} />}
            {countIn > 0 && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[var(--radius-card)] bg-bg/60" aria-live="assertive">
                <div className="text-center">
                  <div className="text-6xl font-extrabold text-amber tabular">{countIn}</div>
                  <div className="text-xs font-bold uppercase tracking-wider text-muted">{tr('Count-in')}</div>
                </div>
              </div>
            )}
            <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap sm:justify-between">
              <TransportControls compact={isMobile} />
              <VolumeControl />
            </div>
          </section>

          {practiceMode === 'play-along' && <PlayAlongDisplay track={track} clock={clock} />}

          <JamSection title={tr('Stem mixer')} defaultOpen={!isMobile}>
            <StemMixer track={track} />
          </JamSection>

          {!isMobile && (
            <JamSection title={tr('Chord chart')} defaultOpen>
              <ChordChart track={track} currentBar={clock.bar} display={display} />
              {transpose !== 0 && <p className="mt-2 text-xs text-subtle">{tr('Chords shown transposed to what you hear ({transpose} st).', { transpose: `${transpose > 0 ? '+' : ''}${transpose}` })}</p>}
            </JamSection>
          )}

          {isDesktop && <ShortcutHelp />}
        </div>

        <div className="min-w-0 space-y-4">
          <JamSection title={tr('Practice mode')} defaultOpen={!isMobile}>
            <PracticePanel track={track} />
          </JamSection>
          <JamSection title={tr('Tempo & pitch')} defaultOpen={!isMobile}>
            <TempoPitchPanel track={track} />
          </JamSection>
          <JamSection title={tr('Loop & A–B')} defaultOpen={!isMobile}>
            <LoopPanel track={track} snap={snap} onSnapChange={setSnap} />
          </JamSection>
          <JamSection title={tr('Metronome, count-in & fades')} defaultOpen={!isMobile}>
            <MetronomePanel track={track} />
          </JamSection>
          <JamSection title={tr('Queue')} defaultOpen={!isMobile}>
            <QueuePanel />
          </JamSection>
          <JamSection title={tr('Offline')} defaultOpen={!isMobile}>
            <OfflineButton track={track} size="sm" />
            <p className="mt-2 text-xs text-muted">{tr('Saved tracks play without a connection. Unsaved tracks need the network.')}</p>
          </JamSection>
        </div>
      </div>
    </div>
  );
}

function JamSection({ title, defaultOpen, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details className="card group" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 sm:px-4 [&::-webkit-details-marker]:hidden">
        <h2 className="text-xs font-bold uppercase tracking-wider text-subtle">{title}</h2>
        <ChevronDown className="h-4 w-4 text-subtle transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3 pb-3 sm:px-4 sm:pb-4">{children}</div>
    </details>
  );
}

function ShortcutHelp() {
  const keys: [ReactNode, string][] = [
    [<Kbd key="s">Space</Kbd>, tr('Play / pause')],
    [
      <span key="a" className="inline-flex gap-1">
        <Kbd>←</Kbd>
        <Kbd>→</Kbd>
      </span>,
      tr('Seek ±5 s'),
    ],
    [<Kbd key="m">M</Kbd>, tr('Mute')],
    [<Kbd key="l">L</Kbd>, tr('Loop on/off')],
    [
      <span key="ab" className="inline-flex gap-1">
        <Kbd>[</Kbd>
        <Kbd>]</Kbd>
      </span>,
      tr('Set A / B'),
    ],
  ];
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-muted" aria-label={tr('Keyboard shortcuts')}>
      <Keyboard className="h-4 w-4" />
      {keys.map(([k, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          {k} {label}
        </span>
      ))}
    </section>
  );
}
