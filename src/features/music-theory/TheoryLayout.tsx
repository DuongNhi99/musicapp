import { Outlet, useLocation } from 'react-router-dom';
import { Compass, Layers, SlidersHorizontal, ListMusic, Ear, BookOpen } from 'lucide-react';
import { SubNav } from '@/components/ui/display';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { tr } from '@/i18n';

export default function TheoryLayout() {
  const { pathname } = useLocation();
  usePracticeActivity(pathname.startsWith('/theory/ear-training') ? 'ear-training' : 'theory');
  return (
    <div>
      <SubNav
        label={tr('Theory sections')}
        items={[
          { to: '/theory', label: tr('Overview'), icon: <BookOpen className="h-4 w-4" />, end: true },
          { to: '/theory/chords', label: tr('Chords'), icon: <Layers className="h-4 w-4" /> },
          { to: '/theory/scales', label: tr('Scales'), icon: <SlidersHorizontal className="h-4 w-4" /> },
          { to: '/theory/circle-of-fifths', label: tr('Circle of Fifths'), icon: <Compass className="h-4 w-4" /> },
          { to: '/theory/progressions', label: tr('Progressions'), icon: <ListMusic className="h-4 w-4" /> },
          { to: '/theory/ear-training', label: tr('Ear Training'), icon: <Ear className="h-4 w-4" /> },
        ]}
      />
      <Outlet />
    </div>
  );
}
