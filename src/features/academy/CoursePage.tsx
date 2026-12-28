import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CircleCheck, Clock, GraduationCap, Layers, ListChecks, Tag } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { Badge, PageHeader, ProgressRing, SampleTag } from '@/components/ui/display';
import { EmptyState, LoadingBlock } from '@/components/feedback/States';
import { getCourse, INSTRUMENT_LABEL, LEARNING_MODES } from '@/data/courses';
import { cn } from '@/utils/cn';
import { useCourseProgress } from './useCourseProgress';
import { InstrumentIcon, LevelBadge, MODE_META, minutesLabel } from './academyUi';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export default function CoursePage() {
  const { courseId = '' } = useParams();
  const course = getCourse(courseId);
  const { course: progress, loading } = useCourseProgress(courseId);

  if (!course)
    return (
      <EmptyState
        icon={<GraduationCap className="h-6 w-6" />}
        title={tr('Course not found')}
        description={tr('This course does not exist (or was removed from the sample catalogue).')}
        action={<ButtonLink to="/learn">{tr('Back to courses')}</ButtonLink>}
      />
    );
  if (!progress || loading) return <LoadingBlock label={tr('Loading course…')} />;

  const modesInCourse = LEARNING_MODES.filter((m) => course.lessons.some((l) => l.modes.includes(m)));
  const resume = progress.resumeLesson;

  return (
    <div className="space-y-5">
      <Link to="/learn" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> {tr('Learn')}
      </Link>
      <PageHeader
        title={course.title}
        subtitle={course.summary}
        icon={<InstrumentIcon instrument={course.instrument} />}
        actions={
          <>
            <LevelBadge level={course.level} />
            <Badge tone="neutral">{INSTRUMENT_LABEL[course.instrument]}</Badge>
            {course.sample && <SampleTag />}
          </>
        }
        className="mb-0 sm:mb-0"
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="card p-4 sm:p-5">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-subtle">{tr('Overview')}</h2>
            <p className="text-[15px] leading-relaxed text-muted">{course.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {modesInCourse.map((m) => (
                <span key={m} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated/60 px-2 py-1 text-xs font-semibold text-muted" title={MODE_META[m].description}>
                  {MODE_META[m].icon('h-3.5 w-3.5 text-amber')}
                  {MODE_META[m].label}
                </span>
              ))}
            </div>
          </section>

          <section className="card overflow-hidden">
            <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-subtle">{tr('Lessons')}</h2>
              <span className="text-xs text-muted">
                {trx('{count} lessons · {duration}', { count: <span className="font-mono">{course.lessons.length}</span>, duration: <span className="font-mono">{minutesLabel(course.estimatedMinutes)}</span> })}
              </span>
            </header>
            <ol className="divide-y divide-line">
              {course.lessons.map((l, i) => {
                const p = progress.lessons[l.id];
                const done = p?.status === 'completed';
                const isResume = l.id === resume.id && !progress.finished;
                return (
                  <li key={l.id}>
                    <Link to={`/learn/${course.id}/${l.id}`} className={cn('flex items-start gap-3 px-4 py-3 transition-colors hover:bg-elevated/60 sm:px-5', isResume && 'bg-amber-soft/40')}>
                      <span
                        className={cn(
                          'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border font-mono text-xs font-bold',
                          done ? 'border-green/40 bg-green-soft text-green' : p ? 'border-amber/40 bg-amber-soft text-amber' : 'border-line bg-elevated text-muted',
                        )}
                        aria-label={done ? tr('Completed') : p ? tr('Started') : tr('Not started')}
                      >
                        {done ? <CircleCheck className="h-4 w-4" /> : i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-sm font-bold text-fg">{l.title}</span>
                          {isResume && <Badge tone="amber">{tr('Up next')}</Badge>}
                          {p?.score !== undefined && (
                            <Badge tone={done ? 'green' : 'neutral'}>
                              {trx('Quiz {score}', { score: <span className="font-mono">{Math.round(p.score * 100)}%</span> })}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted">{l.summary}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-subtle">
                          {l.modes.map((m) => (
                            <span key={m} title={MODE_META[m].label} aria-label={MODE_META[m].label}>
                              {MODE_META[m].icon('h-3.5 w-3.5')}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs text-subtle">{tr('{minutes} min', { minutes: l.minutes })}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <ProgressRing value={progress.fraction} size={72} tone={progress.finished ? 'green' : 'amber'} label={tr('{fraction}% complete', { fraction: Math.round(progress.fraction * 100) })}>
                <span className="font-mono text-sm font-bold">{Math.round(progress.fraction * 100)}%</span>
              </ProgressRing>
              <div className="min-w-0">
                <div className="text-sm font-bold text-fg">{progress.finished ? tr('Course complete') : progress.started ? tr('In progress') : tr('Not started yet')}</div>
                <div className="text-xs text-muted">
                  {trx('{completed} of {total} lessons completed', { completed: <span className="font-mono">{progress.completed}</span>, total: <span className="font-mono">{progress.total}</span> })}
                </div>
                {progress.lastLesson && <div className="mt-0.5 truncate text-xs text-subtle">{tr('Last opened: {title}', { title: progress.lastLesson.title })}</div>}
              </div>
            </div>
            <ButtonLink to={`/learn/${course.id}/${resume.id}`} variant="primary" className="mt-4 w-full" icon={<ArrowRight className="h-4 w-4" />}>
              {progress.finished ? tr('Review course') : progress.started ? tr('Continue: {title}', { title: resume.title }) : tr('Start the course')}
            </ButtonLink>
          </section>

          <section className="card space-y-3 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Clock className="h-4 w-4 text-subtle" /> {trx('About {duration} in total', { duration: <span className="font-mono text-fg">{minutesLabel(course.estimatedMinutes)}</span> })}
            </div>
            <div className="flex items-center gap-2 text-sm text-muted">
              <Layers className="h-4 w-4 text-subtle" /> {trx('{count} lessons', { count: <span className="font-mono text-fg">{course.lessons.length}</span> })}
            </div>
            <div>
              <h3 className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-subtle">
                <ListChecks className="h-3.5 w-3.5" /> {tr('Prerequisites')}
              </h3>
              {course.prerequisites.length ? (
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-subtle">
                  {course.prerequisites.map((p) => {
                    const pre = getCourse(p);
                    return (
                      <li key={p}>
                        {pre ? (
                          <>
                            {trx('Recommended first: {title}', { title: <Link to={`/learn/${pre.id}`} className="font-semibold text-amber hover:underline">
                              {pre.title}
                            </Link> })}
                          </>
                        ) : (
                          p
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted">{tr('None — start right away.')}</p>
              )}
            </div>
            <div>
              <h3 className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-subtle">
                <Tag className="h-3.5 w-3.5" /> {tr('Topics')}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {course.tags.map((t) => (
                  <Badge key={t} tone="neutral">
                    {t}
                  </Badge>
                ))}
              </div>
            </div>
            {course.sample && <p className="text-xs text-subtle">{tr('Original sample content written for MUSORA. Video segments are placeholders and are not included.')}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
