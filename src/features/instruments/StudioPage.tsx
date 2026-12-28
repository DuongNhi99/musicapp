import { Link } from 'react-router-dom';
import { Drum, Guitar, KeyboardMusic, Piano, ArrowRight } from 'lucide-react';
import { PageHeader, Badge } from '@/components/ui/display';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { useSettings } from '@/stores/settingsStore';
import { tr } from '@/i18n';

const CARDS = [
  { to: '/studio/guitar', title: tr('Guitar'), icon: Guitar, desc: tr('Fretboard with alternate tunings, capo, chord shapes, scale highlighting, strumming patterns.'), tags: [tr('Chords'), tr('Scales'), tr('Strum')] },
  { to: '/studio/piano', title: tr('Piano & Keyboard'), icon: Piano, desc: tr('Sampled grand piano plus electric piano, organ, synth and strings. 25–88 keys, sustain, recording.'), tags: [tr('Mouse'), tr('Touch'), tr('Keyboard'), tr('Record')] },
  { to: '/studio/drums', title: tr('Drum Pads'), icon: Drum, desc: tr('12 synthesized pads with keyboard mapping and a 4/8/16-step BPM-aware sequencer.'), tags: [tr('Pads'), tr('Sequencer')] },
  { to: '/studio/bass', title: tr('Bass'), icon: Guitar, desc: tr('4- and 5-string bass with standard and drop tunings and note visualization.'), tags: [tr('4/5 strings')] },
  { to: '/studio/ukulele', title: tr('Ukulele'), icon: Guitar, desc: tr('Re-entrant GCEA, low-G and baritone tunings with chord shapes and strumming.'), tags: [tr('Chords'), tr('Strum')] },
  { to: '/studio/lyre', title: tr('Lyre Harp'), icon: Lyre, desc: tr('7 to 24 strings in seven keys: pluck, glide across the strings, roll chords and play along with sheet music.'), tags: [tr('Chords'), tr('Glissando'), tr('Sheet music')] },
  { to: '/studio/violin', title: tr('Violin'), icon: Violin, desc: tr('Bow or pluck a fretless fingerboard: finger numbers for every scale in 1st, 3rd, 5th and 7th position, double stops and sheet music.'), tags: [tr('Bow'), tr('Pizzicato'), tr('Fingerings')] },
  { to: '/studio/synth', title: tr('Synthesizer'), icon: KeyboardMusic, desc: tr('Polyphonic subtractive synth: waveform, filter, envelope and presets you can hear change.'), tags: [tr('Oscillator'), tr('Filter'), tr('ADSR')] },
];

export default function StudioPage() {
  const last = useSettings((s) => s.lastInstrumentRoute);
  return (
    <div>
      <PageHeader title={tr('Instruments')} subtitle={tr('Guitar is home base — the others are here when you want them.')} icon={<Piano className="h-5 w-5" />} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((c) => (
          <Link key={c.to} to={c.to} className="card group flex flex-col p-4 transition-colors hover:border-line-strong sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-elevated text-amber">
                <c.icon className="h-5 w-5" />
              </div>
              {last === c.to && <Badge tone="amber">{tr('Last used')}</Badge>}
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
