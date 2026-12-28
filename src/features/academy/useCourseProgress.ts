import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CourseState, type LessonProgress } from '@/services/storage/db';
import { COURSES, getCourse, type Course, type Lesson } from '@/data/courses';

export interface CourseProgress {
  courseId: string;
  course: Course;
  total: number;
  completed: number;
  /** completed / total, 0..1 */
  fraction: number;
  /** any lesson opened or completed */
  started: boolean;
  finished: boolean;
  lastLessonId?: string;
  lastLesson?: Lesson;
  /** when a lesson of this course was last opened (ms) */
  lastOpenedAt?: number;
  /** the lesson a "Continue" button should open */
  resumeLesson: Lesson;
  /** stored course state: last lesson, jump unlocks, checkpoints */
  state?: CourseState;
  /** progress rows keyed by lessonId (only lessons that exist in the course) */
  lessons: Record<string, LessonProgress>;
}

export interface CourseProgressResult {
  loading: boolean;
  /** progress per course id (all courses, or just the requested one) */
  byCourse: Record<string, CourseProgress>;
  /** started courses, most recently opened first */
  recent: CourseProgress[];
  /** the requested course when `courseId` was given */
  course?: CourseProgress;
}

export function computeCourseProgress(course: Course, rows: LessonProgress[], state?: CourseState): CourseProgress {
  const ids = new Set(course.lessons.map((l) => l.id));
  const lessons: Record<string, LessonProgress> = {};
  for (const r of rows) if (r.courseId === course.id && ids.has(r.lessonId)) lessons[r.lessonId] = r;
  const completed = course.lessons.filter((l) => lessons[l.id]?.status === 'completed').length;
  const total = course.lessons.length;
  const lastLesson = state ? course.lessons.find((l) => l.id === state.lastLessonId) : undefined;
  const isDone = (l: Lesson) => lessons[l.id]?.status === 'completed';
  let resumeLesson = course.lessons[0];
  if (lastLesson && !isDone(lastLesson)) resumeLesson = lastLesson;
  else {
    const from = lastLesson ? course.lessons.indexOf(lastLesson) : 0;
    const after = course.lessons.slice(from).find((l) => !isDone(l));
    const any = course.lessons.find((l) => !isDone(l));
    resumeLesson = after ?? any ?? lastLesson ?? course.lessons[0];
  }
  return {
    courseId: course.id,
    course,
    total,
    completed,
    fraction: total ? completed / total : 0,
    started: !!lastLesson || Object.keys(lessons).length > 0,
    finished: total > 0 && completed === total,
    lastLessonId: lastLesson?.id,
    lastLesson,
    lastOpenedAt: lastLesson ? state?.updatedAt : undefined,
    resumeLesson,
    state,
    lessons,
  };
}

/**
 * Live Academy progress from Dexie (`lessonProgress` + `courseState`).
 * Pass a course id to only query that course.
 */
export function useCourseProgress(courseId?: string): CourseProgressResult {
  const data = useLiveQuery(async () => {
    if (courseId) {
      const [rows, state] = await Promise.all([db.lessonProgress.where('courseId').equals(courseId).toArray(), db.courseState.get(courseId)]);
      return { rows, states: state ? [state] : [] };
    }
    const [rows, states] = await Promise.all([db.lessonProgress.toArray(), db.courseState.toArray()]);
    return { rows, states };
  }, [courseId]);

  return useMemo(() => {
    const courses = courseId ? [getCourse(courseId)].filter((c): c is Course => !!c) : COURSES;
    const rows = data?.rows ?? [];
    const states = new Map((data?.states ?? []).map((s) => [s.courseId, s]));
    const byCourse: Record<string, CourseProgress> = {};
    for (const c of courses) byCourse[c.id] = computeCourseProgress(c, rows, states.get(c.id));
    const recent = Object.values(byCourse)
      .filter((p) => p.started)
      .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
    return { loading: data === undefined, byCourse, recent, course: courseId ? byCourse[courseId] : undefined };
  }, [data, courseId]);
}
