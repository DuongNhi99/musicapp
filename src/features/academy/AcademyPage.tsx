import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Clock, GraduationCap, Layers, SearchX } from 'lucide-react';
import { ButtonLink, Button } from '@/components/ui/Button';
import { PageHeader, ProgressBar, SampleTag } from '@/components/ui/display';
import { Segmented } from '@/components/ui/controls';
import { EmptyState } from '@/components/feedback/States';
import { COURSES, COURSE_INSTRUMENTS, COURSE_LEVELS, INSTRUMENT_LABEL, type CourseInstrument, type CourseLevel } from '@/data/courses';
import { useSettings } from '@/stores/settingsStore';
import { cn } from '@/utils/cn';
import { useCourseProgress, type CourseProgress } from './useCourseProgress';
import { InstrumentIcon, LevelBadge, minutesLabel } from './academyUi';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

type InstrumentFilter = 'all' | CourseInstrument;
type LevelFilter = 'all' | CourseLevel;

export default function AcademyPage() {
  const [params, setParams] = useSearchParams();
  // start on the learner's own instrument; "All" is one tap away
  const focus = useSettings((s) => s.focusInstrument);
  const instrument = (params.get('instrument') as InstrumentFilter | null) ?? COURSE_INSTRUMENTS.find((i) => i === focus) ?? 'all';
  // each instrument has only a couple of courses, so level only filters the full list
  const level = instrument === 'all' ? ((params.get('level') as LevelFilter | null) ?? 'all') : 'all';
  const { byCourse, recent } = useCourseProgress();

  const setFilter = (key: 'instrument' | 'level', value: string) => {
    const next = new URLSearchParams(params);
    if (key === 'level' && value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const filtered = useMemo(() => COURSES.filter((c) => (instrument === 'all' || c.instrument === instrument) && (level === 'all' || c.level === level)), [instrument, level]);
  const resume = recent.find((p) => !p.finished);
  const totals = useMemo(() => {
    const all = Object.values(byCourse);
    return { done: all.reduce((a, p) => a + p.completed, 0), total: all.reduce((a, p) => a + p.total, 0) };
  }, [byCourse]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('Learn')}
        subtitle={tr('Structured courses with interactive, self-checking exercises.')}
        icon={<GraduationCap className="h-5 w-5" />}
        actions={<SampleTag>{tr('Sample courses')}</SampleTag>}
      />

      {resume && (
        <Link to={`/learn/${resume.courseId}/${resume.resumeLesson.id}`} className="card group flex items-center gap-3 p-4 transition-colors hover:border-line-strong sm:gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-soft text-amber">
            <InstrumentIcon instrument={resume.course.instrument} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-subtle">{tr('Continue where you left off')}</div>
            <div className="truncate text-sm font-bold text-fg sm:text-base">{resume.resumeLesson.title}</div>
            <div className="truncate text-xs text-muted">
              {trx('{title} · {completed} lessons done', { title: resume.course.title, completed: <span className="font-mono">{resume.completed}/{resume.total}</span> })}
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-amber" />
        </Link>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div>
            <div className="mb-1 text-xs font-semibold text-muted">{tr('Instrument')}</div>
            <Segmented<InstrumentFilter>
              label={tr('Filter by instrument')}
              size="sm"
              value={instrument}
              onChange={(v) => setFilter('instrument', v)}
              options={[{ value: 'all', label: tr('All') }, ...COURSE_INSTRUMENTS.map((i) => ({ value: i, label: INSTRUMENT_LABEL[i] }))]}
            />
          </div>
          {instrument === 'all' && (
            <div>
              <div className="mb-1 text-xs font-semibold text-muted">{tr('Level')}</div>
              <Segmented<LevelFilter> label={tr('Filter by level')} size="sm" value={level} onChange={(v) => setFilter('level', v)} options={[{ value: 'all', label: tr('All levels') }, ...COURSE_LEVELS.map((l) => ({ value: l, label: tr(l) }))]} />
            </div>
          )}
        </div>
        {totals.total > 0 && (
          <div className="text-sm text-muted lg:text-right">
            {trx('{done}/{total} lessons completed across all courses', { done: <span className="font-mono text-fg">{totals.done}</span>, total: <span className="font-mono">{totals.total}</span> })}
          </div>
        )}
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <CourseCard key={c.id} progress={byCourse[c.id]} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<SearchX className="h-6 w-6" />}
          title={tr('No courses here yet')}
          description={tr('No course matches these filters. Try another level or instrument, or clear the filters to see every course.')}
          action={
            <Button onClick={() => setParams(new URLSearchParams({ instrument: 'all' }), { replace: true })} variant="secondary">
              {tr('Clear filters')}
            </Button>
          }
        />
      )}
    </div>
  );
}

function CourseCard({ progress }: { progress: CourseProgress }) {
  const c = progress.course;
  const short = c.lessons.length <= 4;
  return (
    <article className="card flex flex-col p-4 transition-colors hover:border-line-strong sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-elevated text-amber">
          <InstrumentIcon instrument={c.instrument} />
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          <LevelBadge level={c.level} />
          {short && <span className="inline-flex items-center rounded-md border border-line bg-elevated px-1.5 py-0.5 text-[11px] font-bold text-muted">{tr('Short course')}</span>}
          {c.sample && <SampleTag>{tr('Sample')}</SampleTag>}
        </div>
      </div>
      <h2 className="mt-3 text-base font-extrabold tracking-tight text-fg">
        <Link to={`/learn/${c.id}`} className="hover:text-amber focus-visible:underline">
          {c.title}
        </Link>
      </h2>
      <p className="mt-1 flex-1 text-sm text-muted">{c.summary}</p>
      <div className="mt-3 flex items-center gap-3 text-xs text-subtle">
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" />
          {trx('{count} lessons', { count: <span className="font-mono">{c.lessons.length}</span> })}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          <span className="font-mono">{minutesLabel(c.estimatedMinutes)}</span>
        </span>
        <span>{INSTRUMENT_LABEL[c.instrument]}</span>
      </div>
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className={cn('font-semibold', progress.finished ? 'text-green' : 'text-muted')}>{progress.finished ? tr('Completed') : progress.started ? tr('In progress') : tr('Not started')}</span>
          <span className="font-mono text-muted">
            {progress.completed}/{progress.total}
          </span>
        </div>
        <ProgressBar value={progress.fraction} tone={progress.finished ? 'green' : 'amber'} size="sm" label={tr('{title} progress', { title: c.title })} />
      </div>
      <div className="mt-4 flex gap-2">
        <ButtonLink to={`/learn/${c.id}`} variant="secondary" size="sm" className="flex-1">
          {tr('Details')}
        </ButtonLink>
        <ButtonLink to={`/learn/${c.id}/${progress.resumeLesson.id}`} variant={progress.started && !progress.finished ? 'primary' : 'outline'} size="sm" className="flex-1">
          {progress.finished ? tr('Review') : progress.started ? tr('Continue') : tr('Start')}
        </ButtonLink>
      </div>
    </article>
  );
}
