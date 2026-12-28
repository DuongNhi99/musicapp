import type { DrumVoiceId } from '@/services/audio/instruments/DrumKit';
import type { SeqPattern } from './DrumSequencer';
import { tr } from '@/i18n';

export const SEQ_VOICES: DrumVoiceId[] = ['crash', 'ride', 'openhat', 'hihat', 'clap', 'snare', 'rim', 'tom-high', 'tom-low', 'kick'];

export function emptyPattern(steps: 4 | 8 | 16): SeqPattern {
  return { steps, grid: {}, offsets: {} };
}

/** Change resolution, keeping hits on positions that exist in both grids. */
export function resizePattern(p: SeqPattern, steps: 4 | 8 | 16): SeqPattern {
  if (p.steps === steps) return p;
  const grid: SeqPattern['grid'] = {};
  (Object.keys(p.grid) as DrumVoiceId[]).forEach((v) => {
    const row = new Array(steps).fill(0);
    p.grid[v]?.forEach((vel, i) => {
      const pos = (i / p.steps) * steps;
      if (vel && Number.isInteger(pos)) row[pos] = vel;
    });
    grid[v] = row;
  });
  return { steps, grid, offsets: {} };
}

const row = (s: string) => s.split('').map((c) => (c === 'X' ? 0.95 : c === 'x' ? 0.6 : 0));

export const PRESET_PATTERNS: { id: string; name: string; bpm: number; swing: number; pattern: SeqPattern }[] = [
  {
    id: 'rock',
    name: tr('Basic rock'),
    bpm: 96,
    swing: 0,
    pattern: { steps: 16, offsets: {}, grid: { hihat: row('X.x.X.x.X.x.X.x.'), snare: row('....X.......X...'), kick: row('X.......X.X.....') } },
  },
  {
    id: 'four-floor',
    name: tr('Four on the floor'),
    bpm: 122,
    swing: 0,
    pattern: { steps: 16, offsets: {}, grid: { openhat: row('..X...X...X...X.'), hihat: row('x.x.x.x.x.x.x.x.'), clap: row('....X.......X...'), kick: row('X...X...X...X...') } },
  },
  {
    id: 'hiphop',
    name: tr('Boom bap'),
    bpm: 88,
    swing: 0.35,
    pattern: { steps: 16, offsets: {}, grid: { hihat: row('X.x.X.x.X.x.X.xx'), snare: row('....X.......X...'), kick: row('X......X..X.....') } },
  },
  {
    id: 'shuffle',
    name: tr('Blues shuffle'),
    bpm: 92,
    swing: 0.55,
    pattern: { steps: 8, offsets: {}, grid: { ride: row('XxXxXxXx'), snare: row('..X...X.'), kick: row('X...X...') } },
  },
  {
    id: 'bossa',
    name: tr('Bossa nova'),
    bpm: 132,
    swing: 0,
    pattern: { steps: 16, offsets: {}, grid: { hihat: row('xxxxxxxxxxxxxxxx'), rim: row('X..X..X...X..X..'), kick: row('X..xX..xX..xX..x') } },
  },
  {
    id: 'metronome',
    name: tr('Quarter-note click'),
    bpm: 80,
    swing: 0,
    pattern: { steps: 4, offsets: {}, grid: { rim: row('Xxxx') } },
  },
];
