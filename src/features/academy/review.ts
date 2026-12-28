import { COURSES, getCourse, getLesson } from '@/data/courses';
import type { LessonProgress, QuestionStat } from '@/services/storage/db';
import { PASS_MARK } from './path/buildPath';
import { buildLessonSteps, type ExerciseStep, type QuestionStep } from './session';

/** Days until a question returns, by how many times in a row it was right. A missed one is due at once. */
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
const DAY = 86_400_000;
const MAX_QUESTIONS = 10;
const MAX_EXERCISES = 2;

export function nextStat(key: string, prev: QuestionStat | undefined, correct: boolean, review: boolean, now = Date.now()): QuestionStat {
  const box = correct ? Math.min((prev?.box ?? 0) + 1, INTERVAL_DAYS.length - 1) : 0;
  return {
    key,
    box,
    due: now + INTERVAL_DAYS[box] * DAY,
    correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
    wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
    reviewCorrect: (prev?.reviewCorrect ?? 0) + (correct && review ? 1 : 0),
    updatedAt: now,
  };
}

let index: Map<string, QuestionStep> | undefined;
/** Every question in the catalogue by key. */
function questions(): Map<string, QuestionStep> {
  index ??= new Map(COURSES.flatMap((c) => c.lessons.flatMap((l) => buildLessonSteps(l).flatMap((s) => (s.kind === 'question' ? [[s.key, s] as const] : [])))));
  return index;
}

/** Number of questions waiting now (ignores records of questions that no longer exist). */
export function dueCount(stats: QuestionStat[], now = Date.now()): number {
  return stats.filter((s) => s.due <= now && questions().has(s.key)).length;
}

/**
 * A review: due questions first (longest overdue first), topped up with others
 * from finished lessons, then a couple of exercises not passed yet.
 */
export function buildReview(stats: QuestionStat[], rows: LessonProgress[]): (QuestionStep | ExerciseStep)[] {
  const dueAt = new Map(stats.map((s) => [s.key, s.due]));
  const finished = rows.filter((r) => r.status === 'completed' && getCourse(r.courseId));
  const finishedIds = new Set(finished.map((r) => r.lessonId));
  const picked = [...questions().values()]
    .filter((s) => dueAt.has(s.key) || finishedIds.has(s.lessonId))
    // finished before answers were recorded: after everything that has a date
    .sort((a, b) => (dueAt.get(a.key) ?? Infinity) - (dueAt.get(b.key) ?? Infinity) || 0)
    .slice(0, MAX_QUESTIONS);
  const exercises = finished.flatMap((r) => {
    const lesson = getLesson(r.courseId, r.lessonId);
    if (!lesson) return [];
    return buildLessonSteps(lesson, { challenge: true }).filter((s): s is ExerciseStep => s.kind === 'exercise' && (r.exercises?.[s.exerciseKey]?.best ?? 0) < PASS_MARK);
  });
  return [...picked, ...exercises.slice(0, MAX_EXERCISES)];
}
