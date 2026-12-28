import { Link } from 'react-router-dom';
import { tr } from '@/i18n';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg" aria-label={tr('MUSORA home')}>
      <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="14" fill="var(--c-elevated)" />
        <path d="M18 44V22l14 12 14-12v22" fill="none" stroke="var(--c-amber)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="46" cy="46" r="4" fill="var(--c-blue)" />
      </svg>
      {!compact && <span className="text-[17px] font-extrabold tracking-[0.18em] text-fg">MUSORA</span>}
    </Link>
  );
}
