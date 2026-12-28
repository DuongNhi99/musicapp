import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useInstrument } from '@/hooks/useInstrument';
import { useAudio } from '@/stores/audioStore';
import { audioEngine } from '@/services/audio/AudioEngine';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Segmented, Toggle } from '@/components/ui/controls';
import { Badge, PageHeader } from '@/components/ui/display';
import { CIRCLE, describeKeySignature, diatonicChords, keyByIndex, keySignatureNotes, type Mode } from '@/utils/music/keys';
import { scaleMidiSequence, scaleNotes } from '@/utils/music/scales';
import { chordMidiNotes } from '@/utils/music/chords';
import { pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';
import { keyName } from '@/utils/music/keys';

const SIZE = 420;
const C = SIZE / 2;
const R_OUT = 200;
const R_MID = 140;
const R_IN = 88;

function segmentPath(i: number, r1: number, r2: number) {
  const a0 = ((i - 0.5) * 30 - 90) * (Math.PI / 180);
  const a1 = ((i + 0.5) * 30 - 90) * (Math.PI / 180);
  const p = (r: number, a: number) => `${C + r * Math.cos(a)} ${C + r * Math.sin(a)}`;
  return `M ${p(r2, a0)} A ${r2} ${r2} 0 0 1 ${p(r2, a1)} L ${p(r1, a1)} A ${r1} ${r1} 0 0 0 ${p(r1, a0)} Z`;
}
function labelPos(i: number, r: number) {
  const a = (i * 30 - 90) * (Math.PI / 180);
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

export default function CircleOfFifthsPage() {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>('major');
  const [sevenths, setSevenths] = useState(false);
  const [playSound, setPlaySound] = useState(true);
  const { instrument } = useInstrument('grand-piano');

  const key = keyByIndex(index);
  const tonic = mode === 'major' ? key.major : key.minor;
  const chords = useMemo(() => diatonicChords(tonic, mode, sevenths), [tonic, mode, sevenths]);
  const notes = scaleNotes(tonic, mode === 'major' ? 'major' : 'natural-minor');
  const dom = keyByIndex(index + 1);
  const sub = keyByIndex(index - 1);

  const playChord = async (midis: number[], dur = 1.2) => {
    await ensureStarted();
    instrument?.playChord(midis, dur, undefined, 0.7);
  };

  const select = async (i: number, m: Mode) => {
    setIndex(i);
    setMode(m);
    if (playSound) {
      const k = keyByIndex(i);
      const t = m === 'major' ? k.major : k.minor;
      const ch = diatonicChords(t, m)[0].chord;
      await playChord(chordMidiNotes(ch, m === 'major' ? 4 : 3));
    }
  };

  const playScale = async () => {
    await ensureStarted();
    const seq = scaleMidiSequence(tonic, mode === 'major' ? 'major' : 'natural-minor', 4);
    const t0 = audioEngine.soon(0.05);
    seq.forEach((m, i) => instrument?.playNote(m, 0.35, t0 + i * 0.25, 0.7));
  };

  const playCadence = async () => {
    await ensureStarted();
    const t0 = audioEngine.soon(0.05);
    const degrees = mode === 'major' ? [0, 3, 4, 0] : [0, 3, 4, 0];
    degrees.forEach((d, i) => {
      const ch = chords[d].chord;
      instrument?.playChord(chordMidiNotes(ch, 3), 0.9, t0 + i * 0.95, 0.65);
    });
  };

  const neighbours = new Set([index, (index + 1) % 12, (index + 11) % 12]);

  return (
    <div>
      <PageHeader title={tr('Circle of Fifths')} subtitle={tr('Keys arranged by perfect fifths. Neighbours share six of seven notes — the map for modulation and chord choice.')} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="card p-3 sm:p-5">
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto w-full max-w-[460px]" role="group" aria-label={tr('Circle of fifths')}>
            {CIRCLE.map((k) => {
              const selMajor = index === k.index && mode === 'major';
              const selMinor = index === k.index && mode === 'minor';
              const near = neighbours.has(k.index);
              const lp = labelPos(k.index, (R_OUT + R_MID) / 2);
              const lm = labelPos(k.index, (R_MID + R_IN) / 2);
              return (
                <g key={k.index}>
                  <path
                    d={segmentPath(k.index, R_MID, R_OUT)}
                    className={cn('cursor-pointer stroke-[var(--c-bg)] transition-colors', selMajor ? 'fill-amber' : near ? 'fill-[var(--c-elevated-2)]' : 'fill-[var(--c-elevated)] hover:fill-[var(--c-elevated-2)]')}
                    strokeWidth={2}
                    role="button"
                    tabIndex={0}
                    aria-label={`${keyName(k.major, 'major')}${k.majorAlt ? ` (${k.majorAlt})` : ''}, ${describeKeySignature(k.accidentals)}`}
                    aria-pressed={selMajor}
                    onClick={() => select(k.index, 'major')}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), select(k.index, 'major'))}
                  />
                  <text x={lp.x} y={lp.y - (k.majorAlt ? 6 : 0)} textAnchor="middle" dominantBaseline="central" className="pointer-events-none" fill={selMajor ? 'var(--c-on-amber)' : 'var(--c-text)'} style={{ font: '800 19px Manrope, sans-serif' }}>
                    {pretty(k.major)}
                  </text>
                  {k.majorAlt && (
                    <text x={lp.x} y={lp.y + 13} textAnchor="middle" dominantBaseline="central" className="pointer-events-none" fill={selMajor ? 'var(--c-on-amber)' : 'var(--c-muted)'} style={{ font: '600 11px Manrope, sans-serif' }}>
                      {pretty(k.majorAlt)}
                    </text>
                  )}
                  <path
                    d={segmentPath(k.index, R_IN, R_MID)}
                    className={cn('cursor-pointer stroke-[var(--c-bg)] transition-colors', selMinor ? 'fill-blue' : near ? 'fill-[var(--c-elevated)]' : 'fill-[var(--c-surface)] hover:fill-[var(--c-elevated)]')}
                    strokeWidth={2}
                    role="button"
                    tabIndex={0}
                    aria-label={keyName(k.minor, 'minor')}
                    aria-pressed={selMinor}
                    onClick={() => select(k.index, 'minor')}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), select(k.index, 'minor'))}
                  />
                  <text x={lm.x} y={lm.y} textAnchor="middle" dominantBaseline="central" className="pointer-events-none" fill={selMinor ? 'var(--c-on-blue)' : 'var(--c-muted)'} style={{ font: '700 13px Manrope, sans-serif' }}>
                    {pretty(k.minor)}m
                  </text>
                </g>
              );
            })}
            <circle cx={C} cy={C} r={R_IN - 2} fill="var(--c-surface)" stroke="var(--c-border)" />
            <text x={C} y={C - 12} textAnchor="middle" fill="var(--c-text)" style={{ font: '800 26px Manrope, sans-serif' }}>
              {pretty(tonic)}
              {mode === 'minor' ? 'm' : ''}
            </text>
            <text x={C} y={C + 14} textAnchor="middle" fill="var(--c-muted)" style={{ font: '600 12px Manrope, sans-serif' }}>
              {key.accidentals === 0 ? tr('no ♯/♭') : `${Math.abs(key.accidentals)}${key.accidentals > 0 ? '♯' : '♭'}`}
            </text>
          </svg>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented label={tr('Mode')} value={mode} onChange={setMode} options={[{ value: 'major', label: tr('Major') }, { value: 'minor', label: tr('Minor') }]} />
            <Toggle label={tr('Play on click')} checked={playSound} onChange={setPlaySound} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-extrabold">
                {keyName(pretty(tonic), mode)}
              </h2>
              <Badge tone={mode === 'major' ? 'amber' : 'blue'}>
                {tr('Relative {mode}: {key}', { mode: mode === 'major' ? tr('minor') : tr('major'), key: `${pretty(mode === 'major' ? key.minor : key.major)}${mode === 'major' ? 'm' : ''}` })}
              </Badge>
              {(mode === 'major' ? key.majorAlt : key.minorAlt) && <Badge>{tr('Enharmonic: {value}', { value: pretty((mode === 'major' ? key.majorAlt : key.minorAlt)!) })}</Badge>}
            </div>
            <p className="mt-2 text-sm text-muted">
              {trx('Key signature: {signature}', { signature: <span className="font-semibold text-fg">{describeKeySignature(key.accidentals)}</span> })}
              {key.accidentals !== 0 && <> — {keySignatureNotes(key.accidentals).map(pretty).join(' ')}</>}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {notes.map((n, i) => (
                <span key={n} className={cn('rounded-lg border px-2.5 py-1 font-mono text-sm font-bold', i === 0 ? 'border-amber/50 bg-amber-soft text-amber' : 'border-line bg-elevated')}>
                  {pretty(n)}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button icon={<Play className="h-4 w-4" />} onClick={playScale}>
                {tr('Scale')}
              </Button>
              <Button icon={<Play className="h-4 w-4" />} onClick={playCadence}>
                {tr('Cadence {value}', { value: mode === 'major' ? 'I–IV–V–I' : 'i–iv–v–i' })}
              </Button>
            </div>
          </div>

          <Panel title={tr('Diatonic chords')} action={<Toggle label={tr('7ths')} checked={sevenths} onChange={setSevenths} />}>
            <div className="grid grid-cols-3 gap-2 min-[360px]:grid-cols-4 sm:grid-cols-7 sm:gap-1">
              {chords.map((d) => (
                <button key={d.degree} type="button" onClick={() => playChord(chordMidiNotes(d.chord, 3))} className="flex flex-col items-center rounded-xl border border-line bg-elevated py-2 hover:border-line-strong">
                  <span className="font-mono text-2xs text-muted">{d.roman}</span>
                  <span className="font-mono text-sm font-bold">{pretty(d.chord.symbol)}</span>
                  <span className="mt-0.5 text-3xs text-subtle">{tr(d.function)}</span>
                </button>
              ))}
            </div>
            {mode === 'minor' && <p className="mt-2 text-xs text-muted">{tr('Natural minor shown. In practice the v chord is often made major (V or V7) using the harmonic minor’s raised 7th.')}</p>}
          </Panel>

          <Panel title={tr('Neighbouring keys')}>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" className="mr-1 min-h-tap-xs min-w-tap-md rounded-lg border border-line bg-elevated px-2 font-bold text-amber hover:border-line-strong" onClick={() => select(dom.index, mode)}>
                  {pretty(mode === 'major' ? dom.major : dom.minor)}
                  {mode === 'minor' ? 'm' : ''}
                </button>{' '}
                {tr('— dominant (one step clockwise): adds one sharp / removes one flat. Its tonic is the V chord of {tonic}.', { tonic: pretty(tonic) })}
              </li>
              <li>
                <button type="button" className="mr-1 min-h-tap-xs min-w-tap-md rounded-lg border border-line bg-elevated px-2 font-bold text-amber hover:border-line-strong" onClick={() => select(sub.index, mode)}>
                  {pretty(mode === 'major' ? sub.major : sub.minor)}
                  {mode === 'minor' ? 'm' : ''}
                </button>{' '}
                {tr('— subdominant (counter-clockwise): adds one flat. Its tonic is the IV chord.')}
              </li>
              <li>
                <button type="button" className="mr-1 min-h-tap-xs min-w-tap-md rounded-lg border border-line bg-elevated px-2 font-bold text-blue hover:border-line-strong" onClick={() => select(index, mode === 'major' ? 'minor' : 'major')}>
                  {pretty(mode === 'major' ? key.minor : key.major)}
                  {mode === 'major' ? 'm' : ''}
                </button>{' '}
                {tr('— relative {mode}: identical key signature, different home note.', { mode: mode === 'major' ? tr('minor') : tr('major') })}
              </li>
            </ul>
            <p className="mt-3 text-xs text-muted">{tr('The three chords I, IV and V of any major key sit side by side on the circle — that’s why so many songs use exactly those keys’ tonic chords.')}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
