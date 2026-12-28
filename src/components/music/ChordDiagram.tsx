import { pretty } from '@/utils/music/notes';
import type { FretVoicing } from '@/utils/music/fretVoicings';
import { tr } from '@/i18n';

/**
 * Vertical chord box (guitar/ukulele). Strings left→right are low→high, as in
 * standard chord charts. Shows muted/open markers, finger numbers and barre.
 */
export function ChordDiagram({
  voicing,
  stringNames,
  title,
  size = 1,
  showFingers = true,
  decorative = false,
}: {
  voicing: Pick<FretVoicing, 'frets' | 'fingers' | 'baseFret' | 'barre'>;
  stringNames?: string[];
  title?: string;
  size?: number;
  showFingers?: boolean;
  /** hide from assistive tech when the surrounding control already names it */
  decorative?: boolean;
}) {
  const n = voicing.frets.length;
  const rows = 5;
  const gap = 20;
  const fretH = 24;
  const padX = 30;
  const top = title ? 46 : 28;
  const width = padX * 2 + gap * (n - 1);
  const height = top + fretH * rows + (stringNames ? 22 : 8);
  const base = voicing.baseFret;
  const x = (s: number) => padX + s * gap;
  const y = (fret: number) => top + (fret - base + 0.5) * fretH;
  const label = tr('{title} diagram: {notes}', { title: title ?? tr('Chord'), notes: voicing.frets.map((f, i) => `${stringNames?.[i] ?? tr('string {count}', { count: i + 1 })} ${f === null ? tr('muted') : f === 0 ? tr('open') : tr('fret {fret}', { fret: f })}`).join(', ') });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width * size} height={height * size} {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })} className="text-fg">
      {title && (
        <text x={width / 2} y={16} textAnchor="middle" className="fill-current" style={{ font: '700 14px Manrope, sans-serif' }}>
          {pretty(title)}
        </text>
      )}
      {/* nut or base fret label */}
      {base <= 1 ? (
        <rect x={x(0) - 1} y={top - 4} width={x(n - 1) - x(0) + 2} height={4} rx={1} fill="currentColor" />
      ) : (
        <text x={x(0) - 8} y={top + fretH * 0.65} textAnchor="end" style={{ font: '600 10px JetBrains Mono, monospace' }} fill="var(--c-muted)">
          {tr('{base}fr', { base })}
        </text>
      )}
      {Array.from({ length: rows + 1 }, (_, r) => (
        <line key={`f${r}`} x1={x(0)} x2={x(n - 1)} y1={top + r * fretH} y2={top + r * fretH} stroke="var(--c-border-strong)" strokeWidth={1.2} />
      ))}
      {Array.from({ length: n }, (_, s) => (
        <line key={`s${s}`} x1={x(s)} x2={x(s)} y1={top} y2={top + rows * fretH} stroke="var(--c-muted)" strokeWidth={1 + (n - 1 - s) * 0.18} />
      ))}
      {voicing.barre && (
        <rect
          x={x(voicing.barre.fromString) - 8}
          y={y(voicing.barre.fret) - 8}
          width={x(voicing.barre.toString) - x(voicing.barre.fromString) + 16}
          height={16}
          rx={8}
          fill="var(--c-amber)"
        />
      )}
      {voicing.frets.map((f, s) => {
        if (f === null)
          return (
            <text key={s} x={x(s)} y={top - 9} textAnchor="middle" fill="var(--c-subtle)" style={{ font: '700 11px Manrope, sans-serif' }}>
              ×
            </text>
          );
        if (f === 0) return <circle key={s} cx={x(s)} cy={top - 13} r={4.5} fill="none" stroke="var(--c-muted)" strokeWidth={1.5} />;
        const finger = voicing.fingers[s];
        const inBarre = voicing.barre && f === voicing.barre.fret && s >= voicing.barre.fromString && s <= voicing.barre.toString;
        return (
          <g key={s}>
            {!inBarre && <circle cx={x(s)} cy={y(f)} r={8} fill="var(--c-amber)" />}
            {showFingers && finger && (
              <text x={x(s)} y={y(f) + 3.8} textAnchor="middle" fill="var(--c-on-amber)" style={{ font: '800 10px Manrope, sans-serif' }}>
                {finger}
              </text>
            )}
          </g>
        );
      })}
      {stringNames?.map((nm, s) => (
        <text key={nm + s} x={x(s)} y={top + rows * fretH + 15} textAnchor="middle" fill="var(--c-subtle)" style={{ font: '600 10px JetBrains Mono, monospace' }}>
          {pretty(nm)}
        </text>
      ))}
    </svg>
  );
}
