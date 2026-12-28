import { useMemo, useState } from 'react';
import { ChordDiagram } from '@/components/music/ChordDiagram';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { Segmented } from '@/components/ui/controls';
import { Panel } from '@/components/ui/Card';
import { pretty } from '@/utils/music/notes';
import type { ProgChord } from './generate';
import { guitarVoicing, keyboardMidi } from './playbackPlan';
import { tr } from '@/i18n';

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'E'];

/** Guitar chord boxes or piano voicings for each distinct chord in the progression. */
export function VoicingsPanel({ chords, onAudition }: { chords: ProgChord[]; onAudition: (index: number) => void }) {
  const [view, setView] = useState<'guitar' | 'piano'>('guitar');
  const unique = useMemo(() => {
    const seen = new Map<string, number>();
    chords.forEach((c, i) => {
      if (!seen.has(c.symbol)) seen.set(c.symbol, i);
    });
    return [...seen.entries()].map(([, index]) => ({ chord: chords[index], index }));
  }, [chords]);

  return (
    <Panel
      title={tr('Voicings')}
      action={
        <Segmented
          label={tr('Voicing instrument')}
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'guitar', label: tr('Guitar') },
            { value: 'piano', label: tr('Piano') },
          ]}
        />
      }
    >
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {unique.map(({ chord, index }) => (
          <li key={chord.symbol} className="min-w-0">
            <button type="button" onClick={() => onAudition(index)} className="flex w-full flex-col items-center rounded-xl border border-line bg-elevated/40 p-2 hover:border-line-strong">
              {view === 'guitar' ? <GuitarBox chord={chord} /> : <PianoVoicing chord={chord} />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-subtle">{tr('Guitar shapes are computed for standard tuning (lowest-reach voicing). Piano shows a compact root-position voicing — tap a card to hear it.')}</p>
    </Panel>
  );
}

function GuitarBox({ chord }: { chord: ProgChord }) {
  const v = guitarVoicing(chord.chord);
  if (!v)
    return (
      <div className="grid h-42.5 place-items-center text-center text-xs text-muted">
        <span>
          <span className="block text-base font-bold text-fg">{pretty(chord.symbol)}</span>{tr('No compact shape found')}
        </span>
      </div>
    );
  return <ChordDiagram voicing={v} title={chord.symbol} stringNames={STRING_NAMES} size={0.95} />;
}

function PianoVoicing({ chord }: { chord: ProgChord }) {
  const notes = keyboardMidi(chord.chord);
  const lo = Math.min(...notes);
  const hi = Math.max(...notes);
  const start = lo - (lo % 12);
  const end = hi - (hi % 12) + 11;
  const highlights = new Map<number, KeyTone>(notes.map((m, i) => [m, i === 0 ? 'amber' : 'blue']));
  return (
    <div className="w-full">
      <div className="mb-1 text-center text-sm font-bold">{pretty(chord.symbol)}</div>
      <PianoKeyboard startMidi={start} endMidi={end} highlights={highlights} labels="none" showMinimap={false} minWhiteWidth={9} height={60} ariaLabel={tr('{symbol} piano voicing', { symbol: chord.symbol })} />
      <div className="mt-1 truncate text-center font-mono text-[10px] text-muted">{chord.chord.notes.map(pretty).join(' ')}</div>
    </div>
  );
}
