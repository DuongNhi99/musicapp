import { findKey, keySignatureNotes } from './keys';
import { LETTERS, nameToMidi, parseSpelled, pitchClass, pitchClassOfMidi, type Letter } from './notes';
import { scaleNotes } from './scales';

/**
 * Lyre harps are diatonic: one string per scale note and no way to fret a
 * sharp. Every size ships tuned to C major; other keys are reached by retuning
 * all strings of a letter by a half step (F → F♯ for G major, and so on).
 */
export type LyreSize = '7' | '10' | '16' | '19' | '21' | '24';

export interface LyreModel {
  size: LyreSize;
  /** lowest and highest string in the factory C tuning */
  low: string;
  high: string;
}

/** Common factory ranges (retailer specs and tuning charts); individual makers may differ. */
export const LYRE_MODELS: LyreModel[] = [
  { size: '7', low: 'C4', high: 'B4' },
  { size: '10', low: 'A3', high: 'C5' },
  { size: '16', low: 'G3', high: 'A5' },
  { size: '19', low: 'F3', high: 'C6' },
  { size: '21', low: 'F3', high: 'E6' },
  { size: '24', low: 'D3', high: 'F6' },
];

/** Keys within three retuned letters of C — further away strains strings and is rarely used. */
export const LYRE_KEYS = ['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb'] as const;
export type LyreKey = (typeof LYRE_KEYS)[number];

export interface LyreString {
  midi: number;
  /** spelled for the tuned key, with octave (e.g. "F#4") */
  name: string;
}

export function isLyreSize(v: unknown): v is LyreSize {
  return LYRE_MODELS.some((m) => m.size === v);
}

export function isLyreKey(v: unknown): v is LyreKey {
  return (LYRE_KEYS as readonly unknown[]).includes(v);
}

/** Strings from lowest to highest for a size tuned to a major key. */
export function lyreStrings(size: LyreSize, key: LyreKey = 'C'): LyreString[] {
  const model = LYRE_MODELS.find((m) => m.size === size)!;
  const spelling = new Map<Letter, string>(scaleNotes(key, 'major').map((n) => [parseSpelled(n)!.letter, n]));
  const high = nameToMidi(model.high);
  const out: LyreString[] = [];
  let octave = Number(model.low.slice(1));
  let i = LETTERS.indexOf(model.low[0] as Letter);
  while (nameToMidi(`${LETTERS[i]}${octave}`) <= high) {
    const name = `${spelling.get(LETTERS[i])}${octave}`;
    out.push({ midi: nameToMidi(name), name });
    i++;
    if (i === LETTERS.length) {
      i = 0;
      octave++;
    }
  }
  return out;
}

/** Notes that differ from the factory C tuning, e.g. D major → ["F#", "C#"]. */
export function lyreRetuning(key: LyreKey): string[] {
  return keySignatureNotes(findKey(key, 'major')!.accidentals);
}

/**
 * Strings (as MIDI notes, low → high) for a rolled chord: up from the lowest
 * root when the whole chord fits above it, otherwise the lowest inversion.
 */
export function lyreChord(strings: readonly LyreString[], chordNotes: readonly string[], maxNotes = 4): number[] {
  const pcs = new Set(chordNotes.map(pitchClass));
  const tones = strings.map((s) => s.midi).filter((m) => pcs.has(pitchClassOfMidi(m)));
  const complete = (notes: number[]) => new Set(notes.map(pitchClassOfMidi)).size === pcs.size;
  const rootAt = tones.findIndex((m) => pitchClassOfMidi(m) === pitchClass(chordNotes[0]));
  const fromRoot = rootAt < 0 ? [] : tones.slice(rootAt, rootAt + maxNotes);
  if (complete(fromRoot)) return fromRoot;
  const inversion = tones.slice(0, maxNotes);
  return complete(inversion) ? inversion : [];
}

export interface LyreFit {
  key: LyreKey;
  transpose: number;
  /** how many of the notes land on a string */
  playable: number;
  total: number;
}

export function countPlayable(midis: readonly number[], strings: readonly LyreString[], transpose = 0): number {
  const have = new Set(strings.map((s) => s.midi));
  return midis.filter((m) => have.has(m + transpose)).length;
}

/**
 * Best tuning + transposition for a piece: most notes on strings first, then
 * the fewest letters to retune, then the smallest transposition.
 */
export function fitToLyre(midis: readonly number[], size: LyreSize, maxTranspose = 12): LyreFit {
  let best: LyreFit | null = null;
  let bestCost: [number, number, number] = [0, 0, 0];
  for (const key of LYRE_KEYS) {
    const strings = lyreStrings(size, key);
    const retuned = lyreRetuning(key).length;
    for (let transpose = -maxTranspose; transpose <= maxTranspose; transpose++) {
      const playable = countPlayable(midis, strings, transpose);
      const cost: [number, number, number] = [-playable, retuned, Math.abs(transpose)];
      const d = cost[0] - bestCost[0] || cost[1] - bestCost[1] || cost[2] - bestCost[2];
      if (!best || d < 0) {
        best = { key, transpose, playable, total: midis.length };
        bestCost = cost;
      }
    }
  }
  return best!;
}
