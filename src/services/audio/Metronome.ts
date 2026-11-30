import { audioEngine } from './AudioEngine';
import { ClickVoice, type ClickSound } from './ClickVoice';
import { LookaheadScheduler } from './LookaheadScheduler';

export interface TimeSignature {
  id: string;
  beats: number;
  unit: 4 | 8;
  /** beat indices (0-based) that get a secondary accent, e.g. 6/8 → [3] */
  groups: number[];
}

export const TIME_SIGNATURES: TimeSignature[] = [
  { id: '2/4', beats: 2, unit: 4, groups: [] },
  { id: '3/4', beats: 3, unit: 4, groups: [] },
  { id: '4/4', beats: 4, unit: 4, groups: [] },
  { id: '5/4', beats: 5, unit: 4, groups: [3] },
  { id: '6/8', beats: 6, unit: 8, groups: [3] },
  { id: '7/8', beats: 7, unit: 8, groups: [2, 4] },
];

export type Subdivision = 1 | 2 | 3 | 4;
export const SUBDIVISIONS: { value: Subdivision; label: string }[] = [
  { value: 1, label: '♩' },
  { value: 2, label: '♫' },
  { value: 3, label: '3' },
  { value: 4, label: '𝅘𝅥𝅯' },
];

export interface MetronomeConfig {
  bpm: number;
  timeSig: TimeSignature;
  subdivision: Subdivision;
  accentFirst: boolean;
  countInBars: number;
  sound: ClickSound;
  /** speed trainer: add `step` BPM every `everyBars` bars up to `target` (0 = off) */
  ramp?: { step: number; everyBars: number; target: number };
}

export interface BeatEvent {
  bar: number; // negative during count-in (-countInBars … -1)
  beat: number;
  sub: number;
  time: number; // audio-clock time
  isCountIn: boolean;
  bpm: number;
}

/**
 * Metronome scheduled on the audio clock. The UI subscribes to beat events
 * that are delivered (via audioEngine.drawAt) exactly when they sound.
 */
export class Metronome {
  readonly click: ClickVoice;
  private scheduler?: LookaheadScheduler;
  private cfg: MetronomeConfig;
  private nextTime = 0;
  private bar = 0;
  private beat = 0;
  private sub = 0;
  private listeners = new Set<(e: BeatEvent) => void>();
  /** audio time when bar 0 beat 0 sounds (after count-in) */
  startTime = 0;

  constructor(cfg: MetronomeConfig) {
    this.cfg = { ...cfg };
    this.click = new ClickVoice(cfg.sound);
  }

  get running() {
    return !!this.scheduler?.isRunning;
  }

  get config() {
    return this.cfg;
  }

  update(p: Partial<MetronomeConfig>) {
    this.cfg = { ...this.cfg, ...p };
    if (p.sound) this.click.sound = p.sound;
  }

  onBeat(cb: (e: BeatEvent) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Seconds per beat for the pulse unit (quarter for x/4, eighth for x/8). */
  beatDuration(bpm = this.cfg.bpm) {
    return 60 / bpm;
  }

  start(at = audioEngine.now() + 0.1) {
    this.stop();
    this.nextTime = at;
    this.bar = -this.cfg.countInBars;
    this.beat = 0;
    this.sub = 0;
    this.startTime = at + this.cfg.countInBars * this.cfg.timeSig.beats * this.beatDuration();
    this.scheduler = new LookaheadScheduler((_f, to) => {
      while (this.nextTime < to) this.scheduleTick();
    });
    this.scheduler.start(at);
  }

  private scheduleTick() {
    const { timeSig, subdivision, accentFirst } = this.cfg;
    const isCountIn = this.bar < 0;
    const t = this.nextTime;
    if (this.sub === 0) {
      const accent = this.beat === 0 && (accentFirst || isCountIn);
      const group = timeSig.groups.includes(this.beat);
      this.click.click(t, accent ? 'accent' : group ? 'beat' : 'beat');
      if (group && !accent) this.click.click(t, 'sub'); // layered secondary accent
    } else if (!isCountIn) {
      this.click.click(t, 'sub');
    }
    const ev: BeatEvent = { bar: this.bar, beat: this.beat, sub: this.sub, time: t, isCountIn, bpm: this.cfg.bpm };
    audioEngine.drawAt(t, () => this.listeners.forEach((l) => l(ev)));
    audioEngine.markActivity('metronome');

    // advance
    const subs = isCountIn ? 1 : subdivision;
    this.nextTime += this.beatDuration() / subs;
    this.sub++;
    if (this.sub >= subs) {
      this.sub = 0;
      this.beat++;
      if (this.beat >= timeSig.beats) {
        this.beat = 0;
        this.bar++;
        const r = this.cfg.ramp;
        if (r && r.step > 0 && this.bar > 0 && this.bar % r.everyBars === 0 && this.cfg.bpm < r.target) {
          this.cfg = { ...this.cfg, bpm: Math.min(r.target, this.cfg.bpm + r.step) };
        }
      }
    }
  }

  stop() {
    this.scheduler?.stop();
    this.scheduler = undefined;
  }

  dispose() {
    this.stop();
    this.listeners.clear();
    this.click.dispose();
  }
}

/** Tap tempo: averages recent intervals; resets after a 2 s pause. */
export class TapTempo {
  private taps: number[] = [];
  tap(now = performance.now()): number | null {
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 6) this.taps.shift();
    if (this.taps.length < 2) return null;
    const intervals = this.taps.slice(1).map((t, i) => t - this.taps[i]);
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    return Math.round(Math.max(30, Math.min(300, 60000 / avg)));
  }
  get count() {
    return this.taps.length;
  }
}
