import { chordPitchClasses, parseChordSymbol } from '@/utils/music/chords';
import { generateVoicings, type FretVoicing } from '@/utils/music/fretVoicings';
import { nameToMidi, pitchClass } from '@/utils/music/notes';
import { TUNING_BY_ID, tuningMidi } from '@/utils/music/tunings';
import type { AudioEvent } from './types';

export type FrettedSurface = 'guitar' | 'ukulele' | 'bass';

export const SURFACE_TUNING: Record<FrettedSurface, number[]> = {
  guitar: tuningMidi(TUNING_BY_ID['guitar-standard']),
  ukulele: tuningMidi(TUNING_BY_ID['ukulele-standard']),
  bass: tuningMidi(TUNING_BY_ID['bass-standard']),
};

export const SURFACE_STRING_NAMES: Record<FrettedSurface, string[]> = {
  guitar: ['E', 'A', 'D', 'G', 'B', 'E'],
  ukulele: ['G', 'C', 'E', 'A'],
  bass: ['E', 'A', 'D', 'G'],
};

/**
 * The open-position shapes beginners are taught first. When generateVoicings
 * returns one of these we show it (so diagrams match every beginner book);
 * otherwise we fall back to its best-scored voicing.
 */
const PREFERRED: Record<FrettedSurface, Record<string, string>> = {
  bass: {},
  guitar: {
    Em: '0-2-2-0-0-0',
    Am: 'x-0-2-2-1-0',
    C: 'x-3-2-0-1-0',
    G: '3-2-0-0-0-3',
    D: 'x-x-0-2-3-2',
    E: '0-2-2-1-0-0',
    A: 'x-0-2-2-2-0',
    Dm: 'x-x-0-2-3-1',
    E7: '0-2-0-1-0-0',
    A7: 'x-0-2-0-2-0',
    D7: 'x-x-0-2-1-2',
    G7: '3-2-0-0-0-1',
  },
  ukulele: {
    C: '0-0-0-3',
    Am: '2-0-0-0',
    F: '2-0-1-0',
    G: '0-2-3-2',
    Em: '0-4-3-2',
    Dm: '2-2-1-0',
    G7: '0-2-1-2',
  },
};

const key = (frets: (number | null)[]) => frets.map((f) => (f === null ? 'x' : f)).join('-');

const cache = new Map<string, FretVoicing>();

/** Chord voicing for a fretted instrument (generateVoicings + preferred open shapes). */
export function fretChord(symbol: string, surface: FrettedSurface): FretVoicing {
  const ck = `${surface}:${symbol}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const chord = parseChordSymbol(symbol);
  if (!chord) throw new Error(`Unknown chord ${symbol}`);
  const voicings = generateVoicings({
    tuning: SURFACE_TUNING[surface],
    chordPcs: chordPitchClasses(chord),
    rootPc: pitchClass(chord.root),
    reentrant: surface === 'ukulele',
    maxFret: 7,
    limit: 40,
  });
  if (!voicings.length) throw new Error(`No voicing for ${symbol} on ${surface}`);
  const want = PREFERRED[surface][symbol];
  const v = (want && voicings.find((x) => key(x.frets) === want)) || voicings[0];
  cache.set(ck, v);
  return v;
}

export function isPreferredShape(symbol: string, surface: FrettedSurface): boolean {
  const want = PREFERRED[surface][symbol];
  return !!want && key(fretChord(symbol, surface).frets) === want;
}

/** Sounding MIDI notes of a voicing, lowest string first (muted strings skipped). */
export function voicingMidi(v: Pick<FretVoicing, 'frets'>, surface: FrettedSurface): number[] {
  const tuning = SURFACE_TUNING[surface];
  return v.frets.flatMap((f, i) => (f === null ? [] : [tuning[i] + f]));
}

export function fretChordMidi(symbol: string, surface: FrettedSurface): number[] {
  return voicingMidi(fretChord(symbol, surface), surface);
}

/** "C4 E4 G4" → MIDI numbers. */
export function notes(names: string): number[] {
  return names.trim().split(/\s+/).map(nameToMidi);
}

/**
 * Build strum events from a pattern string where each character is one step:
 * "D" = down strum, "U" = up strum, "-" = no strum (the hand still moves).
 */
export function strumEvents(chords: { symbol: string; bars: number }[], pattern: string, stepBeats: number, surface: FrettedSurface = 'guitar', beatsPerBar = 4): AudioEvent[] {
  const steps = pattern.replace(/\s+/g, '');
  const out: AudioEvent[] = [];
  let barStart = 0;
  for (const c of chords) {
    const midi = fretChordMidi(c.symbol, surface);
    const total = c.bars * beatsPerBar;
    for (let b = 0; b < total; b += steps.length * stepBeats) {
      [...steps].forEach((ch, i) => {
        if (ch !== 'D' && ch !== 'U') return;
        const beat = barStart + b + i * stepBeats;
        if (beat >= barStart + total) return;
        // up-strums mostly catch the higher strings, and are played lighter
        const up = ch === 'U';
        out.push({ beat, beats: stepBeats * 2, midi: up ? midi.slice(-4) : midi, strum: up ? 'up' : 'down', velocity: up ? 0.55 : 0.75, label: c.symbol });
      });
    }
    barStart += total;
  }
  return out;
}

/** Melody → events, one entry per note: [noteName, beats]. "r" is a rest. */
export function melodyEvents(seq: [string, number][], startBeat = 0): AudioEvent[] {
  const out: AudioEvent[] = [];
  let beat = startBeat;
  for (const [n, len] of seq) {
    if (n !== 'r') out.push({ beat, beats: len * 0.95, midi: [nameToMidi(n)], label: n.replace(/\d+$/, '') });
    beat += len;
  }
  return out;
}

/** Block-chord events: [symbol-or-notes, beats]. */
export function chordEvents(seq: [number[], number, string?][], startBeat = 0): AudioEvent[] {
  const out: AudioEvent[] = [];
  let beat = startBeat;
  for (const [midi, len, label] of seq) {
    out.push({ beat, beats: len * 0.95, midi, label, velocity: 0.6 });
    beat += len;
  }
  return out;
}
