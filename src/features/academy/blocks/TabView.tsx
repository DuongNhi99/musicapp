import { useMemo } from 'react';
import { Play, Square, ListMusic } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import type { AudioEvent, StaffBlock, TabBlock } from '@/data/courses';
import { SURFACE_STRING_NAMES, SURFACE_TUNING } from '@/data/courses/shapes';
import { nameToMidi } from '@/utils/music/notes';
import { useBankInstrument } from '../audio/InstrumentBank';
import { useSequencePlayer } from '../audio/useSequencePlayer';
import { BlockShell } from './BlockShell';
import { RichText } from './RichText';
import { StaffView } from './StaffView';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/**
 * Tablature rendered from note data (so the tab you read is exactly what
 * plays). One column per eighth note; the sounding column is highlighted.
 */
export function TabView({ block }: { block: TabBlock }) {
  const preset = block.instrument === 'guitar' ? 'nylon-guitar' : block.instrument === 'bass' ? 'bass-guitar' : 'ukulele';
  const { instrument } = useBankInstrument(preset);
  const player = useSequencePlayer();
  const tuning = SURFACE_TUNING[block.instrument];
  const names = SURFACE_STRING_NAMES[block.instrument];

  const { columns, events } = useMemo(() => {
    const step = 0.5;
    const end = block.notes.reduce((m, n) => Math.max(m, n.beat + n.beats), 0);
    const nCols = Math.ceil(end / step) + 1;
    const cols: (number | null)[][] = Array.from({ length: nCols }, () => tuning.map(() => null));
    block.notes.forEach((n) => (cols[Math.round(n.beat / step)][n.string] = n.fret));
    const evs: AudioEvent[] = block.notes.map((n) => ({ beat: n.beat, beats: n.beats, midi: [tuning[n.string] + n.fret] }));
    return { columns: cols, events: evs };
  }, [block, tuning]);

  const activeCol = player.position !== null && player.position >= 0 ? Math.round(player.position / 0.5) : -1;
  const strings = tuning.map((_, i) => i).reverse(); // high string on top

  return (
    <BlockShell
      kicker={tr('Tab')}
      title={block.title ?? tr('Tablature')}
      icon={<ListMusic className="h-4 w-4" />}
      actions={
        <Button
          size="sm"
          variant={player.playing ? 'secondary' : 'primary'}
          disabled={!instrument}
          icon={player.playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          onClick={() => (player.playing ? player.stop() : instrument && void player.play({ instrument, events, bpm: block.bpm }))}
        >
          {player.playing ? tr('Stop') : tr('Play')}
        </Button>
      }
    >
      <div className="scroll-x rounded-lg bg-elevated/50 p-2" role="img" aria-label={tr('Tab: {notes}', { notes: block.notes.map((n) => tr('{string} string fret {fret}', { string: names[n.string], fret: n.fret })).join(', ') })}>
        <div className="inline-flex font-mono text-[13px] leading-6">
          <div className="pr-1 text-subtle">
            {strings.map((s) => (
              <div key={s}>{s === tuning.length - 1 && block.instrument === 'guitar' ? 'e' : names[s]}|</div>
            ))}
          </div>
          {columns.map((col, ci) => (
            <div key={ci} className={cn('rounded px-0.5 text-center transition-colors', ci === activeCol && 'bg-amber-soft')}>
              {strings.map((s) => {
                const f = col[s];
                return (
                  <div key={s} className={cn(f === null ? 'text-line-strong' : 'font-bold text-fg', f !== null && ci === activeCol && 'text-amber')}>
                    {f === null ? '--' : String(f).padStart(2, '-')}
                  </div>
                );
              })}
            </div>
          ))}
          <div className="text-subtle">
            {strings.map((s) => (
              <div key={s}>-|</div>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        {trx('{bpm} BPM · top line = highest string{value}', { bpm: <span className="font-mono">{block.bpm}</span>, value: block.caption ? ' · ' : '' })}
        {block.caption && <RichText text={block.caption} />}
      </p>
    </BlockShell>
  );
}

export function StaffBlockView({ block }: { block: StaffBlock }) {
  const { instrument } = useBankInstrument('grand-piano', !!block.playable);
  const player = useSequencePlayer();
  const midis = useMemo(() => block.notes.map(nameToMidi), [block]);
  const active = player.position !== null && player.position >= 0 ? Math.floor(player.position) : null;
  return (
    <figure className="rounded-xl border border-line bg-surface p-3 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {block.title && <figcaption className="text-sm font-bold text-fg">{block.title}</figcaption>}
        {block.playable && (
          <Button
            size="sm"
            disabled={!instrument}
            icon={player.playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            onClick={() =>
              player.playing ? player.stop() : instrument && void player.play({ instrument, bpm: 84, events: midis.map((m, i) => ({ beat: i, beats: 0.9, midi: [m] })) })
            }
          >
            {player.playing ? tr('Stop') : tr('Play')}
          </Button>
        )}
      </div>
      <div className="scroll-x">
        <StaffView notes={block.notes} showNames={block.showNames} active={active} />
      </div>
      {block.caption && (
        <p className="mt-1 text-xs text-muted">
          <RichText text={block.caption} />
        </p>
      )}
    </figure>
  );
}
