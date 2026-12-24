// How every built-in exercise moves. Each entry has the poses of one repetition (start to end),
// the equipment around it and the side it is best seen from. The figure's proportions and the
// meaning of the pose fields are in body.js; the written steps are in data/exercises.js.
import { SHIN, SPINE, THIGH, blend, heel, solve } from './body.js';
import * as G from './gear.js';
import { demoSource } from './source.js';
import { add, along, at, cos, dir, len, mid, mix, mul, norm, sin, sub } from './vec.js';

const IN = [-1, 0, 0]; // thumbs towards each other: overhand
const OUT = [1, 0, 0]; // thumbs apart: underhand
const FWD = [0, 0, 1];
const UP = [0, 1, 0];
const STAND = { hip: [0, 0.922, 0], foot: [0.12, 0.08, 0], knee: [0.2, 0, 1] };
const HANG = { u: [6, 80], f: [9, 35] };
const REST = { armR: { u: [8, 80], f: [14, 30] }, thumbR: 'n' };

/** Every pose of a repetition from its key poses, with `t` from 0 to 1. */
const keys = (...list) => {
  const ps = list.map((p) => ({ ...p, head: p.head ?? ((p.tor || 0) + (p.curl || 0)) * 0.75 }));
  const n = ps.length - 1;
  return (t) => {
    const i = Math.min(n - 1, Math.floor(t * n));
    return blend(ps[i], ps[i + 1], t * n - i);
  };
};
const both = (a, ...ps) => keys(...ps.map((p) => ({ ...a, ...p })));

// ---------- Shared starting positions ----------

/** Sitting with the back at `tor` degrees. */
const sit = (y = 0.55, tor = -6, z = 0) => ({ hip: [0, y, z], tor, foot: [0.16, 0.08, z + 0.43], knee: [0.12, 0.6, 1], head: tor * 0.4 });
/** Lying on a bench, head away from the viewer. */
const FLAT = { hip: [0, 0.545, 0.1], tor: -90, head: -90, foot: [0.24, 0.08, 0.44], knee: [0.25, 1, 0.5] };
const INCLINE = { hip: [0, 0.545, 0.16], tor: -56, head: -46, foot: [0.24, 0.08, 0.58], knee: [0.25, 1, 0.6] };
const DECLINE = { hip: [0, 0.66, 0.06], tor: -106, head: -104, foot: [0.13, 0.5, 0.66], knee: [0.1, 1, 0.1], toe: [100, 0] };
/** Bent forwards from the hips with soft knees. */
const hinge = (tor, hip) => ({ hip, tor, foot: [0.13, 0.08, 0], knee: [0.15, 0, 1], head: tor * 0.7 });
/** Kneeling upright. */
const KNEEL = { hip: [0, 0.505, 0], leg: { t: [-2, 0], s: [-90, 0] }, toe: 62 };

const flatBench = (g) => G.bench(g, [0.44, 0.34], [0.44, -0.78]);
const inclineBench = (g, J) => {
  const u = J.pel[1];
  const p = at(J.hip, J.pel, [0, 0, -0.108]);
  const a = along(p, u, 0.0);
  const b = along(p, u, 0.76);
  G.bench(g, [a[1], a[2]], [b[1], b[2]], { legs: false });
  g.box([0, 0.4, J.hip[2] + 0.13], [0.3, 0.07, 0.36], { round: 0.03 });
  g.rod([0, 0.36, J.hip[2] + 0.12], [0, 0.04, J.hip[2] + 0.12], 0.028, 'frame');
  g.rod([0, along(p, u, 0.45)[1], along(p, u, 0.45)[2] - 0.05], [0, 0.05, -0.42], 0.024, 'frame');
  g.box([0, 0.025, -0.1], [0.07, 0.05, 1.0], { c: 'frame' });
  for (const z of [J.hip[2] + 0.36, -0.58]) g.box([0, 0.025, z], [0.46, 0.05, 0.07], { c: 'frame' });
};
const declineBench = (g, J, f = J.pel) => {
  const a = at(J.hip, f, [0, -0.26, -0.108]);
  const b = at(J.hip, f, [0, 0.66, -0.108]);
  G.bench(g, [a[1], a[2]], [b[1], b[2]]);
  const k = mid(J.L.kn, J.R.kn);
  g.rod([0, a[1] - 0.05, a[2]], [0, k[1] - 0.13, k[2]], 0.024, 'frame');
  G.roller(g, [0, k[1] - 0.115, k[2] + 0.0], 0.2, 0.045);
  G.roller(g, along(mid(J.L.an, J.R.an), J.L.front, 0.085), 0.2, 0.045);
};
/** The low, high or shoulder-high cable a figure faces. Returns where the cable leaves it. */
const facing = (g, J, z, y, start) => {
  const from = [0, y, z - 0.02];
  G.tower(g, 0, z, { y, yaw: 180, pull: Math.abs(len(sub(mid(J.L.grip, J.R.grip), from)) - start) * 0.6 });
  return from;
};
/** Two cable columns, one on each side. */
const crossover = (g, J, y, z = -0.12, x = 1.15) => {
  for (const l of [J.L, J.R]) {
    const from = [l.s * (x - 0.02), y, z];
    G.tower(g, l.s * x, z, { y, yaw: -90 * l.s, pull: len(sub(l.grip, from)) * 0.45 - 0.2 });
    G.stirrup(g, l, from);
  }
};
const squatBar = (g, J, o) => G.bar(g, J, { r: 0.21, half: 0.66, center: at(J.neck, J.chest, [0, -0.045, -0.118]), ...o });
const ONBACK = { hc: [0.33, -0.055, -0.115], elbow: [0.25, -1, -0.55], thumb: IN };

/** Two legs taking turns: `phase` in turns for the left leg, the right one is half a turn behind. */
const pair = (phase, f) => ({ L: f(phase), R: f(phase + 0.5) });

export const MOVES = {
  // ---------------- Shoulders ----------------
  'standing-lateral-raise': {
    view: [18, 8],
    pose: both({ ...STAND, thumb: FWD }, { arm: { u: [9, 82], f: [12, 60] } }, { arm: { u: [86, 82], f: [84, 70] } }),
    gear: (g, J) => G.dumbbells(g, J),
  },
  'bent-over-lateral-raise': {
    view: [32, 10],
    pose: both({ ...hinge(66, [0, 0.85, -0.2]), thumb: FWD }, { arm: { u: [4, 80], f: [6, -40] } }, { arm: { u: [84, 88], f: [82, 74] } }),
    gear: (g, J) => G.dumbbells(g, J),
  },
  'shoulder-press': {
    view: [32, 8],
    pose: both({ ...sit(0.55, -8), thumb: IN, elbow: [1, -1, 0.25] }, { hand: [0.31, 1.1, 0.0] }, { hand: [0.2, 1.62, -0.05] }),
    gear: (g, J) => (G.seat(g, J), G.backPad(g, J, { h: 0.68 }), G.dumbbells(g, J)),
  },
  'dumbbell-front-raise': {
    view: [48, 8],
    pose: both({ ...STAND, thumb: IN }, { arm: { u: [10, 25], f: [15, 8] } }, { arm: { u: [86, 10], f: [89, 4] } }),
    gear: (g, J) => G.dumbbells(g, J),
  },
  'cable-lateral-raise': {
    view: [14, 8],
    pose: both({ ...STAND, thumb: FWD, handR: [0.695, 1.2, 0.2], elbowR: [0, -1, -0.6], thumbR: UP }, { arm: { u: [5, 20], f: [16, -30] } }, { arm: { u: [84, 82], f: [82, 70] } }),
    gear: (g, J) => {
      const from = [-0.5, 0.14, 0.05];
      G.tower(g, -0.56, 0.05, { y: 0.14, yaw: 90, pull: len(sub(J.L.grip, from)) - 0.85 });
      G.stirrup(g, J.L, from);
    },
  },
  'dumbbell-shrug': {
    view: [24, 8],
    pose: both({ ...STAND, thumb: FWD, arm: { u: [7, 85], f: [8, 70] } }, { shrug: -0.012 }, { shrug: 0.062 }),
    gear: (g, J) => G.dumbbells(g, J, { r: 0.066, size: 0.075 }),
    short: true,
  },
  'machine-lateral-raise': {
    view: [26, 10],
    pose: both({ ...sit(0.55, 0), thumb: UP }, { arm: { u: [14, 88], f: [88, 4] } }, { arm: { u: [86, 88], f: [90, 6] } }),
    gear: (g, J, p) => {
      G.seat(g, J);
      G.backPad(g, J, { h: 0.5 });
      G.stack(g, 0, -0.42, p * 0.2);
      for (const l of [J.L, J.R]) {
        const pivot = [l.sh[0], J.neck[1] - 0.035, -0.3];
        g.disc(pivot, [0, 0, 1], 0.05, 0.05, 'steel');
        g.rod(pivot, [l.s * 0.08, J.neck[1] - 0.035, -0.42], 0.022, 'frame');
        const e = along([l.el[0], l.el[1], -0.3], l.up, -0.02);
        g.rod(pivot, e, 0.02, 'frame');
        const out = norm([l.up[1] * -l.s * -1, l.up[0] * l.s * -1, 0]);
        const o = mul(out, l.s * (out[0] * l.s > 0 || out[1] > 0 ? 1 : -1));
        const pad = along(e, [0, 0, 1], 0.3);
        g.rod(e, pad, 0.018, 'frame');
        g.disc(add(pad, mul([o[0], Math.abs(o[1]), 0], 0.02)), FWD, 0.045, 0.2, 'pad');
      }
    },
  },
  'machine-shoulder-press': {
    view: [32, 8],
    pose: both({ ...sit(0.55, -8), thumb: IN, elbow: [1, -1, 0.1] }, { hand: [0.3, 1.1, 0.03] }, { hand: [0.24, 1.6, -0.03] }),
    gear: (g, J, p) => {
      G.seat(g, J);
      G.backPad(g, J, { h: 0.7 });
      G.stack(g, 0, -0.5, p * 0.35);
      for (const l of [J.L, J.R]) {
        const piv = [l.s * 0.3, 1.22, -0.5];
        g.rod([l.s * 0.17, 1.22, -0.5], piv, 0.022, 'frame');
        g.path([piv, [l.s * 0.4, l.grip[1], -0.18], [l.s * 0.4, l.grip[1], l.grip[2]]], 0.018, 'frame');
        g.rod([l.s * 0.41, l.grip[1], l.grip[2]], [l.grip[0] - l.s * 0.07, l.grip[1], l.grip[2]], 0.017, 'rope');
      }
    },
  },
  'barbell-overhead-press': {
    view: [30, 6],
    pose: both({ ...STAND, thumb: IN, elbow: [0.35, -1, 0.35] }, { hand: [0.24, 1.445, 0.14], head: -6, tor: -4 }, { hand: [0.24, 1.72, 0.12], head: -6, tor: -4 }, { hand: [0.24, 1.995, 0.0], head: 0, tor: 0 }),
    gear: (g, J) => G.bar(g, J, { r: 0.19 }),
  },
  'arnold-press': {
    view: [30, 8],
    pose: both({ ...sit(0.55, -8) }, { hand: [0.11, 1.13, 0.2], thumb: OUT, elbow: [0.1, -1, 0.5] }, { hand: [0.29, 1.3, 0.06], thumb: [0, 0.2, -1], elbow: [0.9, -1, 0.3] }, { hand: [0.2, 1.62, -0.05], thumb: IN, elbow: [1, -1, 0.2] }),
    gear: (g, J) => (G.seat(g, J), G.backPad(g, J, { h: 0.68 }), G.dumbbells(g, J)),
  },
  'barbell-shrug': {
    view: [26, 8],
    pose: both({ ...STAND, thumb: IN, arm: { u: [12, 25], f: [13, 12] } }, { shrug: -0.012 }, { shrug: 0.062 }),
    gear: (g, J) => G.bar(g, J, { r: 0.21 }),
    short: true,
  },
  'face-pull': {
    view: [58, 10],
    pose: both({ ...STAND, tor: -3, elbow: [1, 0.1, -0.35], thumb: [0, 1, -0.2] }, { hand: [0.06, 1.46, 0.57] }, { hand: [0.2, 1.6, 0.13] }),
    gear: (g, J) => G.rope(g, J, facing(g, J, 1.15, 1.58, 0.56)),
  },
  'reverse-pec-deck': {
    view: [128, 12],
    pose: both({ ...sit(0.55, 3), knee: [0.7, 0.3, 1], foot: [0.27, 0.08, 0.36], thumb: UP }, { arm: { u: [86, 4], f: [88, -8] } }, { arm: { u: [86, 88], f: [88, 72] } }),
    gear: (g, J, p) => {
      G.seat(g, J, { z: -0.02, d: 0.34 });
      g.box([0, J.hip[1] + 0.3, 0.175], [0.22, 0.42, 0.07], { round: 0.03 });
      G.stack(g, 0, 0.66, p * 0.25);
      flyArms(g, J, 0.05);
    },
  },

  // ---------------- Legs ----------------
  'smith-machine-squat': {
    view: [50, 8],
    pose: both({ ...ONBACK, foot: [0.15, 0.08, 0.16] }, { hip: [0, 0.918, 0.06], tor: 3 }, { hip: [0, 0.5, -0.14], tor: 25, head: 10 }),
    gear: (g, J) => {
      squatBar(g, J, { half: 0.72 });
      for (const s of [1, -1]) {
        g.box([s * 0.6, 1.06, -0.09], [0.035, 2.1, 0.035], { c: 'steel', round: 0.012 });
        g.box([s * 0.6, 1.06, -0.24], [0.06, 2.1, 0.06], { c: 'frame', round: 0.012 });
        g.box([s * 0.6, 0.03, -0.04], [0.08, 0.06, 0.9], { c: 'frame' });
        g.box([s * 0.6, at(J.neck, J.chest, [0, -0.045, -0.118])[1], -0.095], [0.06, 0.12, 0.07], { c: 'iron2' });
      }
      g.box([0, 2.1, -0.24], [1.26, 0.06, 0.06], { c: 'frame', round: 0.012 });
    },
  },
  'hack-squat': { view: [68, 8], pose: (t) => hack(mix(0.8, 0.4, t)), gear: (g, J) => sled(g, J) },
  'hip-abduction-machine': {
    view: [20, 16],
    pose: both({ ...sit(0.55, -12), hand: [0.27, 0.56, 0.02], elbow: [0.3, 0, -1], thumb: FWD }, { leg: { t: [84, 6], s: [6, 6] } }, { leg: { t: [84, 40], s: [6, 40] } }),
    gear: (g, J) => hipPads(g, J, 1),
  },
  'hip-adduction-machine': {
    view: [20, 16],
    pose: both({ ...sit(0.55, -12), hand: [0.27, 0.56, 0.02], elbow: [0.3, 0, -1], thumb: FWD }, { leg: { t: [84, 40], s: [6, 40] } }, { leg: { t: [84, 7], s: [6, 7] } }),
    gear: (g, J) => hipPads(g, J, -1),
  },
  'romanian-deadlift': {
    view: [72, 6],
    pose: (t) => deadlift(t, 0.235),
    gear: (g, J) => G.bar(g, J, { r: 0.21 }),
  },
  'dumbbell-rdl': {
    view: [66, 6],
    pose: (t) => deadlift(t, 0.18),
    gear: (g, J) => G.dumbbells(g, J, { r: 0.06 }),
  },
  'leg-extension': {
    view: [58, 10],
    pose: both({ ...sit(0.62, -14), hand: [0.26, 0.6, 0.0], elbow: [0.3, 0, -1], thumb: FWD, toe: -6 }, { leg: { t: [86, 5], s: [-14, 5] } }, { leg: { t: [88, 5], s: [82, 5] } }),
    gear: (g, J, p) => legMachine(g, J, p),
  },
  'leg-curl': {
    view: [62, 16],
    pose: both({ hip: [0, 0.64, 0], tor: 90, head: 78, knee: [0.05, -1, 0], hand: [0.24, 0.42, 0.6], elbow: [1, 0, -0.4], thumb: IN, toe: 12 }, { leg: { t: [-88, 3], s: [-86, 3] } }, { leg: { t: [-87, 3], s: [-196, 3] } }),
    gear: (g, J, p) => {
      G.bench(g, [0.53, -0.36], [0.53, 0.72], { w: 0.34 });
      const k = mid(J.L.kn, J.R.kn);
      const a = mid(J.L.an, J.R.an);
      const back = mul(J.L.front, -1);
      const pad = along(along(a, J.L.shin, -0.07), back, 0.085);
      G.roller(g, pad, 0.19, 0.045);
      for (const s of [1, -1]) g.path([[s * 0.24, k[1] - 0.02, k[2]], [s * 0.24, pad[1], pad[2]]], 0.02, 'frame');
      g.disc([0.25, k[1] - 0.02, k[2]], [1, 0, 0], 0.06, 0.05, 'steel');
      G.post(g, 0.3, k[2], k[1] - 0.02);
      G.stack(g, -0.5, k[2] + 0.1, p * 0.3, { yaw: 90 });
      g.rod([-0.25, k[1] - 0.02, k[2]], [-0.46, k[1] - 0.02, k[2] + 0.02], 0.02, 'frame');
      for (const s of [1, -1]) g.path([[s * 0.13, 0.46, 0.6], [s * 0.16, 0.42, 0.6], [s * 0.31, 0.42, 0.6]], 0.016, 'steel');
    },
  },
  'hip-thrust': {
    view: [68, 10],
    pose: (t) => thrust(t),
    gear: (g, J) => {
      g.box([0, 0.35, -0.5], [0.9, 0.09, 0.3], { round: 0.035 });
      for (const s of [1, -1]) g.box([s * 0.36, 0.155, -0.5], [0.06, 0.31, 0.26], { c: 'frame' });
      G.bar(g, J, { r: 0.21, center: at(J.hip, J.pel, [0, 0.0, 0.135]) });
      g.disc(at(J.hip, J.pel, [0, 0, 0.135]), [1, 0, 0], 0.036, 0.3, 'pad');
    },
  },
  'glute-bridge': {
    view: [66, 12],
    pose: (t) => {
      const tor = mix(-90, -121, t);
      const S = [0, 0.115, -0.5];
      return { hip: along(S, [0, cos(tor), sin(tor)], -SPINE), tor, head: -92, foot: [0.13, 0.08, 0.38], knee: [0.12, 1, 0.2], palm: [90, 12], hand: [0.29, 0.045, -0.12], elbow: [1, 0.2, -0.3] };
    },
    gear: (g) => g.box([0, 0.006, -0.1], [0.75, 0.012, 1.7], { c: 'belt', round: 0.006 }),
  },
  'seated-calf-raise': {
    view: [62, 8],
    pose: (t) => ({ ...sit(0.56, 2), foot: calf(0.13, 0.17, 0.44, mix(104, 58, t)), toe: [mix(104, 58, t), 2], hc: [0.13, -0.36, 0.4], elbow: [0.5, -0.6, -1], thumb: IN }),
    gear: (g, J) => {
      G.seat(g, J, { z: -0.02, d: 0.34 });
      g.box([0, 0.085, 0.52], [0.44, 0.17, 0.12], { c: 'frame' });
      const k = mid(J.L.kn, J.R.kn);
      const pad = [0, k[1] + 0.1, k[2] - 0.075];
      G.roller(g, pad, 0.2, 0.045);
      g.path([[0, pad[1], pad[2]], [0, pad[1] + 0.02, pad[2] + 0.22], [0, 0.3, 0.86]], 0.022, 'frame');
      G.post(g, 0, 0.86, 0.3);
      g.box([0, 0.025, 0.42], [0.07, 0.05, 1.1], { c: 'frame' });
      g.rod([-0.16, pad[1] + 0.02, pad[2] + 0.22], [0.16, pad[1] + 0.02, pad[2] + 0.22], 0.016, 'steel');
      for (const s of [1, -1]) g.disc([s * 0.12, pad[1] + 0.02, pad[2] + 0.24], [1, 0, 0], 0.13, 0.03, 'iron');
      g.rod([-0.17, pad[1] + 0.08, pad[2] + 0.05], [0.17, pad[1] + 0.08, pad[2] + 0.05], 0.013, 'steel');
      for (const s of [1, -1]) g.rod([s * 0.1, pad[1], pad[2]], [s * 0.1, pad[1] + 0.08, pad[2] + 0.05], 0.011, 'steel');
    },
  },
  'standing-calf-raise': {
    view: [112, 8],
    pose: (t) => {
      const el = mix(106, 52, t);
      const a = calf(0.1, 0.17, 0.1, el);
      return { foot: a, toe: [el, 2], hip: [0, a[1] + 0.845, a[2] - 0.0], tor: 1, hc: [0.25, 0.03, 0.12], elbow: [0.4, -1, 0], thumb: IN };
    },
    gear: (g, J, p) => {
      g.box([0, 0.085, 0.2], [0.5, 0.17, 0.2], { c: 'frame' });
      const y = J.neck[1] + 0.03;
      for (const s of [1, -1]) {
        g.box([s * 0.145, y, -0.01], [0.1, 0.075, 0.22], { round: 0.03 });
        g.rod([s * 0.145, y + 0.02, 0.08], [s * 0.145, y + 0.02, 0.5], 0.02, 'frame');
      }
      g.rod([-0.145, y + 0.02, 0.42], [0.145, y + 0.02, 0.42], 0.018, 'frame');
      G.stack(g, 0, 0.56, p * 0.13);
    },
    short: true,
  },
  'hack-squat-calf-raise': { view: [70, 8], pose: (t) => hackCalf(t), gear: (g, J) => sled(g, J, 0.05), short: true },
  'leg-press': {
    view: [64, 8],
    pose: (t) => {
      const d = [0, 0.6, 0.8];
      const hip = [0, 0.4, -0.1];
      const a = along(along(hip, d, mix(0.81, 0.47, t)), [0, 0.8, -0.6], 0.05);
      return { hip, tor: -48, head: -28, foot: [0.16, a[1], a[2]], toe: [-143, 6], knee: [0.3, 0.8, -0.6], hand: [0.27, 0.36, -0.06], elbow: [0.3, 0.2, -1], thumb: FWD };
    },
    gear: (g, J) => {
      const d = [0, 0.6, 0.8];
      const up = [0, 0.8, -0.6];
      G.backPad(g, J, { h: 0.74, w: 0.34, up: 0.3 });
      g.box(at(J.hip, [[1, 0, 0], up, d], [0, -0.13, 0.1]), [0.34, 0.07, 0.34], { frame: [[1, 0, 0], up, d], round: 0.03 });
      const a = mid(J.L.an, J.R.an);
      const P = along(a, d, 0.105);
      const fr = [[1, 0, 0], up, d];
      g.box(along(P, up, -0.05), [0.62, 0.62, 0.045], { frame: fr, c: 'frame', held: true });
      for (const s of [1, -1]) {
        const r0 = [s * 0.36, 0.12, 0.3];
        g.rod(r0, along(r0, d, 1.5), 0.024, 'steel');
        g.box(along([s * 0.36, along(P, up, -0.2)[1], along(P, up, -0.2)[2]], d, 0.05), [0.08, 0.1, 0.16], { frame: fr, c: 'frame' });
        const h = along(along([0, P[1], P[2]], d, 0.12), up, -0.33); // low, so the feet stay in view
        g.rod([s * 0.28, h[1], h[2]], [s * 0.56, h[1], h[2]], 0.022, 'steel');
        for (const k of [0.44, 0.49]) g.disc([s * k, h[1], h[2]], [1, 0, 0], 0.16, 0.04, k > 0.45 ? 'iron2' : 'iron', { held: true });
        g.rod([s * 0.2, 0.36, -0.13], [s * 0.3, 0.36, 0.02], 0.014, 'steel');
        G.post(g, s * 0.36, 1.46, 0.96);
        g.box([s * 0.36, 0.025, 0.5], [0.07, 0.05, 2.0], { c: 'frame' });
      }
      g.box([0, 0.025, -0.45], [0.74, 0.05, 0.07], { c: 'frame' });
      g.rod([0, 0.04, -0.45], at(J.hip, J.pel, [0, 0.35, -0.17]), 0.024, 'frame');
      g.box([0, 0.12, -0.05], [0.08, 0.2, 0.08], { c: 'frame' });
    },
  },
  'barbell-back-squat': {
    view: [48, 6],
    pose: both({ ...ONBACK, foot: [0.17, 0.08, 0], knee: [0.45, 0, 1], toe: [90, 18] }, { hip: [0, 0.915, -0.02], tor: 5 }, { hip: [0, 0.48, -0.27], tor: 40, head: 14 }),
    gear: (g, J) => squatBar(g, J),
  },
  'bulgarian-split-squat': {
    view: [68, 8],
    pose: both({ foot: [0.1, 0.08, 0.3], footR: [0.1, 0.53, -0.6], toeR: [-88, 0], kneeR: [0, -1, 0.35], arm: { u: [4, 80], f: [5, 60] }, thumb: FWD }, { hip: [0, 0.85, 0.04], tor: 8 }, { hip: [0, 0.545, -0.04], tor: 16, head: 6 }),
    gear: (g, J) => {
      G.dumbbells(g, J, { r: 0.06 });
      g.box([0, 0.41, -0.72], [0.7, 0.08, 0.28], { round: 0.03 });
      for (const s of [1, -1]) g.box([s * 0.27, 0.185, -0.72], [0.06, 0.37, 0.24], { c: 'frame' });
    },
  },

  // ---------------- Chest ----------------
  'incline-bench-press': {
    view: [52, 12],
    pose: both({ ...INCLINE, thumb: IN, elbow: [1, -0.8, 0.5] }, { hand: [0.31, 1.42, -0.2] }, { hand: [0.31, 0.93, -0.1] }),
    gear: (g, J) => (inclineBench(g, J), G.bar(g, J, { r: 0.2 })),
  },
  'decline-bench-press': {
    view: [56, 14],
    pose: both({ ...DECLINE, thumb: IN, elbow: [1, -0.5, 0.4] }, { hand: [0.31, 1.1, -0.36] }, { hand: [0.31, 0.72, -0.27] }),
    gear: (g, J) => (declineBench(g, J), G.bar(g, J, { r: 0.2 })),
  },
  'pec-deck-fly': {
    view: [24, 12],
    pose: both({ ...sit(0.55, -6), thumb: UP }, { arm: { u: [84, 82], f: [87, 62] } }, { arm: { u: [85, 14], f: [88, -36] } }),
    gear: (g, J, p) => {
      G.seat(g, J);
      G.backPad(g, J, { h: 0.66 });
      G.stack(g, 0, -0.5, p * 0.25);
      flyArms(g, J, -0.08);
    },
  },
  'high-to-low-cable-fly': {
    view: [26, 8],
    pose: both({ hip: [0, 0.89, 0.02], tor: 14, head: 6, foot: [0.1, 0.08, 0.22], footR: [0.12, 0.1, -0.24], toeR: [78, 6], thumb: [0, 0.3, 1] }, { arm: { u: [88, 78], f: [112, 72] } }, { arm: { u: [38, 12], f: [44, -32] } }),
    gear: (g, J) => crossover(g, J, 1.95),
  },
  'low-to-high-cable-fly': {
    view: [26, 8],
    pose: both({ hip: [0, 0.9, 0.02], tor: 4, foot: [0.1, 0.08, 0.2], footR: [0.12, 0.1, -0.22], toeR: [78, 6], thumb: [0.6, 1, 0.2] }, { arm: { u: [30, 78], f: [36, 62] } }, { arm: { u: [80, 14], f: [104, -36] } }),
    gear: (g, J) => crossover(g, J, 0.16),
  },
  'machine-chest-press': {
    view: [46, 10],
    pose: both({ ...sit(0.55, -8), thumb: IN, elbow: [1, -0.35, -0.3] }, { hand: [0.32, 0.93, 0.13] }, { hand: [0.24, 0.95, 0.5] }),
    gear: (g, J, p) => {
      G.seat(g, J);
      G.backPad(g, J, { h: 0.68 });
      G.stack(g, 0, -0.5, p * 0.3);
      for (const l of [J.L, J.R]) {
        const piv = [l.s * 0.36, 1.45, -0.3];
        g.rod([l.s * 0.17, 1.45, -0.5], piv, 0.022, 'frame');
        g.disc(piv, [1, 0, 0], 0.045, 0.06, 'steel');
        g.path([piv, [l.s * 0.42, l.grip[1] + 0.12, l.grip[2] - 0.06], [l.s * 0.42, l.grip[1], l.grip[2]]], 0.019, 'frame');
        g.rod([l.s * 0.43, l.grip[1], l.grip[2]], [l.grip[0] - l.s * 0.07, l.grip[1], l.grip[2]], 0.017, 'rope');
      }
    },
  },
  'standing-cable-fly': {
    view: [26, 10],
    pose: both({ hip: [0, 0.89, 0.02], tor: 9, head: 4, foot: [0.1, 0.08, 0.22], footR: [0.12, 0.1, -0.24], toeR: [78, 6], thumb: UP }, { arm: { u: [80, 84], f: [84, 66] } }, { arm: { u: [76, 14], f: [84, -36] } }),
    gear: (g, J) => crossover(g, J, 1.35),
  },
  'flat-barbell-bench-press': {
    view: [52, 14],
    pose: both({ ...FLAT, thumb: IN, elbow: [1, -0.7, 0.45] }, { hand: [0.32, 1.12, -0.37] }, { hand: [0.32, 0.695, -0.24] }),
    gear: (g, J) => (flatBench(g), G.bar(g, J, { r: 0.21 })),
  },
  'flat-dumbbell-press': {
    view: [50, 14],
    pose: both({ ...FLAT, elbow: [1, -0.7, 0.4] }, { hand: [0.14, 1.12, -0.37], thumb: [-1, 0, -0.35] }, { hand: [0.38, 0.72, -0.26], thumb: [-1, 0, -0.35] }),
    gear: (g, J) => (flatBench(g), G.dumbbells(g, J, { r: 0.06 })),
  },
  'incline-dumbbell-press': {
    view: [48, 12],
    pose: both({ ...INCLINE, elbow: [1, -0.8, 0.45] }, { hand: [0.14, 1.42, -0.22], thumb: [-1, 0, -0.3] }, { hand: [0.38, 0.96, -0.12], thumb: [-1, 0, -0.3] }),
    gear: (g, J) => (inclineBench(g, J), G.dumbbells(g, J, { r: 0.06 })),
  },
  'push-up': {
    view: [62, 12],
    pose: (t) => {
      const el = mix(19, 4.5, t);
      const a = [0, 0.135, -0.86];
      const u = [0, sin(el), cos(el)];
      return { hip: along(a, u, 0.842), tor: 90 - el, head: 78 - el, foot: [0.07, a[1], a[2]], knee: [0, -1, 0], toe: [12, 0], hand: [0.27, 0.05, 0.44], palm: [90, 0], elbow: [0.8, 0.5, -1], thumb: IN };
    },
  },

  // ---------------- Biceps ----------------
  'standing-dumbbell-curl': {
    view: [34, 8],
    pose: both({ ...STAND, thumb: OUT }, { arm: { u: [4, 85], f: [8, 40] } }, { arm: { u: [12, 25], f: [142, 8] } }),
    gear: (g, J) => G.dumbbells(g, J),
  },
  'incline-dumbbell-curl': {
    view: [56, 10],
    pose: both({ ...INCLINE, tor: -40, head: -26, hip: [0, 0.545, 0.14], thumb: OUT }, { arm: { u: [2, 60], f: [5, 20] } }, { arm: { u: [4, 30], f: [140, 8] } }),
    gear: (g, J) => (inclineBench(g, J), G.dumbbells(g, J)),
  },
  'cable-bicep-curl': {
    view: [62, 8],
    pose: both({ ...STAND, tor: -2, thumb: OUT }, { arm: { u: [6, 20], f: [20, 4] } }, { arm: { u: [12, 10], f: [138, 0] } }),
    gear: (g, J) => G.handle(g, J, facing(g, J, 0.95, 0.14, 0.85), { half: 0.27 }),
  },
  'dumbbell-hammer-curl': {
    view: [40, 8],
    pose: both({ ...STAND, thumb: 'n' }, { arm: { u: [4, 85], f: [8, 30] } }, { arm: { u: [12, 20], f: [140, 0] } }),
    gear: (g, J) => G.dumbbells(g, J),
  },
  'rope-hammer-curl': {
    view: [62, 8],
    pose: both({ ...STAND, tor: -2, thumb: 'n' }, { arm: { u: [6, 0], f: [22, -22] } }, { arm: { u: [12, 0], f: [134, -10] } }),
    gear: (g, J) => G.rope(g, J, facing(g, J, 0.95, 0.14, 0.85)),
  },
  'preacher-curl': {
    view: [58, 10],
    pose: both({ ...sit(0.6, 16, -0.12), foot: [0.27, 0.08, 0.24], knee: [0.7, 0.2, 1], thumb: OUT, head: 22 }, { arm: { u: [46, -4], f: [54, -4] } }, { arm: { u: [46, -4], f: [156, -4] } }),
    gear: (g, J) => {
      G.seat(g, J, { z: -0.03, d: 0.32 });
      const u = J.L.up;
      const c = mid(J.L.sh, J.R.sh);
      const n = [0, -u[2], u[1]];
      const nn = n[1] < 0 ? n : mul(n, -1);
      const flat = norm([0, u[1], u[2]]);
      g.box(along(along(c, flat, 0.2), [0, nn[1], nn[2]], 0.082), [0.46, 0.34, 0.07], { frame: [[1, 0, 0], flat, norm([0, -flat[2], flat[1]])], round: 0.03 });
      const q = along(along(c, flat, 0.25), [0, nn[1], nn[2]], 0.12);
      g.rod(q, [0, 0.05, q[2] + 0.02], 0.028, 'frame');
      g.box([0, 0.025, 0.02], [0.07, 0.05, 0.8], { c: 'frame' });
      g.box([0, 0.025, q[2] + 0.04], [0.46, 0.05, 0.07], { c: 'frame' });
      G.bar(g, J, { ez: true, half: 0.42, r: 0.12, plates: 1 });
    },
  },
  'ez-bar-curl': {
    view: [38, 8],
    pose: both({ ...STAND, thumb: OUT }, { arm: { u: [6, 45], f: [18, 0] } }, { arm: { u: [12, 25], f: [140, 0] } }),
    gear: (g, J) => G.bar(g, J, { ez: true, half: 0.42, r: 0.13 }),
  },
  'barbell-curl': {
    view: [38, 8],
    pose: both({ ...STAND, thumb: OUT }, { arm: { u: [6, 50], f: [18, 4] } }, { arm: { u: [12, 25], f: [140, 4] } }),
    gear: (g, J) => G.bar(g, J, { r: 0.16 }),
  },

  // ---------------- Forearms ----------------
  'ez-bar-reverse-curl': {
    view: [38, 8],
    pose: both({ ...STAND, thumb: IN }, { arm: { u: [6, 45], f: [18, 0] } }, { arm: { u: [12, 25], f: [134, 0] } }),
    gear: (g, J) => G.bar(g, J, { ez: true, half: 0.42, r: 0.11 }),
  },
  'barbell-wrist-curl': {
    view: [44, 8],
    close: [[0, 0.88, 0.14], 0.31],
    pose: both({ ...STAND, thumb: OUT }, { arm: { u: [10, 25], f: [22, 4], h: [-14, 0] } }, { arm: { u: [10, 25], f: [22, 4], h: [92, 0] } }),
    gear: (g, J) => G.bar(g, J, { r: 0.13, half: 0.44, plates: 1 }),
    short: true,
  },
  'barbell-reverse-wrist-curl': {
    view: [44, 8],
    close: [[0, 0.88, 0.14], 0.31],
    pose: both({ ...STAND, thumb: IN }, { arm: { u: [10, 25], f: [22, 4], h: [-20, 0] } }, { arm: { u: [10, 25], f: [22, 4], h: [76, 0] } }),
    gear: (g, J) => G.bar(g, J, { r: 0.11, half: 0.44, plates: 1 }),
    short: true,
  },
  'kb-forward-wrist-curl': {
    view: [68, 8],
    close: [[0.12, 0.8, 0.02], 0.31],
    pose: both({ ...STAND, thumb: 'n', ...REST }, { arm: { u: [6, 88], f: [7, 80], h: [2, 40] } }, { arm: { u: [6, 88], f: [7, 80], h: [46, 6] } }),
    gear: (g, J) => G.kettlebell(g, J.L),
    short: true,
  },
  'kb-backward-wrist-curl': {
    view: [68, 8],
    close: [[0.12, 0.8, -0.02], 0.31],
    pose: both({ ...STAND, thumb: 'n', ...REST }, { arm: { u: [6, 88], f: [7, 80], h: [2, -20] } }, { arm: { u: [6, 88], f: [7, 80], h: [-44, -6] } }),
    gear: (g, J) => G.kettlebell(g, J.L),
    short: true,
  },
  'dumbbell-wrist-twist': {
    view: [36, 18],
    close: [[0.12, 0.7, 0.4], 0.34],
    pose: both({ ...sit(0.5, 34, -0.08), head: 34, foot: [0.17, 0.08, 0.34], arm: { u: [38, 4], f: [84, 2] }, armR: { u: [30, 30], f: [66, -10] }, thumbR: IN }, { thumb: [-1, 0.05, 0] }, { thumb: UP }, { thumb: [1, 0.05, 0] }),
    gear: (g, J) => {
      flatSeat(g, J);
      G.dumbbell(g, J.L, { shift: 0.075, r: 0.05 });
    },
    short: true,
  },

  // ---------------- Back ----------------
  'pull-up': {
    view: [150, 4],
    pose: both({ hand: [0.31, 2.2, 0], thumb: IN, elbow: [1, -1, -0.25], leg: { t: [6, 6], s: [-68, 6] }, toe: 40 }, { hip: [0, 1.15, -0.04], tor: 0, head: -8 }, { hip: [0, 1.6, -0.16], tor: -10, head: -16 }),
    gear: (g) => pullBar(g),
  },
  'tbar-row-close': {
    view: [118, 14],
    pose: both({ ...TBAR(), thumb: FWD, elbow: [0.25, 0.4, -1] }, { hand: [0.07, 0.6, 0.27] }, { hand: [0.09, 0.86, 0.17] }),
    gear: (g, J) => tbar(g, J, 'close'),
  },
  'tbar-row-wide': {
    view: [122, 14],
    pose: both({ ...TBAR(), thumb: IN, elbow: [1, 0.55, -0.6] }, { hand: [0.33, 0.62, 0.27] }, { hand: [0.33, 0.9, 0.17] }),
    gear: (g, J) => tbar(g, J, 'wide'),
  },
  'neutral-grip-lat-pulldown': {
    view: [140, 8],
    pose: both({ ...sit(0.55, -6), elbow: [0.45, -1, -0.15], thumb: [0, 0.2, -1] }, { hand: [0.1, 1.64, 0.13], tor: -4 }, { hand: [0.1, 1.09, 0.15], tor: -16 }),
    gear: (g, J) => {
      const from = pulldown(g, J, 0.24);
      const m = mid(J.L.grip, J.R.grip);
      const tip = [0, m[1] + 0.13, m[2]];
      for (const l of [J.L, J.R]) {
        g.rod(along(l.grip, l.thumb, 0.06), along(l.grip, l.thumb, -0.06), 0.0145, 'rope', { held: true });
        for (const k of [0.06, -0.06]) g.rod(along(l.grip, l.thumb, k), tip, 0.009, 'steel', { held: true });
      }
      G.cable(g, tip, from);
    },
  },
  'seated-cable-row': {
    view: [122, 10],
    pose: both({ hip: [0, 0.42, 0], foot: [0.13, 0.36, 0.76], toe: [168, 4], knee: [0.15, 1, 0.1], thumb: UP, elbow: [0.25, -0.4, -1] }, { tor: 9, head: 2, hand: [0.05, 0.71, 0.66], pro: 0.03 }, { tor: -5, hand: [0.07, 0.65, 0.19], pro: -0.02 }),
    gear: (g, J) => {
      g.box([0, 0.285, -0.02], [0.34, 0.07, 0.44], { round: 0.03 });
      g.box([0, 0.12, 0], [0.08, 0.24, 0.08], { c: 'frame' });
      g.box([0, 0.025, 0.45], [0.08, 0.05, 1.5], { c: 'frame' });
      g.box([0, 0.36, 0.86], [0.52, 0.3, 0.04], { frame: [[1, 0, 0], [0, cos(12), sin(12)], [0, -sin(12), cos(12)]], c: 'frame' });
      G.handle(g, J, facing(g, J, 1.3, 0.62, 0.62), { bend: 0.06 });
    },
  },
  'bent-over-barbell-row': {
    view: [64, 8],
    pose: both({ ...hinge(50, [0, 0.85, -0.22]), thumb: IN, elbow: [0.35, 0.4, -1] }, { hand: [0.26, 0.57, 0.17] }, { hand: [0.26, 0.87, 0.1] }),
    gear: (g, J) => G.bar(g, J, { r: 0.2 }),
  },
  'rope-straight-arm-pulldown': {
    view: [112, 8],
    pose: both({ hip: [0, 0.905, -0.1], foot: [0.13, 0.08, 0], knee: [0.15, 0, 1], thumb: 'n' }, { tor: 24, head: 6, arm: { u: [118, 0], f: [124, -14] } }, { tor: 16, head: 6, arm: { u: [10, 25], f: [18, 0] } }),
    gear: (g, J) => G.rope(g, J, facing(g, J, 1.0, 2.0, 0.55)),
  },
  hyperextension: {
    view: [104, 8],
    pose: both({ hip: [0, 0.86, 0.02], leg: { t: [-45, 3], s: [-45, 3] }, knee: [0, -0.7, 0.7], toe: 4, hc: [-0.07, -0.16, 0.15], elbow: [1, -1, 0.5], thumb: UP }, { tor: 118, head: 112 }, { tor: 46, head: 34 }),
    gear: (g, J) => {
      const d = dir(-45, 0);
      const n = [0, -0.707, 0.707];
      for (const s of [1, -1]) g.box(along(along([s * 0.1, J.hip[1], J.hip[2]], d, 0.15), n, 0.115), [0.17, 0.25, 0.07], { frame: [[1, 0, 0], mul(d, -1), n], round: 0.03 });
      const a = mid(J.L.an, J.R.an);
      G.roller(g, along(along(a, d, -0.06), n, -0.08), 0.2, 0.045);
      const heelPlate = along(a, d, 0.1);
      g.box(heelPlate, [0.44, 0.03, 0.3], { frame: [[1, 0, 0], d, n], c: 'frame' });
      const q = along(along(J.hip, d, 0.2), n, 0.15);
      g.rod(q, [0, 0.05, q[2] + 0.12], 0.028, 'frame');
      g.rod(along(q, n, 0.0), heelPlate, 0.028, 'frame');
      g.box([0, 0.025, -0.2], [0.07, 0.05, 1.2], { c: 'frame' });
      for (const z of [0.38, -0.78]) g.box([0, 0.025, z], [0.56, 0.05, 0.07], { c: 'frame' });
    },
  },
  'single-arm-cable-pulldown': {
    view: [128, 8],
    pose: both({ ...KNEEL, armR: { u: [10, 60], f: [70, -50] }, thumbR: UP, elbow: [0.5, -1, -0.25] }, { hand: [0.14, 1.55, 0.24], thumb: [-1, 0, -0.2], side: 0 }, { hand: [0.24, 1.0, 0.13], thumb: [0, 0.3, -1], side: 5 }),
    gear: (g, J) => {
      const from = [0.12, 2.0, 0.6];
      G.tower(g, 0.12, 0.62, { y: 2.0, yaw: 180, pull: len(sub(J.L.grip, from)) - 0.5 });
      G.stirrup(g, J.L, from);
      g.box([0, 0.012, -0.12], [0.5, 0.024, 0.7], { c: 'belt', round: 0.01 });
    },
  },
  'lat-pulldown': {
    view: [146, 8],
    pose: both({ ...sit(0.55, -6), thumb: IN, elbow: [1, -1, 0] }, { hand: [0.42, 1.56, 0.1], tor: -4 }, { hand: [0.42, 1.12, 0.16], tor: -17 }),
    gear: (g, J) => {
      const from = pulldown(g, J, 0.24);
      const m = mid(J.L.grip, J.R.grip);
      const y = m[1] + 0.0;
      g.path([[-0.58, y - 0.07, m[2]], [-0.46, y, m[2]], [0.46, y, m[2]], [0.58, y - 0.07, m[2]]], 0.0135, 'steel', { held: true });
      g.rod([0, y, m[2]], [0, y + 0.09, m[2]], 0.012, 'steel', { held: true });
      G.cable(g, [0, y + 0.09, m[2]], from);
    },
  },
  'assisted-pull-up': {
    view: [146, 6],
    pose: both({ hand: [0.31, 2.2, 0], thumb: IN, elbow: [1, -1, -0.25], leg: { t: [8, 3], s: [-86, 3] }, toe: 55 }, { hip: [0, 1.15, -0.06], tor: 0, head: -8 }, { hip: [0, 1.6, -0.15], tor: -8, head: -14 }),
    gear: (g, J) => {
      pullBar(g, 0.62);
      const k = mid(J.L.kn, J.R.kn);
      g.box([0, k[1] - 0.085, k[2] - 0.1], [0.4, 0.07, 0.36], { round: 0.03 });
      g.rod([0, k[1] - 0.12, k[2] - 0.05], [0, k[1] - 0.14, 0.5], 0.026, 'frame');
      G.stack(g, 0, 0.56, 0.62 - (k[1] - 0.7));
    },
  },
  'one-arm-dumbbell-row': {
    view: [58, 12],
    pose: both({ hip: [0.02, 0.87, -0.12], tor: 76, head: 62, foot: [0.2, 0.08, -0.12], knee: [0.2, 0, 1], legR: { t: [4, 6], s: [-88, 0] }, toeR: 58, handR: [0.18, 0.5, 0.42], palmR: [90, 0], elbowR: [0.6, 0.3, -1], thumb: FWD, elbow: [0.15, 1, -0.8] }, { hand: [0.21, 0.42, 0.36], twist: 6 }, { hand: [0.2, 0.86, 0.05], twist: 12 }),
    gear: (g, J) => {
      G.bench(g, [0.43, -0.62], [0.43, 0.58], { x: -0.15 });
      G.dumbbell(g, J.L, { r: 0.066, size: 0.075 });
    },
  },

  // ---------------- Triceps ----------------
  'vhandle-overhead-extension': {
    view: [64, 8],
    pose: both({ hip: [0, 0.9, 0.02], tor: 22, head: 14, foot: [0.1, 0.08, 0.26], footR: [0.1, 0.1, -0.26], toeR: [76, 4], thumb: [0.15, 1, -0.6] }, { arm: { u: [-0.34, 0.9, 0.42], f: [-0.22, 0.12, -0.97] } }, { arm: { u: [-0.34, 0.9, 0.46], f: [-0.2, 1.0, 0.2] } }, { arm: { u: [-0.34, 0.84, 0.55], f: [-0.2, 0.75, 0.72] } }),
    gear: (g, J) => {
      const from = [0, 1.92, -0.86];
      G.tower(g, 0, -0.88, { y: 1.92, yaw: 0, pull: len(sub(mid(J.L.grip, J.R.grip), from)) - 0.62 });
      G.handle(g, J, from, { bend: 0.05 });
    },
  },
  'rope-pushdown': {
    view: [60, 8],
    pose: both({ ...STAND, tor: 9, head: 6, thumb: 'n', hip: [0, 0.918, -0.04] }, { arm: { u: [6, 10], f: [104, -24] } }, { arm: { u: [6, 10], f: [14, 14] } }),
    gear: (g, J) => G.rope(g, J, facing(g, J, 0.62, 2.0, 0.8)),
  },
  'straight-bar-pushdown': {
    view: [60, 8],
    pose: both({ ...STAND, tor: 9, head: 6, thumb: IN, hip: [0, 0.918, -0.04] }, { arm: { u: [6, 10], f: [102, -10] } }, { arm: { u: [6, 10], f: [15, -10] } }),
    gear: (g, J) => G.handle(g, J, facing(g, J, 0.62, 2.0, 0.8), { half: 0.25 }),
  },
  'cable-kickback': {
    view: [74, 8],
    pose: both({ ...hinge(62, [0, 0.86, -0.2]), handR: [0.13, 0.62, 0.07], elbowR: [0.8, 0.3, -1], thumbR: IN, thumb: FWD }, { arm: { u: [-88, 2], f: [6, 0] } }, { arm: { u: [-88, 2], f: [-84, 2] }, thumb: [0, -1, 0] }),
    gear: (g, J) => {
      const from = [0.2, 0.3, 0.78];
      G.tower(g, 0.2, 0.82, { y: 0.3, yaw: 180, pull: len(sub(J.L.grip, from)) - 0.6 });
      const tip = along(J.L.grip, norm(sub(from, J.L.grip)), 0.05);
      g.ball(tip, 0.028, 'iron', { held: true });
      G.cable(g, tip, from);
    },
  },
  'reverse-grip-pushdown': {
    view: [60, 8],
    pose: both({ ...STAND, tor: 9, head: 6, thumb: OUT, hip: [0, 0.918, -0.04] }, { arm: { u: [6, 10], f: [102, -10] } }, { arm: { u: [6, 10], f: [15, -10] } }),
    gear: (g, J) => G.handle(g, J, facing(g, J, 0.62, 2.0, 0.8), { half: 0.25 }),
  },
  'triceps-dip': {
    view: [40, 6],
    pose: both({ hand: [0.28, 1.12, 0.02], thumb: FWD, elbow: [0.35, 0, -1], leg: { t: [6, 3], s: [-72, 3] }, toe: 40 }, { hip: [0, 1.22, 0.0], tor: 2 }, { hip: [0, 0.97, -0.02], tor: 13, head: 6 }),
    gear: (g) => {
      for (const s of [1, -1]) {
        g.rod([s * 0.28, 1.12, -0.32], [s * 0.28, 1.12, 0.36], 0.019, 'steel');
        for (const z of [-0.3, 0.34]) g.rod([s * 0.28, 1.12, z], [s * 0.34, 0.03, z], 0.022, 'frame');
        g.box([s * 0.34, 0.025, 0.02], [0.07, 0.05, 0.86], { c: 'frame' });
      }
      g.box([0, 0.025, -0.38], [0.74, 0.05, 0.07], { c: 'frame' });
    },
  },
  'skull-crusher': {
    view: [60, 14],
    pose: both({ ...FLAT, thumb: IN }, { arm: { u: [-0.12, 1, -0.16], f: [-0.08, 1, -0.16] } }, { arm: { u: [-0.12, 1, -0.24], f: [-0.08, 0.35, -0.94] } }, { arm: { u: [-0.12, 1, -0.32], f: [-0.08, -0.42, -0.86] } }),
    gear: (g, J) => (flatBench(g), G.bar(g, J, { ez: true, half: 0.42, r: 0.12, plates: 1 })),
  },
  'close-grip-bench-press': {
    view: [52, 14],
    pose: both({ ...FLAT, thumb: IN, elbow: [0.35, -0.7, 1] }, { hand: [0.17, 1.12, -0.36] }, { hand: [0.17, 0.695, -0.2] }),
    gear: (g, J) => (flatBench(g), G.bar(g, J, { r: 0.19 })),
  },

  // ---------------- Abs ----------------
  'machine-ab-crunch': {
    view: [56, 10],
    pose: both({ ...sit(0.55, -4), hc: [0.15, 0.03, 0.17], elbow: [0.35, -1, 0.5], thumb: 'n' }, { tor: -8, curl: 0, head: -4 }, { tor: 4, curl: 46, head: 42 }),
    gear: (g, J, p) => crunchMachine(g, J, p),
  },
  'machine-side-crunch': {
    view: [18, 10],
    lit: ['obliques'],
    pose: both({ ...sit(0.55, -2), hc: [0.15, 0.03, 0.17], elbow: [0.35, -1, 0.5], thumb: 'n' }, { tor: -4, curl: 0, side: 0, twist: 0 }, { tor: 2, curl: 20, side: 27, twist: 16, head: 16 }),
    gear: (g, J, p) => crunchMachine(g, J, p),
  },
  'incline-situp': {
    view: [64, 10],
    pose: both({ ...DECLINE, hc: [0.11, 0.17, 0.03], elbow: [1, -0.1, 0.25], thumb: UP }, { tor: -106, curl: 0, head: -96 }, { tor: -34, curl: 34, head: 14 }),
    gear: (g, J) => declineBench(g, J, solve(DECLINE).pel), // the bench stays put as the body comes up
  },
  'russian-twist': {
    view: [52, 18],
    lit: ['obliques'],
    pose: (t) => {
      const a = mix(-48, 48, t);
      return { hip: [0, 0.115, -0.1], tor: -36, curl: 14, twist: a, headTwist: 0.55, head: -6, foot: [0.08, 0.15, 0.55], knee: [0.12, 1, 0.1], toe: [118, 4], hc: [0.03, -0.24, 0.36], elbow: [1, -0.7, 0], thumb: UP };
    },
    gear: (g) => g.box([0, 0.006, 0.05], [0.75, 0.012, 1.5], { c: 'belt', round: 0.006 }),
    sway: true,
  },
  'cable-crunch': {
    view: [60, 10],
    pose: both({ ...KNEEL, hip: [0, 0.49, -0.1], leg: { t: [14, 4], s: [-88, 2] }, hc: [0.1, 0.13, 0.13], elbow: [0.4, -1, 0.7], thumb: UP }, { tor: 6, curl: 6, head: 14 }, { tor: 22, curl: 66, head: 86 }),
    gear: (g, J) => {
      G.rope(g, J, facing(g, J, 0.78, 2.0, 0.75));
      g.box([0, 0.012, -0.12], [0.5, 0.024, 0.8], { c: 'belt', round: 0.01 });
    },
  },
  'hanging-knee-raise': {
    view: [48, 4],
    pose: both({ hand: [0.27, 2.2, 0], thumb: IN, elbow: [1, 0, -0.3] }, { hip: [0, 1.14, 0.0], tor: 0, curl: 0, leg: { t: [3, 4], s: [-4, 4] }, toe: 25 }, { hip: [0, 1.17, 0.07], tor: -26, curl: 30, head: 14, leg: { t: [112, 4], s: [10, 4] }, toe: 25 }),
    gear: (g) => pullBar(g),
  },
  'cable-hip-abduction': {
    view: [158, 8],
    pose: both({ hip: [0, 0.925, 0], legR: { t: [2, 0], s: [2, 0] }, toeR: [90, 6], toe: 0, knee: [0, 0, 1], handR: [0.695, 1.15, -0.05], elbowR: [0.3, -1, -0.5], thumbR: UP, hh: [0.17, 0.08, 0.03], elbow: [1, 0, -0.4], thumb: IN }, { leg: { t: [3, 80], s: [3, 80] }, side: 0 }, { leg: { t: [33, 88], s: [33, 88] }, side: -3 }),
    gear: (g, J) => {
      const from = [-0.5, 0.13, 0.12];
      G.tower(g, -0.56, 0.12, { y: 0.13, yaw: 90, pull: len(sub(J.L.an, from)) - 0.7 });
      const cuff = along(J.L.an, J.L.shin, -0.05);
      g.disc(cuff, J.L.shin, 0.047, 0.06, 'pad', { held: true });
      G.cable(g, along(cuff, [-1, 0, 0.6], 0.04), from);
    },
  },

  // ---------------- Cardio ----------------
  'cardio-treadmill': { view: [66, 8], loop: 0.72, pose: (t) => gait(t, { run: true }), gear: (g, J, t) => treadmill(g, 0, t * 0.5) },
  'cardio-incline-walk': { view: [82, 7], loop: 1.15, pose: (t) => gait(t, { slope: 9 }), gear: (g, J, t) => treadmill(g, 9, t * 0.42) },
  'cardio-cycling': {
    view: [68, 8],
    loop: 0.95,
    pose: (t) => {
      const q = pair(t, (k) => pedal(k));
      return { hip: [0, 0.99, -0.24], tor: 38, head: 14, foot: q.L.foot, footR: q.R.foot, toe: q.L.toe, toeR: q.R.toe, knee: [0.05, 0.4, 1], hand: [0.2, 1.08, 0.45], elbow: [0.4, -1, -0.3], thumb: IN };
    },
    gear: (g, J, t) => bike(g, J, t),
  },
  'cardio-elliptical': {
    view: [62, 8],
    loop: 1.25,
    pose: (t) => {
      const f = (k) => [0.11, 0.335 + 0.06 * sin(k * 360), 0.04 + 0.235 * cos(k * 360)];
      const h = (k) => [0.27, 1.2, 0.32 + 0.13 * cos(k * 360)];
      return { hip: [0, 1.1 + 0.01 * cos(t * 720), -0.04], tor: 7, head: 2, foot: f(t), footR: f(t + 0.5), toe: [90 - 10 * cos(t * 360), 4], toeR: [90 + 10 * cos(t * 360), 4], knee: [0.1, 0, 1], hand: h(t + 0.5), handR: h(t), elbow: [0.5, -1, -0.5], thumb: UP };
    },
    gear: (g, J, t) => elliptical(g, J, t),
  },
  'cardio-stair-climber': {
    view: [116, 12],
    loop: 1.7,
    pose: (t) => stairs(t),
    gear: (g, J, t) => stairMachine(g, J, t),
  },
};

// ---------- Movement helpers ----------

/** Hips back with a flat back, the arms hanging so the weight slides down the front of the legs. */
function deadlift(t, x) {
  const p = { foot: [0.1, 0.08, 0], knee: [0.12, 0, 1], thumb: IN, elbow: [0.6, 0, -1], hip: [0, mix(0.918, 0.83, t), mix(0, -0.29, t)], tor: mix(2, 70, t), head: mix(2, 46, t) };
  const { sh } = solve(p).L;
  const z = mix(0.125, 0.14, t);
  return { ...p, hand: [x, sh[1] - Math.sqrt(0.6 ** 2 - (x - sh[0]) ** 2 - (z - sh[2]) ** 2), z] };
}

function TBAR() {
  return { hip: [0, 0.83, -0.2], tor: 52, head: 38, foot: [0.15, 0.17, -0.5], toe: [84, 8], knee: [0.12, 0, 1] };
}

/** Ankle position with the ball of the foot on a step at height `y`. */
function calf(x, y, z, el) {
  const a = heel([0, y + 0.02, z], el);
  return [x, a[1], a[2]];
}

const SLED = 38; // how far the hack squat leans back
const sledUp = [0, cos(SLED), -sin(SLED)];
const sledFront = [0, sin(SLED), cos(SLED)];
function hack(d) {
  const a = [0, 0.3, 0.52];
  return { hip: along(along(a, sledUp, d), sledFront, -0.13), tor: -SLED, head: -SLED + 14, foot: [0.16, a[1], a[2]], toe: [112, 8], knee: [0.25, 0.6, 0.8], hc: [0.25, 0.03, 0.14], elbow: [0.4, -1, 0.3], thumb: IN };
}
function hackCalf(t) {
  const el = mix(142, 92, t);
  const plate = [0, 0.26, 0.6]; // the lower edge of the platform
  const d = dir(el, 0);
  const n = norm(sub(sledUp, mul(d, d[1] * sledUp[1] + d[2] * sledUp[2])));
  const a = add(along(plate, d, -0.13), mul(n, 0.075));
  const hip = along(along(a, sledUp, 0.84), sledFront, -0.02);
  return { hip, tor: -SLED, head: -SLED + 14, foot: [0.12, a[1], a[2]], toe: [el, 2], knee: [0.05, 0.6, 0.8], hc: [0.25, 0.03, 0.14], elbow: [0.4, -1, 0.3], thumb: IN };
}
function sled(g, J, drop = 0) {
  const F = J.pel;
  const X = [1, 0, 0];
  g.box(at(J.hip, F, [0, 0.27, -0.142]), [0.4, 0.86, 0.065], { frame: F, round: 0.03 });
  for (const s of [1, -1]) {
    g.box(at(J.neck, F, [s * 0.15, 0.03, 0.0]), [0.1, 0.075, 0.24], { frame: F, round: 0.03 });
    g.rod(at(J.neck, F, [s * 0.25, 0.0, -0.15]), at(J.neck, F, [s * 0.25, 0.03, 0.17]), 0.015, 'steel');
    const foot = drop ? [0, 0.12, 0.62] : [0, 0.08, 0.5];
    const r0 = along(along([s * 0.31, foot[1], foot[2]], sledUp, 0.02), sledFront, -0.34);
    g.rod(r0, along(r0, sledUp, 1.95), 0.024, 'steel');
    g.box(at(J.hip, F, [s * 0.31, 0.5, -0.19]), [0.09, 0.2, 0.08], { frame: F, c: 'frame' });
    g.rod(at(J.hip, F, [s * 0.3, 0.05, -0.2]), at(J.hip, F, [s * 0.56, 0.05, -0.2]), 0.022, 'steel');
    for (const k of [0.42, 0.47]) g.disc(at(J.hip, F, [s * k, 0.05, -0.2]), X, 0.19, 0.04, k > 0.45 ? 'iron2' : 'iron', { held: true });
    const top = along(r0, sledUp, 1.9);
    g.rod(top, [s * 0.31, 0.04, top[2] - 0.05], 0.026, 'frame');
    g.box([s * 0.31, 0.025, -0.36], [0.07, 0.05, 1.9], { c: 'frame' });
  }
  g.box([0, 0.025, 0.55], [0.7, 0.05, 0.07], { c: 'frame' });
  if (drop) {
    // Only the balls of the feet are on the edge, so the heels can drop.
    const d = dir(118, 0);
    const e = [0, 0.235, 0.7];
    g.box(e, [0.56, 0.05, 0.3], { frame: [X, norm([0, d[2], -d[1]]), d], c: 'frame' });
    g.rod([0, 0.21, 0.72], [0, 0.03, 0.62], 0.03, 'frame');
  } else {
    const d = dir(112, 0);
    const up = norm([0, d[2], -d[1]]);
    g.box(along(along([0, 0.3, 0.52], up, -0.108), d, 0.07), [0.6, 0.05, 0.44], { frame: [X, up, d], c: 'frame' });
    g.rod([0, 0.18, 0.58], [0, 0.03, 0.58], 0.03, 'frame');
  }
}

function thrust(t) {
  const tor = mix(-54, -91, t);
  const hip = along([0, 0.53, -0.4], [0, cos(tor), sin(tor)], -(SPINE - 0.06));
  return { hip, tor, head: mix(-30, -58, t), foot: [0.18, 0.08, 0.5], knee: [0.2, 1, 0.2], hh: [0.3, 0.0, 0.135], elbow: [1, 0.3, -0.4], thumb: IN };
}

/** Overhead arms and upright handles of the fly machine. */
function flyArms(g, J, z) {
  const y = J.neck[1] + 0.42;
  g.box([0, y + 0.03, z], [0.34, 0.06, 0.1], { c: 'frame' });
  g.rod([0, y + 0.03, z], [0, 1.5, z < 0 ? -0.5 : 0.66], 0.026, 'frame');
  for (const l of [J.L, J.R]) {
    const piv = [l.s * 0.13, y, z];
    const top = [l.grip[0], y - 0.02, l.grip[2]];
    g.disc(piv, UP, 0.04, 0.06, 'steel');
    g.path([piv, top, [l.grip[0], l.grip[1] + 0.12, l.grip[2]]], 0.02, 'frame');
    g.rod([l.grip[0], l.grip[1] + 0.13, l.grip[2]], [l.grip[0], l.grip[1] - 0.1, l.grip[2]], 0.017, 'rope');
  }
}

/** The knee pads of the hip machines: `side` 1 pushes outwards, -1 squeezes inwards. */
function hipPads(g, J, side) {
  G.seat(g, J, { d: 0.42, z: 0.06 });
  G.backPad(g, J, { h: 0.62 });
  for (const l of [J.L, J.R]) {
    const out = norm([l.s * l.th[2] * 1, 0, -l.th[0] * l.s * 1]);
    const o = mul(out, side);
    const pad = add(along(l.kn, l.th, -0.07), mul(o, 0.085));
    const fr = [o, UP, norm([-o[2], 0, o[0]])];
    g.box(pad, [0.05, 0.13, 0.19], { frame: fr, round: 0.022 });
    const piv = [l.s * 0.12, 0.3, 0.06];
    const low = [pad[0] + o[0] * 0.03, 0.3, pad[2] + o[2] * 0.03];
    g.path([piv, low, add(pad, mul(o, 0.03))], 0.02, 'frame');
    const f = l.an;
    g.box([f[0], f[1] - 0.095, f[2] + 0.04], [0.12, 0.03, 0.24], { c: 'frame' });
    g.rod([f[0], f[1] - 0.1, f[2]], low, 0.016, 'frame');
    g.rod([l.s * 0.27, 0.42, 0.0], [l.s * 0.27, 0.57, 0.0], 0.014, 'steel');
    g.rod([l.s * 0.27, 0.42, 0.0], [l.s * 0.14, 0.42, 0.0], 0.014, 'steel');
  }
  G.stack(g, 0, -0.42, 0);
}

function legMachine(g, J, p) {
  G.seat(g, J, { d: 0.46, z: 0.13 });
  G.backPad(g, J, { h: 0.66 });
  G.stack(g, 0, -0.5, p * 0.3);
  const k = mid(J.L.kn, J.R.kn);
  const a = mid(J.L.an, J.R.an);
  const pad = along(along(a, J.L.shin, -0.045), J.L.front, 0.08);
  G.roller(g, pad, 0.2, 0.05);
  const piv = [0.26, k[1] - 0.01, k[2]];
  g.disc(piv, [1, 0, 0], 0.06, 0.05, 'steel');
  g.path([piv, [0.26, pad[1], pad[2]], [0.18, pad[1], pad[2]]], 0.02, 'frame');
  g.rod(piv, [0.1, 0.45, 0.2], 0.022, 'frame');
  for (const s of [1, -1]) g.rod([s * 0.26, 0.5, 0.0], [s * 0.26, 0.61, 0.0], 0.014, 'steel');
  for (const s of [1, -1]) g.rod([s * 0.26, 0.5, 0.0], [s * 0.14, 0.48, 0.0], 0.014, 'steel');
}

function crunchMachine(g, J, p) {
  G.seat(g, J, { d: 0.42, z: 0.08 });
  G.stack(g, 0, -0.52, p * 0.25);
  g.box([0, 0.78, -0.17], [0.28, 0.3, 0.06], { round: 0.03 });
  const n = at(J.neck, J.chest, [0, -0.08, -0.145]);
  g.box(n, [0.34, 0.16, 0.065], { frame: J.chest, round: 0.03 });
  const over = at(J.neck, J.chest, [0, 0.06, -0.19]);
  g.path([[0, 0.86, -0.3], over], 0.024, 'frame');
  g.rod([0, 0.86, -0.3], [0, 0.86, -0.5], 0.024, 'frame');
  for (const l of [J.L, J.R]) {
    const c = at(J.neck, J.chest, [l.s * 0.15, 0.13, -0.04]);
    g.path([over, at(J.neck, J.chest, [l.s * 0.15, 0.1, -0.17]), c, along(l.grip, J.chest[1], 0.05)], 0.015, 'steel');
    g.rod(along(l.grip, J.chest[1], 0.06), along(l.grip, J.chest[1], -0.06), 0.0165, 'rope');
  }
  G.roller(g, [0, mid(J.L.an, J.R.an)[1] + 0.05, mid(J.L.an, J.R.an)[2] + 0.095], 0.2, 0.04);
  g.rod([0, 0.13, 0.53], [0, 0.04, 0.1], 0.022, 'frame');
}

const flatSeat = (g, J) => G.bench(g, [J.hip[1] - 0.1, J.hip[2] + 0.2], [J.hip[1] - 0.1, J.hip[2] - 0.55]);

function pullBar(g, z = 0) {
  g.rod([-0.62, 2.2, 0], [0.62, 2.2, 0], 0.018, 'steel', { held: true });
  for (const s of [1, -1]) {
    g.box([s * 0.62, 1.12, z], [0.06, 2.24, 0.06], { c: 'frame', round: 0.012 });
    if (z) g.rod([s * 0.62, 2.2, z], [s * 0.62, 2.2, 0], 0.022, 'frame');
    g.box([s * 0.62, 0.03, z], [0.07, 0.06, 0.8], { c: 'frame' });
  }
}

/** Seat, knee pad and column of the pulldown station. Returns where the cable comes down. */
function pulldown(g, J, z) {
  G.seat(g, J, { d: 0.36, z: 0.04 });
  const k = mid(J.L.kn, J.R.kn);
  G.roller(g, [0, k[1] + 0.115, k[2] - 0.09], 0.23, 0.05);
  g.rod([0, k[1] + 0.115, k[2] - 0.09], [0, k[1] + 0.06, 0.78], 0.022, 'frame');
  const from = [0, 2.1, z];
  const m = mid(J.L.grip, J.R.grip);
  G.tower(g, 0, 0.8, { y: 1.96, yaw: 180, h: 2.24, pull: (1.62 - m[1]) * 0.9 });
  g.box([0, 2.2, 0.52], [0.07, 0.07, 0.7], { c: 'frame' });
  g.disc([0, 2.13, z - 0.03], [1, 0, 0], 0.05, 0.03, 'steel');
  return from;
}

function tbar(g, J, kind) {
  const F = J.pel;
  g.box(at(J.hip, F, [0, 0.33, 0.15]), [0.24, 0.5, 0.07], { frame: F, round: 0.03 });
  g.rod(at(J.hip, F, [0, 0.12, 0.19]), [0, 0.08, 0.2], 0.026, 'frame');
  g.rod(at(J.hip, F, [0, 0.45, 0.19]), [0, 0.32, 0.17], 0.022, 'frame');
  const h = mid(J.L.grip, J.R.grip);
  const piv = [0, 0.1, -0.95];
  const d = norm(sub(h, piv));
  const end = along(h, d, 0.42);
  // The lever runs under the pad on both sides of its post, and joins up in front.
  for (const s of [1, -1]) g.rod([s * 0.21, 0.1, -0.95], [s * 0.21, along(h, d, 0.12)[1] - 0.05, along(h, d, 0.12)[2]], 0.017, 'steel');
  const y = along(h, d, 0.12);
  g.rod([-0.21, y[1] - 0.05, y[2]], [0.21, y[1] - 0.05, y[2]], 0.018, 'steel');
  g.rod([0, y[1] - 0.05, y[2]], [0, end[1] - 0.05, end[2]], 0.02, 'steel');
  for (const k of [0.0, 0.045]) g.disc([0, end[1] - 0.05, end[2] - 0.1 + k], d, 0.17, 0.038, k ? 'iron2' : 'iron');
  if (kind === 'wide') {
    g.path([[-0.46, h[1] - 0.04, h[2]], [-0.38, h[1], h[2]], [-0.2, h[1], h[2]], [0, y[1] - 0.05, y[2]], [0.2, h[1], h[2]], [0.38, h[1], h[2]], [0.46, h[1] - 0.04, h[2]]], 0.0145, 'rope');
  } else {
    for (const l of [J.L, J.R]) g.path([along(l.grip, l.thumb, -0.06), along(l.grip, l.thumb, 0.065), [0, y[1] - 0.05, y[2]]], 0.0145, 'rope');
  }
  const f = mid(J.L.an, J.R.an);
  g.box([0, f[1] - 0.1, f[2] + 0.05], [0.62, 0.04, 0.32], { c: 'frame' });
  g.box([0, 0.025, -0.1], [0.08, 0.05, 1.8], { c: 'frame' });
  for (const z of [-0.95, 0.62]) g.box([0, 0.025, z], [0.56, 0.05, 0.07], { c: 'frame' });
  g.box([0, 0.075, -0.45], [0.4, 0.06, 0.1], { c: 'frame' });
}

// ---------- Cardio ----------

const BELT = 0.2;
/** Walking or running: hips, legs and swinging arms from the phase of the left leg. */
function gait(t, { run = false, slope = 0 }) {
  const lean = run ? 7 : 4;
  const legAt = (k) => {
    const c = cos(k * 360);
    const s = sin(k * 360);
    // Forward swing with the knee folding on the way through, straighter as the foot lands.
    const th = run ? 12 + 36 * c : 5 + 23 * c;
    const fold = run ? 16 + 78 * Math.max(0, -s) ** 1.3 + 10 * Math.max(0, s) : 6 + 52 * Math.max(0, -s) ** 1.6 + 5 * Math.max(0, s);
    return { t: [th, 3], s: [th - fold, 2] };
  };
  const q = pair(t, legAt);
  const rise = (z) => Math.tan((slope * Math.PI) / 180) * z;
  const drop = (l) => {
    const z = THIGH * sin(l.t[0]) + SHIN * sin(l.s[0]);
    return THIGH * cos(l.t[0]) + SHIN * cos(l.s[0]) + 0.075 + rise(z);
  };
  const lift = run ? 0.028 * Math.max(0, cos(t * 720 + 20)) : 0;
  const a = (k) => {
    const c = cos(k * 360);
    return run ? { u: [-38 * c - 4, 14], f: [86 - 34 * c, -18] } : { u: [-20 * c, 10], f: [16 - 20 * c, 4] };
  };
  const foot = (l) => [Math.max(58, Math.min(116, 90 + (l.s[0] + (run ? 14 : 4)) * 0.75)), 5];
  return {
    hip: [0, BELT + Math.max(drop(q.L), drop(q.R)) + lift, 0.02],
    tor: lean,
    head: 2,
    leg: q.L,
    legR: q.R,
    toe: foot(q.L),
    toeR: foot(q.R),
    arm: a(t),
    armR: a(t + 0.5),
    thumb: 'n',
    hipTwist: 6 * cos(t * 360),
    twist: -8 * cos(t * 360),
    headTwist: 0,
  };
}
function treadmill(g, slope, run) {
  const u = [0, cos(slope), -sin(slope)];
  const d = [0, sin(slope), cos(slope)];
  const F = [[1, 0, 0], u, d];
  const c = [0, BELT - 0.055, 0.05];
  g.box(along(c, u, 0.0), [0.62, 0.09, 1.62], { frame: F, c: 'frame' });
  g.box(along(c, u, 0.04), [0.46, 0.03, 1.58], { frame: F, c: 'belt', round: 0.01 });
  for (let i = 0; i < 4; i++) {
    const z = 0.72 - ((run + i * 0.375) % 1.5);
    g.box(along(along(c, u, 0.0555), d, z), [0.44, 0.003, 0.02], { frame: F, c: 'frame', round: 0.001 });
  }
  const f = along(c, d, 0.72);
  for (const s of [1, -1]) {
    g.rod([s * 0.3, f[1], f[2]], [s * 0.3, 1.18, f[2] + 0.12], 0.026, 'frame');
    g.rod([s * 0.3, 1.1, f[2] + 0.1], [s * 0.3, 1.08, f[2] - 0.14], 0.02, 'steel');
  }
  g.box([0, 1.24, f[2] + 0.12], [0.62, 0.2, 0.05], { pitch: 30, c: 'iron' });
  g.box([0, 0.05, f[2]], [0.62, 0.1, 0.16], { c: 'frame' });
}

const CRANK = [0, 0.4, 0.05];
function pedal(k) {
  const a = k * 360;
  const p = [0.12, CRANK[1] + 0.165 * cos(a), CRANK[2] + 0.165 * sin(a)];
  const el = 90 - 14 + 12 * cos(a + 40);
  const d = dir(el, 0);
  return { foot: [p[0], p[1] - d[1] * 0.1 + 0.082, p[2] - d[2] * 0.1], toe: [el, 0], at: p };
}
function bike(g, J, t) {
  const seatY = J.hip[1] - 0.125;
  g.box([0, seatY, J.hip[2] - 0.03], [0.17, 0.06, 0.26], { round: 0.028 });
  g.box([0, seatY + 0.002, J.hip[2] + 0.13], [0.07, 0.05, 0.16], { round: 0.022 });
  g.rod([0, seatY - 0.03, J.hip[2] - 0.02], [0, 0.42, -0.06], 0.022, 'steel');
  g.path([[0, 0.42, -0.06], CRANK, [0, 0.5, 0.42], [0, 1.02, 0.38]], 0.03, 'frame');
  g.path([[0, 0.42, -0.06], [0, 0.06, -0.42]], 0.028, 'frame');
  g.path([[0, 0.5, 0.42], [0, 0.06, 0.72]], 0.028, 'frame');
  g.box([0, 0.03, -0.42], [0.5, 0.06, 0.08], { c: 'frame' });
  g.box([0, 0.03, 0.72], [0.5, 0.06, 0.08], { c: 'frame' });
  g.disc([0, 0.36, 0.5], [1, 0, 0], 0.24, 0.05, 'iron2');
  g.disc(CRANK, [1, 0, 0], 0.09, 0.04, 'steel');
  for (const [k, s] of [[t, 1], [t + 0.5, -1]]) {
    const p = pedal(k).at;
    g.rod([s * 0.05, CRANK[1], CRANK[2]], [s * 0.06, p[1], p[2]], 0.014, 'steel');
    g.rod([s * 0.06, p[1], p[2]], [s * 0.17, p[1], p[2]], 0.012, 'steel');
    const l = s > 0 ? J.L : J.R;
    const n = norm(sub(l.toeDir, mul(UP, 0)));
    g.box([s * 0.12, p[1] - 0.012, p[2]], [0.1, 0.022, 0.09], { frame: [[1, 0, 0], norm([0, n[2], -n[1]]), n], c: 'iron' });
  }
  const h = J.L.grip;
  g.rod([0, 1.02, 0.38], [0, h[1] - 0.01, h[2] - 0.03], 0.02, 'frame');
  g.path([[-0.24, h[1], h[2]], [0.24, h[1], h[2]]], 0.017, 'rope');
  g.box([0, h[1] + 0.07, h[2] + 0.05], [0.16, 0.1, 0.03], { pitch: 30, c: 'iron' });
}
function elliptical(g, J, t) {
  const hub = [0, 0.42, -0.62];
  g.disc(hub, [1, 0, 0], 0.27, 0.08, 'iron2');
  g.box([0, 0.03, 0.0], [0.1, 0.06, 1.7], { c: 'frame' });
  for (const z of [-0.8, 0.82]) g.box([0, 0.03, z], [0.56, 0.06, 0.08], { c: 'frame' });
  g.rod([0, 0.05, -0.62], hub, 0.03, 'frame');
  g.path([[0, 0.05, 0.72], [0, 1.0, 0.62], [0, 1.34, 0.58]], 0.03, 'frame');
  g.box([0, 1.38, 0.58], [0.24, 0.17, 0.04], { pitch: 25, c: 'iron' });
  for (const l of [J.L, J.R]) {
    const s = l.s;
    const f = l.an;
    const x = s * 0.11;
    const ph = (s > 0 ? t : t + 0.5) * 360;
    const pedalAt = [x, f[1] - 0.1, f[2] + 0.05];
    g.box(pedalAt, [0.13, 0.03, 0.32], { frame: [[1, 0, 0], norm([0, l.toeDir[2], -l.toeDir[1]]), l.toeDir], c: 'iron' });
    const crank = [s * 0.06, hub[1] + 0.09 * sin(ph), hub[2] + 0.09 * cos(ph)];
    const front = [s * 0.2, 0.34, 0.56 + 0.13 * cos(ph)];
    g.path([crank, [x, pedalAt[1] - 0.03, pedalAt[2]], front], 0.018, 'frame');
    g.path([front, [s * 0.24, 0.86, 0.6], [s * 0.27, l.grip[1] - 0.12, l.grip[2]], [s * 0.27, l.grip[1] + 0.09, l.grip[2] - 0.01]], 0.017, 'steel');
    g.rod([s * 0.03, 0.86, 0.62], [s * 0.24, 0.86, 0.6], 0.018, 'frame');
  }
}

const STEP = { h: 0.2, d: 0.25 };
/** One full turn is two steps: each foot rides one step down, then reaches for the next. */
function stairs(t) {
  const f = (k) => {
    const q = ((k % 1) + 1) % 1;
    const down = 0.62;
    const top = [0.44 + 0.08, 0.3];
    const low = [top[0] - STEP.h * 1.24, top[1] - STEP.d * 1.24];
    if (q < down) return [0.11, mix(top[0], low[0], q / down), mix(top[1], low[1], q / down)];
    const s = (q - down) / (1 - down);
    const e = s * s * (3 - 2 * s);
    return [0.11, mix(low[0], top[0], e) + 0.13 * Math.sin(Math.PI * s), mix(low[1], top[1], e) - 0.03 * Math.sin(Math.PI * s)];
  };
  const L = f(t);
  const R = f(t + 0.5);
  return { hip: [0, 1.1, 0.06], tor: 9, head: 4, foot: L, footR: R, toe: [88, 5], toeR: [88, 5], knee: [0.12, 0.1, 1], hand: [0.31, 1.16, 0.4], elbow: [0.4, -1, -0.5], thumb: FWD };
}
function stairMachine(g, J, t) {
  const move = ((t * 2) % 1) * 0.806;
  for (let i = -1; i < 4; i++) {
    const k = i - move + 1;
    const y = 0.44 - STEP.h * 1.24 + k * STEP.h + 0.0;
    const z = 0.3 - STEP.d * 1.24 + k * STEP.d + 0.05;
    if (y < 0.05 || y > 0.8) continue;
    g.box([0, y - 0.02, z], [0.5, 0.04, STEP.d + 0.04], { c: 'iron' });
    g.box([0, y - 0.11, z + STEP.d / 2], [0.5, 0.17, 0.02], { c: 'belt', round: 0.008 });
  }
  for (const s of [1, -1]) {
    const F = [[1, 0, 0], norm([0, STEP.d, -STEP.h]), norm([0, STEP.h, STEP.d])];
    g.box([s * 0.29, 0.2, 0.32], [0.05, 0.12, 1.1], { frame: F, c: 'frame' });
    g.path([[s * 0.31, 0.3, 0.05], [s * 0.31, 1.1, 0.05], [s * 0.31, 1.2, 0.62], [s * 0.31, 0.78, 0.86]], 0.02, 'steel');
  }
  g.box([0, 0.4, 0.88], [0.62, 0.8, 0.12], { c: 'frame' });
  g.rod([0, 0.8, 0.88], [0, 1.36, 0.8], 0.03, 'frame');
  g.box([0, 1.42, 0.78], [0.42, 0.24, 0.05], { pitch: 25, c: 'iron' });
  g.box([0, 0.03, 0.42], [0.62, 0.06, 1.1], { c: 'frame' });
}

// ---------- Reading a movement ----------

const REP = [1.15, 0.3, 1.45, 0.3]; // out, hold, back, rest, in seconds
const ease = (x) => x * x * (3 - 2 * x);

/** Seconds of one full cycle. */
export const cycle = (m) => m.loop || REP.reduce((a, b) => a + b, 0) * (m.short ? 0.92 : 1);

/** Where in the movement the figure is `s` seconds in: 0 at the start of a repetition, 1 at its end. */
export function phase(m, s) {
  const c = cycle(m);
  const x = (((s % c) + c) % c) / c;
  if (m.loop) return x;
  if (m.sway) return 0.5 - 0.5 * Math.cos(x * Math.PI * 2);
  let k = x * REP.reduce((a, b) => a + b, 0);
  if (k < REP[0]) return ease(k / REP[0]);
  k -= REP[0];
  if (k < REP[1]) return 1;
  k -= REP[1];
  return k < REP[2] ? 1 - ease(k / REP[2]) : 0;
}

/** Joints and equipment at one moment of a movement. */
export function frame(m, t) {
  const J = solve(m.pose(t));
  const g = G.kit();
  m.gear?.(g, J, t);
  return { J, gear: g.out };
}

/** The movement shown for an exercise, or null when there is none. */
export function moveKey(ex) {
  const k = demoSource(ex);
  return Object.hasOwn(MOVES, k) ? k : null;
}
