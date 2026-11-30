import {
  LayoutDashboard,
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

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  description: string;
  /** shows in the mobile bottom bar */
  primaryMobile?: boolean;
  end?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, description: 'Your practice overview', primaryMobile: true, end: true },
  { to: '/studio', label: 'Studio', icon: Piano, description: 'Virtual instruments', primaryMobile: true },
  { to: '/learn', label: 'Academy', icon: GraduationCap, description: 'Courses and lessons', primaryMobile: true },
  { to: '/practice', label: 'Practice Lab', icon: Metronome, description: 'Metronome & rhythm', primaryMobile: true },
  { to: '/tuner', label: 'Tuner', icon: Gauge, description: 'Chromatic & instrument tuner' },
  { to: '/sheet', label: 'Sheet Player', icon: FileMusic, description: 'Notation with synced playback' },
  { to: '/backing-tracks', label: 'Backing Tracks', icon: Headphones, description: 'Jam along with accompaniment' },
  { to: '/theory', label: 'Theory', icon: Compass, description: 'Chords, scales, circle of fifths' },
  { to: '/profile', label: 'Profile', icon: User, description: 'Progress & achievements' },
  { to: '/settings', label: 'Settings', icon: Settings, description: 'Preferences & data' },
];

/** Extra command-palette destinations (deep links). */
export const QUICK_LINKS: NavItem[] = [
  { to: '/studio/piano', label: 'Piano', icon: Piano, description: 'Studio → Piano' },
  { to: '/studio/guitar', label: 'Guitar', icon: Guitar, description: 'Studio → Guitar' },
  { to: '/studio/bass', label: 'Bass', icon: Guitar, description: 'Studio → Bass' },
  { to: '/studio/drums', label: 'Drum Pads', icon: Drum, description: 'Studio → Drums & sequencer' },
  { to: '/studio/ukulele', label: 'Ukulele', icon: Guitar, description: 'Studio → Ukulele' },
  { to: '/studio/synth', label: 'Synthesizer', icon: KeyboardMusic, description: 'Studio → Synth' },
  { to: '/theory/chords', label: 'Chord Library', icon: Layers, description: 'Theory → Chords' },
  { to: '/theory/scales', label: 'Scale Library', icon: SlidersHorizontal, description: 'Theory → Scales' },
  { to: '/theory/circle-of-fifths', label: 'Circle of Fifths', icon: Compass, description: 'Theory → Circle of fifths' },
  { to: '/theory/progressions', label: 'Progression Generator', icon: ListMusic, description: 'Theory → Progressions' },
  { to: '/theory/ear-training', label: 'Ear Training', icon: Ear, description: 'Theory → Ear training' },
  { to: '/practice?tab=metronome', label: 'Metronome', icon: Metronome, description: 'Practice Lab → Metronome' },
  { to: '/jam-studio', label: 'Jam Studio', icon: Headphones, description: 'Expanded backing-track player' },
];
