import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { FastForward, RotateCcw } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { getCourse, lessonIndex, type Course, type Lesson } from '@/data/courses';
import type { LessonSession } from '@/services/storage/db';
import { FinishScreen, useSessionXp } from './player/FinishScreen';
import { SessionPlayer } from './player/SessionPlayer';
import { PASS_MARK } from './path/buildPath';
import { recordAnswer, unlockLesson } from './progressActions';
import { firstTryScore, newSession, spreadQuestions } from './session';
import { useCourseProgress } from './useCourseProgress';
import { tr } from '@/i18n';

const QUESTIONS = 12;
const saveFailed = () => toast.error(tr('Could not save progress'));
const passed = (s: LessonSession) => (firstTryScore(s) ?? 0) >= PASS_MARK;

/** Skip ahead by showing you know the lessons in between. They open up, but are not marked as done. */
export default function JumpTestPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const course = getCourse(courseId);
  const target = course?.lessons[lessonIndex(courseId, lessonId)];
  const { course: progress, loading } = useCourseProgress(courseId);
  const [attempt, setAttempt] = useState(0);
  if (!course || !target) return <Navigate to="/learn" replace />;
  if (loading || !progress) return <LoadingBlock />;
  const between = course.lessons.slice(0, lessonIndex(courseId, lessonId)).filter((l) => progress.lessons[l.id]?.status !== 'completed');
  // nothing left to prove
  if (!between.length) return <Navigate to={`/learn/${course.id}`} replace />;
  return <JumpRun key={`${target.id}:${attempt}`} course={course} target={target} between={between} onRetry={() => setAttempt((a) => a + 1)} />;
}

function JumpRun({ course, target, between, onRetry }: { course: Course; target: Lesson; between: Lesson[]; onRetry: () => void }) {
  const navigate = useNavigate();
  // drawn once per attempt
  const [steps] = useState(() => spreadQuestions(between, QUESTIONS));
  const initial = useMemo(() => newSession(steps), [steps]);
  const xp = useSessionXp();
  const path = `/learn/${course.id}`;
  return (
    <SessionPlayer
      title={tr('Jump to {title}', { title: target.title })}
      steps={steps}
      initial={initial}
      exitTo={path}
      repeatMissed={false}
      onAnswer={(step, correct) => void recordAnswer(step.key, correct, false).catch(saveFailed)}
      onFinish={(s) => passed(s) && void unlockLesson(course.id, target.id).catch(saveFailed)}
    >
      {(s) => (
        <FinishScreen
          icon={passed(s) ? <FastForward className="h-14 w-14" /> : <RotateCcw className="h-14 w-14" />}
          tone={passed(s) ? 'green' : 'blue'}
          title={passed(s) ? tr('You jumped ahead!') : tr('Not this time')}
          subtitle={passed(s) ? tr('{title} is open now.', { title: target.title }) : tr('You need {pass}% to jump ahead. The lessons in between will get you there.', { pass: PASS_MARK * 100 })}
          session={s}
          xp={xp}
          actions={
            <>
              <Button variant="primary" size="lg" className="chunky" onClick={() => navigate(path)}>
                {tr('Continue')}
              </Button>
              {passed(s) ? (
                <ButtonLink to={`${path}/${target.id}`} variant="ghost" size="lg">
                  {tr('Start the lesson')}
                </ButtonLink>
              ) : (
                <Button variant="ghost" size="lg" onClick={onRetry}>
                  {tr('Try again')}
                </Button>
              )}
            </>
          }
        />
      )}
    </SessionPlayer>
  );
}
