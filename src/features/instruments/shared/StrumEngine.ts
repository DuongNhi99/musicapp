import { audioEngine } from '@/services/audio/AudioEngine';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { pickRole, type StringNote, type StrumPattern } from './strumPatterns';

export interface StrumStepEvent {
  bar: number;
  step: number;
  chordIndex: number;
  strings: number[];
}

/**
 * Plays a strum/pick pattern over a sequence of chords (one bar per chord),
 * scheduled on the audio clock. Visual callbacks are aligned with audio via
 * audioEngine.drawAt.
 */
export class StrumEngine {
  private scheduler?: LookaheadScheduler;
  private nextTime = 0;
  private stepIndex = 0;
  private bar = 0;

  constructor(private instrument: Instrument) {}

  get isPlaying() {
    return !!this.scheduler?.isRunning;
  }

  start(opts: { pattern: StrumPattern; chords: StringNote[][]; bpm: number; loop: boolean; onStep?: (e: StrumStepEvent) => void; onEnd?: () => void }) {
    this.stop();
    const { pattern, chords, bpm } = opts;
    if (!chords.length) return;
    const stepDur = 60 / bpm / pattern.stepsPerBeat;
    const stepsPerBar = pattern.steps.length;
    this.nextTime = audioEngine.now() + 0.08;
    this.stepIndex = 0;
    this.bar = 0;
    this.scheduler = new LookaheadScheduler((_from, to) => {
      while (this.nextTime < to) {
        const chordIndex = this.bar % chords.length;
        const notes = chords[chordIndex];
        const sym = pattern.steps[this.stepIndex];
        const t = this.nextTime;
        const sounded = this.playStep(sym, notes, t, stepDur, pattern);
        if (opts.onStep) {
          const ev = { bar: this.bar, step: this.stepIndex, chordIndex, strings: sounded };
          audioEngine.drawAt(t, () => opts.onStep!(ev));
        }
        this.nextTime += stepDur;
        this.stepIndex++;
        if (this.stepIndex >= stepsPerBar) {
          this.stepIndex = 0;
          this.bar++;
          if (!opts.loop && this.bar >= chords.length) {
            const endAt = this.nextTime;
            this.scheduler?.stop();
            audioEngine.drawAt(endAt, () => opts.onEnd?.());
            return;
          }
        }
      }
    });
    this.scheduler.start();
  }

  private playStep(sym: string, notes: StringNote[], t: number, stepDur: number, pattern: StrumPattern): number[] {
    if (sym === '-' || !notes.length) return [];
    const ring = stepDur * (pattern.kind === 'pick' ? 4 : 2.2);
    if (pattern.kind === 'pick') {
      const picked = pickRole(sym, notes);
      picked.forEach((n) => this.instrument.playNote(n.midi, ring, t, 0.75));
      return picked.map((n) => n.stringIndex);
    }
    const lower = sym.toLowerCase();
    if (lower === 'x') {
      // muted chuck: very short, quiet strum
      notes.forEach((n, i) => this.instrument.playNote(n.midi, 0.035, t + i * 0.004, sym === 'X' ? 0.5 : 0.25));
      return [];
    }
    const down = lower === 'd';
    const accent = sym === sym.toUpperCase();
    const ordered = down ? notes : [...notes].reverse().slice(0, Math.max(3, notes.length - 2));
    const spread = down ? 0.011 : 0.008;
    ordered.forEach((n, i) => this.instrument.playNote(n.midi, ring, t + i * spread, (accent ? 0.85 : 0.5) * (down ? 1 : 0.85)));
    return ordered.map((n) => n.stringIndex);
  }

  stop() {
    this.scheduler?.stop();
    this.scheduler = undefined;
  }
}
