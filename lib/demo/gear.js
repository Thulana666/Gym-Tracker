// Gym equipment for the moving figure, built from rods, discs, balls and padded boxes. Everything
// is placed from the figure's own joints, so handles stay in the hands and pads on the body.
import { add, along, at, basis, cos, cross, len, mid, mix, mul, norm, sin, sub } from './vec.js';

const X = [1, 0, 0];
const Y = [0, 1, 0];
const FLAT = [X, Y, [0, 0, 1]];

export function kit() {
  const out = [];
  const g = {
    out,
    rod(a, b, r = 0.014, c = 'steel', extra) {
      const v = sub(b, a);
      const l = len(v);
      if (l > 1e-4) out.push({ m: 'rod', r: basis(v, Math.abs(v[0]) > Math.abs(v[2]) ? [0, 0, 1] : X), t: a, s: [r, l, r], c, ...extra });
    },
    path(points, r, c, extra) {
      points.forEach((p, i) => {
        if (i) g.rod(points[i - 1], p, r, c, extra);
        if (i && i < points.length - 1) g.ball(p, r, c, extra);
      });
    },
    ball(t, r, c = 'steel', extra) {
      out.push({ m: 'ball', r: FLAT, t, s: Array.isArray(r) ? r : [r, r, r], c, ...extra });
    },
    /** A round plate centred on `c0`, `th` thick along `axis`. */
    disc(c0, axis, r, th, c = 'iron', extra) {
      const n = norm(axis);
      out.push({ m: 'plate', r: basis(n, Math.abs(n[1]) > 0.9 ? [0, 0, 1] : Y), t: along(c0, n, -th / 2), s: [r, th, r], c, ...extra });
    },
    /** A padded box. `frame` holds its [x, y, z] axes; or `pitch` tips it forwards like a back. */
    box(t, dims, { frame, pitch = 0, c = 'pad', round = 0.02, ...extra } = {}) {
      out.push({ m: 'box', dims, round: Math.min(round, Math.min(...dims) / 2), r: frame || [X, [0, cos(pitch), sin(pitch)], [0, -sin(pitch), cos(pitch)]], t, s: [1, 1, 1], c, ...extra });
    },
  };
  return g;
}

const HELD = { held: true }; // counts when framing the picture

// ---------- Free weights ----------

/** A bar through both hands. `ez` bends the grips; `r` is the plate size. */
export function bar(g, J, { half = 0.62, r = 0.17, plates = 2, ez = false, c = 'steel', center } = {}) {
  const m = center || mid(J.L.grip, J.R.grip);
  const ax = center ? X : norm(sub(J.L.grip, J.R.grip));
  const p = (x, o = [0, 0, 0]) => add(along(m, ax, x), o);
  if (ez) {
    const k = mul(J.L.hDir, 0.022);
    g.path([p(-half - 0.1), p(-0.2), p(-0.12, k), p(-0.05, mul(k, -0.6)), p(0.05, mul(k, -0.6)), p(0.12, k), p(0.2), p(half + 0.1)], 0.0125, c, HELD);
  } else g.rod(p(-half - 0.12), p(half + 0.12), 0.0125, c, HELD);
  for (const s of [1, -1]) {
    for (let i = 0; i < plates; i++) g.disc(p(s * (half + i * 0.036)), ax, i ? r * 0.84 : r, 0.03, i ? 'iron2' : 'iron', HELD);
    g.disc(p(s * (half - 0.026)), ax, 0.024, 0.018, 'steel', HELD);
  }
}

export function dumbbell(g, l, { shift = 0, r = 0.052, size = 0.062 } = {}) {
  const m = along(l.grip, l.thumb, shift);
  g.rod(along(m, l.thumb, -0.1), along(m, l.thumb, 0.1), 0.014, 'steel', HELD);
  for (const s of [1, -1]) {
    g.disc(along(m, l.thumb, s * 0.097), l.thumb, r, size * 0.8, 'iron', HELD);
    g.disc(along(m, l.thumb, s * 0.132), l.thumb, r * 0.8, 0.02, 'iron2', HELD);
  }
}
export const dumbbells = (g, J, o) => [J.L, J.R].forEach((l) => dumbbell(g, l, o));

export function kettlebell(g, l) {
  const d = l.hDir;
  const a = l.thumb;
  const p = (x, y) => along(along(l.grip, a, x), d, y);
  g.path([p(-0.072, 0.075), p(-0.066, 0.02), p(-0.04, 0), p(0.04, 0), p(0.066, 0.02), p(0.072, 0.075)], 0.0135, 'steel', HELD);
  g.ball(p(0, 0.135), 0.085, 'iron', HELD);
  g.disc(p(0, 0.212), d, 0.055, 0.02, 'iron2', HELD);
}

// ---------- Cables ----------

export const cable = (g, a, b) => g.rod(a, b, 0.0045, 'cable');

/** A cable column. The stack rises as the cable is pulled out (`pull`, in metres). */
export function tower(g, x, z, { y = 2.05, yaw = 0, pull = 0, h = 2.16 } = {}) {
  const f = [cos(yaw), 0, -sin(yaw)]; // across
  const n = [sin(yaw), 0, cos(yaw)]; // towards the figure
  const p = (a, b, c) => along(along([x, b, z], f, a), n, c);
  const frame = [f, Y, n];
  g.box(p(0, 0.03, -0.12), [0.44, 0.06, 0.4], { frame, c: 'frame' });
  for (const s of [1, -1]) {
    g.box(p(0.17 * s, h / 2, -0.16), [0.05, h, 0.05], { frame, c: 'frame', round: 0.012 });
    g.rod(p(0.1 * s, 0.06, -0.16), p(0.1 * s, h - 0.05, -0.16), 0.008, 'steel');
  }
  g.box(p(0, h - 0.02, -0.12), [0.4, 0.07, 0.16], { frame, c: 'frame' });
  const lift = Math.max(0, Math.min(pull, 0.9));
  for (let i = 0; i < 9; i++) g.box(p(0, 0.13 + i * 0.056 + (i > 3 ? lift : 0), -0.16), [0.25, 0.05, 0.1], { frame, c: i % 2 ? 'iron' : 'iron2', round: 0.008 });
  g.rod(p(0, 0.65 + lift, -0.16), p(0, h - 0.06, -0.16), 0.0045, 'cable');
  g.box(p(0, y, -0.06), [0.08, 0.13, 0.12], { frame, c: 'frame', round: 0.015 });
  g.disc(p(0, y, 0.0), f, 0.05, 0.03, 'steel');
}

export function rope(g, J, from) {
  const knot = along(mid(J.L.grip, J.R.grip), norm(sub(from, mid(J.L.grip, J.R.grip))), 0.13);
  cable(g, from, knot);
  g.ball(knot, 0.018, 'steel', HELD);
  for (const l of [J.L, J.R]) {
    const d = norm(sub(l.grip, knot));
    g.rod(knot, along(l.grip, d, 0.05), 0.013, 'rope', HELD);
    g.ball(along(l.grip, d, 0.06), 0.024, 'iron', HELD);
  }
}

/** A short handle through both hands, hung from a cable. */
export function handle(g, J, from, { half = 0.2, bend = 0 } = {}) {
  const m = mid(J.L.grip, J.R.grip);
  const d = norm(sub(from, m));
  const tip = along(m, d, 0.07 + bend);
  if (bend) for (const l of [J.L, J.R]) g.rod(tip, along(l.grip, norm(sub(l.grip, tip)), 0.045), 0.012, 'steel', HELD);
  else {
    const ax = norm(sub(J.L.grip, J.R.grip));
    g.rod(along(m, ax, -half), along(m, ax, half), 0.0135, 'steel', HELD);
    g.rod(m, tip, 0.012, 'steel', HELD);
  }
  cable(g, tip, from);
}

/** A single stirrup handle on its own cable. */
export function stirrup(g, l, from) {
  const d = norm(sub(from, l.grip));
  const tip = along(l.grip, d, 0.12);
  const a = along(l.grip, l.thumb, 0.055);
  const b = along(l.grip, l.thumb, -0.055);
  g.rod(a, b, 0.014, 'rope', HELD);
  g.rod(a, tip, 0.005, 'steel', HELD);
  g.rod(b, tip, 0.005, 'steel', HELD);
  cable(g, tip, from);
}

// ---------- Benches and machine parts ----------

/** The pad behind the back, in line with the torso. */
export function backPad(g, J, { h = 0.62, w = 0.3, off = 0.145, up = 0.3, c = 'pad' } = {}) {
  g.box(at(J.hip, J.pel, [0, up, -off]), [w, h, 0.065], { frame: J.pel, c, round: 0.03 });
}
export function seat(g, J, { d = 0.4, w = 0.34, z = 0.1, drop = 0.135, legs = true } = {}) {
  const t = [0, J.hip[1] - drop, J.hip[2] + z];
  g.box(t, [w, 0.07, d], { round: 0.03 });
  if (legs) {
    g.box([0, t[1] / 2 - 0.015, t[2]], [0.07, t[1] - 0.05, 0.07], { c: 'frame', round: 0.012 });
    g.box([0, 0.025, t[2]], [0.46, 0.05, 0.08], { c: 'frame' });
  }
}

/** A bench. `a`/`b` are the foot and head ends of the pad's top line as [y, z]. */
export function bench(g, a, b, { w = 0.28, legs = true, x = 0 } = {}) {
  const v = [0, b[0] - a[0], b[1] - a[1]];
  const L = len(v);
  const u = norm(v);
  const n = norm(cross(u, X));
  const nn = n[1] < 0 ? mul(n, -1) : n;
  const c = along(mul(add([0, a[0], a[1]], [0, b[0], b[1]]), 0.5), nn, -0.035);
  g.box([x, c[1], c[2]], [w, 0.07, L], { frame: [cross(nn, u), nn, u], round: 0.03 });
  if (!legs) return;
  for (const k of [0.16, 0.84]) {
    const p = [x, mix(a[0], b[0], k) - 0.07, mix(a[1], b[1], k)];
    g.rod(p, [x, 0.03, p[2]], 0.026, 'frame');
    g.box([x, 0.025, p[2]], [0.44, 0.05, 0.07], { c: 'frame' });
  }
}

/** A foam roller across the legs or arms. */
export const roller = (g, c0, half = 0.2, r = 0.05) => {
  g.disc(c0, X, r, half * 2, 'pad');
  g.disc(c0, X, 0.014, half * 2 + 0.05, 'steel');
};
export const post = (g, x, z, h, y = 0) => g.box([x, y + h / 2, z], [0.06, h, 0.06], { c: 'frame', round: 0.012 });
export const base = (g, w, d, z = 0, x = 0) => {
  for (const s of [1, -1]) g.box([x + (s * w) / 2, 0.025, z], [0.06, 0.05, d], { c: 'frame', round: 0.012 });
  g.box([x, 0.025, z - d / 2 + 0.03], [w, 0.05, 0.06], { c: 'frame', round: 0.012 });
};

/** The weight stack at the back of a seated machine. */
export function stack(g, x, z, lift = 0, { yaw = 0 } = {}) {
  const f = [cos(yaw), 0, -sin(yaw)];
  const n = [sin(yaw), 0, cos(yaw)];
  const frame = [f, Y, n];
  for (const s of [1, -1]) {
    g.box(along([x, 0.75, z], f, 0.17 * s), [0.045, 1.5, 0.05], { frame, c: 'frame', round: 0.012 });
  }
  g.box([x, 1.5, z], [0.39, 0.06, 0.07], { frame, c: 'frame' });
  g.box([x, 0.03, z], [0.42, 0.06, 0.26], { frame, c: 'frame' });
  for (let i = 0; i < 9; i++) g.box([x, 0.12 + i * 0.056 + (i > 4 ? lift : 0), z], [0.25, 0.05, 0.1], { frame, c: i % 2 ? 'iron' : 'iron2', round: 0.008 });
  g.rod([x, 0.6 + lift, z], [x, 1.48, z], 0.0045, 'cable');
}
