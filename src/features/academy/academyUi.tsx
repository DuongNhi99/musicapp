import type { ReactNode } from 'react';
import { BookOpen, Drum, Ear, Guitar, Hand, ListChecks, MonitorPlay, Piano, Target, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/display';
import type { CourseInstrument, CourseLevel, LearningMode } from '@/data/courses';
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

export const MODE_META: Record<LearningMode, { label: string; short: string; description: string; icon: (cls?: string) => ReactNode }> = {
  watch: { label: tr('Watch & Learn'), short: tr('Learn'), description: tr('Read, look at the diagrams and listen to the examples.'), icon: (c = 'h-4 w-4') => <MonitorPlay className={c} /> },
  'listen-repeat': { label: tr('Listen & Repeat'), short: tr('Repeat'), description: tr('The app plays a short phrase — play it back. Every note is checked in order.'), icon: (c = 'h-4 w-4') => <Ear className={c} /> },
  practice: { label: tr('Practice'), short: tr('Practice'), description: tr('Hands-on drills: build chords and play along with looping examples.'), icon: (c = 'h-4 w-4') => <Hand className={c} /> },
  'follow-notes': { label: tr('Follow Notes'), short: tr('Follow'), description: tr('The next note is highlighted. Play it to move on; misses are counted.'), icon: (c = 'h-4 w-4') => <Target className={c} /> },
  challenge: { label: tr('Challenge'), short: tr('Challenge'), description: tr('The same exercises with no hints, against the clock.'), icon: (c = 'h-4 w-4') => <Timer className={c} /> },
  assessment: { label: tr('Assessment'), short: tr('Quiz'), description: tr('Multiple-choice quiz. Your score is saved; passing completes the lesson.'), icon: (c = 'h-4 w-4') => <ListChecks className={c} /> },
};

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
