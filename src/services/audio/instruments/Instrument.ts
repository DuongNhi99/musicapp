import * as Tone from 'tone';
import { audioEngine } from '../AudioEngine';

export type LoadState = 'loading' | 'ready' | 'fallback' | 'error';

/** Minimal polyphonic voice surface implemented by Tone PolySynth and Sampler. */
export interface VoiceSource {
  triggerAttack(note: Tone.Unit.Frequency | Tone.Unit.Frequency[], time?: Tone.Unit.Time, velocity?: number): unknown;
  triggerRelease(note: Tone.Unit.Frequency | Tone.Unit.Frequency[], time?: Tone.Unit.Time): unknown;
  releaseAll?(time?: Tone.Unit.Time): unknown;
  connect(dest: Tone.InputNode): unknown;
  dispose(): unknown;
}

export interface InstrumentOptions {
  id: string;
  name: string;
  /** Primary source. May still be loading (samples). */
  source: VoiceSource;
  /** Used until `source` is ready, or if it fails to load. */
  fallback?: VoiceSource;
  loaded?: Promise<void>;
  /** extra nodes between the sources and the output (filters, effects) */
  chain?: Tone.ToneAudioNode[];
  reverbSend?: number;
  extraDisposables?: { dispose(): unknown }[];
  /** maximum held voices before the oldest is stolen */
  maxPolyphony?: number;
}

const toFreq = (midi: number) => Tone.Frequency(midi, 'midi').toFrequency();

/**
 * Polyphonic instrument with note-on/off, sustain pedal, volume and clean
 * disposal. Every instrument routes into the shared engine master bus.
 */
export class Instrument {
  readonly id: string;
  readonly name: string;
  readonly output: Tone.Volume;
  loadState: LoadState = 'ready';
  readonly loaded: Promise<void>;

  private source: VoiceSource;
  private fallback?: VoiceSource;
  private sourceReady = true;
  private held = new Map<number, VoiceSource>();
  private sustained = new Set<number>();
  private sustain = false;
  private sendGain?: Tone.Gain;
  private extra: { dispose(): unknown }[];
  private chain: Tone.ToneAudioNode[];
  private unregister: () => void;
  private disposed = false;
  private maxPolyphony: number;
  private loadListeners = new Set<(s: LoadState) => void>();

  constructor(opts: InstrumentOptions) {
    this.id = opts.id;
    this.name = opts.name;
    this.source = opts.source;
    this.fallback = opts.fallback;
    this.extra = opts.extraDisposables ?? [];
    this.chain = opts.chain ?? [];
    this.maxPolyphony = opts.maxPolyphony ?? 24;
    this.output = new Tone.Volume(0);
    this.output.connect(audioEngine.master);
    if (opts.reverbSend && opts.reverbSend > 0) {
      this.sendGain = new Tone.Gain(opts.reverbSend);
      this.output.connect(this.sendGain);
      this.sendGain.connect(audioEngine.reverb);
    }
    const head: Tone.InputNode = this.chain.length ? this.chain[0] : this.output;
    if (this.chain.length) {
      for (let i = 0; i < this.chain.length - 1; i++) this.chain[i].connect(this.chain[i + 1]);
      this.chain[this.chain.length - 1].connect(this.output);
    }
    this.source.connect(head);
    this.fallback?.connect(head);

    if (opts.loaded) {
      this.sourceReady = false;
      this.loadState = 'loading';
      this.loaded = opts.loaded.then(
        () => {
          this.sourceReady = true;
          this.setLoadState('ready');
        },
        () => {
          this.setLoadState(this.fallback ? 'fallback' : 'error');
        },
      );
    } else {
      this.loaded = Promise.resolve();
    }
    this.unregister = audioEngine.register(this);
  }

  onLoadState(cb: (s: LoadState) => void) {
    this.loadListeners.add(cb);
    return () => this.loadListeners.delete(cb);
  }

  private setLoadState(s: LoadState) {
    this.loadState = s;
    this.loadListeners.forEach((l) => l(s));
  }

  private get active(): VoiceSource {
    return this.sourceReady || !this.fallback ? this.source : this.fallback;
  }

  /** Start a note. `time` defaults to "right now" for live playing. */
  noteOn(midi: number, velocity = 0.8, time?: number) {
    if (this.disposed) return;
    const t = time ?? Tone.immediate();
    if (this.held.has(midi) || this.sustained.has(midi)) {
      // re-strike: release previous instance of the same pitch first
      this.held.get(midi)?.triggerRelease(toFreq(midi), t);
      this.sustained.delete(midi);
    }
    if (this.held.size >= this.maxPolyphony) {
      const oldest = this.held.keys().next().value as number;
      this.noteOffNow(oldest, t);
    }
    const src = this.active;
    src.triggerAttack(toFreq(midi), t, velocity);
    this.held.set(midi, src);
    audioEngine.markActivity(this.id);
  }

  noteOff(midi: number, time?: number) {
    if (this.disposed) return;
    if (this.sustain) {
      if (this.held.has(midi)) this.sustained.add(midi);
      return;
    }
    this.noteOffNow(midi, time ?? Tone.immediate());
  }

  private noteOffNow(midi: number, time: number) {
    const src = this.held.get(midi);
    if (!src) return;
    src.triggerRelease(toFreq(midi), time);
    this.held.delete(midi);
    this.sustained.delete(midi);
  }

  /** Play a note for a fixed duration (scheduled or immediate). */
  playNote(midi: number, duration: number, time?: number, velocity = 0.8) {
    if (this.disposed) return;
    const t = time ?? Tone.immediate();
    const src = this.active;
    const f = toFreq(midi);
    src.triggerAttack(f, t, velocity);
    src.triggerRelease(f, t + Math.max(0.03, duration));
    audioEngine.markActivity(this.id);
  }

  /** Play several notes together (chord) or strummed with `spread` seconds between strings. */
  playChord(midis: number[], duration = 1.2, time?: number, velocity = 0.75, spread = 0) {
    const t = time ?? Tone.immediate();
    midis.forEach((m, i) => this.playNote(m, duration, t + i * spread, velocity));
  }

  setSustain(on: boolean) {
    this.sustain = on;
    if (!on) {
      const t = Tone.immediate();
      [...this.sustained].forEach((m) => this.noteOffNow(m, t));
      this.sustained.clear();
    }
  }

  get heldNotes(): number[] {
    return [...this.held.keys()];
  }

  setVolume(db: number) {
    this.output.volume.rampTo(db, 0.03);
  }

  releaseAll(time?: number) {
    const t = time ?? Tone.immediate();
    this.held.forEach((src, midi) => src.triggerRelease(toFreq(midi), t));
    this.held.clear();
    this.sustained.clear();
    this.source.releaseAll?.(t);
    this.fallback?.releaseAll?.(t);
  }

  dispose() {
    if (this.disposed) return;
    try {
      this.releaseAll();
    } catch {
      /* ignore */
    }
    this.disposed = true;
    this.unregister();
    // Let release tails ring out briefly before tearing down nodes.
    window.setTimeout(() => {
      this.source.dispose();
      this.fallback?.dispose();
      this.chain.forEach((n) => n.dispose());
      this.extra.forEach((n) => n.dispose());
      this.sendGain?.dispose();
      this.output.dispose();
    }, 1500);
  }
}
