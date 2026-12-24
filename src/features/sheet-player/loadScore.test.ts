import { describe, expect, it } from 'vitest';
import { loadFile, loadRecentImport } from './loadScore';
import odeXml from '/public/sheet/ode-to-joy.musicxml?raw';

type Entry = { name: string; text: string; store?: boolean };
const enc = new TextEncoder();

async function deflate(data: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
}

/** Minimal ZIP writer (CRC left at 0; the reader checks sizes only). */
async function zip(entries: Entry[], flags = 0): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const raw = enc.encode(e.text);
    const data = e.store ? raw : await deflate(raw);
    const local = new Uint8Array(30 + name.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(26, name.length, true);
    local.set(name, 30);
    const dir = new Uint8Array(46 + name.length);
    const d = new DataView(dir.buffer);
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(8, flags, true);
    d.setUint16(10, e.store ? 0 : 8, true);
    d.setUint32(20, data.length, true);
    d.setUint32(24, raw.length, true);
    d.setUint16(28, name.length, true);
    d.setUint32(42, offset, true);
    dir.set(name, 46);
    parts.push(local, data);
    central.push(dir);
    offset += local.length + data.length;
  }
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, entries.length, true);
  v.setUint16(10, entries.length, true);
  v.setUint32(12, central.reduce((a, c) => a + c.length, 0), true);
  v.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...central, end] as BlobPart[]).arrayBuffer());
}

const container = (path: string): Entry => ({
  name: 'META-INF/container.xml',
  text: `<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.pdf" media-type="application/pdf"/><rootfile full-path="${path}" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>`,
});
const load = async (entries: Entry[], name = 'song.mxl', flags = 0) => loadFile(new File([await zip(entries, flags)], name));

describe('.mxl import', () => {
  it('opens the score named by the container and matches the uncompressed file', async () => {
    const { loaded, raw } = await load([container('scores/main.xml'), { name: 'decoy.xml', text: '<nope/>' }, { name: 'scores/main.xml', text: odeXml }]);
    const plain = await loadFile(new File([odeXml], 'song.musicxml'));
    expect(loaded.score).toEqual(plain.loaded.score);
    expect(raw).toEqual({ kind: 'musicxml', data: loaded.xml });
    const reopened = loadRecentImport({ id: '1', name: 'song.mxl', kind: 'musicxml', data: raw.data as string, openedAt: 0 });
    expect(reopened.score).toEqual(loaded.score);
  });

  it('handles stored entries, a missing container and a misnamed extension', async () => {
    const { loaded } = await load([{ name: 'song.musicxml', text: odeXml, store: true }], 'song.xml');
    expect(loaded.score.notes.length).toBeGreaterThan(8);
  });

  it('explains archives without a score, protected, damaged and non-ZIP files', async () => {
    await expect(load([{ name: 'readme.txt', text: 'hi' }])).rejects.toThrow(/No MusicXML score/);
    await expect(load([container('a.xml'), { name: 'a.xml', text: odeXml }], 'a.mxl', 1)).rejects.toThrow(/password/);
    const whole = await zip([{ name: 'a.xml', text: odeXml }]);
    await expect(loadFile(new File([whole.slice(0, 400)], 'a.mxl'))).rejects.toThrow(/damaged/);
    const corrupt = whole.slice();
    corrupt.fill(0xff, 40, 200);
    await expect(loadFile(new File([corrupt], 'a.mxl'))).rejects.toThrow(/damaged/);
    await expect(loadFile(new File(['hello'], 'a.mxl'))).rejects.toThrow(/compressed MusicXML/);
  });

  it('refuses scores that unpack beyond the size limit', async () => {
    await expect(load([{ name: 'a.xml', text: ' '.repeat(9 * 1024 * 1024) }])).rejects.toThrow(/larger than 8 MB/);
  });
});
