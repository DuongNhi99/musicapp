import { db, type LessonProgress } from '@/services/storage/db';

/**
 * Persistence for Academy progress. `lessonProgress` is keyed by lessonId
 * (lesson ids are globally unique — enforced by the course data tests).
 */

/** Record that a lesson was opened: updates courseState.lastLessonId and marks the lesson started. */
export async function markLessonOpened(courseId: string, lessonId: string): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.courseState, db.lessonProgress, async () => {
    await db.courseState.put({ courseId, lastLessonId: lessonId, updatedAt: now });
    const existing = await db.lessonProgress.get(lessonId);
    if (!existing) await db.lessonProgress.put({ lessonId, courseId, status: 'started', updatedAt: now });
  });
}

/** Mark a lesson completed. Keeps the best measured score. */
export async function markLessonComplete(courseId: string, lessonId: string, score?: number): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.lessonProgress, async () => {
    const existing = await db.lessonProgress.get(lessonId);
    const best = bestScore(existing?.score, score);
    await db.lessonProgress.put({
      lessonId,
      courseId,
      status: 'completed',
      ...(best !== undefined ? { score: best } : {}),
      completedAt: existing?.status === 'completed' && existing.completedAt ? existing.completedAt : now,
      updatedAt: now,
    });
  });
}

/** Undo completion (keeps any score). */
export async function markLessonIncomplete(courseId: string, lessonId: string): Promise<void> {
  const existing = await db.lessonProgress.get(lessonId);
  const row: LessonProgress = { lessonId, courseId, status: 'started', updatedAt: Date.now() };
  if (existing?.score !== undefined) row.score = existing.score;
  await db.lessonProgress.put(row);
}

/**
 * Save an assessment (quiz) result. A passing score completes the lesson;
 * a failing one is stored (best score) without completing.
 */
export async function saveAssessment(courseId: string, lessonId: string, score: number, passed: boolean): Promise<void> {
  if (passed) return markLessonComplete(courseId, lessonId, score);
  const now = Date.now();
  await db.transaction('rw', db.lessonProgress, async () => {
    const existing = await db.lessonProgress.get(lessonId);
    await db.lessonProgress.put({
      ...(existing ?? { lessonId, courseId, status: 'started' as const }),
      score: bestScore(existing?.score, score),
      updatedAt: now,
    });
  });
}

function bestScore(a?: number, b?: number): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.max(a, b);
}
