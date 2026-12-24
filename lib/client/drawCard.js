// Draws a workout as a picture for social media. It is made on this device and sent nowhere.

export const FORMATS = {
  // Apps put their own controls over the top and bottom of a story, so the content keeps clear.
  story: { width: 1080, height: 1920, top: 176, bottom: 164 },
  post: { width: 1080, height: 1440, top: 64, bottom: 62 },
};

const SIDE = 72;
const INK = '#ffffff';
const SOFT = '#c9c9c9';
const MUTED = '#929292';
const LINE = 'rgba(255, 255, 255, 0.1)';
const PLATES = [
  { tall: 1, fill: '#ff5a1f' },
  { tall: 1, fill: '#ff3030' },
  { tall: 0.8, fill: '#ff5a1f' },
  { tall: 0.64, fill: '#858585' },
  { tall: 0.5, fill: '#6a6a6a' },
];
const ROW = { min: 42, max: 74 };

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // the picture still works without the logo
    img.src = src;
  });

async function loadFonts(sample) {
  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue('--font-grotesk').trim() || 'sans-serif';
  const text = css.getPropertyValue('--font-geist').trim() || 'sans-serif';
  await Promise.all([`700 80px ${display}`, `400 30px ${text}`, `600 30px ${text}`].map((f) => document.fonts.load(f, sample).catch(() => {})));
  return { display: (px) => `700 ${px}px ${display}`, text: (px, weight = 400) => `${weight} ${px}px ${text}` };
}

function wrap(ctx, text, width) {
  const lines = [];
  for (const word of text.split(/\s+/)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && ctx.measureText(joined).width <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

function cut(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let short = text;
  while (short && ctx.measureText(`${short}…`).width > width) short = short.slice(0, -1);
  return `${short.trimEnd()}…`;
}

/** The size at which one line of text fits, never below `min`. */
function shrink(ctx, font, text, width, size, min) {
  while (size > min) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= width) break;
    size -= 1;
  }
  return size;
}

/** The largest size at which the title fits its lines. */
function fitTitle(ctx, font, text, width, { from, to, lines }) {
  for (let size = from; ; size -= 4) {
    ctx.font = font(size);
    const all = wrap(ctx, text, width);
    if (all.length <= lines && all.every((l) => ctx.measureText(l).width <= width)) return { size, lines: all };
    if (size <= to) return { size, lines: [...all.slice(0, lines - 1), all.slice(lines - 1).join(' ')].map((l) => cut(ctx, l, width)) };
  }
}

function box(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
}

function write(ctx, text, x, y, { font, fill = INK, align = 'left' }) {
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

/** The total sits on a bar that runs off both edges, with a pair of plates for each exercise (up to five). */
function drawLift(ctx, font, { headline, plates }, W, y, h) {
  const mid = W / 2;
  const cy = y + h / 2;
  const inner = 300;
  box(ctx, 0, cy - 6, W, 12, 0, '#4a4a4a');
  for (const side of [-1, 1]) {
    box(ctx, mid + side * (inner - 13) - 6, cy - 24, 12, 48, 5, '#858585');
    PLATES.slice(0, Math.min(PLATES.length, Math.max(1, plates))).forEach((p, i) => {
      box(ctx, mid + side * (inner + 18 + i * 44) - 18, cy - (h * p.tall) / 2, 36, h * p.tall, 12, p.fill);
    });
  }
  const room = (inner - 40) * 2;
  let size = Math.round(h * 0.58);
  const widths = () => {
    ctx.font = font.display(size);
    const value = ctx.measureText(headline.value).width;
    ctx.font = font.display(size * 0.42);
    return { value, unit: ctx.measureText(headline.unit).width, gap: size * 0.12 };
  };
  let w = widths();
  while (w.value + w.gap + w.unit > room && size > 40) {
    size -= 4;
    w = widths();
  }
  const left = mid - (w.value + w.gap + w.unit) / 2;
  const base = cy - 14 - size * 0.18; // clear of the bar, comma included
  write(ctx, headline.value, left, base, { font: font.display(size) });
  write(ctx, headline.unit, left + w.value + w.gap, base, { font: font.display(size * 0.42), fill: SOFT });
  write(ctx, headline.label, mid, cy + 58, { font: font.text(32), fill: SOFT, align: 'center' });
}

function drawStats(ctx, font, stats, W, y, big) {
  const col = (W - SIDE * 2) / Math.max(3, stats.length);
  const size = Math.min(...stats.map((s, i) => shrink(ctx, font.display, s.value, col - (i ? 48 : 22), big ? 72 : 56, 30)));
  stats.forEach((s, i) => {
    const x = SIDE + col * i + (i ? 26 : 0);
    if (i) box(ctx, SIDE + col * i, y + 6, 2, big ? 116 : 90, 0, LINE);
    write(ctx, s.value, x, y + (big ? 66 : 50), { font: font.display(size) });
    write(ctx, s.label, x, y + (big ? 114 : 90), { font: font.text(big ? 30 : 27), fill: MUTED });
  });
}

function drawRows(ctx, font, rows, hidden, W, y, rowH) {
  const size = Math.round(Math.min(34, rowH * 0.6));
  const small = { font: font.text(23), fill: MUTED };
  ctx.font = font.text(size, 600);
  const setsX = W - SIDE - Math.max(150, ...rows.map((r) => ctx.measureText(r.best).width)) - 48;
  write(ctx, 'Exercise', SIDE, y + 20, small);
  write(ctx, 'Sets', setsX, y + 20, { ...small, align: 'right' });
  write(ctx, 'Best set', W - SIDE, y + 20, { ...small, align: 'right' });
  y += 40;
  const line = (i) => box(ctx, SIDE, y + rowH * i, W - SIDE * 2, 1.5, 0, LINE);
  rows.forEach((r, i) => {
    line(i);
    const base = y + rowH * (i + 0.5) + size * 0.35;
    const tag = r.record ? size * 1.75 : 0;
    const room = setsX - SIDE - 56 - tag;
    const nameFont = font.text(shrink(ctx, (px) => font.text(px, 600), r.name, room, size, size * 0.78), 600);
    ctx.font = nameFont;
    const name = cut(ctx, r.name, room);
    const end = SIDE + ctx.measureText(name).width;
    write(ctx, name, SIDE, base, { font: nameFont });
    if (r.record) {
      const h = size * 1.06;
      box(ctx, end + 12, y + rowH * (i + 0.5) - h / 2, size * 1.6, h, 7, 'rgba(255, 90, 31, 0.2)');
      write(ctx, 'PR', end + 12 + size * 0.8, base - size * 0.07, { font: font.text(size * 0.72, 600), fill: '#ff7a45', align: 'center' });
    }
    write(ctx, String(r.sets), setsX, base, { font: font.text(size), fill: SOFT, align: 'right' });
    write(ctx, r.best, W - SIDE, base, { font: font.text(size, 600), align: 'right' });
  });
  if (hidden) {
    line(rows.length);
    write(ctx, `and ${hidden} more ${hidden === 1 ? 'exercise' : 'exercises'}`, SIDE, y + rowH * (rows.length + 0.5) + size * 0.35, { font: font.text(size), fill: MUTED });
  }
}

/** Resolves to a PNG blob. `card` comes from shareCard(). */
export async function drawCard(card, { format = 'story', details = true, brand = '666 Fitness' } = {}) {
  const { width: W, height: H, top, bottom } = FORMATS[format];
  const [font, logo] = await Promise.all([loadFonts(JSON.stringify(card) + brand), loadImage('/icons/icon-192.png')]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, W, H);
  // Stage light from above, as on the coach page
  const light = ctx.createRadialGradient(W / 2, -H * 0.12, 0, W / 2, -H * 0.12, H * 0.72);
  light.addColorStop(0, 'rgba(255, 90, 31, 0.42)');
  light.addColorStop(0.5, 'rgba(255, 48, 48, 0.12)');
  light.addColorStop(1, 'rgba(255, 48, 48, 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);

  const list = details && card.rows.length > 0;
  const inner = W - SIDE * 2;
  const title = fitTitle(ctx, font.display, card.title, inner, list ? { from: 104, to: 60, lines: 2 } : { from: 148, to: 72, lines: 3 });
  const titleH = title.lines.length * title.size * 1.04;
  const headH = 96;
  const statsH = list ? 96 : 122;
  const height = H - top - bottom;

  // Many exercises: the bar gives up height first, then the last rows become "and n more".
  let liftH = list ? 250 : 380;
  let gap = list ? 40 : 72;
  let shown = [];
  let rowH = 0;
  if (list) {
    const room = () => height - headH - titleH - liftH - statsH - 40 - gap * 4;
    const n = card.rows.length;
    while (room() / n < 48 && liftH > 180) liftH -= 10;
    while (room() / n < ROW.min && gap > 30) gap -= 2;
    rowH = Math.min(ROW.max, Math.max(ROW.min, room() / n));
    const fits = Math.floor((room() + 1) / rowH);
    shown = card.rows.slice(0, n > fits ? fits - 1 : n);
    const spare = room() - rowH * Math.min(n, fits);
    liftH += Math.min(110, spare * 0.4);
    gap += Math.max(0, room() - rowH * Math.min(n, fits)) / 4;
  } else gap = (height - headH - titleH - liftH - statsH) / 3;

  let y = top;
  if (logo) ctx.drawImage(logo, SIDE - 4, y, headH, headH);
  write(ctx, brand, SIDE + (logo ? headH + 18 : 0), y + headH / 2 + 13, { font: font.display(36) });
  write(ctx, card.date, W - SIDE, y + headH / 2 + 11, { font: font.text(30), fill: SOFT, align: 'right' });
  y += headH + gap;
  title.lines.forEach((l, i) => write(ctx, l, SIDE - 3, y + title.size * (0.8 + i * 1.04), { font: font.display(title.size) }));
  y += titleH + gap;
  drawLift(ctx, font, { headline: card.headline, plates: card.rows.length }, W, y, liftH);
  y += liftH + gap;
  drawStats(ctx, font, card.stats, W, y, !list);
  if (list) drawRows(ctx, font, shown, card.rows.length - shown.length, W, y + statsH + gap, rowH);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be made.'))), 'image/png'));
}
