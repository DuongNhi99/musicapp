import { db, type CourseState, type ExerciseRecord, type LessonSession } from '@/services/storage/db';
import { nextStat } from './review';

/**
 * Persistence for Academy progress. `lessonProgress` is keyed by lessonId
 * (lesson ids are globally unique — enforced by the course data tests).
 */

/** Record that a lesson was opened: updates courseState.lastLessonId and marks the lesson started. */
export async function markLessonOpened(courseId: string, lessonId: string): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.courseState, db.lessonProgress, async () => {
    const state = await db.courseState.get(courseId);
    await db.courseState.put({ ...state, courseId, lastLessonId: lessonId, updatedAt: now });
    const existing = await db.lessonProgress.get(lessonId);
    if (!existing) await db.lessonProgress.put({ lessonId, courseId, status: 'started', updatedAt: now });
  });
}

/** Mark a lesson completed and forget the saved place. Keeps the best measured score. */
export async function markLessonComplete(courseId: string, lessonId: string, score?: number): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.lessonProgress, async () => {
    const existing = await db.lessonProgress.get(lessonId);
    const best = bestScore(existing?.score, score);
    await db.lessonProgress.put({
      ...existing,
      session: undefined,
      lessonId,
      courseId,
      status: 'completed',
      ...(best !== undefined ? { score: best } : {}),
      completedAt: existing?.status === 'completed' && existing.completedAt ? existing.completedAt : now,
      updatedAt: now,
    });
  });
}

export interface ExerciseResult {
  kind: ExerciseRecord['kind'];
  /** 0..1 */
  score: number;
  challenge: boolean;
  seconds?: number;
}

/** Store a measured exercise result (best, last, attempts, challenge best, fastest time). */
export async function saveExerciseResult(courseId: string, lessonId: string, key: string, r: ExerciseResult): Promise<void> {
  const now = Date.now();
  const score = Math.max(0, Math.min(1, r.score));
  await db.transaction('rw', db.lessonProgress, async () => {
    const existing = await db.lessonProgress.get(lessonId);
    const prev = existing?.exercises?.[key];
    const rec: ExerciseRecord = {
      kind: r.kind,
      best: Math.max(prev?.best ?? 0, score),
      last: score,
      attempts: (prev?.attempts ?? 0) + 1,
      challengeBest: r.challenge ? Math.max(prev?.challengeBest ?? 0, score) : prev?.challengeBest,
      bestSeconds: r.seconds && r.seconds > 0 ? Math.min(prev?.bestSeconds ?? Infinity, r.seconds) : prev?.bestSeconds,
      updatedAt: now,
    };
    await db.lessonProgress.put({
      ...(existing ?? { lessonId, courseId, status: 'started' as const }),
      exercises: { ...existing?.exercises, [key]: rec },
      updatedAt: now,
    });
  });
}

function bestScore(a?: number, b?: number): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.max(a, b);
}

/** Remember the place in an unfinished lesson (null = start from the beginning next time). */
export async function saveLessonSession(lessonId: string, session: LessonSession | null): Promise<void> {
  await db.lessonProgress.update(lessonId, { session: session ?? undefined });
}

/** Store one answered question for spaced review. */
export async function recordAnswer(key: string, correct: boolean, review: boolean): Promise<void> {
  await db.transaction('rw', db.questionStats, async () => {
    await db.questionStats.put(nextStat(key, await db.questionStats.get(key), correct, review));
  });
}

async function updateCourseState(courseId: string, lastLessonId: string, change: (s?: CourseState) => Partial<CourseState>): Promise<void> {
  await db.transaction('rw', db.courseState, async () => {
    const state = await db.courseState.get(courseId);
    await db.courseState.put({ ...state, courseId, lastLessonId: state?.lastLessonId ?? lastLessonId, updatedAt: Date.now(), ...change(state) });
  });
}

/** A passed jump test opens the path up to this lesson. The lessons before it are not marked as done. */
export const unlockLesson = (courseId: string, lessonId: string) => updateCourseState(courseId, lessonId, () => ({ unlockedTo: lessonId, lastLessonId: lessonId }));

export const completeCheckpoint = (courseId: string, unit: number, lessonId: string) =>
  updateCourseState(courseId, lessonId, (s) => ({ checkpoints: [...new Set([...(s?.checkpoints ?? []), unit])] }));
