import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Ellipsis } from 'lucide-react';
import { NAV_ITEMS, isNavActive } from './navItems';
import { cn } from '@/utils/cn';
import { Modal } from '@/components/ui/Modal';
import { tr } from '@/i18n';

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const primary = NAV_ITEMS.filter((n) => n.primaryMobile);
  const secondary = NAV_ITEMS.filter((n) => !n.primaryMobile);
  const moreActive = secondary.some((n) => isNavActive(n, location.pathname));

  return (
    <>
      <nav aria-label={tr('Main navigation')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-safe backdrop-blur md:hidden">
        <div className="grid h-16 grid-cols-5">
          {primary.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isNavActive(item, location.pathname) ? 'page' : undefined}
              className={cn('flex flex-col items-center justify-center gap-1 text-[11px] font-semibold', isNavActive(item, location.pathname) ? 'text-amber' : 'text-subtle')}
            >
              <item.icon className="h-5 w-5" />
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)} className={cn('flex flex-col items-center justify-center gap-1 text-[11px] font-semibold', moreActive ? 'text-amber' : 'text-subtle')} aria-haspopup="dialog">
            <Ellipsis className="h-5 w-5" />
            {tr('More')}
          </button>
        </div>
      </nav>
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={tr('More')}>
        <div className="grid grid-cols-2 gap-2">
          {secondary.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMoreOpen(false)}
              aria-current={isNavActive(item, location.pathname) ? 'page' : undefined}
              className={cn('flex items-center gap-3 rounded-xl border p-3', isNavActive(item, location.pathname) ? 'border-amber/40 bg-amber-soft text-amber' : 'border-line bg-elevated text-fg')}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{item.label}</span>
                <span className="block truncate text-[11px] text-muted">{item.description}</span>
              </span>
            </Link>
          ))}
        </div>
      </Modal>
    </>
  );
}
