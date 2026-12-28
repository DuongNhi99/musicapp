import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpenText, Check, ChevronDown, Crown, Flame, GraduationCap, Lock, Repeat, Star, Target, Trophy } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/display';
import { EmptyState, LoadingBlock } from '@/components/feedback/States';
import { useProgress } from '@/hooks/useProgress';
import { XP_RULES, type ProgressSummary } from '@/services/practice/progress';
import { db } from '@/services/storage/db';
import { useSettings } from '@/stores/settingsStore';
import { COURSES, getCourse } from '@/data/courses';
import { cn } from '@/utils/cn';
import { QuestList } from '../dashboard/QuestList';
import { InstrumentIcon } from './academyUi';
import { buildPath, type LessonNode, type PathUnit } from './path/buildPath';
import { CourseGuide } from './path/CourseGuide';
import { PathNode, type NodeTone } from './path/PathNode';
import { saveLessonSession } from './progressActions';
import { dueCount } from './review';
import { hasExercises } from './session';
import { useCourseProgress, type CourseProgress } from './useCourseProgress';
import { tr, trn } from '@/i18n';

/** Learn: the current course as a winding path of lessons. */
export default function PathPage() {
  const { courseId } = useParams();
  const focus = useSettings((s) => s.focusInstrument);
  const { byCourse, recent, loading } = useCourseProgress();
  const progress = useProgress();

  if (courseId && !getCourse(courseId))
    return (
      <EmptyState
        icon={<GraduationCap className="h-6 w-6" />}
        title={tr('Course not found')}
        description={tr('This course does not exist (or was removed from the sample catalogue).')}
        action={<ButtonLink to="/learn/courses">{tr('Back to courses')}</ButtonLink>}
      />
    );
  if (loading) return <LoadingBlock label={tr('Loading course…')} />;

  // without a course in the address: the one opened last, else the first for the learner's instrument
  const current = courseId ? byCourse[courseId] : (recent[0] ?? byCourse[(COURSES.find((c) => c.instrument === focus) ?? COURSES[0]).id]);
  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <CoursePath key={current.courseId} course={current} progress={progress} />
      <aside className="order-first space-y-4 lg:sticky lg:top-6 lg:order-none lg:self-start">
        <ReviewCard />
        {progress && (
          <Card className="hidden lg:block">
            <CardHeader title={tr('Daily quests')} subtitle={tr('Reset at midnight')} />
            <CardBody>
              <QuestList quests={progress.dailyQuests} />
            </CardBody>
          </Card>
        )}
      </aside>
    </div>
  );
}

function CoursePath({ course: p, progress }: { course: CourseProgress; progress?: ProgressSummary }) {
  const { course } = p;
  const [open, setOpen] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);
  const units = buildPath(p);
  const toggle = (id: string) => (on: boolean) => setOpen((cur) => (on ? id : cur === id ? null : cur));
  let position = 0;

  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="min-w-0">
          <Link to="/learn/courses" className="chunky flex items-center gap-2 rounded-xl border-2 border-line-strong bg-surface px-3 py-2 font-extrabold hover:bg-elevated" title={tr('Change course')}>
            <InstrumentIcon instrument={course.instrument} className="h-5 w-5 shrink-0 text-amber" />
            <span className="truncate">{course.title}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            <span className="sr-only">{tr('Change course')}</span>
          </Link>
        </h1>
        {progress && <Stats progress={progress} />}
      </div>

      {units.map((u) => (
        <section key={u.index} aria-label={tr('Unit {n}: {title}', { n: u.index + 1, title: u.title })} className="mb-10">
          <UnitBanner unit={u} onGuide={() => setGuide(true)} />
          <ol className="mt-6 space-y-4">
            {u.nodes.map((n) => (
              <LessonStop key={n.lesson.id} node={n} courseId={course.id} position={position++} open={open === n.lesson.id} onToggle={toggle(n.lesson.id)} />
            ))}
            <CheckpointStop unit={u} courseId={course.id} position={position++} open={open === `unit-${u.index}`} onToggle={toggle(`unit-${u.index}`)} />
          </ol>
        </section>
      ))}

      {p.finished && <CourseFinished p={p} />}
      <CourseGuide course={course} open={guide} onClose={() => setGuide(false)} />
    </div>
  );
}

function Stats({ progress: p }: { progress: ProgressSummary }) {
  const goal = Math.min(100, Math.round((p.todaySeconds / p.goalSeconds) * 100));
  return (
    <Link to="/profile" className="flex min-h-tap-md shrink-0 items-center gap-3 rounded-xl px-2 py-2 font-mono text-sm font-bold hover:bg-elevated sm:gap-4">
      <span className={cn('flex items-center gap-1', p.streak ? 'text-amber' : 'text-subtle')} title={tr('day streak')}>
        <Flame className="h-5 w-5" aria-hidden />
        {p.streak}
        <span className="sr-only">{tr('day streak')}</span>
      </span>
      <span className={cn('flex items-center gap-1', p.goalMetToday ? 'text-green' : 'text-muted')} title={tr("Today's goal")}>
        <Target className="h-5 w-5" aria-hidden />
        {goal}%<span className="sr-only">{tr("Today's goal")}</span>
      </span>
      <span className="hidden items-center gap-1 text-blue min-[420px]:flex" title={tr('Total XP')}>
        <Star className="h-5 w-5" aria-hidden />
        {p.xp}
        <span className="sr-only">{tr('Total XP')}</span>
      </span>
    </Link>
  );
}

const UNIT_TONES = ['bg-amber text-on-amber', 'bg-blue text-on-blue', 'bg-green text-on-green'];

function UnitBanner({ unit, onGuide }: { unit: PathUnit; onGuide: () => void }) {
  return (
    <div className={cn('sticky top-[calc(var(--topbar)+0.5rem)] z-10 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-lg md:top-3', UNIT_TONES[unit.index % UNIT_TONES.length])}>
      <div className="min-w-0">
        <p className="text-xs font-extrabold uppercase tracking-wider">{tr('Unit {n}', { n: unit.index + 1 })}</p>
        <h2 className="text-balance text-base font-extrabold leading-tight sm:text-lg">{unit.title}</h2>
      </div>
      <button type="button" onClick={onGuide} className="flex h-tap-md shrink-0 items-center gap-2 rounded-xl border-2 border-current px-3 text-sm font-extrabold">
        <BookOpenText className="h-5 w-5" aria-hidden />
        <span className="sr-only sm:not-sr-only">{tr('Guide')}</span>
      </button>
    </div>
  );
}

const STATUS_TEXT = { done: tr('Completed'), current: tr('Up next'), open: tr('Not started'), locked: tr('Locked') };

function LessonStop({ node, courseId, position, open, onToggle }: { node: LessonNode; courseId: string; position: number; open: boolean; onToggle: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { lesson, status, mastered, row } = node;
  const to = `/learn/${courseId}/${lesson.id}`;
  const place = row?.session;
  const tone: NodeTone = status === 'locked' ? 'off' : status === 'done' ? 'green' : 'amber';
  const startOver = async () => {
    await saveLessonSession(lesson.id, null).catch(() => undefined);
    navigate(to);
  };
  return (
    <PathNode
      position={position}
      tone={tone}
      icon={status === 'done' ? <Check className="h-8 w-8" strokeWidth={3.5} /> : status === 'locked' ? <Lock className="h-7 w-7" /> : <Star className="h-8 w-8 fill-current" />}
      corner={mastered ? <Crown className="h-4 w-4" /> : undefined}
      title={lesson.title}
      status={mastered ? tr('Mastered') : place && status !== 'done' ? tr('In progress') : STATUS_TEXT[status]}
      callout={status === 'current' && !open ? (place ? tr('Continue') : tr('Start')) : undefined}
      progress={status === 'current' ? (place ? place.pos / place.queue.length : 0) : undefined}
      scrollTo={status === 'current'}
      open={open}
      onToggle={onToggle}
    >
      <p className="font-extrabold">{lesson.title}</p>
      <p className="mt-1 text-sm text-muted">{status === 'locked' ? tr('Finish the lessons above to open this one, or show that you already know them.') : lesson.summary}</p>
      {status === 'done' && (row?.score ?? 0) < 1 && <p className="mt-2 text-sm font-semibold text-amber">{tr('Get every answer right first time for +{xp} XP. Try as often as you like.', { xp: XP_RULES.perPerfectLesson })}</p>}
      <div className="mt-3 space-y-2.5">
        {status === 'locked' ? (
          <ButtonLink to={`/learn/${courseId}/jump/${lesson.id}`} variant="secondary" className="w-full">
            {tr('Jump here')}
          </ButtonLink>
        ) : (
          <>
            <ButtonLink to={to} variant="primary" size="lg" className="chunky w-full">
              {place ? tr('Continue') : status === 'done' ? tr('Practise again') : tr('Start · +{xp} XP', { xp: XP_RULES.perLesson })}
            </ButtonLink>
            {place && (
              <Button variant="ghost" className="w-full" onClick={() => void startOver()}>
                {tr('Start over')}
              </Button>
            )}
            {status === 'done' && hasExercises(lesson) && (
              <ButtonLink to={`${to}?challenge=1`} variant="secondary" className="w-full" icon={<Crown className="h-4 w-4 text-amber" />}>
                {mastered ? tr('Repeat the challenge') : tr('Challenge: no hints')}
              </ButtonLink>
            )}
          </>
        )}
      </div>
    </PathNode>
  );
}

function CheckpointStop({ unit, courseId, position, open, onToggle }: { unit: PathUnit; courseId: string; position: number; open: boolean; onToggle: (o: boolean) => void }) {
  const state = unit.checkpoint;
  const title = tr('Unit {n} checkpoint', { n: unit.index + 1 });
  return (
    <PathNode
      position={position}
      tone={state === 'done' ? 'green' : state === 'open' ? 'blue' : 'off'}
      icon={<Trophy className="h-8 w-8" />}
      title={title}
      status={state === 'done' ? tr('Completed') : state === 'open' ? tr('Not started') : tr('Locked')}
      open={open}
      onToggle={onToggle}
    >
      <p className="font-extrabold">{title}</p>
      <p className="mt-1 text-sm text-muted">{state === 'locked' ? tr('Finish every lesson in this unit to open the checkpoint.') : tr('Mixed questions from every lesson in this unit.')}</p>
      {state !== 'locked' && (
        <ButtonLink to={`/learn/${courseId}/checkpoint/${unit.index + 1}`} variant="primary" size="lg" className="chunky mt-3 w-full">
          {state === 'done' ? tr('Practise again') : tr('Start')}
        </ButtonLink>
      )}
    </PathNode>
  );
}

function ReviewCard() {
  const data = useLiveQuery(async () => {
    const [stats, done] = await Promise.all([db.questionStats.toArray(), db.lessonProgress.where('status').equals('completed').count()]);
    return { due: dueCount(stats), any: stats.length > 0 || done > 0 };
  }, []);
  if (!data?.any) return null;
  return (
    <Card>
      <div className="flex items-center gap-3 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-soft text-blue">
          <Repeat className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold">{tr('Review')}</h2>
          <p className="text-xs text-muted">{data.due ? trn('{n} question is waiting', '{n} questions are waiting', data.due) : tr('All caught up')}</p>
        </div>
        <ButtonLink to="/learn/review" variant={data.due ? 'blue' : 'ghost'} size="sm">
          {data.due ? tr('Start') : tr('Practise anyway')}
        </ButtonLink>
      </div>
    </Card>
  );
}

function CourseFinished({ p }: { p: CourseProgress }) {
  const next = COURSES.find((c) => c.instrument === p.course.instrument && COURSES.indexOf(c) > COURSES.indexOf(p.course));
  return (
    <Card className="mb-10 p-5 text-center">
      <p className="text-lg font-extrabold text-green">{tr('You finished {title}!', { title: p.course.title })}</p>
      <ProgressBar value={1} tone="green" className="my-3" label={tr('{title} progress', { title: p.course.title })} />
      <ButtonLink to={next ? `/learn/${next.id}` : '/learn/courses'} variant="primary">
        {next ? tr('Next course: {title}', { title: next.title }) : tr('Choose another course')}
      </ButtonLink>
    </Card>
  );
}
