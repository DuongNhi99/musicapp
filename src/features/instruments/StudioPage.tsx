import { Link } from 'react-router-dom';
import { Drum, Guitar, KeyboardMusic, Piano, ArrowRight } from 'lucide-react';
import { PageHeader, Badge } from '@/components/ui/display';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { useSettings } from '@/stores/settingsStore';

const CARDS = [
  { to: '/studio/guitar', title: 'Guitar', icon: Guitar, desc: 'Fretboard with alternate tunings, capo, chord shapes, scale highlighting, strumming patterns.', tags: ['Chords', 'Scales', 'Strum'] },
  { to: '/studio/piano', title: 'Piano & Keyboard', icon: Piano, desc: 'Sampled grand piano plus electric piano, organ, synth and strings. 25–88 keys, sustain, recording.', tags: ['Mouse', 'Touch', 'Keyboard', 'Record'] },
  { to: '/studio/drums', title: 'Drum Pads', icon: Drum, desc: '12 synthesized pads with keyboard mapping and a 4/8/16-step BPM-aware sequencer.', tags: ['Pads', 'Sequencer'] },
  { to: '/studio/bass', title: 'Bass', icon: Guitar, desc: '4- and 5-string bass with standard and drop tunings and note visualization.', tags: ['4/5 strings'] },
  { to: '/studio/ukulele', title: 'Ukulele', icon: Guitar, desc: 'Re-entrant GCEA, low-G and baritone tunings with chord shapes and strumming.', tags: ['Chords', 'Strum'] },
  { to: '/studio/lyre', title: 'Lyre Harp', icon: Lyre, desc: '7 to 24 strings in seven keys: pluck, glide across the strings, roll chords and play along with sheet music.', tags: ['Chords', 'Glissando', 'Sheet music'] },
  { to: '/studio/violin', title: 'Violin', icon: Violin, desc: 'Bow or pluck a fretless fingerboard: finger numbers for every scale in 1st, 3rd, 5th and 7th position, double stops and sheet music.', tags: ['Bow', 'Pizzicato', 'Fingerings'] },
  { to: '/studio/synth', title: 'Synthesizer', icon: KeyboardMusic, desc: 'Polyphonic subtractive synth: waveform, filter, envelope and presets you can hear change.', tags: ['Oscillator', 'Filter', 'ADSR'] },
];

export default function StudioPage() {
  const last = useSettings((s) => s.lastInstrumentRoute);
  return (
    <div>
      <PageHeader title="Instruments" subtitle="Guitar is home base — the others are here when you want them." icon={<Piano className="h-5 w-5" />} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((c) => (
          <Link key={c.to} to={c.to} className="card group flex flex-col p-4 transition-colors hover:border-line-strong sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-elevated text-amber">
                <c.icon className="h-5 w-5" />
              </div>
              {last === c.to && <Badge tone="amber">Last used</Badge>}
            </div>
            <h2 className="text-base font-bold">{c.title}</h2>
            <p className="mt-1 flex-1 text-sm text-muted">{c.desc}</p>
            <div className="mt-4 flex items-center justify-between">
              <div className="flex flex-wrap gap-1">
                {c.tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
              <ArrowRight className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-amber" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
