import { buildChord, parseChordSymbol, type Chord } from '@/utils/music/chords';
import { transposeName } from '@/utils/music/intervals';
import type { Mode } from '@/utils/music/keys';
import { bluesSteps, BLUES_BARS, templatesFor, type Genre, type Template, type TemplateStep } from './templates';
import { tr } from '@/i18n';

export interface ProgChord {
  symbol: string;
  roman: string;
  chord: Chord;
  /** length in beats (4/4) */
  beats: number;
  /** offset from the start of the progression in beats */
  startBeat: number;
}

export interface Progression {
  key: string;
  mode: Mode;
  genre: Genre;
  bars: number;
  chords: ProgChord[];
  /** human-readable description of the templates/forms used */
  sources: string[];
  seed: number;
}

export const BAR_OPTIONS = [4, 8, 12, 16] as const;

export function supportedBars(genre: Genre): number[] {
  return genre === 'blues' ? [...BLUES_BARS] : [...BAR_OPTIONS];
}

/** Small deterministic PRNG (mulberry32) so a seed always reproduces a progression. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Turn template steps into spelled chords in a key. */
export function realizeSteps(key: string, steps: TemplateStep[]): ProgChord[] {
  let beat = 0;
  return steps.map((s) => {
    const root = transposeName(key, s.iv);
    const chord = buildChord(root, s.type);
    const beats = s.beats ?? 4;
    const out: ProgChord = { symbol: chord.symbol, roman: s.roman, chord, beats, startBeat: beat };
    beat += beats;
    return out;
  });
}

/* ---------------- variation ---------------- */

const withType = (s: TemplateStep, type: string, roman: string, beats = s.beats): TemplateStep => ({ ...s, type, roman, beats });

/**
 * Musically safe, genre-aware variations:
 * - pop/emotional/rock: a bar of V may become Vsus4 → V (suspension resolving);
 *   pop/emotional I or IV triads may gain an add9 colour.
 * - jazz: a held final tonic becomes a turnaround (I → VI7 back to ii, or
 *   i → VImaj7 in minor).
 * - lo-fi: some 7ths are extended to 9ths.
 */
function vary(steps: TemplateStep[], genre: Genre, mode: Mode, rng: () => number, isLast: boolean): TemplateStep[] {
  const out: TemplateStep[] = [];
  steps.forEach((s, idx) => {
    const beats = s.beats ?? 4;
    if ((genre === 'pop' || genre === 'emotional' || genre === 'rock') && s.iv === 'P5' && (s.type === 'maj' || s.type === '7') && beats === 4 && rng() < 0.4) {
      const susType = s.type === '7' ? '7sus4' : 'sus4';
      out.push(withType(s, susType, `${s.roman}sus4`, 2));
      out.push(withType(s, s.type, s.roman, 2));
      return;
    }
    if ((genre === 'pop' || genre === 'emotional') && s.type === 'maj' && (s.roman === 'I' || s.roman === 'IV') && rng() < 0.2) {
      out.push(withType(s, 'add9', `${s.roman}add9`));
      return;
    }
    if (genre === 'jazz' && !isLast && idx === steps.length - 1 && s.iv === 'P1' && beats === 4 && steps[idx - 1]?.iv === 'P1') {
      out.push(withType(s, s.type, s.roman, 2));
      out.push(mode === 'major' ? { iv: 'M6', type: '7', roman: 'VI7', beats: 2 } : { iv: 'm6', type: 'maj7', roman: 'VImaj7', beats: 2 });
      return;
    }
    if (genre === 'lofi' && rng() < 0.3) {
      if (s.type === 'maj7') return void out.push(withType(s, 'maj9', s.roman.replace('maj7', 'maj9')));
      if (s.type === 'm7') return void out.push(withType(s, 'm9', s.roman.replace(/7$/, '9')));
    }
    out.push(s);
  });
  return out;
}

function trimToBeats(steps: TemplateStep[], totalBeats: number): TemplateStep[] {
  const out: TemplateStep[] = [];
  let used = 0;
  for (const s of steps) {
    if (used >= totalBeats) break;
    const b = Math.min(s.beats ?? 4, totalBeats - used);
    out.push({ ...s, beats: b });
    used += b;
  }
  return out;
}

export interface GenerateOptions {
  key: string;
  mode: Mode;
  genre: Genre;
  bars: number;
  seed?: number;
  /** blues only: IV7 in bar 2 */
  quickChange?: boolean;
}

export function generateProgression(opts: GenerateOptions): Progression {
  const seed = opts.seed ?? randomSeed();
  const rng = makeRng(seed);
  const { key, mode, genre } = opts;
  const allowed = supportedBars(genre);
  const bars = allowed.includes(opts.bars) ? opts.bars : allowed.includes(12) ? 12 : allowed[0];

  if (genre === 'blues') {
    const bar10V = mode === 'major' && bars !== 8 && rng() < 0.3;
    const steps = bluesSteps(mode, bars, { quickChange: !!opts.quickChange, bar10V });
    const label = `${mode === 'major' ? tr('{bars}-bar major blues', { bars }) : tr('{bars}-bar minor blues', { bars })}${opts.quickChange && bars !== 8 ? tr(' (quick change)') : ''}${bar10V ? tr(', V7 in bar 10') : ''}`;
    return { key, mode, genre, bars, chords: realizeSteps(key, steps), sources: [label], seed };
  }

  const pool = templatesFor(genre, mode);
  const pick = (exclude?: Template): Template => {
    const choices = pool.length > 1 && exclude ? pool.filter((t) => t.id !== exclude.id) : pool;
    return choices[Math.floor(rng() * choices.length)];
  };
  const A = pick();
  const B = pick(A);
  const sections = bars / 4;
  // Song-like forms built from 4-bar phrases (8-bar templates span two slots).
  const forms: Record<number, ('A' | 'B')[]> = {
    1: ['A'],
    2: rng() < 0.55 ? ['A', 'A'] : ['A', 'B'],
    3: rng() < 0.5 ? ['A', 'A', 'B'] : ['A', 'B', 'A'],
    4: ['A', 'A', 'B', 'A'],
  };
  const form = forms[sections] ?? ['A'];
  const steps: TemplateStep[] = [];
  const used = new Set<string>();
  form.forEach((letter, idx) => {
    const t = letter === 'A' ? A : B;
    // an 8-bar template can already fill the form; skip sections that would be trimmed away
    if (steps.reduce((a, s) => a + (s.beats ?? 4), 0) >= bars * 4) return;
    used.add(t.name);
    // keep the very first statement of A plain so the template is recognisable
    const plain = idx === 0;
    steps.push(...(plain ? t.steps : vary(t.steps, genre, mode, rng, idx === form.length - 1)));
  });
  const trimmed = trimToBeats(steps, bars * 4);
  return { key, mode, genre, bars, chords: realizeSteps(key, trimmed), sources: [...used], seed };
}

/** Rebuild a progression from stored chord symbols (saved progressions). */
export function progressionFromSymbols(p: { key: string; mode: Mode; genre: string; chords: string[]; romans: string[]; beats?: number[] }): Progression {
  const chords: ProgChord[] = [];
  let beat = 0;
  p.chords.forEach((sym, idx) => {
    const chord = parseChordSymbol(sym);
    if (!chord) return;
    const beats = p.beats?.[idx] ?? 4;
    chords.push({ symbol: chord.symbol, roman: p.romans[idx] ?? '', chord, beats, startBeat: beat });
    beat += beats;
  });
  const genre = (['pop', 'emotional', 'rock', 'jazz', 'blues', 'lofi'] as Genre[]).includes(p.genre as Genre) ? (p.genre as Genre) : 'pop';
  return { key: p.key, mode: p.mode, genre, bars: Math.ceil(beat / 4), chords, sources: [tr('Saved progression')], seed: 0 };
}

/** Group chords by bar for display (chords never straddle a bar line in our templates). */
export function chordsByBar(chords: ProgChord[], bars: number): { bar: number; items: { chord: ProgChord; index: number }[] }[] {
  const out = Array.from({ length: bars }, (_, bar) => ({ bar, items: [] as { chord: ProgChord; index: number }[] }));
  chords.forEach((c, index) => {
    const bar = Math.floor(c.startBeat / 4);
    if (out[bar]) out[bar].items.push({ chord: c, index });
  });
  return out;
}
