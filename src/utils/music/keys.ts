import { buildChord, type Chord } from './chords';
import { scaleNotes } from './scales';
import { tr, trn } from '@/i18n';

export type Mode = 'major' | 'minor';

export interface KeyInfo {
  /** position on the circle, 0 = 12 o'clock (C / Am), clockwise by fifths */
  index: number;
  major: string;
  minor: string;
  /** enharmonic alternative spelling for the major key (e.g. Gb for F#) */
  majorAlt?: string;
  minorAlt?: string;
  /** positive = sharps, negative = flats */
  accidentals: number;
}

export const CIRCLE: KeyInfo[] = [
  { index: 0, major: 'C', minor: 'A', accidentals: 0 },
  { index: 1, major: 'G', minor: 'E', accidentals: 1 },
  { index: 2, major: 'D', minor: 'B', accidentals: 2 },
  { index: 3, major: 'A', minor: 'F#', accidentals: 3 },
  { index: 4, major: 'E', minor: 'C#', accidentals: 4 },
  { index: 5, major: 'B', minor: 'G#', majorAlt: 'Cb', minorAlt: 'Ab', accidentals: 5 },
  { index: 6, major: 'F#', minor: 'D#', majorAlt: 'Gb', minorAlt: 'Eb', accidentals: 6 },
  { index: 7, major: 'Db', minor: 'Bb', majorAlt: 'C#', minorAlt: 'A#', accidentals: -5 },
  { index: 8, major: 'Ab', minor: 'F', accidentals: -4 },
  { index: 9, major: 'Eb', minor: 'C', accidentals: -3 },
  { index: 10, major: 'Bb', minor: 'G', accidentals: -2 },
  { index: 11, major: 'F', minor: 'D', accidentals: -1 },
];

const SHARP_ORDER = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'];
const FLAT_ORDER = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'];

export function keySignatureNotes(accidentals: number): string[] {
  return accidentals >= 0 ? SHARP_ORDER.slice(0, accidentals) : FLAT_ORDER.slice(0, -accidentals);
}

export function describeKeySignature(accidentals: number): string {
  if (accidentals === 0) return tr('No sharps or flats');
  const n = Math.abs(accidentals);
  return accidentals > 0 ? trn('{n} sharp', '{n} sharps', n) : trn('{n} flat', '{n} flats', n);
}

/** "B♭ major": pass the tonic the way it should be printed. */
export function keyName(tonic: string, mode: Mode): string {
  return mode === 'major' ? tr('{key} major', { key: tonic }) : tr('{key} minor', { key: tonic });
}

export interface DiatonicChord {
  degree: number;
  roman: string;
  chord: Chord;
  function: 'Tonic' | 'Subdominant' | 'Dominant';
}

const MAJOR_TRIADS = ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
const MAJOR_ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
const MAJOR_SEVENTHS = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
const MAJOR_ROMANS_7 = ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'];
const MINOR_TRIADS = ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'];
const MINOR_ROMANS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];
const MINOR_SEVENTHS = ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'];
const MINOR_ROMANS_7 = ['i7', 'iiø7', 'IIImaj7', 'iv7', 'v7', 'VImaj7', 'VII7'];
const FUNCTIONS: DiatonicChord['function'][] = ['Tonic', 'Subdominant', 'Tonic', 'Subdominant', 'Dominant', 'Tonic', 'Dominant'];

export function diatonicChords(tonic: string, mode: Mode, sevenths = false): DiatonicChord[] {
  const notes = scaleNotes(tonic, mode === 'major' ? 'major' : 'natural-minor');
  const types = mode === 'major' ? (sevenths ? MAJOR_SEVENTHS : MAJOR_TRIADS) : sevenths ? MINOR_SEVENTHS : MINOR_TRIADS;
  const romans = mode === 'major' ? (sevenths ? MAJOR_ROMANS_7 : MAJOR_ROMANS) : sevenths ? MINOR_ROMANS_7 : MINOR_ROMANS;
  return notes.map((n, i) => ({ degree: i + 1, roman: romans[i], chord: buildChord(n, types[i]), function: FUNCTIONS[i] }));
}

export function keyByIndex(i: number): KeyInfo {
  return CIRCLE[((i % 12) + 12) % 12];
}

export function findKey(tonic: string, mode: Mode): KeyInfo | undefined {
  return CIRCLE.find((k) => (mode === 'major' ? k.major === tonic || k.majorAlt === tonic : k.minor === tonic || k.minorAlt === tonic));
}

/** Keys commonly offered in pickers (each spelled the conventional way). */
export const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
export const MINOR_KEYS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D'];
