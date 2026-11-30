/**
 * Real-time "Challenge" scoring for the user's part.
 *
 * The playback engine registers every note of the user's part with the
 * audio-clock time it *would* have sounded. Key presses (already mapped to the
 * audio clock and compensated for output latency) are matched to the nearest
 * unmatched target of the same pitch inside ± `windowSec`. Targets whose window
 * has passed without a match count as misses; presses that match nothing count
 * as wrong / off-time notes. Nothing is estimated — every number comes from a
 * real press or a real scheduled note.
 */
export interface ChallengeSummary {
  /** targets whose timing window has closed (or been matched) */
  expected: number;
  hits: number;
  misses: number;
  /** presses that matched no target (wrong pitch or outside the window) */
  wrong: number;
  /** hits / expected, 0..1 (0 when nothing is due yet) */
  accuracy: number;
  /** mean signed offset of hits in ms (negative = early) */
  meanOffsetMs: number;
  meanAbsOffsetMs: number;
}

interface Target {
  midi: number;
  time: number;
  matched: boolean;
  counted: boolean;
}

export const EMPTY_CHALLENGE: ChallengeSummary = { expected: 0, hits: 0, misses: 0, wrong: 0, accuracy: 0, meanOffsetMs: 0, meanAbsOffsetMs: 0 };

export class ChallengeScorer {
  private targets: Target[] = [];
  private hits = 0;
  private misses = 0;
  private wrong = 0;
  private offsetSum = 0;
  private absSum = 0;

  constructor(public windowSec = 0.15) {}

  addTarget(midi: number, time: number) {
    // chords may repeat a pitch across staves — keep one target per (pitch, time)
    if (this.targets.some((t) => t.midi === midi && Math.abs(t.time - time) < 0.005)) return;
    this.targets.push({ midi, time, matched: false, counted: false });
  }

  /** Register a key press at audio-clock time `time`. Returns whether it hit a target. */
  press(midi: number, time: number): 'hit' | 'wrong' {
    let best: Target | undefined;
    let bestDist = Infinity;
    for (const t of this.targets) {
      if (t.matched || t.midi !== midi) continue;
      const d = Math.abs(t.time - time);
      if (d <= this.windowSec && d < bestDist) {
        best = t;
        bestDist = d;
      }
    }
    if (!best) {
      this.wrong++;
      return 'wrong';
    }
    best.matched = true;
    best.counted = true;
    this.hits++;
    const off = (time - best.time) * 1000;
    this.offsetSum += off;
    this.absSum += Math.abs(off);
    return 'hit';
  }

  /** Count targets whose window closed before `now` as misses. Returns true if anything changed. */
  sweep(now: number): boolean {
    let changed = false;
    for (const t of this.targets) {
      if (!t.counted && t.time + this.windowSec < now) {
        t.counted = true;
        this.misses++;
        changed = true;
      }
    }
    // forget settled targets older than a few seconds
    if (this.targets.length > 64) this.targets = this.targets.filter((t) => !t.counted || t.time > now - 5);
    return changed;
  }

  /** Playback stopped / jumped: targets not yet due will never sound, so drop them (not misses). */
  dropFuture(now: number) {
    this.sweep(now);
    this.targets = this.targets.filter((t) => t.counted || t.time + this.windowSec < now);
  }

  reset() {
    this.targets = [];
    this.hits = this.misses = this.wrong = 0;
    this.offsetSum = this.absSum = 0;
  }

  summary(): ChallengeSummary {
    const expected = this.hits + this.misses;
    return {
      expected,
      hits: this.hits,
      misses: this.misses,
      wrong: this.wrong,
      accuracy: expected ? this.hits / expected : 0,
      meanOffsetMs: this.hits ? this.offsetSum / this.hits : 0,
      meanAbsOffsetMs: this.hits ? this.absSum / this.hits : 0,
    };
  }
}
