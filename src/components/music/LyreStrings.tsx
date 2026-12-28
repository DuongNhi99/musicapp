import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { pretty } from '@/utils/music/notes';
import type { LyreString } from '@/utils/music/lyre';
import { cn } from '@/utils/cn';
import { Minimap, type KeyTone } from './PianoKeyboard';
import { tr } from '@/i18n';

export interface LyreStringsProps {
  /** lowest to highest */
  strings: readonly LyreString[];
  /** strings just plucked */
  activeNotes?: ReadonlySet<number>;
  highlights?: ReadonlyMap<number, KeyTone>;
  /** computer-keyboard hint per MIDI note */
  keyHints?: ReadonlyMap<number, string>;
  showNames?: boolean;
  /** draw the low strings on the right */
  mirrored?: boolean;
  onPluck?: (midi: number, velocity: number) => void;
  onRelease?: (midi: number) => void;
  /** minimum width per string in px; scrolls horizontally below this */
  minStringWidth?: number;
  height?: number;
  /** scroll so this note is in view */
  focusMidi?: number;
  ariaLabel?: string;
}

const LINE_TONE: Record<KeyTone, string> = {
  amber: 'bg-amber',
  blue: 'bg-blue',
  green: 'bg-green',
  red: 'bg-red',
  muted: 'bg-subtle',
};
const COLUMN_TONE: Record<KeyTone, string> = {
  amber: 'bg-amber-soft',
  blue: 'bg-blue-soft',
  green: 'bg-green-soft',
  red: 'bg-red-soft',
  muted: 'bg-elevated-2',
};

const TAP_VELOCITY = 0.8;
const GLISS_VELOCITY = 0.62;

/**
 * Playable lyre: one tall column per string. Dragging glides across the
 * strings — every string the pointer crosses sounds, even when a fast move
 * skips several between two pointer events.
 */
export const LyreStrings = memo(function LyreStrings({
  strings,
  activeNotes,
  highlights,
  keyHints,
  showNames = true,
  mirrored = false,
  onPluck,
  onRelease,
  minStringWidth = 34,
  height = 260,
  focusMidi,
  ariaLabel = tr('Lyre strings'),
}: LyreStringsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  /** pointer id → column under it */
  const pointers = useRef(new Map<number, number>());
  const interactive = !!onPluck;

  const columns = useMemo(() => (mirrored ? [...strings].reverse() : [...strings]), [strings, mirrored]);
  const midis = useMemo(() => columns.map((c) => c.midi), [columns]);
  const n = columns.length;

  const columnAt = (x: number, y: number): number | null => {
    const r = surfaceRef.current?.getBoundingClientRect();
    if (!r || x < r.left || x >= r.right || y < r.top || y > r.bottom) return null;
    return Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n));
  };

  const lift = useCallback(
    (pointerId: number) => {
      const c = pointers.current.get(pointerId);
      if (c === undefined) return;
      pointers.current.delete(pointerId);
      if (midis[c] !== undefined) onRelease?.(midis[c]);
    },
    [midis, onRelease],
  );

  // the strings changed under a held pointer (retuned / resized): let go
  useEffect(() => {
    const held = pointers.current;
    return () => {
      held.forEach((c) => onRelease?.(midis[c]));
      held.clear();
    };
  }, [midis, onRelease]);

  useEffect(() => {
    const c = scrollRef.current;
    if (focusMidi === undefined || !c) return;
    const el = c.querySelector<HTMLElement>(`[data-midi="${focusMidi}"]`);
    if (!el || c.scrollWidth <= c.clientWidth) return;
    c.scrollTo({ left: Math.max(0, el.offsetLeft - c.clientWidth / 2 + el.offsetWidth / 2), behavior: 'smooth' });
  }, [focusMidi, midis]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const c = columnAt(e.clientX, e.clientY);
    if (c === null) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, c);
    onPluck?.(midis[c], TAP_VELOCITY);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (prev === undefined) return;
    const c = columnAt(e.clientX, e.clientY);
    if (c === null || c === prev) return;
    const step = c > prev ? 1 : -1;
    onRelease?.(midis[prev]);
    for (let i = prev + step; i !== c + step; i += step) {
      onPluck?.(midis[i], GLISS_VELOCITY);
      if (i !== c) onRelease?.(midis[i]);
    }
    pointers.current.set(e.pointerId, c);
  };

  const onPointerEnd = (e: React.PointerEvent) => lift(e.pointerId);

  return (
    <div className="w-full">
      <Minimap scrollRef={scrollRef} whites={midis} />
      <div ref={scrollRef} className="scroll-x rounded-xl" role="group" aria-label={ariaLabel}>
        <div
          ref={surfaceRef}
          className="touch-none-select relative mx-auto overflow-hidden rounded-xl border border-line bg-elevated"
          style={{ minWidth: n * minStringWidth, height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          // keep focus where it is, so Space still damps after a click
          onMouseDown={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-14 bg-[var(--c-wood)]" />
          {columns.map((s, i) => {
            const active = !!activeNotes?.has(s.midi);
            const tone = active ? 'amber' : highlights?.get(s.midi);
            // 0 = lowest string (longest and thickest), 1 = highest
            const pitchPos = n > 1 ? (mirrored ? n - 1 - i : i) / (n - 1) : 0;
            const hint = keyHints?.get(s.midi);
            return (
              <div
                key={s.midi}
                data-midi={s.midi}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? active : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        // Space is a page-wide shortcut (damp / play); on a focused string it plucks instead
                        e.stopPropagation();
                        if (!e.repeat) onPluck?.(s.midi, TAP_VELOCITY);
                      }
                    : undefined
                }
                onKeyUp={interactive ? (e) => (e.key === 'Enter' || e.key === ' ') && onRelease?.(s.midi) : undefined}
                className="absolute inset-y-0"
                style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }}
              >
                {tone && <span aria-hidden className={cn('absolute inset-x-0 top-0 bottom-14', COLUMN_TONE[tone])} />}
                <span
                  aria-hidden
                  className={cn('absolute bottom-14 left-1/2 -translate-x-1/2 rounded-full transition-colors duration-75', tone ? LINE_TONE[tone] : 'bg-[var(--c-string)]')}
                  style={{ top: `${6 + pitchPos * 34}%`, width: (tone ? 2 : 0) + 3 - pitchPos * 1.75 }}
                />
                <span aria-hidden className={cn('absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface', tone ? 'border-fg' : 'border-[var(--c-fret)]')} style={{ top: `${6 + pitchPos * 34}%` }} />
                {interactive && <span className="sr-only">{`${s.name}${hint ? tr(' (key {hint})', { hint }) : ''}`}</span>}
                <span aria-hidden className="absolute inset-x-0 bottom-0 flex h-14 flex-col items-center justify-center gap-0.5">
                  {showNames && (
                    <span className={cn('rounded px-1 font-mono text-xs font-bold leading-4', active ? 'bg-[#f5c46b] text-[#1a1204]' : 'text-white')}>
                      {/* octave only on the C strings: enough to orient by, without clutter */}
                      {pretty(s.name.startsWith('C') ? s.name : s.name.replace(/\d+$/, ''))}
                    </span>
                  )}
                  {hint && <span className="hidden rounded bg-black/30 px-1 font-mono text-[10px] font-bold leading-4 text-white sm:block">{hint}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
