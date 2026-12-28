import { beginnerGuitar } from './beginnerGuitar';
import { beginnerPiano } from './beginnerPiano';
import { theoryBasics, ukuleleStarter } from './shortCourses';
import { bassBasics, drumBasics } from './rhythmSection';
import { intermediateGuitar } from './intermediateGuitar';
import { intermediatePiano } from './intermediatePiano';
import type { Course, Lesson } from './types';
import { tr } from '@/i18n';
import { localize } from '@/i18n/localize';

export * from './types';

/** All Academy courses. Every course here is original sample content. */
export const COURSES: Course[] = localize([beginnerGuitar, intermediateGuitar, theoryBasics, beginnerPiano, intermediatePiano, ukuleleStarter, bassBasics, drumBasics]);

const BY_ID = new Map(COURSES.map((c) => [c.id, c]));

export function getCourse(id: string): Course | undefined {
  return BY_ID.get(id);
}

export function getLesson(courseId: string, lessonId: string): Lesson | undefined {
  return getCourse(courseId)?.lessons.find((l) => l.id === lessonId);
}

export function lessonIndex(courseId: string, lessonId: string): number {
  return getCourse(courseId)?.lessons.findIndex((l) => l.id === lessonId) ?? -1;
}

export function nextLesson(courseId: string, lessonId: string): Lesson | undefined {
  const c = getCourse(courseId);
  const i = lessonIndex(courseId, lessonId);
  return c && i >= 0 ? c.lessons[i + 1] : undefined;
}

export function prevLesson(courseId: string, lessonId: string): Lesson | undefined {
  const c = getCourse(courseId);
  const i = lessonIndex(courseId, lessonId);
  return c && i > 0 ? c.lessons[i - 1] : undefined;
}

export const INSTRUMENT_LABEL: Record<Course['instrument'], string> = {
  guitar: tr('Guitar'),
  piano: tr('Piano'),
  theory: tr('Theory'),
  ukulele: tr('Ukulele'),
  bass: tr('Bass'),
  drums: tr('Drums'),
};
