import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure Node.js supersampled PNG generator (no native image dependencies required)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function mix(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function distSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function insideRoundedRect(px, py, x, y, w, h, r) {
  const cx = Math.max(x + r, Math.min(px, x + w - r));
  const cy = Math.max(y + r, Math.min(py, y + h - r));
  const dx = px - cx;
  const dy = py - cy;
  const clampedX = px >= x + r && px <= x + w - r;
  const clampedY = py >= y + r && py <= y + h - r;
  if (clampedX && py >= y && py <= y + h) return true;
  if (clampedY && px >= x && px <= x + w) return true;
  return dx * dx + dy * dy <= r * r;
}

function renderIcon(size, { maskable = false, rounded = true } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const padScale = maskable ? 0.68 : 0.92;
  const offset = (512 * (1 - padScale)) / 2;

  const toDesign = (x, y) => [
    (x / scale - offset) / padScale,
    (y / scale - offset) / padScale,
  ];

  const candles = [
    { x: 118, y: 274, w: 28, h: 74, wickY1: 244, wickY2: 370, color: [6, 182, 212] },
    { x: 192, y: 226, w: 28, h: 86, wickY1: 196, wickY2: 336, color: [20, 184, 166] },
    { x: 266, y: 244, w: 28, h: 60, wickY1: 218, wickY2: 326, color: [244, 63, 94] },
    { x: 340, y: 162, w: 28, h: 108, wickY1: 134, wickY2: 294, color: [16, 185, 129] },
  ];

  const trendPts = [
    [98, 360],
    [184, 280],
    [252, 308],
    [396, 134],
  ];

  const arrowPts = [
    [330, 136],
    [398, 132],
    [394, 200],
  ];

  const aaOffsets = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ];

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (const [ox, oy] of aaOffsets) {
        const sx = px + ox;
        const sy = py + oy;
        const nx = sx / size;
        const ny = sy / size;

        // Outer rounded clipping when not maskable
        if (rounded && !maskable) {
          if (!insideRoundedRect(sx / scale, sy / scale, 0, 0, 512, 512, 108)) {
            continue;
          }
        }

        // Deep background gradient (#030712 -> #0f172a -> #042f2e)
        const diag = Math.min(1, Math.max(0, (nx + ny) * 0.5));
        let r = diag < 0.55 ? mix(3, 15, diag / 0.55) : mix(15, 4, (diag - 0.55) / 0.45);
        let g = diag < 0.55 ? mix(7, 23, diag / 0.55) : mix(23, 47, (diag - 0.55) / 0.45);
        let b = diag < 0.55 ? mix(18, 42, diag / 0.55) : mix(42, 46, (diag - 0.55) / 0.45);

        // Subtle cyan/emerald radial glow in center-top-right
        const glowDist = Math.hypot(nx - 0.68, ny - 0.34);
        const glow = Math.max(0, 1 - glowDist / 0.6) * 0.22;
        r = mix(r, 16, glow);
        g = mix(g, 185, glow);
        b = mix(b, 180, glow);

        const [dx, dy] = toDesign(sx, sy);

        // Subtle inner grid lines
        for (const gy of [144, 224, 304, 384]) {
          if (dx >= 88 && dx <= 424 && Math.abs(dy - gy) < 1.3) {
            r = mix(r, 30, 0.55);
            g = mix(g, 41, 0.55);
            b = mix(b, 59, 0.55);
          }
        }

        // Outer border highlight on rounded icon
        if (rounded && !maskable) {
          const inOuter = insideRoundedRect(sx / scale, sy / scale, 12, 12, 488, 488, 96);
          const inInner = insideRoundedRect(sx / scale, sy / scale, 18, 18, 476, 476, 92);
          if (inOuter && !inInner) {
            r = mix(r, 34, 0.35);
            g = mix(g, 211, 0.35);
            b = mix(b, 238, 0.35);
          }
        }

        // Candlesticks
        for (const c of candles) {
          const cx = c.x + c.w / 2;
          if (Math.abs(dx - cx) <= 3.5 && dy >= c.wickY1 && dy <= c.wickY2) {
            r = c.color[0];
            g = c.color[1];
            b = c.color[2];
          }
          if (insideRoundedRect(dx, dy, c.x, c.y, c.w, c.h, 6)) {
            r = mix(r, c.color[0], 0.9);
            g = mix(g, c.color[1], 0.9);
            b = mix(b, c.color[2], 0.9);
          }
        }

        // Trendline
        for (let i = 0; i < trendPts.length - 1; i++) {
          const d = distSegment(dx, dy, trendPts[i][0], trendPts[i][1], trendPts[i + 1][0], trendPts[i + 1][1]);
          if (d <= 10.5) {
            const t = Math.max(0, Math.min(1, (dx - 98) / 298));
            r = mix(6, 52, t);
            g = mix(182, 211, t);
            b = mix(212, 153, t);
          } else if (d <= 20) {
            const glowLine = (1 - (d - 10.5) / 9.5) * 0.25;
            r = mix(r, 34, glowLine);
            g = mix(g, 211, glowLine);
            b = mix(b, 238, glowLine);
          }
        }

        // Arrow head
        for (let i = 0; i < arrowPts.length - 1; i++) {
          const d = distSegment(dx, dy, arrowPts[i][0], arrowPts[i][1], arrowPts[i + 1][0], arrowPts[i + 1][1]);
          if (d <= 10.5) {
            r = 52;
            g = 211;
            b = 153;
          }
        }

        rAcc += r;
        gAcc += g;
        bAcc += b;
        aAcc += 255;
      }

      const idx = (py * size + px) * 4;
      buf[idx] = Math.round(rAcc / 4);
      buf[idx + 1] = Math.round(gAcc / 4);
      buf[idx + 2] = Math.round(bAcc / 4);
      buf[idx + 3] = Math.round(aAcc / 4);
    }
  }

  return encodePNG(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderIcon(512, { maskable: false, rounded: true }));
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderIcon(192, { maskable: false, rounded: true }));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), renderIcon(512, { maskable: true, rounded: false }));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180, { maskable: false, rounded: false }));
fs.writeFileSync(path.join(outDir, 'icon-1024.png'), renderIcon(1024, { maskable: false, rounded: false }));

console.log('Generated PNG icons in public/ successfully.');
