import { nameToMidi } from './notes';
import { tr } from '@/i18n';

/**
 * Violin geography. The fingerboard has no frets: a note is a string plus a
 * distance above it, counted here in semitones (0 = open string).
 */
export const VIOLIN_STRINGS = ['G', 'D', 'A', 'E'] as const;
/** open strings, lowest first */
export const VIOLIN_OPEN = ['G3', 'D4', 'A4', 'E5'].map(nameToMidi);

/** Where the hand sits; `first` is the 1st finger's natural spot in semitones above the open string. */
export interface ViolinPosition {
  id: '1' | '3' | '5' | '7';
  label: string;
  first: number;
}

/** The odd positions are the ones usually taught and together cover the whole fingerboard. */
export const VIOLIN_POSITIONS: ViolinPosition[] = [
  { id: '1', label: tr('1st'), first: 2 },
  { id: '3', label: tr('3rd'), first: 5 },
  { id: '5', label: tr('5th'), first: 9 },
  { id: '7', label: tr('7th'), first: 12 },
];

/** A hand reaches from a low 1st finger to an extended 4th. */
const REACH_DOWN = 1;
const REACH_UP = 6;

/** every note the app's fingerboard has: open G to the top of 7th position on the E string */
export const VIOLIN_LOW = VIOLIN_OPEN[0];
export const VIOLIN_HIGH = VIOLIN_OPEN[3] + VIOLIN_POSITIONS[3].first + REACH_UP;

export interface ViolinPlace {
  /** 0 = G string … 3 = E string */
  string: number;
  /** semitones above the open string */
  offset: number;
}

export const placeKey = (string: number, offset: number) => `${string}:${offset}`;

export const placeMidi = (p: ViolinPlace) => VIOLIN_OPEN[p.string] + p.offset;

/** Offsets under the hand in a position, open string first. */
export function positionOffsets(pos: ViolinPosition): number[] {
  const out = [0];
  for (let o = pos.first - REACH_DOWN; o <= pos.first + REACH_UP; o++) out.push(o);
  return out;
}

export interface Fingering {
  finger: 0 | 1 | 2 | 3 | 4;
  /** short label for the fingerboard: 0, L1, 1, L2, H2, 3, H3, 4, 4+ */
  label: string;
  name: string;
}

const FINGERS: Fingering[] = [
  { finger: 1, label: 'L1', name: tr('low 1st finger') },
  { finger: 1, label: '1', name: tr('1st finger') },
  { finger: 2, label: 'L2', name: tr('low 2nd finger') },
  { finger: 2, label: 'H2', name: tr('high 2nd finger') },
  { finger: 3, label: '3', name: tr('3rd finger') },
  { finger: 3, label: 'H3', name: tr('high 3rd finger') },
  { finger: 4, label: '4', name: tr('4th finger') },
  { finger: 4, label: '4+', name: tr('extended 4th finger') },
];

/** Which finger plays an offset in a position, or null when the hand does not reach it. */
export function fingering(offset: number, pos: ViolinPosition): Fingering | null {
  if (offset === 0) return { finger: 0, label: '0', name: tr('open string') };
  return FINGERS[offset - pos.first + REACH_DOWN] ?? null;
}

/** Every way to play a note with the hand in one position; the shortest stretch from the nut first. */
export function placesInPosition(midi: number, pos: ViolinPosition): ViolinPlace[] {
  return VIOLIN_OPEN.map((open, string) => ({ string, offset: midi - open }))
    .filter((p) => fingering(p.offset, pos) !== null)
    .sort((a, b) => a.offset - b.offset);
}

export interface HandPlacement {
  position: ViolinPosition;
  /** one place per note that can sound at the same time */
  places: ViolinPlace[];
  /** notes left over: out of reach, or needing a string another note already uses */
  left: number[];
}

/**
 * Suggested hand position for notes sounding together. A string plays one note
 * at a time, so notes go on different strings; the lowest position that holds
 * the most notes wins.
 */
export function placeNotes(midis: readonly number[]): HandPlacement {
  const notes = [...new Set(midis)];
  let best: HandPlacement | null = null;
  for (const position of VIOLIN_POSITIONS) {
    const places = assign(notes.map((m) => placesInPosition(m, position)));
    if (!best || places.length > best.places.length) {
      const used = new Set(places.map(placeMidi));
      best = { position, places, left: notes.filter((m) => !used.has(m)) };
    }
    if (best.places.length === Math.min(notes.length, VIOLIN_OPEN.length)) break;
  }
  return best!;
}

/** Most notes on distinct strings, then the lowest sum of offsets. */
function assign(options: ViolinPlace[][], i = 0, used = 0): ViolinPlace[] {
  if (i === options.length || used === 0b1111) return [];
  let best = assign(options, i + 1, used); // leave this note out
  for (const p of options[i]) {
    if (used & (1 << p.string)) continue;
    const rest = [p, ...assign(options, i + 1, used | (1 << p.string))];
    if (rest.length > best.length || (rest.length === best.length && reach(rest) < reach(best))) best = rest;
  }
  return best;
}

const reach = (places: ViolinPlace[]) => places.reduce((s, p) => s + p.offset, 0);

export const onViolin = (midi: number) => midi >= VIOLIN_LOW && midi <= VIOLIN_HIGH;

export interface ViolinFit {
  transpose: number;
  /** how many of the notes are on the fingerboard */
  playable: number;
}

/**
 * Best octave shift for a piece. The violin has every semitone, so only the
 * range matters and the key is kept: most notes in range, then most in first
 * position, then the smallest move. Stays within `limit` semitones.
 */
export function fitToViolin(midis: readonly number[], transpose = 0, limit = 12): ViolinFit {
  const top = VIOLIN_OPEN[3] + VIOLIN_POSITIONS[0].first + REACH_UP;
  let best: ViolinFit = { transpose, playable: midis.filter((m) => onViolin(m + transpose)).length };
  let bestEasy = midis.filter((m) => onViolin(m + transpose) && m + transpose <= top).length;
  for (const t of [transpose + 12, transpose - 12, transpose + 24, transpose - 24]) {
    if (Math.abs(t) > limit) continue;
    const playable = midis.filter((m) => onViolin(m + t)).length;
    const easy = midis.filter((m) => onViolin(m + t) && m + t <= top).length;
    if (playable > best.playable || (playable === best.playable && easy > bestEasy)) {
      best = { transpose: t, playable };
      bestEasy = easy;
    }
  }
  return best;
}

/**
 * What sounds when several places are held: each string gives one note, the
 * highest stopped place on it (as when a finger comes down in front of another).
 */
export function soundingPlaces(held: Iterable<ViolinPlace>): ViolinPlace[] {
  const top = new Map<number, number>();
  for (const { string, offset } of held) top.set(string, Math.max(top.get(string) ?? 0, offset));
  return [...top].map(([string, offset]) => ({ string, offset }));
}
