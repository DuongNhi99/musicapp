import {
  House,
  Piano,
  GraduationCap,
  Gauge,
  FileMusic,
  Compass,
  Metronome,
  Headphones,
  User,
  Settings,
  Guitar,
  Drum,
  KeyboardMusic,
  SlidersHorizontal,
  Layers,
  ListMusic,
  Ear,
  type LucideIcon,
} from 'lucide-react';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  description: string;
  /** everyday destinations are always visible; the rest live under "More" */
  group: 'main' | 'more';
  /** shows in the mobile bottom bar (room for four plus "More") */
  primaryMobile?: boolean;
  /** overrides the default prefix match for highlighting */
  isActive?: (pathname: string) => boolean;
}

export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.isActive) return item.isActive(pathname);
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House, description: 'Today’s practice', group: 'main', primaryMobile: true, isActive: (p) => p === '/' },
  { to: '/studio/guitar', label: 'Guitar', icon: Guitar, description: 'Fretboard, chords, strumming & scales', group: 'main', primaryMobile: true },
  { to: '/learn', label: 'Learn', icon: GraduationCap, description: 'Courses and lessons', group: 'main', primaryMobile: true },
  { to: '/tuner', label: 'Tuner', icon: Gauge, description: 'Tune your guitar', group: 'main', primaryMobile: true },
  { to: '/backing-tracks', label: 'Jam Tracks', icon: Headphones, description: 'Backing tracks to play along with', group: 'main', isActive: (p) => p.startsWith('/backing-tracks') || p === '/jam-studio' },
  { to: '/practice', label: 'Metronome', icon: Metronome, description: 'Metronome & rhythm trainer', group: 'more' },
  { to: '/theory', label: 'Chords & Theory', icon: Compass, description: 'Chords, scales, ear training', group: 'more' },
  { to: '/sheet', label: 'Sheet Music', icon: FileMusic, description: 'Notation & TAB with playback', group: 'more' },
  { to: '/studio', label: 'Other Instruments', icon: Piano, description: 'Piano, bass, drums, ukulele, lyre, violin, synth', group: 'more', isActive: (p) => p.startsWith('/studio') && p !== '/studio/guitar' },
  { to: '/profile', label: 'Progress', icon: User, description: 'Practice history & achievements', group: 'more' },
  { to: '/settings', label: 'Settings', icon: Settings, description: 'Preferences & data', group: 'more' },
];

/** Extra command-palette destinations (deep links). */
export const QUICK_LINKS: Pick<NavItem, 'to' | 'label' | 'icon' | 'description'>[] = [
  { to: '/studio/piano', label: 'Piano', icon: Piano, description: 'Other instruments → Piano' },
  { to: '/studio/bass', label: 'Bass', icon: Guitar, description: 'Other instruments → Bass' },
  { to: '/studio/drums', label: 'Drum Pads', icon: Drum, description: 'Other instruments → Drums & sequencer' },
  { to: '/studio/ukulele', label: 'Ukulele', icon: Guitar, description: 'Other instruments → Ukulele' },
  { to: '/studio/lyre', label: 'Lyre Harp', icon: Lyre, description: 'Other instruments → Lyre' },
  { to: '/studio/violin', label: 'Violin', icon: Violin, description: 'Other instruments → Violin' },
  { to: '/studio/synth', label: 'Synthesizer', icon: KeyboardMusic, description: 'Other instruments → Synth' },
  { to: '/theory/chords', label: 'Chord Library', icon: Layers, description: 'Theory → Chords' },
  { to: '/theory/scales', label: 'Scale Library', icon: SlidersHorizontal, description: 'Theory → Scales' },
  { to: '/theory/circle-of-fifths', label: 'Circle of Fifths', icon: Compass, description: 'Theory → Circle of fifths' },
  { to: '/theory/progressions', label: 'Progression Generator', icon: ListMusic, description: 'Theory → Progressions' },
  { to: '/theory/ear-training', label: 'Ear Training', icon: Ear, description: 'Theory → Ear training' },
  { to: '/practice?tab=rhythm', label: 'Rhythm Trainer', icon: Metronome, description: 'Metronome → Rhythm' },
  { to: '/jam-studio', label: 'Jam Studio', icon: Headphones, description: 'Expanded backing-track player' },
];
