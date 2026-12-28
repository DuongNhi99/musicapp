import { memo, useMemo, type ReactNode } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { cn } from '@/utils/cn';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { Kbd } from '@/components/ui/display';
import { useHasKeyboard } from '@/hooks/useMediaQuery';
import { midiToName } from '@/utils/music/notes';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** Computer-keyboard → semitone offset from the base C. L is reserved for the loop shortcut. */
export const SHEET_KEYS: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13 };

interface KeyboardPanelProps {
  startMidi: number;
  endMidi: number;
  highlights: ReadonlyMap<number, KeyTone>;
  activeNotes: ReadonlySet<number>;
  baseMidi: number;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  focusMidi?: number;
  /** falling-note view rendered above the keys (aligned to them) */
  falling?: ReactNode;
  fallingOn: boolean;
  onToggleFalling: () => void;
  /** instrument switch */
  surfaceSwitch?: ReactNode;
}

export const KeyboardPanel = memo(function KeyboardPanel({ startMidi, endMidi, highlights, activeNotes, baseMidi, onNoteOn, onNoteOff, focusMidi, falling, fallingOn, onToggleFalling, surfaceSwitch }: KeyboardPanelProps) {
  const hasKeyboard = useHasKeyboard();
  const hints = useMemo(() => {
    if (!hasKeyboard) return undefined;
    const m = new Map<number, string>();
    Object.entries(SHEET_KEYS).forEach(([k, off]) => m.set(baseMidi + off, k.toUpperCase()));
    return m;
  }, [baseMidi, hasKeyboard]);
  return (
    <section className="card p-3 sm:p-4" aria-label={tr('Piano keyboard')}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-[#9fdcf8]" aria-hidden /> {tr('Playback')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-[#a7e8bd]" aria-hidden /> {tr('Your notes')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-[var(--c-key-white-pressed)]" aria-hidden /> {tr('You pressed')}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleFalling}
          aria-pressed={fallingOn}
          className={cn('inline-flex h-tap-sm items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold', fallingOn ? 'border-amber/40 bg-amber-soft text-amber' : 'border-line bg-elevated text-muted hover:text-fg')}
        >
          <ArrowDownToLine className="h-3.5 w-3.5" /> {tr('Falling notes')}
        </button>
        <span className="hidden items-center gap-1 desk:flex">
          {trx('Keys {A}–{K} from {note} · {Z}/{X} octave', { A: <Kbd>A</Kbd>, K: <Kbd>K</Kbd>, note: <span className="font-mono">{midiToName(baseMidi)}</span>, Z: <Kbd>Z</Kbd>, X: <Kbd>X</Kbd> })}
        </span>
        {surfaceSwitch}
      </div>
      <PianoKeyboard startMidi={startMidi} endMidi={endMidi} highlights={highlights} activeNotes={activeNotes} keyHints={hints} onNoteOn={onNoteOn} onNoteOff={onNoteOff} height={150} minWhiteWidth={30} focusMidi={focusMidi} above={falling} />
    </section>
  );
});
