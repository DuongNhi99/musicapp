import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { NAV_ITEMS, isNavActive, type NavItem } from './navItems';
import { cn } from '@/utils/cn';
import { Kbd } from '@/components/ui/display';
import { Logo } from './Logo';
import { tr } from '@/i18n';

export function Sidebar({ collapsed, onToggle, onOpenPalette }: { collapsed: boolean; /** missing when the space decides (phone held sideways) */ onToggle?: () => void; onOpenPalette: () => void }) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(() => localStorage.getItem('musora-nav-more') === '1');
  const main = NAV_ITEMS.filter((n) => n.group === 'main');
  const more = NAV_ITEMS.filter((n) => n.group === 'more');

  const toggleMore = () => {
    localStorage.setItem('musora-nav-more', moreOpen ? '0' : '1');
    setMoreOpen(!moreOpen);
  };

  const renderItem = (item: NavItem) => {
    const active = isNavActive(item, pathname);
    return (
      <Link
        key={item.to}
        to={item.to}
        title={collapsed ? item.label : undefined}
        aria-label={collapsed ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group flex h-tap-md items-center gap-3 rounded-lg px-2.5 text-sm font-semibold transition-colors',
          collapsed && 'justify-center px-0',
          active ? 'bg-amber-soft text-amber' : 'text-muted hover:bg-elevated hover:text-fg',
        )}
      >
        <item.icon className="h-[18px] w-[18px] shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  return (
    <aside
      className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex', collapsed ? 'w-[72px]' : 'w-[232px]')}
      aria-label={tr('Main navigation')}
    >
      <div className={cn('flex h-16 shrink-0 items-center gap-2 px-4', collapsed && 'justify-center px-0')}>
        <Logo compact={collapsed} />
      </div>
      <div className={cn('px-3 pb-2', collapsed && 'px-2')}>
        <button
          type="button"
          onClick={onOpenPalette}
          className={cn('flex h-tap-md w-full items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 text-sm text-subtle hover:text-fg', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? tr('Search and quick actions') : undefined}
        >
          <Search className="h-4 w-4" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">{tr('Search…')}</span>
              <Kbd>Ctrl K</Kbd>
            </>
          )}
        </button>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2 no-scrollbar">
        {main.map(renderItem)}
        <button
          type="button"
          onClick={toggleMore}
          aria-expanded={moreOpen}
          aria-label={collapsed ? tr('More tools') : undefined}
          title={collapsed ? tr('More tools') : undefined}
          className={cn('mt-3 flex h-tap-md w-full items-center gap-3 rounded-lg px-2.5 text-xs font-bold text-subtle hover:bg-elevated hover:text-fg', collapsed && 'justify-center px-0')}
        >
          <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', !moreOpen && '-rotate-90')} />
          {!collapsed && tr('More tools')}
        </button>
        {/* closed: still show where you are if the current page lives in here */}
        {(moreOpen ? more : more.filter((n) => isNavActive(n, pathname))).map(renderItem)}
      </nav>
      {onToggle && <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={onToggle}
          className={cn('flex h-tap-md w-full items-center gap-2 rounded-lg px-2.5 text-sm text-subtle hover:bg-elevated hover:text-fg', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? tr('Expand sidebar') : tr('Collapse sidebar')}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!collapsed && tr('Collapse')}
        </button>
      </div>}
    </aside>
  );
}
