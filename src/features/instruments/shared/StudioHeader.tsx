import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Drum, Guitar, KeyboardMusic, Piano, ChevronLeft, Loader2, AlertTriangle } from 'lucide-react';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { useScrollRow } from '@/hooks/useScrollRow';
import { cn } from '@/utils/cn';
import type { LoadState } from '@/services/audio/instruments/Instrument';
import { useAudio } from '@/stores/audioStore';
import { tr } from '@/i18n';

const INSTRUMENTS = [
  { to: '/studio/guitar', label: tr('Guitar'), icon: Guitar },
  { to: '/studio/piano', label: tr('Piano'), icon: Piano },
  { to: '/studio/bass', label: tr('Bass'), icon: Guitar },
  { to: '/studio/drums', label: tr('Drums'), icon: Drum },
  { to: '/studio/ukulele', label: tr('Ukulele'), icon: Guitar },
  { to: '/studio/lyre', label: tr('Lyre'), icon: Lyre },
  { to: '/studio/violin', label: tr('Violin'), icon: Violin },
  { to: '/studio/synth', label: tr('Synth'), icon: KeyboardMusic },
];

/** Title row shared by every studio instrument, with a switcher (hidden on the main guitar page). */
export function StudioHeader({ title, subtitle, actions, switcher = true }: { title: string; subtitle?: ReactNode; actions?: ReactNode; switcher?: boolean }) {
  const row = useScrollRow<HTMLElement>(useLocation().pathname);
  return (
    <div className="mb-4">
      {switcher && (
        <nav ref={row} aria-label={tr('Instruments')} className="scroll-row -mx-4 mb-3 flex items-center gap-1 px-4 sm:mx-0 sm:px-0">
          <NavLink to="/studio" end className="mr-1 grid h-tap-md w-tap-md shrink-0 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-fg" aria-label={tr('All instruments')}>
            <ChevronLeft className="h-5 w-5" />
          </NavLink>
          {INSTRUMENTS.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              className={({ isActive }) => cn('flex h-tap-md shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold', isActive ? 'bg-amber-soft text-amber' : 'text-muted hover:bg-elevated hover:text-fg')}
            >
              <i.icon className="h-4 w-4" />
              {i.label}
            </NavLink>
          ))}
        </nav>
      )}
      {/* phones: actions share the title's line when they fit, the subtitle goes below */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-y-0.5">
        <h1 className="flex-auto text-2xl font-extrabold leading-tight tracking-tight">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-end">{actions}</div>}
        {subtitle && <div className="basis-full text-sm text-muted sm:col-start-1">{subtitle}</div>}
      </div>
    </div>
  );
}

export function LoadStateBadge({ state, readyLabel }: { state: LoadState; readyLabel?: string }) {
  const audioStatus = useAudio((st) => st.status);
  if (audioStatus === 'unsupported')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-amber" role="status">
        <AlertTriangle className="h-3.5 w-3.5" /> {tr('No audio in this browser — visual tools still work')}
      </span>
    );
  if (state === 'loading')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {tr('Loading samples — synth fallback active')}
      </span>
    );
  if (state === 'fallback' || state === 'error')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-amber" role="status">
        <AlertTriangle className="h-3.5 w-3.5" /> {tr('Samples unavailable — using synthesized fallback')}
      </span>
    );
  return readyLabel ? <span className="text-xs text-muted">{readyLabel}</span> : null;
}
