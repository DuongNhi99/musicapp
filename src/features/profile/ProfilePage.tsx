import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { User, Flame, Clock, BookOpen, Trophy, CheckCircle2, Circle, Settings as SettingsIcon } from 'lucide-react';
import { useProgress } from '@/hooks/useProgress';
import { useSettings } from '@/stores/settingsStore';
import { db, localDay } from '@/services/storage/db';
import { XP_RULES } from '@/services/practice/progress';
import { COURSES } from '@/data/courses';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { PageHeader, ProgressBar, Stat, Badge } from '@/components/ui/display';
import { ButtonLink } from '@/components/ui/Button';
import { PageSkeleton } from '@/components/feedback/States';
import { formatDuration, formatRelative } from '@/utils/format';
import { cn } from '@/utils/cn';
import { BadgeTile } from '../dashboard/BadgeIcon';
import { WeekChart } from '../dashboard/WeekChart';
import { locale, tr } from '@/i18n';
import { nameOf } from '@/i18n/names';
import { describeModeKey, DIFFICULTIES } from '@/features/music-theory/ear-training/questions';

const WEEKS = 16;

export default function ProfilePage() {
  const progress = useProgress();
  const s = useSettings();
  const unlocks = useLiveQuery(() => db.achievements.toArray(), []);
  const lessons = useLiveQuery(() => db.lessonProgress.toArray(), []);
  const ear = useLiveQuery(() => db.earTraining.orderBy('createdAt').reverse().limit(5).toArray(), []);
  const perDay = useLiveQuery(async () => {
    const m = new Map<string, number>();
    (await db.practiceSessions.toArray()).forEach((x) => m.set(x.day, (m.get(x.day) ?? 0) + x.seconds));
    return m;
  }, []);
  const unlockDate = new Map(unlocks?.map((u) => [u.id, u.unlockedAt]));
  const done = new Set(lessons?.filter((l) => l.status === 'completed').map((l) => l.lessonId));

  // calendar: WEEKS columns × 7 rows, ending this week
  const cells = useMemo(() => {
    const today = new Date();
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
    return Array.from({ length: WEEKS * 7 }, (_, i) => {
      const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (WEEKS * 7 - 1 - i));
      const day = localDay(d.getTime());
      return { day, future: d > today, seconds: perDay?.get(day) ?? 0, date: d };
    });
  }, [perDay]);

  if (!progress) return <PageSkeleton />;
  const goal = progress.goalSeconds;
  const level = (sec: number) => (sec === 0 ? 0 : sec < goal * 0.34 ? 1 : sec < goal * 0.67 ? 2 : sec < goal ? 3 : 4);

  return (
    <div>
      <PageHeader
        title={s.displayName ? tr('{displayName}’s progress', { displayName: s.displayName }) : tr('Your progress')}
        subtitle={tr('{skillLevel} · focus: {focusInstrument} · all data stays on this device', { skillLevel: tr(s.skillLevel), focusInstrument: nameOf(s.focusInstrument).toLowerCase() })}
        icon={<User className="h-5 w-5" />}
        actions={
          <ButtonLink to="/settings" icon={<SettingsIcon className="h-4 w-4" />}>
            {tr('Settings')}
          </ButtonLink>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={tr('Level')} value={progress.level} hint={tr('{nextLevelXp} XP to next', { nextLevelXp: progress.nextLevelXp - progress.xp })} icon={<Trophy className="h-3.5 w-3.5" />} />
        <Stat label={tr('Streak')} value={tr('{n} d', { n: progress.streak })} hint={tr('best {bestStreak} d', { bestStreak: progress.bestStreak })} icon={<Flame className="h-3.5 w-3.5" />} />
        <Stat label={tr('Practice')} value={formatDuration(progress.totalSeconds)} hint={tr('{weekSeconds} this week', { weekSeconds: formatDuration(progress.weekSeconds) })} icon={<Clock className="h-3.5 w-3.5" />} />
        <Stat label={tr('Lessons')} value={progress.lessonsCompleted} hint={tr('completed')} icon={<BookOpen className="h-3.5 w-3.5" />} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={tr('This week')} subtitle={tr('Active minutes, last 7 days')} />
            <CardBody>
              <WeekChart week={progress.week} goalSeconds={progress.goalSeconds} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={tr('Practice calendar')} subtitle={tr('Last {weeks} weeks · darker = closer to your {goal}-minute goal', { weeks: WEEKS, goal: Math.round(goal / 60) })} />
            <CardBody>
              <div className="scroll-x">
                <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS}, 14px)` }} role="img" aria-label={tr('Practice calendar: {size} active days', { size: progress.activeDays.size })}>
                  {cells.map((c) => (
                    <div
                      key={c.day}
                      title={`${c.date.toLocaleDateString(locale())}: ${c.seconds ? formatDuration(c.seconds) : tr('no practice')}`}
                      className="h-[14px] w-[14px] rounded-[3px]"
                      style={{ background: c.future ? 'transparent' : level(c.seconds) === 0 ? 'var(--c-elevated-2)' : 'var(--c-amber)', opacity: c.future ? 0 : [1, 0.3, 0.5, 0.75, 1][level(c.seconds)] }}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1 text-[10px] text-subtle" aria-hidden>
                {tr('Less')}
                {[0, 1, 2, 3, 4].map((l) => (
                  <span key={l} className="h-3 w-3 rounded-[3px]" style={{ background: l === 0 ? 'var(--c-elevated-2)' : 'var(--c-amber)', opacity: [1, 0.3, 0.5, 0.75, 1][l] }} />
                ))}
                {tr('More')}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={tr('Course progress')} />
            <CardBody className="space-y-3">
              {COURSES.map((c) => {
                const n = c.lessons.filter((l) => done.has(l.id)).length;
                return (
                  <Link key={c.id} to={`/learn/${c.id}`} className="block rounded-lg p-1 hover:bg-elevated">
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-semibold">{c.title}</span>
                      <span className="shrink-0 font-mono text-xs text-muted">
                        {n}/{c.lessons.length}
                      </span>
                    </div>
                    <ProgressBar value={n} max={c.lessons.length} tone={n === c.lessons.length ? 'green' : 'amber'} size="sm" label={tr('{title} progress', { title: c.title })} />
                  </Link>
                );
              })}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={tr('Time by activity')} />
            <CardBody>
              {progress.byActivity.length === 0 ? (
                <p className="text-sm text-muted">{tr('No practice logged yet.')}</p>
              ) : (
                <ul className="space-y-2">
                  {progress.byActivity.map((a) => (
                    <li key={a.activity}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{nameOf(a.activity)}</span>
                        <span className="font-mono text-xs text-muted">{formatDuration(a.seconds)}</span>
                      </div>
                      <ProgressBar value={a.seconds} max={progress.byActivity[0].seconds} size="sm" label={nameOf(a.activity)} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={tr('Daily quests')} subtitle={tr('Reset at midnight')} />
            <CardBody className="space-y-2.5">
              {progress.dailyQuests.map((q) => (
                <Link key={q.id} to={q.link} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-elevated">
                  {q.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green" /> : <Circle className="h-5 w-5 shrink-0 text-subtle" />}
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm font-semibold', q.done && 'text-muted line-through')}>{q.label}</p>
                    {!q.done && <ProgressBar value={q.progress} size="sm" label={q.label} />}
                  </div>
                </Link>
              ))}
              <div className="rounded-xl border border-line bg-elevated p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue">{tr('Weekly challenge')}</p>
                <p className="mt-0.5 text-sm font-semibold">{progress.weekly.label}</p>
                <ProgressBar value={progress.weekly.progress} tone="blue" size="sm" className="mt-2" label={tr('Weekly challenge')} />
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={tr('Achievements')} subtitle={tr('{count} of {total}', { count: progress.badges.filter((b) => b.unlocked).length, total: progress.badges.length })} />
            <CardBody className="space-y-2">
              {progress.badges.map((b) => (
                <div key={b.id}>
                  <BadgeTile badge={b} />
                  {b.unlocked && unlockDate.get(b.id) && <p className="mt-0.5 pl-12 text-[10px] text-subtle">{tr('Unlocked {time}', { time: formatRelative(unlockDate.get(b.id)!) })}</p>}
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={tr('How XP works')} />
            <CardBody>
              <ul className="space-y-1 text-sm text-muted">
                <li>{tr('+{perPracticeMinute} XP per minute of active practice', { perPracticeMinute: XP_RULES.perPracticeMinute })}</li>
                <li>{tr('+{perLesson} XP per completed lesson', { perLesson: XP_RULES.perLesson })}</li>
                <li>{tr('+{perExercisePass} XP per lesson exercise passed at ≥ 80%', { perExercisePass: XP_RULES.perExercisePass })}</li>
                <li>{tr('+{perEarCorrect} XP per correct ear-training answer', { perEarCorrect: XP_RULES.perEarCorrect })}</li>
                <li>{tr('+{perRhythmPass} XP per rhythm exercise at ≥ 80%', { perRhythmPass: XP_RULES.perRhythmPass })}</li>
                <li>{tr('+{perGoalDay} XP for each day you hit your goal', { perGoalDay: XP_RULES.perGoalDay })}</li>
              </ul>
            </CardBody>
          </Card>
          {!!ear?.length && (
            <Card>
              <CardHeader title={tr('Recent ear training')} />
              <CardBody>
                <ul className="space-y-1.5 text-sm">
                  {ear.map((e) => (
                    <li key={e.id} className="flex justify-between gap-2">
                      <span>
                        {describeModeKey(e.mode)} <Badge>{DIFFICULTIES.find((d) => d.id === e.difficulty)?.name ?? e.difficulty}</Badge>
                      </span>
                      <span className="font-mono text-xs text-muted">
                        {e.correct}/{e.total} · {formatRelative(e.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
