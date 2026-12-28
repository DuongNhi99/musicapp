import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleX, Info, Timer, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/display';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { practiceTracker } from '@/services/practice/practiceTracker';
import type { ExerciseRecord, LessonSession } from '@/services/storage/db';
import { useMiniPlayerFlag } from '@/features/backing-tracks/miniPlayerFlag';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';
import { InstrumentBankProvider } from '../audio/InstrumentBank';
import { playFeedback } from '../audio/feedbackSound';
import { BlockRenderer } from '../blocks/BlockRenderer';
import { RichText } from '../blocks/RichText';
import { PASS_MARK } from '../path/buildPath';
import type { ExerciseResult } from '../progressActions';
import { advance, answerQuestion, isFinished, sessionProgress, skipExercise, type ExerciseStep, type QuestionStep, type SessionStep } from '../session';
import { QuestionView } from './QuestionView';

export interface SessionPlayerProps {
  /** what is being played, for screen readers and the page heading */
  title: string;
  steps: SessionStep[];
  initial: LessonSession;
  /** where the close button leads */
  exitTo: string;
  /** exercises without hints, timed */
  challenge?: boolean;
  /** bring missed questions back at the end (off in tests) */
  repeatMissed?: boolean;
  /** stored results by exercise key, for "your best" */
  records?: Record<string, ExerciseRecord>;
  onAnswer?: (step: QuestionStep, correct: boolean) => void;
  onExercise?: (step: ExerciseStep, result: ExerciseResult) => void;
  /** after every step, with the new place in the queue */
  onAdvance?: (s: LessonSession) => void;
  onFinish: (s: LessonSession) => void;
  /** shown once every step is done */
  children: (s: LessonSession) => ReactNode;
}

/**
 * Full-screen, one step at a time: read or listen, play an exercise, answer a
 * question. The bar at the bottom always holds the one thing to do next.
 */
export function SessionPlayer({ title, steps, initial, exitTo, challenge, repeatMissed = true, records, onAnswer, onExercise, onAdvance, onFinish, children }: SessionPlayerProps) {
  usePracticeActivity('lesson');
  const byKey = useMemo(() => new Map(steps.map((s) => [s.key, s])), [steps]);
  const [session, setSession] = useState(initial);
  const [chosen, setChosen] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  /** right answers in a row; a miss only restarts the count */
  const [run, setRun] = useState(0);
  const stepStart = useRef(performance.now());
  const stepRef = useRef<HTMLDivElement>(null);
  const finished = isFinished(session);
  const step = finished ? undefined : byKey.get(session.queue[session.pos]);

  // a backing track would play over the lesson with no controls in sight
  useEffect(() => {
    if (useMiniPlayerFlag.getState().active) void import('@/features/backing-tracks/useBackingTrackPlayer').then((m) => m.useBackingTrackPlayer.getState().pause());
  }, []);

  // new step: start at the top, with focus on the content
  useEffect(() => {
    window.scrollTo({ top: 0 });
    stepRef.current?.focus({ preventScroll: true });
    stepStart.current = performance.now();
  }, [session.pos]);

  const goOn = (from: LessonSession) => {
    const next = advance(from, (performance.now() - stepStart.current) / 1000);
    setSession(next);
    setChosen(null);
    setChecked(false);
    setResult(null);
    if (isFinished(next)) {
      void playFeedback('done');
      onFinish(next);
    } else onAdvance?.(next);
  };

  const check = () => {
    if (step?.kind !== 'question' || chosen === null || checked) return;
    const correct = chosen === step.question.answer;
    // answering is practice, like playing a note
    practiceTracker.markActivity();
    void playFeedback(correct ? 'correct' : 'wrong');
    if (!(step.key in session.firstTry)) onAnswer?.(step, correct);
    setRun(correct ? run + 1 : 0);
    setSession(answerQuestion(session, step.key, correct, repeatMissed));
    setChecked(true);
  };

  const onExerciseRef = useRef(onExercise);
  onExerciseRef.current = onExercise;
  const onExerciseResult = useCallback(
    (r: ExerciseResult) => {
      if (step?.kind !== 'exercise') return;
      setResult(r.score);
      onExerciseRef.current?.(step, r);
    },
    [step],
  );

  const ready = step?.kind === 'learn' || (step?.kind === 'exercise' ? result !== null : checked || chosen !== null);
  const primary = () => {
    if (!step || !ready) return;
    if (step.kind === 'question' && !checked) check();
    else goOn(session);
  };

  useGlobalKeys(
    {
      onDown: (e) => {
        const control = (e.target as HTMLElement | null)?.closest?.('button, a, [role="button"], input, summary');
        if (e.key === 'Enter' && (!control || control.hasAttribute('data-answer'))) {
          e.preventDefault();
          primary();
        } else if (step?.kind === 'question' && !checked) {
          const i = Number(e.key) - 1;
          if (i >= 0 && i < step.question.options.length) setChosen(i);
        }
      },
    },
    !finished,
  );

  if (finished) return <>{children(session)}</>;
  if (!step) return null;

  const correct = step.kind === 'question' && checked && chosen === step.question.answer;
  const passed = result !== null && result >= PASS_MARK;
  const tone = step.kind === 'question' ? (checked ? (correct ? 'green' : 'red') : null) : result !== null ? (passed ? 'green' : 'amber') : null;

  return (
    <InstrumentBankProvider>
      <header className="sticky top-0 z-30 bg-bg pt-safe">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center gap-3 px-4 short:h-12">
          <Link to={exitTo} aria-label={tr('Leave the lesson')} title={tr('Leave the lesson')} className="-ml-2 grid h-tap-md w-tap-md shrink-0 place-items-center rounded-xl text-muted hover:bg-elevated hover:text-fg">
            <X className="h-6 w-6" />
          </Link>
          <ProgressBar value={sessionProgress(session)} tone="green" size="lg" label={tr('Lesson progress')} />
          {challenge && (
            <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-amber">
              <Timer className="h-4 w-4" aria-hidden /> {tr('Challenge')}
            </span>
          )}
        </div>
      </header>

      <div key={session.pos} ref={stepRef} tabIndex={-1} className="mx-auto flex w-full max-w-3xl flex-1 animate-slide-up flex-col justify-center gap-5 px-4 py-4 focus:outline-none sm:py-8">
        <h1 className="sr-only">{title}</h1>
        {step.kind === 'learn' && step.blocks.map((b, i) => <BlockRenderer key={i} block={b} />)}
        {step.kind === 'exercise' && <BlockRenderer block={step.block} challenge={challenge} record={records?.[step.exerciseKey]} onExerciseResult={onExerciseResult} />}
        {step.kind === 'question' && <QuestionView question={step.question} chosen={chosen} checked={checked} repeated={session.queue.indexOf(step.key) < session.pos} onChoose={setChosen} />}
      </div>

      <footer className={cn('sticky bottom-0 z-30 border-t-2 pb-safe', tone === 'green' ? 'border-green/40' : tone === 'red' ? 'border-red/40' : tone === 'amber' ? 'border-amber/40' : 'border-line', 'bg-surface')}>
        <div className={cn(tone === 'green' ? 'bg-green-soft' : tone === 'red' ? 'bg-red-soft' : tone === 'amber' && 'bg-amber-soft')}>
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-4 py-3 sm:min-h-24 sm:flex-row sm:items-center sm:justify-between sm:py-4 short:min-h-0 short:flex-row short:items-center short:py-2">
            <div role="status" className="min-w-0 flex-1">
              {step.kind === 'question' && checked && (
                <Verdict tone={correct ? 'green' : 'red'} title={!correct ? tr('Not quite') : run >= 3 ? tr('{n} in a row!', { n: run }) : tr('Correct!')}>
                  <RichText text={step.question.explanation} />
                </Verdict>
              )}
              {result !== null && (
                <Verdict tone={passed ? 'green' : 'amber'} title={passed ? tr('Well played — {score}%', { score: Math.round(result * 100) }) : tr('You got {score}%', { score: Math.round(result * 100) })}>
                  {passed ? tr('Result saved.') : tr('Result saved. {pass}% counts as passed: try again now, or meet it later in a review.', { pass: PASS_MARK * 100 })}
                </Verdict>
              )}
            </div>
            <div className="flex flex-wrap gap-3 sm:shrink-0 sm:flex-nowrap">
              {step.kind === 'exercise' && result === null && (
                <Button size="lg" variant="ghost" onClick={() => goOn(skipExercise(session, step.key))} className="flex-1 sm:flex-none">
                  {tr("Can't play now")}
                </Button>
              )}
              <Button size="lg" variant={tone === 'green' ? 'success' : 'primary'} disabled={!ready} onClick={primary} className="chunky flex-1 sm:min-w-40 sm:flex-none">
                {step.kind === 'question' && !checked ? tr('Check') : tr('Continue')}
              </Button>
            </div>
          </div>
        </div>
      </footer>
    </InstrumentBankProvider>
  );
}

function Verdict({ tone, title, children }: { tone: 'green' | 'red' | 'amber'; title: string; children: ReactNode }) {
  const Icon = tone === 'green' ? CircleCheck : tone === 'red' ? CircleX : Info;
  return (
    <div className="flex animate-slide-up items-start gap-3">
      <Icon className={cn('mt-0.5 h-6 w-6 shrink-0', tone === 'green' ? 'text-green' : tone === 'red' ? 'text-red' : 'text-amber')} aria-hidden />
      <div className="min-w-0">
        <p className={cn('font-extrabold', tone === 'green' ? 'text-green' : tone === 'red' ? 'text-red' : 'text-amber')}>{title}</p>
        <p className="text-sm text-fg">{children}</p>
      </div>
    </div>
  );
}
