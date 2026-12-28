import { parseMusicXml } from '@/services/notation/musicxml';
import { extractMxl, MxlError } from '@/services/notation/mxl';
import { midiToPlaybackScore } from '@/services/midi/midiToPlaybackScore';
import type { PlaybackScore } from '@/services/notation/types';
import { generateSightReading, type SightLevel } from '@/services/notation/sightReading';
import type { SampleScore } from './catalog';
import { fromBase64, type RecentImport } from './prefs';
import { tr } from '@/i18n';

export interface LoadedScore {
  /** stable id: sample id, or `import:<name>` */
  id: string;
  score: PlaybackScore;
  /** MusicXML for the notation renderer; null for MIDI (piano roll only) */
  xml: string | null;
  origin: { kind: 'sample'; sample: SampleScore } | { kind: 'import'; name: string } | { kind: 'generated'; name: string; level: SightLevel };
}

export class ImportError extends Error {}

const MAX_BYTES = 8 * 1024 * 1024;

export async function loadSample(sample: SampleScore): Promise<LoadedScore> {
  const res = await fetch(sample.file);
  if (!res.ok) throw new ImportError(tr("Could not load “{title}” (HTTP {status}). If you're offline, open the app once online so samples are cached.", { title: sample.title, status: res.status }));
  if (sample.format === 'midi') {
    const buf = await res.arrayBuffer();
    return { id: sample.id, score: midiToPlaybackScore(buf, sample.title), xml: null, origin: { kind: 'sample', sample } };
  }
  const xml = await res.text();
  const parsed = parseMusicXml(xml);
  // the file's own title and composer are English; show the catalog's
  const score = { ...parsed, title: sample.title, composer: parsed.composer && tr(parsed.composer) };
  return { id: sample.id, score, xml, origin: { kind: 'sample', sample } };
}

/** A freshly generated sight-reading melody (new seed each call). */
export function loadSightReading(level: SightLevel): LoadedScore {
  const seed = Math.floor(Math.random() * 1e9);
  const p = generateSightReading(level, seed);
  return { id: `sight:${level}:${seed}`, score: parseMusicXml(p.xml), xml: p.xml, origin: { kind: 'generated', name: p.title, level } };
}

export type ImportedRaw = { kind: 'musicxml'; data: string } | { kind: 'midi'; data: ArrayBuffer };

/** Read and parse a user-chosen file. Throws ImportError with a friendly message. */
export async function loadFile(file: File): Promise<{ loaded: LoadedScore; raw: ImportedRaw }> {
  const name = file.name;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (file.size > MAX_BYTES) throw new ImportError(tr('That file is larger than 8 MB — too big for the in-browser player.'));
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  const isZip = head[0] === 0x50 && head[1] === 0x4b; // "PK"
  const isMidi = head[0] === 0x4d && head[1] === 0x54 && head[2] === 0x68 && head[3] === 0x64; // "MThd"
  const base = name.replace(/\.[^.]+$/, '');
  if (isMidi || ext === 'mid' || ext === 'midi') {
    if (!isMidi) throw new ImportError(tr('This doesn’t look like a Standard MIDI File (missing “MThd” header).'));
    const score = midiToPlaybackScore(buf, base);
    return { loaded: { id: `import:${name}`, score, xml: null, origin: { kind: 'import', name } }, raw: { kind: 'midi', data: buf } };
  }
  if (ext !== 'musicxml' && ext !== 'xml' && ext !== 'mxl') throw new ImportError(tr('Unsupported file type. Import MusicXML (.musicxml / .xml / .mxl) or MIDI (.mid / .midi).'));
  if (ext === 'mxl' && !isZip) throw new ImportError(tr('This doesn’t look like a compressed MusicXML file. Try exporting it again.'));
  const xml = isZip ? await unpackMxl(buf) : new TextDecoder('utf-8').decode(buf);
  const score = parseMusicXml(xml);
  if (score.title === tr('Untitled score')) score.title = base;
  return { loaded: { id: `import:${name}`, score, xml, origin: { kind: 'import', name } }, raw: { kind: 'musicxml', data: xml } };
}

async function unpackMxl(buf: ArrayBuffer): Promise<string> {
  try {
    return await extractMxl(buf, MAX_BYTES);
  } catch (e) {
    throw e instanceof MxlError ? new ImportError(e.message) : e;
  }
}

export function loadRecentImport(r: RecentImport): LoadedScore {
  const base = r.name.replace(/\.[^.]+$/, '');
  if (r.kind === 'midi') {
    return { id: `import:${r.name}`, score: midiToPlaybackScore(fromBase64(r.data), base), xml: null, origin: { kind: 'import', name: r.name } };
  }
  const score = parseMusicXml(r.data);
  if (score.title === tr('Untitled score')) score.title = base;
  return { id: `import:${r.name}`, score, xml: r.data, origin: { kind: 'import', name: r.name } };
}
