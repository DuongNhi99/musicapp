import { pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { chordsByBar, type Progression } from './generate';
import { tr } from '@/i18n';

/** Bar-by-bar chord chart. Each chord is a button that auditions it. */
export function ChordStrip({ progression, activeIndex, onAudition }: { progression: Progression; activeIndex: number; onAudition: (index: number) => void }) {
  const bars = chordsByBar(progression.chords, progression.bars);
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={tr('Chord chart')}>
      {bars.map(({ bar, items }) => (
        <li key={bar} className="min-w-0 rounded-xl border border-line bg-elevated/40 p-1.5">
          <div className="mb-1 px-1 font-mono text-[10px] font-semibold text-subtle tabular">{tr('Bar {bar}', { bar: bar + 1 })}</div>
          <div className="flex gap-1.5">
            {items.map(({ chord, index }) => {
              const active = index === activeIndex;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => onAudition(index)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col items-center justify-center rounded-lg border px-1 py-2.5 transition-colors',
                    active ? 'border-amber bg-amber-soft ring-2 ring-amber/50' : 'border-line bg-surface hover:border-line-strong hover:bg-elevated',
                  )}
                >
                  <span className={cn('max-w-full truncate text-base font-extrabold sm:text-lg', active ? 'text-amber' : 'text-fg')}>{pretty(chord.symbol)}</span>
                  <span className="max-w-full truncate font-mono text-[11px] font-semibold text-muted">{chord.roman}</span>
                  {chord.beats !== 4 && <span className="font-mono text-[9px] text-subtle tabular">{tr('{beats} beats', { beats: chord.beats })}</span>}
                </button>
              );
            })}
          </div>
        </li>
      ))}
    </ol>
  );
}
