import { describe, expect, it } from 'vitest';
import { diatonicChords } from './keys';
import { countPlayable, fitToLyre, LYRE_KEYS, LYRE_MODELS, lyreChord, lyreRetuning, lyreStrings } from './lyre';
import { pitchClass, pitchClassOfMidi } from './notes';

const names = (...a: Parameters<typeof lyreStrings>) => lyreStrings(...a).map((s) => s.name);

describe('lyre strings', () => {
  it('every size has as many strings as its name says, in every key', () => {
    for (const m of LYRE_MODELS)
      for (const key of LYRE_KEYS) {
        const s = lyreStrings(m.size, key);
        expect(s.length, `${m.size} ${key}`).toBe(Number(m.size));
        for (let i = 1; i < s.length; i++) expect(s[i].midi).toBeGreaterThan(s[i - 1].midi);
      }
  });

  it('spans the factory range in C', () => {
    expect(names('16')).toEqual(['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5']);
    expect(names('10')).toEqual(['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']);
    expect([names('24')[0], names('24').at(-1)]).toEqual(['D3', 'F6']);
  });

  it('retunes by letter and spells the key correctly', () => {
    expect(names('7', 'D')).toEqual(['C#4', 'D4', 'E4', 'F#4', 'G4', 'A4', 'B4']);
    expect(names('7', 'Bb')).toEqual(['C4', 'D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4']);
    expect(lyreRetuning('C')).toEqual([]);
    expect(lyreRetuning('D')).toEqual(['F#', 'C#']);
    expect(lyreRetuning('F')).toEqual(['Bb']);
  });
});

describe('lyre chords', () => {
  it('finds a complete diatonic triad on every size and key', () => {
    for (const m of LYRE_MODELS)
      for (const key of LYRE_KEYS)
        for (const { chord } of diatonicChords(key, 'major')) {
          const notes = lyreChord(lyreStrings(m.size, key), chord.notes);
          expect([...new Set(notes.map(pitchClassOfMidi))].sort(), `${m.size} ${key} ${chord.symbol}`).toEqual(chord.notes.map(pitchClass).sort());
        }
  });

  it('starts on the root when there is room and falls back to an inversion', () => {
    expect(lyreChord(lyreStrings('16'), ['C', 'E', 'G'])).toEqual([60, 64, 67, 72]);
    expect(lyreChord(lyreStrings('7'), ['A', 'C', 'E'])).toEqual([60, 64, 69]);
  });

  it('refuses a chord the tuning cannot play', () => {
    expect(lyreChord(lyreStrings('16'), ['D', 'F#', 'A'])).toEqual([]);
  });
});

describe('fitting music to a lyre', () => {
  it('leaves music alone when it already fits', () => {
    expect(fitToLyre([60, 62, 64, 65, 67], '16')).toEqual({ key: 'C', transpose: 0, playable: 5, total: 5 });
  });

  it('prefers transposing over retuning', () => {
    // G major scale from G4: fits C tuning after moving down a fifth
    const fit = fitToLyre([67, 69, 71, 72, 74, 76, 78, 79], '16');
    expect(fit.key).toBe('C');
    expect(fit.playable).toBe(8);
    expect(countPlayable([67, 69, 71, 72, 74, 76, 78, 79], lyreStrings('16'), fit.transpose)).toBe(8);
  });

  it('reports honestly when notes remain out of reach', () => {
    const chromatic = Array.from({ length: 12 }, (_, i) => 60 + i);
    expect(fitToLyre(chromatic, '24')).toMatchObject({ playable: 7, total: 12 });
  });
});
