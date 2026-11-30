import type { LessonBlock } from '@/data/courses';
import { AudioExampleView } from './AudioExampleView';
import { QuizView, type QuizResult } from './QuizView';
import { CalloutView, ChordDiagramView, FretboardDiagramView, ListView, PianoDiagramView, TextView, VideoPlaceholderView } from './StaticBlocks';
import { StaffBlockView, TabView } from './TabView';
import { FollowNotesView } from './exercises/FollowNotesView';
import { ListenRepeatView } from './exercises/ListenRepeatView';
import { PlayChordView } from './exercises/PlayChordView';

export function BlockRenderer({
  block,
  challenge,
  onQuizResult,
  bestScore,
}: {
  block: LessonBlock;
  challenge?: boolean;
  onQuizResult?: (r: QuizResult) => void;
  bestScore?: number;
}) {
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
      return <ListenRepeatView block={block} challenge={challenge} />;
    case 'follow-notes':
      return <FollowNotesView block={block} challenge={challenge} />;
    case 'play-chord':
      return <PlayChordView block={block} challenge={challenge} />;
    case 'quiz':
      return <QuizView block={block} onResult={onQuizResult} bestScore={bestScore} />;
  }
}
