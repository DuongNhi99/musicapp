import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/** Common frame for interactive / media blocks. */
export function BlockShell({
  title,
  kicker,
  icon,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  kicker?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('card overflow-hidden', className)}>
      {(title || kicker || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-elevated text-amber">{icon}</div>}
            <div className="min-w-0">
              {kicker && <div className="text-[11px] font-bold uppercase tracking-wider text-subtle">{kicker}</div>}
              {title && <h2 className="text-sm font-bold text-fg sm:text-base">{title}</h2>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
