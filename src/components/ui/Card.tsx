import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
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

/** Link to a tool: a compact row on phones so the whole list fits, a tile from sm up. */
export function LinkCard({ to, title, desc, icon: Icon, badge, tags }: { to: string; title: string; desc: string; icon: LucideIcon; badge?: ReactNode; tags?: ReactNode }) {
  return (
    <Link to={to} className="card group flex items-center gap-3 p-3 transition-colors hover:border-line-strong active:bg-elevated sm:flex-col sm:items-stretch sm:gap-0 sm:p-5">
      <div className="flex items-center justify-between sm:mb-3">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-elevated text-amber sm:h-11 sm:w-11">
          <Icon className="h-6 w-6 sm:h-5 sm:w-5" />
        </span>
        {badge && <span className="hidden sm:block">{badge}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 className="text-base font-bold">{title}</h2>
          {badge && <span className="sm:hidden">{badge}</span>}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted sm:mt-1 sm:line-clamp-none sm:text-sm">{desc}</p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-subtle sm:hidden" aria-hidden />
      <div className="mt-4 hidden items-center justify-between sm:flex">
        <div className="flex flex-wrap gap-1">{tags}</div>
        <ArrowRight className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-amber" />
      </div>
    </Link>
  );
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
