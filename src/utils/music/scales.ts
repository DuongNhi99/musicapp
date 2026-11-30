import { getInterval, transposeName } from './intervals';
import { nameToMidi } from './notes';

export interface ScaleType {
  id: string;
  name: string;
  intervals: string[];
  family: 'Major & Minor' | 'Pentatonic & Blues' | 'Modes';
  mood: string;
  description: string;
}

export const SCALE_TYPES: ScaleType[] = [
  { id: 'major', name: 'Major (Ionian)', intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'], family: 'Major & Minor', mood: 'Bright, happy, resolved', description: 'The reference scale of Western music. Pattern W W H W W W H.' },
  { id: 'natural-minor', name: 'Natural Minor (Aeolian)', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'], family: 'Major & Minor', mood: 'Sad, reflective', description: 'Relative minor of the major scale, starting on its 6th degree.' },
  { id: 'harmonic-minor', name: 'Harmonic Minor', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'], family: 'Major & Minor', mood: 'Exotic, dramatic', description: 'Natural minor with a raised 7th, creating a leading tone and a major V chord.' },
  { id: 'melodic-minor', name: 'Melodic Minor (ascending)', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'M7'], family: 'Major & Minor', mood: 'Smooth, jazzy', description: 'Raised 6th and 7th ascending. In classical practice it descends as natural minor; jazz uses this form both ways.' },
  { id: 'major-pentatonic', name: 'Major Pentatonic', intervals: ['P1', 'M2', 'M3', 'P5', 'M6'], family: 'Pentatonic & Blues', mood: 'Open, folk, country', description: 'Five notes, no half steps — hard to play a wrong note.' },
  { id: 'minor-pentatonic', name: 'Minor Pentatonic', intervals: ['P1', 'm3', 'P4', 'P5', 'm7'], family: 'Pentatonic & Blues', mood: 'Bluesy, rock', description: 'The first scale most guitarists learn for soloing.' },
  { id: 'blues', name: 'Blues', intervals: ['P1', 'm3', 'P4', 'd5', 'P5', 'm7'], family: 'Pentatonic & Blues', mood: 'Gritty, expressive', description: 'Minor pentatonic plus the ♭5 “blue note”.' },
  { id: 'dorian', name: 'Dorian', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'm7'], family: 'Modes', mood: 'Minor but hopeful', description: 'Minor scale with a natural 6th. Funk, jazz, Celtic.' },
  { id: 'phrygian', name: 'Phrygian', intervals: ['P1', 'm2', 'm3', 'P4', 'P5', 'm6', 'm7'], family: 'Modes', mood: 'Dark, Spanish, metal', description: 'Minor scale with a flat 2nd.' },
  { id: 'lydian', name: 'Lydian', intervals: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'M7'], family: 'Modes', mood: 'Dreamy, floating', description: 'Major scale with a raised 4th. Film-score favourite.' },
  { id: 'mixolydian', name: 'Mixolydian', intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7'], family: 'Modes', mood: 'Bluesy major, rock', description: 'Major scale with a flat 7th — the sound of dominant chords.' },
  { id: 'locrian', name: 'Locrian', intervals: ['P1', 'm2', 'm3', 'P4', 'd5', 'm6', 'm7'], family: 'Modes', mood: 'Unstable, tense', description: 'Diminished 5th makes the tonic chord diminished. Rarely used as a home key.' },
];

export const SCALE_BY_ID: Record<string, ScaleType> = Object.fromEntries(SCALE_TYPES.map((s) => [s.id, s]));

export function scaleNotes(root: string, scaleId: string): string[] {
  const s = SCALE_BY_ID[scaleId];
  if (!s) throw new Error(`Unknown scale ${scaleId}`);
  return s.intervals.map((iv) => transposeName(root, iv));
}

export function scaleSemitones(scaleId: string): number[] {
  return SCALE_BY_ID[scaleId].intervals.map((iv) => getInterval(iv).semitones);
}

/** Step pattern such as "W W H W W W H" (includes the step back to the octave). */
export function stepPattern(scaleId: string): string {
  const semis = [...scaleSemitones(scaleId), 12];
  const label = (d: number) => (d === 1 ? 'H' : d === 2 ? 'W' : d === 3 ? 'W+H' : `${d}`);
  return semis.slice(1).map((s, i) => label(s - semis[i])).join(' ');
}

export function degreeFormula(scaleId: string): string {
  return SCALE_BY_ID[scaleId].intervals.map((iv) => getInterval(iv).degree).join(' ');
}

/** Ascending + descending MIDI sequence for preview playback. */
export function scaleMidiSequence(root: string, scaleId: string, octave = 4, octaves = 1): number[] {
  const base = nameToMidi(`${root}${octave}`);
  const semis = scaleSemitones(scaleId);
  const up: number[] = [];
  for (let o = 0; o < octaves; o++) semis.forEach((s) => up.push(base + s + o * 12));
  up.push(base + 12 * octaves);
  return [...up, ...up.slice(0, -1).reverse()];
}
