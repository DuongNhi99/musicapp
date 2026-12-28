/**
 * Pure question generation for ear training (no DOM, no audio). Every question
 * carries a `Playback` description that the page renders through the shared
 * audio engine; the correct answer is always derived from the same data that
 * produces the sound, so feedback can never disagree with what was heard.
 */
import { buildChord, CHORD_TYPE_BY_ID } from '@/utils/music/chords';
import { getInterval, INTERVALS, SIMPLE_INTERVAL_IDS } from '@/utils/music/intervals';
import { DEFAULT_ROOTS, FLAT_NAMES, SHARP_NAMES, midiToName, mod, pretty } from '@/utils/music/notes';
import { tr } from '@/i18n';
import { keyName } from '@/utils/music/keys';

export type EarMode = 'note' | 'interval' | 'chord' | 'majmin' | 'rhythm' | 'dictation';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type IntervalDirection = 'ascending' | 'descending' | 'harmonic';
export type Rng = () => number;

export interface NoteEvent {
  midis: number[];
  /** seconds from the start of the playback */
  at: number;
  dur: number;
  velocity?: number;
}

export interface RhythmCell {
  /** duration in eighth notes (bar of 4/4 = 8 units) */
  units: number;
  rest?: boolean;
}

export interface RhythmPattern {
  id: string;
  cells: RhythmCell[];
}

export type Playback =
  | { kind: 'notes'; events: NoteEvent[] }
  | { kind: 'rhythm'; bpm: number; pattern: RhythmPattern; pitch: number };

export interface ChoiceOption {
  id: string;
  label: string;
  sub?: string;
  /** what this option would sound like (for comparing after answering) */
  playback: Playback;
  rhythm?: RhythmPattern;
}

export interface ChoiceQuestion {
  kind: 'choice';
  mode: Exclude<EarMode, 'dictation'>;
  prompt: string;
  options: ChoiceOption[];
  answer: number;
  playback: Playback;
  /** human-readable description of the correct answer */
  reveal: string;
}

export interface DictationQuestion {
  kind: 'dictation';
  mode: 'dictation';
  prompt: string;
  target: number[];
  playback: Playback;
  reveal: string;
  hint?: string;
}

export type EarQuestion = ChoiceQuestion | DictationQuestion;

export interface QuestionOptions {
  direction?: IntervalDirection;
  /** note identification: play a C4 reference first */
  reference?: boolean;
}

export const MODES: { id: EarMode; name: string; description: string }[] = [
  { id: 'note', name: tr('Notes'), description: tr('Name a single pitch') },
  { id: 'interval', name: tr('Intervals'), description: tr('Distance between two notes') },
  { id: 'chord', name: tr('Chord quality'), description: tr('Major, minor, diminished, 7ths…') },
  { id: 'majmin', name: tr('Major vs minor'), description: tr('Bright or dark?') },
  { id: 'rhythm', name: tr('Rhythm'), description: tr('Match a one-bar rhythm') },
  { id: 'dictation', name: tr('Dictation'), description: tr('Play back a short melody') },
];

export const DIFFICULTIES: { id: Difficulty; name: string }[] = [
  { id: 'easy', name: tr('Easy') },
  { id: 'medium', name: tr('Medium') },
  { id: 'hard', name: tr('Hard') },
];

/* ---------------- helpers ---------------- */

export function randInt(lo: number, hi: number, rng: Rng): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
}

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const noteName = (midi: number) => pretty(midiToName(midi));

export function pcLabel(pc: number): string {
  const s = SHARP_NAMES[mod(pc, 12)];
  const f = FLAT_NAMES[mod(pc, 12)];
  return s === f ? s : `${pretty(s)}/${pretty(f)}`;
}

/** All MIDI notes in a playback, in order of appearance (for tests/feedback). */
export function playbackMidis(p: Playback): number[] {
  return p.kind === 'notes' ? p.events.flatMap((e) => e.midis) : [];
}

export function playbackDuration(p: Playback): number {
  if (p.kind === 'notes') return Math.max(0, ...p.events.map((e) => e.at + e.dur));
  const beat = 60 / p.bpm;
  return beat * 8; // count-in bar + pattern bar
}

/* ---------------- note identification ---------------- */

const NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11];
const ALL_PCS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function notePcsFor(d: Difficulty): number[] {
  return d === 'easy' ? NATURAL_PCS : ALL_PCS;
}

function notePlayback(midi: number, reference: boolean): Playback {
  return {
    kind: 'notes',
    events: reference
      ? [
          { midis: [60], at: 0, dur: 0.9 },
          { midis: [midi], at: 1.2, dur: 1.3 },
        ]
      : [{ midis: [midi], at: 0, dur: 1.4 }],
  };
}

function noteQuestion(d: Difficulty, reference: boolean, rng: Rng): ChoiceQuestion {
  const pcs = notePcsFor(d);
  const pc = pick(pcs, rng);
  // Hard: the note may sound in octaves 3–5; the answer is the note name only.
  const octave = d === 'hard' ? randInt(3, 5, rng) : 4;
  const midi = (octave + 1) * 12 + pc;
  const options: ChoiceOption[] = pcs.map((p) => ({
    id: `pc${p}`,
    label: pcLabel(p),
    playback: notePlayback((octave + 1) * 12 + p, reference),
  }));
  return {
    kind: 'choice',
    mode: 'note',
    prompt: reference ? tr('You hear C4 first, then a mystery note. Which note is it?') : tr('Which note is this?'),
    options,
    answer: pcs.indexOf(pc),
    playback: notePlayback(midi, reference),
    reveal: `${pcLabel(pc)} (${noteName(midi)})`,
  };
}

/* ---------------- intervals ---------------- */

export function intervalIdsFor(d: Difficulty): string[] {
  if (d === 'easy') return ['M2', 'M3', 'P4', 'P5', 'P8'];
  if (d === 'medium') return ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'P8'];
  return [...SIMPLE_INTERVAL_IDS];
}

export function intervalLabel(id: string): string {
  return id === 'A4' ? tr('Tritone') : INTERVALS[id].name;
}

function intervalPlayback(low: number, high: number, dir: IntervalDirection): Playback {
  if (dir === 'harmonic') return { kind: 'notes', events: [{ midis: [low, high], at: 0, dur: 1.8 }] };
  const [a, b] = dir === 'ascending' ? [low, high] : [high, low];
  return {
    kind: 'notes',
    events: [
      { midis: [a], at: 0, dur: 0.85 },
      { midis: [b], at: 0.9, dur: 1.2 },
    ],
  };
}

function intervalQuestion(d: Difficulty, dir: IntervalDirection, rng: Rng): ChoiceQuestion {
  const ids = intervalIdsFor(d);
  const id = pick(ids, rng);
  const semis = getInterval(id).semitones;
  // Ascending/harmonic: keep the lower note fixed; descending: keep the upper note fixed.
  const anchor = dir === 'descending' ? randInt(64, 76, rng) : randInt(52, 64, rng);
  const pair = (s: number): [number, number] => (dir === 'descending' ? [anchor - s, anchor] : [anchor, anchor + s]);
  const [low, high] = pair(semis);
  const options: ChoiceOption[] = ids.map((iv) => {
    const [l, h] = pair(getInterval(iv).semitones);
    return { id: iv, label: intervalLabel(iv), sub: iv, playback: intervalPlayback(l, h, dir) };
  });
  const [first, second] = dir === 'descending' ? [high, low] : [low, high];
  return {
    kind: 'choice',
    mode: 'interval',
    prompt: dir === 'harmonic' ? tr('Two notes together — which interval?') : tr('Two notes {value} — which interval?', { value: dir === 'ascending' ? tr('going up') : tr('going down') }),
    options,
    answer: ids.indexOf(id),
    playback: intervalPlayback(low, high, dir),
    reveal: `${intervalLabel(id)} · ${noteName(first)} ${dir === 'harmonic' ? '+' : '→'} ${noteName(second)}`,
  };
}

/* ---------------- chord quality ---------------- */

export function chordTypesFor(d: Difficulty): string[] {
  const easy = ['maj', 'min'];
  const medium = [...easy, 'dim', 'aug'];
  if (d === 'easy') return easy;
  if (d === 'medium') return medium;
  return [...medium, 'maj7', '7', 'm7', 'm7b5', 'dim7'];
}

export function chordMidis(rootMidi: number, typeId: string): number[] {
  return CHORD_TYPE_BY_ID[typeId].intervals.map((iv) => rootMidi + getInterval(iv).semitones);
}

function blockThenArpeggio(midis: number[]): Playback {
  const events: NoteEvent[] = [{ midis, at: 0, dur: 1.5, velocity: 0.7 }];
  midis.forEach((m, i) => events.push({ midis: [m], at: 1.75 + i * 0.38, dur: 0.9, velocity: 0.75 }));
  return { kind: 'notes', events };
}

function chordQuestion(d: Difficulty, rng: Rng): ChoiceQuestion {
  const types = chordTypesFor(d);
  const typeId = pick(types, rng);
  const rootMidi = randInt(48, 59, rng);
  const root = DEFAULT_ROOTS[mod(rootMidi, 12)];
  const chord = buildChord(root, typeId);
  return {
    kind: 'choice',
    mode: 'chord',
    prompt: tr('Which chord quality do you hear? (block chord, then arpeggio)'),
    options: types.map((t) => ({
      id: t,
      label: CHORD_TYPE_BY_ID[t].name,
      sub: t === 'maj' ? 'M' : CHORD_TYPE_BY_ID[t].suffix,
      playback: blockThenArpeggio(chordMidis(rootMidi, t)),
    })),
    answer: types.indexOf(typeId),
    playback: blockThenArpeggio(chordMidis(rootMidi, typeId)),
    reveal: `${pretty(chord.symbol)} — ${CHORD_TYPE_BY_ID[typeId].name} (${chord.notes.map(pretty).join(' – ')})`,
  };
}

/* ---------------- major vs minor ---------------- */

function invert(midis: number[], inversion: number): number[] {
  const out = [...midis];
  for (let i = 0; i < inversion; i++) out.push(out.shift()! + 12);
  return out;
}

function majMinQuestion(d: Difficulty, rng: Rng): ChoiceQuestion {
  const isMajor = rng() < 0.5;
  const rootMidi = d === 'hard' ? randInt(45, 62, rng) : randInt(52, 60, rng);
  const inversion = d === 'easy' ? 0 : randInt(0, 2, rng);
  const useScale = d === 'hard' && rng() < 0.5;
  const build = (major: boolean): Playback => {
    if (useScale) {
      const steps = major ? [0, 2, 4, 5, 7] : [0, 2, 3, 5, 7];
      const seq = [...steps, ...steps.slice(0, -1).reverse()];
      return { kind: 'notes', events: seq.map((s, i) => ({ midis: [rootMidi + s], at: i * 0.32, dur: i === seq.length - 1 ? 1 : 0.3 })) };
    }
    const triad = invert(chordMidis(rootMidi, major ? 'maj' : 'min'), inversion);
    if (d === 'easy') return blockThenArpeggio(triad);
    return { kind: 'notes', events: [{ midis: triad, at: 0, dur: d === 'hard' ? 1 : 1.6, velocity: 0.72 }] };
  };
  const root = DEFAULT_ROOTS[mod(rootMidi, 12)];
  const what = useScale ? tr('scale fragment') : inversion === 1 ? tr('chord, 1st inversion') : inversion === 2 ? tr('chord, 2nd inversion') : tr('chord');
  return {
    kind: 'choice',
    mode: 'majmin',
    prompt: useScale ? tr('Is this five-note scale fragment major or minor?') : tr('Is this chord major or minor?'),
    options: [
      { id: 'major', label: tr('Major'), sub: tr('bright'), playback: build(true) },
      { id: 'minor', label: tr('Minor'), sub: tr('dark'), playback: build(false) },
    ],
    answer: isMajor ? 0 : 1,
    playback: build(isMajor),
    reveal: `${keyName(pretty(root), isMajor ? 'major' : 'minor')} · ${what}`,
  };
}

/* ---------------- rhythm ---------------- */

const TOKEN_UNITS: Record<string, RhythmCell> = {
  w: { units: 8 },
  h: { units: 4 },
  dq: { units: 3 },
  q: { units: 2 },
  e: { units: 1 },
  hr: { units: 4, rest: true },
  qr: { units: 2, rest: true },
  er: { units: 1, rest: true },
};

export function parseRhythm(tokens: string): RhythmPattern {
  return { id: tokens, cells: tokens.split(' ').map((t) => ({ ...TOKEN_UNITS[t] })) };
}

const EASY_RHYTHMS = ['q q q q', 'h h', 'h q q', 'q q h', 'q h q', 'w', 'qr q q q', 'q q q qr', 'q qr q qr'];
const MEDIUM_RHYTHMS = ['e e q q q', 'q e e q q', 'q q e e q', 'q q q e e', 'e e e e q q', 'e e q e e q', 'q e e h', 'e e e e e e e e', 'h e e q'];
const HARD_RHYTHMS = ['dq e q q', 'q dq e q', 'dq e h', 'e q e q q', 'er e q q q', 'dq dq q', 'e q q q e', 'q er e q q', 'e e er e q q'];

export const RHYTHM_POOLS: Record<Difficulty, RhythmPattern[]> = {
  easy: EASY_RHYTHMS.map(parseRhythm),
  medium: MEDIUM_RHYTHMS.map(parseRhythm),
  hard: HARD_RHYTHMS.map(parseRhythm),
};

export function rhythmUnits(p: RhythmPattern): number {
  return p.cells.reduce((a, c) => a + c.units, 0);
}

/** Eighth-note positions (0..7) where a note starts. */
export function rhythmOnsets(p: RhythmPattern): number[] {
  const out: number[] = [];
  let u = 0;
  for (const c of p.cells) {
    if (!c.rest) out.push(u);
    u += c.units;
  }
  return out;
}

const onsetKey = (p: RhythmPattern) => rhythmOnsets(p).join(',');

export function rhythmOptionCount(d: Difficulty): number {
  return d === 'easy' ? 3 : 4;
}

export function rhythmBpm(d: Difficulty): number {
  return d === 'easy' ? 80 : d === 'medium' ? 88 : 96;
}

function rhythmQuestion(d: Difficulty, rng: Rng): ChoiceQuestion {
  const answer = pick(RHYTHM_POOLS[d], rng);
  const pool = d === 'easy' ? RHYTHM_POOLS.easy : d === 'medium' ? [...RHYTHM_POOLS.medium, ...RHYTHM_POOLS.easy] : [...RHYTHM_POOLS.hard, ...RHYTHM_POOLS.medium];
  // Distractors must differ in where notes start, so the answer is never ambiguous.
  const seen = new Set([onsetKey(answer)]);
  const distractors: RhythmPattern[] = [];
  for (const p of shuffle(pool, rng)) {
    if (distractors.length >= rhythmOptionCount(d) - 1) break;
    const k = onsetKey(p);
    if (seen.has(k)) continue;
    seen.add(k);
    distractors.push(p);
  }
  const all = shuffle([answer, ...distractors], rng);
  const bpm = rhythmBpm(d);
  const pitch = 72;
  return {
    kind: 'choice',
    mode: 'rhythm',
    prompt: tr('After a 4-click count-in ({bpm} BPM) you hear one bar. Which rhythm is it?', { bpm }),
    options: all.map((p, i) => ({ id: p.id, label: tr('Rhythm {letter}', { letter: String.fromCharCode(65 + i) }), rhythm: p, playback: { kind: 'rhythm', bpm, pattern: p, pitch } })),
    answer: all.indexOf(answer),
    playback: { kind: 'rhythm', bpm, pattern: answer, pitch },
    reveal: tr('Rhythm {letter} — notes start on {notes}', { letter: String.fromCharCode(65 + all.indexOf(answer)), notes: rhythmOnsets(answer)
      .map((u) => (u % 2 === 0 ? String(u / 2 + 1) : '&'))
      .join(' ') }),
  };
}

/* ---------------- melodic dictation ---------------- */

const C_MAJOR = [60, 62, 64, 65, 67, 69, 71, 72];
export const DICTATION_RANGE: [number, number] = [60, 72];

export function dictationLength(d: Difficulty): number {
  return d === 'easy' ? 3 : d === 'medium' ? 4 : 5;
}

function dictationQuestion(d: Difficulty, rng: Rng): DictationQuestion {
  const n = dictationLength(d);
  const target: number[] = [];
  if (d === 'hard') {
    // chromatic, any starting note, leaps up to a perfect 5th
    let cur = randInt(60, 72, rng);
    target.push(cur);
    while (target.length < n) {
      const step = randInt(1, 7, rng) * (rng() < 0.5 ? -1 : 1);
      const next = cur + step;
      if (next < DICTATION_RANGE[0] || next > DICTATION_RANGE[1]) continue;
      target.push(next);
      cur = next;
    }
  } else {
    // C major, starts on C4, steps of up to 2 (easy) or 3 (medium) scale degrees
    const maxStep = d === 'easy' ? 2 : 3;
    let idx = 0;
    target.push(C_MAJOR[0]);
    while (target.length < n) {
      const step = randInt(1, maxStep, rng) * (rng() < 0.5 ? -1 : 1);
      const next = idx + step;
      if (next < 0 || next >= C_MAJOR.length) continue;
      idx = next;
      target.push(C_MAJOR[idx]);
    }
  }
  const offset = d === 'hard' ? 1.3 : 0;
  const events: NoteEvent[] = d === 'hard' ? [{ midis: [60], at: 0, dur: 0.8, velocity: 0.6 }] : [];
  target.forEach((m, i) => events.push({ midis: [m], at: offset + i * 0.68, dur: 0.62 }));
  return {
    kind: 'dictation',
    mode: 'dictation',
    prompt: tr('Listen to the {n}-note melody, then play it back on the keyboard in order.', { n }),
    hint: d === 'hard' ? tr('A C4 reference plays first. The melody may use any note between C4 and C5.') : tr('The melody starts on C4 and uses only white keys (C major).'),
    target,
    playback: { kind: 'notes', events },
    reveal: target.map(noteName).join(' – '),
  };
}

export function checkDictation(target: number[], entered: number[]): boolean[] {
  return target.map((m, i) => entered[i] === m);
}

/* ---------------- entry point ---------------- */

export function makeQuestion(mode: EarMode, difficulty: Difficulty, opts: QuestionOptions = {}, rng: Rng = Math.random): EarQuestion {
  switch (mode) {
    case 'note':
      return noteQuestion(difficulty, opts.reference ?? true, rng);
    case 'interval':
      return intervalQuestion(difficulty, opts.direction ?? 'ascending', rng);
    case 'chord':
      return chordQuestion(difficulty, rng);
    case 'majmin':
      return majMinQuestion(difficulty, rng);
    case 'rhythm':
      return rhythmQuestion(difficulty, rng);
    case 'dictation':
      return dictationQuestion(difficulty, rng);
  }
}

/** Identity of a question for avoiding immediate repeats. */
export function questionSignature(q: EarQuestion): string {
  return q.kind === 'choice' ? `${q.mode}:${q.options[q.answer].id}:${playbackMidis(q.playback).join('.')}` : `dict:${q.target.join('.')}`;
}

/** Session key stored in Dexie: mode plus variant (e.g. "interval:harmonic"). */
export function sessionModeKey(mode: EarMode, opts: QuestionOptions): string {
  if (mode === 'interval') return `interval:${opts.direction ?? 'ascending'}`;
  if (mode === 'note') return opts.reference === false ? 'note:absolute' : 'note:relative';
  return mode;
}

const VARIANT_LABEL: Record<string, string> = {
  ascending: tr('ascending'),
  descending: tr('descending'),
  harmonic: tr('harmonic'),
  relative: tr('relative'),
  absolute: tr('absolute'),
};

export function describeModeKey(key: string): string {
  const [mode, variant] = key.split(':');
  const name = MODES.find((m) => m.id === mode)?.name ?? mode;
  return variant ? `${name} · ${VARIANT_LABEL[variant] ?? variant}` : name;
}
