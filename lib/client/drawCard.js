// Draws a card from lib/calc/shareCards.js as a picture for social media. It is made on this
// device and sent nowhere.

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
const ORANGE = '#ff5a1f';
const HEAD = 96;
const CAPTION = 48;
const ROW = { min: 42, max: 74 };
const TIER = { bronze: '#c98243', silver: '#b9c0c8', gold: '#f0b429' };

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

/** The headline sits on a bar that runs off both edges, with up to five pairs of plates. */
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
  const small = font.text(shrink(ctx, font.text, headline.label, room, 32, 24));
  ctx.font = small;
  write(ctx, cut(ctx, headline.label, room), mid, cy + 58, { font: small, fill: SOFT, align: 'center' });
}

/** Without a bar: the figure on its own, in line with the title. */
function drawNumber(ctx, font, { value, unit, label }, W, y, h) {
  let size = Math.min(300, Math.round((h - 48) / 0.93));
  const width = () => {
    ctx.font = font.display(size);
    const v = ctx.measureText(value).width;
    ctx.font = font.display(size * 0.42);
    return [v, ctx.measureText(unit).width];
  };
  let [v, u] = width();
  while (v + u + size * 0.12 > W - SIDE * 2 && size > 40) {
    size -= 4;
    [v, u] = width();
  }
  const base = y + size * 0.76;
  write(ctx, value, SIDE - size * 0.03, base, { font: font.display(size) });
  write(ctx, unit, SIDE + v + size * 0.12, base, { font: font.display(size * 0.42), fill: SOFT });
  const small = shrink(ctx, font.text, label, W - SIDE * 2, 34, 24);
  // Below the tail of a comma or a slash, which grows with the number
  write(ctx, label, SIDE, base + 36 + size * 0.17, { font: font.text(small), fill: SOFT });
}

function drawStats(ctx, font, stats, W, y, big) {
  const col = (W - SIDE * 2) / Math.max(3, stats.length);
  const size = Math.min(...stats.map((s, i) => shrink(ctx, font.display, s.value, col - (i ? 48 : 22), big ? 72 : 56, 30)));
  const small = Math.min(...stats.map((s, i) => shrink(ctx, font.text, s.label, col - (i ? 36 : 12), big ? 30 : 27, 20)));
  stats.forEach((s, i) => {
    const x = SIDE + col * i + (i ? 26 : 0);
    if (i) box(ctx, SIDE + col * i, y + 6, 2, big ? 116 : 90, 0, LINE);
    write(ctx, s.value, x, y + (big ? 66 : 50), { font: font.display(size) });
    write(ctx, s.label, x, y + (big ? 114 : 90), { font: font.text(small), fill: MUTED });
  });
}

/** Round steps for up to four grid lines around the values. */
function scale(values, fromZero) {
  let lo = fromZero ? 0 : Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) [lo, hi] = [fromZero ? 0 : lo - 1, hi + 1];
  const rough = (hi - lo) / 3;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * ten).find((n) => n >= rough - 1e-9);
  const bottom = Math.floor(lo / step + 1e-9) * step;
  const ticks = [];
  for (let v = bottom; ticks.length < 7; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
    if (v >= hi - 1e-9) break;
  }
  return ticks;
}

/** Caption, grid and the two dates under it. Returns the room for the marks and how to place a value. */
function drawAxes(ctx, font, fig, ticks, W, y, h) {
  const small = { font: font.text(26), fill: MUTED };
  write(ctx, fig.caption, SIDE, y + 26, { ...small, fill: SOFT });
  const labels = ticks.map((t) => t.toLocaleString('en-US'));
  ctx.font = small.font;
  const left = SIDE + Math.max(...labels.map((l) => ctx.measureText(l).width)) + 20;
  const top = y + CAPTION + 16;
  const bottom = y + h - 50;
  const place = (v) => bottom - ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (bottom - top);
  ticks.forEach((t, i) => {
    box(ctx, left, place(t) - 1, W - SIDE - left, 2, 0, LINE);
    write(ctx, labels[i], left - 20, place(t) + 9, { ...small, align: 'right' });
  });
  write(ctx, fig.from, left, y + h - 6, small);
  write(ctx, fig.to, W - SIDE, y + h - 6, { ...small, align: 'right' });
  return { left, right: W - SIDE, bottom, place };
}

function dot(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLine(ctx, font, fig, W, y, h) {
  const ticks = scale(fig.points.flatMap((p) => (p.dot == null ? [p.y] : [p.y, p.dot])));
  const area = drawAxes(ctx, font, fig, ticks, W, y, h);
  const end = fig.points[fig.points.length - 1].x || 1;
  const left = area.left + 14;
  const at = (p, v = p.y) => [left + (p.x / end) * (area.right - 14 - left), area.place(v)];
  if (fig.points.length <= 120) for (const p of fig.points) if (p.dot != null) dot(ctx, ...at(p, p.dot), 5, '#7c7c7c');
  const trace = () => {
    ctx.beginPath();
    fig.points.forEach((p, i) => (i ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p))));
  };
  trace();
  ctx.lineTo(at(fig.points[fig.points.length - 1])[0], area.bottom);
  ctx.lineTo(left, area.bottom);
  ctx.closePath();
  const fade = ctx.createLinearGradient(0, y + CAPTION, 0, area.bottom);
  fade.addColorStop(0, 'rgba(255, 90, 31, 0.3)');
  fade.addColorStop(1, 'rgba(255, 90, 31, 0)');
  ctx.fillStyle = fade;
  ctx.fill();
  trace();
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  const [x, last] = at(fig.points[fig.points.length - 1]);
  dot(ctx, x, last, 16, '#080808');
  dot(ctx, x, last, 11, ORANGE);
}

function drawColumns(ctx, font, fig, W, y, h) {
  const ticks = scale([...fig.values.filter((v) => v != null), ...(fig.line ? [fig.line.value] : [])], true);
  const area = drawAxes(ctx, font, fig, ticks, W, y, h);
  const slot = (area.right - area.left) / fig.values.length;
  const width = Math.min(64, slot * 0.72);
  fig.values.forEach((v, i) => {
    if (!(v > 0)) return;
    const top = area.place(v);
    const r = Math.min(8, width / 2, area.bottom - top);
    box(ctx, area.left + slot * (i + 0.5) - width / 2, top, width, area.bottom - top, [r, r, 0, 0], ORANGE);
  });
  if (!fig.line) return;
  const at = area.place(fig.line.value);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(area.left, at);
  ctx.lineTo(area.right, at);
  ctx.stroke();
  // The key sits beside the caption, clear of the columns.
  const small = font.text(26);
  ctx.font = small;
  const wide = ctx.measureText(fig.line.label).width;
  ctx.beginPath();
  ctx.moveTo(area.right - wide - 62, y + 18);
  ctx.lineTo(area.right - wide - 16, y + 18);
  ctx.stroke();
  ctx.setLineDash([]);
  write(ctx, fig.line.label, area.right, y + 26, { font: small, fill: SOFT, align: 'right' });
}

function drawBars(ctx, font, fig, W, y, h) {
  if (fig.caption) {
    write(ctx, fig.caption, SIDE, y + 26, { font: font.text(26), fill: SOFT });
    y += CAPTION;
    h -= CAPTION;
  }
  const rowH = h / fig.rows.length;
  const size = Math.round(Math.min(36, rowH * 0.58));
  const name = font.text(size, 600);
  ctx.font = name;
  const left = SIDE + Math.max(...fig.rows.map((r) => ctx.measureText(r.label).width)) + 32;
  const right = W - SIDE - Math.max(...fig.rows.map((r) => ctx.measureText(r.value).width)) - 32;
  const thick = Math.round(Math.min(26, rowH * 0.4));
  fig.rows.forEach((r, i) => {
    const mid = y + rowH * (i + 0.5);
    write(ctx, r.label, SIDE, mid + size * 0.35, { font: name });
    write(ctx, r.value, W - SIDE, mid + size * 0.35, { font: name, align: 'right' });
    if (r.share == null) return;
    box(ctx, left, mid - thick / 2, right - left, thick, thick / 2, LINE);
    if (r.share > 0) box(ctx, left, mid - thick / 2, Math.max(thick, (right - left) * Math.min(1, r.share)), thick, thick / 2, ORANGE);
  });
}

function drawCalendar(ctx, font, fig, W, y, h) {
  const col = (W - SIDE * 2) / 7;
  const rowH = (h - CAPTION) / fig.weeks.length;
  const cell = Math.min(col, rowH) - 12;
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, i) => write(ctx, d, SIDE + col * (i + 0.5), y + 28, { font: font.text(28), fill: MUTED, align: 'center' }));
  fig.weeks.forEach((week, r) =>
    week.forEach((d, i) => {
      if (!d) return;
      const x = SIDE + col * (i + 0.5);
      const mid = y + CAPTION + rowH * (r + 0.5);
      const on = d.state !== 'none';
      const pr = d.state === 'pr';
      box(ctx, x - cell / 2, mid - cell / 2, cell, cell, cell * 0.26, on ? ORANGE : 'rgba(255, 255, 255, 0.06)');
      const size = cell * (pr ? 0.38 : 0.42);
      write(ctx, String(d.n), x, mid + (pr ? size * 0.12 : size * 0.35), { font: font.display(size), fill: on ? '#080808' : MUTED, align: 'center' });
      if (pr) write(ctx, 'PR', x, mid + cell * 0.34, { font: font.text(cell * 0.23, 600), fill: '#080808', align: 'center' });
    })
  );
}

/** Whole photos at one height, never cropped. */
function photoSize(images, W, room) {
  const gap = 20;
  const wide = images.reduce((n, i) => n + i.naturalWidth / i.naturalHeight, 0);
  return { gap, h: Math.min(room, (W - SIDE * 2 - gap * (images.length - 1)) / wide) };
}

function drawPhotos(ctx, font, fig, W, y, h, images) {
  const noted = fig.items.some((i) => i.label);
  const { gap, h: tall } = photoSize(images, W, h - (noted ? 84 : 0));
  const widths = images.map((i) => (i.naturalWidth / i.naturalHeight) * tall);
  let x = (W - widths.reduce((a, w) => a + w, 0) - gap * (images.length - 1)) / 2;
  images.forEach((img, i) => {
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, widths[i], tall, 22);
    else ctx.rect(x, y, widths[i], tall);
    ctx.clip();
    ctx.drawImage(img, x, y, widths[i], tall);
    ctx.restore();
    const { label, note } = fig.items[i];
    if (label) {
      write(ctx, label, x, y + tall + 44, { font: font.text(32, 600) });
      write(ctx, note, x, y + tall + 80, { font: font.text(26), fill: SOFT });
    }
    x += widths[i] + gap;
  });
}

/** The badge as a weight plate, seen from the front. */
function drawMedal(ctx, font, fig, W, y, h) {
  const r = Math.min(210, (h - 150) / 2);
  const mid = W / 2;
  const cy = y + r;
  const metal = TIER[fig.tier] || TIER.bronze;
  dot(ctx, mid, cy, r, metal);
  dot(ctx, mid, cy, r * 0.86, '#141414');
  dot(ctx, mid, cy, r * 0.8, metal);
  dot(ctx, mid, cy, r * 0.5, '#141414');
  ctx.fillStyle = metal;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = r * (i % 2 ? 0.14 : 0.34);
    ctx.lineTo(mid + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  ctx.fill();
  write(ctx, fig.label, mid, cy + r + 66, { font: font.display(40), align: 'center' });
  const detail = font.text(32);
  ctx.font = detail;
  wrap(ctx, fig.detail, W - SIDE * 2)
    .slice(0, 2)
    .forEach((l, i) => write(ctx, l, mid, cy + r + 114 + i * 42, { font: detail, fill: SOFT, align: 'center' }));
}

// Heights each drawing can live with: as small as `min`, as tall as `max`.
const FIGURES = {
  line: { size: () => ({ min: 280, max: 640 }), draw: drawLine },
  columns: { size: () => ({ min: 260, max: 600 }), draw: drawColumns },
  bars: { size: (f) => ({ min: f.rows.length * 46 + (f.caption ? CAPTION : 0), max: f.rows.length * 100 + (f.caption ? CAPTION : 0) }), draw: drawBars },
  calendar: { size: (f) => ({ min: CAPTION + f.weeks.length * 88, max: CAPTION + f.weeks.length * 134 }), draw: drawCalendar },
  photos: {
    size: (f, W, images) => {
      const h = photoSize(images, W, 1000).h + (f.items.some((i) => i.label) ? 84 : 0);
      return { min: Math.min(h, 420), max: h };
    },
    draw: drawPhotos,
  },
  medal: { size: () => ({ min: 520, max: 600 }), draw: drawMedal },
};

function drawTable(ctx, font, { head, rows, more }, shown, W, y, rowH) {
  const size = Math.round(Math.min(rowH > ROW.max ? 40 : 34, rowH * 0.6));
  const small = { font: font.text(23), fill: MUTED };
  const inner = W - SIDE * 2;
  const list = rows.slice(0, shown);
  ctx.font = font.text(size, 600);
  const values = list.map((r) => cut(ctx, r.value, inner * 0.66));
  const midX = W - SIDE - Math.max(150, ...values.map((v) => ctx.measureText(v).width)) - 48;
  ctx.font = font.text(size);
  const midW = Math.max(0, ...list.map((r) => ctx.measureText(r.mid || '').width));
  write(ctx, head[0], SIDE, y + 20, small);
  write(ctx, head[1], midX, y + 20, { ...small, align: 'right' });
  write(ctx, head[2], W - SIDE, y + 20, { ...small, align: 'right' });
  y += 40;
  const line = (i) => box(ctx, SIDE, y + rowH * i, inner, 1.5, 0, LINE);
  list.forEach((r, i) => {
    line(i);
    const base = y + rowH * (i + 0.5) + size * 0.35;
    const pill = size * 0.72;
    ctx.font = font.text(pill, 600);
    const tagW = r.tag ? ctx.measureText(r.tag).width + size * 0.64 : 0;
    // The middle figure is short in most lists, and the name may run up close to it.
    const room = (midW ? midX - Math.max(midW, 20) : midX + 48) - SIDE - 36 - (tagW ? tagW + 12 : 0);
    const nameFont = font.text(shrink(ctx, (px) => font.text(px, 600), r.name, room, size, size * 0.78), 600);
    ctx.font = nameFont;
    const name = cut(ctx, r.name, room);
    const end = SIDE + ctx.measureText(name).width;
    write(ctx, name, SIDE, base, { font: nameFont });
    if (r.tag) {
      const h = size * 1.06;
      box(ctx, end + 12, y + rowH * (i + 0.5) - h / 2, tagW, h, 7, 'rgba(255, 90, 31, 0.2)');
      write(ctx, r.tag, end + 12 + tagW / 2, base - size * 0.07, { font: font.text(pill, 600), fill: '#ff7a45', align: 'center' });
    }
    if (r.mid) write(ctx, r.mid, midX, base, { font: font.text(size), fill: SOFT, align: 'right' });
    write(ctx, values[i], W - SIDE, base, { font: font.text(size, r.quiet ? 400 : 600), fill: r.quiet ? MUTED : INK, align: 'right' });
  });
  const hidden = rows.length - shown;
  if (hidden) {
    line(shown);
    write(ctx, `and ${hidden} more ${hidden === 1 ? more : `${more}s`}`, SIDE, y + rowH * (shown + 0.5) + size * 0.35, { font: font.text(size), fill: MUTED });
  }
}

/** Resolves to a PNG blob. `card` comes from a builder in lib/calc/shareCards.js. */
export async function drawCard(card, { format = 'story', brand = '666 Fitness' } = {}) {
  const { width: W, height: H, top, bottom } = FORMATS[format];
  const { headline, stats = [], figure, table } = card;
  const [font, logo, ...images] = await Promise.all([
    loadFonts(JSON.stringify(card) + brand),
    loadImage('/icons/icon-192.png'),
    ...(figure?.type === 'photos' ? figure.items.map((i) => loadImage(i.src)) : []),
  ]);
  if (images.some((i) => !i)) throw new Error('A photo could not be loaded.');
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

  const n = table?.rows.length || 0;
  const roomy = !n && !figure; // only a title, a headline and a few figures: all of it larger
  const title = fitTitle(ctx, font.display, card.title, W - SIDE * 2, roomy ? { from: 148, to: 72, lines: 3 } : { from: 104, to: 60, lines: 2 });
  const titleH = title.lines.length * title.size * 1.04;
  const statsH = !stats.length ? 0 : roomy ? 122 : 96;
  const kind = figure && FIGURES[figure.type];
  const fig = kind ? kind.size(figure, W, images) : { min: 0, max: 0 };
  const gaps = [headline, statsH, figure, n].filter(Boolean).length + 1; // the title has one above it too
  const height = H - top - bottom;

  const lift = !headline ? { from: 0, min: 0 } : card.plates ? { from: roomy ? 380 : 250, min: 180 } : { from: roomy ? 300 : 220, min: 160 };
  let liftH = lift.from;
  let figH = fig.max;
  let gap = n ? 40 : roomy ? 72 : 56;
  let rowH = 0;
  let shown = 0;
  const room = () => height - HEAD - titleH - liftH - statsH - figH - (n ? 40 : 0) - gap * gaps;
  if (n) {
    // Long lists: the drawing and the headline give up height first, then the last rows become "and n more".
    while (room() / n < 56 && figH > fig.min) figH = Math.max(fig.min, figH - 10);
    while (room() / n < 48 && liftH > lift.min) liftH -= 10;
    while (room() / n < ROW.min && gap > 30) gap -= 2;
    rowH = Math.min(headline ? ROW.max : 104, Math.max(ROW.min, room() / n));
    const fits = Math.floor((room() + 1) / rowH);
    shown = n > fits ? fits - 1 : n;
    const spare = room() - rowH * Math.min(n, fits);
    if (headline) liftH += Math.min(110, spare * 0.4);
    gap += Math.max(0, room() - rowH * Math.min(n, fits)) / gaps;
  } else {
    while (room() < 0 && figH > fig.min) figH = Math.max(fig.min, figH - 10);
    while (room() < 0 && liftH > lift.min) liftH -= 10;
    while (room() < 0 && gap > 30) gap -= 2;
    if (figure && headline) liftH += Math.max(0, Math.min(110, room() * 0.4));
    gap += Math.max(0, room()) / gaps;
  }
  // With little to show, the space goes above and below it instead of between its parts.
  const spread = Math.min(gap, card.plates || (headline && !roomy) ? gap : 110);

  let y = top;
  if (logo) ctx.drawImage(logo, SIDE - 4, y, HEAD, HEAD);
  write(ctx, brand, SIDE + (logo ? HEAD + 18 : 0), y + HEAD / 2 + 13, { font: font.display(36) });
  write(ctx, card.date || '', W - SIDE, y + HEAD / 2 + 11, { font: font.text(30), fill: SOFT, align: 'right' });
  y += HEAD + spread + ((gap - spread) * gaps) / 2;
  title.lines.forEach((l, i) => write(ctx, l, SIDE - 3, y + title.size * (0.8 + i * 1.04), { font: font.display(title.size) }));
  y += titleH + spread;
  if (headline) {
    if (card.plates) drawLift(ctx, font, { headline, plates: card.plates }, W, y, liftH);
    else drawNumber(ctx, font, headline, W, y, liftH);
    y += liftH + spread;
  }
  if (statsH) {
    drawStats(ctx, font, stats, W, y, roomy);
    y += statsH + spread;
  }
  if (figure) {
    kind.draw(ctx, font, figure, W, y, figH, images);
    y += figH + spread;
  }
  if (n) drawTable(ctx, font, table, shown, W, y, rowH);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be made.'))), 'image/png'));
}
