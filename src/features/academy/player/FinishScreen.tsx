import { useEffect, useRef, type ReactNode } from 'react';
import { Clock, Flame, Star, Target } from 'lucide-react';
import type { LessonSession } from '@/services/storage/db';
import type { ProgressSummary } from '@/services/practice/progress';
import { formatClock } from '@/utils/format';
import { useProgress } from '@/hooks/useProgress';
import { cn } from '@/utils/cn';
import { tr, trn } from '@/i18n';
import { firstTryScore } from '../session';

/** XP measured, not promised: the total now minus the total when the session was opened. */
export function useSessionXp(): { progress?: ProgressSummary; gained: number } {
  const progress = useProgress();
  const start = useRef<number | undefined>(undefined);
  if (progress && start.current === undefined) start.current = progress.xp;
  return { progress, gained: progress ? Math.max(0, progress.xp - (start.current ?? progress.xp)) : 0 };
}

export function FinishScreen({ icon, tone = 'amber', title, subtitle, session, xp, children, actions }: {
  icon: ReactNode;
  tone?: 'amber' | 'green' | 'blue';
  title: string;
  subtitle: ReactNode;
  session: LessonSession;
  xp: ReturnType<typeof useSessionXp>;
  children?: ReactNode;
  actions: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const accuracy = firstTryScore(session);
  const streak = xp.progress?.streak ?? 0;
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-safe">
      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-8 text-center">
        <div className={cn('path-node grid h-28 w-28 animate-pop place-items-center rounded-full', tone === 'green' ? 'node-green' : tone === 'blue' ? 'node-blue' : 'node-amber')}>{icon}</div>
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-extrabold tracking-tight focus:outline-none sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 text-muted">{subtitle}</p>
        </div>
        <dl className="grid w-full grid-cols-3 gap-2 sm:gap-3">
          <Tile tone="amber" icon={<Star className="h-5 w-5" aria-hidden />} label={tr('XP earned')} value={`+${xp.gained}`} />
          <Tile tone="green" icon={<Target className="h-5 w-5" aria-hidden />} label={tr('Right first time')} value={accuracy === undefined ? '–' : `${Math.round(accuracy * 100)}%`} />
          <Tile tone="blue" icon={<Clock className="h-5 w-5" aria-hidden />} label={tr('Time spent')} value={formatClock(session.seconds)} />
        </dl>
        {streak > 0 && (
          <p className="flex items-center gap-2 font-bold text-amber">
            <Flame className="h-5 w-5" aria-hidden /> {trn('{n} day streak', '{n} day streak', streak)}
          </p>
        )}
        {children}
      </div>
      <div className="sticky bottom-0 flex flex-col gap-3 bg-bg py-4">{actions}</div>
    </div>
  );
}

function Tile({ tone, icon, label, value }: { tone: 'amber' | 'green' | 'blue'; icon: ReactNode; label: string; value: string }) {
  const cls = { amber: 'border-amber/40 text-amber', green: 'border-green/40 text-green', blue: 'border-blue/40 text-blue' }[tone];
  return (
    <div className={cn('flex flex-col-reverse justify-end gap-1.5 rounded-2xl border-2 bg-surface p-3', cls)}>
      <dt className="text-[11px] font-bold leading-tight text-muted">{label}</dt>
      <dd className="flex items-center justify-center gap-1.5 font-mono text-lg font-bold">
        {icon}
        {value}
      </dd>
    </div>
  );
}
