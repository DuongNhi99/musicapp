import type { ChordSymbol, MeasureInfo, PlaybackNote, PlaybackScore, TempoEvent } from './types';
import { tr } from '@/i18n';

/** Repeat/volta/navigation information for one written measure (merged across parts). */
export interface MeasureFlow {
  /** `|:` at the start of the measure */
  repeatForward?: boolean;
  /** `:|` at the end of the measure; value = total number of plays (MusicXML `times`, default 2) */
  repeatBackward?: number;
  /** volta numbers this measure belongs to (e.g. [1] or [1, 2]); undefined = not inside an ending */
  ending?: number[];
  /** segno sign at the start of this measure (target of D.S.) */
  segno?: boolean;
  /** the coda section starts at this measure (target of "To Coda") */
  codaStart?: boolean;
  /** "To Coda" at the end of this measure — taken only after a D.C./D.S. jump */
  toCoda?: boolean;
  /** "Fine" at the end of this measure — the piece ends here after a D.C./D.S. jump */
  fine?: boolean;
  /** D.C. (da capo) at the end of this measure */
  daCapo?: boolean;
  /** D.S. (dal segno) at the end of this measure */
  dalSegno?: boolean;
}

export interface PlayStep {
  /** written measure index */
  measure: number;
  /** 1-based pass through the enclosing repeat section */
  pass: number;
}

const MAX_STEPS = 4000;

/**
 * Performance order for repeats, n-th endings and D.C./D.S. navigation.
 *
 * - `|:` marks the section start (the score start when absent); `:|` jumps back
 *   to it until the section has been played `times`.
 * - A measure inside an ending is played only on the passes listed for it.
 * - D.C. jumps to the start, D.S. to the (last preceding) segno — each once.
 *   After such a jump, by common convention repeats are not taken again and
 *   only the last ending of each volta group is played; "Fine" ends the piece
 *   and "To Coda" jumps to the next coda section.
 */
export function performanceOrder(flow: MeasureFlow[]): PlayStep[] {
  const out: PlayStep[] = [];
  const done = new Map<number, number>(); // backward barline → plays completed
  const usedJumps = new Set<number>();
  // highest volta number in each contiguous group of ending measures
  const voltaMax: number[] = [];
  for (let k = 0; k < flow.length; ) {
    if (!flow[k]?.ending) {
      k++;
      continue;
    }
    let e = k;
    let max = 0;
    while (e < flow.length && flow[e]?.ending) max = Math.max(max, ...flow[e++].ending!);
    for (let x = k; x < e; x++) voltaMax[x] = max;
    k = e;
  }
  let sectionStart = 0;
  let pass = 1;
  let i = 0;
  let arrivedByJump = false;
  let afterJump = false;
  while (i < flow.length && out.length < MAX_STEPS) {
    const f = flow[i] ?? {};
    if (f.repeatForward && !arrivedByJump) {
      sectionStart = i;
      pass = 1;
    }
    arrivedByJump = false;
    if (f.ending && !f.ending.includes(afterJump ? voltaMax[i] : pass)) {
      i++;
      continue;
    }
    out.push({ measure: i, pass });
    if (f.repeatBackward && !afterJump) {
      const plays = done.get(i) ?? 1;
      if (plays < f.repeatBackward) {
        done.set(i, plays + 1);
        pass = plays + 1;
        i = sectionStart;
        arrivedByJump = true;
        continue;
      }
      done.delete(i);
      pass = 1;
      sectionStart = i + 1;
    } else if (f.ending && !flow[i + 1]?.ending) {
      pass = 1;
      sectionStart = i + 1;
    }
    // navigation (evaluated after any repeat of this measure has been completed)
    if (afterJump && f.fine) break;
    if (afterJump && f.toCoda) {
      const coda = flow.findIndex((x, j) => j > i && x?.codaStart);
      if (coda >= 0) {
        i = coda;
        pass = 1;
        sectionStart = coda;
        arrivedByJump = true;
        continue;
      }
    }
    if ((f.daCapo || f.dalSegno) && !usedJumps.has(i)) {
      usedJumps.add(i);
      let target = 0;
      if (f.dalSegno) {
        target = -1;
        for (let j = i; j >= 0; j--) if (flow[j]?.segno) { target = j; break; }
        if (target < 0) target = Math.max(0, flow.findIndex((x) => x?.segno));
      }
      afterJump = true;
      i = target;
      pass = 1;
      sectionStart = target;
      arrivedByJump = true;
      continue;
    }
    i++;
  }
  return out;
}

export function hasRepeats(flow: MeasureFlow[]): boolean {
  return flow.some((f) => f && (f.repeatBackward || f.ending || f.daCapo || f.dalSegno));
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
  if (!m.pass || m.pass === 1) return tr('Bar {bar}', { bar: m.number });
  if (m.pass === 2) return tr('Bar {bar} (2nd time)', { bar: m.number });
  if (m.pass === 3) return tr('Bar {bar} (3rd time)', { bar: m.number });
  return tr('Bar {bar} ({pass}th time)', { bar: m.number, pass: m.pass });
}
