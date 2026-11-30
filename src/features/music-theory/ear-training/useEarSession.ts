import { useCallback, useEffect, useRef, useState } from 'react';
import { db, localDay } from '@/services/storage/db';
import type { Difficulty } from './questions';

export interface SessionStats {
  correct: number;
  total: number;
  streak: number;
  bestStreak: number;
}

const EMPTY: SessionStats = { correct: 0, total: 0, streak: 0, bestStreak: 0 };

/**
 * Score / streak tracking for one ear-training session. A session is saved to
 * Dexie when the user ends it, switches mode/difficulty, or leaves the page —
 * but only if at least one question was answered.
 */
export function useEarSession(modeKey: string, difficulty: Difficulty) {
  const statsRef = useRef<SessionStats>(EMPTY);
  const [stats, setStats] = useState<SessionStats>(EMPTY);

  const update = useCallback((s: SessionStats) => {
    statsRef.current = s;
    setStats(s);
  }, []);

  const persist = useCallback(
    async (mode: string, diff: Difficulty): Promise<SessionStats | null> => {
      const s = statsRef.current;
      update(EMPTY);
      if (!s.total) return null;
      try {
        await db.earTraining.add({ mode, difficulty: diff, correct: s.correct, total: s.total, bestStreak: s.bestStreak, day: localDay(), createdAt: Date.now() });
      } catch (e) {
        console.error('[ear-training] could not save session', e);
        return null;
      }
      return s;
    },
    [update],
  );

  // Auto-save when the mode/difficulty changes or the page unmounts.
  useEffect(() => {
    return () => {
      void persist(modeKey, difficulty);
    };
  }, [modeKey, difficulty, persist]);

  const record = useCallback(
    (correct: boolean) => {
      const s = statsRef.current;
      const streak = correct ? s.streak + 1 : 0;
      update({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1, streak, bestStreak: Math.max(s.bestStreak, streak) });
    },
    [update],
  );

  const endSession = useCallback(() => persist(modeKey, difficulty), [persist, modeKey, difficulty]);

  return { stats, record, endSession };
}
