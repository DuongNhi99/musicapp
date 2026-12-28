import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Repeat } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { db } from '@/services/storage/db';
import { COURSES } from '@/data/courses';
import { FinishScreen, useSessionXp } from './player/FinishScreen';
import { SessionPlayer } from './player/SessionPlayer';
import { recordAnswer, saveExerciseResult } from './progressActions';
import { buildReview } from './review';
import { newSession, type SessionStep } from './session';
import { tr } from '@/i18n';

const saveFailed = () => toast.error(tr('Could not save progress'));

/** Spaced review across all courses: missed and older questions, plus exercises not passed yet. */
export default function ReviewPage() {
  const navigate = useNavigate();
  const [steps, setSteps] = useState<SessionStep[] | null>(null);
  const initial = useMemo(() => steps && newSession(steps), [steps]);
  const xp = useSessionXp();

  // chosen once: answers given during the review must not reshuffle it
  useEffect(() => {
    let live = true;
    void Promise.all([db.questionStats.toArray(), db.lessonProgress.toArray()])
      .then(([stats, rows]) => buildReview(stats, rows))
      .catch(() => [])
      .then((s) => live && setSteps(s));
    return () => {
      live = false;
    };
  }, []);

  if (!steps || !initial) return <LoadingBlock />;
  if (!steps.length)
    return (
      <div className="p-4">
        <EmptyState icon={<Repeat className="h-6 w-6" />} title={tr('Nothing to review yet')} description={tr('Questions you answer in lessons come back here at growing intervals, mistakes first.')} action={<ButtonLink to="/learn">{tr('Go to your lessons')}</ButtonLink>} />
      </div>
    );

  return (
    <SessionPlayer
      title={tr('Review')}
      steps={steps}
      initial={initial}
      exitTo="/learn"
      onAnswer={(step, correct) => void recordAnswer(step.key, correct, true).catch(saveFailed)}
      onExercise={(step, r) => {
        const course = COURSES.find((c) => c.lessons.some((l) => l.id === step.lessonId));
        if (course) void saveExerciseResult(course.id, step.lessonId, step.exerciseKey, r).catch(saveFailed);
      }}
      onFinish={() => void practiceTracker.flush()}
    >
      {(s) => (
        <FinishScreen
          icon={<Check className="h-14 w-14" strokeWidth={3} />}
          tone="blue"
          title={tr('Review done!')}
          subtitle={tr('Questions you got right will wait longer before they return.')}
          session={s}
          xp={xp}
          actions={
            <Button variant="primary" size="lg" className="chunky" onClick={() => navigate('/learn')}>
              {tr('Continue')}
            </Button>
          }
        />
      )}
    </SessionPlayer>
  );
}
