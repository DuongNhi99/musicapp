import type { BackingTrack } from '@/services/backing-tracks/types';
import { prettyChord } from '@/services/backing-tracks/timing';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

/** Bar-by-bar chord chart ("%" = same chord as previous bar). Optionally highlights the current bar and shows transposed chords. */
export function ChordChart({ track, currentBar = -1, display = (s: string) => s }: { track: BackingTrack; currentBar?: number; display?: (symbol: string) => string }) {
  const perBar: { symbol: string; first: boolean }[] = [];
  for (const c of track.chords) {
    const bars = Math.max(1, Math.round(c.durationBeats / track.timeSignature[0]));
    for (let i = 0; i < bars; i++) perBar[c.startBar + i] = { symbol: c.symbol, first: i === 0 };
  }
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label={tr('Chord chart')}>
      {perBar.map((b, i) => (
        <li
          key={i}
          className={cn('relative rounded-lg border px-2 py-2.5', i === currentBar ? 'border-amber bg-amber-soft' : 'border-line bg-elevated/60', i % 4 === 0 && 'border-l-2 border-l-line-strong')}
          aria-current={i === currentBar ? 'true' : undefined}
        >
          <span className="absolute left-1.5 top-1 font-mono text-[9px] text-subtle">{i + 1}</span>
          <span className={cn('block pt-1.5 text-center font-bold', b.first ? 'text-fg' : 'text-subtle')}>{b.first ? prettyChord(display(b.symbol)) : '%'}</span>
        </li>
      ))}
    </ol>
  );
}
