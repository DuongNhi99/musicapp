import { tr } from '@/i18n';

/**
 * Strumming and picking patterns. Each step is an eighth note (or a 6/8 eighth)
 * unless `stepsPerBeat` says otherwise.
 *   'D' = down strum, 'U' = up strum, 'd'/'u' = lighter ghost strum,
 *   '-' = rest (let ring), 'X' = muted chuck,
 *   numbers = pick that string role (see `pickRoles`): 'B' bass, 'B2' alternate bass, '1'..'4' treble strings (1 = highest).
 */
export interface StrumPattern {
  id: string;
  name: string;
  kind: 'strum' | 'pick';
  beatsPerBar: number;
  stepsPerBeat: number;
  steps: string[];
  description: string;
}

export const STRUM_PATTERNS: StrumPattern[] = [
  { id: 'quarters', name: tr('Quarter-note downs'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 2, steps: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], description: tr('Four steady downstrums — the first pattern everyone learns.') },
  { id: 'eighths', name: tr('Down-up eighths'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 2, steps: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'], description: tr('Constant down-up motion; keep the hand moving.') },
  { id: 'folk', name: tr('Folk / Pop (D DU UDU)'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 2, steps: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], description: tr('The classic “old faithful” pattern. Miss the strum on beat 3.') },
  { id: 'rock', name: tr('Rock eighths with accents'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 2, steps: ['D', 'd', 'D', 'd', 'D', 'd', 'D', 'd'], description: tr('All downstrums, accent on the beat.') },
  { id: 'reggae', name: tr('Reggae offbeat'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 2, steps: ['-', 'X', '-', 'U', '-', 'X', '-', 'U'], description: tr('Short chops on the “and” of each beat.') },
  { id: 'funk', name: tr('Funk sixteenths'), kind: 'strum', beatsPerBar: 4, stepsPerBeat: 4, steps: ['D', 'x', 'u', 'x', 'X', 'x', 'U', 'd', '-', 'u', 'D', 'x', 'X', 'x', 'U', 'x'], description: tr('Muted 16th scratches with accented hits.') },
  { id: 'waltz', name: tr('Waltz 3/4 (D DU DU)'), kind: 'strum', beatsPerBar: 3, stepsPerBeat: 2, steps: ['D', '-', 'D', 'U', 'D', 'U'], description: tr('Strong first beat, lighter second and third.') },
  { id: 'six-eight', name: tr('6/8 ballad'), kind: 'strum', beatsPerBar: 2, stepsPerBeat: 3, steps: ['D', '-', 'U', 'D', 'U', 'd'], description: tr('Two big pulses per bar, each split in three.') },
  { id: 'travis', name: tr('Travis picking'), kind: 'pick', beatsPerBar: 4, stepsPerBeat: 2, steps: ['B', '2', 'B2', '1', 'B', '2', 'B2', '1'], description: tr('Alternating thumb bass with fingers on the treble strings.') },
  { id: 'arp-up', name: tr('Arpeggio up/down'), kind: 'pick', beatsPerBar: 4, stepsPerBeat: 2, steps: ['B', '3', '2', '1', '2', '3', '2', '3'], description: tr('Bass note then roll through the treble strings.') },
  { id: 'arp-34', name: tr('3/4 arpeggio'), kind: 'pick', beatsPerBar: 3, stepsPerBeat: 2, steps: ['B', '3', '2', '1', '2', '3'], description: tr('Gentle waltz-time fingerpicking.') },
];

export interface StringNote {
  stringIndex: number;
  midi: number;
}

/**
 * Resolve a pick step to string notes for a voicing (array ordered low→high,
 * only sounding strings).
 */
export function pickRole(step: string, notes: StringNote[]): StringNote[] {
  if (!notes.length) return [];
  const bass = notes[0];
  const altBass = notes[1] ?? notes[0];
  const treble = notes.slice(-4).reverse(); // 1 = highest
  switch (step) {
    case 'B':
      return [bass];
    case 'B2':
      return [altBass];
    case '1':
    case '2':
    case '3':
    case '4':
      return treble[Number(step) - 1] ? [treble[Number(step) - 1]] : [];
    default:
      return [];
  }
}
