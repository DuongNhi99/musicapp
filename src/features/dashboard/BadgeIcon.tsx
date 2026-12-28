import { Flame, Clock, BookOpen, Ear, Target, Trophy, Star, EighthNote } from 'lucide-react';
import type { Badge } from '@/services/practice/progress';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

const ICONS = { flame: Flame, clock: Clock, book: BookOpen, ear: Ear, target: Target, trophy: Trophy, star: Star, music: EighthNote };

export function BadgeTile({ badge, compact }: { badge: Badge; compact?: boolean }) {
  const Icon = ICONS[badge.icon];
  return (
    <div className={cn('flex items-center gap-3 rounded-xl border p-2.5', badge.unlocked ? 'border-amber/30 bg-amber-soft' : 'border-line bg-elevated/60')} title={badge.description}>
      <div className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full', badge.unlocked ? 'bg-amber text-on-amber' : 'bg-elevated-2 text-subtle')}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-bold', !badge.unlocked && 'text-muted')}>{badge.name}</p>
        {!compact && <p className="truncate text-xs text-muted">{badge.description}</p>}
        {!badge.unlocked && (
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-elevated-2" role="progressbar" aria-valuenow={Math.round(badge.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={tr('{name} progress', { name: badge.name })}>
            <div className="h-full bg-subtle" style={{ width: `${badge.progress * 100}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}
