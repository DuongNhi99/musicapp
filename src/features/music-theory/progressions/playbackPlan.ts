import type { DrumVoiceId } from '@/services/audio/instruments/DrumKit';
import type { Chord } from '@/utils/music/chords';
import { chordPitchClasses } from '@/utils/music/chords';
import { getInterval } from '@/utils/music/intervals';
import { pitchClass } from '@/utils/music/notes';
import { generateVoicings } from '@/utils/music/fretVoicings';
import { TUNING_BY_ID, tuningMidi } from '@/utils/music/tunings';
import type { Genre } from './templates';
import type { ProgChord } from './generate';

/**
 * Pure arrangement logic: turns a progression into a list of timed events
 * (seconds from loop start). The player schedules them on the audio clock.
 */

export type CompStyle = 'keys' | 'sustain' | 'guitar';

export type PlanEvent =
  | { kind: 'chord'; offset: number; notes: number[]; dur: number; vel: number; spread: number }
  | { kind: 'bass'; offset: number; midi: number; dur: number; vel: number }
  | { kind: 'drum'; offset: number; voice: DrumVoiceId; vel: number }
  | { kind: 'click'; offset: number; level: 'accent' | 'beat' }
  | { kind: 'mark'; offset: number; index: number };

export interface Plan {
  events: PlanEvent[];
  loopLen: number;
  barLen: number;
}

export const GUITAR_TUNING = tuningMidi(TUNING_BY_ID['guitar-standard']);

const voicingCache = new Map<string, ReturnType<typeof generateVoicings>[number] | null>();

/** Best (lowest-score, open-position-friendly) guitar voicing for a chord. */
export function guitarVoicing(chord: Chord) {
  const key = chord.symbol;
  if (voicingCache.has(key)) return voicingCache.get(key) ?? null;
  const v = generateVoicings({ tuning: GUITAR_TUNING, chordPcs: chordPitchClasses(chord), rootPc: pitchClass(chord.root), maxFret: 12, limit: 1 })[0] ?? null;
  voicingCache.set(key, v);
  return v;
}

/** MIDI notes for a guitar voicing (low string first), or null when none was found. */
export function guitarMidi(chord: Chord): number[] | null {
  const v = guitarVoicing(chord);
  if (!v) return null;
  return v.frets.flatMap((f, s) => (f === null ? [] : [GUITAR_TUNING[s] + f]));
}

/** Compact root-position keyboard voicing with the root between F3 and E4. */
export function keyboardMidi(chord: Chord): number[] {
  const rootPc = pitchClass(chord.root);
  const base = 48 + rootPc + (rootPc < 5 ? 12 : 0);
  return chord.type.intervals.map((iv) => base + getInterval(iv).semitones);
}

/** Bass root in G1–G2. */
export function bassMidi(chord: Chord, semitonesAboveRoot = 0): number {
  let b = 36 + pitchClass(chord.root);
  if (b > 43) b -= 12;
  return b + semitonesAboveRoot;
}

function chordInterval(chord: Chord, steps: number, fallback: number): number {
  const iv = chord.type.intervals.map(getInterval).find((x) => x.steps === steps);
  return iv ? iv.semitones : fallback;
}

/** Off-beat swing as a fraction of a beat (2:1 triplet swing ≈ 1/6 of a beat). */
export const SWING: Record<Genre, number> = { pop: 0, emotional: 0, rock: 0, jazz: 1 / 6, blues: 1 / 6, lofi: 0.08 };

const COMP: Record<CompStyle, Record<Genre, number[]>> = {
  keys: { pop: [0, 2], emotional: [0], rock: [0, 1, 2, 3], jazz: [0, 1.5], blues: [0, 1.5, 2, 3.5], lofi: [0] },
  sustain: { pop: [0], emotional: [0], rock: [0, 2], jazz: [0], blues: [0], lofi: [0] },
  guitar: {
    pop: [0, 1, 1.5, 2.5, 3, 3.5],
    emotional: [0, 2, 3, 3.5],
    rock: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    jazz: [0, 1, 2, 3],
    blues: [0, 1, 1.5, 2, 3, 3.5],
    lofi: [0, 1.5, 2.5],
  },
};

interface DrumHit {
  at: number;
  voice: DrumVoiceId;
  vel: number;
}

const eighths = (voice: DrumVoiceId, vel: number, offVel = vel * 0.6): DrumHit[] => [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((at) => ({ at, voice, vel: at % 1 === 0 ? vel : offVel }));

const DRUMS: Record<Genre, DrumHit[]> = {
  pop: [{ at: 0, voice: 'kick', vel: 0.95 }, { at: 1.5, voice: 'kick', vel: 0.6 }, { at: 2, voice: 'kick', vel: 0.85 }, { at: 1, voice: 'snare', vel: 0.85 }, { at: 3, voice: 'snare', vel: 0.85 }, ...eighths('hihat', 0.55)],
  emotional: [{ at: 0, voice: 'kick', vel: 0.75 }, { at: 2.5, voice: 'kick', vel: 0.55 }, { at: 1, voice: 'rim', vel: 0.6 }, { at: 3, voice: 'rim', vel: 0.6 }, ...[0, 1, 2, 3].map((at) => ({ at, voice: 'hihat' as const, vel: 0.35 }))],
  rock: [{ at: 0, voice: 'kick', vel: 1 }, { at: 2, voice: 'kick', vel: 0.9 }, { at: 2.5, voice: 'kick', vel: 0.7 }, { at: 1, voice: 'snare', vel: 0.95 }, { at: 3, voice: 'snare', vel: 0.95 }, ...eighths('hihat', 0.65)],
  jazz: [
    ...[0, 1, 1.5, 2, 3, 3.5].map((at) => ({ at, voice: 'ride' as const, vel: at % 1 === 0 ? 0.7 : 0.5 })),
    { at: 1, voice: 'hihat', vel: 0.35 },
    { at: 3, voice: 'hihat', vel: 0.35 },
    { at: 0, voice: 'kick', vel: 0.25 },
    { at: 2, voice: 'kick', vel: 0.2 },
  ],
  blues: [{ at: 0, voice: 'kick', vel: 0.9 }, { at: 2, voice: 'kick', vel: 0.8 }, { at: 1, voice: 'snare', vel: 0.85 }, { at: 3, voice: 'snare', vel: 0.85 }, ...eighths('hihat', 0.55, 0.4)],
  lofi: [{ at: 0, voice: 'kick', vel: 0.85 }, { at: 1.75, voice: 'kick', vel: 0.5 }, { at: 2.5, voice: 'kick', vel: 0.7 }, { at: 1, voice: 'snare', vel: 0.65 }, { at: 3, voice: 'snare', vel: 0.65 }, ...eighths('hihat', 0.4, 0.28)],
};

/** Bass pattern per bar: [beat, semitones above root] — functions resolve chord-dependent intervals. */
function bassPattern(genre: Genre, chord: Chord): { at: number; semis: number; len: number }[] {
  const fifth = chordInterval(chord, 4, 7);
  const third = chordInterval(chord, 2, 4);
  switch (genre) {
    case 'pop':
      return [{ at: 0, semis: 0, len: 1.5 }, { at: 1.5, semis: 0, len: 0.5 }, { at: 2, semis: 0, len: 2 }];
    case 'rock':
      return [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((at) => ({ at, semis: 0, len: 0.45 }));
    case 'jazz':
      return [{ at: 0, semis: 0, len: 2 }, { at: 2, semis: fifth, len: 2 }];
    case 'blues': {
      // boogie: root – 3rd – 5th – 6th (dominant) or root – ♭3 – 5 – ♭7 (minor)
      const top = third === 3 ? 10 : 9;
      return [0, 1, 2, 3].map((at, k) => ({ at, semis: [0, third, fifth, top][k], len: 0.9 }));
    }
    case 'lofi':
      return [{ at: 0, semis: 0, len: 2.4 }, { at: 2.5, semis: fifth - 12, len: 1.4 }];
    default:
      return [{ at: 0, semis: 0, len: 4 }];
  }
}

export interface PlanOptions {
  bpm: number;
  genre: Genre;
  style: CompStyle;
}

export function buildPlan(chords: ProgChord[], opts: PlanOptions): Plan {
  const spb = 60 / opts.bpm;
  const swing = SWING[opts.genre];
  const totalBeats = chords.reduce((a, c) => Math.max(a, c.startBeat + c.beats), 0) || 4;
  const bars = Math.ceil(totalBeats / 4);
  const t = (beat: number) => {
    const frac = beat % 1;
    return (beat + (Math.abs(frac - 0.5) < 1e-6 ? swing : 0)) * spb;
  };
  const events: PlanEvent[] = [];

  chords.forEach((c, index) => {
    const start = c.startBeat;
    const end = c.startBeat + c.beats;
    events.push({ kind: 'mark', offset: start * spb, index });

    // chord comping: bar-relative hit positions clipped to the chord's span
    const pattern = COMP[opts.style][opts.genre];
    const hits = new Set<number>([start]);
    for (let bar = Math.floor(start / 4); bar * 4 < end; bar++) pattern.forEach((p) => hits.add(bar * 4 + p));
    const sorted = [...hits].filter((b) => b >= start && b < end).sort((a, b) => a - b);
    const guitarNotes = opts.style === 'guitar' ? guitarMidi(c.chord) : null;
    const keyNotes = keyboardMidi(c.chord);
    sorted.forEach((b, k) => {
      const next = sorted[k + 1] ?? end;
      const len = next - b;
      const strong = b % 1 === 0;
      if (opts.style === 'guitar') {
        const notes = guitarNotes ?? keyNotes;
        const up = !strong;
        const struck = up ? notes.slice(-Math.min(4, notes.length)).reverse() : notes;
        const short = opts.genre === 'jazz' ? 0.55 : 0.98;
        events.push({ kind: 'chord', offset: t(b), notes: struck, dur: Math.max(0.12, len * spb * short), vel: (b % 4 === 0 ? 0.85 : strong ? 0.7 : 0.5) * (opts.genre === 'emotional' ? 0.8 : 1), spread: up ? 0.012 : 0.018 });
      } else {
        const legato = opts.style === 'sustain' ? 1 : opts.genre === 'jazz' ? 0.7 : opts.genre === 'rock' ? 0.85 : 0.97;
        const vel = opts.style === 'sustain' ? 0.6 : b % 4 === 0 ? 0.72 : 0.58;
        events.push({ kind: 'chord', offset: t(b), notes: keyNotes, dur: Math.max(0.1, len * spb * legato), vel, spread: opts.genre === 'lofi' ? 0.03 : 0 });
      }
    });

    // bass
    for (let bar = Math.floor(start / 4); bar * 4 < end; bar++) {
      bassPattern(opts.genre, c.chord).forEach((h) => {
        const b = bar * 4 + h.at;
        if (b < start || b >= end) return;
        events.push({ kind: 'bass', offset: t(b), midi: bassMidi(c.chord, h.semis), dur: Math.min(h.len, end - b) * spb * 0.95, vel: h.at % 2 === 0 ? 0.85 : 0.7 });
      });
    }
  });

  for (let bar = 0; bar < bars; bar++) {
    DRUMS[opts.genre].forEach((h) => events.push({ kind: 'drum', offset: t(bar * 4 + h.at), voice: h.voice, vel: h.vel }));
    if (bar === 0 && (opts.genre === 'rock' || opts.genre === 'pop')) events.push({ kind: 'drum', offset: 0, voice: 'crash', vel: 0.6 });
    for (let beat = 0; beat < 4; beat++) events.push({ kind: 'click', offset: (bar * 4 + beat) * spb, level: beat === 0 ? 'accent' : 'beat' });
  }

  events.sort((a, b) => a.offset - b.offset);
  return { events, loopLen: totalBeats * spb, barLen: 4 * spb };
}
