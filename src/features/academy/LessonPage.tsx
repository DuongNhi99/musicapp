import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Crown, GraduationCap, Star } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { db, type LessonSession } from '@/services/storage/db';
import { getCourse, getLesson, nextLesson, type Course, type Lesson } from '@/data/courses';
import { FinishScreen, useSessionXp } from './player/FinishScreen';
import { SessionPlayer } from './player/SessionPlayer';
import { isMastered } from './path/buildPath';
import { markLessonComplete, markLessonOpened, recordAnswer, saveExerciseResult, saveLessonSession } from './progressActions';
import { buildLessonSteps, firstTryScore, hasExercises, newSession, restoreSession } from './session';
import { useCourseProgress } from './useCourseProgress';
import { tr, trn } from '@/i18n';

export default function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const [params] = useSearchParams();
  const course = getCourse(courseId);
  const lesson = getLesson(courseId, lessonId);

  if (!course || !lesson)
    return (
      <div className="p-4">
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title={tr('Lesson not found')}
          description={tr('This lesson does not exist in the sample catalogue.')}
          action={<ButtonLink to={course ? `/learn/${course.id}` : '/learn'}>{course ? tr('Back to {title}', { title: course.title }) : tr('Back to courses')}</ButtonLink>}
        />
      </div>
    );

  const challenge = params.has('challenge') && hasExercises(lesson);
  return <LessonRun key={`${lesson.id}:${challenge}`} course={course} lesson={lesson} challenge={challenge} />;
}

const saveFailed = () => toast.error(tr('Could not save progress'));

function LessonRun({ course, lesson, challenge }: { course: Course; lesson: Lesson; challenge: boolean }) {
  const navigate = useNavigate();
  const steps = useMemo(() => buildLessonSteps(lesson, { challenge }), [lesson, challenge]);
  const [initial, setInitial] = useState<LessonSession | null>(null);
  const { course: progress } = useCourseProgress(course.id);
  const row = progress?.lessons[lesson.id];
  const xp = useSessionXp();
  const next = nextLesson(course.id, lesson.id);
  const path = `/learn/${course.id}`;

  useEffect(() => {
    let live = true;
    void db.lessonProgress
      .get(lesson.id)
      .catch(() => undefined)
      .then((saved) => live && setInitial(challenge ? newSession(steps) : restoreSession(steps, saved?.session)));
    void markLessonOpened(course.id, lesson.id).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [course.id, lesson.id, challenge, steps]);

  if (!initial) return <LoadingBlock />;

  return (
    <SessionPlayer
      title={lesson.title}
      steps={steps}
      initial={initial}
      exitTo={path}
      challenge={challenge}
      records={row?.exercises}
      onAnswer={(step, correct) => void recordAnswer(step.key, correct, false).catch(saveFailed)}
      onExercise={(step, r) => void saveExerciseResult(course.id, lesson.id, step.exerciseKey, r).catch(saveFailed)}
      onAdvance={(s) => !challenge && void saveLessonSession(lesson.id, s).catch(() => undefined)}
      onFinish={(s) => {
        void practiceTracker.flush();
        if (!challenge) void markLessonComplete(course.id, lesson.id, firstTryScore(s)).catch(saveFailed);
      }}
    >
      {(s) => {
        const mastered = isMastered(lesson, row);
        const perfect = !challenge && firstTryScore(s) === 1;
        const missed = Object.values(s.firstTry).filter((ok) => !ok).length;
        return (
          <FinishScreen
            icon={challenge ? <Crown className="h-14 w-14" /> : perfect ? <Star className="h-14 w-14 fill-current" /> : <Check className="h-14 w-14" strokeWidth={3} />}
            tone={challenge || perfect ? 'amber' : 'green'}
            title={challenge ? (mastered ? tr('Lesson mastered!') : tr('Challenge finished')) : perfect ? tr('Perfect lesson!') : tr('Lesson complete!')}
            subtitle={challenge && !mastered ? tr('Pass every exercise at 80% without hints to earn the crown.') : lesson.title}
            session={s}
            xp={xp}
            actions={
              <>
                <Button variant="primary" size="lg" className="chunky" onClick={() => navigate(path)}>
                  {tr('Continue')}
                </Button>
                {!challenge && next && (
                  <ButtonLink to={`${path}/${next.id}`} variant="ghost" size="lg">
                    {tr('Next lesson')}
                  </ButtonLink>
                )}
              </>
            }
          >
            {(missed > 0 || s.skipped.length > 0) && (
              <ul className="space-y-1 text-sm text-muted">
                {missed > 0 && <li>{trn('{n} question will come back in your review', '{n} questions will come back in your review', missed)}</li>}
                {s.skipped.length > 0 && <li>{trn('{n} exercise skipped', '{n} exercises skipped', s.skipped.length)}</li>}
              </ul>
            )}
          </FinishScreen>
        );
      }}
    </SessionPlayer>
  );
}
