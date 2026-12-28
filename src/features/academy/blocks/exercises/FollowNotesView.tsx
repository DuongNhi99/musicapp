import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Target } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { posKey, type FretMark } from '@/components/music/Fretboard';
import { cn } from '@/utils/cn';
import { midiToName, pretty } from '@/utils/music/notes';
import { useScrollRow } from '@/hooks/useScrollRow';
import { useSettings } from '@/stores/settingsStore';
import type { FollowNotesBlock } from '@/data/courses';
import { SURFACE_TUNING } from '@/data/courses/shapes';
import { useBankInstrument } from '../../audio/InstrumentBank';
import { useSequencePlayer } from '../../audio/useSequencePlayer';
import { BlockShell } from '../BlockShell';
import { ExerciseInput, type NoteInput } from './ExerciseInput';
import { Feedback, LoadBadge, ProgressDots, StopwatchBadge, useStopwatch } from './ExerciseBits';
import { tr, trn } from '@/i18n';
import { trx } from '@/i18n/rich';

/**
 * Follow Notes: the next target is highlighted; playing it (exact pitch, any
 * string/fret that produces it) advances. Wrong notes are counted as misses.
 * Challenge mode hides the highlight and shows only the note name, timed.
 */
export function FollowNotesView({ block, challenge = false, onResult }: { block: FollowNotesBlock; challenge?: boolean; onResult?: (r: { score: number; seconds?: number }) => void }) {
  const { instrument, loadState } = useBankInstrument(block.preset);
  const player = useSequencePlayer();
  const preferFlats = useSettings((s) => s.preferFlats);
  const [index, setIndex] = useState(0);
  const [misses, setMisses] = useState(0);
  const [flash, setFlash] = useState<{ midi: number; ok: boolean; key?: string } | null>(null);
  const stateRef = useRef({ index, misses });
  stateRef.current = { index, misses };
  const sw = useStopwatch();
  const notesRow = useScrollRow(index);
  const targets = block.targets;
  const done = index >= targets.length;
  const target = targets[Math.min(index, targets.length - 1)];
  // with no highlight in Challenge, include the octave so the target is unambiguous
  const name = (m: number) => pretty(midiToName(m, preferFlats, challenge));

  // clear the hit/miss flash shortly after (visual only)
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 260);
    return () => window.clearTimeout(id);
  }, [flash]);

  const onNote = ({ midi, string, fret }: NoteInput) => {
    const { index: i } = stateRef.current;
    if (i >= targets.length || player.playing) return;
    sw.ensureStarted();
    const key = string !== undefined && fret !== undefined ? posKey(string, fret) : undefined;
    if (midi === targets[i].midi) {
      setFlash({ midi, ok: true, key });
      setIndex(i + 1);
      if (i + 1 >= targets.length) {
        sw.stop();
        onResult?.({ score: targets.length / (targets.length + misses), seconds: sw.elapsed });
      }
    } else {
      setFlash({ midi, ok: false, key });
      setMisses((m) => m + 1);
    }
  };

  const reset = () => {
    setIndex(0);
    setMisses(0);
    setFlash(null);
    sw.reset();
  };

  const demo = () => instrument && void player.play({ instrument, bpm: 96, events: targets.map((t, i) => ({ beat: i, beats: 0.9, midi: [t.midi] })) });
  const demoIndex = player.position !== null && player.position >= 0 ? Math.floor(player.position) : null;

  const highlights = useMemo(() => {
    if (block.surface !== 'piano') return undefined;
    const m = new Map<number, KeyTone>();
    if (demoIndex !== null && targets[demoIndex]) m.set(targets[demoIndex].midi, 'blue');
    else if (!done && !challenge) m.set(target.midi, 'blue');
    if (flash) m.set(flash.midi, flash.ok ? 'green' : 'red');
    return m;
  }, [block.surface, demoIndex, targets, done, challenge, target, flash]);

  const marks = useMemo(() => {
    if (block.surface === 'piano') return undefined;
    const m = new Map<string, FretMark>();
    const tuning = SURFACE_TUNING[block.surface];
    const place = (t: (typeof targets)[number], tone: FretMark['tone']) => {
      if (t.string !== undefined && t.fret !== undefined) m.set(posKey(t.string, t.fret), { tone, label: t.label });
      else
        for (let s = tuning.length - 1; s >= 0; s--) {
          const f = t.midi - tuning[s];
          if (f >= 0 && f <= (block.frets ?? 5)) {
            m.set(posKey(s, f), { tone, label: t.label });
            break;
          }
        }
    };
    if (demoIndex !== null && targets[demoIndex]) place(targets[demoIndex], 'blue');
    else if (!done && !challenge) place(target, 'blue');
    if (flash?.key) m.set(flash.key, { tone: flash.ok ? 'green' : 'muted', label: flash.ok ? '✓' : '✗' });
    return m;
  }, [block.surface, block.frets, demoIndex, targets, done, challenge, target, flash]);

  const accuracy = targets.length / (targets.length + misses);

  return (
    <BlockShell
      kicker={challenge ? tr('Challenge · Follow Notes') : tr('Follow Notes')}
      title={block.title}
      icon={<Target className="h-4 w-4" />}
      actions={
        <>
          <LoadBadge state={loadState} />
          {challenge && <StopwatchBadge seconds={sw.elapsed} running={sw.running} />}
        </>
      }
    >
      {block.instructions && !challenge && <p className="mb-3 text-sm text-muted">{block.instructions}</p>}
      {challenge && <p className="mb-3 text-sm text-muted">{tr('No highlighted keys — read the note name and find it yourself. The clock starts with your first note.')}</p>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!challenge && (
          <Button size="sm" disabled={!instrument} icon={<Play className="h-3.5 w-3.5" />} onClick={() => (player.playing ? player.stop() : demo())}>
            {player.playing ? tr('Stop demo') : tr('Hear it')}
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={reset}>
          {tr('Restart')}
        </Button>
        <div className="ml-auto">
          <ProgressDots total={targets.length} done={index} current={done ? undefined : index} />
        </div>
      </div>

      {/* upcoming notes strip */}
      <div ref={notesRow} className="scroll-row mb-3">
        <ol className="flex w-max gap-1.5" aria-label={tr('Notes to play')}>
          {targets.map((t, i) => {
            const isCur = i === index && !done;
            const past = i < index;
            const hidden = challenge && i > index;
            return (
              <li
                key={i}
                aria-current={isCur ? 'step' : undefined}
                className={cn(
                  'flex min-w-10 flex-col items-center rounded-lg border px-2 py-1',
                  isCur ? 'border-blue bg-blue-soft' : past ? 'border-green/30 bg-green-soft' : 'border-line bg-elevated/50',
                )}
              >
                <span className={cn('font-mono text-sm font-bold', isCur ? 'text-blue' : past ? 'text-green' : 'text-fg')}>{hidden ? '?' : name(t.midi)}</span>
                {t.label && !challenge && <span className="whitespace-nowrap text-3xs font-semibold text-subtle">{/^\d$/.test(t.label) ? tr('fing. {label}', { label: t.label }) : t.label}</span>}
              </li>
            );
          })}
        </ol>
      </div>

      <ExerciseInput
        surface={block.surface}
        instrument={instrument}
        range={block.range}
        frets={block.frets}
        onNote={onNote}
        highlights={highlights}
        marks={marks}
        focusMidi={block.surface === 'piano' && !done && !challenge ? target.midi : undefined}
      />
      <div className="mt-3">
        {done ? (
          <Feedback tone="success">
            {trx('Done! {count} notes with {misses} — accuracy {accuracy}', { count: targets.length, misses: trn('{n} miss', '{n} misses', misses), accuracy: <span className="font-mono">{Math.round(accuracy * 100)}%</span> })}
            {sw.elapsed > 0 ? (
              <>
                {' '}
                {trx('in {elapsed}', { elapsed: <span className="font-mono">{sw.elapsed.toFixed(1)}s</span> })}
              </>
            ) : null}
            .
          </Feedback>
        ) : flash && !flash.ok ? (
          <Feedback tone="error">
            {tr('That was {name} — {value}', { name: name(flash.midi), value: challenge ? tr('try again.') : tr('look for {name}.', { name: name(target.midi) }) })}
          </Feedback>
        ) : (
          <Feedback tone="info">
            {trx('Next: {name} ({index} of {count}){value}', { name: <strong>{name(target.midi)}</strong>, index: index + 1, count: targets.length, value: misses ? trn(' · {n} miss', ' · {n} misses', misses) : '' })}
          </Feedback>
        )}
      </div>
    </BlockShell>
  );
}
