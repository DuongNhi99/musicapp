import { createLucideIcon } from 'lucide-react';

/** Lucide has no violin glyph; drawn on the same 24px grid and stroke. */
export const Violin = createLucideIcon('Violin', [
  ['path', { d: 'M9.5 9C7 9 6 11 7 13c.6 1.2.3 1.8-.6 2.8C4.5 18.5 7 22 12 22s7.5-3.5 5.6-6.2c-.9-1-1.2-1.6-.6-2.8 1-2 0-4-2.5-4', key: 'body' }],
  ['path', { d: 'M12 3v13', key: 'neck' }],
  ['path', { d: 'M10 2h4', key: 'scroll' }],
  ['path', { d: 'M10 5h4', key: 'pegs' }],
  ['path', { d: 'M10 16h4', key: 'bridge' }],
  ['path', { d: 'M9.5 9h5', key: 'shoulder' }],
]);
