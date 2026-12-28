import { useMemo, useRef, useState } from 'react';
import { Ear, Eye, EyeOff, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import type { FretMark } from '@/components/music/Fretboard';
import { posKey } from '@/components/music/Fretboard';
import { midiToName, pretty } from '@/utils/music/notes';
import { useSettings } from '@/stores/settingsStore';
import type { ListenRepeatBlock } from '@/data/courses';
import { SURFACE_TUNING } from '@/data/courses/shapes';
import { useBankInstrument } from '../../audio/InstrumentBank';
import { useSequencePlayer } from '../../audio/useSequencePlayer';
import { BlockShell } from '../BlockShell';
import { ExerciseInput, type NoteInput } from './ExerciseInput';
import { Feedback, LoadBadge, ProgressDots, StopwatchBadge, useStopwatch } from './ExerciseBits';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

interface RunState {
  heard: boolean;
  matched: number;
  attempts: number;
  failed: { at: number; played: number } | null;
  done: boolean;
}

const INITIAL: RunState = { heard: false, matched: 0, attempts: 0, failed: null, done: false };

/**
 * Listen & Repeat: the app plays a phrase; the learner plays it back. Each
 * note is compared (exact pitch) with the phrase in order — a wrong note ends
 * the attempt and the next note starts a new one from the beginning.
 */
export function ListenRepeatView({ block, challenge = false, onResult }: { block: ListenRepeatBlock; challenge?: boolean; onResult?: (r: { score: number; seconds?: number }) => void }) {
  const { instrument, loadState } = useBankInstrument(block.preset);
  const player = useSequencePlayer();
  const preferFlats = useSettings((s) => s.preferFlats);
  const [run, setRun] = useState<RunState>(INITIAL);
  const runRef = useRef(run);
  runRef.current = run;
  const [showHint, setShowHint] = useState(false);
  const sw = useStopwatch();
  const phrase = block.phrase;
  const name = (m: number) => pretty(midiToName(m, preferFlats));

  const events = useMemo(() => phrase.map((m, i) => ({ beat: i, beats: 0.9, midi: [m] })), [phrase]);

  const listen = () => {
    if (!instrument) return;
    void player.play({ instrument, events, bpm: block.bpm });
    setRun((r) => ({ ...r, heard: true }));
    if (challenge) sw.ensureStarted();
  };

  const onNote = ({ midi }: NoteInput) => {
    const r = runRef.current;
    if (!r.heard || r.done || player.playing) return;
    let { matched, attempts } = r;
    if (r.failed) matched = 0;
    if (matched === 0) attempts += 1;
    if (midi === phrase[matched]) {
      matched += 1;
      const done = matched === phrase.length;
      if (done) {
        sw.stop();
        onResult?.({ score: 1 / Math.max(1, attempts), seconds: sw.elapsed });
      }
      setRun({ heard: true, matched, attempts, failed: null, done });
    } else {
      setRun({ heard: true, matched: 0, attempts, failed: { at: matched, played: midi }, done: false });
    }
  };

  const reset = () => {
    player.stop();
    setRun(INITIAL);
    setShowHint(false);
    sw.reset();
  };

  // hint: reveal the phrase on the instrument (not available in Challenge)
  const hintOn = showHint && !challenge;
  const highlights = useMemo(() => {
    if (!hintOn || block.surface !== 'piano') return undefined;
    const m = new Map<number, KeyTone>();
    phrase.forEach((n) => m.set(n, 'blue'));
    return m;
  }, [hintOn, block.surface, phrase]);
  const marks = useMemo(() => {
    if (!hintOn || block.surface === 'piano') return undefined;
    const tuning = SURFACE_TUNING[block.surface];
    const m = new Map<string, FretMark>();
    phrase.forEach((n) => {
      // lowest-fret position for each note
      for (let s = tuning.length - 1; s >= 0; s--) {
        const f = n - tuning[s];
        if (f >= 0 && f <= (block.frets ?? 5)) {
          m.set(posKey(s, f), { tone: 'blue' });
          break;
        }
      }
    });
    return m;
  }, [hintOn, block.surface, block.frets, phrase]);

  const status = (() => {
    if (run.done)
      return (
        <Feedback tone="success">
          {tr('Matched all {count} notes {value}', { count: phrase.length, value: run.attempts <= 1 ? tr('on the first try') : tr('after {attempts} attempts', { attempts: run.attempts }) })}
          {challenge ? <> {trx('in {elapsed}', { elapsed: <span className="font-mono">{sw.elapsed.toFixed(1)}s</span> })}</> : null}.
        </Feedback>
      );
    if (run.failed)
      return (
        <Feedback tone="error">
          {trx('Note {at}: you played {name}', { at: run.failed.at + 1, name: <strong>{name(run.failed.played)}</strong> })}
          {challenge ? '' : <>{trx(', the phrase has {name}', { name: <strong>{name(phrase[run.failed.at])}</strong> })}</>}{tr('. Listen again, or start the phrase from the first note.')}
        </Feedback>
      );
    if (!run.heard) return <Feedback tone="info">{tr('Press Listen, then play the phrase back on the {value}.', { value: block.surface === 'piano' ? tr('keyboard') : tr('fretboard') })}</Feedback>;
    return <Feedback tone="info">{tr('Your turn — play {count} notes. {value}', { count: phrase.length, value: run.matched > 0 ? tr('{matched} correct so far.', { matched: run.matched }) : '' })}</Feedback>;
  })();

  return (
    <BlockShell
      kicker={challenge ? tr('Challenge · Listen & Repeat') : tr('Listen & Repeat')}
      title={block.title}
      icon={<Ear className="h-4 w-4" />}
      actions={
        <>
          <LoadBadge state={loadState} />
          {challenge && <StopwatchBadge seconds={sw.elapsed} running={sw.running} />}
        </>
      }
    >
      {block.instructions && !challenge && <p className="mb-3 text-sm text-muted">{block.instructions}</p>}
      {challenge && <p className="mb-3 text-sm text-muted">{tr('No hints. The clock starts when you first listen and stops when the phrase is right.')}</p>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!instrument || player.playing} icon={<Play className="h-4 w-4" />} onClick={listen}>
          {run.heard ? tr('Listen again') : tr('Listen')}
        </Button>
        {!challenge && (
          <Button variant="ghost" size="sm" icon={showHint ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onClick={() => setShowHint((h) => !h)}>
            {showHint ? tr('Hide notes') : tr('Show notes')}
          </Button>
        )}
        <Button variant="ghost" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>
          {tr('Reset')}
        </Button>
        <div className="ml-auto">
          <ProgressDots total={phrase.length} done={run.matched} current={run.heard && !run.done ? run.matched : undefined} failedAt={run.failed?.at ?? null} />
        </div>
      </div>
      {hintOn && (
        <p className="mb-2 font-mono text-xs text-blue">
          {phrase.map(name).join(' · ')}
        </p>
      )}
      <ExerciseInput surface={block.surface} instrument={instrument} range={block.range} frets={block.frets} onNote={onNote} highlights={highlights} marks={marks} noteLabels={hintOn ? 'marked' : 'none'} />
      <div className="mt-3">{status}</div>
    </BlockShell>
  );
}
