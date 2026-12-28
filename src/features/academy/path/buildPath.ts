import { courseUnits, isExerciseBlock, type CourseUnit, type Lesson } from '@/data/courses/types';
import type { LessonProgress } from '@/services/storage/db';
import type { CourseProgress } from '../useCourseProgress';

export type NodeStatus = 'done' | 'current' | 'open' | 'locked';

export interface LessonNode {
  lesson: Lesson;
  status: NodeStatus;
  /** every exercise passed in Challenge mode (no hints) */
  mastered: boolean;
  row?: LessonProgress;
}

export interface PathUnit extends CourseUnit {
  nodes: LessonNode[];
  checkpoint: 'done' | 'open' | 'locked';
}

/** Score that counts as passing an exercise, a challenge or a jump test. */
export const PASS_MARK = 0.8;

export function isMastered(lesson: Lesson, row?: LessonProgress): boolean {
  const keys = lesson.blocks.flatMap((b, i) => (isExerciseBlock(b) ? [String(i)] : []));
  return keys.length > 0 && keys.every((k) => (row?.exercises?.[k]?.challengeBest ?? 0) >= PASS_MARK);
}

/**
 * The learning path of a course. A lesson opens when the one before it is
 * done; lessons that were already started, or reached by a jump test, stay open.
 */
export function buildPath(p: CourseProgress): PathUnit[] {
  const { course, lessons: rows, state } = p;
  const isDone = (l: Lesson) => rows[l.id]?.status === 'completed';
  const jumpedTo = course.lessons.findIndex((l) => l.id === state?.unlockedTo);
  const statusOf = (l: Lesson): NodeStatus => {
    if (isDone(l)) return 'done';
    if (l.id === p.resumeLesson.id) return 'current';
    const i = course.lessons.indexOf(l);
    return i === 0 || i <= jumpedTo || !!rows[l.id] || isDone(course.lessons[i - 1]) ? 'open' : 'locked';
  };
  return courseUnits(course).map((u) => ({
    ...u,
    nodes: u.lessons.map((lesson) => ({ lesson, status: statusOf(lesson), mastered: isMastered(lesson, rows[lesson.id]), row: rows[lesson.id] })),
    checkpoint: state?.checkpoints?.includes(u.index) ? 'done' : u.lessons.every(isDone) ? 'open' : 'locked',
  }));
}
