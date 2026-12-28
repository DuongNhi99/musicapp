import { describe, expect, it } from 'vitest';
import { computeProgress, levelForXp, xpForLevel } from './progress';
import type { PracticeSession } from '@/services/storage/db';

const day = (offset: number) => {
  const d = new Date(2026, 10, 30 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const session = (offset: number, seconds: number): PracticeSession => ({ startedAt: 0, endedAt: 0, day: day(offset), seconds, activity: 'piano' });
const NOW = new Date(2026, 10, 30, 12).getTime();

describe('progress', () => {
  it('counts streaks of consecutive active days', () => {
    const p = computeProgress({ sessions: [session(0, 300), session(-1, 120), session(-2, 90), session(-4, 600)], lessons: [], ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0 }, NOW);
    expect(p.streak).toBe(3);
    expect(p.bestStreak).toBe(3);
    expect(p.todaySeconds).toBe(300);
    expect(p.goalMetToday).toBe(true);
  });
  it('keeps a streak alive if today has no practice yet', () => {
    const p = computeProgress({ sessions: [session(-1, 120), session(-2, 90)], lessons: [], ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0 }, NOW);
    expect(p.streak).toBe(2);
  });
  it('counts a day with a finished lesson towards the streak', () => {
    const lesson = { lessonId: 'a', courseId: 'c', status: 'completed' as const, completedAt: NOW, updatedAt: NOW };
    const p = computeProgress({ sessions: [session(-1, 120)], lessons: [lesson], ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0 }, NOW);
    expect(p.streak).toBe(2);
    expect(p.todaySeconds).toBe(0);
  });
  it('awards XP for questions answered right in reviews', () => {
    expect(computeProgress({ sessions: [], lessons: [], ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0, reviewCorrect: 7 }, NOW).xp).toBe(14);
  });
  it('awards a bonus for a perfect lesson only', () => {
    const lesson = (lessonId: string, score?: number) => ({ lessonId, courseId: 'c', status: 'completed' as const, score, updatedAt: 0 });
    const xp = (...lessons: ReturnType<typeof lesson>[]) => computeProgress({ sessions: [], lessons, ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0 }, NOW).xp;
    expect(xp(lesson('a', 1))).toBe(60);
    expect(xp(lesson('a', 0.75), lesson('b'))).toBe(100);
  });
  it('awards XP for passed lesson exercises', () => {
    const ex = (best: number) => ({ kind: 'follow-notes' as const, best, last: best, attempts: 1, updatedAt: 0 });
    const p = computeProgress(
      { sessions: [], lessons: [{ lessonId: 'a', courseId: 'c', status: 'started', updatedAt: 0, exercises: { '1': ex(0.9), '2': ex(0.5) } }], ear: [], rhythm: [], dailyGoalMinutes: 5, completedCourses: 0 },
      NOW,
    );
    expect(p.xp).toBe(5);
  });
  it('maps xp to levels', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(650)).toBe(4);
  });
});
