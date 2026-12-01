import type { AudioEngine } from './AudioEngine';

/**
 * Lightweight, Tone-free side of the audio system.
 *
 * The app shell (layout, navigation, practice tracker, global stores) talks to
 * this bus only, so the ~350 KB Tone.js engine is *not* part of the initial
 * download. The engine module is loaded on demand — by the first user gesture
 * (audio unlock) or as soon as a page that makes sound is opened — and then
 * attaches itself here.
 */

export type EngineStatus = 'idle' | 'starting' | 'running' | 'suspended' | 'error' | 'unsupported';

export interface Releasable {
  releaseAll(time?: number): void;
}

type StatusListener = (status: EngineStatus, error?: string) => void;
type ActivityListener = (source: string) => void;

class AudioBus {
  private _status: EngineStatus = 'idle';
  private _error?: string;
  private statusListeners = new Set<StatusListener>();
  private activity = new Set<ActivityListener>();
  private live = new Set<Releasable>();
  private _engine?: AudioEngine;
  private loading?: Promise<AudioEngine>;
  private _muted = false;

  get status() {
    return this._status;
  }
  get error() {
    return this._error;
  }
  get muted() {
    return this._muted;
  }
  /** The engine, if it has been loaded already. */
  get engine(): AudioEngine | undefined {
    return this._engine;
  }

  /** Load (once) and return the Tone.js-based engine. */
  loadEngine(): Promise<AudioEngine> {
    if (this._engine) return Promise.resolve(this._engine);
    this.loading ??= import('./AudioEngine').then((m) => m.audioEngine);
    return this.loading;
  }

  /** Called by the engine module when it is constructed. */
  attach(engine: AudioEngine) {
    this._engine = engine;
    // the mute intent is applied when the engine lazily builds its master bus
  }

  setStatus(s: EngineStatus, error?: string) {
    this._status = s;
    this._error = error;
    this.statusListeners.forEach((l) => l(s, error));
  }

  onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  setMuted(m: boolean) {
    this._muted = m;
    this._engine?.setMuted(m);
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

  /** Activity events power honest practice-time tracking (only counts real playing). */
  markActivity(source: string) {
    this.activity.forEach((cb) => cb(source));
  }

  onActivity(cb: ActivityListener): () => void {
    this.activity.add(cb);
    return () => this.activity.delete(cb);
  }
}

export const audioBus = new AudioBus();

/** Convert 0..1 slider value to decibels (silence below 0.001). */
export function gainToDb(v: number): number {
  return v <= 0.001 ? -Infinity : 20 * Math.log10(v);
}
