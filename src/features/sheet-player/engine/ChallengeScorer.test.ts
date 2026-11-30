import { describe, expect, it } from 'vitest';
import { ChallengeScorer } from './ChallengeScorer';

describe('ChallengeScorer', () => {
  it('matches presses to the nearest same-pitch target inside the window', () => {
    const s = new ChallengeScorer(0.15);
    s.addTarget(60, 1.0);
    s.addTarget(62, 1.5);
    s.addTarget(64, 2.0);
    expect(s.press(60, 1.03)).toBe('hit'); // 30 ms late
    expect(s.press(62, 1.45)).toBe('hit'); // 50 ms early
    expect(s.press(65, 2.0)).toBe('wrong'); // wrong pitch
    s.sweep(3);
    const r = s.summary();
    expect(r).toMatchObject({ expected: 3, hits: 2, misses: 1, wrong: 1 });
    expect(r.accuracy).toBeCloseTo(2 / 3);
    expect(r.meanOffsetMs).toBeCloseTo(-10);
    expect(r.meanAbsOffsetMs).toBeCloseTo(40);
  });

  it('counts presses outside the window as wrong and the target as missed', () => {
    const s = new ChallengeScorer(0.1);
    s.addTarget(60, 1);
    expect(s.press(60, 1.3)).toBe('wrong');
    s.sweep(2);
    expect(s.summary()).toMatchObject({ hits: 0, misses: 1, wrong: 1 });
  });

  it('does not count future targets as missed when playback stops', () => {
    const s = new ChallengeScorer(0.1);
    s.addTarget(60, 1);
    s.addTarget(62, 5);
    s.dropFuture(2);
    s.sweep(10);
    expect(s.summary()).toMatchObject({ expected: 1, misses: 1 });
  });

  it('keeps one target per pitch/time even if two staves double it', () => {
    const s = new ChallengeScorer();
    s.addTarget(60, 1);
    s.addTarget(60, 1.001);
    s.press(60, 1);
    s.sweep(5);
    expect(s.summary()).toMatchObject({ expected: 1, hits: 1 });
  });
});
