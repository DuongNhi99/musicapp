import { Link } from 'react-router-dom';
import { CheckCircle2, Circle } from 'lucide-react';
import { ProgressBar } from '@/components/ui/display';
import type { Quest } from '@/services/practice/progress';
import { cn } from '@/utils/cn';

export function QuestList({ quests }: { quests: Quest[] }) {
  return (
    <div className="space-y-2.5">
      {quests.map((q) => (
        <Link key={q.id} to={q.link} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-elevated">
          {q.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green" /> : <Circle className="h-5 w-5 shrink-0 text-subtle" />}
          <div className="min-w-0 flex-1">
            <p className={cn('truncate text-sm font-semibold', q.done && 'text-muted line-through')}>{q.label}</p>
            {!q.done && <ProgressBar value={q.progress} size="sm" label={q.label} />}
          </div>
        </Link>
      ))}
    </div>
  );
}
