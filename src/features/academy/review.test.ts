import { describe, expect, it } from 'vitest';
import { getLesson } from '@/data/courses';
import type { LessonProgress } from '@/services/storage/db';
import { buildReview, dueCount, nextStat } from './review';
import { buildLessonSteps } from './session';

const DAY = 86_400_000;
const NOW = 1_000 * DAY;
const course = 'guitar-beginner';
const keysOf = (id: string) => buildLessonSteps(getLesson(course, id)!).filter((s) => s.kind === 'question').map((s) => s.key);
const [q1, q2] = keysOf('parts-and-tuning');
const done = (lessonId: string, exercises?: LessonProgress['exercises']): LessonProgress => ({ lessonId, courseId: course, status: 'completed', updatedAt: 0, exercises });

describe('nextStat', () => {
  it('waits longer after each right answer and comes straight back after a miss', () => {
    let s = nextStat(q1, undefined, true, false, NOW);
    expect(s.due).toBe(NOW + DAY);
    s = nextStat(q1, s, true, true, NOW);
    expect(s.due).toBe(NOW + 3 * DAY);
    s = nextStat(q1, s, false, true, NOW);
    expect(s).toMatchObject({ box: 0, due: NOW, correct: 2, wrong: 1, reviewCorrect: 1 });
    for (let i = 0; i < 20; i++) s = nextStat(q1, s, true, false, NOW);
    expect(s.due).toBe(NOW + 30 * DAY);
  });
});

describe('buildReview', () => {
  it('is empty before anything was answered or finished', () => {
    expect(buildReview([], [])).toEqual([]);
  });

  it('puts the most overdue question first and counts only due ones', () => {
    const missed = nextStat(q2, undefined, false, false, NOW);
    const right = nextStat(q1, undefined, true, false, NOW);
    const gone = nextStat('removed-lesson:0.0', undefined, false, false, NOW);
    expect(dueCount([missed, right, gone], NOW)).toBe(1);
    expect(buildReview([right, missed, gone], []).map((s) => s.key)).toEqual([q2, q1]);
  });

  it('tops up from finished lessons and adds exercises not passed yet', () => {
    const steps = buildReview([], [done('parts-and-tuning')]);
    expect(steps.filter((s) => s.kind === 'question')).toHaveLength(keysOf('parts-and-tuning').length);
    const exercises = steps.filter((s) => s.kind === 'exercise');
    expect(exercises.length).toBeGreaterThan(0);
    const passed = Object.fromEntries(exercises.map((s) => [s.exerciseKey, { kind: s.block.type, best: 1, last: 1, attempts: 1, updatedAt: 0 }]));
    expect(buildReview([], [done('parts-and-tuning', passed)]).some((s) => s.kind === 'exercise')).toBe(false);
  });

  it('stays short', () => {
    const rows = ['parts-and-tuning', 'fretting-basics', 'first-chords-em-am', 'chords-c-g-d', 'reading-tab'].map((id) => done(id));
    expect(buildReview([], rows).length).toBeLessThanOrEqual(12);
  });
});
