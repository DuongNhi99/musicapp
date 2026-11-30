import type { ChordSymbol, MeasureInfo, PlaybackNote, PlaybackScore, TempoEvent } from './types';

/** Repeat/volta information for one written measure (merged across parts). */
export interface MeasureFlow {
  /** `|:` at the start of the measure */
  repeatForward?: boolean;
  /** `:|` at the end of the measure; value = total number of plays (MusicXML `times`, default 2) */
  repeatBackward?: number;
  /** volta numbers this measure belongs to (e.g. [1] or [1, 2]); undefined = not inside an ending */
  ending?: number[];
}

export interface PlayStep {
  /** written measure index */
  measure: number;
  /** 1-based pass through the enclosing repeat section */
  pass: number;
}

const MAX_STEPS = 4000;

/**
 * Performance order for simple repeats and first/second (n-th) endings.
 *
 * - `|:` marks the section start (the score start when absent).
 * - `:|` jumps back to the section start until it has been played `times`.
 * - A measure inside an ending is played only on the passes listed for it.
 * D.C./D.S./Coda jumps are intentionally not handled (callers warn about them).
 */
export function performanceOrder(flow: MeasureFlow[]): PlayStep[] {
  const out: PlayStep[] = [];
  const done = new Map<number, number>(); // backward barline → plays completed
  let sectionStart = 0;
  let pass = 1;
  let i = 0;
  let arrivedByJump = false;
  while (i < flow.length && out.length < MAX_STEPS) {
    const f = flow[i] ?? {};
    if (f.repeatForward && !arrivedByJump) {
      sectionStart = i;
      pass = 1;
    }
    arrivedByJump = false;
    if (f.ending && !f.ending.includes(pass)) {
      i++;
      continue;
    }
    out.push({ measure: i, pass });
    if (f.repeatBackward) {
      const plays = done.get(i) ?? 1;
      if (plays < f.repeatBackward) {
        done.set(i, plays + 1);
        pass = plays + 1;
        i = sectionStart;
        arrivedByJump = true;
        continue;
      }
      // section finished: following music starts a fresh section
      done.delete(i);
      pass = 1;
      sectionStart = i + 1;
    } else if (f.ending && !flow[i + 1]?.ending) {
      // leaving the last volta of a section
      pass = 1;
      sectionStart = i + 1;
    }
    i++;
  }
  return out;
}

export function hasRepeats(flow: MeasureFlow[]): boolean {
  return flow.some((f) => f && (f.repeatBackward || f.ending));
}

const EPS = 1e-6;
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * Unroll a written-order score into performance order. Every performance
 * measure keeps a pointer to its written measure (`writtenIndex`,
 * `writtenStartBeat`) so renderers that work in written order can follow.
 */
export function expandRepeats(score: PlaybackScore, flow: MeasureFlow[]): PlaybackScore {
  const order = performanceOrder(flow);
  if (!order.length || order.length === score.measures.length && order.every((s, k) => s.measure === k)) return score;

  const notesByMeasure = new Map<number, PlaybackNote[]>();
  for (const n of score.notes) {
    const arr = notesByMeasure.get(n.measureIndex);
    if (arr) arr.push(n);
    else notesByMeasure.set(n.measureIndex, [n]);
  }
  const chordsByMeasure = new Map<number, ChordSymbol[]>();
  for (const c of score.chords) {
    const arr = chordsByMeasure.get(c.measureIndex);
    if (arr) arr.push(c);
    else chordsByMeasure.set(c.measureIndex, [c]);
  }
  const bpmAt = (beat: number) => {
    let bpm = score.tempos[0]?.bpm ?? 120;
    for (const t of score.tempos) if (t.beat <= beat + EPS) bpm = t.bpm;
    return bpm;
  };

  const measures: MeasureInfo[] = [];
  const notes: PlaybackNote[] = [];
  const chords: ChordSymbol[] = [];
  const tempos: TempoEvent[] = [];
  let beat = 0;
  order.forEach((step, k) => {
    const wm = score.measures[step.measure];
    if (!wm) return;
    const shift = beat - wm.startBeat;
    measures.push({ ...wm, index: k, startBeat: round(beat), writtenIndex: wm.index, writtenStartBeat: wm.startBeat, pass: step.pass });
    for (const n of notesByMeasure.get(step.measure) ?? []) notes.push({ ...n, startBeat: round(n.startBeat + shift), measureIndex: k });
    for (const c of chordsByMeasure.get(step.measure) ?? []) chords.push({ ...c, beat: round(c.beat + shift), measureIndex: k });
    // tempo in force at the start of this (possibly jumped-to) measure, then changes inside it
    tempos.push({ beat: round(beat), bpm: bpmAt(wm.startBeat) });
    for (const t of score.tempos) {
      if (t.beat > wm.startBeat + EPS && t.beat < wm.startBeat + wm.lengthBeats - EPS) tempos.push({ beat: round(t.beat + shift), bpm: t.bpm });
    }
    beat += wm.lengthBeats;
  });

  const dedupedTempos: TempoEvent[] = [];
  for (const t of tempos) {
    const last = dedupedTempos[dedupedTempos.length - 1];
    if (last && Math.abs(last.beat - t.beat) < EPS) last.bpm = t.bpm;
    else if (!last || last.bpm !== t.bpm) dedupedTempos.push(t);
  }

  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
  return { ...score, measures, notes, chords, tempos: dedupedTempos.length ? dedupedTempos : [{ beat: 0, bpm: 120 }], totalBeats: round(beat) };
}

/** Written measure index for a performance measure (identity for scores without repeats). */
export const writtenIndexOf = (m: MeasureInfo) => m.writtenIndex ?? m.index;
/** Written start beat for a performance measure. */
export const writtenStartOf = (m: MeasureInfo) => m.writtenStartBeat ?? m.startBeat;

/** Human label for a performance measure, e.g. "Bar 3 (2nd time)". */
export function measureLabel(m: MeasureInfo): string {
  if (!m.pass || m.pass === 1) return `Bar ${m.number}`;
  const ord = m.pass === 2 ? '2nd' : m.pass === 3 ? '3rd' : `${m.pass}th`;
  return `Bar ${m.number} (${ord} time)`;
}
