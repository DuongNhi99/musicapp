import { describe, expect, it } from 'vitest';
import { getInterval } from '@/utils/music/intervals';
import {
  chordTypesFor,
  checkDictation,
  DICTATION_RANGE,
  dictationLength,
  intervalIdsFor,
  makeQuestion,
  notePcsFor,
  playbackMidis,
  RHYTHM_POOLS,
  rhythmOnsets,
  rhythmOptionCount,
  rhythmUnits,
  type ChoiceQuestion,
  type Difficulty,
  type DictationQuestion,
  type IntervalDirection,
} from './questions';

/** deterministic PRNG so failures are reproducible */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const DIFFS: Difficulty[] = ['easy', 'medium', 'hard'];

describe('interval questions', () => {
  for (const dir of ['ascending', 'descending', 'harmonic'] as IntervalDirection[]) {
    it(`produce the correct semitone distance (${dir})`, () => {
      const rng = seeded(42);
      for (const d of DIFFS) {
        for (let i = 0; i < 60; i++) {
          const q = makeQuestion('interval', d, { direction: dir }, rng) as ChoiceQuestion;
          const midis = playbackMidis(q.playback);
          expect(midis).toHaveLength(2);
          const answerId = q.options[q.answer].id;
          expect(intervalIdsFor(d)).toContain(answerId);
          expect(Math.abs(midis[1] - midis[0])).toBe(getInterval(answerId).semitones);
          if (dir === 'ascending') expect(midis[1]).toBeGreaterThan(midis[0]);
          if (dir === 'descending') expect(midis[1]).toBeLessThan(midis[0]);
          // every option's comparison sound has its own interval size
          q.options.forEach((o) => {
            const m = playbackMidis(o.playback);
            expect(Math.abs(m[1] - m[0])).toBe(getInterval(o.id).semitones);
          });
        }
      }
    });
  }
});

describe('chord quality', () => {
  it('option sets grow with difficulty', () => {
    expect(chordTypesFor('easy')).toEqual(['maj', 'min']);
    expect(chordTypesFor('medium')).toEqual(['maj', 'min', 'dim', 'aug']);
    expect(chordTypesFor('hard')).toEqual(['maj', 'min', 'dim', 'aug', 'maj7', '7', 'm7', 'm7b5', 'dim7']);
  });

  it('sounds the chord of the correct answer', () => {
    const rng = seeded(7);
    const shapes: Record<string, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], maj7: [0, 4, 7, 11], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9] };
    for (let i = 0; i < 50; i++) {
      const q = makeQuestion('chord', 'hard', {}, rng) as ChoiceQuestion;
      expect(q.options).toHaveLength(9);
      const block = q.playback.kind === 'notes' ? q.playback.events[0].midis : [];
      expect(block.map((m) => m - block[0])).toEqual(shapes[q.options[q.answer].id]);
    }
  });
});

describe('note identification', () => {
  it('answer matches the sounding pitch class', () => {
    const rng = seeded(3);
    for (const d of DIFFS) {
      for (let i = 0; i < 40; i++) {
        const q = makeQuestion('note', d, { reference: true }, rng) as ChoiceQuestion;
        const midis = playbackMidis(q.playback);
        expect(midis[0]).toBe(60); // reference C4
        const target = midis[midis.length - 1];
        expect(q.options).toHaveLength(notePcsFor(d).length);
        expect(q.options[q.answer].id).toBe(`pc${target % 12}`);
      }
    }
    const abs = makeQuestion('note', 'easy', { reference: false }, rng) as ChoiceQuestion;
    expect(playbackMidis(abs.playback)).toHaveLength(1);
  });
});

describe('rhythm', () => {
  it('every pattern fills exactly one 4/4 bar', () => {
    for (const d of DIFFS) RHYTHM_POOLS[d].forEach((p) => expect(rhythmUnits(p)).toBe(8));
  });

  it('options are unambiguous (distinct onsets) and include the answer', () => {
    const rng = seeded(11);
    for (const d of DIFFS) {
      for (let i = 0; i < 40; i++) {
        const q = makeQuestion('rhythm', d, {}, rng) as ChoiceQuestion;
        expect(q.options).toHaveLength(rhythmOptionCount(d));
        const keys = q.options.map((o) => rhythmOnsets(o.rhythm!).join(','));
        expect(new Set(keys).size).toBe(keys.length);
        expect(q.playback.kind === 'rhythm' && q.playback.pattern.id).toBe(q.options[q.answer].id);
      }
    }
  });
});

describe('melodic dictation', () => {
  it('melodies have the right length and stay on the input keyboard', () => {
    const rng = seeded(5);
    for (const d of DIFFS) {
      for (let i = 0; i < 40; i++) {
        const q = makeQuestion('dictation', d, {}, rng) as DictationQuestion;
        expect(q.target).toHaveLength(dictationLength(d));
        q.target.forEach((m) => {
          expect(m).toBeGreaterThanOrEqual(DICTATION_RANGE[0]);
          expect(m).toBeLessThanOrEqual(DICTATION_RANGE[1]);
        });
        if (d !== 'hard') expect(q.target[0]).toBe(60);
      }
    }
  });

  it('checks pitches in order', () => {
    expect(checkDictation([60, 62, 64], [60, 64, 62])).toEqual([true, false, false]);
    expect(checkDictation([60, 62], [60, 62])).toEqual([true, true]);
  });
});
