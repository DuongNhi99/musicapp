import * as Tone from 'tone';

export type EngineStatus = 'idle' | 'starting' | 'running' | 'suspended' | 'error' | 'unsupported';

type Listener = (status: EngineStatus, error?: string) => void;
type ActivityListener = (source: string) => void;

export interface Disposable {
  dispose(): void;
}

export interface Releasable {
  releaseAll(time?: number): void;
}

/**
 * Single shared audio engine. Owns the one AudioContext (via Tone.js), the
 * master bus (volume → limiter → destination) and a registry of live
 * instruments so they can be silenced on route changes.
 *
 * Browsers only allow audio after a user gesture, so `start()` must be called
 * from an event handler (the UI does this on first interaction).
 */
class AudioEngine {
  private _status: EngineStatus = 'idle';
  private _error?: string;
  private listeners = new Set<Listener>();
  private activity = new Set<ActivityListener>();
  private live = new Set<Releasable>();
  private _master?: Tone.Volume;
  private _limiter?: Tone.Limiter;
  private _reverb?: Tone.Reverb;
  private startPromise?: Promise<boolean>;

  constructor() {
    if (typeof window === 'undefined' || !(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)) {
      this._status = 'unsupported';
      this._error = 'This browser does not support the Web Audio API.';
      return;
    }
    // Low-latency context for live playing. Tone's default lookAhead (0.1s) is
    // meant for sequencing; live note-ons use Tone.immediate().
    try {
      Tone.setContext(new Tone.Context({ latencyHint: 'interactive', lookAhead: 0.05 }));
    } catch {
      /* keep default context */
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this._status === 'suspended') void this.resume();
    });
  }

  get status() {
    return this._status;
  }
  get error() {
    return this._error;
  }
  get isRunning() {
    return this._status === 'running';
  }

  /** Master bus all instruments should connect to. */
  get master(): Tone.Volume {
    if (!this._master) {
      this._limiter = new Tone.Limiter(-1).toDestination();
      this._master = new Tone.Volume(-6).connect(this._limiter);
    }
    return this._master;
  }

  /** Shared room reverb send (lazily created). */
  get reverb(): Tone.Reverb {
    if (!this._reverb) {
      this._reverb = new Tone.Reverb({ decay: 2.2, preDelay: 0.01, wet: 1 });
      this._reverb.connect(this.master);
    }
    return this._reverb;
  }

  get rawContext(): BaseAudioContext {
    return Tone.getContext().rawContext as BaseAudioContext;
  }

  /** Audio-clock time in seconds (no lookAhead offset). */
  now(): number {
    return Tone.getContext().currentTime;
  }

  /** Audio-clock time plus a small safety margin for scheduling. */
  soon(offset = 0.02): number {
    return Tone.getContext().currentTime + offset;
  }

  /** Base latency information, useful for timing feedback compensation. */
  get outputLatency(): number {
    const ctx = Tone.getContext().rawContext as AudioContext;
    return (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  }

  async start(): Promise<boolean> {
    if (this._status === 'unsupported') return false;
    if (this._status === 'running' && Tone.getContext().state === 'running') return true;
    if (this.startPromise) return this.startPromise;
    this.setStatus('starting');
    this.startPromise = (async () => {
      try {
        await Tone.start();
        void this.master; // build bus
        this.setStatus(Tone.getContext().state === 'running' ? 'running' : 'suspended');
        return this._status === 'running';
      } catch (e) {
        this.setStatus('error', e instanceof Error ? e.message : 'Audio could not be started.');
        return false;
      } finally {
        this.startPromise = undefined;
      }
    })();
    return this.startPromise;
  }

  async resume() {
    try {
      await (Tone.getContext().rawContext as AudioContext).resume();
      this.setStatus('running');
    } catch {
      this.setStatus('suspended');
    }
  }

  setMasterVolume(db: number) {
    this.master.volume.rampTo(db, 0.05);
  }

  setMuted(muted: boolean) {
    this.master.mute = muted;
  }

  /** Register a live instrument so `stopAll` can silence it. Returns an unregister fn. */
  register(r: Releasable): () => void {
    this.live.add(r);
    return () => this.live.delete(r);
  }

  /** Release every sounding note on registered instruments (route changes, panic). */
  stopAll() {
    this.live.forEach((r) => {
      try {
        r.releaseAll();
      } catch {
        /* ignore */
      }
    });
  }

  onStatus(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Activity events power honest practice-time tracking (only counts real playing). */
  markActivity(source: string) {
    this.activity.forEach((cb) => cb(source));
  }

  onActivity(cb: ActivityListener): () => void {
    this.activity.add(cb);
    return () => this.activity.delete(cb);
  }

  /** Schedule a UI callback to fire when the audio clock reaches `time`. */
  drawAt(time: number, cb: () => void) {
    Tone.getDraw().schedule(cb, time);
  }

  private setStatus(s: EngineStatus, error?: string) {
    this._status = s;
    this._error = error;
    this.listeners.forEach((l) => l(s, error));
  }
}

export const audioEngine = new AudioEngine();

/** Convert 0..1 slider value to decibels (with -60 dB floor treated as silence). */
export function gainToDb(v: number): number {
  return v <= 0.001 ? -Infinity : 20 * Math.log10(v);
}
