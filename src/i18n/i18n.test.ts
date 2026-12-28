import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { TRACKS } from '@/data/backing-tracks/tracks';
import { COURSES } from '@/data/courses';
import type { Lesson, LessonBlock } from '@/data/courses/types';
import { CHORD_TYPES } from '@/utils/music/chords';
import { INTERVALS, intervalNameForSemitones } from '@/utils/music/intervals';
import { SCALE_TYPES } from '@/utils/music/scales';
import { detectLanguage, setLanguage, tr, trn } from './index';
import { localize } from './localize';
import vi from './vi';

const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/i18n/vi/**'], { query: '?raw', import: 'default', eager: true });

/** Every literal key passed to tr / trn / trx, with the file it is in. For trn it is the plural text. */
function literalKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  for (const [path, code] of Object.entries(sources)) {
    const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, false, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['tr', 'trn', 'trx'].includes(node.expression.text)) {
        const collect = (arg?: ts.Expression) => {
          if (!arg) return;
          if (ts.isConditionalExpression(arg)) {
            collect(arg.whenTrue);
            collect(arg.whenFalse);
          } else if (ts.isStringLiteralLike(arg)) keys.set(arg.text, path);
        };
        collect(node.arguments[node.expression.text === 'trn' ? 1 : 0]);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return keys;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const untranslated = (keys: Iterable<string>) => [...keys].filter((k) => !Object.hasOwn(vi, k));

/** Values that are stored or compared in English and translated with `tr(value)` where they are shown. */
const DYNAMIC = [
  ...['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'],
  ...['Easy', 'Medium', 'Hard'],
  ...['Tonic', 'Subdominant', 'Dominant'],
  ...['All', 'Slash', 'Favorites', ...CHORD_TYPES.map((t) => t.category)],
  ...SCALE_TYPES.map((s) => s.family),
];

afterEach(() => setLanguage('en'));

describe('Vietnamese dictionary', () => {
  it('covers every literal text in the source', () => {
    const keys = literalKeys();
    expect(keys.size).toBeGreaterThan(1500);
    expect([...keys].filter(([k]) => !Object.hasOwn(vi, k)).map(([k, path]) => `${path}: ${k}`)).toEqual([]);
  });

  it('covers values translated at display time', () => {
    expect(untranslated([...DYNAMIC, ...Object.values(INTERVALS).map((i) => i.name), ...Array.from({ length: 13 }, (_, i) => intervalNameForSemitones(i))])).toEqual([]);
  });

  it('covers all course and track text', () => {
    // a dictionary that only records what localize() looks up
    const asked = new Set<string>();
    setLanguage('vi', new Proxy({}, { get: (_, key) => void asked.add(String(key)) }));
    localize([COURSES, TRACKS]);
    // note names, chord symbols and counts ("Cmaj7", "E4") read the same in both languages
    const isText = (s: string) => s.includes(' ') || /[A-Za-z]{3,}/.test(s.replace(/maj|min|dim|aug|sus|add/g, ''));
    expect(asked.size).toBeGreaterThan(1000);
    expect(untranslated(asked).filter(isText)).toEqual([]);
  });

  it('keeps placeholders, bold marks and outer spaces', () => {
    const shape = (s: string) => [placeholders(s), s.split('**').length, /^\s/.test(s), /\s$/.test(s)];
    const broken = Object.entries(vi).filter(([k, v]) => !v.trim() || JSON.stringify(shape(k)) !== JSON.stringify(shape(v)));
    expect(broken).toEqual([]);
  });

  it('keeps quiz options distinct', () => {
    setLanguage('vi', vi);
    const blocks = localize(COURSES).flatMap((c) => c.lessons.flatMap((l: Lesson) => l.blocks as LessonBlock[]));
    const questions = blocks.flatMap((b) => (b.type === 'quiz' ? b.questions : []));
    expect(questions.length).toBeGreaterThan(50);
    expect(questions.filter((q) => new Set(q.options).size !== q.options.length).map((q) => q.prompt)).toEqual([]);
  });

  it('leaves ids alone when localizing', () => {
    setLanguage('vi', vi);
    const translated = localize(COURSES);
    expect(translated.map((c) => c.id)).toEqual(COURSES.map((c) => c.id));
    expect(translated.map((c) => c.level)).toEqual(COURSES.map((c) => c.level));
    const ids = new Set(COURSES.map((c) => c.id));
    const linked = (list: typeof COURSES) => list.flatMap((c) => (c.prerequisites ?? []).filter((p) => ids.has(p)));
    expect(linked(translated)).toEqual(linked(COURSES));
  });
});

describe('tr', () => {
  it('fills placeholders and falls back to the English text', () => {
    expect(tr('Hello {name}', { name: 'An' })).toBe('Hello An');
    setLanguage('vi', { Stop: 'Dừng' });
    expect(tr('Stop')).toBe('Dừng');
    expect(tr('Not in the dictionary {n}', { n: 1 })).toBe('Not in the dictionary 1');
  });

  it('drops the translator context after ##', () => {
    expect(tr('Note##callout')).toBe('Note');
  });

  it('uses English plurals and one Vietnamese form', () => {
    expect(trn('{n} song', '{n} songs', 1)).toBe('1 song');
    expect(trn('{n} song', '{n} songs', 2)).toBe('2 songs');
    setLanguage('vi', { '{n} songs': '{n} bài' });
    expect(trn('{n} song', '{n} songs', 1)).toBe('1 bài');
    expect(trn('{n} song', '{n} songs', 2)).toBe('2 bài');
  });
});

describe('detectLanguage', () => {
  it('takes the first supported browser language, else English', () => {
    expect(detectLanguage(['vi-VN', 'en-US'])).toBe('vi');
    expect(detectLanguage(['fr-FR', 'vi'])).toBe('vi');
    expect(detectLanguage(['en-GB', 'vi'])).toBe('en');
    expect(detectLanguage(['ja'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });
});
