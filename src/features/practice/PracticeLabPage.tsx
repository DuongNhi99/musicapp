import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Metronome as MetronomeIcon, Activity, Timer, Play, Pause, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/ui/display';
import { Segmented } from '@/components/ui/controls';
import { Button } from '@/components/ui/Button';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { formatClock } from '@/utils/format';
import { MetronomePanel } from './MetronomePanel';
import { RhythmTrainer } from './RhythmTrainer';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

type Tab = 'metronome' | 'rhythm';

export default function PracticeLabPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'rhythm' ? 'rhythm' : 'metronome';
  usePracticeActivity(tab === 'rhythm' ? 'rhythm' : 'metronome');
  const [metRunning, setMetRunning] = useState(false);
  const onRunningChange = useCallback((r: boolean) => setMetRunning(r), []);

  return (
    <div>
      <PageHeader
        toolFirst
        title={tr('Metronome & Rhythm')}
        subtitle={tr('Sample-accurate metronome, tap tempo, speed trainer and rhythm exercises with real timing feedback.')}
        icon={<MetronomeIcon className="h-5 w-5" />}
        actions={<PracticeTimer autoRunning={metRunning} />}
      />
      <div className="mb-4">
        <Segmented
          label={tr('Practice tool')}
          value={tab}
          onChange={(t) => setParams({ tab: t }, { replace: true })}
          options={[
            { value: 'metronome', label: <span className="flex items-center gap-1.5"><MetronomeIcon className="h-4 w-4" />{tr('Metronome')}</span> },
            { value: 'rhythm', label: <span className="flex items-center gap-1.5"><Activity className="h-4 w-4" />{tr('Rhythm trainer')}</span> },
          ]}
        />
      </div>
      {tab === 'metronome' ? <MetronomePanel onRunningChange={onRunningChange} /> : <RhythmTrainer />}
    </div>
  );
}

/**
 * Session stopwatch. Starts automatically with the metronome (or manually);
 * optional countdown goal. Purely a timer — the practice log only counts
 * time with real musical activity.
 */
function PracticeTimer({ autoRunning }: { autoRunning: boolean }) {
  const [elapsed, setElapsed] = useState(0);
  const [manual, setManual] = useState(false);
  const [goal, setGoal] = useState(0);
  const last = useRef<number | null>(null);
  const running = manual || autoRunning;

  useEffect(() => {
    if (!running) {
      last.current = null;
      return;
    }
    last.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      setElapsed((e) => e + (now - (last.current ?? now)) / 1000);
      last.current = now;
      if (manual) practiceTracker.markActivity();
    }, 250);
    return () => window.clearInterval(id);
  }, [running, manual]);

  const remaining = goal ? Math.max(0, goal * 60 - elapsed) : null;
  const done = goal > 0 && remaining === 0;

  return (
    <div className={cn('flex items-center gap-1 rounded-xl border bg-surface px-2 py-1 sm:gap-2', done ? 'border-green' : 'border-line')}>
      <Timer className={cn('ml-1 h-4 w-4', running ? 'text-amber' : 'text-subtle')} />
      <span className="min-w-[3.5rem] font-mono text-sm font-semibold tabular" aria-live="off" title={goal ? tr('Time remaining') : tr('Session time')}>
        {remaining !== null ? formatClock(remaining) : formatClock(elapsed)}
      </span>
      <select aria-label={tr('Timer goal')} value={goal} onChange={(e) => setGoal(Number(e.target.value))} className="h-tap-sm min-w-0 flex-1 rounded-lg border border-line bg-elevated px-1 text-field sm:flex-none">
        <option value={0}>{tr('Stopwatch')}</option>
        <option value={5}>{tr('5 min')}</option>
        <option value={10}>{tr('10 min')}</option>
        <option value={15}>{tr('15 min')}</option>
        <option value={30}>{tr('30 min')}</option>
      </select>
      <Button size="sm" variant="ghost" aria-label={manual ? tr('Pause timer') : tr('Start timer')} onClick={() => setManual((m) => !m)}>
        {manual ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <Button size="sm" variant="ghost" aria-label={tr('Reset timer')} onClick={() => setElapsed(0)}>
        <RotateCcw className="h-4 w-4" />
      </Button>
    </div>
  );
}
