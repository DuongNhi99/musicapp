import { describe, expect, it } from 'vitest';
import { generateSightReading, type SightLevel } from './sightReading';
import { parseMusicXml } from './musicxml';
import { scaleNotes } from '@/utils/music/scales';
import { pitchClass } from '@/utils/music/notes';

describe('sight-reading generator', () => {
  for (const level of [1, 2, 3] as SightLevel[]) {
    it(`level ${level}: valid, in key, in range, tonic start/end (50 seeds)`, () => {
      for (let seed = 1; seed <= 50; seed++) {
        const p = generateSightReading(level, seed);
        const score = parseMusicXml(p.xml);
        const beatsPerBar = (p.timeSig[0] * 4) / p.timeSig[1];
        expect(score.measures.length).toBe(level === 3 ? 8 : 4);
        expect(score.measures.every((m) => Math.abs(m.lengthBeats - beatsPerBar) < 1e-6)).toBe(true);
        expect(score.totalBeats).toBeCloseTo(beatsPerBar * score.measures.length);
        expect(score.warnings).toEqual([]);
        const pcs = new Set(scaleNotes(p.key, 'major').map(pitchClass));
        expect(score.notes.every((n) => pcs.has(n.midi % 12))).toBe(true);
        const tonic = pitchClass(p.key);
        expect(score.notes[0].midi % 12).toBe(tonic);
        expect(score.notes[score.notes.length - 1].midi % 12).toBe(tonic);
        const span = Math.max(...score.notes.map((n) => n.midi)) - Math.min(...score.notes.map((n) => n.midi));
        expect(span).toBeLessThanOrEqual(level === 1 ? 7 : level === 2 ? 12 : 16);
        expect(score.tempos[0].bpm).toBe(p.bpm);
      }
    });
  }
  it('is deterministic per seed and varies across seeds', () => {
    expect(generateSightReading(2, 42).xml).toBe(generateSightReading(2, 42).xml);
    expect(generateSightReading(2, 42).xml).not.toBe(generateSightReading(2, 43).xml);
  });
  it('level 1 uses only C D E F G', () => {
    const p = generateSightReading(1, 7);
    expect(new Set(p.bars.flat().map((n) => n.step))).toEqual(new Set(p.bars.flat().map((n) => n.step).filter((s) => 'CDEFG'.includes(s))));
  });
});
