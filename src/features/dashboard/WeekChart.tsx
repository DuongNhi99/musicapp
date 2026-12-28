import { useState } from 'react';
import { formatDuration } from '@/utils/format';
import { tr } from '@/i18n';

/**
 * Single-series bar chart of practice minutes for the last 7 days, with the
 * daily goal as a reference line. Hover/focus shows an exact-value tooltip;
 * a visually hidden table provides the data to screen readers.
 */
export function WeekChart({ week, goalSeconds }: { week: { day: string; label: string; seconds: number }[]; goalSeconds: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(goalSeconds * 1.15, ...week.map((d) => d.seconds), 60);
  const H = 120;
  const goalY = H - (goalSeconds / max) * H;

  return (
    <div className="relative">
      <div className="relative" style={{ height: H }} aria-hidden>
        {/* recessive baseline + goal line */}
        <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
        <div className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ top: goalY }}>
          <span className="absolute -top-4 right-0 bg-surface px-1 text-[10px] font-semibold text-subtle">{tr('goal {minutes}m', { minutes: Math.round(goalSeconds / 60) })}</span>
        </div>
        <div className="absolute inset-0 flex items-end gap-[2px] px-1">
          {week.map((d, i) => {
            const h = d.seconds ? Math.max(4, (d.seconds / max) * H) : 0;
            const met = d.seconds >= goalSeconds;
            return (
              <div
                key={d.day}
                className="relative flex h-full flex-1 cursor-default items-end justify-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <div className="w-full max-w-[22px] rounded-t-[4px] transition-[height] duration-500" style={{ height: h, background: 'var(--c-amber)', opacity: met ? 1 : 0.55 }} />
                {hover === i && (
                  <div className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-line bg-elevated px-2 py-1 text-xs shadow-lg">
                    <span className="font-semibold">{d.label}</span> · <span className="font-mono">{d.seconds ? formatDuration(d.seconds) : tr('no practice')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] px-1" aria-hidden>
        {week.map((d, i) => (
          <span key={d.day} className={`flex-1 text-center text-[10px] font-semibold ${i === week.length - 1 ? 'text-fg' : 'text-subtle'}`}>
            {d.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{tr('Practice time, last 7 days')}</caption>
        <thead>
          <tr>
            <th>{tr('Day')}</th>
            <th>{tr('Practice')}</th>
          </tr>
        </thead>
        <tbody>
          {week.map((d) => (
            <tr key={d.day}>
              <td>{d.label}</td>
              <td>{formatDuration(d.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
