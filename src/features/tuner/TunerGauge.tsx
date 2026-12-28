import { tr } from '@/i18n';

/** Semicircular needle gauge for −50…+50 cents. */
export function TunerGauge({ cents, status }: { cents: number | null; status: 'idle' | 'in' | 'close' | 'off' }) {
  const w = 320;
  const h = 180;
  const cx = w / 2;
  const cy = 165;
  const r = 140;
  const angleFor = (c: number) => (c / 50) * 70; // ±70°
  const point = (deg: number, radius: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
  };
  const ticks = [];
  for (let c = -50; c <= 50; c += 5) {
    const major = c % 25 === 0;
    const [x1, y1] = point(angleFor(c), r);
    const [x2, y2] = point(angleFor(c), r - (major ? 16 : 8));
    ticks.push(<line key={c} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c === 0 ? 'var(--c-green)' : 'var(--c-border-strong)'} strokeWidth={major ? 2.5 : 1.2} strokeLinecap="round" />);
  }
  const arc = (from: number, to: number, radius: number) => {
    const [x1, y1] = point(angleFor(from), radius);
    const [x2, y2] = point(angleFor(to), radius);
    return `M ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2}`;
  };
  const needleAngle = cents === null ? 0 : angleFor(cents);
  const color = status === 'in' ? 'var(--c-green)' : status === 'close' ? 'var(--c-amber)' : status === 'off' ? 'var(--c-red)' : 'var(--c-subtle)';
  const [nx, ny] = point(needleAngle, r - 22);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-md" role="img" aria-label={cents === null ? tr('No pitch detected') : tr('{cents} cents', { cents: `${cents > 0 ? '+' : ''}${cents.toFixed(0)}` })}>
      <path d={arc(-50, 50, r + 6)} stroke="var(--c-elevated-2)" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d={arc(-5, 5, r + 6)} stroke="var(--c-green)" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d={arc(-15, -5, r + 6)} stroke="var(--c-amber)" strokeWidth={6} fill="none" opacity={0.6} />
      <path d={arc(5, 15, r + 6)} stroke="var(--c-amber)" strokeWidth={6} fill="none" opacity={0.6} />
      {ticks}
      <text x={point(angleFor(-50), r - 30)[0]} y={point(angleFor(-50), r - 30)[1]} textAnchor="middle" fill="var(--c-subtle)" style={{ font: '600 11px JetBrains Mono, monospace' }}>
        ♭ −50
      </text>
      <text x={point(angleFor(50), r - 30)[0]} y={point(angleFor(50), r - 30)[1]} textAnchor="middle" fill="var(--c-subtle)" style={{ font: '600 11px JetBrains Mono, monospace' }}>
        +50 ♯
      </text>
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={color} strokeWidth={4} strokeLinecap="round" style={{ transition: 'all 90ms linear' }} opacity={cents === null ? 0.35 : 1} />
      <circle cx={cx} cy={cy} r={9} fill={color} />
    </svg>
  );
}
