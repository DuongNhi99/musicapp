import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Ellipsis } from 'lucide-react';
import { NAV_ITEMS, isNavActive } from './navItems';
import { cn } from '@/utils/cn';
import { Modal } from '@/components/ui/Modal';
import { tr } from '@/i18n';

const tab = (active: boolean) =>
  cn('flex min-w-0 flex-col items-center justify-center gap-0.5 text-2xs font-semibold short:flex-row short:gap-1.5', active ? 'text-amber' : 'text-muted');
const pill = (active: boolean) => cn('grid h-8 w-14 place-items-center rounded-full short:w-8', active && 'bg-amber-soft');

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const primary = NAV_ITEMS.filter((n) => n.primaryMobile);
  const secondary = NAV_ITEMS.filter((n) => !n.primaryMobile);
  const moreActive = secondary.some((n) => isNavActive(n, location.pathname));

  return (
    <>
      <nav aria-label={tr('Main navigation')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-safe backdrop-blur md:hidden">
        <div className="grid h-16 grid-cols-5 px-1 short:h-11">
          {primary.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isNavActive(item, location.pathname) ? 'page' : undefined}
              className={tab(isNavActive(item, location.pathname))}
            >
              <span className={pill(isNavActive(item, location.pathname))}>
                <item.icon className="h-6 w-6" />
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)} className={tab(moreActive)} aria-haspopup="dialog">
            <span className={pill(moreActive)}>
              <Ellipsis className="h-6 w-6" />
            </span>
            {tr('More')}
          </button>
        </div>
      </nav>
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={tr('More')}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 short:grid-cols-2">
          {secondary.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMoreOpen(false)}
              aria-current={isNavActive(item, location.pathname) ? 'page' : undefined}
              className={cn('flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2', isNavActive(item, location.pathname) ? 'border-amber/40 bg-amber-soft text-amber' : 'border-line bg-elevated text-fg')}
            >
              <item.icon className="h-6 w-6 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{item.label}</span>
                <span className="block text-xs text-muted">{item.description}</span>
              </span>
            </Link>
          ))}
        </div>
      </Modal>
    </>
  );
}
