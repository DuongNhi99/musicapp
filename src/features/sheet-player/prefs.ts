
/** Tiny persisted preferences (localStorage; every access guarded). */

export type PracticeMode = 'listen' | 'follow' | 'slow' | 'loop' | 'wait' | 'challenge';

export interface SheetPrefs {
  lastSampleId: string;
  mode: PracticeMode;
  speed: number;
  countIn: 0 | 1 | 2;
  metronome: boolean;
  follow: boolean;
  zoom: number;
  showKeyboard: boolean;
  /** instrument shown under the score */
  surface: 'piano' | 'lyre' | 'violin';
  /** falling-note view above the keyboard */
  showFalling: boolean;
}

const KEY = 'musora-sheet-prefs';
const RECENT_KEY = 'musora-sheet-recent';
const RECENT_MAX = 3;
/** imported files larger than this are not remembered (keeps localStorage light) */
const RECENT_MAX_CHARS = 350_000;

export const DEFAULT_PREFS: SheetPrefs = {
  lastSampleId: 'guitar-arpeggio-etude',
  mode: 'follow',
  speed: 1,
  countIn: 1,
  metronome: false,
  follow: true,
  zoom: 0.85,
  showKeyboard: true,
  surface: 'piano',
  showFalling: false,
};

export function loadPrefs(): SheetPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<SheetPrefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: SheetPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: preferences are optional */
  }
}

/* ---------------- recent imported files ---------------- */

export interface RecentImport {
  id: string;
  name: string;
  kind: 'musicxml' | 'midi';
  /** MusicXML text, or base64 for MIDI */
  data: string;
  openedAt: number;
}

export function loadRecent(): RecentImport[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as RecentImport[]) : [];
  } catch {
    return [];
  }
}

/** Remember an imported file if it is small enough. Returns the updated list. */
export function rememberImport(name: string, kind: 'musicxml' | 'midi', data: string | ArrayBuffer): RecentImport[] {
  const list = loadRecent().filter((r) => r.name !== name);
  const encoded = typeof data === 'string' ? data : toBase64(data);
  if (encoded.length > RECENT_MAX_CHARS) return list;
  const next = [{ id: `${Date.now()}`, name, kind, data: encoded, openedAt: Date.now() }, ...list].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    return next;
  } catch {
    return list;
  }
}

export function forgetImport(id: string): RecentImport[] {
  const next = loadRecent().filter((r) => r.id !== id);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
