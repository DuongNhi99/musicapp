import { useLiveQuery } from 'dexie-react-hooks';
import { Flame, History, Target, Trophy } from 'lucide-react';
import { Panel } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, ProgressBar, Stat } from '@/components/ui/display';
import { EmptyState } from '@/components/feedback/States';
import { db } from '@/services/storage/db';
import { formatRelative } from '@/utils/format';
import { describeModeKey, DIFFICULTIES } from './questions';
import type { SessionStats } from './useEarSession';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export function SessionStatsPanel({ stats, onEnd }: { stats: SessionStats; onEnd: () => void }) {
  const accuracy = stats.total ? stats.correct / stats.total : 0;
  return (
    <Panel
      title={tr('This session')}
      action={
        <Button size="sm" variant="outline" onClick={onEnd} disabled={!stats.total}>
          {tr('End & save')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Stat label={tr('Score')} icon={<Target className="h-3.5 w-3.5" />} value={`${stats.correct}/${stats.total}`} />
        <Stat label={tr('Accuracy')} value={stats.total ? `${Math.round(accuracy * 100)}%` : '—'} />
        <Stat label={tr('Streak')} icon={<Flame className="h-3.5 w-3.5" />} value={stats.streak} />
        <Stat label={tr('Best')} icon={<Trophy className="h-3.5 w-3.5" />} value={stats.bestStreak} />
      </div>
      {stats.total > 0 && <ProgressBar className="mt-3" value={accuracy} tone="green" label={tr('Session accuracy')} size="sm" />}
      <p className="mt-2 text-xs text-subtle">{tr('Saved automatically when you switch mode, difficulty or leave the page.')}</p>
    </Panel>
  );
}

export function SessionHistory() {
  const rows = useLiveQuery(() => db.earTraining.orderBy('createdAt').reverse().limit(10).toArray(), []);
  return (
    <Panel title={tr('Recent sessions')}>
      {rows === undefined ? (
        <p className="py-4 text-center text-sm text-muted">{tr('Loading…')}</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={<History className="h-6 w-6" />} title={tr('No sessions yet')} description={tr('Answer a few questions — your sessions will appear here.')} className="py-6" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const pct = r.total ? Math.round((r.correct / r.total) * 100) : 0;
            return (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{describeModeKey(r.mode)}</p>
                  <p className="text-xs text-muted">
                    {trx('{name} · {time} · best streak {bestStreak}', { name: DIFFICULTIES.find((d) => d.id === r.difficulty)?.name ?? r.difficulty, time: formatRelative(r.createdAt), bestStreak: <span className="font-mono">{r.bestStreak}</span> })}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <Badge tone={pct >= 80 ? 'green' : pct >= 50 ? 'amber' : 'red'}>{pct}%</Badge>
                  <p className="mt-0.5 font-mono text-[11px] text-subtle tabular">
                    {r.correct}/{r.total}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
