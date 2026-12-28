/**
 * Translation core. No React, no storage writes, so services can use it too.
 *
 * The English text is the key: `tr('Start tuner')`. A dictionary for the active
 * language is loaded by `main.tsx` before any other app module is evaluated, so
 * `tr()` is also safe in module-level constants. Changing the language therefore
 * reloads the page (see `stores/settingsStore.ts`).
 */

export type Language = 'en' | 'vi';
export type Dictionary = Record<string, string>;
export type Params = Record<string, string | number>;

/** Names are shown in their own language on purpose: never translate them. */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'vi', label: 'Tiếng Việt' },
];

/** localStorage key of the persisted settings store */
export const PREFS_KEY = 'musora-prefs';

let active: Language = 'en';
let dictionary: Dictionary = {};

export function isLanguage(v: unknown): v is Language {
  return v === 'en' || v === 'vi';
}

/** The browser's first supported language, else English. */
export function detectLanguage(preferred: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])): Language {
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return 'en';
}

/** Language to start with: the saved preference, else the browser's. */
export function initialLanguage(): Language {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}')?.state?.language;
    if (isLanguage(saved)) return saved;
  } catch {
    // unreadable storage: fall through to the browser language
  }
  return detectLanguage();
}

export function setLanguage(lang: Language, dict: Dictionary = {}) {
  active = lang;
  dictionary = dict;
}

/** Load the dictionary (its own chunk; English needs none) and make the language active. */
export async function loadLanguage(lang: Language) {
  setLanguage(lang, lang === 'vi' ? (await import('./vi')).default : {});
  document.documentElement.lang = lang;
}

export function getLanguage(): Language {
  return active;
}

/** BCP 47 tag for Intl / toLocaleString. English keeps the browser's own regional format. */
export function locale(): string | undefined {
  return active === 'vi' ? 'vi-VN' : undefined;
}

function fill(text: string, params?: Params) {
  return params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text;
}

/** `Key##music` → `Key`: the part after ## only tells translators which meaning is intended. */
function source(key: string) {
  const i = key.indexOf('##');
  return i < 0 ? key : key.slice(0, i);
}

/** Translate English source text. Falls back to the English text when there is no entry. */
export function tr(key: string, params?: Params): string {
  return fill(dictionary[key] ?? source(key), params);
}

/** Plural-aware `tr`: `trn('{n} string', '{n} strings', count)`. `{n}` is filled in automatically. */
export function trn(one: string, other: string, n: number, params?: Params): string {
  const all = { n, ...params };
  // Vietnamese nouns have no plural form: one entry, keyed by the plural text
  if (active === 'vi') return fill(dictionary[other] ?? source(n === 1 ? one : other), all);
  return fill(source(n === 1 ? one : other), all);
}
