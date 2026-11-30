import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Flame, Piano, Guitar, Gauge, Metronome, FileMusic, Headphones, ArrowRight, Target, Trophy, CheckCircle2, Circle, Trash2, GraduationCap, Clock, Sparkles } from 'lucide-react';
import { useProgress } from '@/hooks/useProgress';
import { useSettings } from '@/stores/settingsStore';
import { db, type ActivityKind } from '@/services/storage/db';
import { COURSES, getCourse, getLesson } from '@/data/courses';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { ButtonLink, IconButton } from '@/components/ui/Button';
import { Badge, ProgressBar, ProgressRing } from '@/components/ui/display';
import { Skeleton } from '@/components/feedback/States';
import { formatDuration } from '@/utils/format';
import { pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { WeekChart } from './WeekChart';
import { BadgeTile } from './BadgeIcon';

const QUICK = [
  { to: '/studio/piano', label: 'Piano', icon: Piano },
  { to: '/studio/guitar', label: 'Guitar', icon: Guitar },
  { to: '/tuner', label: 'Tuner', icon: Gauge },
  { to: '/practice?tab=metronome', label: 'Metronome', icon: Metronome },
  { to: '/sheet', label: 'Sheet Player', icon: FileMusic },
  { to: '/backing-tracks', label: 'Jam Tracks', icon: Headphones },
];

const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  piano: 'Piano',
  guitar: 'Guitar',
  bass: 'Bass',
  drums: 'Drums',
  ukulele: 'Ukulele',
  synth: 'Synth',
  tuner: 'Tuning',
  metronome: 'Metronome',
  rhythm: 'Rhythm',
  sheet: 'Sheet music',
  theory: 'Theory',
  'ear-training': 'Ear training',
  lesson: 'Lessons',
  'backing-track': 'Jamming',
};

const INSTRUMENT_ROUTES: Record<string, { label: string; icon: typeof Piano }> = {
  '/studio/piano': { label: 'Piano', icon: Piano },
  '/studio/guitar': { label: 'Guitar', icon: Guitar },
  '/studio/bass': { label: 'Bass', icon: Guitar },
  '/studio/drums': { label: 'Drum Pads', icon: Metronome },
  '/studio/ukulele': { label: 'Ukulele', icon: Guitar },
  '/studio/synth': { label: 'Synth', icon: Piano },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function DashboardPage() {
  const progress = useProgress();
  const name = useSettings((s) => s.displayName);
  const focus = useSettings((s) => s.focusInstrument);
  const level = useSettings((s) => s.skillLevel);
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

  // recommended: next unfinished lessons across courses matching focus/level, then others
  const recommended = COURSES.slice()
    .sort((a, b) => Number(b.instrument === focus) - Number(a.instrument === focus) || Number(b.level === level) - Number(a.level === level))
    .flatMap((c) => {
      const l = c.lessons.find((x) => !done.has(x.id));
      return l && c.id !== course?.id ? [{ course: c, lesson: l }] : [];
    })
    .slice(0, 3);

  const lastInstrument = INSTRUMENT_ROUTES[lastRoute] ?? INSTRUMENT_ROUTES['/studio/piano'];
  const isFirstRun = progress && progress.totalSeconds === 0 && progress.lessonsCompleted === 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {greeting()}
            {name ? `, ${name}` : ''}
          </h1>
        </div>
        {progress && (
          <div className="flex items-center gap-2">
            <div className={cn('flex items-center gap-1.5 rounded-xl border px-3 py-2', progress.streak ? 'border-amber/30 bg-amber-soft text-amber' : 'border-line bg-surface text-muted')} title="Consecutive days with at least 1 minute of practice">
              <Flame className="h-4 w-4" />
              <span className="font-mono text-sm font-bold">{progress.streak}</span>
              <span className="text-xs font-semibold">day streak</span>
            </div>
            <Link to="/profile" className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-muted hover:text-fg">
              <Trophy className="h-4 w-4 text-blue" />
              <span className="text-xs font-semibold">Level</span>
              <span className="font-mono text-sm font-bold text-fg">{progress.level}</span>
            </Link>
          </div>
        )}
      </div>

      {isFirstRun && (
        <div className="flex flex-col gap-3 rounded-2xl border border-blue/30 bg-blue-soft p-4 sm:flex-row sm:items-center">
          <Sparkles className="h-6 w-6 shrink-0 text-blue" />
          <div className="flex-1">
            <p className="font-bold">Welcome to MUSORA</p>
            <p className="text-sm text-muted">Your stats start empty and only grow from real playing — notes, beats, lessons. Start with a lesson or tune up your instrument.</p>
          </div>
          <div className="flex gap-2">
            {nextUp && course && (
              <ButtonLink to={`/learn/${course.id}/${nextUp.id}`} variant="primary" size="sm">
                Start first lesson
              </ButtonLink>
            )}
            <ButtonLink to="/tuner" size="sm">
              Tune up
            </ButtonLink>
          </div>
        </div>
      )}

      {/* quick launch */}
      <nav aria-label="Quick launch" className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-6 sm:px-0">
        {QUICK.map((q) => (
          <Link key={q.to} to={q.to} className="card flex min-w-[96px] shrink-0 flex-col items-center gap-2 px-3 py-3 text-center hover:border-line-strong sm:min-w-0">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-elevated text-amber">
              <q.icon className="h-5 w-5" />
            </span>
            <span className="text-xs font-bold">{q.label}</span>
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* daily goal */}
        <Card>
          <CardHeader title="Today's goal" subtitle={`${goalMin} minutes of active practice`} icon={<Target className="h-4 w-4" />} action={<Link to="/settings" className="text-xs font-semibold text-muted hover:text-fg">Edit</Link>} />
          <CardBody className="flex items-center gap-5">
            {progress ? (
              <>
                <ProgressRing value={progress.todaySeconds / progress.goalSeconds} size={104} stroke={9} tone={progress.goalMetToday ? 'green' : 'amber'} label={`${Math.round((progress.todaySeconds / progress.goalSeconds) * 100)}% of daily goal`}>
                  <div className="text-center">
                    <div className="font-mono text-xl font-bold">{Math.floor(progress.todaySeconds / 60)}</div>
                    <div className="text-[10px] font-semibold uppercase text-subtle">of {goalMin} min</div>
                  </div>
                </ProgressRing>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  <p className={cn('font-semibold', progress.goalMetToday ? 'text-green' : 'text-fg')}>{progress.goalMetToday ? 'Goal reached — great work!' : progress.todaySeconds ? `${Math.ceil((progress.goalSeconds - progress.todaySeconds) / 60)} min to go` : 'No practice yet today'}</p>
                  <p className="text-xs text-muted">Only time spent actually playing, tuning or training counts.</p>
                  <ButtonLink to={lastRoute} size="sm" variant="primary" icon={<lastInstrument.icon className="h-4 w-4" />}>
                    Play {lastInstrument.label}
                  </ButtonLink>
                </div>
              </>
            ) : (
              <Skeleton className="h-[104px] w-full" />
            )}
          </CardBody>
        </Card>

        {/* continue learning */}
        <Card className="lg:col-span-2">
          <CardHeader title="Continue learning" subtitle={continueCourse ? 'Pick up where you left off' : 'Recommended starting point'} icon={<GraduationCap className="h-4 w-4" />} action={<Link to="/learn" className="text-xs font-semibold text-muted hover:text-fg">All courses</Link>} />
          <CardBody>
            {course && nextUp ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="amber">{course.level}</Badge>
                    <Badge>{course.instrument}</Badge>
                    {course.sample && <Badge tone="blue">Sample course</Badge>}
                  </div>
                  <p className="mt-2 text-lg font-bold">{course.title}</p>
                  <p className="text-sm text-muted">
                    Next: <span className="font-semibold text-fg">{nextUp.title}</span> · {nextUp.minutes} min
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={courseDone} max={course.lessons.length} label={`${course.title} progress`} />
                    <span className="shrink-0 font-mono text-xs text-muted">
                      {courseDone}/{course.lessons.length}
                    </span>
                  </div>
                </div>
                <ButtonLink to={`/learn/${course.id}/${nextUp.id}`} variant="primary" icon={<ArrowRight className="h-4 w-4" />}>
                  {continueCourse ? 'Continue' : 'Start'}
                </ButtonLink>
              </div>
            ) : (
              <Skeleton className="h-24" />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* practice summary */}
        <Card className="lg:col-span-2">
          <CardHeader title="Practice time" subtitle="Active minutes, last 7 days" icon={<Clock className="h-4 w-4" />} />
          <CardBody>
            {progress ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
                <WeekChart week={progress.week} goalSeconds={progress.goalSeconds} />
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-elevated p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-subtle">Today</p>
                      <p className="font-mono text-base font-bold">{formatDuration(progress.todaySeconds)}</p>
                    </div>
                    <div className="rounded-xl bg-elevated p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-subtle">This week</p>
                      <p className="font-mono text-base font-bold">{formatDuration(progress.weekSeconds)}</p>
                    </div>
                  </div>
                  {progress.byActivity.length ? (
                    <ul className="space-y-1.5">
                      {progress.byActivity.slice(0, 4).map((a) => (
                        <li key={a.activity} className="flex items-center justify-between text-xs">
                          <span className="text-muted">{ACTIVITY_LABEL[a.activity]}</span>
                          <span className="font-mono">{formatDuration(a.seconds)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">Play any instrument, use the metronome or tuner to start logging time.</p>
                  )}
                </div>
              </div>
            ) : (
              <Skeleton className="h-36" />
            )}
          </CardBody>
        </Card>

        {/* quests */}
        <Card>
          <CardHeader title="Daily quests" subtitle="Reset at midnight" icon={<Sparkles className="h-4 w-4" />} />
          <CardBody className="space-y-2.5">
            {progress ? (
              <>
                {progress.dailyQuests.map((q) => (
                  <Link key={q.id} to={q.link} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-elevated">
                    {q.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green" /> : <Circle className="h-5 w-5 shrink-0 text-subtle" />}
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm font-semibold', q.done && 'text-muted line-through')}>{q.label}</p>
                      {!q.done && <ProgressBar value={q.progress} size="sm" label={q.label} />}
                    </div>
                  </Link>
                ))}
                <div className="mt-2 rounded-xl border border-line bg-elevated p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue">Weekly challenge</p>
                  <p className="mt-0.5 text-sm font-semibold">{progress.weekly.label}</p>
                  <ProgressBar value={progress.weekly.progress} tone="blue" size="sm" className="mt-2" label="Weekly challenge" />
                </div>
              </>
            ) : (
              <Skeleton className="h-32" />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* recommended */}
        <Card>
          <CardHeader title="Recommended lessons" subtitle={`For ${focus} · ${level}`} icon={<GraduationCap className="h-4 w-4" />} />
          <CardBody className="space-y-2">
            {recommended.length ? (
              recommended.map(({ course: c, lesson: l }) => (
                <Link key={l.id} to={`/learn/${c.id}/${l.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-elevated/50 p-3 hover:border-line-strong">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{l.title}</p>
                    <p className="truncate text-xs text-muted">
                      {c.title} · {l.minutes} min
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-subtle" />
                </Link>
              ))
            ) : (
              <p className="text-sm text-muted">You’ve started every course — keep going from “Continue learning”.</p>
            )}
          </CardBody>
        </Card>

        {/* achievements */}
        <Card>
          <CardHeader title="Achievements" subtitle={progress ? `${progress.badges.filter((b) => b.unlocked).length} of ${progress.badges.length} unlocked` : undefined} icon={<Trophy className="h-4 w-4" />} action={<Link to="/profile" className="text-xs font-semibold text-muted hover:text-fg">All</Link>} />
          <CardBody className="space-y-2">
            {progress ? (
              <>
                <div className="mb-1">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-semibold">Level {progress.level}</span>
                    <span className="font-mono text-muted">
                      {progress.xp - progress.levelStartXp}/{progress.nextLevelXp - progress.levelStartXp} XP
                    </span>
                  </div>
                  <ProgressBar value={progress.xp - progress.levelStartXp} max={progress.nextLevelXp - progress.levelStartXp} tone="blue" label="Level progress" />
                </div>
                {[...progress.badges]
                  .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress - a.progress)
                  .slice(0, 3)
                  .map((b) => (
                    <BadgeTile key={b.id} badge={b} compact />
                  ))}
              </>
            ) : (
              <Skeleton className="h-32" />
            )}
          </CardBody>
        </Card>

        {/* practice list */}
        <Card>
          <CardHeader title="Practice list" subtitle="Saved from chords, scales & progressions" icon={<CheckCircle2 className="h-4 w-4" />} />
          <CardBody>
            {!practiceItems?.length ? (
              <p className="text-sm text-muted">
                Nothing here yet. Use “Practice” in the <Link to="/theory/chords" className="font-semibold text-amber hover:underline">Chord Library</Link> or <Link to="/theory/scales" className="font-semibold text-amber hover:underline">Scale Library</Link> to add items.
              </p>
            ) : (
              <ul className="space-y-1">
                {practiceItems.map((it) => (
                  <li key={it.id} className="flex items-center gap-2">
                    <button type="button" aria-label={it.done ? `Mark ${it.label} not done` : `Mark ${it.label} done`} onClick={() => it.id && db.practiceItems.update(it.id, { done: !it.done })} className="shrink-0">
                      {it.done ? <CheckCircle2 className="h-5 w-5 text-green" /> : <Circle className="h-5 w-5 text-subtle" />}
                    </button>
                    <span className={cn('min-w-0 flex-1 truncate text-sm', it.done && 'text-muted line-through')}>{pretty(it.label)}</span>
                    <IconButton label={`Remove ${it.label}`} size="sm" onClick={() => it.id && db.practiceItems.delete(it.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
