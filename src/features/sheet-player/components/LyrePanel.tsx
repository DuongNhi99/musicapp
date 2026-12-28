import { memo, useMemo, type ReactNode } from 'react';
import { Wand2 } from 'lucide-react';
import { LyreStrings } from '@/components/music/LyreStrings';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { Button } from '@/components/ui/Button';
import { LyreSetupControls } from '@/features/instruments/lyre/LyreSetupControls';
import { useHasKeyboard, useIsMobile } from '@/hooks/useMediaQuery';
import type { LyreString } from '@/utils/music/lyre';
import { SHEET_KEYS } from './KeyboardPanel';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

interface LyrePanelProps {
  strings: readonly LyreString[];
  mirrored: boolean;
  highlights: ReadonlyMap<number, KeyTone>;
  activeNotes: ReadonlySet<number>;
  baseMidi: number;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  focusMidi?: number;
  /** notes of the user's part (or the whole piece) that have a string */
  playable: number;
  total: number;
  /** the user plays a part (Wait / Challenge / muted track) */
  hasUserPart: boolean;
  /** a better tuning / transposition exists */
  canImprove: boolean;
  /** the user's part spans several staves, so choosing one may fit better */
  severalStaves: boolean;
  onFit: () => void;
  /** instrument switch */
  surfaceSwitch: ReactNode;
}

export const LyrePanel = memo(function LyrePanel({ strings, mirrored, highlights, activeNotes, baseMidi, onNoteOn, onNoteOff, focusMidi, playable, total, hasUserPart, canImprove, severalStaves, onFit, surfaceSwitch }: LyrePanelProps) {
  const isMobile = useIsMobile();
  const hasKeyboard = useHasKeyboard();
  const hints = useMemo(() => new Map(Object.entries(SHEET_KEYS).map(([k, off]) => [baseMidi + off, k.toUpperCase()])), [baseMidi]);
  const missing = total - playable;
  return (
    <section className="card p-3 sm:p-4" aria-label={tr('Lyre harp')}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <LyreSetupControls />
        {surfaceSwitch}
      </div>
      <LyreStrings strings={strings} mirrored={mirrored} highlights={highlights} activeNotes={activeNotes} keyHints={hasKeyboard ? hints : undefined} onPluck={onNoteOn} onRelease={onNoteOff} height={210} minStringWidth={isMobile ? 34 : 26} focusMidi={focusMidi} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p role="status">
          {missing === 0 ? (
            tr('All {total} notes are on your lyre.', { total })
          ) : (
            <>
              {trx('{playable} notes are on your lyre.', { playable: <span className="font-semibold text-fg">
                {tr('{playable} of {total}', { playable, total })}
              </span> })}{hasUserPart && tr(' The app plays the others for you.')}
              {!canImprove && severalStaves && tr(' That is the best fit for all staves together — choose one hand under “Your part” to fit more.')}
            </>
          )}
        </p>
        {canImprove && (
          <Button size="sm" icon={<Wand2 className="h-3.5 w-3.5" />} onClick={onFit} title={tr('Pick the tuning and transposition that put the most notes on your strings')}>
            {tr('Fit to my lyre')}
          </Button>
        )}
      </div>
    </section>
  );
});
