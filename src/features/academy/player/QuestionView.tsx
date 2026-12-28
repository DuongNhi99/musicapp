import { CircleCheck, CircleX, Repeat, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/display';
import { cn } from '@/utils/cn';
import type { QuizQuestion } from '@/data/courses';
import { useBankInstrument } from '../audio/InstrumentBank';
import { playNow } from '../audio/useSequencePlayer';
import { RichText } from '../blocks/RichText';
import { StaffView } from '../blocks/StaffView';
import { tr } from '@/i18n';

/** One multiple-choice question. Choosing and checking are driven by the player. */
export function QuestionView({ question, chosen, checked, repeated, onChoose }: { question: QuizQuestion; chosen: number | null; checked: boolean; repeated: boolean; onChoose: (i: number) => void }) {
  const { instrument } = useBankInstrument('grand-piano', !!question.listen);
  const listen = question.listen;
  return (
    <section className="mx-auto w-full max-w-xl space-y-5">
      <div className="space-y-2">
        <p className={cn('flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider', repeated ? 'text-amber' : 'text-subtle')}>
          {repeated && <Repeat className="h-3.5 w-3.5" aria-hidden />}
          {repeated ? tr('Previous mistake') : tr('Choose the right answer')}
        </p>
        <h2 className="text-xl font-extrabold leading-snug tracking-tight text-fg sm:text-2xl">
          <RichText text={question.prompt} />
        </h2>
      </div>
      {listen && (
        <Button variant="blue" size="lg" icon={<Volume2 className="h-5 w-5" />} onClick={() => void playNow(instrument, listen, listen.length > 3 ? 'melody' : 'chord', 0.42)}>
          {tr('Listen')}
        </Button>
      )}
      {question.staff && <StaffView notes={question.staff} className="max-w-[260px]" label={tr('Note on the treble staff')} />}
      <div role="group" aria-label={tr('Answers')} className="space-y-3">
        {question.options.map((opt, i) => {
          const isChosen = chosen === i;
          const isAnswer = checked && question.answer === i;
          const isWrong = checked && isChosen && !isAnswer;
          return (
            <button
              key={i}
              type="button"
              data-answer
              aria-pressed={isChosen}
              disabled={checked}
              onClick={() => onChoose(i)}
              className={cn(
                'chunky flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-base font-semibold text-fg disabled:cursor-default',
                isAnswer ? 'border-green bg-green-soft' : isWrong ? 'border-red bg-red-soft' : isChosen ? 'border-blue bg-blue-soft' : cn('border-line-strong bg-surface', checked ? 'text-subtle' : 'hover:bg-elevated'),
              )}
            >
              {isAnswer ? (
                <CircleCheck className="h-5 w-5 shrink-0 text-green" aria-label={tr('Right answer')} />
              ) : isWrong ? (
                <CircleX className="h-5 w-5 shrink-0 text-red" aria-label={tr('Your answer')} />
              ) : (
                <span aria-hidden className="hidden shrink-0 desk:inline">
                  <Kbd>{i + 1}</Kbd>
                </span>
              )}
              <span className="min-w-0 flex-1">
                <RichText text={opt} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
