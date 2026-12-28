import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDay } from '@/services/storage/db';
import { computeProgress, type ProgressSummary } from '@/services/practice/progress';
import { useSettings } from '@/stores/settingsStore';
import { COURSES } from '@/data/courses';
import { toast } from '@/components/feedback/toast';
import { tr } from '@/i18n';

/** Live practice/gamification summary derived from IndexedDB. */
export function useProgress(): ProgressSummary | undefined {
  const goal = useSettings((s) => s.dailyGoalMinutes);
  const since = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 400);
    return localDay(d.getTime());
  }, []);
  const data = useLiveQuery(async () => {
    const [sessions, lessons, ear, rhythm, stats] = await Promise.all([
      db.practiceSessions.where('day').aboveOrEqual(since).toArray(),
      db.lessonProgress.toArray(),
      db.earTraining.toArray(),
      db.rhythmResults.toArray(),
      db.questionStats.toArray(),
    ]);
    return { sessions, lessons, ear, rhythm, reviewCorrect: stats.reduce((a, q) => a + q.reviewCorrect, 0) };
  }, [since]);

  const summary = useMemo(() => {
    if (!data) return undefined;
    const done = new Set(data.lessons.filter((l) => l.status === 'completed').map((l) => l.lessonId));
    const completedCourses = COURSES.filter((c) => c.lessons.length > 0 && c.lessons.every((l) => done.has(l.id))).length;
    return computeProgress({ ...data, dailyGoalMinutes: goal, completedCourses });
  }, [data, goal]);

  // persist first-unlock dates and celebrate new badges
  useEffect(() => {
    if (!summary) return;
    void (async () => {
      const unlocked = await db.achievements.toArray();
      const known = new Set(unlocked.map((u) => u.id));
      for (const b of summary.badges) {
        if (b.unlocked && !known.has(b.id)) {
          await db.achievements.put({ id: b.id, unlockedAt: Date.now() });
          toast.success(tr('Achievement unlocked: {name}', { name: b.name }), b.description);
        }
      }
    })();
  }, [summary]);

  return summary;
}
