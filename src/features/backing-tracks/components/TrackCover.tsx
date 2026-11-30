import { useId } from 'react';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { cn } from '@/utils/cn';

/**
 * Generated cover art (SVG gradient + genre motif). No external images —
 * every track's cover is defined by its metadata.
 */
export function TrackCover({ track, className, label = true, rounded = 'rounded-xl' }: { track: BackingTrack; className?: string; label?: boolean; rounded?: string }) {
  const uid = useId().replace(/:/g, '');
  const { from, to, accent, motif } = track.cover;
  return (
    <div className={cn('relative aspect-square shrink-0 overflow-hidden', rounded, className)} aria-hidden>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`g${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <rect width="100" height="100" fill={`url(#g${uid})`} />
        <Motif motif={motif} accent={accent} />
      </svg>
      {label && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-2 pt-6">
          <div className="truncate text-[10px] font-bold uppercase tracking-wider text-white/85">{track.genre}</div>
        </div>
      )}
    </div>
  );
}

function Motif({ motif, accent }: { motif: BackingTrack['cover']['motif']; accent: string }) {
  switch (motif) {
    case 'waves':
      return (
        <g fill="none" stroke={accent} strokeWidth="1.6" opacity="0.75">
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M-5 ${38 + i * 9} Q 12 ${30 + i * 9} 25 ${38 + i * 9} T 55 ${38 + i * 9} T 85 ${38 + i * 9} T 115 ${38 + i * 9}`} opacity={1 - i * 0.16} />
          ))}
        </g>
      );
    case 'rain':
      return (
        <g stroke={accent} strokeWidth="1.2" strokeLinecap="round" opacity="0.65">
          {Array.from({ length: 18 }, (_, i) => {
            const x = (i * 37) % 100;
            const y = (i * 53) % 80;
            return <line key={i} x1={x} y1={y} x2={x - 3} y2={y + 12} />;
          })}
          <circle cx="72" cy="28" r="12" fill={accent} opacity="0.25" stroke="none" />
        </g>
      );
    case 'stripes':
      return (
        <g fill={accent} opacity="0.7">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <polygon key={i} points={`${-20 + i * 22},100 ${-8 + i * 22},100 ${42 + i * 22},0 ${30 + i * 22},0`} opacity={0.25 + (i % 2) * 0.35} />
          ))}
        </g>
      );
    case 'sun':
      return (
        <g>
          <circle cx="50" cy="62" r="24" fill={accent} opacity="0.85" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="0" y={66 + i * 7} width="100" height={2 + i} fill="black" opacity="0.18" />
          ))}
        </g>
      );
    case 'circles':
      return (
        <g fill="none" stroke={accent} strokeWidth="1.4" opacity="0.7">
          {[10, 18, 26, 34, 42].map((r, i) => (
            <circle key={r} cx="35" cy="60" r={r} opacity={1 - i * 0.15} />
          ))}
          <circle cx="76" cy="26" r="7" fill={accent} stroke="none" opacity="0.8" />
        </g>
      );
    case 'zigzag':
      return (
        <g fill="none" stroke={accent} strokeWidth="2" strokeLinejoin="round" opacity="0.75">
          {[0, 1, 2, 3].map((i) => (
            <polyline key={i} points={Array.from({ length: 9 }, (_, k) => `${k * 14 - 6},${30 + i * 14 + (k % 2 ? -6 : 6)}`).join(' ')} opacity={1 - i * 0.2} />
          ))}
        </g>
      );
    case 'hills':
      return (
        <g>
          <circle cx="74" cy="28" r="10" fill={accent} opacity="0.85" />
          <path d="M0 70 Q 25 50 50 66 T 100 60 V100 H0Z" fill="black" opacity="0.18" />
          <path d="M0 82 Q 30 64 60 80 T 100 76 V100 H0Z" fill="black" opacity="0.25" />
        </g>
      );
  }
}
