import { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Delete, Ear, Play, RotateCcw, Volume2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Segmented, Toggle } from '@/components/ui/controls';
import { Badge, Kbd, PageHeader } from '@/components/ui/display';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { toast } from '@/components/feedback/toast';
import { useInstrument } from '@/hooks/useInstrument';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { midiToName, pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import {
  checkDictation,
  DICTATION_RANGE,
  DIFFICULTIES,
  makeQuestion,
  MODES,
  questionSignature,
  sessionModeKey,
  type Difficulty,
  type EarMode,
  type EarQuestion,
  type IntervalDirection,
} from './questions';
import { RhythmGlyph } from './RhythmGlyph';
import { SessionHistory, SessionStatsPanel } from './SessionSidebar';
import { useEarPlayer } from './useEarPlayer';
import { useEarSession } from './useEarSession';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** Answer shortcuts: 1–9, then 0, -, = for options 10–12. */
const ANSWER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export default function EarTrainingPage() {
  const [mode, setMode] = useState<EarMode>('interval');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [direction, setDirection] = useState<IntervalDirection>('ascending');
  const [reference, setReference] = useState(true);

  const [question, setQuestion] = useState<EarQuestion | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [entered, setEntered] = useState<number[]>([]);
  const [results, setResults] = useState<boolean[] | null>(null);
  const lastSig = useRef('');

  const { instrument, loadState } = useInstrument('grand-piano');
  const player = useEarPlayer(instrument);
  const opts = useMemo(() => ({ direction, reference }), [direction, reference]);
  const modeKey = sessionModeKey(mode, opts);
  const session = useEarSession(modeKey, difficulty);

  const resetQuestion = () => {
    setQuestion(null);
    setChosen(null);
    setEntered([]);
    setResults(null);
  };

  const changeMode = (m: EarMode) => {
    if (m === mode) return;
    setMode(m);
    resetQuestion();
  };
  const changeDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    resetQuestion();
  };

  const next = useCallback(() => {
    let q = makeQuestion(mode, difficulty, opts);
    for (let i = 0; i < 4 && questionSignature(q) === lastSig.current; i++) q = makeQuestion(mode, difficulty, opts);
    lastSig.current = questionSignature(q);
    setQuestion(q);
    setChosen(null);
    setEntered([]);
    setResults(null);
    void player.play(q.playback);
  }, [mode, difficulty, opts, player]);

  const replay = useCallback(() => {
    if (question) void player.play(question.playback);
    else next();
  }, [question, player, next]);

  const answered = question ? (question.kind === 'choice' ? chosen !== null : results !== null) : false;

  const answer = useCallback(
    (i: number) => {
      if (!question || question.kind !== 'choice' || chosen !== null || i >= question.options.length) return;
      setChosen(i);
      const ok = i === question.answer;
      session.record(ok);
      // reveal: play the correct answer so the ear can compare
      if (!ok) void player.play(question.playback);
    },
    [question, chosen, session, player],
  );

  const submitDictation = useCallback(
    (notes: number[]) => {
      if (!question || question.kind !== 'dictation') return;
      const res = checkDictation(question.target, notes);
      setResults(res);
      const ok = res.every(Boolean);
      session.record(ok);
      if (!ok) void player.play(question.playback);
    },
    [question, session, player],
  );

  // Dictation input: tapping a key plays it and appends it to the answer.
  const questionRef = useRef(question);
  questionRef.current = question;
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const enteredRef = useRef(entered);
  enteredRef.current = entered;
  const submitRef = useRef(submitDictation);
  submitRef.current = submitDictation;

  const onKeyNoteOn = useCallback(
    (midi: number, velocity: number) => {
      player.noteOn(midi, velocity);
      const q = questionRef.current;
      if (!q || q.kind !== 'dictation' || resultsRef.current) return;
      const cur = enteredRef.current;
      if (cur.length >= q.target.length) return;
      const nextNotes = [...cur, midi];
      enteredRef.current = nextNotes;
      setEntered(nextNotes);
      if (nextNotes.length === q.target.length) submitRef.current(nextNotes);
    },
    [player],
  );

  const undo = () => {
    if (results) return;
    setEntered((e) => e.slice(0, -1));
  };

  const endSession = async () => {
    const s = await session.endSession();
    if (s) toast.success(tr('Session saved'), tr('{correct}/{total} correct · best streak {bestStreak}', { correct: s.correct, total: s.total, bestStreak: s.bestStreak }));
    resetQuestion();
  };

  useGlobalKeys({
    onDown: (e) => {
      const target = e.target as HTMLElement | null;
      const onControl = !!target?.closest('button, [role="button"], a');
      if ((e.key === 'Enter' || e.key === ' ') && onControl) return; // let the focused control handle it
      const k = e.key.toLowerCase();
      if (k === 'r' || e.key === ' ') {
        e.preventDefault();
        if (!player.playing) replay();
        return;
      }
      if (k === 'n' || e.key === 'Enter') {
        if (!question || answered) {
          e.preventDefault();
          next();
        }
        return;
      }
      if (e.key === 'Backspace' && question?.kind === 'dictation') {
        undo();
        return;
      }
      const idx = ANSWER_KEYS.indexOf(e.key);
      if (idx >= 0 && question?.kind === 'choice') answer(idx);
    },
  });

  const loadBadge =
    loadState === 'loading' ? (
      <Badge tone="amber">{tr('Loading piano samples…')}</Badge>
    ) : loadState === 'fallback' ? (
      <Badge tone="amber">{tr('Piano samples unavailable · synth fallback')}</Badge>
    ) : loadState === 'error' ? (
      <Badge tone="red">{tr('Audio instrument failed to load')}</Badge>
    ) : (
      <Badge tone="green">{tr('Piano ready')}</Badge>
    );

  return (
    <div>
      <PageHeader title={tr('Ear Training')} subtitle={tr('Train your ears with real audio — every question is played on the piano.')} icon={<Ear className="h-5 w-5" />} actions={loadBadge} />

      {/* mode picker */}
      <div role="radiogroup" aria-label={tr('Exercise')} className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {MODES.map((m) => {
          const active = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => changeMode(m.id)}
              className={cn('rounded-xl border p-3 text-left transition-colors', active ? 'border-amber/60 bg-amber-soft' : 'border-line bg-surface hover:bg-elevated')}
            >
              <span className={cn('block text-sm font-bold', active ? 'text-amber' : 'text-fg')}>{m.name}</span>
              <span className="block text-xs text-muted">{m.description}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented label={tr('Difficulty')} value={difficulty} options={DIFFICULTIES.map((d) => ({ value: d.id, label: d.name }))} onChange={changeDifficulty} />
        {mode === 'interval' && (
          <Segmented
            label={tr('Interval direction')}
            value={direction}
            options={[
              { value: 'ascending', label: tr('Ascending') },
              { value: 'descending', label: tr('Descending') },
              { value: 'harmonic', label: tr('Harmonic') },
            ]}
            onChange={(d) => {
              setDirection(d);
              resetQuestion();
            }}
          />
        )}
        {mode === 'note' && (
          <Toggle
            className="min-w-[220px] rounded-xl border border-line bg-surface px-3 py-1.5"
            label={tr('Play C4 reference')}
            description={reference ? tr('Relative pitch') : tr('Absolute pitch (no reference)')}
            checked={reference}
            onChange={(v) => {
              setReference(v);
              resetQuestion();
            }}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0 p-4 sm:p-5">
          {!question ? (
            <div className="flex flex-col items-center py-8 text-center">
              <div className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-amber-soft text-amber">
                <Ear className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-bold">{MODES.find((m) => m.id === mode)?.name}</h2>
              <p className="mt-1 max-w-sm text-sm text-muted">{intro(mode, difficulty)}</p>
              <Button variant="primary" size="lg" className="mt-5" icon={<Play className="h-5 w-5" />} onClick={next} disabled={!instrument}>
                {tr('Start')}
              </Button>
              <p className="mt-3 hidden text-xs text-subtle desk:block">
                {trx('Shortcuts: {k1}–{k9} answer · {R} replay · {N} next', { k1: <Kbd>1</Kbd>, k9: <Kbd>9</Kbd>, R: <Kbd>R</Kbd>, N: <Kbd>N</Kbd> })}
              </p>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 flex-1 text-sm font-semibold text-fg">{question.prompt}</p>
                <Button variant="blue" icon={<RotateCcw className="h-4 w-4" />} onClick={replay} disabled={player.playing || !instrument} title={tr('Replay (R)')}>
                  {player.playing ? tr('Playing…') : tr('Replay')}
                </Button>
              </div>
              {question.kind === 'dictation' && question.hint && <p className="mt-1 text-xs text-muted">{question.hint}</p>}

              {question.kind === 'choice' && question.mode === 'rhythm' && (
                <div className="mt-3 flex items-center gap-1.5" aria-hidden>
                  {Array.from({ length: 8 }, (_, i) => (
                    <span key={i} className={cn('h-2 flex-1 rounded-full', player.beat === i ? (i < 4 ? 'bg-blue' : 'bg-amber') : i < 4 ? 'bg-blue-soft' : 'bg-elevated-2')} />
                  ))}
                  <span className="ml-1 shrink-0 text-3xs font-semibold text-subtle">{tr('count-in · bar')}</span>
                </div>
              )}

              {question.kind === 'choice' ? (
                <div className={cn('mt-4 grid gap-2', question.mode === 'rhythm' ? 'grid-cols-1 sm:grid-cols-2' : question.options.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4')}>
                  {question.options.map((o, i) => {
                    const isAnswer = i === question.answer;
                    const isChosen = i === chosen;
                    const state = chosen === null ? 'idle' : isAnswer ? 'correct' : isChosen ? 'wrong' : 'other';
                    return (
                      <div key={o.id} className="relative">
                        <button
                          type="button"
                          onClick={() => answer(i)}
                          disabled={chosen !== null}
                          aria-label={`${o.label}${ANSWER_KEYS[i] ? tr(' (key {hint})', { hint: ANSWER_KEYS[i] }) : ''}`}
                          className={cn(
                            'flex min-h-12 w-full min-w-0 flex-col items-start justify-center gap-1 rounded-xl border p-3 text-left transition-colors disabled:cursor-default',
                            state === 'idle' && 'border-line bg-elevated hover:border-line-strong hover:bg-elevated-2',
                            state === 'correct' && 'border-green/50 bg-green-soft',
                            state === 'wrong' && 'border-red/50 bg-red-soft',
                            state === 'other' && 'border-line bg-elevated opacity-60',
                          )}
                        >
                          <span className="flex w-full items-center gap-2">
                            {ANSWER_KEYS[i] && <Kbd>{ANSWER_KEYS[i]}</Kbd>}
                            <span className="min-w-0 flex-1 text-sm font-bold sm:truncate">{o.label}</span>
                            {state === 'correct' && <Check className="h-4 w-4 shrink-0 text-green" aria-label={tr('Correct answer')} />}
                            {state === 'wrong' && <X className="h-4 w-4 shrink-0 text-red" aria-label={tr('Your answer')} />}
                          </span>
                          {o.sub && <span className="font-mono text-2xs text-muted">{o.sub}</span>}
                          {o.rhythm && <RhythmGlyph pattern={o.rhythm} className="mt-1" />}
                        </button>
                        {chosen !== null && (
                          <button
                            type="button"
                            onClick={() => void player.play(o.playback)}
                            disabled={player.playing}
                            className="absolute right-1 top-1 grid h-tap-xs w-tap-xs place-items-center rounded-lg bg-surface/80 text-muted hover:text-fg disabled:opacity-40"
                            aria-label={tr('Hear {label}', { label: o.label })}
                            title={tr('Hear {label}', { label: o.label })}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <DictationInput
                  target={question.target}
                  entered={entered}
                  results={results}
                  onNoteOn={onKeyNoteOn}
                  onNoteOff={player.noteOff}
                  onUndo={undo}
                  onClear={() => !results && setEntered([])}
                />
              )}

              {answered && (
                <Feedback correct={question.kind === 'choice' ? chosen === question.answer : !!results?.every(Boolean)} reveal={question.reveal} onHear={() => void player.play(question.playback)} onNext={next} playing={player.playing} />
              )}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <SessionStatsPanel stats={session.stats} onEnd={() => void endSession()} />
          <SessionHistory />
        </div>
      </div>
    </div>
  );
}

function intro(mode: EarMode, d: Difficulty): string {
  switch (mode) {
    case 'note':
      return d === 'easy' ? tr('Identify white-key notes (C D E F G A B) around middle C.') : d === 'medium' ? tr('Identify any of the 12 notes around middle C.') : tr('Identify any of the 12 notes across three octaves.');
    case 'interval':
      return d === 'easy' ? tr('Major 2nd, major 3rd, perfect 4th, perfect 5th and octave.') : d === 'medium' ? tr('Nine common intervals including minor 2nds, 3rds and 6ths.') : tr('All twelve simple intervals, including the tritone and 7ths.');
    case 'chord':
      return d === 'easy' ? tr('Major or minor triads.') : d === 'medium' ? tr('Major, minor, diminished and augmented triads.') : tr('Triads plus maj7, dominant 7, m7, half-diminished and diminished 7th chords.');
    case 'majmin':
      return d === 'easy' ? tr('Root-position triads, block then arpeggiated.') : d === 'medium' ? tr('Block triads in any inversion.') : tr('Short block chords in any inversion or five-note scale fragments, wider range.');
    case 'rhythm':
      return d === 'easy' ? tr('Quarter notes, half notes and rests — choose from 3 rhythms.') : d === 'medium' ? tr('Adds eighth notes — choose from 4 rhythms.') : tr('Dotted rhythms, syncopation and eighth rests — choose from 4 rhythms.');
    case 'dictation':
      return d === 'easy' ? tr('Three-note melodies in C major starting on C. Play them back on the keyboard.') : d === 'medium' ? tr('Four-note melodies in C major starting on C.') : tr('Five-note chromatic melodies after a C reference.');
  }
}

function Feedback({ correct, reveal, onHear, onNext, playing }: { correct: boolean; reveal: string; onHear: () => void; onNext: () => void; playing: boolean }) {
  return (
    <div role="status" aria-live="polite" className={cn('mt-4 flex flex-wrap items-center gap-3 rounded-xl border p-3', correct ? 'border-green/40 bg-green-soft' : 'border-red/40 bg-red-soft')}>
      <div className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full', correct ? 'bg-green text-on-green' : 'bg-red text-white')}>{correct ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{correct ? tr('Correct!') : tr('Not quite — listen to the answer')}</p>
        <p className="text-sm text-muted">{reveal}</p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" icon={<Volume2 className="h-4 w-4" />} onClick={onHear} disabled={playing}>
          {tr('Hear it')}
        </Button>
        <Button size="sm" variant="primary" icon={<ArrowRight className="h-4 w-4" />} onClick={onNext}>
          {tr('Next')}
        </Button>
      </div>
    </div>
  );
}

function DictationInput({
  target,
  entered,
  results,
  onNoteOn,
  onNoteOff,
  onUndo,
  onClear,
}: {
  target: number[];
  entered: number[];
  results: boolean[] | null;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onUndo: () => void;
  onClear: () => void;
}) {
  const highlights = useMemo(() => {
    const m = new Map<number, KeyTone>();
    if (results) target.forEach((t) => m.set(t, 'green'));
    else if (entered.length) m.set(entered[entered.length - 1], 'blue');
    return m;
  }, [results, target, entered]);

  return (
    <div className="mt-4">
      <div className="mb-3 flex flex-wrap items-center gap-2" aria-label={tr('Your answer')}>
        {target.map((t, i) => {
          const val = entered[i];
          const res = results?.[i];
          return (
            <div
              key={i}
              className={cn(
                'flex h-12 w-14 flex-col items-center justify-center rounded-xl border font-mono text-sm font-bold',
                results ? (res ? 'border-green/50 bg-green-soft text-green' : 'border-red/50 bg-red-soft text-red') : val !== undefined ? 'border-line-strong bg-elevated text-fg' : 'border-dashed border-line-strong text-subtle',
              )}
            >
              <span>{val !== undefined ? pretty(midiToName(val)) : i + 1}</span>
              {results && !res && <span className="text-3xs font-semibold text-muted">{pretty(midiToName(t))}</span>}
            </div>
          );
        })}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" icon={<Delete className="h-4 w-4" />} onClick={onUndo} disabled={!!results || entered.length === 0}>
            {tr('Undo')}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear} disabled={!!results || entered.length === 0}>
            {tr('Clear')}
          </Button>
        </div>
      </div>
      <PianoKeyboard startMidi={DICTATION_RANGE[0]} endMidi={DICTATION_RANGE[1]} labels="all" highlights={highlights} onNoteOn={onNoteOn} onNoteOff={onNoteOff} height={170} minWhiteWidth={34} showMinimap={false} ariaLabel={tr('Answer keyboard, C4 to C5')} />
      <p className="mt-2 text-xs text-subtle">{results ? tr('Green keys show the melody.') : tr('Play {count} notes in order — your answer is checked automatically after the last note.', { count: target.length })}</p>
    </div>
  );
}
