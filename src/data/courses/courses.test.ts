import { describe, expect, it } from 'vitest';
import { chordPitchClasses, parseChordSymbol } from '@/utils/music/chords';
import { pitchClassOfMidi } from '@/utils/music/notes';
import { COURSES, getCourse, getLesson, nextLesson, courseUnits, COURSE_LEVELS, isExerciseBlock, type LessonBlock } from './index';
import { SURFACE_TUNING, fretChord, isPreferredShape, voicingMidi, strumEvents } from './shapes';

const allBlocks = () => COURSES.flatMap((c) => c.lessons.flatMap((l) => l.blocks.map((b) => ({ c, l, b }))));

describe('course data integrity', () => {
  it('has unique course ids and unique lesson ids within each course', () => {
    const ids = COURSES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COURSES) {
      const lids = c.lessons.map((l) => l.id);
      expect(new Set(lids).size, c.id).toBe(lids.length);
      for (const id of [c.id, ...lids]) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('lesson ids are globally unique (lessonProgress is keyed by lessonId)', () => {
    const ids = COURSES.flatMap((c) => c.lessons.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every course has lessons and every lesson has blocks and minutes', () => {
    for (const c of COURSES) {
      expect(c.lessons.length, c.id).toBeGreaterThan(0);
      expect(COURSE_LEVELS).toContain(c.level);
      expect(c.sample).toBe(true);
      expect(c.estimatedMinutes).toBe(c.lessons.reduce((a, l) => a + l.minutes, 0));
      for (const l of c.lessons) {
        expect(l.blocks.length, `${c.id}/${l.id}`).toBeGreaterThan(0);
        expect(l.minutes).toBeGreaterThan(0);
      }
    }
  });

  it('units cover every lesson once, in order', () => {
    for (const c of COURSES) expect(courseUnits(c).flatMap((u) => u.lessons.map((l) => l.id)), c.id).toEqual(c.lessons.map((l) => l.id));
  });

  it('every lesson has questions (checkpoints, review and jump tests draw on them)', () => {
    for (const c of COURSES) for (const l of c.lessons) expect(l.blocks.some((b) => b.type === 'quiz'), `${c.id}/${l.id}`).toBe(true);
  });

  it('course ids do not collide with the fixed /learn routes', () => {
    for (const c of COURSES) expect(['courses', 'review']).not.toContain(c.id);
  });

  it('the two main beginner courses have 6–8 lessons each', () => {
    for (const id of ['guitar-beginner', 'piano-beginner']) {
      const n = getCourse(id)!.lessons.length;
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(8);
    }
  });

  it('lesson navigation helpers work', () => {
    const c = getCourse('piano-beginner')!;
    expect(getLesson(c.id, c.lessons[1].id)).toBe(c.lessons[1]);
    expect(nextLesson(c.id, c.lessons[0].id)).toBe(c.lessons[1]);
    expect(nextLesson(c.id, c.lessons[c.lessons.length - 1].id)).toBeUndefined();
    expect(getLesson('nope', 'x')).toBeUndefined();
  });

  it('prerequisites that look like course ids point at real courses', () => {
    for (const c of COURSES) for (const p of c.prerequisites) if (/^[a-z0-9-]+$/.test(p)) expect(getCourse(p), p).toBeDefined();
  });

  it('quiz answers are valid indices with explanations', () => {
    for (const { l, b } of allBlocks()) {
      if (b.type !== 'quiz') continue;
      expect(b.questions.length, l.id).toBeGreaterThan(0);
      for (const q of b.questions) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.explanation.length).toBeGreaterThan(0);
      }
    }
  });

  it('chord symbols parse and diagrams/exercises have voicings', () => {
    for (const { b } of allBlocks()) {
      const symbols = b.type === 'chord-diagram' ? b.chords : b.type === 'play-chord' ? [b.chord] : [];
      for (const s of symbols) expect(parseChordSymbol(s), s).not.toBeNull();
      if (b.type === 'chord-diagram') for (const s of b.chords) expect(fretChord(s, b.instrument).frets.length).toBe(SURFACE_TUNING[b.instrument].length);
      if (b.type === 'play-chord' && b.surface !== 'piano') expect(fretChord(b.chord, b.surface)).toBeDefined();
    }
  });

  it('piano diagrams and exercises stay within their keyboard range', () => {
    const inRange = (b: LessonBlock, midis: number[], range?: [number, number]) => {
      if (!range) return;
      for (const m of midis) {
        expect(m, `${b.type} ${m}`).toBeGreaterThanOrEqual(range[0]);
        expect(m, `${b.type} ${m}`).toBeLessThanOrEqual(range[1]);
      }
    };
    for (const { b } of allBlocks()) {
      if (b.type === 'piano-diagram') inRange(b, [...b.highlight, ...(b.secondary ?? [])], b.range);
      if (b.type === 'listen-repeat' && b.surface === 'piano') inRange(b, b.phrase, b.range);
      if (b.type === 'follow-notes' && b.surface === 'piano') inRange(b, b.targets.map((t) => t.midi), b.range);
    }
  });

  it('fretted targets match their string/fret positions and are reachable', () => {
    for (const { b } of allBlocks()) {
      if ((b.type === 'follow-notes' || b.type === 'listen-repeat') && b.surface !== 'piano') {
        const tuning = SURFACE_TUNING[b.surface];
        const frets = b.frets ?? 12;
        const midis = b.type === 'follow-notes' ? b.targets.map((t) => t.midi) : b.phrase;
        for (const m of midis) expect(tuning.some((open) => m >= open && m <= open + frets), `${m}`).toBe(true);
        if (b.type === 'follow-notes')
          for (const t of b.targets) if (t.string !== undefined && t.fret !== undefined) expect(tuning[t.string] + t.fret).toBe(t.midi);
      }
    }
  });
});

describe('chord shapes', () => {
  it('uses the standard beginner open shapes on guitar', () => {
    for (const s of ['Em', 'Am', 'C', 'G', 'D']) expect(isPreferredShape(s, 'guitar'), s).toBe(true);
  });

  it('uses the standard beginner shapes on ukulele', () => {
    for (const s of ['C', 'Am', 'F', 'G']) expect(isPreferredShape(s, 'ukulele'), s).toBe(true);
  });

  it('voicings sound exactly the chord tones', () => {
    for (const [s, surface] of [['G', 'guitar'], ['D', 'guitar'], ['F', 'ukulele']] as const) {
      const chord = parseChordSymbol(s)!;
      const pcs = new Set(voicingMidi(fretChord(s, surface), surface).map(pitchClassOfMidi));
      expect([...pcs].sort()).toEqual([...chordPitchClasses(chord)].sort());
    }
  });

  it('strumEvents fills each bar and honours the pattern', () => {
    const ev = strumEvents([{ symbol: 'G', bars: 1 }, { symbol: 'C', bars: 1 }], 'D-DU-UDU', 0.5);
    // 6 strums per bar × 2 bars
    expect(ev.length).toBe(12);
    expect(ev.filter((e) => e.strum === 'up').length).toBe(6);
    expect(ev[0].beat).toBe(0);
    expect(ev[6].beat).toBe(4);
    expect(ev[6].label).toBe('C');
  });
});


describe('exercise data is musically consistent', () => {
  const blocks = COURSES.flatMap((c) => c.lessons.flatMap((l) => l.blocks.map((b) => ({ c: c.id, l: l.id, b }))));
  it('fretted follow-notes targets match their string/fret pitch', () => {
    for (const { l, b } of blocks) {
      if (b.type !== 'follow-notes' || b.surface === 'piano') continue;
      for (const t of b.targets) {
        if (t.string === undefined || t.fret === undefined) continue;
        expect(SURFACE_TUNING[b.surface][t.string] + t.fret, `${l}: ${b.title}`).toBe(t.midi);
      }
    }
  });
  it('rhythm-tap onsets lie inside one 4/4 bar and are increasing', () => {
    for (const { l, b } of blocks) {
      if (b.type !== 'rhythm-tap') continue;
      expect(b.onsets.every((o, i) => o >= 0 && o < 4 && (i === 0 || o > b.onsets[i - 1])), `${l}: ${b.title}`).toBe(true);
    }
  });
  it('drum-groove rows have one character per step', () => {
    for (const { l, b } of blocks) {
      if (b.type !== 'drum-groove') continue;
      for (const row of Object.values(b.rows)) expect(row!.length, `${l}: ${b.title}`).toBe(b.steps);
    }
  });
  it('bass and drums courses exist with exercises', () => {
    for (const inst of ['bass', 'drums']) {
      const c = COURSES.find((x) => x.instrument === inst)!;
      expect(c).toBeTruthy();
      expect(c.lessons.some((l) => l.blocks.some(isExerciseBlock))).toBe(true);
    }
  });
});

import { checkFrettedChord } from '@/features/academy/chordCheck';

describe('every chord shown or requested has a valid fingering', () => {
  it('chord diagrams and play-chord targets resolve to voicings that pass the checker', () => {
    for (const c of COURSES) {
      for (const l of c.lessons) {
        for (const b of l.blocks) {
          const items: { symbol: string; surface: 'guitar' | 'ukulele' | 'bass' }[] = [];
          if (b.type === 'chord-diagram') b.chords.forEach((symbol) => items.push({ symbol, surface: b.instrument }));
          if (b.type === 'play-chord' && b.surface !== 'piano') items.push({ symbol: b.chord, surface: b.surface });
          for (const { symbol, surface } of items) {
            const v = fretChord(symbol, surface);
            const r = checkFrettedChord(v.frets, SURFACE_TUNING[surface], symbol, surface === 'ukulele');
            expect(r.ok, `${l.id}: ${symbol} on ${surface} → ${v.frets.join(',')} (${r.message})`).toBe(true);
          }
        }
      }
    }
  });
});
