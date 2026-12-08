// Generates media/icon.png (128x128): dark rounded square, accent clock + stats bars.
// Pure Node: no dependencies, hand-rolled PNG encoder.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const OUT = 128;
const SS = 4; // supersampling
const W = OUT * SS;

const px = new Float32Array(W * W * 4);

function blend(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 4;
  const ia = 1 - a;
  px[i] = r * a + px[i] * ia;
  px[i + 1] = g * a + px[i + 1] * ia;
  px[i + 2] = b * a + px[i + 2] * ia;
  px[i + 3] = Math.min(1, a + px[i + 3] * ia);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const ACCENT = hex('#4daafc');
const LIGHT = hex('#e6edf3');

// rounded-rect background with vertical gradient
const RAD = W * 0.22;
const top = hex('#1c2433');
const bot = hex('#10141c');
for (let y = 0; y < W; y++) {
  const t = y / W;
  const c = top.map((v, i) => v + (bot[i] - v) * t);
  for (let x = 0; x < W; x++) {
    // rounded rect coverage
    const dx = Math.max(RAD - x, x - (W - 1 - RAD), 0);
    const dy = Math.max(RAD - y, y - (W - 1 - RAD), 0);
    const d = Math.hypot(dx, dy);
    const cov = Math.min(Math.max(RAD + 0.5 - d, 0), 1);
    if (cov > 0) blend(x, y, c[0], c[1], c[2], cov);
  }
}

function fillCircle(cx, cy, r, color, thickness) {
  const x0 = Math.floor(cx - r - 2), x1 = Math.ceil(cx + r + 2);
  const y0 = Math.floor(cy - r - 2), y1 = Math.ceil(cy + r + 2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const cov = thickness
        ? Math.min(Math.max(thickness / 2 + 0.75 - Math.abs(d - r), 0), 1)
        : Math.min(Math.max(r + 0.5 - d, 0), 1);
      if (cov > 0) blend(x, y, color[0], color[1], color[2], cov);
    }
  }
}

function fillSegment(x0, y0, x1, y1, w, color) {
  const minX = Math.floor(Math.min(x0, x1) - w), maxX = Math.ceil(Math.max(x0, x1) + w);
  const minY = Math.floor(Math.min(y0, y1) - w), maxY = Math.ceil(Math.max(y0, y1) + w);
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let t = len2 ? ((x - x0) * dx + (y - y0) * dy) / len2 : 0;
      t = Math.min(Math.max(t, 0), 1);
      const d = Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy));
      const cov = Math.min(Math.max(w / 2 + 0.75 - d, 0), 1);
      if (cov > 0) blend(x, y, color[0], color[1], color[2], cov);
    }
  }
}

function fillRoundBar(cx, baseY, w, h, r, color) {
  const x0 = cx - w / 2;
  for (let y = Math.floor(baseY - h); y <= baseY; y++) {
    for (let x = Math.floor(x0); x <= Math.ceil(x0 + w); x++) {
      const dx = Math.max(x0 + r - x, x - (x0 + w - r), 0);
      const dy = Math.max(baseY - h + r - y, 0);
      const d = Math.hypot(dx, dy);
      const cov = Math.min(Math.max(r + 0.5 - d, 0), 1);
      if (cov > 0) blend(x, y, color[0], color[1], color[2], cov);
    }
  }
}

// clock
const CX = W / 2, CY = W * 0.37, R = W * 0.24;
fillCircle(CX, CY, R, ACCENT, W * 0.045);
fillSegment(CX, CY, CX, CY - R * 0.62, W * 0.038, LIGHT); // minute hand
fillSegment(CX, CY, CX + R * 0.42, CY + R * 0.2, W * 0.038, LIGHT); // hour hand
fillCircle(CX, CY, W * 0.028, LIGHT);

// stats bars
const baseY = W * 0.88, bw = W * 0.085;
const bars = [0.1, 0.16, 0.075];
const gap = W * 0.115;
bars.forEach((hFrac, i) => {
  const cx = CX + (i - 1) * gap;
  const col = i === 1 ? ACCENT : [ACCENT[0], ACCENT[1], ACCENT[2]];
  fillRoundBar(cx, baseY, bw, W * hFrac, bw * 0.3, i === 1 ? LIGHT : ACCENT);
});

// downsample SS x SS -> OUT and encode PNG
const out = Buffer.alloc(OUT * OUT * 4);
for (let y = 0; y < OUT; y++) {
  for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const i = ((y * SS + sy) * W + (x * SS + sx)) * 4;
        const al = px[i + 3];
        r += px[i] * al; g += px[i + 1] * al; b += px[i + 2] * al; a += al;
      }
    }
    const n = SS * SS;
    const o = (y * OUT + x) * 4;
    out[o] = a ? Math.round((r / a) * 255) : 0;
    out[o + 1] = a ? Math.round((g / a) * 255) : 0;
    out[o + 2] = a ? Math.round((b / a) * 255) : 0;
    out[o + 3] = Math.round((a / n) * 255);
  }
}

// PNG encode
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT, 0);
ihdr.writeUInt32BE(OUT, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc(OUT * (OUT * 4 + 1));
for (let y = 0; y < OUT; y++) {
  raw[y * (OUT * 4 + 1)] = 0;
  out.copy(raw, y * (OUT * 4 + 1) + 1, y * OUT * 4, (y + 1) * OUT * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.writeFileSync(path.join(__dirname, '..', 'media', 'icon.png'), png);
console.log('icon.png written:', png.length, 'bytes');
