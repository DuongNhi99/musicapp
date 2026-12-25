import { createLucideIcon } from 'lucide-react';

/** Lucide has no lyre/harp glyph; drawn on the same 24px grid and stroke. */
export const Lyre = createLucideIcon('Lyre', [
  ['path', { d: 'M9 20C4 17 3 12 5.5 8.5 6.5 7 6.5 5 5 3', key: 'arm-l' }],
  ['path', { d: 'M15 20c5-3 6-8 3.5-11.5C17.5 7 17.5 5 19 3', key: 'arm-r' }],
  ['path', { d: 'M5.5 7h13', key: 'yoke' }],
  ['path', { d: 'M8 20h8', key: 'base' }],
  ['path', { d: 'M9.5 7v10', key: 's1' }],
  ['path', { d: 'M12 7v10', key: 's2' }],
  ['path', { d: 'M14.5 7v10', key: 's3' }],
]);
