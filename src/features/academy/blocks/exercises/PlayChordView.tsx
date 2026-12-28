import { useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Hand, RotateCcw, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ChordDiagram } from '@/components/music/ChordDiagram';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { posKey, type FretMark } from '@/components/music/Fretboard';
import { parseChordSymbol } from '@/utils/music/chords';
import { pretty } from '@/utils/music/notes';
import type { PlayChordBlock } from '@/data/courses';
import { SURFACE_STRING_NAMES, SURFACE_TUNING, fretChord } from '@/data/courses/shapes';
import { useBankInstrument } from '../../audio/InstrumentBank';
import { playNow } from '../../audio/useSequencePlayer';
import { checkFrettedChord, checkPianoChord, type ChordCheckResult } from '../../chordCheck';
import { BlockShell } from '../BlockShell';
import { ExerciseInput, type NoteInput } from './ExerciseInput';
import { Feedback, LoadBadge, StopwatchBadge, useStopwatch } from './ExerciseBits';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/**
 * Play the Chord. Piano: each tap toggles a key into the selection (held keys
 * from multi-touch count too); the chord is correct when the selected pitch
 * classes equal the chord's. Fretted: tap a fret to set that string, tap it
 * again to mute; checked with checkFrettedChord (chord tones only, all tones
 * present, root in the bass). Correct input is detected automatically.
 */
export function PlayChordView({ block, challenge = false, onResult }: { block: PlayChordBlock; challenge?: boolean; onResult?: (r: { score: number; seconds?: number }) => void }) {
  const { instrument, loadState } = useBankInstrument(block.preset);
  const chord = useMemo(() => parseChordSymbol(block.chord), [block.chord]);
  const fretted = block.surface !== 'piano';
  const tuning = fretted ? SURFACE_TUNING[block.surface as 'guitar' | 'ukulele'] : [];
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [frets, setFrets] = useState<(number | null)[]>(() => tuning.map(() => null));
  const [result, setResult] = useState<ChordCheckResult | null>(null);
  const [solved, setSolved] = useState(false);
  const [checks, setChecks] = useState(0);
  const [showHint, setShowHint] = useState(!challenge && fretted);
  const sw = useStopwatch();
  const solvedRef = useRef(solved);
  solvedRef.current = solved;

  const evaluate = (sel: Set<number>, fr: (number | null)[]) =>
    fretted ? checkFrettedChord(fr, tuning, block.chord, block.surface === 'ukulele') : checkPianoChord([...sel], block.chord);

  const autoCheck = (sel: Set<number>, fr: (number | null)[]) => {
    const r = evaluate(sel, fr);
    if (r.ok && !solvedRef.current) {
      setSolved(true);
      setResult(r);
      sw.stop();
      // detected automatically: score drops with each failed manual check
      onResult?.({ score: 1 / (1 + checks), seconds: sw.elapsed });
    } else if (!r.ok && result) setResult(null);
  };

  const onNote = ({ midi, string, fret }: NoteInput) => {
    if (solvedRef.current) return;
    sw.ensureStarted();
    if (fretted && string !== undefined && fret !== undefined) {
      const next = [...frets];
      next[string] = next[string] === fret ? null : fret;
      setFrets(next);
      autoCheck(selected, next);
    } else {
      const next = new Set(selected);
      if (next.has(midi)) next.delete(midi);
      else next.add(midi);
      setSelected(next);
      autoCheck(next, frets);
    }
  };

  const check = () => {
    const r = evaluate(selected, frets);
    setChecks((c) => c + 1);
    setResult(r);
    if (r.ok) {
      setSolved(true);
      sw.stop();
      onResult?.({ score: 1 / (1 + checks), seconds: sw.elapsed });
    }
  };

  const reset = () => {
    setSelected(new Set());
    setFrets(tuning.map(() => null));
    setResult(null);
    setSolved(false);
    setChecks(0);
    sw.reset();
  };

  const strumCurrent = () => {
    const midis = fretted ? frets.flatMap((f, i) => (f === null ? [] : [tuning[i] + f])) : [...selected].sort((a, b) => a - b);
    void playNow(instrument, midis, fretted ? 'strum' : 'chord');
  };

  const highlights = useMemo(() => {
    if (fretted) return undefined;
    const m = new Map<number, KeyTone>();
    selected.forEach((n) => m.set(n, solved ? 'green' : 'amber'));
    return m;
  }, [fretted, selected, solved]);

  const marks = useMemo(() => {
    if (!fretted) return undefined;
    const m = new Map<string, FretMark>();
    frets.forEach((f, s) => {
      if (f !== null) m.set(posKey(s, f), { tone: solved ? 'green' : 'amber' });
    });
    return m;
  }, [fretted, frets, solved]);

  const reference = fretted && showHint && !challenge ? fretChord(block.chord, block.surface as 'guitar' | 'ukulele') : null;
  const stringNames = fretted ? SURFACE_STRING_NAMES[block.surface as 'guitar' | 'ukulele'] : [];
  const hasInput = fretted ? frets.some((f) => f !== null) : selected.size > 0;

  return (
    <BlockShell
      kicker={challenge ? tr('Challenge · Play the chord') : tr('Play the chord')}
      title={block.title}
      icon={<Hand className="h-4 w-4" />}
      actions={
        <>
          <LoadBadge state={loadState} />
          {challenge && <StopwatchBadge seconds={sw.elapsed} running={sw.running} />}
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-3xl font-extrabold tracking-tight text-fg">{pretty(block.chord)}</div>
          {chord && <div className="text-sm text-muted">{chord.type.name}</div>}
          {block.instructions && !challenge && <p className="mt-2 text-sm text-muted">{block.instructions}</p>}
          {!block.instructions && !challenge && (
            <p className="mt-2 text-sm text-muted">
              {fretted ? tr('Tap the frets for each string (tap the left column for an open string, tap again to mute). It is checked automatically.') : tr('Tap each key of the chord — taps toggle keys on and off. It is checked automatically.')}
            </p>
          )}
          {challenge && <p className="mt-2 text-sm text-muted">{tr('No diagram, no note names. The clock starts with your first tap.')}</p>}
          {!fretted && !challenge && showHint && chord && <p className="mt-2 font-mono text-sm text-blue">{chord.notes.map(pretty).join(' – ')}</p>}
        </div>
        {reference && (
          <div className="shrink-0 rounded-xl border border-line bg-elevated/40 p-1" aria-label={tr('Reference diagram')}>
            <ChordDiagram voicing={reference} stringNames={stringNames} size={0.85} />
          </div>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" icon={<Check className="h-3.5 w-3.5" />} onClick={check} disabled={!hasInput || solved}>
          {tr('Check')}
        </Button>
        <Button size="sm" icon={<Volume2 className="h-3.5 w-3.5" />} onClick={strumCurrent} disabled={!hasInput}>
          {fretted ? tr('Strum it') : tr('Play together')}
        </Button>
        {!challenge && (
          <Button size="sm" variant="ghost" icon={showHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} onClick={() => setShowHint((h) => !h)}>
            {showHint ? tr('Hide hint') : tr('Show hint')}
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={reset}>
          {tr('Clear')}
        </Button>
      </div>
      <ExerciseInput surface={block.surface} instrument={instrument} range={block.range} frets={block.frets} onNote={onNote} highlights={highlights} marks={marks} noteLabels="none" />
      <div className="mt-3">
        {solved ? (
          <Feedback tone="success">
            {result?.message ?? tr('Correct!')}
            {checks > 1 ? tr(' ({checks} checks)', { checks }) : ''}
            {challenge ? (
              <>
                {' '}
                {trx('Time: {elapsed}.', { elapsed: <span className="font-mono">{sw.elapsed.toFixed(1)}s</span> })}
              </>
            ) : null}{' '}
            {tr('Strum it to hear your chord.')}
          </Feedback>
        ) : result ? (
          <Feedback tone="error">{challenge ? tr('Not quite — keep going.') : result.message}</Feedback>
        ) : null}
      </div>
    </BlockShell>
  );
}
