import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { NAV_ITEMS } from './navItems';
import { cn } from '@/utils/cn';
import { Kbd } from '@/components/ui/display';
import { Logo } from './Logo';

export function Sidebar({ collapsed, onToggle, onOpenPalette }: { collapsed: boolean; onToggle: () => void; onOpenPalette: () => void }) {
  return (
    <aside
      className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex', collapsed ? 'w-[72px]' : 'w-[232px]')}
      aria-label="Main navigation"
    >
      <div className={cn('flex h-16 items-center gap-2 px-4', collapsed && 'justify-center px-0')}>
        <Logo compact={collapsed} />
      </div>
      <div className={cn('px-3 pb-2', collapsed && 'px-2')}>
        <button
          type="button"
          onClick={onOpenPalette}
          className={cn('flex h-9 w-full items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 text-sm text-subtle hover:text-fg', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? 'Search and quick actions' : undefined}
        >
          <Search className="h-4 w-4" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Search…</span>
              <Kbd>Ctrl K</Kbd>
            </>
          )}
        </button>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2 no-scrollbar">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'group flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-semibold transition-colors',
                collapsed && 'justify-center px-0',
                isActive ? 'bg-amber-soft text-amber' : 'text-muted hover:bg-elevated hover:text-fg',
              )
            }
          >
            <item.icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={onToggle}
          className={cn('flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm text-subtle hover:bg-elevated hover:text-fg', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!collapsed && 'Collapse'}
        </button>
      </div>
    </aside>
  );
}
