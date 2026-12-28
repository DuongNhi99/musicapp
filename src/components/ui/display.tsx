import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/utils/cn';
import { useScrollRow } from '@/hooks/useScrollRow';
import { tr } from '@/i18n';

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'amber' | 'blue' | 'green' | 'red'; className?: string }) {
  const tones = {
    neutral: 'bg-elevated text-muted border-line',
    amber: 'bg-amber-soft text-amber border-amber/25',
    blue: 'bg-blue-soft text-blue border-blue/25',
    green: 'bg-green-soft text-green border-green/25',
    red: 'bg-red-soft text-red border-red/25',
  };
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-2xs font-bold', tones[tone], className)}>{children}</span>;
}

export function ProgressBar({ value, max = 1, tone = 'amber', label, className, size = 'md' }: { value: number; max?: number; tone?: 'amber' | 'blue' | 'green'; label?: string; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const color = tone === 'amber' ? 'bg-amber' : tone === 'blue' ? 'bg-blue' : 'bg-green';
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn('w-full overflow-hidden rounded-full bg-elevated-2', size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-3.5' : 'h-2', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ProgressRing({ value, size = 64, stroke = 6, children, tone = 'amber', label }: { value: number; size?: number; stroke?: number; children?: ReactNode; tone?: 'amber' | 'blue' | 'green'; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  const color = tone === 'amber' ? 'var(--c-amber)' : tone === 'blue' ? 'var(--c-blue)' : 'var(--c-green)';
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(pct * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--c-elevated-2)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 0.6s ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** `toolFirst`: phones skip the subtitle, so the tool itself starts higher up. */
export function PageHeader({ title, subtitle, icon, actions, className, toolFirst }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode; className?: string; toolFirst?: boolean }) {
  return (
    <header className={cn('mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && <div className="hidden h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-amber sm:grid">{icon}</div>}
        <div className="min-w-0">
          <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-tight text-fg sm:truncate">{title}</h1>
          {subtitle && <p className={cn('mt-0.5 text-sm text-muted', toolFirst && 'max-sm:hidden')}>{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SubNav({ items, label }: { items: { to: string; label: string; icon?: ReactNode; end?: boolean }[]; label: string }) {
  const row = useScrollRow<HTMLElement>(useLocation().pathname);
  return (
    <nav ref={row} aria-label={label} className="scroll-row -mx-4 mb-4 px-4 sm:mx-0 sm:px-0">
      <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1">
        {items.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            end={it.end}
            className={({ isActive }) =>
              cn('flex h-tap-sm shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors', isActive ? 'bg-elevated text-fg ring-1 ring-line-strong' : 'text-muted hover:text-fg')
            }
          >
            {it.icon}
            {it.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** A key on the computer keyboard. Hidden on touch devices, so never make a sentence depend on it there. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="hidden h-5 desk:inline-flex min-w-5 items-center justify-center rounded border border-line-strong bg-elevated px-1 font-mono text-3xs font-semibold text-muted">{children}</kbd>;
}

export function Stat({ label, value, hint, icon, mono = true }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-elevated/50 p-3">
      <div className="flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-subtle">
        {icon}
        {label}
      </div>
      <div className={cn('mt-1 truncate text-lg font-bold text-fg', mono && 'font-mono tabular')}>{value}</div>
      {hint && <div className="truncate text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function SampleTag({ children = tr('Sample content') }: { children?: ReactNode }) {
  return <Badge tone="blue">{children}</Badge>;
}
