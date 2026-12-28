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
import { tr } from '@/i18n';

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
  { to: '/', label: tr('Home'), icon: House, description: tr('Today’s practice'), group: 'main', primaryMobile: true, isActive: (p) => p === '/' },
  { to: '/studio/guitar', label: tr('Guitar'), icon: Guitar, description: tr('Fretboard, chords, strumming & scales'), group: 'main', primaryMobile: true },
  { to: '/learn', label: tr('Learn'), icon: GraduationCap, description: tr('Courses and lessons'), group: 'main', primaryMobile: true },
  { to: '/tuner', label: tr('Tuner'), icon: Gauge, description: tr('Tune your guitar'), group: 'main', primaryMobile: true },
  { to: '/backing-tracks', label: tr('Jam Tracks'), icon: Headphones, description: tr('Backing tracks to play along with'), group: 'main', isActive: (p) => p.startsWith('/backing-tracks') || p === '/jam-studio' },
  { to: '/practice', label: tr('Metronome'), icon: Metronome, description: tr('Metronome & rhythm trainer'), group: 'more' },
  { to: '/theory', label: tr('Chords & Theory'), icon: Compass, description: tr('Chords, scales, ear training'), group: 'more' },
  { to: '/sheet', label: tr('Sheet Music'), icon: FileMusic, description: tr('Notation & TAB with playback'), group: 'more' },
  { to: '/studio', label: tr('Other Instruments'), icon: Piano, description: tr('Piano, bass, drums, ukulele, lyre, violin, synth'), group: 'more', isActive: (p) => p.startsWith('/studio') && p !== '/studio/guitar' },
  { to: '/profile', label: tr('Progress'), icon: User, description: tr('Practice history & achievements'), group: 'more' },
  { to: '/settings', label: tr('Settings'), icon: Settings, description: tr('Preferences & data'), group: 'more' },
];

/** Extra command-palette destinations (deep links). */
export const QUICK_LINKS: Pick<NavItem, 'to' | 'label' | 'icon' | 'description'>[] = [
  { to: '/studio/piano', label: tr('Piano'), icon: Piano, description: tr('Other instruments → Piano') },
  { to: '/studio/bass', label: tr('Bass'), icon: Guitar, description: tr('Other instruments → Bass') },
  { to: '/studio/drums', label: tr('Drum Pads'), icon: Drum, description: tr('Other instruments → Drums & sequencer') },
  { to: '/studio/ukulele', label: tr('Ukulele'), icon: Guitar, description: tr('Other instruments → Ukulele') },
  { to: '/studio/lyre', label: tr('Lyre Harp'), icon: Lyre, description: tr('Other instruments → Lyre') },
  { to: '/studio/violin', label: tr('Violin'), icon: Violin, description: tr('Other instruments → Violin') },
  { to: '/studio/synth', label: tr('Synthesizer'), icon: KeyboardMusic, description: tr('Other instruments → Synth') },
  { to: '/theory/chords', label: tr('Chord Library'), icon: Layers, description: tr('Theory → Chords') },
  { to: '/theory/scales', label: tr('Scale Library'), icon: SlidersHorizontal, description: tr('Theory → Scales') },
  { to: '/theory/circle-of-fifths', label: tr('Circle of Fifths'), icon: Compass, description: tr('Theory → Circle of fifths') },
  { to: '/theory/progressions', label: tr('Progression Generator'), icon: ListMusic, description: tr('Theory → Progressions') },
  { to: '/theory/ear-training', label: tr('Ear Training'), icon: Ear, description: tr('Theory → Ear training') },
  { to: '/practice?tab=rhythm', label: tr('Rhythm Trainer'), icon: Metronome, description: tr('Metronome → Rhythm') },
  { to: '/jam-studio', label: tr('Jam Studio'), icon: Headphones, description: tr('Expanded backing-track player') },
];
