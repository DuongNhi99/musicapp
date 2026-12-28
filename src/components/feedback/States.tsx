import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, MicOff, WifiOff } from 'lucide-react';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong px-6 py-10 text-center', className)}>
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-elevated text-subtle">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <h3 className="text-sm font-bold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = tr('Something went wrong'), description, action, className }: { title?: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center rounded-xl border border-red/30 bg-red-soft px-6 py-8 text-center', className)}>
      <AlertTriangle className="mb-2 h-7 w-7 text-red" />
      <h3 className="text-sm font-bold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PermissionState({ title, description, action }: { title: string; description: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-xl border border-amber/30 bg-amber-soft px-6 py-8 text-center">
      <MicOff className="mb-2 h-7 w-7 text-amber" />
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="mt-1 max-w-md text-sm text-muted">{description}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function OfflineNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-muted">
      <WifiOff className="h-4 w-4 shrink-0" />
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-elevated', className)} aria-hidden />;
}

export function LoadingBlock({ label = tr('Loading…'), className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center justify-center gap-2 py-10 text-sm text-muted', className)}>
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={tr('Loading page')}>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
    </div>
  );
}
