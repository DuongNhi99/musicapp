import { useEffect } from 'react';
import { practiceTracker } from '@/services/practice/practiceTracker';
import type { ActivityKind } from '@/services/storage/db';

/** Declare which practice activity the current screen represents. */
export function usePracticeActivity(kind: ActivityKind | null) {
  useEffect(() => {
    practiceTracker.setActivity(kind);
    return () => {
      if (practiceTracker.currentActivity === kind) practiceTracker.setActivity(null);
    };
  }, [kind]);
}
