import type { Dictionary } from '..';
import { courses } from './courses';
import { tracks } from './tracks';
import { ui } from './ui';

// ui last: a lesson never overrides an interface label
const vi: Dictionary = { ...tracks, ...courses, ...ui };

export default vi;
