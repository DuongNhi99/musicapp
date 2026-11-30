import { describe, expect, it } from 'vitest';
import { GENERATED_TRACKS } from '@/data/backing-tracks/tracks.generated';
import { beatInfoAt, chordIndexAt, snapToBar, splitAtWraps, transposeChord, transposeKey, wrapCount, wrapPointsIn, wrapRaw } from './timing';

const blues = GENERATED_TRACKS.find((t) => t.id === 'front-porch-shuffle')!;
const waltz = GENERATED_TRACKS.find((t) => t.id === 'meadow-waltz-acoustic')!;

describe('generated metadata', () => {
  it('has exact, self-consistent durations and chord timelines', () => {
    for (const t of GENERATED_TRACKS) {
      const barSec = (60 / t.bpm) * t.timeSignature[0];
      expect(t.durationSec).toBeCloseTo(t.bars * barSec, 5);
      const beats = t.chords.reduce((a, c) => a + c.durationBeats, 0);
      expect(beats).toBe(t.bars * t.timeSignature[0]);
      expect(t.mix.file).toMatch(/^audio\/tracks\//);
      for (const s of t.stems) expect(s.file).toMatch(new RegExp(`^audio/tracks/${t.id}/`));
    }
    expect(GENERATED_TRACKS.filter((t) => t.stems.length).length).toBeGreaterThanOrEqual(2);
  });
});

describe('beat grid', () => {
  it('maps track time to bar/beat (4/4 and 3/4)', () => {
    // 90 BPM → beat = 0.6667 s
    expect(beatInfoAt(blues, 0)).toMatchObject({ bar: 0, beat: 0 });
    expect(beatInfoAt(blues, 0.7)).toMatchObject({ bar: 0, beat: 1 });
    expect(beatInfoAt(blues, 2.7)).toMatchObject({ bar: 1, beat: 0 });
    // 96 BPM 3/4 → bar = 1.875 s
    expect(beatInfoAt(waltz, 1.9)).toMatchObject({ bar: 1, beat: 0 });
    expect(snapToBar(waltz, 3.0)).toBeCloseTo(1.875, 6);
  });

  it('finds the sounding chord', () => {
    expect(blues.chords[chordIndexAt(blues, 0.1)].symbol).toBe('A7');
    expect(blues.chords[chordIndexAt(blues, 2.8)].symbol).toBe('D7'); // quick change in bar 2
    expect(blues.chords[chordIndexAt(blues, 31.9)].symbol).toBe('E7'); // turnaround
  });
});

describe('loop mapping (native loop semantics)', () => {
  const loop = { start: 4, end: 8 };
  it('wraps raw playhead positions', () => {
    expect(wrapRaw(3, loop)).toBe(3); // before loop start: plays through
    expect(wrapRaw(7.5, loop)).toBe(7.5);
    expect(wrapRaw(8, loop)).toBe(4);
    expect(wrapRaw(13, loop)).toBe(5);
    expect(wrapCount(7.9, loop)).toBe(0);
    expect(wrapCount(8, loop)).toBe(1);
    expect(wrapCount(16.5, loop)).toBe(3);
  });
  it('finds loop jump points and splits windows at them', () => {
    expect(wrapPointsIn(7.9, 8.1, loop)).toEqual([{ raw: 8, count: 1 }]);
    expect(wrapPointsIn(8.1, 11.9, loop)).toEqual([]);
    const segs = splitAtWraps(7.5, 8.5, loop);
    expect(segs).toHaveLength(2);
    expect(segs[0]).toMatchObject({ rawStart: 7.5, rawEnd: 8, trackStart: 7.5 });
    expect(segs[1]).toMatchObject({ rawStart: 8, rawEnd: 8.5, trackStart: 4 });
    expect(splitAtWraps(1, 2, null)).toEqual([{ rawStart: 1, rawEnd: 2, trackStart: 1 }]);
  });
});

describe('transpose display', () => {
  it('spells keys and chords for the new key', () => {
    expect(transposeKey('A', 'major', 1)).toBe('Bb');
    expect(transposeKey('E', 'minor', -2)).toBe('D');
    expect(transposeChord('A7', 1, 'A', 'major')).toBe('Bb7');
    expect(transposeChord('B7#9', 2, 'E', 'minor')).toBe('C#7#9');
    expect(transposeChord('Cm7', 0, 'Bb', 'major')).toBe('Cm7');
  });
});
