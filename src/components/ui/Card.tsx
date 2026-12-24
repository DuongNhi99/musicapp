import type { HTMLAttributes, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, icon, action, className }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 p-4 pb-2 sm:p-5 sm:pb-3', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-elevated text-amber">{icon}</div>}
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-fg sm:text-base">{title}</h2>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('p-4 pt-2 sm:p-5 sm:pt-2', className)}>{children}</div>;
}

/** Collapsed-by-default section for secondary controls; `hint` shows the current values while closed. */
export function Disclosure({ title, hint, children, className }: { title: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={cn('group rounded-xl border border-line bg-surface', className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 hover:bg-elevated/50 sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-bold">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-xs text-muted">{hint}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-subtle transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="p-3 pt-1 sm:p-4 sm:pt-1">{children}</div>
    </details>
  );
}

export function Panel({ title, children, className, action }: { title?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn('rounded-xl border border-line bg-surface p-3 sm:p-4', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-xs font-bold uppercase tracking-wider text-subtle">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
