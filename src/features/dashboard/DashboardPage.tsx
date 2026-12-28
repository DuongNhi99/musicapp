import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Flame, Piano, Guitar, Gauge, Metronome, Headphones, ArrowRight, Target, CheckCircle2, Circle, Trash2, GraduationCap, Layers, SlidersHorizontal } from 'lucide-react';
import { useProgress } from '@/hooks/useProgress';
import { useSettings } from '@/stores/settingsStore';
import { db } from '@/services/storage/db';
import { COURSES, getCourse, getLesson, INSTRUMENT_LABEL } from '@/data/courses';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { ButtonLink, IconButton } from '@/components/ui/Button';
import { Badge, ProgressBar, ProgressRing } from '@/components/ui/display';
import { Skeleton } from '@/components/feedback/States';
import { pretty } from '@/utils/music/notes';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { cn } from '@/utils/cn';
import { locale, tr } from '@/i18n';
import { trx } from '@/i18n/rich';

const TOOLS = [
  { to: '/studio/guitar', label: tr('Play guitar'), icon: Guitar },
  { to: '/tuner', label: tr('Tuner'), icon: Gauge },
  { to: '/theory/chords', label: tr('Chords'), icon: Layers },
  { to: '/theory/scales', label: tr('Scales'), icon: SlidersHorizontal },
  { to: '/practice', label: tr('Metronome'), icon: Metronome },
  { to: '/backing-tracks', label: tr('Jam tracks'), icon: Headphones },
];

const INSTRUMENT_ROUTES: Record<string, { label: string; icon: typeof Piano }> = {
  '/studio/guitar': { label: tr('Guitar'), icon: Guitar },
  '/studio/piano': { label: tr('Piano'), icon: Piano },
  '/studio/bass': { label: tr('Bass'), icon: Guitar },
  '/studio/drums': { label: tr('Drum Pads'), icon: Metronome },
  '/studio/ukulele': { label: tr('Ukulele'), icon: Guitar },
  '/studio/lyre': { label: tr('Lyre Harp'), icon: Lyre },
  '/studio/violin': { label: tr('Violin'), icon: Violin },
  '/studio/synth': { label: tr('Synth'), icon: Piano },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? tr('Good morning') : h < 18 ? tr('Good afternoon') : tr('Good evening');
}

export default function DashboardPage() {
  const progress = useProgress();
  const name = useSettings((s) => s.displayName);
  const focus = useSettings((s) => s.focusInstrument);
  const lastRoute = useSettings((s) => s.lastInstrumentRoute);
  const goalMin = useSettings((s) => s.dailyGoalMinutes);

  const courseState = useLiveQuery(() => db.courseState.orderBy('updatedAt').reverse().first(), []);
  const lessonProgress = useLiveQuery(() => db.lessonProgress.toArray(), []);
  const practiceItems = useLiveQuery(() => db.practiceItems.orderBy('createdAt').reverse().limit(6).toArray(), []);
  const done = new Set(lessonProgress?.filter((l) => l.status === 'completed').map((l) => l.lessonId));

  // continue learning: last opened course, else the first course for the focus instrument
  const continueCourse = courseState ? getCourse(courseState.courseId) : undefined;
  const fallbackCourse = COURSES.find((c) => c.instrument === focus) ?? COURSES[0];
  const course = continueCourse ?? fallbackCourse;
  const nextUp = course ? (continueCourse && courseState ? getLesson(course.id, courseState.lastLessonId) : undefined) ?? course.lessons.find((l) => !done.has(l.id)) ?? course.lessons[0] : undefined;
  const courseDone = course ? course.lessons.filter((l) => done.has(l.id)).length : 0;

  const lastInstrument = INSTRUMENT_ROUTES[lastRoute] ?? INSTRUMENT_ROUTES['/studio/guitar'];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {greeting()}
            {name ? `, ${name}` : ''}
          </h1>
        </div>
        {progress && (
          <Link to="/profile" className={cn('flex items-center gap-1.5 rounded-xl border px-3 py-2', progress.streak ? 'border-amber/30 bg-amber-soft text-amber' : 'border-line bg-surface text-muted hover:text-fg')} title={tr('Consecutive days with at least 1 minute of practice. Open your progress.')}>
            <Flame className="h-4 w-4" />
            <span className="font-mono text-sm font-bold">{progress.streak}</span>
            <span className="text-xs font-semibold">{tr('day streak')}</span>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* continue learning */}
        <Card className="lg:col-span-2">
          <CardHeader title={tr('Continue learning')} subtitle={continueCourse ? tr('Pick up where you left off') : tr('Recommended starting point')} icon={<GraduationCap className="h-4 w-4" />} action={<Link to="/learn" className="text-xs font-semibold text-muted hover:text-fg">{tr('All courses')}</Link>} />
          <CardBody>
            {course && nextUp ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="amber">{tr(course.level)}</Badge>
                    <Badge>{INSTRUMENT_LABEL[course.instrument]}</Badge>
                    {course.sample && <Badge tone="blue">{tr('Sample course')}</Badge>}
                  </div>
                  <p className="mt-2 text-lg font-bold">{course.title}</p>
                  <p className="text-sm text-muted">
                    {trx('Next: {title} · {minutes} min', { title: <span className="font-semibold text-fg">{nextUp.title}</span>, minutes: nextUp.minutes })}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={courseDone} max={course.lessons.length} label={tr('{title} progress', { title: course.title })} />
                    <span className="shrink-0 font-mono text-xs text-muted">
                      {courseDone}/{course.lessons.length}
                    </span>
                  </div>
                </div>
                <ButtonLink to={`/learn/${course.id}/${nextUp.id}`} variant="primary" icon={<ArrowRight className="h-4 w-4" />}>
                  {continueCourse ? tr('Continue') : tr('Start')}
                </ButtonLink>
              </div>
            ) : (
              <Skeleton className="h-24" />
            )}
          </CardBody>
        </Card>

        {/* daily goal */}
        <Card>
          <CardHeader title={tr("Today's goal")} subtitle={tr('{goalMin} minutes of active practice', { goalMin })} icon={<Target className="h-4 w-4" />} action={<Link to="/settings" className="text-xs font-semibold text-muted hover:text-fg">{tr('Edit')}</Link>} />
          <CardBody className="flex items-center gap-5">
            {progress ? (
              <>
                <ProgressRing value={progress.todaySeconds / progress.goalSeconds} size={104} stroke={9} tone={progress.goalMetToday ? 'green' : 'amber'} label={tr('{percent}% of daily goal', { percent: Math.round((progress.todaySeconds / progress.goalSeconds) * 100) })}>
                  <div className="text-center">
                    <div className="font-mono text-xl font-bold">{Math.floor(progress.todaySeconds / 60)}</div>
                    <div className="text-[10px] font-semibold uppercase text-subtle">{tr('of {goalMin} min', { goalMin })}</div>
                  </div>
                </ProgressRing>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  <p className={cn('font-semibold', progress.goalMetToday ? 'text-green' : 'text-fg')}>{progress.goalMetToday ? tr('Goal reached — great work!') : progress.todaySeconds ? tr('{minutes} min to go', { minutes: Math.ceil((progress.goalSeconds - progress.todaySeconds) / 60) }) : tr('No practice yet today')}</p>
                  <p className="text-xs text-muted">{tr('Only time spent actually playing, tuning or training counts.')}</p>
                  <ButtonLink to={lastRoute} size="sm" icon={<lastInstrument.icon className="h-4 w-4" />}>
                    {tr('Play {label}', { label: lastInstrument.label })}
                  </ButtonLink>
                </div>
              </>
            ) : (
              <Skeleton className="h-[104px] w-full" />
            )}
          </CardBody>
        </Card>
      </div>

      {/* tools */}
      <nav aria-label={tr('Guitar tools')} className="grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3">
        {TOOLS.map((t) => (
          <Link key={t.to} to={t.to} className="card flex flex-col items-center gap-2 px-2 py-4 text-center hover:border-line-strong">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-elevated text-amber">
              <t.icon className="h-5 w-5" />
            </span>
            <span className="text-xs font-bold sm:text-sm">{t.label}</span>
          </Link>
        ))}
      </nav>

      {/* practice list: only once something has been saved to it */}
      {!!practiceItems?.length && (
        <Card>
          <CardHeader title={tr('Practice list')} subtitle={tr('Saved from chords, scales & progressions')} icon={<CheckCircle2 className="h-4 w-4" />} />
          <CardBody>
            <ul className="space-y-1">
              {practiceItems.map((it) => (
                <li key={it.id} className="flex items-center gap-2">
                  <button type="button" aria-label={it.done ? tr('Mark {label} not done', { label: it.label }) : tr('Mark {label} done', { label: it.label })} onClick={() => it.id && db.practiceItems.update(it.id, { done: !it.done })} className="shrink-0">
                    {it.done ? <CheckCircle2 className="h-5 w-5 text-green" /> : <Circle className="h-5 w-5 text-subtle" />}
                  </button>
                  <span className={cn('min-w-0 flex-1 truncate text-sm', it.done && 'text-muted line-through')}>{pretty(it.label)}</span>
                  <IconButton label={tr('Remove {label}', { label: it.label })} size="sm" onClick={() => it.id && db.practiceItems.delete(it.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
