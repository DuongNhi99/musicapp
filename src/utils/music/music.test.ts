import { describe, expect, it } from 'vitest';
import { buildChord, detectChord, parseChordSymbol, chordPitchClasses } from './chords';
import { scaleNotes, stepPattern } from './scales';
import { diatonicChords } from './keys';
import { midiToFreq, nameToMidi, midiToName, freqToMidi, pitchClass } from './notes';
import { generateVoicings } from './fretVoicings';
import { tuningMidi, TUNING_BY_ID } from './tunings';

describe('notes', () => {
  it('maps MIDI and frequency', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
    expect(freqToMidi(82.4069)).toBeCloseTo(40, 3);
    expect(nameToMidi('C4')).toBe(60);
    expect(nameToMidi('Cb4')).toBe(59);
    expect(nameToMidi('E2')).toBe(40);
    expect(midiToName(61)).toBe('C#4');
    expect(midiToName(61, true)).toBe('Db4');
    expect(pitchClass('E#')).toBe(5);
  });
});

describe('scales', () => {
  it('spells scales correctly', () => {
    expect(scaleNotes('F', 'major')).toEqual(['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
    expect(scaleNotes('F#', 'major')).toEqual(['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
    expect(scaleNotes('Eb', 'natural-minor')).toEqual(['Eb', 'F', 'Gb', 'Ab', 'Bb', 'Cb', 'Db']);
    expect(scaleNotes('A', 'harmonic-minor')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G#']);
    expect(scaleNotes('A', 'blues')).toEqual(['A', 'C', 'D', 'Eb', 'E', 'G']);
    expect(stepPattern('major')).toBe('W W H W W W H');
  });
});

describe('chords', () => {
  it('builds and parses chords', () => {
    expect(buildChord('Bb', 'maj7').notes).toEqual(['Bb', 'D', 'F', 'A']);
    expect(buildChord('B', 'dim7').notes).toEqual(['B', 'D', 'F', 'Ab']);
    expect(parseChordSymbol('F#m7')?.notes).toEqual(['F#', 'A', 'C#', 'E']);
    expect(parseChordSymbol('C/E')?.bass).toBe('E');
  });
  it('detects chords from MIDI', () => {
    expect(detectChord([60, 64, 67])).toBe('C');
    expect(detectChord([64, 67, 72])).toBe('C/E');
    expect(detectChord([57, 60, 64, 67])).toBe('Am7');
    expect(detectChord([62, 65, 69])).toBe('Dm');
  });
});

describe('keys', () => {
  it('builds diatonic chords', () => {
    expect(diatonicChords('G', 'major').map((d) => d.chord.symbol)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(diatonicChords('A', 'minor').map((d) => d.chord.symbol)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
  });
});

describe('fret voicings', () => {
  it('finds open C and G shapes in standard tuning', () => {
    const tuning = tuningMidi(TUNING_BY_ID['guitar-standard']);
    const c = buildChord('C', 'maj');
    const v = generateVoicings({ tuning, chordPcs: chordPitchClasses(c), rootPc: 0, limit: 10 });
    const keys = v.map((x) => x.frets.map((f) => (f === null ? 'x' : f)).join(''));
    expect(keys).toContain('x32010');
    const g = buildChord('G', 'maj');
    const vg = generateVoicings({ tuning, chordPcs: chordPitchClasses(g), rootPc: 7, limit: 10 });
    expect(vg.map((x) => x.frets.join(','))).toContain('3,2,0,0,0,3');
  });
});
