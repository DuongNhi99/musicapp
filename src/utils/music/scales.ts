import { getInterval, transposeName } from './intervals';
import { nameToMidi } from './notes';
import { tr } from '@/i18n';

export interface ScaleType {
  id: string;
  name: string;
  intervals: string[];
  family: 'Major & Minor' | 'Pentatonic & Blues' | 'Modes';
  mood: string;
  description: string;
}

export const SCALE_TYPES: ScaleType[] = [
  { id: 'major', name: tr('Major (Ionian)'), intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'], family: 'Major & Minor', mood: tr('Bright, happy, resolved'), description: tr('The reference scale of Western music. Pattern W W H W W W H.') },
  { id: 'natural-minor', name: tr('Natural Minor (Aeolian)'), intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'], family: 'Major & Minor', mood: tr('Sad, reflective'), description: tr('Relative minor of the major scale, starting on its 6th degree.') },
  { id: 'harmonic-minor', name: tr('Harmonic Minor'), intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'], family: 'Major & Minor', mood: tr('Exotic, dramatic'), description: tr('Natural minor with a raised 7th, creating a leading tone and a major V chord.') },
  { id: 'melodic-minor', name: tr('Melodic Minor (ascending)'), intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'M7'], family: 'Major & Minor', mood: tr('Smooth, jazzy'), description: tr('Raised 6th and 7th ascending. In classical practice it descends as natural minor; jazz uses this form both ways.') },
  { id: 'major-pentatonic', name: tr('Major Pentatonic'), intervals: ['P1', 'M2', 'M3', 'P5', 'M6'], family: 'Pentatonic & Blues', mood: tr('Open, folk, country'), description: tr('Five notes, no half steps — hard to play a wrong note.') },
  { id: 'minor-pentatonic', name: tr('Minor Pentatonic'), intervals: ['P1', 'm3', 'P4', 'P5', 'm7'], family: 'Pentatonic & Blues', mood: tr('Bluesy, rock'), description: tr('The first scale most guitarists learn for soloing.') },
  { id: 'blues', name: tr('Blues'), intervals: ['P1', 'm3', 'P4', 'd5', 'P5', 'm7'], family: 'Pentatonic & Blues', mood: tr('Gritty, expressive'), description: tr('Minor pentatonic plus the ♭5 “blue note”.') },
  { id: 'dorian', name: tr('Dorian'), intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'm7'], family: 'Modes', mood: tr('Minor but hopeful'), description: tr('Minor scale with a natural 6th. Funk, jazz, Celtic.') },
  { id: 'phrygian', name: tr('Phrygian'), intervals: ['P1', 'm2', 'm3', 'P4', 'P5', 'm6', 'm7'], family: 'Modes', mood: tr('Dark, Spanish, metal'), description: tr('Minor scale with a flat 2nd.') },
  { id: 'lydian', name: tr('Lydian'), intervals: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'M7'], family: 'Modes', mood: tr('Dreamy, floating'), description: tr('Major scale with a raised 4th. Film-score favourite.') },
  { id: 'mixolydian', name: tr('Mixolydian'), intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7'], family: 'Modes', mood: tr('Bluesy major, rock'), description: tr('Major scale with a flat 7th — the sound of dominant chords.') },
  { id: 'locrian', name: tr('Locrian'), intervals: ['P1', 'm2', 'm3', 'P4', 'd5', 'm6', 'm7'], family: 'Modes', mood: tr('Unstable, tense'), description: tr('Diminished 5th makes the tonic chord diminished. Rarely used as a home key.') },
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
