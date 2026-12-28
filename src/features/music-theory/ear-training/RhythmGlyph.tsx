import { cn } from '@/utils/cn';
import type { RhythmPattern } from './questions';
import { tr } from '@/i18n';

const NOTE_NAME: Record<number, string> = { 1: tr('eighth note'), 2: tr('quarter note'), 3: tr('dotted quarter note'), 4: tr('half note'), 8: tr('whole note') };
const REST_NAME: Record<number, string> = { 1: tr('eighth rest'), 2: tr('quarter rest'), 3: tr('dotted quarter rest'), 4: tr('half rest'), 8: tr('whole rest') };
const cellName = (c: { units: number; rest?: boolean }) => (c.rest ? REST_NAME : NOTE_NAME)[c.units] ?? `${c.units}/8`;
const VALUE_SHORT: Record<number, string> = { 1: '⅛', 2: '¼', 3: '¼·', 4: '½', 8: '1' };
const COUNTS = ['1', '&', '2', '&', '3', '&', '4', '&'];

/**
 * One 4/4 bar drawn as a strip of 8 eighth-note cells. Notes are solid blocks
 * whose width is their duration (with a darker onset edge); rests are dashed.
 */
export function RhythmGlyph({ pattern, activeBeat = -1, className }: { pattern: RhythmPattern; activeBeat?: number; className?: string }) {
  const description = pattern.cells.map(cellName).join(', ');
  return (
    <div className={cn('w-full', className)} role="img" aria-label={tr('Rhythm: {description}', { description })}>
      <div className="flex h-9 w-full gap-0.75">
        {pattern.cells.map((c, i) => (
          <div
            key={i}
            style={{ flexGrow: c.units, flexBasis: 0 }}
            className={cn(
              'relative flex min-w-0 items-center justify-center overflow-hidden rounded-md text-[11px] font-bold',
              c.rest ? 'border border-dashed border-line-strong text-subtle' : 'border-l-4 border-amber bg-amber-soft text-amber',
            )}
            title={cellName(c)}
          >
            <span className="truncate font-mono">{c.rest ? (c.units >= 2 ? tr('rest') : 'r') : VALUE_SHORT[c.units]}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-8 text-center font-mono text-[10px] text-subtle" aria-hidden>
        {COUNTS.map((c, i) => (
          <span key={i} className={cn(i % 2 === 0 && 'font-bold text-muted', activeBeat >= 4 && (activeBeat - 4) * 2 === i && 'text-amber')}>
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}
