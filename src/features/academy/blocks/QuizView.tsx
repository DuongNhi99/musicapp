import { useState } from 'react';
import { CircleCheck, CircleX, ListChecks, RotateCcw, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, ProgressBar } from '@/components/ui/display';
import { cn } from '@/utils/cn';
import type { QuizBlock } from '@/data/courses';
import { useBankInstrument } from '../audio/InstrumentBank';
import { playNow } from '../audio/useSequencePlayer';
import { BlockShell } from './BlockShell';
import { RichText } from './RichText';
import { StaffView } from './StaffView';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export interface QuizResult {
  correct: number;
  total: number;
  score: number;
  passed: boolean;
}

/**
 * Multiple-choice assessment. Answers are revealed with explanations after
 * submitting; the score is reported to the lesson page, which saves it.
 */
export function QuizView({ block, onResult, bestScore }: { block: QuizBlock; onResult?: (r: QuizResult) => void; bestScore?: number }) {
  const { instrument } = useBankInstrument('grand-piano', block.questions.some((q) => !!q.listen));
  const [answers, setAnswers] = useState<(number | null)[]>(() => block.questions.map(() => null));
  const [submitted, setSubmitted] = useState<QuizResult | null>(null);
  const passMark = block.passMark ?? 0.7;
  const answered = answers.filter((a) => a !== null).length;

  const submit = () => {
    const correct = block.questions.filter((q, i) => answers[i] === q.answer).length;
    const total = block.questions.length;
    const score = correct / total;
    const r = { correct, total, score, passed: score >= passMark - 1e-9 };
    setSubmitted(r);
    onResult?.(r);
  };

  const retry = () => {
    setAnswers(block.questions.map(() => null));
    setSubmitted(null);
  };

  return (
    <BlockShell
      kicker={tr('Assessment')}
      title={block.title ?? tr('Lesson quiz')}
      icon={<ListChecks className="h-4 w-4" />}
      actions={
        <>
          <Badge tone="neutral">
            {trx('Pass: {passMark}', { passMark: <span className="font-mono">{Math.round(passMark * 100)}%</span> })}
          </Badge>
          {bestScore !== undefined && (
            <Badge tone={bestScore >= passMark ? 'green' : 'amber'}>
              {trx('Best: {bestScore}', { bestScore: <span className="font-mono">{Math.round(bestScore * 100)}%</span> })}
            </Badge>
          )}
        </>
      }
    >
      <ol className="space-y-5">
        {block.questions.map((q, qi) => {
          const chosen = answers[qi];
          return (
            <li key={qi} className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-elevated font-mono text-xs font-bold text-muted">{qi + 1}</span>
                <p className="min-w-0 flex-1 text-[15px] font-semibold text-fg">
                  <RichText text={q.prompt} />
                </p>
                {q.listen && (
                  <Button size="sm" variant="blue" icon={<Volume2 className="h-3.5 w-3.5" />} onClick={() => void playNow(instrument, q.listen!, q.listen!.length > 3 ? 'melody' : 'chord', 0.42)}>
                    {tr('Listen')}
                  </Button>
                )}
              </div>
              {q.staff && (
                <div className="pl-8">
                  <StaffView notes={q.staff} className="max-w-[220px]" label={tr('Note on the treble staff')} />
                </div>
              )}
              <div role="radiogroup" aria-label={tr('Question {qi}', { qi: qi + 1 })} className="grid grid-cols-1 gap-2 pl-8 sm:grid-cols-2">
                {q.options.map((opt, oi) => {
                  const isChosen = chosen === oi;
                  const isAnswer = q.answer === oi;
                  const reveal = !!submitted;
                  return (
                    <button
                      key={oi}
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      disabled={reveal}
                      onClick={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))}
                      className={cn(
                        'flex min-h-10 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors disabled:cursor-default',
                        !reveal && (isChosen ? 'border-amber bg-amber-soft text-fg' : 'border-line bg-elevated/50 text-muted hover:border-line-strong hover:text-fg'),
                        reveal && isAnswer && 'border-green/40 bg-green-soft text-fg',
                        reveal && isChosen && !isAnswer && 'border-red/40 bg-red-soft text-fg',
                        reveal && !isAnswer && !isChosen && 'border-line text-subtle',
                      )}
                    >
                      {reveal && isAnswer ? <CircleCheck className="h-4 w-4 shrink-0 text-green" /> : reveal && isChosen ? <CircleX className="h-4 w-4 shrink-0 text-red" /> : <span className={cn('h-3.5 w-3.5 shrink-0 rounded-full border-2', isChosen ? 'border-amber bg-amber' : 'border-line-strong')} />}
                      <span className="min-w-0">{opt}</span>
                    </button>
                  );
                })}
              </div>
              {submitted && (
                <p className={cn('ml-8 rounded-lg px-3 py-2 text-sm', chosen === q.answer ? 'bg-green-soft text-muted' : 'bg-elevated text-muted')}>
                  <RichText text={q.explanation} />
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 border-t border-line pt-4">
        {submitted ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className={cn('text-2xl font-extrabold', submitted.passed ? 'text-green' : 'text-amber')}>
                <span className="font-mono">{Math.round(submitted.score * 100)}%</span>
              </div>
              <div className="text-sm text-muted">
                {tr('{correct} of {total} correct · {value}', { correct: submitted.correct, total: submitted.total, value: submitted.passed ? tr('Passed — score saved and lesson marked complete.') : tr('Score saved. You need {passMark}% to pass.', { passMark: Math.round(passMark * 100) }) })}
              </div>
            </div>
            <ProgressBar value={submitted.score} tone={submitted.passed ? 'green' : 'amber'} label={tr('Quiz score')} />
            <Button icon={<RotateCcw className="h-4 w-4" />} onClick={retry}>
              {tr('Try again')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">
              {trx('{answered}/{count} answered', { answered: <span className="font-mono">{answered}</span>, count: <span className="font-mono">{block.questions.length}</span> })}
            </span>
            <Button variant="primary" onClick={submit} disabled={answered < block.questions.length}>
              {tr('Submit answers')}
            </Button>
          </div>
        )}
      </div>
    </BlockShell>
  );
}
