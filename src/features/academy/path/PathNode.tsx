import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

/** Sideways offsets (px) that make the path wind. */
const WAVE = [0, 44, 70, 44, 0, -44, -70, -44];

export type NodeTone = 'amber' | 'green' | 'blue' | 'off';

/** One round stop on the path, with a bubble of details that opens below it. */
export function PathNode({ position, tone, icon, corner, title, status, callout, progress, open, onToggle, scrollTo, children }: {
  position: number;
  tone: NodeTone;
  icon: ReactNode;
  corner?: ReactNode;
  title: string;
  /** spoken state, e.g. "Completed" */
  status: string;
  /** hopping label above the node */
  callout?: string;
  /** 0..1 ring around the node while a lesson is under way */
  progress?: number;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** bring this node into view when the path first appears */
  scrollTo?: boolean;
  children: ReactNode;
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const nodeRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;
  const x = WAVE[position % WAVE.length];

  useEffect(() => {
    if (!scrollTo) return;
    const r = nodeRef.current?.getBoundingClientRect();
    if (r && r.bottom > window.innerHeight - 96) nodeRef.current?.scrollIntoView({ block: 'center' });
  }, [scrollTo]);

  useEffect(() => {
    if (!open) return;
    bubbleRef.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    bubbleRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      toggleRef.current(false);
      nodeRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) toggleRef.current(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const r = 45;
  const c = 2 * Math.PI * r;
  return (
    <li ref={rowRef} className={cn('relative flex flex-col items-center', open && 'z-20')}>
      <div className="flex flex-col items-center" style={{ transform: `translateX(${x}px)` }}>
        <div className={cn('relative grid h-24 w-24 place-items-center', callout && 'mt-9')}>
          {progress !== undefined && (
            <svg viewBox="0 0 96 96" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx={48} cy={48} r={r} fill="none" stroke="var(--c-elevated-2)" strokeWidth={6} />
              <circle cx={48} cy={48} r={r} fill="none" stroke="var(--c-amber)" strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} opacity={progress > 0 ? 1 : 0} />
            </svg>
          )}
          <button ref={nodeRef} type="button" aria-expanded={open} aria-label={`${title} — ${status}`} onClick={() => onToggle(!open)} className={cn('path-node relative -mt-1 grid h-[68px] w-[68px] place-items-center rounded-full', `node-${tone}`)}>
            {icon}
          </button>
          {corner && <span className="pointer-events-none absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full border-2 border-bg bg-amber text-on-amber">{corner}</span>}
          {callout && (
            <span aria-hidden className="pointer-events-none absolute -top-8 left-1/2 animate-hop whitespace-nowrap rounded-xl border-2 border-line-strong bg-surface px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-amber" style={{ transform: 'translate(-50%, 0)' }}>
              {callout}
            </span>
          )}
        </div>
        <p aria-hidden className={cn('mt-0.5 max-w-[140px] text-balance text-center text-xs font-bold leading-tight', tone === 'off' ? 'text-subtle' : 'text-fg')}>
          {title}
        </p>
      </div>
      {open && (
        <div ref={bubbleRef} className="absolute left-1/2 top-full z-20 mt-3 w-[min(320px,100%)] -translate-x-1/2 scroll-mb-28">
          <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-4 border-l-2 border-t-2 border-line-strong bg-elevated" style={{ transform: `translateX(calc(-50% + ${x}px)) rotate(45deg)` }} />
          <div role="group" aria-label={title} className="animate-fade-in rounded-2xl border-2 border-line-strong bg-elevated p-4 shadow-2xl">
            {children}
          </div>
        </div>
      )}
    </li>
  );
}
