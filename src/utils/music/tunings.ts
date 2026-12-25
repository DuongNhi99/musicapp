import { nameToMidi } from './notes';

export type FrettedInstrument = 'guitar' | 'bass' | 'bass5' | 'ukulele';
export type StringInstrument = FrettedInstrument | 'violin';

export interface Tuning {
  id: string;
  name: string;
  instrument: StringInstrument;
  /** Note names from lowest-pitched string (thickest) to highest. */
  notes: string[];
}

export const TUNINGS: Tuning[] = [
  { id: 'guitar-standard', name: 'Standard (E A D G B E)', instrument: 'guitar', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'guitar-drop-d', name: 'Drop D (D A D G B E)', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'guitar-half-down', name: 'Half-step down (E♭ A♭ D♭ G♭ B♭ E♭)', instrument: 'guitar', notes: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'] },
  { id: 'guitar-open-g', name: 'Open G (D G D G B D)', instrument: 'guitar', notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
  { id: 'guitar-open-d', name: 'Open D (D A D F♯ A D)', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'] },
  { id: 'guitar-dadgad', name: 'DADGAD', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { id: 'bass-standard', name: 'Standard 4-string (E A D G)', instrument: 'bass', notes: ['E1', 'A1', 'D2', 'G2'] },
  { id: 'bass-drop-d', name: 'Drop D (D A D G)', instrument: 'bass', notes: ['D1', 'A1', 'D2', 'G2'] },
  { id: 'bass-half-down', name: 'Half-step down (E♭ A♭ D♭ G♭)', instrument: 'bass', notes: ['Eb1', 'Ab1', 'Db2', 'Gb2'] },
  { id: 'bass5-standard', name: 'Standard 5-string (B E A D G)', instrument: 'bass5', notes: ['B0', 'E1', 'A1', 'D2', 'G2'] },
  { id: 'ukulele-standard', name: 'Standard re-entrant (G C E A)', instrument: 'ukulele', notes: ['G4', 'C4', 'E4', 'A4'] },
  { id: 'ukulele-low-g', name: 'Low G (G C E A)', instrument: 'ukulele', notes: ['G3', 'C4', 'E4', 'A4'] },
  { id: 'ukulele-baritone', name: 'Baritone (D G B E)', instrument: 'ukulele', notes: ['D3', 'G3', 'B3', 'E4'] },
  { id: 'ukulele-d', name: 'D tuning (A D F♯ B)', instrument: 'ukulele', notes: ['A4', 'D4', 'F#4', 'B4'] },
  { id: 'violin-standard', name: 'Standard (G D A E)', instrument: 'violin', notes: ['G3', 'D4', 'A4', 'E5'] },
  { id: 'violin-aeae', name: 'Cross A (A E A E)', instrument: 'violin', notes: ['A3', 'E4', 'A4', 'E5'] },
  { id: 'violin-adae', name: 'High bass (A D A E)', instrument: 'violin', notes: ['A3', 'D4', 'A4', 'E5'] },
];

export const TUNING_BY_ID: Record<string, Tuning> = Object.fromEntries(TUNINGS.map((t) => [t.id, t]));

export function tuningsFor(instrument: StringInstrument): Tuning[] {
  return TUNINGS.filter((t) => t.instrument === instrument);
}

export function tuningMidi(t: Tuning): number[] {
  return t.notes.map(nameToMidi);
}
