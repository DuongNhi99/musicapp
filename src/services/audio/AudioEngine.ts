import * as Tone from 'tone';
import { audioBus, gainToDb, type EngineStatus, type Releasable } from './audioBus';
import { tr } from '@/i18n';

export type { EngineStatus, Releasable };
export { gainToDb };

type Listener = (status: EngineStatus, error?: string) => void;
type ActivityListener = (source: string) => void;

export interface Disposable {
  dispose(): void;
}

/**
 * Single shared audio engine. Owns the one AudioContext (via Tone.js), the
 * master bus (volume → limiter → destination) and a registry of live
 * instruments so they can be silenced on route changes.
 *
 * Browsers only allow audio after a user gesture, so `start()` must be called
 * from an event handler (the UI does this on first interaction).
 */
export class AudioUnsupportedError extends Error {
  constructor() {
    super(tr('This browser does not support the Web Audio API.'));
  }
}

export class AudioEngine {
  /** false when the browser has no (standard) Web Audio support; every node factory must then no-op */
  readonly supported: boolean;
  private _master?: Tone.Volume;
  private _limiter?: Tone.Limiter;
  private _reverb?: Tone.Reverb;
  private startPromise?: Promise<boolean>;

  constructor() {
    // Require the standard, unprefixed AudioContext (Safari ≥ 14.1, all current browsers).
    this.supported = typeof window !== 'undefined' && typeof window.AudioContext === 'function';
    if (!this.supported) {
      audioBus.setStatus('unsupported', tr('This browser does not support the Web Audio API.'));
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
      if (document.visibilityState === 'visible' && audioBus.status === 'suspended') void this.resume();
    });
  }

  get status(): EngineStatus {
    return audioBus.status;
  }
  get error() {
    return audioBus.error;
  }
  get isRunning() {
    return audioBus.status === 'running';
  }

  /** Master bus all instruments should connect to. */
  get master(): Tone.Volume {
    if (!this.supported) throw new AudioUnsupportedError();
    if (!this._master) {
      this._limiter = new Tone.Limiter(-1).toDestination();
      this._master = new Tone.Volume(-6).connect(this._limiter);
      this._master.mute = audioBus.muted;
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
    if (!this.supported) throw new AudioUnsupportedError();
    return Tone.getContext().rawContext as BaseAudioContext;
  }

  /** Audio-clock time in seconds (no lookAhead offset). */
  now(): number {
    // without Web Audio there is no audio clock; keep schedulers/timers harmless
    if (!this.supported) return performance.now() / 1000;
    return Tone.getContext().currentTime;
  }

  /** Audio-clock time plus a small safety margin for scheduling. */
  soon(offset = 0.02): number {
    return this.now() + offset;
  }

  /** Base latency information, useful for timing feedback compensation. */
  get outputLatency(): number {
    if (!this.supported) return 0;
    const ctx = Tone.getContext().rawContext as AudioContext;
    return (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  }

  async start(): Promise<boolean> {
    if (audioBus.status === 'unsupported') return false;
    if (audioBus.status === 'running' && Tone.getContext().state === 'running') return true;
    if (this.startPromise) return this.startPromise;
    this.setStatus('starting');
    this.startPromise = (async () => {
      try {
        await Tone.start();
        void this.master; // build bus
        this.setStatus(Tone.getContext().state === 'running' ? 'running' : 'suspended');
        return audioBus.status === 'running';
      } catch (e) {
        this.setStatus('error', e instanceof Error ? e.message : tr('Audio could not be started.'));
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
    // only touch the bus if it exists; it picks up audioBus.muted when first built
    if (this._master) this._master.mute = muted;
  }

  /** Register a live instrument so `stopAll` can silence it. Returns an unregister fn. */
  register(r: Releasable): () => void {
    return audioBus.register(r);
  }

  /** Release every sounding note on registered instruments (route changes, panic). */
  stopAll() {
    audioBus.stopAll();
  }

  onStatus(cb: Listener): () => void {
    return audioBus.onStatus(cb);
  }

  /** Activity events power honest practice-time tracking (only counts real playing). */
  markActivity(source: string) {
    audioBus.markActivity(source);
  }

  onActivity(cb: ActivityListener): () => void {
    return audioBus.onActivity(cb);
  }

  /** Schedule a UI callback to fire when the audio clock reaches `time`. */
  drawAt(time: number, cb: () => void) {
    if (!this.supported) {
      window.setTimeout(cb, Math.max(0, (time - this.now()) * 1000));
      return;
    }
    Tone.getDraw().schedule(cb, time);
  }

  private setStatus(s: EngineStatus, error?: string) {
    audioBus.setStatus(s, error);
  }
}

export const audioEngine = new AudioEngine();
audioBus.attach(audioEngine);

