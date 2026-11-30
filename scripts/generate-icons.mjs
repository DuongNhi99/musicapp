// Rasterizes the MUSORA logo (rounded tile, amber "M" stroke, blue dot) into
// PNG icons for the PWA manifest. Zero dependencies: SDF shapes + node:zlib.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [0x10, 0x14, 0x1c], AMBER = [0xf5, 0x9e, 0x0b], BLUE = [0x38, 0xbd, 0xf8];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
function render(size, { maskable }) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 64; // logo designed on a 64 grid
  const inset = maskable ? 0.72 : 1; // keep logo inside maskable safe zone
  const off = (64 - 64 * inset) / 2;
  const P = (x, y) => [(off + x * inset) * s, (off + y * inset) * s];
  const pts = [P(18, 44), P(18, 22), P(32, 34), P(46, 22), P(46, 44)];
  const [dcx, dcy] = P(46, 46); const dr = 4 * inset * s; const w = 2.5 * inset * s;
  const radius = maskable ? 0 : 14 * s;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x + 0.5, py = y + 0.5;
    // rounded-rect coverage
    const qx = Math.max(Math.abs(px - size / 2) - (size / 2 - radius), 0), qy = Math.max(Math.abs(py - size / 2) - (size / 2 - radius), 0);
    const bgA = Math.max(0, Math.min(1, radius - Math.hypot(qx, qy) + 0.5));
    let col = [...BG];
    let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(px, py, ...pts[i], ...pts[i + 1]));
    const mA = Math.max(0, Math.min(1, w - d + 0.5));
    col = col.map((c, i) => c + (AMBER[i] - c) * mA);
    const cA = Math.max(0, Math.min(1, dr - Math.hypot(px - dcx, py - dcy) + 0.5));
    col = col.map((c, i) => c + (BLUE[i] - c) * cA);
    const o = (y * size + x) * 4; buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2]; buf[o + 3] = Math.round((maskable ? 1 : bgA) * 255);
  }
  return png(size, buf);
}
mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
for (const [name, size, maskable] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), render(size, { maskable }));
  console.log('wrote', name);
}
