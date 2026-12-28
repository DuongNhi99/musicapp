import { Link } from 'react-router-dom';
import { Layers, SlidersHorizontal, Compass, ListMusic, Ear, ArrowRight } from 'lucide-react';
import { PageHeader, Badge } from '@/components/ui/display';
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {SECTIONS.map((s) => (
          <Link key={s.to} to={s.to} className="card group flex flex-col p-5 hover:border-line-strong">
            <div className="mb-3 flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-elevated text-amber">
                <s.icon className="h-5 w-5" />
              </div>
              <Badge tone="blue">{s.badge}</Badge>
            </div>
            <h2 className="font-bold">{s.title}</h2>
            <p className="mt-1 flex-1 text-sm text-muted">{s.desc}</p>
            <ArrowRight className="mt-3 h-4 w-4 self-end text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-amber" />
          </Link>
        ))}
      </div>
    </div>
  );
}
