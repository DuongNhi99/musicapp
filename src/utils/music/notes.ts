/**
 * Core pitch utilities. MIDI numbers are the canonical pitch representation
 * (C4 = 60, A4 = 69). Spelled notes (letter + accidental) are used wherever the
 * correct enharmonic spelling matters (scales, chords, key signatures).
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export type Letter = (typeof LETTERS)[number];
/** Pitch class of each natural letter. */
export const LETTER_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
/** Conventional root spellings for chord/scale pickers. */
export const COMMON_ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const DEFAULT_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export interface SpelledNote {
  letter: Letter;
  /** -2 = double flat … +2 = double sharp */
  acc: number;
}

export const mod = (n: number, m: number) => ((n % m) + m) % m;

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4);
}

export function pitchClassOfMidi(midi: number): number {
  return mod(Math.round(midi), 12);
}

export function octaveOfMidi(midi: number): number {
  return Math.floor(Math.round(midi) / 12) - 1;
}

/** e.g. 61 -> "C#4" (or "Db4" with preferFlats) */
export function midiToName(midi: number, preferFlats = false, withOctave = true): string {
  const m = Math.round(midi);
  const name = (preferFlats ? FLAT_NAMES : SHARP_NAMES)[pitchClassOfMidi(m)];
  return withOctave ? `${name}${octaveOfMidi(m)}` : name;
}

const NOTE_RE = /^([A-Ga-g])(##|bb|#|b|x|♯|♭)?(-?\d+)?$/;

export function parseSpelled(name: string): SpelledNote | null {
  const m = NOTE_RE.exec(name.trim());
  if (!m) return null;
  const letter = m[1].toUpperCase() as Letter;
  const accStr = m[2] ?? '';
  const acc =
    accStr === '#' || accStr === '♯' ? 1 : accStr === '##' || accStr === 'x' ? 2 : accStr === 'b' || accStr === '♭' ? -1 : accStr === 'bb' ? -2 : 0;
  return { letter, acc };
}

/** Pitch class 0-11 for a note name like "Eb", "F#", "Cb". */
export function pitchClass(name: string): number {
  const s = parseSpelled(name);
  if (!s) throw new Error(`Invalid note name: ${name}`);
  return mod(LETTER_PC[s.letter] + s.acc, 12);
}

/** "C#4" -> 61. Octave follows scientific pitch notation (Cb4 = B3 = 59). */
export function nameToMidi(name: string): number {
  const m = NOTE_RE.exec(name.trim());
  if (!m || m[3] === undefined) throw new Error(`Note needs an octave: ${name}`);
  const s = parseSpelled(m[1] + (m[2] ?? ''))!;
  return (parseInt(m[3], 10) + 1) * 12 + LETTER_PC[s.letter] + s.acc;
}

export function spelledToString(n: SpelledNote): string {
  const acc = n.acc > 0 ? '#'.repeat(n.acc) : 'b'.repeat(-n.acc);
  return n.letter + acc;
}

export function spelledPc(n: SpelledNote): number {
  return mod(LETTER_PC[n.letter] + n.acc, 12);
}

/** Replace ASCII accidentals with musical glyphs for display. */
export function pretty(name: string): string {
  return name.replace(/#/g, '♯').replace(/([A-G])(b{1,2})(?![a-z])/g, (_m, l: string, bs: string) => l + '♭'.repeat(bs.length)).replace(/([A-G])(b{1,2})(?=m|d|a|s)/g, (_m, l: string, bs: string) => l + '♭'.repeat(bs.length));
}

export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(pitchClassOfMidi(midi));
}

/** Cents between a frequency and the nearest (or given) target midi note. */
export function centsOff(freq: number, targetMidi: number, a4 = 440): number {
  return 1200 * Math.log2(freq / midiToFreq(targetMidi, a4));
}

/** Toggle preference: for a pitch class, use flat spelling when the key context is flat. */
export function nameForPc(pc: number, preferFlats = false): string {
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod(pc, 12)];
}

export function preferFlatsForRoot(root: string): boolean {
  return /b/.test(root.slice(1)) || root === 'F';
}
