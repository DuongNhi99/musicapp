import { useEffect, useState } from 'react';
import { CircleCheck, Loader2, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/display';
import type { LoadState } from '@/services/audio/instruments/Instrument';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

export function LoadBadge({ state }: { state: LoadState }) {
  if (state === 'ready') return null;
  if (state === 'loading')
    return (
      <Badge tone="neutral">
        <Loader2 className="h-3 w-3 animate-spin" /> {tr('Loading sound')}
      </Badge>
    );
  if (state === 'fallback') return <Badge tone="amber">{tr('Synth fallback')}</Badge>;
  return <Badge tone="red">{tr('Sound unavailable')}</Badge>;
}

/** Wall-clock stopwatch for Challenge mode (display only — not a musical clock). */
export function useStopwatch() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    if (startedAt === null || stoppedAt !== null) return;
    const id = window.setInterval(() => force((x) => x + 1), 100);
    return () => window.clearInterval(id);
  }, [startedAt, stoppedAt]);
  const elapsed = startedAt === null ? 0 : ((stoppedAt ?? performance.now()) - startedAt) / 1000;
  return {
    elapsed,
    running: startedAt !== null && stoppedAt === null,
    start: () => {
      setStartedAt(performance.now());
      setStoppedAt(null);
    },
    ensureStarted: () => setStartedAt((s) => s ?? performance.now()),
    stop: () => setStoppedAt((s) => s ?? performance.now()),
    reset: () => {
      setStartedAt(null);
      setStoppedAt(null);
    },
  };
}

export function StopwatchBadge({ seconds, running }: { seconds: number; running: boolean }) {
  return (
    <Badge tone={running ? 'amber' : 'neutral'}>
      <Timer className="h-3 w-3" />
      <span className="font-mono tabular">{seconds.toFixed(1)}s</span>
    </Badge>
  );
}

/** Row of dots showing progress through a sequence. */
export function ProgressDots({ total, done, current, failedAt }: { total: number; done: number; current?: number; failedAt?: number | null }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={tr('Progress')}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-2.5 w-2.5 rounded-full transition-colors sm:h-3 sm:w-3',
            failedAt === i ? 'bg-red' : i < done ? 'bg-green' : i === current ? 'bg-blue ring-2 ring-blue/30' : 'bg-elevated-2',
          )}
        />
      ))}
    </div>
  );
}

export function Feedback({ tone, children }: { tone: 'success' | 'error' | 'info'; children: React.ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start gap-2 rounded-xl border px-3 py-2 text-sm',
        tone === 'success' && 'border-green/30 bg-green-soft text-fg',
        tone === 'error' && 'border-red/30 bg-red-soft text-fg',
        tone === 'info' && 'border-line bg-elevated text-muted',
      )}
    >
      {tone === 'success' && <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
