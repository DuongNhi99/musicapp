import { useMemo, useState } from 'react';
import { Play, Square, Volume2, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Stepper, Toggle } from '@/components/ui/controls';
import { Badge } from '@/components/ui/display';
import { cn } from '@/utils/cn';
import { pretty } from '@/utils/music/notes';
import { PRESET_META } from '@/services/audio/instruments/presets';
import type { AudioExampleBlock } from '@/data/courses';
import { useBankInstrument } from '../audio/InstrumentBank';
import { sequenceLength, useSequencePlayer } from '../audio/useSequencePlayer';
import { BlockShell } from './BlockShell';
import { LoadBadge } from './exercises/ExerciseBits';
import { tr } from '@/i18n';

/** Audio example played through a real instrument, scheduled on the audio clock. */
export function AudioExampleView({ block }: { block: AudioExampleBlock }) {
  const { instrument, loadState } = useBankInstrument(block.preset);
  const player = useSequencePlayer();
  const [bpm, setBpm] = useState(block.bpm);
  const [metronome, setMetronome] = useState(!!block.metronome);
  const length = block.lengthBeats ?? sequenceLength(block.events);
  const sorted = useMemo(() => [...block.events].sort((a, b) => a.beat - b.beat), [block]);

  const pos = player.position;
  const counting = pos !== null && pos < 0;
  const current = pos !== null && pos >= 0 ? [...sorted].reverse().find((e) => e.beat <= pos + 1e-6) : undefined;
  const beatInBar = pos !== null ? (((Math.floor(pos) % 4) + 4) % 4) : -1;
  const step = block.pattern && pos !== null && pos >= 0 ? Math.floor(pos / block.pattern.stepBeats + 1e-6) % block.pattern.labels.length : -1;
  const countLabels = block.pattern ? block.pattern.labels.map((_, i) => (block.pattern!.stepBeats === 0.5 ? (i % 2 === 0 ? String(i / 2 + 1) : '&') : String(i + 1))) : [];

  const start = () => instrument && void player.play({ instrument, events: block.events, bpm, lengthBeats: length, loop: block.loop, countIn: block.countIn, metronome });

  return (
    <BlockShell
      kicker={block.mode === 'practice' ? tr('Play along') : tr('Audio example')}
      title={block.title}
      icon={<Volume2 className="h-4 w-4" />}
      actions={
        <>
          <LoadBadge state={loadState} />
          {block.loop && (
            <Badge tone="neutral">
              <Repeat className="h-3 w-3" /> {tr('Loop')}
            </Badge>
          )}
        </>
      }
    >
      {block.description && <p className="mb-3 text-sm text-muted">{block.description}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={player.playing ? 'secondary' : 'primary'}
          disabled={!instrument}
          icon={player.playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          onClick={() => (player.playing ? player.stop() : start())}
        >
          {player.playing ? tr('Stop') : tr('Play')}
        </Button>
        {block.loop ? (
          <Stepper label={tr('Tempo')} value={bpm} min={40} max={180} step={4} onChange={setBpm} format={(v) => `${v} BPM`} />
        ) : (
          <span className="font-mono text-xs text-subtle">{bpm} BPM</span>
        )}
        {(block.metronome || block.loop) && <Toggle label={tr('Click')} checked={metronome} onChange={setMetronome} className="gap-2" />}
        <div className="ml-auto flex items-center gap-2" aria-live="off">
          {counting && <span className="font-mono text-sm font-bold text-blue">{tr('Count-in {pos}', { pos: Math.abs(pos ?? 0) })}</span>}
          {current?.label && !counting && <span className="rounded-lg bg-elevated px-2 py-1 font-mono text-sm font-bold text-amber">{pretty(current.label)}</span>}
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((b) => (
              <span key={b} className={cn('h-2.5 w-2.5 rounded-full', beatInBar === b ? (b === 0 ? 'bg-amber' : 'bg-blue') : 'bg-elevated-2')} />
            ))}
          </div>
        </div>
      </div>
      {player.playing && <p className="mt-2 text-xs text-subtle">{tr('Tempo and click changes apply the next time you press Play.')}</p>}
      {block.pattern && (
        <div className="mt-3 scroll-x">
          <div className="inline-flex gap-1" role="img" aria-label={tr('Strumming pattern {labels}', { labels: block.pattern.labels.join(' ') })}>
            {block.pattern.labels.map((l, i) => (
              <div
                key={i}
                className={cn(
                  'flex w-10 flex-col items-center rounded-lg border py-1.5 transition-colors',
                  step === i ? 'border-amber bg-amber-soft' : 'border-line bg-elevated/50',
                )}
              >
                <span className={cn('text-lg font-extrabold', l === '–' ? 'text-subtle' : step === i ? 'text-amber' : 'text-fg')}>{l === 'D' ? '↓' : l === 'U' ? '↑' : '–'}</span>
                <span className="font-mono text-[10px] text-subtle">{countLabels[i]}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="mt-2 text-[11px] text-subtle">{tr('Sound: {name} ({engine})', { name: PRESET_META[block.preset].name, engine: PRESET_META[block.preset].engine })}</p>
    </BlockShell>
  );
}
