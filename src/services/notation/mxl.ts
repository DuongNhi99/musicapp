import { descendants, parseXml } from './xml';
import { tr } from '@/i18n';

/**
 * Reads compressed MusicXML (.mxl): a ZIP archive whose META-INF/container.xml
 * names the score file. Uses the platform's DecompressionStream, so no ZIP
 * library is needed. Only what .mxl requires is supported (stored/deflated
 * entries; no encryption, no ZIP64).
 */

export class MxlError extends Error {}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const DAMAGED = tr('This .mxl file is damaged or incomplete. Try exporting it again.');

interface ZipEntry {
  name: string;
  flags: number;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

/** Extract the main score of an .mxl archive as MusicXML text. */
export async function extractMxl(buf: ArrayBuffer, maxBytes: number): Promise<string> {
  try {
    const entries = readDirectory(buf);
    const byName = new Map(entries.map((e) => [e.name, e]));
    const container = byName.get('META-INF/container.xml');
    let score = container && byName.get(rootFile(decodeText(await readEntry(buf, container, maxBytes))) ?? '');
    // Some exporters omit or botch the container: use the first score-like file.
    score ??= entries.find((e) => /\.(musicxml|xml)$/i.test(e.name) && !/^(META-INF|__MACOSX)\//i.test(e.name));
    if (!score) throw new MxlError(tr('No MusicXML score was found inside this .mxl file.'));
    return decodeText(await readEntry(buf, score, maxBytes));
  } catch (e) {
    // DataView reads past the end of a truncated file
    if (e instanceof RangeError) throw new MxlError(DAMAGED);
    throw e;
  }
}

/** Path of the MusicXML root file; other root files (e.g. a PDF) are skipped. */
function rootFile(containerXml: string): string | undefined {
  try {
    const files = descendants(parseXml(containerXml), 'rootfile');
    const main = files.find((f) => {
      const type = f.getAttribute('media-type');
      return !type || type.includes('musicxml');
    });
    return main?.getAttribute('full-path') ?? undefined;
  } catch {
    return undefined; // malformed container: the caller falls back to a name search
  }
}

function readDirectory(buf: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buf);
  // The end record is 22 bytes plus an optional comment of up to 65535 bytes.
  let end = buf.byteLength - 22;
  const stop = Math.max(0, end - 0xffff);
  while (end >= stop && view.getUint32(end, true) !== EOCD_SIG) end--;
  if (end < stop) throw new MxlError(DAMAGED);

  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== CENTRAL_SIG) throw new MxlError(DAMAGED);
    const nameLength = view.getUint16(p + 28, true);
    entries.push({
      flags: view.getUint16(p + 8, true),
      method: view.getUint16(p + 10, true),
      compressedSize: view.getUint32(p + 20, true),
      size: view.getUint32(p + 24, true),
      localOffset: view.getUint32(p + 42, true),
      name: new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLength)),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return entries;
}

async function readEntry(buf: ArrayBuffer, entry: ZipEntry, maxBytes: number): Promise<Uint8Array> {
  if (entry.flags & 1) throw new MxlError(tr('This .mxl file is password-protected and can’t be opened.'));
  const view = new DataView(buf);
  const o = entry.localOffset;
  if (view.getUint32(o, true) !== LOCAL_SIG) throw new MxlError(DAMAGED);
  const start = o + 30 + view.getUint16(o + 26, true) + view.getUint16(o + 28, true);
  const data = new Uint8Array(buf, start, entry.compressedSize);

  let out: Uint8Array;
  if (entry.method === 0) out = data;
  else if (entry.method === 8) out = await inflate(data, maxBytes);
  else throw new MxlError(tr('This .mxl file uses an unsupported compression method.'));
  if (out.length > maxBytes) throw tooLarge(maxBytes);
  if (out.length !== entry.size) throw new MxlError(DAMAGED);
  return out;
}

const tooLarge = (maxBytes: number) => new MxlError(tr('The score inside this file is larger than {maxBytes} MB — too big for the in-browser player.', { maxBytes: Math.round(maxBytes / 1024 / 1024) }));

/** Inflate raw deflate data, stopping as soon as the output exceeds the limit. */
async function inflate(data: Uint8Array<ArrayBuffer>, maxBytes: number): Promise<Uint8Array> {
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream('deflate-raw');
  } catch {
    throw new MxlError(tr('This browser can’t open compressed .mxl files. Update it, or export uncompressed MusicXML (.musicxml) instead.'));
  }
  const reader = new Blob([data]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new MxlError(DAMAGED);
    });
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      void reader.cancel().catch(() => undefined);
      throw tooLarge(maxBytes);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** MusicXML is UTF-8 or, from some older exporters, UTF-16 with a byte-order mark. */
function decodeText(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}
