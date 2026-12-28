import { describe, expect, it } from 'vitest';
import { COURSES, getLesson } from '@/data/courses';
import { advance, answerQuestion, buildLessonSteps, firstTryScore, hasExercises, isFinished, newSession, restoreSession, sessionProgress, skipExercise, spreadQuestions } from './session';

const lessons = COURSES.flatMap((c) => c.lessons);
const lesson = getLesson('guitar-beginner', 'parts-and-tuning')!;

describe('buildLessonSteps', () => {
  it('keeps every block except video placeholders, once and in order', () => {
    for (const l of lessons) {
      const shown = buildLessonSteps(l).flatMap((s): unknown[] => (s.kind === 'learn' ? s.blocks : s.kind === 'exercise' ? [s.block] : [s.question]));
      const expected = l.blocks.flatMap((b): unknown[] => (b.type === 'video' ? [] : b.type === 'quiz' ? b.questions : [b]));
      expect(shown, l.id).toEqual(expected);
    }
  });

  it('shows at most one visual or audio example per screen', () => {
    for (const l of lessons)
      for (const s of buildLessonSteps(l)) if (s.kind === 'learn') expect(s.blocks.filter((b) => !['text', 'list', 'callout'].includes(b.type)).length, s.key).toBeLessThanOrEqual(1);
  });

  it('has unique keys across the whole catalogue', () => {
    const keys = lessons.flatMap((l) => buildLessonSteps(l).map((s) => s.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('a challenge is the exercises only', () => {
    for (const l of lessons.filter(hasExercises)) expect(buildLessonSteps(l, { challenge: true }).every((s) => s.kind === 'exercise')).toBe(true);
  });
});

describe('session queue', () => {
  const steps = buildLessonSteps(lesson).filter((s) => s.kind === 'question');
  const [a, b] = steps.map((s) => s.key);

  it('asks a missed question again at the end and scores the first attempt only', () => {
    let s = newSession(steps);
    s = advance(answerQuestion(s, a, false), 5);
    expect(s.queue).toHaveLength(steps.length + 1);
    expect(s.queue.at(-1)).toBe(a);
    while (!isFinished(s)) s = advance(answerQuestion(s, s.queue[s.pos], true), 1);
    expect(s.firstTry[a]).toBe(false);
    expect(firstTryScore(s)).toBeCloseTo((steps.length - 1) / steps.length);
    expect(s.seconds).toBe(5 + steps.length);
  });

  it('does not repeat questions in a test', () => {
    expect(answerQuestion(newSession(steps), a, false, false).queue).toHaveLength(steps.length);
  });

  it('progress never moves backwards and ends at 1', () => {
    let s = newSession(steps);
    let last = sessionProgress(s);
    expect(last).toBe(0);
    for (let i = 0; !isFinished(s); i++) {
      s = advance(answerQuestion(s, s.queue[s.pos], i > 1));
      expect(sessionProgress(s)).toBeGreaterThanOrEqual(last);
      last = sessionProgress(s);
    }
    expect(last).toBe(1);
  });

  it('has no accuracy when nothing was asked', () => {
    expect(firstTryScore(skipExercise(newSession(steps), 'x'))).toBeUndefined();
  });

  it('restores a saved place, but not one from a changed lesson', () => {
    const saved = advance(answerQuestion(newSession(steps), a, false));
    expect(restoreSession(steps, saved)).toBe(saved);
    expect(restoreSession(steps.slice(1), saved).pos).toBe(0);
    expect(restoreSession(steps, { ...saved, queue: [b], pos: 0 }).queue).toHaveLength(steps.length);
    expect(restoreSession(steps, { ...saved, pos: 99 }).pos).toBe(0);
  });
});

describe('spreadQuestions', () => {
  it('draws from every lesson without repeats', () => {
    const course = COURSES[0];
    const picked = spreadQuestions(course.lessons, 10);
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map((q) => q.key)).size).toBe(10);
    expect(new Set(picked.map((q) => q.lessonId)).size).toBe(course.lessons.length);
  });
  it('gives what there is when the pool is small', () => {
    const uke = COURSES.find((c) => c.id === 'ukulele-starter')!;
    expect(spreadQuestions(uke.lessons, 50)).toHaveLength(5);
  });
});
