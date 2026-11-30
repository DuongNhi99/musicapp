import { describe, expect, it } from 'vitest';
import { generateProgression, progressionFromSymbols, realizeSteps, supportedBars } from './generate';
import { bluesSteps, GENRES, TEMPLATE_BY_ID, TEMPLATES } from './templates';
import { buildPlan } from './playbackPlan';
import { progressionToMidi } from '@/services/midi/progressionExport';
import { scaleNotes } from '@/utils/music/scales';

const symbols = (id: string, key: string) => realizeSteps(key, TEMPLATE_BY_ID[id].steps).map((c) => c.symbol);

describe('progression templates — spelling', () => {
  it('Bb major pop/jazz/rock chords are spelled with flats', () => {
    expect(symbols('pop-axis', 'Bb')).toEqual(['Bb', 'F', 'Gm', 'Eb']);
    expect(symbols('pop-50s', 'Bb')).toEqual(['Bb', 'Gm', 'Eb', 'F']);
    expect(symbols('jazz-251', 'Bb')).toEqual(['Cm7', 'F7', 'Bbmaj7', 'Bbmaj7']);
    expect(symbols('rock-mixo', 'Bb')).toEqual(['Bb', 'Ab', 'Eb', 'Bb']);
    expect(symbols('rock-aeolian', 'Bb')).toEqual(['Bb', 'Gb', 'Ab', 'Bb']);
    expect(symbols('rock-mixo', 'G')).toEqual(['G', 'F', 'C', 'G']);
  });

  it('every diatonic major template stays inside the Bb major scale', () => {
    const scale = new Set(scaleNotes('Bb', 'major'));
    for (const t of TEMPLATES.filter((x) => x.mode === 'major' && (x.genre === 'pop' || x.genre === 'emotional'))) {
      for (const c of realizeSteps('Bb', t.steps)) for (const n of c.chord.notes) expect(scale.has(n), `${t.id}: ${c.symbol} note ${n}`).toBe(true);
    }
  });

  it('E minor uses natural-minor chords with a harmonic-minor dominant', () => {
    expect(symbols('pop-m-epic', 'E')).toEqual(['Em', 'C', 'G', 'D']);
    const classic = realizeSteps('E', TEMPLATE_BY_ID['emo-m-classic'].steps);
    expect(classic.map((c) => c.symbol)).toEqual(['Em', 'Am', 'B7', 'Em']);
    expect(classic[2].chord.notes).toEqual(['B', 'D#', 'F#', 'A']);
    expect(classic.map((c) => c.roman)).toEqual(['i', 'iv', 'V7', 'i']);
    expect(symbols('emo-m-andalusian', 'E')).toEqual(['Em', 'D', 'C', 'B']);
    const jazz = realizeSteps('E', TEMPLATE_BY_ID['jazz-m-251'].steps);
    expect(jazz.map((c) => c.symbol)).toEqual(['F#m7b5', 'B7', 'Em7', 'Em7']);
    expect(jazz[0].chord.notes).toEqual(['F#', 'A', 'C', 'E']);
  });

  it('every genre offers templates in both modes', () => {
    for (const g of GENRES.filter((x) => x.id !== 'blues')) {
      expect(TEMPLATES.some((t) => t.genre === g.id && t.mode === 'major')).toBe(true);
      expect(TEMPLATES.some((t) => t.genre === g.id && t.mode === 'minor')).toBe(true);
    }
  });
});

describe('blues forms', () => {
  it('12-bar major blues layout', () => {
    const plain = realizeSteps('A', bluesSteps('major', 12, { quickChange: false })).map((c) => c.symbol);
    expect(plain).toEqual(['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7']);
    const quick = realizeSteps('A', bluesSteps('major', 12, { quickChange: true })).map((c) => c.symbol);
    expect(quick[1]).toBe('D7');
  });

  it('12-bar minor blues uses i7, iv7, bVI7, V7', () => {
    const s = realizeSteps('C', bluesSteps('minor', 12, { quickChange: false })).map((c) => c.symbol);
    expect(s).toEqual(['Cm7', 'Cm7', 'Cm7', 'Cm7', 'Fm7', 'Fm7', 'Cm7', 'Cm7', 'Ab7', 'G7', 'Cm7', 'G7']);
  });

  it('blues supports 8/12/16 bars only', () => {
    expect(supportedBars('blues')).toEqual([8, 12, 16]);
    expect(generateProgression({ key: 'E', mode: 'major', genre: 'blues', bars: 4, seed: 1 }).bars).toBe(12);
  });
});

describe('generateProgression', () => {
  it('fills exactly the requested number of bars for every genre/mode', () => {
    for (const g of GENRES) {
      for (const mode of ['major', 'minor'] as const) {
        for (const bars of supportedBars(g.id)) {
          for (let seed = 1; seed < 15; seed++) {
            const p = generateProgression({ key: mode === 'major' ? 'Bb' : 'E', mode, genre: g.id, bars, seed });
            const beats = p.chords.reduce((a, c) => a + c.beats, 0);
            expect(beats, `${g.id} ${mode} ${bars}`).toBe(bars * 4);
            expect(p.bars).toBe(bars);
            // no chord straddles a bar line
            for (const c of p.chords) expect(Math.floor(c.startBeat / 4)).toBe(Math.floor((c.startBeat + c.beats - 1) / 4));
          }
        }
      }
    }
  });

  it('is deterministic for a seed', () => {
    const a = generateProgression({ key: 'D', mode: 'major', genre: 'pop', bars: 16, seed: 42 });
    const b = generateProgression({ key: 'D', mode: 'major', genre: 'pop', bars: 16, seed: 42 });
    expect(a.chords.map((c) => c.symbol)).toEqual(b.chords.map((c) => c.symbol));
  });

  it('round-trips through saved symbols', () => {
    const a = generateProgression({ key: 'Eb', mode: 'major', genre: 'lofi', bars: 8, seed: 7 });
    const b = progressionFromSymbols({ key: 'Eb', mode: 'major', genre: 'lofi', chords: a.chords.map((c) => c.symbol), romans: a.chords.map((c) => c.roman), beats: a.chords.map((c) => c.beats) });
    expect(b.chords.map((c) => c.symbol)).toEqual(a.chords.map((c) => c.symbol));
    expect(b.bars).toBe(8);
  });
});

describe('playback plan & MIDI export', () => {
  it('plan loop length matches bars and tempo', () => {
    const p = generateProgression({ key: 'C', mode: 'major', genre: 'pop', bars: 4, seed: 3 });
    const plan = buildPlan(p.chords, { bpm: 120, genre: 'pop', style: 'keys' });
    expect(plan.loopLen).toBeCloseTo(8);
    expect(plan.events.filter((e) => e.kind === 'mark')).toHaveLength(p.chords.length);
    expect(plan.events.every((e) => e.offset >= 0 && e.offset < plan.loopLen)).toBe(true);
  });

  it('writes a valid MIDI file', () => {
    const bytes = progressionToMidi({ bpm: 90, chords: [{ notes: [60, 64, 67], bass: 36, beats: 4, symbol: 'C' }], includeBass: true });
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
  });
});
