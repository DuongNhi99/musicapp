import { memo, useEffect, useMemo, useRef } from 'react';
import { fingering, placeKey, placeMidi, positionOffsets, VIOLIN_STRINGS, type ViolinPlace, type ViolinPosition } from '@/utils/music/violin';
import { midiToName, pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import type { KeyTone } from './PianoKeyboard';
import { tr } from '@/i18n';

export interface ViolinFingerboardProps {
  position: ViolinPosition;
  /** marks keyed by `placeKey(string, offset)` */
  marks?: ReadonlyMap<string, KeyTone>;
  active?: ReadonlySet<string>;
  /** what the dots show */
  labels?: 'fingers' | 'notes';
  /** spelling for a note, without octave (e.g. from the chosen scale) */
  noteName?: (midi: number) => string;
  /** computer-keyboard hint per place */
  keyHints?: ReadonlyMap<string, string>;
  /** `id` identifies the pointer or focused place; it is pressed again with a new place when it slides */
  onPress: (id: string, place: ViolinPlace) => void;
  onRelease: (id: string) => void;
  rowHeight?: number;
}

const DOT: Record<KeyTone, string> = {
  amber: 'bg-amber text-on-amber',
  blue: 'bg-blue text-on-blue',
  green: 'bg-green text-on-green',
  red: 'bg-red text-white',
  muted: 'border border-line-strong bg-elevated-2 text-fg',
};

/** fingers a beginner's tapes mark: 1, high 2, 3 and 4 */
const TAPES = new Set(['1', 'H2', '3', '4']);

/**
 * The part of the fingerboard under the hand in one position: the open strings
 * and the eight semitones the fingers reach, E string on top. There are no
 * frets — the faint lines are where teachers put finger tapes. Hold to bow,
 * slide to change notes, use two fingers for double stops.
 */
export const ViolinFingerboard = memo(function ViolinFingerboard({ position, marks, active, labels = 'fingers', noteName = (m) => midiToName(m, false, false), keyHints, onPress, onRelease, rowHeight = 48 }: ViolinFingerboardProps) {
  const offsets = useMemo(() => positionOffsets(position), [position]);
  /** pointer id → place under it */
  const pointers = useRef(new Map<number, string>());
  /** place held with Enter/Space */
  const focused = useRef<string | null>(null);
  const releaseFocused = () => {
    if (focused.current) onRelease(focused.current);
    focused.current = null;
  };
  // the focused place may leave the board with the old position, taking its key-up with it
  useEffect(() => releaseFocused, [position]); // eslint-disable-line react-hooks/exhaustive-deps

  const placeAt = (x: number, y: number): ViolinPlace | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-place]');
    if (!el) return null;
    const [string, offset] = el.dataset.place!.split(':').map(Number);
    return { string, offset };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = placeAt(e.clientX, e.clientY);
    if (!p) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, placeKey(p.string, p.offset));
    onPress(`p${e.pointerId}`, p);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (prev === undefined) return;
    const p = placeAt(e.clientX, e.clientY);
    if (!p || placeKey(p.string, p.offset) === prev) return;
    pointers.current.set(e.pointerId, placeKey(p.string, p.offset));
    onPress(`p${e.pointerId}`, p);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    if (pointers.current.delete(e.pointerId)) onRelease(`p${e.pointerId}`);
  };

  return (
    <div role="group" aria-label={tr('Violin fingerboard, {label} position', { label: position.label })}>
      <div
        className="touch-none-select grid overflow-hidden rounded-xl border border-line"
        style={{ gridTemplateColumns: `minmax(44px, 1.1fr) repeat(${offsets.length - 1}, minmax(0, 1fr))`, background: 'linear-gradient(180deg, #2a2320, #17120f)' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
        // keep focus where it is, so page shortcuts still work after a click
        onMouseDown={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {[3, 2, 1, 0].flatMap((string) =>
          offsets.map((offset) => {
            const key = placeKey(string, offset);
            const midi = placeMidi({ string, offset });
            const f = fingering(offset, position)!;
            const isActive = !!active?.has(key);
            const tone = isActive ? 'amber' : marks?.get(key);
            const hint = keyHints?.get(key);
            const name = pretty(noteName(midi));
            return (
              <div
                key={key}
                data-place={key}
                role="button"
                tabIndex={0}
                aria-pressed={isActive}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  // Space is a page-wide shortcut; on a focused place it plays instead
                  e.stopPropagation();
                  if (e.repeat) return;
                  focused.current = `f${key}`;
                  onPress(focused.current, { string, offset });
                }}
                onKeyUp={(e) => (e.key === 'Enter' || e.key === ' ') && releaseFocused()}
                onBlur={releaseFocused}
                className={cn('relative flex cursor-pointer items-center justify-center', offset === 0 && 'border-r-4 border-[#d8d2c4] bg-surface')}
                style={{ height: rowHeight }}
              >
                {TAPES.has(f.label) && <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-white/20" />}
                <span aria-hidden className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ height: 1 + (3 - string) * 0.7, background: isActive ? 'var(--c-amber)' : 'var(--c-string)' }} />
                {offset === 0 && !tone && <span aria-hidden className="relative rounded bg-surface px-1.5 font-mono text-sm font-bold text-fg">{VIOLIN_STRINGS[string]}</span>}
                {tone && (
                  <span aria-hidden className={cn('relative grid h-7 min-w-7 place-items-center rounded-full px-1 text-[11px] font-extrabold shadow', DOT[tone], isActive && 'ring-2 ring-amber/50')}>
                    {labels === 'fingers' ? f.label : name}
                  </span>
                )}
                {hint && <span aria-hidden className={cn('absolute bottom-0.5 left-[calc(50%+13px)] hidden font-mono text-[10px] font-bold sm:block', offset === 0 ? 'text-muted' : 'text-white/60')}>{hint}</span>}
                <span className="sr-only">{tr('{note}, {string} string, {finger}{hint}', { note: `${name}${Math.floor(midi / 12) - 1}`, string: VIOLIN_STRINGS[string], finger: f.name, hint: hint ? tr(' (key {hint})', { hint }) : '' })}</span>
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
});
