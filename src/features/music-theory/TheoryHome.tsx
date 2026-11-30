import { Link } from 'react-router-dom';
import { Layers, SlidersHorizontal, Compass, ListMusic, Ear, ArrowRight } from 'lucide-react';
import { PageHeader, Badge } from '@/components/ui/display';
import { CHORD_TYPES } from '@/utils/music/chords';
import { SCALE_TYPES } from '@/utils/music/scales';

const SECTIONS = [
  { to: '/theory/chords', title: 'Chord Library', icon: Layers, desc: `${CHORD_TYPES.length} chord types in every key plus slash chords — notes, formulas, guitar/ukulele shapes and piano voicings.`, badge: 'Playable' },
  { to: '/theory/scales', title: 'Scale Library', icon: SlidersHorizontal, desc: `${SCALE_TYPES.length} scales and modes with step patterns, fingerings and practice exercises.`, badge: 'Playable' },
  { to: '/theory/circle-of-fifths', title: 'Circle of Fifths', icon: Compass, desc: 'Interactive key map: signatures, relative keys, diatonic chords and neighbouring keys.', badge: 'Interactive' },
  { to: '/theory/progressions', title: 'Progression Generator', icon: ListMusic, desc: 'Generate genre-based progressions with roman numerals, play them back and export MIDI.', badge: 'MIDI export' },
  { to: '/theory/ear-training', title: 'Ear Training', icon: Ear, desc: 'Notes, intervals, chord qualities, rhythm and melodic dictation with scored sessions.', badge: 'Scored' },
];

export default function TheoryHome() {
  return (
    <div>
      <PageHeader title="Music Theory" subtitle="Everything here works offline and is computed from first principles — correct note spelling in every key." />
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
