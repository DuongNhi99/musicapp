import { Layers, SlidersHorizontal, Compass, ListMusic, Ear } from 'lucide-react';
import { PageHeader, Badge } from '@/components/ui/display';
import { LinkCard } from '@/components/ui/Card';
import { CHORD_TYPES } from '@/utils/music/chords';
import { SCALE_TYPES } from '@/utils/music/scales';
import { tr } from '@/i18n';

const SECTIONS = [
  { to: '/theory/chords', title: tr('Chord Library'), icon: Layers, desc: tr('{count} chord types in every key plus slash chords — notes, formulas, guitar/ukulele shapes and piano voicings.', { count: CHORD_TYPES.length }), badge: tr('Playable') },
  { to: '/theory/scales', title: tr('Scale Library'), icon: SlidersHorizontal, desc: tr('{count} scales and modes with step patterns, fingerings and practice exercises.', { count: SCALE_TYPES.length }), badge: tr('Playable') },
  { to: '/theory/circle-of-fifths', title: tr('Circle of Fifths'), icon: Compass, desc: tr('Interactive key map: signatures, relative keys, diatonic chords and neighbouring keys.'), badge: tr('Interactive') },
  { to: '/theory/progressions', title: tr('Progression Generator'), icon: ListMusic, desc: tr('Generate genre-based progressions with roman numerals, play them back and export MIDI.'), badge: tr('MIDI export') },
  { to: '/theory/ear-training', title: tr('Ear Training'), icon: Ear, desc: tr('Notes, intervals, chord qualities, rhythm and melodic dictation with scored sessions.'), badge: tr('Scored') },
];

export default function TheoryHome() {
  return (
    <div>
      <PageHeader title={tr('Music Theory')} subtitle={tr('Everything here works offline and is computed from first principles — correct note spelling in every key.')} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
        {SECTIONS.map((s) => (
          <LinkCard key={s.to} to={s.to} title={s.title} desc={s.desc} icon={s.icon} badge={<Badge tone="blue">{s.badge}</Badge>} />
        ))}
      </div>
    </div>
  );
}
