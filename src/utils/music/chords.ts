import { getInterval, transposeName } from './intervals';
import { mod, nameToMidi, parseSpelled, pitchClass, pitchClassOfMidi, SHARP_NAMES, FLAT_NAMES } from './notes';
import { tr } from '@/i18n';

export type ChordCategory = 'Triad' | 'Seventh' | 'Sixth' | 'Extended' | 'Suspended' | 'Power' | 'Added';

export interface ChordType {
  id: string;
  /** suffix appended to the root, e.g. "m7" */
  suffix: string;
  name: string;
  intervals: string[];
  category: ChordCategory;
  aliases: string[];
  description: string;
}

export const CHORD_TYPES: ChordType[] = [
  { id: 'maj', suffix: '', name: tr('Major'), intervals: ['P1', 'M3', 'P5'], category: 'Triad', aliases: ['M', 'maj'], description: tr('Bright, stable sound. Built from a major 3rd and a perfect 5th.') },
  { id: 'min', suffix: 'm', name: tr('Minor'), intervals: ['P1', 'm3', 'P5'], category: 'Triad', aliases: ['min', '-'], description: tr('Darker, softer than major. Lowered 3rd.') },
  { id: 'dim', suffix: 'dim', name: tr('Diminished'), intervals: ['P1', 'm3', 'd5'], category: 'Triad', aliases: ['°', 'o'], description: tr('Tense and unstable: two stacked minor 3rds.') },
  { id: 'aug', suffix: 'aug', name: tr('Augmented'), intervals: ['P1', 'M3', 'A5'], category: 'Triad', aliases: ['+'], description: tr('Two stacked major 3rds; dreamy and unresolved.') },
  { id: 'sus2', suffix: 'sus2', name: tr('Suspended 2nd'), intervals: ['P1', 'M2', 'P5'], category: 'Suspended', aliases: [], description: tr('The 3rd is replaced by the 2nd — open and airy.') },
  { id: 'sus4', suffix: 'sus4', name: tr('Suspended 4th'), intervals: ['P1', 'P4', 'P5'], category: 'Suspended', aliases: ['sus'], description: tr('The 3rd is replaced by the 4th; wants to resolve to major.') },
  { id: '5', suffix: '5', name: tr('Power chord'), intervals: ['P1', 'P5'], category: 'Power', aliases: ['power'], description: tr('Root and 5th only — neither major nor minor. Rock staple.') },
  { id: '6', suffix: '6', name: tr('Major 6th##chord'), intervals: ['P1', 'M3', 'P5', 'M6'], category: 'Sixth', aliases: ['maj6'], description: tr('Major triad plus a major 6th; sweet, vintage colour.') },
  { id: 'm6', suffix: 'm6', name: tr('Minor 6th##chord'), intervals: ['P1', 'm3', 'P5', 'M6'], category: 'Sixth', aliases: ['min6'], description: tr('Minor triad with a major 6th; jazzy, mysterious.') },
  { id: '7', suffix: '7', name: tr('Dominant 7th'), intervals: ['P1', 'M3', 'P5', 'm7'], category: 'Seventh', aliases: ['dom7'], description: tr('Major triad + minor 7th. Strong pull to resolve (V7 → I). Blues foundation.') },
  { id: 'maj7', suffix: 'maj7', name: tr('Major 7th##chord'), intervals: ['P1', 'M3', 'P5', 'M7'], category: 'Seventh', aliases: ['M7', 'Δ7'], description: tr('Major triad + major 7th; lush and relaxed.') },
  { id: 'm7', suffix: 'm7', name: tr('Minor 7th##chord'), intervals: ['P1', 'm3', 'P5', 'm7'], category: 'Seventh', aliases: ['min7', '-7'], description: tr('Minor triad + minor 7th; smooth, the ii chord in jazz.') },
  { id: 'mMaj7', suffix: 'm(maj7)', name: tr('Minor-major 7th'), intervals: ['P1', 'm3', 'P5', 'M7'], category: 'Seventh', aliases: ['mM7'], description: tr('Minor triad with a major 7th; cinematic tension.') },
  { id: 'm7b5', suffix: 'm7b5', name: tr('Half-diminished 7th'), intervals: ['P1', 'm3', 'd5', 'm7'], category: 'Seventh', aliases: ['ø', 'ø7'], description: tr('Diminished triad + minor 7th; the ii chord in minor keys.') },
  { id: 'dim7', suffix: 'dim7', name: tr('Diminished 7th##chord'), intervals: ['P1', 'm3', 'd5', 'd7'], category: 'Seventh', aliases: ['°7', 'o7'], description: tr('Stack of minor 3rds; symmetrical and highly tense.') },
  { id: '7sus4', suffix: '7sus4', name: tr('Dominant 7th sus4'), intervals: ['P1', 'P4', 'P5', 'm7'], category: 'Suspended', aliases: [], description: tr('Dominant 7th with suspended 4th.') },
  { id: 'add9', suffix: 'add9', name: tr('Added 9th'), intervals: ['P1', 'M3', 'P5', 'M9'], category: 'Added', aliases: ['add2'], description: tr('Major triad plus the 9th, no 7th; shimmering pop sound.') },
  { id: 'madd9', suffix: 'm(add9)', name: tr('Minor added 9th'), intervals: ['P1', 'm3', 'P5', 'M9'], category: 'Added', aliases: ['madd9'], description: tr('Minor triad plus the 9th; emotive and open.') },
  { id: '9', suffix: '9', name: tr('Dominant 9th'), intervals: ['P1', 'M3', 'P5', 'm7', 'M9'], category: 'Extended', aliases: ['dom9'], description: tr('Dominant 7th plus the 9th; funk and blues favourite.') },
  { id: 'maj9', suffix: 'maj9', name: tr('Major 9th##chord'), intervals: ['P1', 'M3', 'P5', 'M7', 'M9'], category: 'Extended', aliases: ['M9'], description: tr('Major 7th plus the 9th; sophisticated, warm.') },
  { id: 'm9', suffix: 'm9', name: tr('Minor 9th##chord'), intervals: ['P1', 'm3', 'P5', 'm7', 'M9'], category: 'Extended', aliases: ['min9'], description: tr('Minor 7th plus the 9th; neo-soul staple.') },
];

export const CHORD_TYPE_BY_ID: Record<string, ChordType> = Object.fromEntries(CHORD_TYPES.map((c) => [c.id, c]));

export interface Chord {
  root: string;
  type: ChordType;
  /** optional slash bass note, e.g. "E" in C/E */
  bass?: string;
  symbol: string;
  notes: string[];
}

export function buildChord(root: string, typeId: string, bass?: string): Chord {
  const type = CHORD_TYPE_BY_ID[typeId];
  if (!type) throw new Error(`Unknown chord type ${typeId}`);
  const notes = type.intervals.map((iv) => transposeName(root, iv));
  const symbol = `${root}${type.suffix}${bass ? `/${bass}` : ''}`;
  return { root, type, bass, symbol, notes };
}

const SYMBOL_RE = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/;

/** Parse "F#m7", "Bb", "C/E", "Dsus4" → Chord. Returns null if unknown. */
export function parseChordSymbol(symbol: string): Chord | null {
  const m = SYMBOL_RE.exec(symbol.trim());
  if (!m) return null;
  const [, root, suffix, bass] = m;
  const type = CHORD_TYPES.find((t) => t.suffix === suffix) ?? CHORD_TYPES.find((t) => t.aliases.includes(suffix));
  if (!type) return null;
  return buildChord(root, type.id, bass);
}

/**
 * MIDI voicing for keyboard playback: root position starting near `baseOctave`,
 * with an optional slash bass an octave below.
 */
export function chordMidiNotes(chord: Chord, baseOctave = 3): number[] {
  const rootMidi = nameToMidi(`${chord.root}${baseOctave}`);
  const out = chord.type.intervals.map((iv) => rootMidi + getInterval(iv).semitones);
  if (chord.bass) {
    let b = nameToMidi(`${chord.bass}${baseOctave - 1}`);
    if (b >= rootMidi) b -= 12;
    out.unshift(b);
  }
  return out;
}

export function chordPitchClasses(chord: Chord): number[] {
  const pcs = chord.notes.map(pitchClass);
  if (chord.bass) pcs.push(pitchClass(chord.bass));
  return [...new Set(pcs)];
}

/**
 * Identify a chord from sounding MIDI notes. Tries every pitch class as root and
 * matches exact pitch-class sets. If the lowest note isn't the root, returns a
 * slash chord. Returns null when nothing matches.
 */
export function detectChord(midiNotes: number[], preferFlats = false): string | null {
  if (midiNotes.length < 2) return null;
  const sorted = [...midiNotes].sort((a, b) => a - b);
  const bassPc = pitchClassOfMidi(sorted[0]);
  const pcs = [...new Set(sorted.map(pitchClassOfMidi))];
  if (pcs.length < 2) return null;
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES;
  const candidates: { root: number; type: ChordType }[] = [];
  for (const root of pcs) {
    const rel = new Set(pcs.map((p) => mod(p - root, 12)));
    for (const type of CHORD_TYPES) {
      const typeSet = new Set(type.intervals.map((iv) => mod(getInterval(iv).semitones, 12)));
      if (typeSet.size === rel.size && [...typeSet].every((x) => rel.has(x))) candidates.push({ root, type });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => Number(b.root === bassPc) - Number(a.root === bassPc) || a.type.intervals.length - b.type.intervals.length);
  const best = candidates[0];
  const name = `${names[best.root]}${best.type.suffix}`;
  return best.root === bassPc ? name : `${name}/${names[bassPc]}`;
}

/** Library entries for slash chords commonly used in pop/folk. */
export const COMMON_SLASH_CHORDS: { root: string; type: string; bass: string }[] = [
  { root: 'C', type: 'maj', bass: 'E' },
  { root: 'C', type: 'maj', bass: 'G' },
  { root: 'D', type: 'maj', bass: 'F#' },
  { root: 'G', type: 'maj', bass: 'B' },
  { root: 'F', type: 'maj', bass: 'A' },
  { root: 'F', type: 'maj', bass: 'C' },
  { root: 'A', type: 'min', bass: 'G' },
  { root: 'E', type: 'min', bass: 'D' },
  { root: 'A', type: 'maj', bass: 'C#' },
  { root: 'D', type: 'maj', bass: 'A' },
];

export function isValidRoot(root: string) {
  return parseSpelled(root) !== null;
}
