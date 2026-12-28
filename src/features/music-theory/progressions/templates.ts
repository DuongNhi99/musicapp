import type { Mode } from '@/utils/music/keys';
import { tr } from '@/i18n';

/**
 * Curated progression templates. Every chord is expressed relative to the
 * tonic as an interval id (e.g. 'P5' = 5th degree, 'm7' = ♭VII) plus a chord
 * type id from `CHORD_TYPES`. Roots are realised with `transposeName`, so the
 * letter spelling is always correct (B♭ major → E♭, not D♯; E minor V7 → B7
 * with D♯).
 *
 * Minor-key dominants use the harmonic-minor raised 7th (major V / V7), which
 * is how they are actually played in pop, classical and jazz.
 */

export type Genre = 'pop' | 'emotional' | 'rock' | 'jazz' | 'blues' | 'lofi';

export const GENRES: { id: Genre; label: string; blurb: string }[] = [
  { id: 'pop', label: tr('Pop'), blurb: tr('Diatonic four-chord loops that carry most of the charts.') },
  { id: 'emotional', label: tr('Emotional'), blurb: tr('Starts on or leans into minor chords; ballads and film moments.') },
  { id: 'rock', label: tr('Classic Rock'), blurb: tr('Borrowed ♭VII / ♭VI chords and I–IV–V drive.') },
  { id: 'jazz', label: tr('Jazz'), blurb: tr('Seventh chords, ii–V–I motion and turnarounds.') },
  { id: 'blues', label: tr('Blues'), blurb: tr('8, 12 and 16-bar dominant-7th forms.') },
  { id: 'lofi', label: tr('Lo-fi'), blurb: tr('Lazy maj7, m7 and 9th colours over a swung beat.') },
];

export const GENRE_LABEL: Record<Genre, string> = Object.fromEntries(GENRES.map((g) => [g.id, g.label])) as Record<Genre, string>;

export interface TemplateStep {
  /** interval from the tonic to the chord root */
  iv: string;
  /** chord type id (see CHORD_TYPES) */
  type: string;
  roman: string;
  /** length in beats (4/4). Defaults to 4 = one bar. */
  beats?: number;
}

export interface Template {
  id: string;
  name: string;
  genre: Genre;
  mode: Mode;
  steps: TemplateStep[];
}

const st = (iv: string, type: string, roman: string, beats = 4): TemplateStep => ({ iv, type, roman, beats });

/* Major-key degrees */
const I = st('P1', 'maj', 'I');
const ii = st('M2', 'min', 'ii');
const iii = st('M3', 'min', 'iii');
const IV = st('P4', 'maj', 'IV');
const V = st('P5', 'maj', 'V');
const vi = st('M6', 'min', 'vi');
const bVI = st('m6', 'maj', '♭VI');
const bVII = st('m7', 'maj', '♭VII');

/* Minor-key degrees (natural minor + harmonic-minor dominant) */
const i = st('P1', 'min', 'i');
const iv = st('P4', 'min', 'iv');
const v = st('P5', 'min', 'v');
const Vh = st('P5', 'maj', 'V');
const V7h = st('P5', '7', 'V7');
const III = st('m3', 'maj', 'III');
const VI = st('m6', 'maj', 'VI');
const VII = st('m7', 'maj', 'VII');
const IVdor = st('P4', 'maj', 'IV');

export const TEMPLATES: Template[] = [
  /* ---------- Pop ---------- */
  { id: 'pop-axis', name: 'I–V–vi–IV', genre: 'pop', mode: 'major', steps: [I, V, vi, IV] },
  { id: 'pop-sensitive', name: 'vi–IV–I–V', genre: 'pop', mode: 'major', steps: [vi, IV, I, V] },
  { id: 'pop-50s', name: 'I–vi–IV–V (’50s)', genre: 'pop', mode: 'major', steps: [I, vi, IV, V] },
  { id: 'pop-anthem', name: 'I–IV–vi–V', genre: 'pop', mode: 'major', steps: [I, IV, vi, V] },
  { id: 'pop-lift', name: 'IV–I–V–vi', genre: 'pop', mode: 'major', steps: [IV, I, V, vi] },
  { id: 'pop-circle', name: 'vi–ii–V–I (circle)', genre: 'pop', mode: 'major', steps: [vi, ii, V, I] },
  { id: 'pop-m-epic', name: 'i–VI–III–VII', genre: 'pop', mode: 'minor', steps: [i, VI, III, VII] },
  { id: 'pop-m-rock', name: 'i–VII–VI–VII', genre: 'pop', mode: 'minor', steps: [i, VII, VI, VII] },
  { id: 'pop-m-rise', name: 'VI–VII–i–i', genre: 'pop', mode: 'minor', steps: [VI, VII, i, i] },
  { id: 'pop-m-cadence', name: 'i–iv–VI–V', genre: 'pop', mode: 'minor', steps: [i, iv, VI, Vh] },

  /* ---------- Emotional ---------- */
  { id: 'emo-sensitive', name: 'vi–IV–I–V', genre: 'emotional', mode: 'major', steps: [vi, IV, I, V] },
  { id: 'emo-iii', name: 'I–iii–vi–IV', genre: 'emotional', mode: 'major', steps: [I, iii, vi, IV] },
  { id: 'emo-royal', name: 'IV–V–iii–vi (Royal Road)', genre: 'emotional', mode: 'major', steps: [IV, V, iii, vi] },
  { id: 'emo-canon', name: 'I–V–vi–iii–IV–I–IV–V (Canon)', genre: 'emotional', mode: 'major', steps: [I, V, vi, iii, IV, I, IV, V] },
  { id: 'emo-m-epic', name: 'i–VI–III–VII', genre: 'emotional', mode: 'minor', steps: [i, VI, III, VII] },
  { id: 'emo-m-circle', name: 'i–iv–VII–III', genre: 'emotional', mode: 'minor', steps: [i, iv, VII, III] },
  { id: 'emo-m-cadence', name: 'i–VI–iv–V', genre: 'emotional', mode: 'minor', steps: [i, VI, iv, Vh] },
  { id: 'emo-m-andalusian', name: 'i–VII–VI–V (Andalusian)', genre: 'emotional', mode: 'minor', steps: [i, VII, VI, Vh] },
  { id: 'emo-m-classic', name: 'i–iv–V7–i', genre: 'emotional', mode: 'minor', steps: [i, iv, V7h, i] },

  /* ---------- Classic Rock ---------- */
  { id: 'rock-mixo', name: 'I–♭VII–IV–I', genre: 'rock', mode: 'major', steps: [I, bVII, IV, I] },
  { id: 'rock-145', name: 'I–IV–V–IV', genre: 'rock', mode: 'major', steps: [I, IV, V, IV] },
  { id: 'rock-aeolian', name: 'I–♭VI–♭VII–I', genre: 'rock', mode: 'major', steps: [I, bVI, bVII, I] },
  { id: 'rock-1415', name: 'I–IV–I–V', genre: 'rock', mode: 'major', steps: [I, IV, I, V] },
  { id: 'rock-m-1', name: 'i–VII–VI–VII', genre: 'rock', mode: 'minor', steps: [i, VII, VI, VII] },
  { id: 'rock-m-2', name: 'i–VI–VII–i', genre: 'rock', mode: 'minor', steps: [i, VI, VII, i] },
  { id: 'rock-m-dorian', name: 'i–III–VII–IV (Dorian IV)', genre: 'rock', mode: 'minor', steps: [i, III, VII, IVdor] },
  { id: 'rock-m-aeolian', name: 'i–iv–v–i', genre: 'rock', mode: 'minor', steps: [i, iv, v, i] },

  /* ---------- Jazz ---------- */
  { id: 'jazz-251', name: 'ii7–V7–Imaj7', genre: 'jazz', mode: 'major', steps: [st('M2', 'm7', 'ii7'), st('P5', '7', 'V7'), st('P1', 'maj7', 'Imaj7'), st('P1', 'maj7', 'Imaj7')] },
  { id: 'jazz-1625', name: 'Imaj7–vi7–ii7–V7', genre: 'jazz', mode: 'major', steps: [st('P1', 'maj7', 'Imaj7'), st('M6', 'm7', 'vi7'), st('M2', 'm7', 'ii7'), st('P5', '7', 'V7')] },
  { id: 'jazz-3625', name: 'iii7–vi7–ii7–V7', genre: 'jazz', mode: 'major', steps: [st('M3', 'm7', 'iii7'), st('M6', 'm7', 'vi7'), st('M2', 'm7', 'ii7'), st('P5', '7', 'V7')] },
  { id: 'jazz-rhythm', name: 'Imaj7–VI7–ii7–V7', genre: 'jazz', mode: 'major', steps: [st('P1', 'maj7', 'Imaj7'), st('M6', '7', 'VI7'), st('M2', 'm7', 'ii7'), st('P5', '7', 'V7')] },
  { id: 'jazz-m-251', name: 'iiø7–V7–i7', genre: 'jazz', mode: 'minor', steps: [st('M2', 'm7b5', 'iiø7'), st('P5', '7', 'V7'), st('P1', 'm7', 'i7'), st('P1', 'm7', 'i7')] },
  { id: 'jazz-m-1425', name: 'i7–iv7–iiø7–V7', genre: 'jazz', mode: 'minor', steps: [st('P1', 'm7', 'i7'), st('P4', 'm7', 'iv7'), st('M2', 'm7b5', 'iiø7'), st('P5', '7', 'V7')] },
  { id: 'jazz-m-1625', name: 'i7–VImaj7–iiø7–V7', genre: 'jazz', mode: 'minor', steps: [st('P1', 'm7', 'i7'), st('m6', 'maj7', 'VImaj7'), st('M2', 'm7b5', 'iiø7'), st('P5', '7', 'V7')] },

  /* ---------- Lo-fi ---------- */
  { id: 'lofi-descend', name: 'IVmaj7–iii7–ii7–Imaj7', genre: 'lofi', mode: 'major', steps: [st('P4', 'maj7', 'IVmaj7'), st('M3', 'm7', 'iii7'), st('M2', 'm7', 'ii7'), st('P1', 'maj7', 'Imaj7')] },
  { id: 'lofi-float', name: 'Imaj7–iii7–vi9–IVmaj7', genre: 'lofi', mode: 'major', steps: [st('P1', 'maj7', 'Imaj7'), st('M3', 'm7', 'iii7'), st('M6', 'm9', 'vi9'), st('P4', 'maj7', 'IVmaj7')] },
  { id: 'lofi-251', name: 'ii9–V9–Imaj9–vi7', genre: 'lofi', mode: 'major', steps: [st('M2', 'm9', 'ii9'), st('P5', '9', 'V9'), st('P1', 'maj9', 'Imaj9'), st('M6', 'm7', 'vi7')] },
  { id: 'lofi-sus', name: 'vi9–IVmaj7–Imaj7–V7sus4', genre: 'lofi', mode: 'major', steps: [st('M6', 'm9', 'vi9'), st('P4', 'maj7', 'IVmaj7'), st('P1', 'maj7', 'Imaj7'), st('P5', '7sus4', 'V7sus4')] },
  { id: 'lofi-m-circle', name: 'i9–iv7–VII7–IIImaj7', genre: 'lofi', mode: 'minor', steps: [st('P1', 'm9', 'i9'), st('P4', 'm7', 'iv7'), st('m7', '7', 'VII7'), st('m3', 'maj7', 'IIImaj7')] },
  { id: 'lofi-m-cadence', name: 'i7–VImaj7–iv9–V7', genre: 'lofi', mode: 'minor', steps: [st('P1', 'm7', 'i7'), st('m6', 'maj7', 'VImaj7'), st('P4', 'm9', 'iv9'), st('P5', '7', 'V7')] },
  { id: 'lofi-m-drift', name: 'i9–VImaj7–IIImaj7–VII7', genre: 'lofi', mode: 'minor', steps: [st('P1', 'm9', 'i9'), st('m6', 'maj7', 'VImaj7'), st('m3', 'maj7', 'IIImaj7'), st('m7', '7', 'VII7')] },
];

export const TEMPLATE_BY_ID: Record<string, Template> = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

export function templatesFor(genre: Genre, mode: Mode): Template[] {
  return TEMPLATES.filter((t) => t.genre === genre && t.mode === mode);
}

/* ---------- Blues forms (generated, not looped templates) ---------- */

export const BLUES_BARS = [8, 12, 16] as const;

/**
 * Blues forms. Major: dominant 7ths on I, IV, V. Minor: i7, iv7, with ♭VI7–V7
 * in bars 9–10 (the classic minor-blues cadence).
 *
 * - 8-bar:  I | V | IV | IV | I | V | I | V   ("Key to the Highway" shape)
 * - 12-bar: I | I(IV) | I | I | IV | IV | I | I | V | IV | I | V
 * - 16-bar: the 12-bar with the opening tonic section doubled to 8 bars
 */
export function bluesSteps(mode: Mode, bars: number, opts: { quickChange: boolean; bar10V?: boolean }): TemplateStep[] {
  const maj = mode === 'major';
  const one = maj ? st('P1', '7', 'I7') : st('P1', 'm7', 'i7');
  const four = maj ? st('P4', '7', 'IV7') : st('P4', 'm7', 'iv7');
  const five = st('P5', '7', 'V7');
  const six = st('m6', '7', '♭VI7');
  const q = opts.quickChange ? four : one;
  if (bars === 8) return maj ? [one, five, four, four, one, five, one, five] : [one, four, one, one, six, five, one, five];
  const nine = maj ? five : six;
  const ten = maj ? (opts.bar10V ? five : four) : five;
  const tail = [four, four, one, one, nine, ten, one, five];
  if (bars === 16) return [one, q, one, one, one, one, one, one, ...tail];
  return [one, q, one, one, ...tail];
}
