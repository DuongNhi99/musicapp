import { describe, expect, it } from 'vitest';
import { checkFrettedChord, checkPianoChord } from './chordCheck';
import { SURFACE_TUNING } from '@/data/courses/shapes';

const G = SURFACE_TUNING.guitar;
const U = SURFACE_TUNING.ukulele;

describe('checkPianoChord', () => {
  it('accepts any inversion of the right pitch classes', () => {
    expect(checkPianoChord([60, 64, 67], 'C').ok).toBe(true);
    expect(checkPianoChord([52, 55, 60], 'C').ok).toBe(true);
    expect(checkPianoChord([47, 50, 55], 'G').ok).toBe(true);
  });
  it('reports missing and extra notes with correct spelling', () => {
    const r = checkPianoChord([62, 65, 69], 'D');
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(['F♯']);
    expect(r.extra).toEqual(['F']);
    expect(checkPianoChord([60, 64], 'C').missing).toEqual(['G']);
    expect(checkPianoChord([], 'C').ok).toBe(false);
  });
});

describe('checkFrettedChord', () => {
  it('accepts standard open shapes', () => {
    expect(checkFrettedChord([0, 2, 2, 0, 0, 0], G, 'Em').ok).toBe(true);
    expect(checkFrettedChord([null, 3, 2, 0, 1, 0], G, 'C').ok).toBe(true);
    expect(checkFrettedChord([3, 2, 0, 0, 0, 3], G, 'G').ok).toBe(true);
    expect(checkFrettedChord([null, null, 0, 2, 3, 2], G, 'D').ok).toBe(true);
  });
  it('flags a wrong bass note (D with the open A string)', () => {
    const r = checkFrettedChord([null, 0, 0, 2, 3, 2], G, 'D');
    expect(r.ok).toBe(false);
    expect(r.wrongBass).toBe('A');
  });
  it('flags C with the low E ringing (E is a chord tone, but the bass is wrong)', () => {
    const r = checkFrettedChord([0, 3, 2, 0, 1, 0], G, 'C');
    expect(r.ok).toBe(false);
    expect(r.wrongBass).toBe('E');
  });
  it('flags wrong frets', () => {
    const r = checkFrettedChord([null, 0, 2, 2, 2, 0], G, 'Am');
    expect(r.ok).toBe(false);
    expect(r.extra).toEqual(['C♯']);
    expect(r.missing).toEqual(['C']);
  });
  it('requires three strings', () => {
    expect(checkFrettedChord([null, null, null, null, 1, 0], G, 'C').tooFew).toBe(true);
  });
  it('does not enforce the bass on re-entrant ukulele', () => {
    expect(checkFrettedChord([0, 0, 0, 3], U, 'C', true).ok).toBe(true);
    expect(checkFrettedChord([2, 0, 1, 0], U, 'F', true).ok).toBe(true);
    expect(checkFrettedChord([0, 2, 3, 2], U, 'G', true).ok).toBe(true);
  });
});
