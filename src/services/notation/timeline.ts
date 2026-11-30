import type { MeasureInfo, PlaybackScore, TempoEvent } from './types';

/**
 * Beat ↔ seconds conversion for a score's tempo map at 100 % speed.
 * Playback speed / tempo override are applied by the engine as a single
 * rate factor on top of this.
 */
export class TempoMap {
  private readonly events: TempoEvent[];
  /** seconds at each event's beat */
  private readonly secs: number[];

  constructor(tempos: TempoEvent[]) {
    this.events = tempos.length ? tempos : [{ beat: 0, bpm: 120 }];
    this.secs = [0];
    for (let i = 1; i < this.events.length; i++) {
      const p = this.events[i - 1];
      this.secs.push(this.secs[i - 1] + ((this.events[i].beat - p.beat) * 60) / p.bpm);
    }
  }

  get initialBpm() {
    return this.events[0].bpm;
  }

  bpmAt(beat: number): number {
    return this.events[this.indexAtBeat(beat)].bpm;
  }

  beatToSec(beat: number): number {
    const i = this.indexAtBeat(beat);
    const e = this.events[i];
    return this.secs[i] + ((beat - e.beat) * 60) / e.bpm;
  }

  secToBeat(sec: number): number {
    let i = this.secs.length - 1;
    while (i > 0 && this.secs[i] > sec) i--;
    const e = this.events[i];
    return e.beat + ((sec - this.secs[i]) * e.bpm) / 60;
  }

  private indexAtBeat(beat: number): number {
    let i = this.events.length - 1;
    while (i > 0 && this.events[i].beat > beat + 1e-9) i--;
    return i;
  }
}

/** Index of the measure containing `beat` (clamped to the score). */
export function measureIndexAt(measures: MeasureInfo[], beat: number): number {
  if (!measures.length) return 0;
  let lo = 0;
  let hi = measures.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (measures[mid].startBeat <= beat + 1e-9) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Length of one metronome click in quarter beats for a time signature (compound meters click dotted quarters). */
export function clickUnit([n, d]: [number, number]): number {
  if (d === 8 && n % 3 === 0 && n > 3) return 1.5;
  return 4 / d;
}

export interface BeatPosition {
  measureIndex: number;
  /** printed measure number */
  measureNumber: string;
  /** 1-based beat (in click units) within the measure */
  beat: number;
  beatsInMeasure: number;
  /** 0..1 within the current measure */
  measureFrac: number;
}

export function beatPosition(score: PlaybackScore, beat: number): BeatPosition {
  const mi = measureIndexAt(score.measures, beat);
  const m = score.measures[mi];
  if (!m) return { measureIndex: 0, measureNumber: '1', beat: 1, beatsInMeasure: 4, measureFrac: 0 };
  const unit = clickUnit(m.timeSig);
  const into = Math.max(0, beat - m.startBeat);
  return {
    measureIndex: mi,
    measureNumber: m.number,
    beat: Math.floor(into / unit + 1e-6) + 1,
    beatsInMeasure: Math.max(1, Math.round(m.lengthBeats / unit)),
    measureFrac: m.lengthBeats > 0 ? Math.min(1, into / m.lengthBeats) : 0,
  };
}

/** MIDI notes sounding at `beat` (start <= beat < end). Linear scan from a hint index is fine for UI rates. */
export function soundingAt<T extends { startBeat: number; durationBeats: number }>(notes: T[], beat: number): T[] {
  const out: T[] = [];
  for (const n of notes) {
    if (n.startBeat > beat + 1e-6) break;
    if (n.startBeat + n.durationBeats > beat + 1e-6) out.push(n);
  }
  return out;
}
