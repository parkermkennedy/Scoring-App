// Draws the app icon set from simple shapes, with no image libraries needed.
// Run with: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const FELT = [31, 106, 78];
const FELT_LIGHT = [44, 128, 96];
const CREAM = [247, 242, 230];
const GOLD = [227, 179, 65];
const GOLD_DARK = [58, 42, 5];

/** A spade, in a square running from -1 to 1 with y pointing down. */
function inSpade(x, y) {
  const lobe = (cx) => (x - cx) ** 2 + (y - 0.1) ** 2 < 0.275 ** 2;
  // Stops where it meets the lobes so no corner pokes out past their curve.
  const point = y >= -0.58 && y <= 0.02 && Math.abs(x) <= (0.5 * (y + 0.58)) / 0.6;
  const stem = y >= 0.16 && y <= 0.58 && Math.abs(x) <= 0.035 + 0.19 * ((y - 0.16) / 0.42) ** 1.7;
  return lobe(0.25) || lobe(-0.25) || point || stem;
}

/** Colour and opacity at a point, for the given layers. */
function sample(x, y, { background, puck, mono, scale }) {
  let color = null;
  if (background) {
    const glow = Math.max(0, 1 - Math.hypot(x, y + 0.25) / 1.25);
    color = FELT.map((c, i) => c + (FELT_LIGHT[i] - c) * glow);
  }
  const sx = x / scale;
  const sy = (y + 0.02 * scale) / scale;
  if (inSpade(sx, sy)) color = mono ? [255, 255, 255] : CREAM;
  if (puck) {
    const d = Math.hypot(sx - 0.47, sy - 0.43);
    if (d < 0.25) color = d < 0.205 ? GOLD : CREAM;
    // A "D" on the dealer puck.
    const dx = sx - 0.445;
    const dy = sy - 0.43;
    const bowl = dx >= 0 && Math.hypot(dx, dy) < 0.115 && Math.hypot(dx, dy) > 0.062;
    const bar = dx >= -0.05 && dx <= 0 && Math.abs(dy) < 0.115;
    const caps = dx >= 0 && dx <= 0.01 && Math.abs(dy) < 0.115 && Math.abs(dy) > 0.062;
    if (bowl || bar || caps) color = GOLD_DARK;
  }
  return color;
}

function render(size, layers) {
  const SS = 4;
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, hits = 0;
      for (let j = 0; j < SS; j++) {
        for (let i = 0; i < SS; i++) {
          const color = sample(((px + (i + 0.5) / SS) / size) * 2 - 1, ((py + (j + 0.5) / SS) / size) * 2 - 1, layers);
          if (!color) continue;
          r += color[0]; g += color[1]; b += color[2]; hits++;
        }
      }
      const o = (py * size + px) * 4;
      if (hits) {
        pixels[o] = Math.round(r / hits);
        pixels[o + 1] = Math.round(g / hits);
        pixels[o + 2] = Math.round(b / hits);
        pixels[o + 3] = Math.round((hits / (SS * SS)) * 255);
      }
    }
  }
  return encodePng(size, pixels);
}

function encodePng(size, rgba) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const files = {
  // App icon for iOS, and the base for the web icons.
  'assets/icon.png': render(1024, { background: true, puck: true, scale: 1.12 }),
  // Android adaptive icon: artwork kept inside the central safe zone, on a separate background.
  'assets/android-icon-foreground.png': render(1024, { puck: true, scale: 0.68 }),
  'assets/android-icon-background.png': render(512, { background: true, scale: 0 }),
  'assets/android-icon-monochrome.png': render(1024, { mono: true, scale: 0.68 }),
  'assets/splash-icon.png': render(1024, { puck: true, scale: 1.0 }),
  // Home-screen icons for the web app. The maskable one leaves room for the phone to crop it into a circle.
  'public/icon-512.png': render(512, { background: true, puck: true, scale: 1.12 }),
  'public/icon-192.png': render(192, { background: true, puck: true, scale: 1.12 }),
  'public/icon-maskable-512.png': render(512, { background: true, puck: true, scale: 0.82 }),
  'public/apple-touch-icon.png': render(180, { background: true, puck: true, scale: 1.12 }),
  'assets/favicon.png': render(64, { background: true, scale: 1.3 }),
};
for (const [path, png] of Object.entries(files)) {
  writeFileSync(path, png);
  console.log(`${path}  ${(png.length / 1024).toFixed(0)} KB`);
}
