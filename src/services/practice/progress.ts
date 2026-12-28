import type { ActivityKind, EarTrainingResult, LessonProgress, PracticeSession, RhythmResult } from '@/services/storage/db';
import { localDay } from '@/services/storage/db';
import { locale, tr } from '@/i18n';

/**
 * Gamification is *derived* from stored data (sessions, lessons, ear-training
 * and rhythm results) so it can never drift from what actually happened.
 */

export const XP_RULES = {
  perPracticeMinute: 2,
  perLesson: 50,
  perPerfectLesson: 10, // every question right at the first attempt, in any run of the lesson
  perExercisePass: 5, // lesson exercise with best score ≥ 80%
  perEarCorrect: 2,
  perReviewCorrect: 2, // question right at the first attempt in a review or checkpoint
  perRhythmPass: 10, // attempt with ≥ 80% accuracy
  perGoalDay: 20,
};

export interface ProgressInput {
  sessions: PracticeSession[];
  lessons: LessonProgress[];
  ear: EarTrainingResult[];
  rhythm: RhythmResult[];
  dailyGoalMinutes: number;
  completedCourses: number;
  /** questions answered right in reviews and checkpoints */
  reviewCorrect?: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: 'flame' | 'clock' | 'book' | 'ear' | 'target' | 'trophy' | 'star' | 'music';
  unlocked: boolean;
  progress: number; // 0..1
}

export interface Quest {
  id: string;
  label: string;
  done: boolean;
  progress: number;
  link: string;
}

export interface ProgressSummary {
  todaySeconds: number;
  weekSeconds: number;
  totalSeconds: number;
  /** last 7 days, oldest first */
  week: { day: string; label: string; seconds: number }[];
  streak: number;
  bestStreak: number;
  goalSeconds: number;
  goalMetToday: boolean;
  byActivity: { activity: ActivityKind; seconds: number }[];
  lessonsCompleted: number;
  xp: number;
  level: number;
  levelStartXp: number;
  nextLevelXp: number;
  badges: Badge[];
  dailyQuests: Quest[];
  weekly: Quest;
  activeDays: Set<string>;
}

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1); // L1 = 0, L2 = 100, L3 = 300, L4 = 600 …
}

export function levelForXp(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return localDay(dt.getTime());
}

export function computeProgress(input: ProgressInput, now = Date.now()): ProgressSummary {
  const today = localDay(now);
  const perDay = new Map<string, number>();
  const byActivity = new Map<ActivityKind, number>();
  let totalSeconds = 0;
  for (const s of input.sessions) {
    perDay.set(s.day, (perDay.get(s.day) ?? 0) + s.seconds);
    byActivity.set(s.activity, (byActivity.get(s.activity) ?? 0) + s.seconds);
    totalSeconds += s.seconds;
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const [y, m, d] = day.split('-').map(Number);
    return { day, label: new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'short' }), seconds: perDay.get(day) ?? 0 };
  });
  const todaySeconds = perDay.get(today) ?? 0;
  const weekSeconds = week.reduce((a, b) => a + b.seconds, 0);

  // streak: consecutive days with ≥ 60 s practice or a finished lesson, ending today (or yesterday if nothing yet today)
  const activeDays = new Set([...perDay.entries()].filter(([, s]) => s >= 60).map(([d]) => d));
  for (const l of input.lessons) if (l.status === 'completed' && l.completedAt) activeDays.add(localDay(l.completedAt));
  const active = (day: string) => activeDays.has(day);
  let streak = 0;
  let cursor = active(today) ? today : addDays(today, -1);
  while (active(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  let bestStreak = 0;
  for (const d of activeDays) {
    if (activeDays.has(addDays(d, -1))) continue;
    let len = 0;
    let c = d;
    while (activeDays.has(c)) {
      len++;
      c = addDays(c, 1);
    }
    bestStreak = Math.max(bestStreak, len);
  }

  const goalSeconds = input.dailyGoalMinutes * 60;
  const goalDays = [...perDay.values()].filter((s) => s >= goalSeconds).length;
  const lessonsCompleted = input.lessons.filter((l) => l.status === 'completed').length;
  const perfectLessons = input.lessons.filter((l) => l.status === 'completed' && l.score === 1).length;
  const earCorrect = input.ear.reduce((a, r) => a + r.correct, 0);
  const rhythmPasses = input.rhythm.filter((r) => r.accuracy >= 0.8).length;
  const exercisePasses = input.lessons.reduce((a, l) => a + Object.values(l.exercises ?? {}).filter((e) => e.best >= 0.8).length, 0);

  const xp = Math.floor(totalSeconds / 60) * XP_RULES.perPracticeMinute + lessonsCompleted * XP_RULES.perLesson + perfectLessons * XP_RULES.perPerfectLesson + earCorrect * XP_RULES.perEarCorrect + rhythmPasses * XP_RULES.perRhythmPass + exercisePasses * XP_RULES.perExercisePass + goalDays * XP_RULES.perGoalDay + (input.reviewCorrect ?? 0) * XP_RULES.perReviewCorrect;
  const level = levelForXp(xp);

  const instrumentsPlayed = new Set(input.sessions.filter((s) => ['piano', 'guitar', 'bass', 'drums', 'ukulele', 'lyre', 'violin', 'synth'].includes(s.activity)).map((s) => s.activity));
  const frac = (v: number, target: number) => Math.min(1, v / target);
  const badges: Badge[] = [
    { id: 'first-steps', name: tr('First Notes'), description: tr('Log your first practice session'), icon: 'music', unlocked: totalSeconds > 0, progress: frac(totalSeconds, 1) },
    { id: 'streak-3', name: tr('On a Roll'), description: tr('Practice 3 days in a row'), icon: 'flame', unlocked: bestStreak >= 3, progress: frac(bestStreak, 3) },
    { id: 'streak-7', name: tr('Week Warrior'), description: tr('Practice 7 days in a row'), icon: 'flame', unlocked: bestStreak >= 7, progress: frac(bestStreak, 7) },
    { id: 'hour-1', name: tr('First Hour'), description: tr('1 hour of total practice'), icon: 'clock', unlocked: totalSeconds >= 3600, progress: frac(totalSeconds, 3600) },
    { id: 'hour-10', name: tr('Dedicated'), description: tr('10 hours of total practice'), icon: 'clock', unlocked: totalSeconds >= 36000, progress: frac(totalSeconds, 36000) },
    { id: 'lesson-1', name: tr('Student'), description: tr('Complete your first lesson'), icon: 'book', unlocked: lessonsCompleted >= 1, progress: frac(lessonsCompleted, 1) },
    { id: 'course-1', name: tr('Graduate'), description: tr('Complete a whole course'), icon: 'trophy', unlocked: input.completedCourses >= 1, progress: frac(input.completedCourses, 1) },
    { id: 'ear-50', name: tr('Golden Ears'), description: tr('50 correct ear-training answers'), icon: 'ear', unlocked: earCorrect >= 50, progress: frac(earCorrect, 50) },
    { id: 'rhythm-5', name: tr('In the Pocket'), description: tr('5 rhythm exercises at ≥ 80% accuracy'), icon: 'target', unlocked: rhythmPasses >= 5, progress: frac(rhythmPasses, 5) },
    { id: 'multi', name: tr('Multi-instrumentalist'), description: tr('Practice 3 different instruments'), icon: 'star', unlocked: instrumentsPlayed.size >= 3, progress: frac(instrumentsPlayed.size, 3) },
  ];

  const todayLessons = input.lessons.filter((l) => l.status === 'completed' && l.completedAt && localDay(l.completedAt) === today).length;
  const todayEar = input.ear.filter((r) => r.day === today).reduce((a, r) => a + r.correct, 0);
  const dailyQuests: Quest[] = [
    { id: 'goal', label: tr('Practise {dailyGoalMinutes} minutes', { dailyGoalMinutes: input.dailyGoalMinutes }), done: todaySeconds >= goalSeconds, progress: frac(todaySeconds, goalSeconds), link: '/studio/guitar' },
    { id: 'lesson', label: tr('Complete a lesson'), done: todayLessons >= 1, progress: frac(todayLessons, 1), link: '/learn' },
    { id: 'ear', label: tr('Get 10 ear-training answers right'), done: todayEar >= 10, progress: frac(todayEar, 10), link: '/theory/ear-training' },
  ];
  const weekGoalDays = week.filter((d) => d.seconds >= goalSeconds).length;
  const weekly: Quest = { id: 'weekly', label: tr('Hit your daily goal on 5 days this week'), done: weekGoalDays >= 5, progress: frac(weekGoalDays, 5), link: '/practice' };

  return {
    todaySeconds,
    weekSeconds,
    totalSeconds,
    week,
    streak,
    bestStreak,
    goalSeconds,
    goalMetToday: todaySeconds >= goalSeconds,
    byActivity: [...byActivity.entries()].map(([activity, seconds]) => ({ activity, seconds })).sort((a, b) => b.seconds - a.seconds),
    lessonsCompleted,
    xp,
    level,
    levelStartXp: xpForLevel(level),
    nextLevelXp: xpForLevel(level + 1),
    badges,
    dailyQuests,
    weekly,
    activeDays,
  };
}
