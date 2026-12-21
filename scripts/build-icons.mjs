// Builds every app icon and in-app logo from the 666 Fitness badge.
// Source: assets/brand/logo-source.webp (1254×1254, transparent around a rounded badge).
// Run with `npm run icons` after replacing the source; the output in public/icons is committed.
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const SRC = path.join(root, 'assets/brand/logo-source.webp');
const OUT = path.join(root, 'public/icons');

// Measured on the source (1254×1254):
const EDGE = { x: 114, y: 112, w: 1011, h: 1029, r: 270 }; // the badge's glass edge
const BADGE = { left: 100, top: 107, width: 1040, height: 1040 }; // square around the badge
const PANEL = { left: 150, top: 150, width: 955, height: 955 }; // dark panel inside the rim
const MARK = { left: 185, top: 180, width: 860, height: 860 }; // figure, "666" and barbell only
const BACKDROP = '#0c0909'; // the panel's own near-black

const svg = (w, h, body) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);

// The source has a blocky drop shadow around the badge; cut along the glass edge instead.
const clean = await sharp(SRC)
  .ensureAlpha()
  .composite([{ input: svg(1254, 1254, `<rect x="${EDGE.x}" y="${EDGE.y}" width="${EDGE.w}" height="${EDGE.h}" rx="${EDGE.r}" fill="#fff"/>`), blend: 'dest-in' }])
  .png()
  .toBuffer();

// "any" icons and the large logo: the badge as drawn, transparent around it.
const badge = (size) => sharp(clean).extract(BADGE).resize(size, size, { kernel: 'lanczos3' });

// Small sizes (favicon, sidebar): the badge is unreadable at 32px, so crop to the figure and
// "666" and round the corners.
async function mark(size) {
  const art = await sharp(SRC).extract(MARK).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().png().toBuffer();
  const r = Math.round(size * 0.24);
  return sharp(art).composite([{ input: svg(size, size, `<rect width="${size}" height="${size}" rx="${r}" fill="#fff"/>`), blend: 'dest-in' }]);
}

// Full-bleed icons (Android maskable, iOS home screen): the panel on its own backdrop,
// edges feathered so the rim never shows, artwork scaled to `fill` of the icon width.
async function fullBleed(size, fill) {
  const inner = Math.round(size * fill);
  const feather = Math.max(2, Math.round(inner * 0.06));
  const r = Math.round(inner * 0.2);
  const side = inner - feather * 2;
  const mask = svg(inner, inner, `<filter id="f"><feGaussianBlur stdDeviation="${feather / 2}"/></filter><rect x="${feather}" y="${feather}" width="${side}" height="${side}" rx="${r}" fill="#fff" filter="url(#f)"/>`);
  const panel = await sharp(SRC).extract(PANEL).resize(inner, inner, { kernel: 'lanczos3' }).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const offset = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 3, background: BACKDROP } }).composite([{ input: panel, left: offset, top: offset }]);
}

const BADGE_GLYPH = [
  [6, 38, 8, 20],
  [16, 26, 14, 44],
  [32, 42, 32, 12],
  [66, 26, 14, 44],
  [82, 38, 8, 20],
]
  .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#fff"/>`)
  .join('');

const png = { compressionLevel: 9, palette: true, quality: 100, dither: 0.6 };
const jobs = [
  ['icon-192.png', () => badge(192).png(png)],
  ['icon-512.png', () => badge(512).png(png)],
  // Maskable: launchers crop to a circle or squircle; the artwork stays in the central 80%.
  ['maskable-512.png', async () => (await fullBleed(512, 0.86)).png(png)],
  // iOS rounds the corners itself and shows transparency as black.
  ['apple-touch-icon.png', async () => (await fullBleed(180, 1)).png(png)],
  ['favicon-32.png', async () => (await mark(32)).png({ compressionLevel: 9 })],
  // Android notification badge: only the alpha channel is used, so a plain white dumbbell.
  ['badge-96.png', () => sharp(svg(96, 96, BADGE_GLYPH)).png({ compressionLevel: 9 })],
  // In-app logo: sidebar and header mark (30–36px) and the sign-in hero (≈180px), at 2–3× density.
  ['mark-96.webp', async () => (await mark(96)).webp({ quality: 90, alphaQuality: 100 })],
  ['logo-384.webp', () => badge(384).webp({ quality: 86, alphaQuality: 100 })],
];

for (const [name, make] of jobs) {
  const info = await (await make()).toFile(path.join(OUT, name));
  console.log(`${name.padEnd(22)} ${info.width}×${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
}
