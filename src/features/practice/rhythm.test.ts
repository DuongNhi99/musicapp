import { describe, expect, it } from 'vitest';
import { scoreTaps, targetTimes, RHYTHM_EXERCISES } from './rhythm';

describe('rhythm scoring', () => {
  it('matches taps to the nearest target inside the window', () => {
    const targets = [1, 1.5, 2];
    const s = scoreTaps(targets, [1.02, 1.49, 2.3, 2.6], 80);
    expect(s.hits).toBe(2);
    expect(s.misses).toBe(1);
    expect(s.extraTaps).toBe(2);
    expect(s.results[0].offsetMs).toBeCloseTo(20);
    expect(s.results[1].offsetMs).toBeCloseTo(-10);
  });
  it('computes onset times from tempo', () => {
    const t = targetTimes(RHYTHM_EXERCISES[0], 120, 10, 2);
    expect(t).toEqual([10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5]);
  });
});
