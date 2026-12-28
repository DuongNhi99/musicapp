import { tr } from './index';

/** Display names for ids that are stored or compared as codes (instruments, activities…). */
const NAMES: Record<string, string> = {
  guitar: tr('Guitar'),
  piano: tr('Piano'),
  bass: tr('Bass'),
  drums: tr('Drums'),
  ukulele: tr('Ukulele'),
  lyre: tr('Lyre'),
  violin: tr('Violin'),
  synth: tr('Synth'),
  voice: tr('Voice'),
  vocals: tr('Vocals'),
  other: tr('Other'),
  theory: tr('Theory'),
  tuner: tr('Tuner'),
  metronome: tr('Metronome'),
  rhythm: tr('Rhythm'),
  sheet: tr('Sheet music'),
  lesson: tr('Lessons'),
  'ear-training': tr('Ear Training'),
  'backing-track': tr('Backing tracks'),
};

export function nameOf(id: string): string {
  return NAMES[id] ?? id;
}
