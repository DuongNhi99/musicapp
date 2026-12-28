import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { courseUnits, getCourse, type Course, type CourseUnit } from '@/data/courses';
import { FinishScreen, useSessionXp } from './player/FinishScreen';
import { SessionPlayer } from './player/SessionPlayer';
import { buildPath } from './path/buildPath';
import { completeCheckpoint, recordAnswer } from './progressActions';
import { newSession, spreadQuestions } from './session';
import { useCourseProgress } from './useCourseProgress';
import { tr } from '@/i18n';

const QUESTIONS = 10;
const saveFailed = () => toast.error(tr('Could not save progress'));

/** Mixed questions from every lesson of a finished unit. */
export default function CheckpointPage() {
  const { courseId = '', unit: unitParam = '' } = useParams();
  const course = getCourse(courseId);
  const unit = course && courseUnits(course)[Number(unitParam) - 1];
  const { course: progress, loading } = useCourseProgress(courseId);
  if (!course || !unit) return <Navigate to="/learn" replace />;
  if (loading || !progress) return <LoadingBlock />;
  if (buildPath(progress)[unit.index].checkpoint === 'locked') return <Navigate to={`/learn/${course.id}`} replace />;
  return <CheckpointRun key={`${course.id}:${unit.index}`} course={course} unit={unit} />;
}

function CheckpointRun({ course, unit }: { course: Course; unit: CourseUnit }) {
  const navigate = useNavigate();
  // drawn once per visit
  const [steps] = useState(() => spreadQuestions(unit.lessons, QUESTIONS));
  const initial = useMemo(() => newSession(steps), [steps]);
  const xp = useSessionXp();
  return (
    <SessionPlayer
      title={tr('Unit {n} checkpoint', { n: unit.index + 1 })}
      steps={steps}
      initial={initial}
      exitTo={`/learn/${course.id}`}
      onAnswer={(step, correct) => void recordAnswer(step.key, correct, true).catch(saveFailed)}
      onFinish={() => {
        void practiceTracker.flush();
        void completeCheckpoint(course.id, unit.index, unit.lessons[unit.lessons.length - 1].id).catch(saveFailed);
      }}
    >
      {(s) => (
        <FinishScreen
          icon={<Trophy className="h-14 w-14" />}
          title={tr('Unit {n} complete!', { n: unit.index + 1 })}
          subtitle={unit.title}
          session={s}
          xp={xp}
          actions={
            <Button variant="primary" size="lg" className="chunky" onClick={() => navigate(`/learn/${course.id}`)}>
              {tr('Continue')}
            </Button>
          }
        />
      )}
    </SessionPlayer>
  );
}
