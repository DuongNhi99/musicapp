import { isExerciseBlock, type ExerciseBlock, type Lesson, type LessonBlock, type QuizBlock, type QuizQuestion, type VideoPlaceholderBlock } from '@/data/courses/types';
import type { LessonSession } from '@/services/storage/db';

/**
 * A lesson played as a queue of small steps. Pure logic: the player renders
 * the current step and feeds results back in.
 */

/** Blocks that are read, looked at or listened to. */
export type LearnBlock = Exclude<LessonBlock, ExerciseBlock | QuizBlock | VideoPlaceholderBlock>;

export interface LearnStep {
  kind: 'learn';
  key: string;
  lessonId: string;
  blocks: LearnBlock[];
}
export interface ExerciseStep {
  kind: 'exercise';
  key: string;
  lessonId: string;
  /** key of the stored result: the block's index in its lesson */
  exerciseKey: string;
  block: ExerciseBlock;
}
export interface QuestionStep {
  kind: 'question';
  key: string;
  lessonId: string;
  question: QuizQuestion;
}
export type SessionStep = LearnStep | ExerciseStep | QuestionStep;

const isProse = (b: LearnBlock) => b.type === 'text' || b.type === 'list';

/** One idea per screen: a piece of prose with one visual or audio example; callouts join what they comment on. */
function fits(group: LearnBlock[], b: LearnBlock): boolean {
  if (b.type === 'callout') return group.length < 3;
  // new prose starts a new idea, except a list directly after its text
  if (isProse(b)) return b.type === 'list' && group.length === 1 && group[0].type === 'text';
  return group.length === 1 && (isProse(group[0]) || group[0].type === 'callout');
}

export const questionKey = (lessonId: string, block: number, question: number) => `${lessonId}:${block}.${question}`;

/**
 * Steps of a lesson in the authored order. Video placeholders are left out:
 * there is nothing to watch. A challenge is the exercises only.
 */
export function buildLessonSteps(lesson: Lesson, opts: { challenge?: boolean } = {}): SessionStep[] {
  const steps: SessionStep[] = [];
  let group: LearnBlock[] | null = null;
  lesson.blocks.forEach((b, i) => {
    if (b.type === 'video') return;
    const key = `${lesson.id}:${i}`;
    if (isExerciseBlock(b)) {
      steps.push({ kind: 'exercise', key, lessonId: lesson.id, exerciseKey: String(i), block: b });
      group = null;
    } else if (opts.challenge) return;
    else if (b.type === 'quiz') {
      b.questions.forEach((question, q) => steps.push({ kind: 'question', key: questionKey(lesson.id, i, q), lessonId: lesson.id, question }));
      group = null;
    } else if (group && fits(group, b)) group.push(b);
    else {
      group = [b];
      steps.push({ kind: 'learn', key, lessonId: lesson.id, blocks: group });
    }
  });
  return steps;
}

export const hasExercises = (lesson: Lesson) => lesson.blocks.some(isExerciseBlock);

/** Up to `max` questions taken in turn from each lesson, so every lesson is represented. */
export function spreadQuestions(lessons: Lesson[], max: number, random: () => number = Math.random): QuestionStep[] {
  const pools = lessons.map((l) => {
    const pool = buildLessonSteps(l).filter((s): s is QuestionStep => s.kind === 'question');
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  });
  const picked: QuestionStep[] = [];
  while (picked.length < max && pools.some((p) => p.length)) {
    for (const p of pools) {
      const s = p.pop();
      if (s && picked.length < max) picked.push(s);
    }
  }
  return picked;
}

/* ---------------- progress through the queue ---------------- */

export function newSession(steps: SessionStep[]): LessonSession {
  return { queue: steps.map((s) => s.key), pos: 0, firstTry: {}, skipped: [], seconds: 0 };
}

/** The saved place, or a fresh session when there is none or the lesson has changed since. */
export function restoreSession(steps: SessionStep[], saved?: LessonSession): LessonSession {
  if (!saved || saved.pos >= saved.queue.length) return newSession(steps);
  const keys = new Set(steps.map((s) => s.key));
  const queued = new Set(saved.queue);
  const same = keys.size === queued.size && [...keys].every((k) => queued.has(k));
  return same ? saved : newSession(steps);
}

/** Record an answer. Only the first attempt counts for accuracy; a missed question returns at the end. */
export function answerQuestion(s: LessonSession, key: string, correct: boolean, repeatMissed = true): LessonSession {
  return {
    ...s,
    firstTry: key in s.firstTry ? s.firstTry : { ...s.firstTry, [key]: correct },
    queue: correct || !repeatMissed ? s.queue : [...s.queue, key],
  };
}

export function skipExercise(s: LessonSession, key: string): LessonSession {
  return { ...s, skipped: [...s.skipped, key] };
}

export function advance(s: LessonSession, seconds = 0): LessonSession {
  return { ...s, pos: s.pos + 1, seconds: s.seconds + seconds };
}

export const isFinished = (s: LessonSession) => s.pos >= s.queue.length;

/** 0..1: steps that will not come back, so the bar never moves backwards. */
export function sessionProgress(s: LessonSession): number {
  const ahead = new Set(s.queue.slice(s.pos));
  const all = new Set(s.queue);
  return all.size ? (all.size - ahead.size) / all.size : 1;
}

/** Share of questions right at the first attempt; undefined when nothing was asked. */
export function firstTryScore(s: LessonSession): number | undefined {
  const results = Object.values(s.firstTry);
  return results.length ? results.filter(Boolean).length / results.length : undefined;
}
