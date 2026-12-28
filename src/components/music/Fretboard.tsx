import { memo, useMemo } from 'react';
import { midiToName, pitchClassOfMidi, pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

export type FretMarkTone = 'amber' | 'blue' | 'green' | 'muted' | 'root';

export interface FretMark {
  tone: FretMarkTone;
  label?: string;
}

export interface FretboardProps {
  /** open-string MIDI notes, lowest string first */
  tuning: number[];
  /** number of frets shown (excluding the open column) */
  frets: number;
  capo?: number;
  /** marks keyed by `${stringIndex}:${fret}` */
  marks?: ReadonlyMap<string, FretMark>;
  /** pitch classes to highlight everywhere (scale mode) */
  scalePcs?: ReadonlySet<number>;
  rootPc?: number;
  /** currently sounding positions keyed by `${stringIndex}:${fret}` */
  active?: ReadonlySet<string>;
  noteLabels?: 'none' | 'marked' | 'all';
  preferFlats?: boolean;
  onPlay?: (stringIndex: number, fret: number, midi: number) => void;
  stringNames?: string[];
  className?: string;
  ariaLabel?: string;
}

const INLAYS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE = new Set([12, 24]);

export const posKey = (s: number, f: number) => `${s}:${f}`;

/**
 * Horizontal fretboard (high string on top, like tablature). Each string/fret
 * cell is a real button with the correct pitch. Scrolls horizontally on
 * narrow screens; fret widths shrink realistically up the neck.
 */
export const Fretboard = memo(function Fretboard({
  tuning,
  frets,
  capo = 0,
  marks,
  scalePcs,
  rootPc,
  active,
  noteLabels = 'marked',
  preferFlats,
  onPlay,
  stringNames,
  className,
  ariaLabel = tr('Fretboard'),
}: FretboardProps) {
  const columns = useMemo(() => {
    // realistic spacing blended with linear so high frets stay tappable
    const widths: number[] = [];
    for (let f = 1; f <= frets; f++) {
      const real = Math.pow(2, -(f - 1) / 12) - Math.pow(2, -f / 12);
      widths.push(real * 0.6 + 0.4 * (1 / 12) * 0.5);
    }
    const sum = widths.reduce((a, b) => a + b, 0);
    return widths.map((w) => (w / sum) * 100);
  }, [frets]);

  const strings = tuning.map((open, i) => ({ open, i })).reverse(); // high string first (top)
  const minWidth = 64 + frets * 52;

  return (
    <div className={cn('scroll-x rounded-xl', className)} role="group" aria-label={ariaLabel}>
      <div style={{ minWidth }} className="select-none">
        {/* fret numbers */}
        <div className="flex pl-[64px]">
          {columns.map((w, idx) => (
            <div key={idx} style={{ width: `${w}%` }} className={cn('pb-1 text-center font-mono text-[10px] text-subtle', (INLAYS.has(idx + 1) || DOUBLE.has(idx + 1)) && 'font-bold text-muted')}>
              {idx + 1}
            </div>
          ))}
        </div>
        <div className="relative flex overflow-hidden rounded-lg border border-line" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--c-wood) 92%, black), var(--c-wood))' }}>
          {/* open strings column */}
          <div className="w-[64px] shrink-0 border-r-[6px] border-[#d8d2c4] bg-surface">
            {strings.map(({ open, i }) => {
              const fret = 0;
              const midi = open + capo;
              return (
                <Cell
                  key={i}
                  stringIndex={i}
                  fret={fret}
                  midi={midi}
                  stringCount={tuning.length}
                  mark={marks?.get(posKey(i, 0))}
                  inScale={scalePcs?.has(pitchClassOfMidi(midi))}
                  isRoot={rootPc !== undefined && pitchClassOfMidi(midi) === rootPc}
                  active={active?.has(posKey(i, 0))}
                  noteLabels={noteLabels}
                  preferFlats={preferFlats}
                  onPlay={onPlay}
                  open
                  openLabel={stringNames?.[i]}
                />
              );
            })}
          </div>
          {/* fretted columns */}
          <div className="relative flex flex-1">
            {columns.map((w, idx) => {
              const fret = idx + 1;
              const blocked = fret <= capo;
              return (
                <div key={fret} className={cn('relative border-r-2 border-[var(--c-fret)]', blocked && 'opacity-35')} style={{ width: `${w}%` }}>
                  {INLAYS.has(fret) && <span className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8e2d0]/35" />}
                  {DOUBLE.has(fret) && (
                    <>
                      <span className="pointer-events-none absolute left-1/2 top-[30%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8e2d0]/35" />
                      <span className="pointer-events-none absolute left-1/2 top-[70%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8e2d0]/35" />
                    </>
                  )}
                  {capo > 0 && fret === capo && <span className="pointer-events-none absolute inset-y-0 right-[-5px] z-20 w-2 rounded bg-[#5b6575]" aria-hidden />}
                  {strings.map(({ open, i }) => {
                    const midi = open + fret;
                    return (
                      <Cell
                        key={i}
                        stringIndex={i}
                        fret={fret}
                        midi={midi}
                        stringCount={tuning.length}
                        mark={marks?.get(posKey(i, fret))}
                        inScale={scalePcs?.has(pitchClassOfMidi(midi))}
                        isRoot={rootPc !== undefined && pitchClassOfMidi(midi) === rootPc}
                        active={active?.has(posKey(i, fret))}
                        noteLabels={noteLabels}
                        preferFlats={preferFlats}
                        onPlay={blocked ? undefined : onPlay}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

function Cell({
  stringIndex,
  fret,
  midi,
  stringCount,
  mark,
  inScale,
  isRoot,
  active,
  noteLabels,
  preferFlats,
  onPlay,
  open,
  openLabel,
}: {
  stringIndex: number;
  fret: number;
  midi: number;
  stringCount: number;
  mark?: FretMark;
  inScale?: boolean;
  isRoot?: boolean;
  active?: boolean;
  noteLabels: 'none' | 'marked' | 'all';
  preferFlats?: boolean;
  onPlay?: (s: number, f: number, midi: number) => void;
  open?: boolean;
  openLabel?: string;
}) {
  const name = midiToName(midi, preferFlats, false);
  // low strings (index 0) are drawn thicker
  const px = 1 + (2.2 * (stringCount - 1 - stringIndex)) / Math.max(1, stringCount - 1);
  const tone: FretMarkTone | undefined = mark?.tone ?? (inScale ? (isRoot ? 'root' : 'muted') : undefined);
  const showLabel = noteLabels === 'all' || (noteLabels === 'marked' && (mark || inScale));
  const label = mark?.label ?? name;
  const dot =
    tone === 'amber' || tone === 'root'
      ? 'bg-amber text-on-amber'
      : tone === 'blue'
        ? 'bg-blue text-on-blue'
        : tone === 'green'
          ? 'bg-green text-on-green'
          : 'bg-elevated-2 text-fg border border-line-strong';
  return (
    <button
      type="button"
      disabled={!onPlay}
      onPointerDown={(e) => {
        if (!onPlay) return;
        e.preventDefault();
        onPlay(stringIndex, fret, midi);
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onPlay && !e.repeat) {
          e.preventDefault();
          onPlay(stringIndex, fret, midi);
        }
      }}
      className={cn('group relative flex h-9 w-full items-center justify-center sm:h-10', onPlay ? 'cursor-pointer' : 'cursor-default', open && 'justify-start pl-2')}
      style={{ touchAction: 'manipulation' }}
    >
      <span className="sr-only">{tr('{note}, {place}, string {string}', { note: midiToName(midi, preferFlats), place: open ? tr('open string') : tr('fret {fret}', { fret }), string: stringCount - stringIndex })}</span>
      {/* string */}
      <span className={cn('pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2', open && 'left-auto right-0 w-3')} style={{ height: px, background: active ? 'var(--c-amber)' : 'var(--c-string)', boxShadow: '0 1px 1px rgba(0,0,0,0.5)' }} />
      {open && <span aria-hidden className="relative z-10 w-6 text-left font-mono text-[11px] font-bold text-muted">{openLabel ? pretty(openLabel) : pretty(name)}</span>}
      {(tone || active) && (
        <span
          aria-hidden
          className={cn(
            'relative z-10 grid h-7 min-w-7 place-items-center rounded-full px-1 text-[10px] font-extrabold shadow transition-transform',
            active ? 'scale-110 bg-amber text-on-amber ring-2 ring-amber/40' : dot,
            open && 'absolute right-1',
          )}
        >
          {showLabel || active ? pretty(label) : ''}
        </span>
      )}
      {!tone && !active && noteLabels === 'all' && !open && <span aria-hidden className="relative z-10 rounded bg-black/40 px-1 text-[9px] font-bold text-white/75">{pretty(name)}</span>}
      {onPlay && !tone && !active && <span className="pointer-events-none absolute inset-1 rounded-md opacity-0 transition-opacity group-hover:bg-white/8 group-hover:opacity-100" />}
    </button>
  );
}
