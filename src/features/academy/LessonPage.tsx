import { useCallback, useEffect, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, CircleCheck, Clock, GraduationCap, Undo2 } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, SampleTag } from '@/components/ui/display';
import { EmptyState } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { cn } from '@/utils/cn';
import { blocksForMode, getCourse, getLesson, lessonIndex, nextLesson, prevLesson, type Course, type LearningMode, type Lesson } from '@/data/courses';
import { InstrumentBankProvider } from './audio/InstrumentBank';
import { BlockRenderer } from './blocks/BlockRenderer';
import type { QuizResult } from './blocks/QuizView';
import { markLessonComplete, markLessonIncomplete, markLessonOpened, saveAssessment, saveExerciseResult, type ExerciseResult } from './progressActions';
import { useCourseProgress } from './useCourseProgress';
import { MODE_META } from './academyUi';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export default function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  usePracticeActivity('lesson');
  const course = getCourse(courseId);
  const lesson = getLesson(courseId, lessonId);

  if (!course || !lesson)
    return (
      <EmptyState
        icon={<GraduationCap className="h-6 w-6" />}
        title={tr('Lesson not found')}
        description={tr('This lesson does not exist in the sample catalogue.')}
        action={<ButtonLink to={course ? `/learn/${course.id}` : '/learn'}>{course ? tr('Back to {title}', { title: course.title }) : tr('Back to courses')}</ButtonLink>}
      />
    );

  return (
    <InstrumentBankProvider>
      <LessonView key={lesson.id} course={course} lesson={lesson} />
    </InstrumentBankProvider>
  );
}

function LessonView({ course, lesson }: { course: Course; lesson: Lesson }) {
  const [params, setParams] = useSearchParams();
  const requested = params.get('mode') as LearningMode | null;
  const mode: LearningMode = requested && lesson.modes.includes(requested) ? requested : lesson.modes[0];
  const { course: progress } = useCourseProgress(course.id);
  const row = progress?.lessons[lesson.id];
  const completed = row?.status === 'completed';
  const idx = lessonIndex(course.id, lesson.id);
  const prev = prevLesson(course.id, lesson.id);
  const next = nextLesson(course.id, lesson.id);

  useEffect(() => {
    void markLessonOpened(course.id, lesson.id).catch(() => undefined);
    window.scrollTo({ top: 0 });
  }, [course.id, lesson.id]);

  const setMode = (m: LearningMode) => {
    const p = new URLSearchParams(params);
    if (m === lesson.modes[0]) p.delete('mode');
    else p.set('mode', m);
    setParams(p, { replace: true });
  };

  const blocks = useMemo(() => blocksForMode(lesson, mode), [lesson, mode]);

  const complete = async () => {
    try {
      await markLessonComplete(course.id, lesson.id);
      toast.success(tr('Lesson complete'), next ? tr('Up next: {title}', { title: next.title }) : tr('You finished {title}!', { title: course.title }));
    } catch {
      toast.error(tr('Could not save progress'));
    }
  };

  const onQuizResult = useCallback(
    (r: QuizResult) => {
      saveAssessment(course.id, lesson.id, r.score, r.passed)
        .then(() => {
          if (r.passed) toast.success(tr('Passed with {score}%', { score: Math.round(r.score * 100) }), tr('Lesson marked complete.'));
        })
        .catch(() => toast.error(tr('Could not save your score')));
    },
    [course.id, lesson.id],
  );

  const onExerciseResult = useCallback(
    (key: string) => (r: ExerciseResult) => {
      saveExerciseResult(course.id, lesson.id, key, r)
        .then(() => toast.success(tr('Exercise complete — {score}%', { score: Math.round(r.score * 100) }), r.challenge ? tr('Challenge result saved.') : tr('Result saved to your progress.')))
        .catch(() => toast.error(tr('Could not save your result')));
    },
    [course.id, lesson.id],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label={tr('Breadcrumb')} className="flex min-w-0 items-center gap-1 text-sm text-muted">
        <Link to="/learn" className="shrink-0 hover:text-fg">
          {tr('Learn')}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle" />
        <Link to={`/learn/${course.id}`} className="truncate font-semibold hover:text-fg">
          {course.title}
        </Link>
      </nav>

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="font-mono">
            {tr('Lesson {idx} of {count}', { idx: idx + 1, count: course.lessons.length })}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono">{tr('{minutes} min', { minutes: lesson.minutes })}</span>
          </span>
          {course.sample && <SampleTag />}
          {completed && (
            <Badge tone="green">
              <CircleCheck className="h-3 w-3" /> {tr('Completed')}
            </Badge>
          )}
          {row?.score !== undefined && (
            <Badge tone={completed ? 'green' : 'amber'}>
              {trx('Quiz best {score}', { score: <span className="font-mono">{Math.round(row.score * 100)}%</span> })}
            </Badge>
          )}
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-fg sm:text-2xl">{lesson.title}</h1>
        <p className="text-sm text-muted">{lesson.summary}</p>
      </header>

      {/* learning mode tabs */}
      <div className="sticky top-14 z-20 md:top-0 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0">
        <div role="tablist" aria-label={tr('Learning modes')} className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1 no-scrollbar">
          {lesson.modes.map((m) => {
            const active = m === mode;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m)}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors',
                  active ? 'bg-elevated text-fg ring-1 ring-line-strong' : 'text-muted hover:text-fg',
                )}
              >
                {MODE_META[m].icon(cn('h-4 w-4', active && 'text-amber'))}
                <span className="sm:hidden">{MODE_META[m].short}</span>
                <span className="hidden sm:inline">{MODE_META[m].label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="-mt-2 text-xs text-subtle">{MODE_META[mode].description}</p>

      <div role="tabpanel" aria-label={MODE_META[mode].label} className="space-y-5">
        {blocks.map((b, i) => (
          <BlockRenderer
            key={`${mode}-${i}`}
            block={b}
            challenge={mode === 'challenge'}
            onQuizResult={onQuizResult}
            bestScore={row?.score}
            record={row?.exercises?.[exerciseKey(lesson, b, i)]}
            onExerciseResult={onExerciseResult(exerciseKey(lesson, b, i))}
          />
        ))}
      </div>

      {/* footer navigation */}
      <footer className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="order-2 flex gap-2 sm:order-1">
          {prev ? (
            <ButtonLink to={`/learn/${course.id}/${prev.id}`} variant="ghost" size="sm" icon={<ChevronLeft className="h-4 w-4" />} className="max-w-[45vw] sm:max-w-xs">
              <span className="truncate">{prev.title}</span>
            </ButtonLink>
          ) : (
            <ButtonLink to={`/learn/${course.id}`} variant="ghost" size="sm" icon={<ArrowLeft className="h-4 w-4" />}>
              {tr('Course overview')}
            </ButtonLink>
          )}
        </div>
        <div className="order-1 flex flex-wrap items-center gap-2 sm:order-2">
          {completed ? (
            <Button variant="ghost" size="sm" icon={<Undo2 className="h-4 w-4" />} onClick={() => void markLessonIncomplete(course.id, lesson.id)}>
              {tr('Mark as not done')}
            </Button>
          ) : (
            <Button variant="primary" icon={<CircleCheck className="h-4 w-4" />} onClick={() => void complete()} className="flex-1 sm:flex-none">
              {tr('Mark complete')}
            </Button>
          )}
          {next ? (
            <ButtonLink to={`/learn/${course.id}/${next.id}`} variant={completed ? 'primary' : 'secondary'} className="flex-1 sm:flex-none">
              {tr('Next lesson')} <ChevronRight className="h-4 w-4" />
            </ButtonLink>
          ) : (
            <ButtonLink to={`/learn/${course.id}`} variant={completed ? 'primary' : 'secondary'} className="flex-1 sm:flex-none">
              {tr('Finish course')}
            </ButtonLink>
          )}
        </div>
      </footer>
    </div>
  );
}

/** Stable key for an exercise block: its index in the full lesson (modes only filter, preserving identity). */
function exerciseKey(lesson: Lesson, block: Lesson['blocks'][number], fallback: number): string {
  const idx = lesson.blocks.indexOf(block);
  return idx >= 0 ? String(idx) : `${block.type}-${fallback}`;
}
