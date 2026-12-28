import { chordPitchClasses, parseChordSymbol } from '@/utils/music/chords';
import { mod, nameForPc, pitchClass, pitchClassOfMidi, pretty } from '@/utils/music/notes';
import { tr, trn } from '@/i18n';

/**
 * Pure verification of chord input from the on-screen piano / fretboard.
 * Used by the "Play the chord" exercise; tested in chordCheck.test.ts.
 */

export interface ChordCheckResult {
  ok: boolean;
  /** chord tones that are not sounding (spelled as in the chord) */
  missing: string[];
  /** sounding notes that do not belong to the chord */
  extra: string[];
  /** bass note problem (fretted instruments): lowest note is not the root */
  wrongBass?: string;
  tooFew?: boolean;
  message: string;
}

function spellPc(pc: number, chordNotes: string[]): string {
  const spelled = chordNotes.find((n) => pitchClass(n) === pc);
  return pretty(spelled ?? nameForPc(pc, chordNotes.some((n) => n.includes('b'))));
}

function compare(midis: number[], symbol: string): { missing: string[]; extra: string[]; rootPc: number; notes: string[] } {
  const chord = parseChordSymbol(symbol);
  if (!chord) throw new Error(`Unknown chord ${symbol}`);
  const want = new Set(chordPitchClasses(chord));
  const have = new Set(midis.map(pitchClassOfMidi));
  const missing = [...want].filter((p) => !have.has(p)).map((p) => spellPc(p, chord.notes));
  const extra = [...have].filter((p) => !want.has(p)).map((p) => spellPc(p, chord.notes));
  return { missing, extra, rootPc: pitchClass(chord.root), notes: chord.notes };
}

function describe(r: Omit<ChordCheckResult, 'message'>, symbol: string): string {
  if (r.ok) return tr('That’s {chord}!', { chord: pretty(symbol) });
  if (r.tooFew) return tr('Play at least three strings.');
  const parts: string[] = [];
  if (r.extra.length) parts.push(trn('{notes} is not in {chord}', '{notes} are not in {chord}', r.extra.length, { notes: r.extra.join(', '), chord: pretty(symbol) }));
  if (r.missing.length) parts.push(tr('missing {notes}', { notes: r.missing.join(', ') }));
  if (r.wrongBass) parts.push(tr('the lowest note should be the root — the lowest string you play is {note}', { note: r.wrongBass }));
  return parts.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.';
}

/** Piano: any voicing/inversion is accepted as long as the pitch classes match exactly. */
export function checkPianoChord(midis: number[], symbol: string): ChordCheckResult {
  const { missing, extra } = compare(midis, symbol);
  const ok = midis.length > 0 && !missing.length && !extra.length;
  const r = { ok, missing, extra };
  return { ...r, message: midis.length ? describe(r, symbol) : tr('Select some keys first.') };
}

/**
 * Fretted instruments: every sounding string must be a chord tone, every chord
 * tone must sound, at least three strings must ring, and (except on re-entrant
 * tunings) the lowest sounding note must be the root.
 */
export function checkFrettedChord(frets: (number | null)[], tuning: number[], symbol: string, reentrant = false): ChordCheckResult {
  const midis = frets.flatMap((f, i) => (f === null ? [] : [tuning[i] + f]));
  const { missing, extra, rootPc, notes } = compare(midis, symbol);
  const tooFew = midis.length < 3;
  let wrongBass: string | undefined;
  if (!reentrant && midis.length && !extra.length) {
    const low = Math.min(...midis);
    if (mod(low, 12) !== rootPc) wrongBass = spellPc(mod(low, 12), notes);
  }
  const ok = !tooFew && !missing.length && !extra.length && !wrongBass;
  const r = { ok, missing, extra, wrongBass, tooFew };
  return { ...r, message: describe(r, symbol) };
}
