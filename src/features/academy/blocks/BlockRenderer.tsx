import type { LessonBlock } from '@/data/courses';
import type { ExerciseRecord } from '@/services/storage/db';
import type { ExerciseResult } from '../progressActions';
import { AudioExampleView } from './AudioExampleView';
import { QuizView, type QuizResult } from './QuizView';
import { CalloutView, ChordDiagramView, FretboardDiagramView, ListView, PianoDiagramView, TextView, VideoPlaceholderView } from './StaticBlocks';
import { StaffBlockView, TabView } from './TabView';
import { FollowNotesView } from './exercises/FollowNotesView';
import { ListenRepeatView } from './exercises/ListenRepeatView';
import { PlayChordView } from './exercises/PlayChordView';
import { RhythmTapView } from './exercises/RhythmTapView';
import { DrumGrooveView } from './DrumGrooveView';
import { trx } from '@/i18n/rich';
import { trn } from '@/i18n';

export function BlockRenderer({
  block,
  challenge,
  onQuizResult,
  bestScore,
  record,
  onExerciseResult,
}: {
  block: LessonBlock;
  challenge?: boolean;
  onQuizResult?: (r: QuizResult) => void;
  bestScore?: number;
  /** previous results for this exercise block */
  record?: ExerciseRecord;
  onExerciseResult?: (r: ExerciseResult) => void;
}) {
  const report = (kind: ExerciseResult['kind']) => (r: { score: number; seconds?: number }) => onExerciseResult?.({ kind, score: r.score, seconds: r.seconds, challenge: !!challenge });
  const withRecord = (view: React.ReactNode) => (
    <div>
      {view}
      {record && (
        <p className="mt-1.5 px-1 text-xs text-muted">
          {trx('Your best: {best}', { best: <span className="font-mono font-semibold text-fg">{Math.round(record.best * 100)}%</span> })}
          {record.challengeBest !== undefined && <> {trx('· challenge {challengeBest}', { challengeBest: <span className="font-mono">{Math.round(record.challengeBest * 100)}%</span> })}</>}
          {record.bestSeconds !== undefined && <> {trx('· fastest {bestSeconds}', { bestSeconds: <span className="font-mono">{record.bestSeconds.toFixed(1)}s</span> })}</>}
          {' '}· {trn('{n} completion', '{n} completions', record.attempts)}
        </p>
      )}
    </div>
  );
  switch (block.type) {
    case 'text':
      return <TextView block={block} />;
    case 'list':
      return <ListView block={block} />;
    case 'callout':
      return <CalloutView block={block} />;
    case 'video':
      return <VideoPlaceholderView block={block} />;
    case 'chord-diagram':
      return <ChordDiagramView block={block} />;
    case 'piano-diagram':
      return <PianoDiagramView block={block} />;
    case 'fretboard-diagram':
      return <FretboardDiagramView block={block} />;
    case 'tab':
      return <TabView block={block} />;
    case 'staff':
      return <StaffBlockView block={block} />;
    case 'audio':
      return <AudioExampleView block={block} />;
    case 'listen-repeat':
      return withRecord(<ListenRepeatView block={block} challenge={challenge} onResult={report('listen-repeat')} />);
    case 'follow-notes':
      return withRecord(<FollowNotesView block={block} challenge={challenge} onResult={report('follow-notes')} />);
    case 'play-chord':
      return withRecord(<PlayChordView block={block} challenge={challenge} onResult={report('play-chord')} />);
    case 'drum-groove':
      return <DrumGrooveView block={block} />;
    case 'rhythm-tap':
      return withRecord(<RhythmTapView block={block} challenge={challenge} onResult={report('rhythm-tap')} />);
    case 'quiz':
      return <QuizView block={block} onResult={onQuizResult} bestScore={bestScore} />;
  }
}
