import { memo, useMemo } from 'react';
import { Fretboard, posKey, type FretMark } from '@/components/music/Fretboard';
import type { PlaybackNote } from '@/services/notation/types';
import { tr } from '@/i18n';

interface FretboardPanelProps {
  /** open strings, lowest first */
  tuning: number[];
  sounding: PlaybackNote[];
  transpose: number;
}

/** Lights up the TAB string/fret positions written in the score for the notes at the playhead. */
export const FretboardPanel = memo(function FretboardPanel({ tuning, sounding, transpose }: FretboardPanelProps) {
  const marks = useMemo(() => {
    const m = new Map<string, FretMark>();
    for (const n of sounding) {
      if (!n.tab) continue;
      const idx = tuning.length - n.tab.string;
      if (idx < 0 || idx >= tuning.length) continue;
      m.set(posKey(idx, n.tab.fret), { tone: 'amber' });
    }
    return m;
  }, [sounding, tuning]);
  const maxFret = Math.max(5, ...sounding.map((n) => n.tab?.fret ?? 0));
  return (
    <section className="card p-3 sm:p-4" aria-label={tr("Fretboard (from the score's TAB)")}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="font-semibold text-fg">{tr('Fretboard · positions from the TAB')}</span>
        {transpose !== 0 && <span>{tr('Positions are as written; transpose affects audio only.')}</span>}
      </div>
      <Fretboard tuning={tuning} frets={Math.max(12, maxFret + 2)} marks={marks} noteLabels="marked" ariaLabel={tr('Fretboard showing the current TAB positions')} />
    </section>
  );
});
