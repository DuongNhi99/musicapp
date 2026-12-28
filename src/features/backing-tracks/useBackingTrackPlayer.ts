import { create } from 'zustand';
import { useMiniPlayerFlag } from './miniPlayerFlag';
import { useAudio } from '@/stores/audioStore';
import { audioEngine } from '@/services/audio/AudioEngine';
import { db } from '@/services/storage/db';
import { backingTrackService, type EngineState, type LoopMode, type MetronomeOptions, type PlaybackPath } from '@/services/backing-tracks/BackingTrackService';
import { TrackFileError } from '@/services/backing-tracks/offlineCache';
import { barSec, snapToBar } from '@/services/backing-tracks/timing';
import type { BackingTrack, PlayAlongInstrument, StemRole } from '@/services/backing-tracks/types';
import { getTrack, PLAY_ALONG_INSTRUMENTS } from '@/data/backing-tracks/tracks';
import { tr } from '@/i18n';

const NO_AUDIO_MESSAGE = tr("Backing tracks need the Web Audio API, which this browser doesn't support. Track info and chord charts are still available.");

/**
 * Global backing-track player store.
 *
 * The store and the `backingTrackService` singleton are module-level, so
 * playback PERSISTS ACROSS ROUTES: navigating away from Jam Studio keeps the
 * music going and the global <MiniPlayer/> (rendered by AppLayout) keeps
 * control. Audio only stops on an explicit stop/close, end of queue, or when
 * another track is loaded.
 */

export type PracticeMode = 'free' | 'loop' | 'slow' | 'ramp' | 'play-along';

export interface StemState {
  id: string;
  label: string;
  role: StemRole | 'mix';
  volume: number;
  muted: boolean;
  solo: boolean;
}

export interface RampSettings {
  /** % */
  start: number;
  /** % added per step */
  step: number;
  /** loops between steps */
  everyLoops: number;
  /** % */
  target: number;
}

interface PlayerState {
  track: BackingTrack | null;
  queue: string[];
  queueIndex: number;
  status: EngineState;
  error: string | null;
  isPlaying: boolean;
  /** remaining count-in clicks (0 = none) */
  countIn: number;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  speed: number;
  transpose: number;
  path: PlaybackPath;
  loopMode: LoopMode;
  abA: number | null;
  abB: number | null;
  loopCount: number;
  metronome: MetronomeOptions;
  countInBars: number;
  fadeIn: boolean;
  fadeOut: boolean;
  hasStems: boolean;
  stems: StemState[];
  peaks: Float32Array | null;
  practiceMode: PracticeMode;
  ramp: RampSettings;
  playAlong: PlayAlongInstrument;
  loweredStem: string | null;
  /** seconds of actual playback in this app session (UI practice timer) */
  practiceSeconds: number;

  open: (trackId: string, opts?: { autoplay?: boolean; queue?: string[] }) => Promise<void>;
  playQueue: (ids: string[], startIndex?: number) => Promise<void>;
  addToQueue: (id: string) => void;
  removeFromQueue: (index: number) => void;
  retry: () => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  stop: () => void;
  close: () => void;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  seek: (t: number) => void;
  seekBy: (d: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setSpeed: (s: number) => void;
  setTranspose: (n: number) => void;
  setLoopMode: (m: LoopMode) => void;
  cycleRepeat: () => void;
  setA: (t?: number) => void;
  setB: (t?: number) => void;
  clearAB: () => void;
  setMetronome: (m: Partial<MetronomeOptions>) => void;
  setCountInBars: (n: number) => void;
  setFadeIn: (v: boolean) => void;
  setFadeOut: (v: boolean) => void;
  setStem: (id: string, patch: Partial<Pick<StemState, 'volume' | 'muted' | 'solo'>>) => void;
  resetMixer: () => void;
  setPracticeMode: (m: PracticeMode) => void;
  setRamp: (p: Partial<RampSettings>) => void;
  setPlayAlong: (i: PlayAlongInstrument) => void;
  resetPracticeTimer: () => void;
}

const svc = backingTrackService;

function friendlyError(e: unknown): string {
  if (e instanceof TrackFileError) return e.message;
  return tr('Something went wrong while loading this track. Please try again.');
}

function stemsFromService(): StemState[] {
  const lt = svc.loadedTrack;
  if (!lt) return [];
  return lt.stems.map((s) => ({ id: s.id, label: s.label, role: s.role, ...svc.getStemMix(s.id) }));
}

let historyLoggedFor: string | null = null;

export const useBackingTrackPlayer = create<PlayerState>((set, get) => {
  const syncStems = () => set({ stems: stemsFromService() });

  const lowerForPlayAlong = (inst: PlayAlongInstrument) => {
    const { loweredStem } = get();
    if (loweredStem) svc.setStemMix(loweredStem, { volume: 1 });
    let lowered: string | null = null;
    const roles = PLAY_ALONG_INSTRUMENTS.find((p) => p.id === inst)?.stemRoles ?? [];
    const lt = svc.loadedTrack;
    if (lt?.hasStems) {
      const s = lt.stems.find((x) => roles.includes(x.role as StemRole));
      if (s) {
        svc.setStemMix(s.id, { volume: 0.15 });
        lowered = s.id;
      }
    }
    set({ loweredStem: lowered });
    syncStems();
  };

  const restoreLowered = () => {
    const { loweredStem } = get();
    if (loweredStem) svc.setStemMix(loweredStem, { volume: 1 });
    set({ loweredStem: null });
    syncStems();
  };

  return {
    track: null,
    queue: [],
    queueIndex: -1,
    status: 'idle',
    error: null,
    isPlaying: false,
    countIn: 0,
    position: 0,
    duration: 0,
    volume: 0.9,
    muted: false,
    speed: 1,
    transpose: 0,
    path: 'clean',
    loopMode: 'off',
    abA: null,
    abB: null,
    loopCount: 0,
    metronome: { enabled: false, volume: 0.7, accent: true },
    countInBars: 0,
    fadeIn: false,
    fadeOut: false,
    hasStems: false,
    stems: [],
    peaks: null,
    practiceMode: 'free',
    ramp: { start: 70, step: 5, everyLoops: 2, target: 100 },
    playAlong: 'guitar',
    loweredStem: null,
    practiceSeconds: 0,

    open: async (trackId, opts = {}) => {
      const track = getTrack(trackId);
      if (!track) {
        set({ error: tr('This track does not exist.'), status: 'error' });
        return;
      }
      const queue = opts.queue ?? (get().queue.includes(trackId) ? get().queue : [trackId]);
      const queueIndex = Math.max(0, queue.indexOf(trackId));
      if (get().track?.id === trackId && svc.loadedTrack?.track.id === trackId && get().status !== 'error') {
        set({ queue, queueIndex });
        if (opts.autoplay && !svc.isPlaying) await get().play();
        return;
      }
      if (!audioEngine.supported) {
        set({ track, queue, queueIndex, error: NO_AUDIO_MESSAGE, status: 'error', peaks: null, stems: [], hasStems: track.stems.length > 0, duration: track.durationSec, position: 0 });
        return;
      }
      if (opts.autoplay) void useAudio.getState().ensureStarted(); // keep the user gesture
      set({ track, queue, queueIndex, error: null, peaks: null, stems: [], hasStems: track.stems.length > 0, duration: track.durationSec, position: 0, abA: null, abB: null, loopCount: 0, loweredStem: null });
      if (get().loopMode === 'ab') set({ loopMode: 'off' });
      try {
        const lt = await svc.load(track);
        if (get().track?.id !== trackId) return;
        set({ peaks: lt.peaks, hasStems: lt.hasStems, loopMode: svc.loopMode });
        syncStems();
        if (get().practiceMode === 'play-along') lowerForPlayAlong(get().playAlong);
        if (opts.autoplay) await get().play();
      } catch (e) {
        if ((e as Error)?.name === 'AbortError' || (e instanceof TrackFileError && e.kind === 'aborted')) return;
        if (get().track?.id === trackId) set({ error: friendlyError(e), status: 'error' });
      }
    },

    playQueue: async (ids, startIndex = 0) => {
      const valid = ids.filter((id) => getTrack(id));
      if (!valid.length) return;
      const i = Math.min(Math.max(0, startIndex), valid.length - 1);
      await get().open(valid[i], { autoplay: true, queue: valid });
    },

    addToQueue: (id) => {
      const { queue, track } = get();
      if (!track) {
        void get().open(id);
        return;
      }
      set({ queue: [...queue, id] });
    },

    removeFromQueue: (index) => {
      const { queue, queueIndex } = get();
      if (index === queueIndex) return;
      const q = queue.filter((_, i) => i !== index);
      set({ queue: q, queueIndex: index < queueIndex ? queueIndex - 1 : queueIndex });
    },

    retry: async () => {
      const t = get().track;
      if (t) {
        set({ track: null });
        await get().open(t.id, { autoplay: false, queue: get().queue });
      }
    },

    play: async () => {
      const ok = await useAudio.getState().ensureStarted();
      if (!ok) {
        set({ error: audioEngine.supported ? tr('Audio could not be started. Tap play again, or check that this tab may play sound.') : NO_AUDIO_MESSAGE });
        return;
      }
      if (!svc.loadedTrack) {
        if (get().status === 'error' && get().track) await get().retry();
        if (!svc.loadedTrack) return;
      }
      set({ error: null });
      svc.play();
    },

    pause: () => svc.pause(),
    togglePlay: async () => {
      if (svc.isPlaying) svc.pause();
      else await get().play();
    },
    stop: () => svc.stop(),

    close: () => {
      svc.unload();
      historyLoggedFor = null;
      set({ track: null, queue: [], queueIndex: -1, peaks: null, stems: [], hasStems: false, position: 0, duration: 0, error: null, abA: null, abB: null, loopCount: 0, countIn: 0, loweredStem: null });
      if (get().loopMode === 'ab') set({ loopMode: 'off' });
    },

    next: async () => {
      const { queue, queueIndex } = get();
      if (queueIndex < queue.length - 1) await get().open(queue[queueIndex + 1], { autoplay: true, queue });
    },
    prev: async () => {
      const { queue, queueIndex } = get();
      if (svc.getPosition() > 3 || queueIndex <= 0) get().seek(0);
      else await get().open(queue[queueIndex - 1], { autoplay: true, queue });
    },

    seek: (t) => {
      svc.seek(t);
      set({ position: svc.getPosition() });
    },
    seekBy: (d) => get().seek(svc.getPosition() + d),

    setVolume: (v) => {
      svc.setVolume(v);
      if (get().muted && v > 0) svc.setMuted(false);
      set({ volume: v, muted: get().muted && v === 0 });
    },
    toggleMute: () => {
      const m = !get().muted;
      svc.setMuted(m);
      set({ muted: m });
    },
    setSpeed: (s) => {
      svc.setSpeed(s);
      set({ speed: svc.speed, path: svc.path });
    },
    setTranspose: (n) => {
      svc.setTranspose(n);
      set({ transpose: svc.transpose, path: svc.path });
    },
    setLoopMode: (m) => {
      if (m === 'ab' && (get().abA === null || get().abB === null)) {
        // sensible default: 4 bars from the current bar
        const t = get().track;
        if (t) {
          const a = snapToBar(t, svc.getPosition());
          const b = Math.min(t.durationSec, a + 4 * barSec(t));
          svc.setAB(a, b);
          set({ abA: a, abB: b });
        }
      }
      svc.setLoopMode(m);
      set({ loopMode: m, position: svc.getPosition() });
    },
    cycleRepeat: () => {
      const order: LoopMode[] = ['off', 'track', 'ab'];
      const cur = get().loopMode;
      get().setLoopMode(order[(order.indexOf(cur) + 1) % order.length]);
    },
    setA: (t) => {
      const a = t ?? svc.getPosition();
      let b = get().abB;
      if (b !== null && b <= a + 0.1) b = null;
      svc.setAB(a, b);
      set({ abA: a, abB: b });
      if (b !== null && get().loopMode !== 'ab') get().setLoopMode('ab');
    },
    setB: (t) => {
      const b = t ?? svc.getPosition();
      let a = get().abA;
      if (a === null) a = 0;
      if (b <= a + 0.1) return;
      svc.setAB(a, b);
      set({ abA: a, abB: b });
      get().setLoopMode('ab');
    },
    clearAB: () => {
      svc.setAB(null, null);
      if (get().loopMode === 'ab') svc.setLoopMode('off');
      set({ abA: null, abB: null, loopMode: svc.loopMode });
    },
    setMetronome: (m) => {
      svc.setMetronome(m);
      set({ metronome: { ...get().metronome, ...m } });
    },
    setCountInBars: (n) => {
      svc.setCountIn(n);
      set({ countInBars: n });
    },
    setFadeIn: (v) => {
      svc.setFades(v, get().fadeOut);
      set({ fadeIn: v });
    },
    setFadeOut: (v) => {
      svc.setFades(get().fadeIn, v);
      set({ fadeOut: v });
    },
    setStem: (id, patch) => {
      svc.setStemMix(id, patch);
      if (patch.volume !== undefined && id === get().loweredStem) set({ loweredStem: null });
      syncStems();
    },
    resetMixer: () => {
      for (const s of get().stems) svc.setStemMix(s.id, { volume: 1, muted: false, solo: false });
      set({ loweredStem: null });
      syncStems();
    },

    setPracticeMode: (m) => {
      const prev = get().practiceMode;
      if (prev === 'play-along' && m !== 'play-along') restoreLowered();
      set({ practiceMode: m });
      switch (m) {
        case 'free':
          break; // no constraints: play, loop or not, at any speed
        case 'loop':
          get().setLoopMode('ab');
          break;
        case 'slow':
          get().setSpeed(0.75);
          break;
        case 'ramp': {
          if (get().loopMode === 'off') get().setLoopMode(get().abA !== null && get().abB !== null ? 'ab' : 'track');
          get().setSpeed(get().ramp.start / 100);
          break;
        }
        case 'play-along':
          lowerForPlayAlong(get().playAlong);
          break;
      }
    },
    setRamp: (p) => {
      const r = { ...get().ramp, ...p };
      r.start = Math.max(50, Math.min(150, r.start));
      r.target = Math.max(50, Math.min(150, r.target));
      r.step = Math.max(1, Math.min(25, r.step));
      r.everyLoops = Math.max(1, Math.min(16, Math.round(r.everyLoops)));
      set({ ramp: r });
      if (p.start !== undefined && get().practiceMode === 'ramp') get().setSpeed(r.start / 100);
    },
    setPlayAlong: (i) => {
      set({ playAlong: i });
      if (get().practiceMode === 'play-along') lowerForPlayAlong(i);
    },
    resetPracticeTimer: () => set({ practiceSeconds: 0 }),
  };
});

/* ---------------- service → store wiring ---------------- */

let practiceTimer: number | undefined;

svc.subscribe({
  state: (s) => {
    const playing = s === 'playing' || s === 'counting-in';
    useBackingTrackPlayer.setState({ status: s, isPlaying: playing, ...(s === 'ready' || s === 'idle' ? { loopCount: 0 } : {}) });
    if (s !== 'counting-in') useBackingTrackPlayer.setState({ countIn: 0 });
    window.clearInterval(practiceTimer);
    practiceTimer = undefined;
    if (s === 'playing') {
      practiceTimer = window.setInterval(() => {
        useBackingTrackPlayer.setState((st) => ({ practiceSeconds: st.practiceSeconds + 1 }));
      }, 1000);
      const id = svc.track?.id;
      if (id && historyLoggedFor !== id) {
        historyLoggedFor = id;
        void db.trackHistory.add({ trackId: id, playedAt: Date.now() }).catch(() => undefined);
      }
    }
    if (s === 'loading' || s === 'idle') historyLoggedFor = null;
    updateMediaSession();
  },
  position: (pos) => useBackingTrackPlayer.setState({ position: pos }),
  countIn: (n) => useBackingTrackPlayer.setState({ countIn: n }),
  loopWrap: (count) => useBackingTrackPlayer.setState({ loopCount: count }),
  path: (p) => useBackingTrackPlayer.setState({ path: p, speed: svc.speed }),
  ended: () => {
    const { queue, queueIndex, next } = useBackingTrackPlayer.getState();
    if (queueIndex < queue.length - 1) void next();
  },
});

/** Tempo ramp: raise speed by `step` % every N loops until the target (applied exactly at the loop jump). */
svc.loopBoundaryHook = (count) => {
  const st = useBackingTrackPlayer.getState();
  if (st.practiceMode !== 'ramp') return null;
  const { step, everyLoops, target } = st.ramp;
  if (count % everyLoops !== 0) return null;
  const cur = svc.speed;
  const goal = target / 100;
  if (Math.abs(cur - goal) < 0.001) return null;
  const ns = cur < goal ? Math.min(goal, cur + step / 100) : Math.max(goal, cur - step / 100);
  window.setTimeout(() => useBackingTrackPlayer.setState({ speed: svc.speed, path: svc.path }), 0);
  return ns;
};

/* ---------------- Media Session (lock screen / hardware keys) ---------------- */

let mediaHandlersSet = false;

const MEDIA_HANDLERS: [MediaSessionAction, MediaSessionActionHandler][] = [
  ['play', () => void useBackingTrackPlayer.getState().play()],
  ['pause', () => useBackingTrackPlayer.getState().pause()],
  ['stop', () => useBackingTrackPlayer.getState().stop()],
  ['nexttrack', () => void useBackingTrackPlayer.getState().next()],
  ['previoustrack', () => void useBackingTrackPlayer.getState().prev()],
  ['seekbackward', () => useBackingTrackPlayer.getState().seekBy(-5)],
  ['seekforward', () => useBackingTrackPlayer.getState().seekBy(5)],
];

/** Register lock-screen / hardware media keys only while a track is loaded (never hijack other features). */
function updateMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const t = svc.track;
  try {
    if (t && !mediaHandlersSet) {
      for (const [a, h] of MEDIA_HANDLERS) {
        try {
          navigator.mediaSession.setActionHandler(a, h);
        } catch {
          /* action unsupported */
        }
      }
      mediaHandlersSet = true;
    } else if (!t && mediaHandlersSet) {
      for (const [a] of MEDIA_HANDLERS) {
        try {
          navigator.mediaSession.setActionHandler(a, null);
        } catch {
          /* ignore */
        }
      }
      mediaHandlersSet = false;
    }
    navigator.mediaSession.metadata = t ? new MediaMetadata({ title: t.title, artist: tr('MUSORA backing track · {genre}', { genre: t.genre }), album: `${t.key} ${t.mode} · ${t.bpm} BPM` }) : null;
    navigator.mediaSession.playbackState = svc.isPlaying ? 'playing' : t ? 'paused' : 'none';
  } catch {
    /* unsupported */
  }
}

// let the app shell know whether to mount the mini player
useBackingTrackPlayer.subscribe((s) => {
  const active = !!s.track;
  if (useMiniPlayerFlag.getState().active !== active) useMiniPlayerFlag.setState({ active });
});
