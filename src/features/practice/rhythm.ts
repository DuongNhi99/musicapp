import { tr } from '@/i18n';

export interface RhythmExercise {
  id: string;
  name: string;
  level: 1 | 2 | 3 | 4 | 5;
  description: string;
  /** onsets within one 4/4 bar, in beats (0 ≤ x < 4) */
  onsets: number[];
  /** tolerance window for a hit, in ms (± around the target) */
  windowMs: number;
  suggestedBpm: number;
}

export const RHYTHM_EXERCISES: RhythmExercise[] = [
  { id: 'quarters', name: tr('Steady quarters'), level: 1, description: tr('Clap on every beat.'), onsets: [0, 1, 2, 3], windowMs: 110, suggestedBpm: 80 },
  { id: 'halves', name: tr('Halves & quarters'), level: 1, description: tr('Half note, then two quarters — feel the held note.'), onsets: [0, 2, 3], windowMs: 110, suggestedBpm: 80 },
  { id: 'eighths', name: tr('Straight eighths'), level: 2, description: tr('“1 and 2 and…” — two even claps per beat.'), onsets: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], windowMs: 90, suggestedBpm: 80 },
  { id: 'mixed', name: tr('Quarters + eighths'), level: 2, description: tr('Mix of quarter and eighth notes.'), onsets: [0, 1, 1.5, 2, 3, 3.5], windowMs: 90, suggestedBpm: 85 },
  { id: 'offbeats', name: tr('Off-beats'), level: 3, description: tr('Clap only on the “and”s — the click marks the beats.'), onsets: [0.5, 1.5, 2.5, 3.5], windowMs: 80, suggestedBpm: 80 },
  { id: 'syncopation', name: tr('Syncopation'), level: 3, description: tr('Accents that land between the beats.'), onsets: [0, 0.5, 1.5, 2.5, 3], windowMs: 80, suggestedBpm: 84 },
  { id: 'dotted', name: tr('Dotted eighth + sixteenth'), level: 4, description: tr('Long–short “gallop” on every beat.'), onsets: [0, 0.75, 1, 1.75, 2, 2.75, 3, 3.75], windowMs: 70, suggestedBpm: 72 },
  { id: 'triplets', name: tr('Triplets'), level: 4, description: tr('Three even claps per beat on beats 1 and 3.'), onsets: [0, 1 / 3, 2 / 3, 1, 2, 2 + 1 / 3, 2 + 2 / 3, 3], windowMs: 70, suggestedBpm: 70 },
  { id: 'sixteenths', name: tr('Sixteenth runs'), level: 5, description: tr('Four claps per beat on beats 1 and 3.'), onsets: [0, 0.25, 0.5, 0.75, 1, 2, 2.25, 2.5, 2.75, 3], windowMs: 60, suggestedBpm: 70 },
  { id: 'funk', name: tr('Funk sixteenths'), level: 5, description: tr('Syncopated sixteenth-note groove.'), onsets: [0, 0.75, 1.5, 2, 2.75, 3.25], windowMs: 60, suggestedBpm: 76 },
];

export interface HitResult {
  target: number; // audio time of expected onset
  tap: number | null;
  offsetMs: number | null;
  hit: boolean;
}

export interface RhythmScore {
  results: HitResult[];
  extraTaps: number;
  hits: number;
  misses: number;
  accuracy: number; // hits / expected
  meanOffsetMs: number; // signed, hits only
  meanAbsOffsetMs: number;
}

/**
 * Greedy nearest-match scoring: each expected onset claims the closest
 * unclaimed tap inside its window. Unclaimed taps count as extras.
 */
export function scoreTaps(targets: number[], taps: number[], windowMs: number): RhythmScore {
  const used = new Set<number>();
  const results: HitResult[] = targets.map((target) => {
    let best = -1;
    let bestDist = Infinity;
    taps.forEach((tap, i) => {
      if (used.has(i)) return;
      const d = Math.abs(tap - target) * 1000;
      if (d <= windowMs && d < bestDist) {
        best = i;
        bestDist = d;
      }
    });
    if (best >= 0) {
      used.add(best);
      return { target, tap: taps[best], offsetMs: (taps[best] - target) * 1000, hit: true };
    }
    return { target, tap: null, offsetMs: null, hit: false };
  });
  const hitsArr = results.filter((r) => r.hit);
  const offsets = hitsArr.map((r) => r.offsetMs!);
  return {
    results,
    extraTaps: taps.length - used.size,
    hits: hitsArr.length,
    misses: results.length - hitsArr.length,
    accuracy: targets.length ? hitsArr.length / targets.length : 0,
    meanOffsetMs: offsets.length ? offsets.reduce((a, b) => a + b, 0) / offsets.length : 0,
    meanAbsOffsetMs: offsets.length ? offsets.reduce((a, b) => a + Math.abs(b), 0) / offsets.length : 0,
  };
}

/** Expected onset times (audio clock) for `bars` bars starting at `start`. */
export function targetTimes(ex: RhythmExercise, bpm: number, start: number, bars: number): number[] {
  const beat = 60 / bpm;
  const out: number[] = [];
  for (let b = 0; b < bars; b++) ex.onsets.forEach((o) => out.push(start + (b * 4 + o) * beat));
  return out;
}
