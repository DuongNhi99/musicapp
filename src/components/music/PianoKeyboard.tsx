import { memo, useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { isBlackKey, midiToName, pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

export type KeyTone = 'amber' | 'blue' | 'green' | 'red' | 'muted';

export interface PianoKeyboardProps {
  /** first and last MIDI notes (inclusive). Should start/end on white keys. */
  startMidi: number;
  endMidi: number;
  /** currently sounding notes (pressed state) */
  activeNotes?: ReadonlySet<number>;
  /** extra highlights (chord tones, scale notes, sheet playback, lesson targets) */
  highlights?: ReadonlyMap<number, KeyTone>;
  labels?: 'none' | 'c' | 'all';
  /** computer-keyboard hint shown on keys */
  keyHints?: ReadonlyMap<number, string>;
  preferFlats?: boolean;
  onNoteOn?: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
  /** minimum white key width in px; keyboard scrolls horizontally below this */
  minWhiteWidth?: number;
  height?: number;
  className?: string;
  /** visible-range overview strip for scrolling on touch devices */
  showMinimap?: boolean;
  /** scroll so this midi note is in view */
  focusMidi?: number;
  ariaLabel?: string;
  /** content drawn above the keys inside the same horizontal scroll area (e.g. falling notes) */
  above?: ReactNode;
}

const BLACK_OFFSETS: Record<number, number> = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 };

export interface KeyRect {
  /** left edge, 0..1 of the keyboard width */
  left: number;
  /** width, 0..1 of the keyboard width */
  width: number;
  black: boolean;
}

/** Horizontal geometry of every key, shared by the keyboard and overlays drawn above it. */
export function keyGeometry(startMidi: number, endMidi: number): Map<number, KeyRect> {
  const whites: number[] = [];
  for (let m = startMidi; m <= endMidi; m++) if (!isBlackKey(m)) whites.push(m);
  const n = whites.length || 1;
  const out = new Map<number, KeyRect>();
  whites.forEach((m, i) => out.set(m, { left: i / n, width: 1 / n, black: false }));
  for (let m = startMidi; m <= endMidi; m++) {
    if (!isBlackKey(m)) continue;
    const wi = whites.indexOf(m - 1);
    if (wi < 0) continue;
    const centre = (wi + 1 + BLACK_OFFSETS[m % 12]) / n;
    const w = (1 / n) * 0.6;
    out.set(m, { left: centre - w / 2, width: w, black: true });
  }
  return out;
}

const TONE_WHITE: Record<KeyTone, string> = {
  amber: 'bg-[var(--c-key-white-pressed)]',
  blue: 'bg-[#9fdcf8]',
  green: 'bg-[#a7e8bd]',
  red: 'bg-[#fbb4b4]',
  muted: 'bg-[#d5dbe3]',
};
const TONE_BLACK: Record<KeyTone, string> = {
  amber: 'bg-[var(--c-key-black-pressed)]',
  blue: 'bg-[#1f7fae]',
  green: 'bg-[#1d7a44]',
  red: 'bg-[#a23b3b]',
  muted: 'bg-[#3a4352]',
};

/**
 * Responsive, multi-touch piano keyboard. Supports mouse, touch and pen with
 * glissando (sliding across keys), velocity from vertical press position and
 * horizontal scrolling with an overview strip on narrow screens.
 */
export const PianoKeyboard = memo(function PianoKeyboard({
  startMidi,
  endMidi,
  activeNotes,
  highlights,
  labels = 'c',
  keyHints,
  preferFlats,
  onNoteOn,
  onNoteOff,
  minWhiteWidth = 34,
  height = 200,
  className,
  showMinimap = true,
  focusMidi,
  ariaLabel = tr('Piano keyboard'),
  above,
}: PianoKeyboardProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, number>());
  const interactive = !!onNoteOn;

  const { whites, blacks } = useMemo(() => {
    const whites: number[] = [];
    const blacks: { midi: number; left: number }[] = [];
    for (let m = startMidi; m <= endMidi; m++) if (!isBlackKey(m)) whites.push(m);
    const n = whites.length;
    for (let m = startMidi; m <= endMidi; m++) {
      if (!isBlackKey(m)) continue;
      const wi = whites.indexOf(m - 1);
      if (wi < 0) continue;
      const pc = m % 12;
      blacks.push({ midi: m, left: ((wi + 1 + BLACK_OFFSETS[pc]) / n) * 100 });
    }
    return { whites, blacks };
  }, [startMidi, endMidi]);

  const nWhite = whites.length;

  const noteFromPoint = (x: number, y: number): { midi: number; velocity: number } | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const keyEl = el?.closest<HTMLElement>('[data-midi]');
    if (!keyEl || !scrollRef.current?.contains(keyEl)) return null;
    const rect = keyEl.getBoundingClientRect();
    const rel = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
    return { midi: Number(keyEl.dataset.midi), velocity: 0.45 + rel * 0.5 };
  };

  const release = useCallback(
    (pointerId: number) => {
      const m = pointers.current.get(pointerId);
      if (m !== undefined) {
        pointers.current.delete(pointerId);
        if (![...pointers.current.values()].includes(m)) onNoteOff?.(m);
      }
    },
    [onNoteOff],
  );

  useEffect(() => {
    const ptrs = pointers.current;
    return () => {
      ptrs.forEach((m) => onNoteOff?.(m));
      ptrs.clear();
    };
  }, [onNoteOff]);

  // keep focus note in view
  useEffect(() => {
    if (focusMidi === undefined || !scrollRef.current) return;
    const el = scrollRef.current.querySelector<HTMLElement>(`[data-midi="${focusMidi}"]`);
    if (!el) return;
    const c = scrollRef.current;
    const target = el.offsetLeft - c.clientWidth / 2 + el.offsetWidth / 2;
    c.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [focusMidi, startMidi, endMidi]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const hit = noteFromPoint(e.clientX, e.clientY);
    if (!hit) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, hit.midi);
    onNoteOn?.(hit.midi, hit.velocity);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const hit = noteFromPoint(e.clientX, e.clientY);
    const prev = pointers.current.get(e.pointerId);
    if (!hit || hit.midi === prev) return;
    release(e.pointerId);
    pointers.current.set(e.pointerId, hit.midi);
    onNoteOn?.(hit.midi, hit.velocity);
  };

  const onPointerEnd = (e: React.PointerEvent) => release(e.pointerId);

  const label = (m: number) => {
    if (labels === 'none') return null;
    if (labels === 'c' && m % 12 !== 0) return null;
    return pretty(midiToName(m, preferFlats, labels === 'c' || !isBlackKey(m)));
  };

  // keyboard accessibility: Enter/Space on a focused key plays it
  const onKeyDown = (e: React.KeyboardEvent, m: number) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
      e.preventDefault();
      onNoteOn?.(m, 0.75);
    }
  };
  const onKeyUp = (e: React.KeyboardEvent, m: number) => {
    if (e.key === 'Enter' || e.key === ' ') onNoteOff?.(m);
  };

  return (
    <div className={cn('w-full', className)}>
      {showMinimap && <Minimap scrollRef={scrollRef} whites={whites} />}
      <div ref={scrollRef} className="scroll-x rounded-b-xl" role="group" aria-label={ariaLabel}>
        {above && (
          <div className="relative mx-auto" style={{ minWidth: nWhite * minWhiteWidth }}>
            {above}
          </div>
        )}
        <div
          className="touch-none-select relative mx-auto select-none"
          style={{ minWidth: nWhite * minWhiteWidth, height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          {whites.map((m, i) => {
            const active = activeNotes?.has(m);
            const hl = highlights?.get(m);
            return (
              <div
                key={m}
                data-midi={m}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? !!active : undefined}
                onKeyDown={interactive ? (e) => onKeyDown(e, m) : undefined}
                onKeyUp={interactive ? (e) => onKeyUp(e, m) : undefined}
                className={cn(
                  'absolute top-0 flex flex-col items-center justify-end rounded-b-md border border-t-0 border-[#9aa3b0]/60 pb-2 transition-[background-color,transform] duration-75',
                  active ? TONE_WHITE.amber : hl ? TONE_WHITE[hl] : 'bg-[var(--c-key-white)]',
                  active && 'translate-y-[1px] shadow-inner',
                )}
                style={{ left: `${(i / nWhite) * 100}%`, width: `${100 / nWhite}%`, height: '100%' }}
              >
                {interactive && <span className="sr-only">{`${midiToName(m, preferFlats)}${keyHints?.get(m) ? tr(' (key {hint})', { hint: keyHints.get(m)! }) : ''}`}</span>}
                {keyHints?.get(m) && <span aria-hidden className="mb-1 rounded bg-black/10 px-1 font-mono text-[10px] font-bold text-[#2b323d]">{keyHints.get(m)}</span>}
                <span aria-hidden className="text-[10px] font-bold text-[#3b4350]">{label(m)}</span>
              </div>
            );
          })}
          {blacks.map(({ midi: m, left }) => {
            const active = activeNotes?.has(m);
            const hl = highlights?.get(m);
            return (
              <div
                key={m}
                data-midi={m}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? !!active : undefined}
                onKeyDown={interactive ? (e) => onKeyDown(e, m) : undefined}
                onKeyUp={interactive ? (e) => onKeyUp(e, m) : undefined}
                className={cn(
                  'absolute top-0 z-10 flex -translate-x-1/2 flex-col items-center justify-end rounded-b-md pb-1.5 shadow-[0_3px_4px_rgba(0,0,0,0.45)] transition-colors duration-75',
                  active ? TONE_BLACK.amber : hl ? TONE_BLACK[hl] : 'bg-[var(--c-key-black)] bg-gradient-to-b from-[#2b323e] to-[var(--c-key-black)]',
                )}
                style={{ left: `${left}%`, width: `${(100 / nWhite) * 0.6}%`, height: '62%' }}
              >
                {interactive && <span className="sr-only">{`${midiToName(m, preferFlats)}${keyHints?.get(m) ? tr(' (key {hint})', { hint: keyHints.get(m)! }) : ''}`}</span>}
                {keyHints?.get(m) && <span aria-hidden className="rounded bg-white/15 px-0.5 font-mono text-[9px] font-bold text-white/80">{keyHints.get(m)}</span>}
                {labels === 'all' && <span aria-hidden className="mt-0.5 text-[8px] font-bold text-white/70">{pretty(midiToName(m, preferFlats, false))}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

/** Overview of a horizontally scrolling instrument (one cell per key or string); drag/tap to scroll on touch devices. Hidden when everything fits. */
export function Minimap({ scrollRef, whites }: { scrollRef: React.RefObject<HTMLDivElement | null>; whites: number[] }) {
  const stripRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = scrollRef.current;
    if (!c) return;
    const update = () => {
      const strip = stripRef.current;
      const win = windowRef.current;
      if (!strip || !win) return;
      const overflow = c.scrollWidth > c.clientWidth + 2;
      strip.style.display = overflow ? 'block' : 'none';
      win.style.left = `${(c.scrollLeft / c.scrollWidth) * 100}%`;
      win.style.width = `${(c.clientWidth / c.scrollWidth) * 100}%`;
    };
    update();
    c.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(c);
    return () => {
      c.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [scrollRef, whites.length]);

  const scrollTo = (clientX: number) => {
    const c = scrollRef.current;
    const strip = stripRef.current;
    if (!c || !strip) return;
    const r = strip.getBoundingClientRect();
    const frac = (clientX - r.left) / r.width;
    c.scrollLeft = frac * c.scrollWidth - c.clientWidth / 2;
  };

  return (
    <div
      ref={stripRef}
      className="touch-none-select relative mb-1.5 h-6 cursor-pointer overflow-hidden rounded-md border border-line bg-elevated"
      aria-hidden
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        scrollTo(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons || e.pointerType === 'touch') scrollTo(e.clientX);
      }}
    >
      <div className="absolute inset-0 flex">
        {whites.map((m) => (
          <div key={m} className={cn('flex-1 border-r border-line/60', m % 12 === 0 && 'border-r-line-strong')} />
        ))}
      </div>
      <div ref={windowRef} className="absolute top-0 h-full rounded-sm border-2 border-amber bg-amber-soft" />
    </div>
  );
}
