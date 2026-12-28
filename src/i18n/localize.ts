import { getLanguage, tr } from './index';

/** Properties of course and track data that hold text for people; ids, chords and pitches are left alone. */
const TEXT_KEYS = new Set([
  'title', 'summary', 'description', 'text', 'caption', 'instructions', 'prompt', 'explanation', 'label',
  'paragraphs', 'items', 'options', 'prerequisites', 'tags', 'genre', 'mood', 'feel', 'tips', 'scales', 'arrangement', 'license',
]);

function walk(value: unknown, isText: boolean): unknown {
  if (typeof value === 'string') return isText ? tr(value) : value;
  if (Array.isArray(value)) return value.map((v) => walk(v, isText));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, isText || TEXT_KEYS.has(k))]));
  }
  return value;
}

/** Translate the text inside a data tree. Strings without an entry (ids, chord symbols) pass through. */
export function localize<T>(data: T): T {
  return getLanguage() === 'en' ? data : (walk(data, false) as T);
}
