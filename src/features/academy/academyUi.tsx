import { BookOpen, Drum, Guitar, Piano } from 'lucide-react';
import { Badge } from '@/components/ui/display';
import type { CourseInstrument, CourseLevel } from '@/data/courses';
import { tr } from '@/i18n';

export function InstrumentIcon({ instrument, className = 'h-5 w-5' }: { instrument: CourseInstrument; className?: string }) {
  switch (instrument) {
    case 'piano':
      return <Piano className={className} />;
    case 'theory':
      return <BookOpen className={className} />;
    case 'drums':
      return <Drum className={className} />;
    default:
      return <Guitar className={className} />;
  }
}

export function LevelBadge({ level }: { level: CourseLevel }) {
  const tone = level === 'Beginner' ? 'green' : level === 'Basic' ? 'blue' : level === 'Intermediate' ? 'amber' : 'red';
  return <Badge tone={tone}>{tr(level)}</Badge>;
}

export function minutesLabel(min: number): string {
  if (min < 60) return tr('{minutes} min', { minutes: min });
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? tr('{h} h {m} min', { h, m }) : tr('{h} h', { h });
}
