import { describe, expect, it } from 'vitest';
import { getCourse, isExerciseBlock } from '@/data/courses';
import type { CourseState, LessonProgress } from '@/services/storage/db';
import { computeCourseProgress } from '../useCourseProgress';
import { buildPath, isMastered } from './buildPath';

const course = getCourse('guitar-beginner')!;
const ids = course.lessons.map((l) => l.id);
const row = (i: number, status: LessonProgress['status'] = 'completed'): LessonProgress => ({ lessonId: ids[i], courseId: course.id, status, updatedAt: 0 });
const state = (s: Partial<CourseState>): CourseState => ({ courseId: course.id, lastLessonId: ids[0], updatedAt: 0, ...s });
const path = (rows: LessonProgress[], s?: CourseState) => buildPath(computeCourseProgress(course, rows, s));
const statuses = (...args: Parameters<typeof path>) => path(...args).flatMap((u) => u.nodes.map((n) => n.status));

describe('buildPath', () => {
  it('starts with one open lesson and everything else locked', () => {
    expect(statuses([])).toEqual(['current', ...Array(7).fill('locked')]);
  });

  it('opens the next lesson when one is done', () => {
    expect(statuses([row(0)], state({}))).toEqual(['done', 'current', ...Array(6).fill('locked')]);
  });

  it('a jump test opens everything up to the target without marking it done', () => {
    expect(statuses([row(0)], state({ unlockedTo: ids[4], lastLessonId: ids[4] }))).toEqual(['done', 'open', 'open', 'open', 'current', 'locked', 'locked', 'locked']);
  });

  it('keeps lessons open that were started before the path existed', () => {
    expect(statuses([row(5, 'started')], state({ lastLessonId: ids[0] }))[5]).toBe('open');
  });

  it('never locks the lesson to resume', () => {
    for (let last = 0; last < ids.length; last++)
      for (let done = 0; done <= ids.length; done++) {
        const s = statuses(Array.from({ length: done }, (_, i) => row(i)), state({ lastLessonId: ids[last] }));
        expect(s.filter((x) => x === 'current')).toHaveLength(done === ids.length ? 0 : 1);
      }
  });

  it('opens a checkpoint when its unit is done, and remembers it', () => {
    const firstUnit = [0, 1, 2, 3].map((i) => row(i));
    expect(path(firstUnit.slice(1)).map((u) => u.checkpoint)).toEqual(['locked', 'locked']);
    expect(path(firstUnit).map((u) => u.checkpoint)).toEqual(['open', 'locked']);
    expect(path(firstUnit, state({ checkpoints: [0] })).map((u) => u.checkpoint)).toEqual(['done', 'locked']);
  });
});

describe('isMastered', () => {
  it('needs every exercise passed without hints', () => {
    const lesson = course.lessons[0];
    const keys = lesson.blocks.flatMap((b, i) => (isExerciseBlock(b) ? [String(i)] : []));
    const rec = (challengeBest?: number) => ({ kind: 'follow-notes' as const, best: 1, last: 1, attempts: 1, updatedAt: 0, challengeBest });
    const withAll = (v?: number) => ({ ...row(0), exercises: Object.fromEntries(keys.map((k) => [k, rec(v)])) });
    expect(isMastered(lesson, withAll(0.9))).toBe(true);
    expect(isMastered(lesson, withAll(undefined))).toBe(false);
    expect(isMastered(lesson, { ...row(0), exercises: { [keys[0]]: rec(1) } })).toBe(false);
  });
});
