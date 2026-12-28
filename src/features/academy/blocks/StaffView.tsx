import { LETTERS, pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

const NOTE_RE = /^([A-G])([#b]?)(\d)$/;

/** Diatonic step index (C0 = 0, D0 = 1 …). */
function diatonic(name: string): number {
  const m = NOTE_RE.exec(name);
  if (!m) throw new Error(`Bad staff note ${name}`);
  return Number(m[3]) * 7 + LETTERS.indexOf(m[1] as (typeof LETTERS)[number]);
}

const E4 = diatonic('E4');
const GAP = 10; // distance between staff lines
const BOTTOM = 70; // y of the bottom line (E4)

/**
 * Small treble-clef staff renderer for lesson text and quiz questions.
 * Draws whole-note heads with ledger lines; `active` highlights a note.
 */
export function StaffView({ notes, showNames, active, className, label }: { notes: string[]; showNames?: boolean; active?: number | null; className?: string; label?: string }) {
  const step = 38;
  const left = 56;
  const width = left + notes.length * step + 12;
  const height = showNames ? 124 : 108;
  const yOf = (pos: number) => BOTTOM - pos * (GAP / 2);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-auto max-w-full text-fg', className)}
      style={{ width: Math.min(width * 1.25, 640) }}
      role="img"
      aria-label={label ?? tr('Treble staff: {notes}', { notes: notes.join(', ') })}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={6} x2={width - 6} y1={BOTTOM - i * GAP} y2={BOTTOM - i * GAP} stroke="var(--c-muted)" strokeWidth={1} />
      ))}
      <text x={8} y={BOTTOM + 10} style={{ font: '58px "Segoe UI Symbol", "Noto Music", "Apple Symbols", serif' }} fill="currentColor" aria-hidden>
        𝄞
      </text>
      {notes.map((n, i) => {
        const pos = diatonic(n) - E4; // 0 = bottom line
        const x = left + i * step + step / 2;
        const y = yOf(pos);
        const ledgers: number[] = [];
        for (let p = -2; p >= pos; p -= 2) ledgers.push(p);
        for (let p = 10; p <= pos; p += 2) ledgers.push(p);
        const on = active === i;
        const m = NOTE_RE.exec(n);
        return (
          <g key={i}>
            {ledgers.map((p) => (
              <line key={p} x1={x - 11} x2={x + 11} y1={yOf(p)} y2={yOf(p)} stroke="var(--c-muted)" strokeWidth={1.2} />
            ))}
            {m?.[2] && (
              <text x={x - 17} y={y + 4} fill="currentColor" style={{ font: '700 13px Manrope, sans-serif' }}>
                {m[2] === '#' ? '♯' : '♭'}
              </text>
            )}
            <ellipse cx={x} cy={y} rx={6.6} ry={4.6} transform={`rotate(-20 ${x} ${y})`} fill="none" stroke={on ? 'var(--c-amber)' : 'currentColor'} strokeWidth={2.2} />
            {on && <ellipse cx={x} cy={y} rx={4} ry={2.4} transform={`rotate(-20 ${x} ${y})`} fill="var(--c-amber)" />}
            {showNames && (
              <text x={x} y={height - 6} textAnchor="middle" fill={on ? 'var(--c-amber)' : 'var(--c-subtle)'} style={{ font: '700 11px "JetBrains Mono", monospace' }}>
                {pretty(n.replace(/\d$/, ''))}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
