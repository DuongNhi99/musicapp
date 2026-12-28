import { LETTERS, LETTER_PC, mod, parseSpelled, spelledToString, type SpelledNote } from './notes';
import { tr } from '@/i18n';

export interface Interval {
  /** short name e.g. "m3", "P5", "M9" */
  id: string;
  name: string;
  semitones: number;
  /** number of letter steps (0 = unison, 2 = third, 4 = fifth …) */
  steps: number;
  /** degree label relative to a major scale, e.g. "b3", "#11" */
  degree: string;
}

const RAW: [string, string, number, number, string][] = [
  ['P1', 'Unison', 0, 0, '1'],
  ['m2', 'Minor 2nd', 1, 1, 'b2'],
  ['M2', 'Major 2nd', 2, 1, '2'],
  ['A2', 'Augmented 2nd', 3, 1, '#2'],
  ['m3', 'Minor 3rd', 3, 2, 'b3'],
  ['M3', 'Major 3rd', 4, 2, '3'],
  ['P4', 'Perfect 4th', 5, 3, '4'],
  ['A4', 'Augmented 4th', 6, 3, '#4'],
  ['d5', 'Diminished 5th', 6, 4, 'b5'],
  ['P5', 'Perfect 5th', 7, 4, '5'],
  ['A5', 'Augmented 5th', 8, 4, '#5'],
  ['m6', 'Minor 6th', 8, 5, 'b6'],
  ['M6', 'Major 6th', 9, 5, '6'],
  ['d7', 'Diminished 7th', 9, 6, 'bb7'],
  ['m7', 'Minor 7th', 10, 6, 'b7'],
  ['M7', 'Major 7th', 11, 6, '7'],
  ['P8', 'Octave', 12, 7, '8'],
  ['m9', 'Minor 9th', 13, 8, 'b9'],
  ['M9', 'Major 9th', 14, 8, '9'],
  ['A9', 'Augmented 9th', 15, 8, '#9'],
  ['P11', 'Perfect 11th', 17, 10, '11'],
  ['A11', 'Augmented 11th', 18, 10, '#11'],
  ['m13', 'Minor 13th', 20, 12, 'b13'],
  ['M13', 'Major 13th', 21, 12, '13'],
];

export const INTERVALS: Record<string, Interval> = Object.fromEntries(
  RAW.map(([id, name, semitones, steps, degree]) => [id, { id, name: tr(name), semitones, steps, degree }]),
);

/** Simple intervals used for ear training (ascending, within an octave). */
export const SIMPLE_INTERVAL_IDS = ['m2', 'M2', 'm3', 'M3', 'P4', 'A4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'] as const;

export function getInterval(id: string): Interval {
  const i = INTERVALS[id];
  if (!i) throw new Error(`Unknown interval ${id}`);
  return i;
}

/** Transpose a spelled note by an interval, keeping correct letter spelling. */
export function transposeSpelled(note: SpelledNote, intervalId: string): SpelledNote {
  const iv = getInterval(intervalId);
  const startIdx = LETTERS.indexOf(note.letter);
  const letter = LETTERS[mod(startIdx + iv.steps, 7)];
  const startPc = LETTER_PC[note.letter] + note.acc;
  const targetPc = startPc + iv.semitones;
  let acc = mod(targetPc - LETTER_PC[letter], 12);
  if (acc > 6) acc -= 12;
  return { letter, acc };
}

/** Transpose a note name ("Eb") by an interval id → spelled name ("Gb"). */
export function transposeName(name: string, intervalId: string): string {
  const s = parseSpelled(name);
  if (!s) throw new Error(`Invalid note ${name}`);
  return spelledToString(transposeSpelled(s, intervalId));
}

/** Name of the simple interval for a semitone distance (prefers common spellings). */
export function intervalNameForSemitones(semitones: number): string {
  const s = mod(semitones, 12);
  const map = ['Unison/Octave', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th'];
  return tr(semitones !== 0 && s === 0 ? 'Octave' : map[s]);
}
