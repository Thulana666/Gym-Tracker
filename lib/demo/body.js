// The figure: turns a pose (a handful of angles and hand/foot targets) into joints, and joints
// into shapes to draw. Nothing here touches the screen, so tests can check every movement.
import { add, along, at, basis, cos, cross, dir, dot, len, mix, mul, norm, perp, sin, sub } from './vec.js';

export const UPPER_ARM = 0.285;
export const FOREARM = 0.255;
export const GRIP = 0.07; // wrist to the middle of a closed hand
export const THIGH = 0.43;
export const SHIN = 0.42;
export const SPINE = 0.51; // hip line to the base of the neck

/** Middle joint of a two-bone limb, bent towards `pole`. The end lands on `target` if it is in reach. */
function reach(a, target, l1, l2, pole) {
  const v = sub(target, a);
  const d = Math.min(Math.max(len(v), Math.abs(l1 - l2) + 0.01), (l1 + l2) * 0.9995);
  const n = norm(v);
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { joint: along(along(a, n, x), perp(pole, n), h), end: along(a, n, d) };
}

/** [left, up, front] of a spine segment: pitched forwards, bent to the left, then turned to the left. */
function spineFrame(pitch, side, twist) {
  const l = [1, 0, 0];
  const u = [0, cos(pitch), sin(pitch)];
  const f = [0, -sin(pitch), cos(pitch)];
  const u1 = along(mul(u, cos(side)), l, sin(side));
  const l1 = along(mul(l, cos(side)), u, -sin(side));
  return [along(mul(l1, cos(twist)), f, -sin(twist)), u1, along(mul(f, cos(twist)), l1, sin(twist))];
}

const flip = (v, s) => [v[0] * s, v[1], v[2]];
const aim = (d, s) => flip(d.length === 3 ? norm(d) : dir(d[0], d[1]), s);

/**
 * Pose fields (all optional). Side values are written for the left side, x pointing outwards; the
 * right side mirrors them unless the same field ending in R is given.
 *   hip [x,y,z] · tor pitch of the back (0 upright, 90 face down, -90 on the back) · curl, side, twist
 *   of the upper back · head pitch · shrug · pro (shoulders forwards)
 *   arm {u, f, h}: directions of upper arm, forearm and hand, as [el, az] or a vector
 *   hand [x,y,z] target, or hc (from the neck) / hh (from the hips) as [out, up, front] · elbow pole
 *   thumb direction, or 'n' for a neutral grip · palm: direction of a flat hand (target = wrist)
 *   leg {t, s} directions of thigh and shin · foot [x,y,z] ankle target · knee pole
 *   toe [el, az] of the foot, or a number: degrees it points away from a right angle to the shin
 */
export function solve(p) {
  const tor = p.tor || 0;
  const curl = p.curl || 0;
  const side = p.side || 0;
  const twist = p.twist || 0;
  const hip = p.hip || [0, 0.925, 0];
  const pel = spineFrame(tor, p.hipSide || 0, p.hipTwist || 0);
  const abd = spineFrame(tor + curl * 0.5, side * 0.5, twist * 0.5);
  const chest = spineFrame(tor + curl, side, twist);
  const waist = along(hip, pel[1], 0.11);
  const ribs = along(waist, abd[1], 0.15);
  const neck = along(ribs, chest[1], 0.25);
  const head = spineFrame(p.head ?? (tor + curl) * 0.75, side * 0.7, twist * (p.headTwist ?? 0.8));

  const limb = (s) => {
    const own = (k) => (s < 0 && p[`${k}R`] !== undefined ? p[`${k}R`] : p[k]);
    // Arm. The shoulder rises a little as the arm goes overhead, as a real one does.
    const base = at(neck, chest, [0.182 * s, -0.035 + (own('shrug') || 0), own('pro') || 0]);
    const arm = own('arm');
    const palm = own('palm');
    const free = s < 0 && p.armR && !p.handR; // this arm is only posed, whatever the other one reaches for
    const spot = free ? null : own('hand') ? flip(own('hand'), s) : own('hc') ? at(neck, chest, flip(own('hc'), s)) : own('hh') ? at(hip, pel, flip(own('hh'), s)) : null;
    const fk = !spot;
    const uDir = fk ? aim(arm?.u || [7, 80], s) : norm(sub(spot, base));
    const sh = along(base, chest[1], 0.055 * Math.max(0, dot(uDir, chest[1])));
    const pole = flip(own('elbow') || [0.4, -1, -0.5], s);
    const l2 = palm ? FOREARM : FOREARM + GRIP;
    let el;
    let fDir;
    let miss = 0;
    if (fk) {
      el = along(sh, uDir, UPPER_ARM);
      fDir = aim(arm?.f || arm?.u || [9, 40], s);
    } else {
      const r = reach(sh, spot, UPPER_ARM, l2, pole);
      el = r.joint;
      fDir = norm(sub(r.end, el));
      miss = len(sub(r.end, spot));
    }
    const up = norm(sub(el, sh));
    const wr = along(el, fDir, FOREARM);
    const hDir = palm ? aim(palm, s) : arm?.h ? aim(arm.h, s) : fDir;
    const grip = along(wr, hDir, GRIP);
    const t = own('thumb') || (palm ? [-1, 0, 0] : 'n');
    const thumb = t === 'n' ? cross(hDir, [1, 0, 0]) : perp(flip(t, s), hDir);
    // The inside of the elbow. A straight arm has none of its own, so it eases to the thumb side.
    const bend = along(fDir, up, -dot(fDir, up));
    const pit = norm(add(mul(bend, 3), mul(perp(own('pit') ? flip(own('pit'), s) : add(chest[2], mul(chest[0], 0.35 * s)), up), 0.35)));

    // Leg.
    const hj = along(hip, pel[0], 0.095 * s);
    const leg = own('leg');
    const foot = own('foot');
    const kneePole = flip(own('knee') || [0.18, 0, 1], s);
    let kn;
    let an;
    let slip = 0;
    if (leg) {
      kn = along(hj, aim(leg.t, s), THIGH);
      an = along(kn, aim(leg.s || leg.t, s), SHIN);
    } else {
      const to = flip(foot || [0.11, 0.08, 0], s);
      const r = reach(hj, to, THIGH, SHIN, kneePole);
      kn = r.joint;
      an = r.end;
      slip = len(sub(an, to));
    }
    const th = norm(sub(kn, hj));
    const shin = norm(sub(an, kn));
    const kneeBend = along(th, shin, -dot(th, shin));
    const front = norm(add(mul(kneeBend, 3), mul(perp(kneePole, shin), 0.25)));
    const thFront = norm(add(mul(along(shin, th, -dot(shin, th)), -3), mul(perp(kneePole, th), 0.25)));
    const toe = own('toe') ?? [90, 9];
    const toeDir = Array.isArray(toe) ? aim(toe, s) : norm(add(mul(front, cos(toe)), mul(shin, sin(toe))));
    return { s, sh, el, wr, grip, up, fDir, hDir, thumb, pit, palm: !!palm, hj, kn, an, th, shin, front, thFront, toeDir, miss, slip, fk };
  };
  return { hip, waist, ribs, neck, pel, abd, chest, head, L: limb(1), R: limb(-1) };
}

/** Where the ankle is when the ball of the foot stays put and the heel moves. */
export function heel(ball, el, up = [0, 1, 0]) {
  const d = dir(el, 0);
  return add(along(ball, d, -0.13), mul(perp(up, d), 0.062));
}

/** Blends poses: numbers and lists of numbers slide, anything else is taken from the nearer one. */
export function blend(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return mix(a, b, t);
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => mix(v, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out = { ...a, ...b };
    for (const k of Object.keys(a)) if (k in b) out[k] = blend(a[k], b[k], t);
    return out;
  }
  return b === undefined || (t < 0.5 && a !== undefined) ? a : b;
}

// ---------- Shapes ----------

/** Outline radii of the limbs along their length, turned into round shapes by the renderer. */
export const PROFILES = {
  thigh: { l: THIGH, r: [[-0.05, 0], [-0.035, 0.05], [0, 0.074], [0.1, 0.08], [0.24, 0.066], [0.36, 0.051], [0.43, 0.049], [0.462, 0.036], [0.476, 0]] },
  shorts: { l: 0.13, r: [[-0.09, 0], [-0.082, 0.034], [-0.05, 0.07], [0, 0.088], [0.06, 0.092], [0.115, 0.089], [0.124, 0.087], [0.128, 0.081], [0.129, 0.06]] },
  shin: { l: SHIN, r: [[-0.045, 0], [-0.03, 0.034], [0, 0.047], [0.1, 0.05], [0.22, 0.041], [0.34, 0.03], [0.42, 0.031], [0.445, 0]] },
  uarm: { l: UPPER_ARM, r: [[-0.04, 0], [-0.025, 0.034], [0, 0.044], [0.1, 0.043], [0.22, 0.035], [0.285, 0.034], [0.305, 0.024], [0.314, 0]] },
  farm: { l: FOREARM, r: [[-0.034, 0], [-0.02, 0.026], [0, 0.036], [0.06, 0.042], [0.14, 0.035], [0.22, 0.026], [0.265, 0.024], [0.28, 0]] },
  neck: { l: 0.13, r: [[-0.03, 0.062], [0, 0.056], [0.05, 0.048], [0.13, 0.046]] },
  head: { l: 0.22, r: [[-0.114, 0], [-0.111, 0.018], [-0.1, 0.034], [-0.075, 0.049], [-0.035, 0.064], [0.005, 0.075], [0.04, 0.079], [0.07, 0.074], [0.095, 0.058], [0.111, 0.034], [0.118, 0.014], [0.119, 0]] },
};

const ball = (out, frame, o, p, size, c, m) => out.push({ m: 'ball', r: frame, t: at(o, frame, p), s: size, c, muscle: m, body: true });
const tube = (out, name, a, frame, c, m) => out.push({ m: name, r: frame, t: a, s: [1, 1, 1], c, muscle: m, body: true });

/** The body as a list of shapes. `muscle` marks the parts that light up. */
export function bodyShapes(J) {
  const out = [];
  const { pel, abd, chest, head } = J;
  // Trunk
  ball(out, pel, J.hip, [0, 0.015, 0], [0.147, 0.105, 0.102], 'shorts');
  ball(out, abd, J.waist, [0, 0.055, -0.004], [0.13, 0.15, 0.09], 'skin');
  ball(out, chest, J.neck, [0, -0.15, -0.006], [0.158, 0.165, 0.104], 'skin');
  for (const s of [1, -1]) {
    ball(out, pel, J.hip, [0.066 * s, -0.022, -0.058], [0.08, 0.088, 0.074], 'shorts', 'glutes');
    ball(out, pel, J.hip, [0.13 * s, 0.002, -0.03], [0.054, 0.072, 0.066], 'shorts', 'glutes');
    for (const [k, y] of [0.128, 0.07, 0.012].entries()) ball(out, abd, J.waist, [0.033 * s, y, 0.071 - k * 0.002], [0.034, 0.03, 0.024], 'skin', 'abs');
    ball(out, abd, J.waist, [0.092 * s, 0.045, 0.03], [0.038, 0.09, 0.05], 'skin', 'obliques');
    ball(out, abd, J.waist, [0.034 * s, 0.05, -0.064], [0.031, 0.125, 0.028], 'skin', 'back');
    ball(out, chest, J.neck, [0.078 * s, -0.094, 0.07], [0.086, 0.07, 0.034], 'skin', 'chest');
    ball(out, chest, J.neck, [0.098 * s, -0.165, -0.044], [0.062, 0.13, 0.058], 'skin', 'back');
    ball(out, chest, J.neck, [0.062 * s, -0.09, -0.074], [0.062, 0.062, 0.036], 'skin', 'back');
    ball(out, chest, J.neck, [0.024 * s, -0.075, -0.09], [0.028, 0.1, 0.022], 'skin', 'traps');
  }
  // Head and neck
  const hn = basis(along(mul(chest[1], 0.6), head[1], 0.7), head[2]);
  tube(out, 'neck', at(J.neck, chest, [0, -0.02, -0.008]), hn, 'skin');
  const skull = at(along(J.neck, hn[1], 0.1), head, [0, 0.095, 0.012]);
  // An egg with its narrow end forwards for the chin, and a hint of a nose to show where it faces.
  const tilt = [head[0], along(mul(head[1], cos(15)), head[2], -sin(15)), along(mul(head[2], cos(15)), head[1], sin(15))];
  out.push({ m: 'head', r: tilt, t: skull, s: [0.94, 1, 1.12], c: 'skin', body: true });
  ball(out, tilt, skull, [0, -0.012, 0.078], [0.011, 0.024, 0.017], 'skin');
  for (const s of [1, -1]) ball(out, head, skull, [0.069 * s, -0.004, -0.004], [0.01, 0.024, 0.015], 'skin');

  for (const l of [J.L, J.R]) {
    const { s } = l;
    // Shoulder and arm
    const top = along(J.neck, hn[1], 0.045);
    const tr = sub(l.sh, top);
    out.push({ m: 'ball', r: basis(tr, chest[2]), t: along(along(top, tr, 0.42), chest[2], -0.02), s: [0.034, len(tr) * 0.52, 0.036], c: 'skin', muscle: 'traps', body: true });
    const uf = basis(l.up, l.pit);
    const out1 = dot(uf[0], l.sh) - dot(uf[0], J.neck) >= 0 ? 1 : -1; // which way "outwards" points in the arm's own frame
    tube(out, 'uarm', l.sh, uf, 'skin');
    ball(out, uf, l.sh, [0.008 * out1, 0.028, 0], [0.057, 0.084, 0.06], 'skin', 'shoulders');
    ball(out, uf, l.sh, [0, 0.165, 0.019], [0.03, 0.088, 0.03], 'skin', 'biceps');
    ball(out, uf, l.sh, [0.006 * out1, 0.15, -0.019], [0.034, 0.105, 0.033], 'skin', 'triceps');
    tube(out, 'farm', l.el, basis(l.fDir, l.thumb), 'skin', 'forearms');
    const hf = basis(l.hDir, l.thumb);
    if (l.palm) {
      ball(out, hf, l.wr, [0, 0.062, 0], [0.017, 0.075, 0.041], 'skin');
      ball(out, hf, l.wr, [0, 0.045, 0.04], [0.012, 0.034, 0.012], 'skin');
    } else {
      ball(out, hf, l.wr, [0, GRIP - 0.008, 0], [0.033, 0.041, 0.042], 'skin');
      ball(out, hf, l.wr, [0, GRIP + 0.012, 0.038], [0.02, 0.018, 0.018], 'skin');
    }
    // Leg
    const tf = basis(l.th, l.thFront);
    const o = dot(tf[0], J.pel[0]) * s >= 0 ? 1 : -1;
    tube(out, 'thigh', l.hj, tf, 'skin');
    tube(out, 'shorts', l.hj, tf, 'shorts');
    ball(out, tf, l.hj, [0, 0.215, 0.031], [0.042, 0.165, 0.044], 'skin', 'quads');
    ball(out, tf, l.hj, [0.034 * o, 0.225, 0.012], [0.04, 0.155, 0.048], 'skin', 'quads');
    ball(out, tf, l.hj, [-0.027 * o, 0.33, 0.023], [0.03, 0.068, 0.032], 'skin', 'quads');
    for (const k of [0.021, -0.021]) ball(out, tf, l.hj, [k, 0.225, -0.032], [0.034, 0.155, 0.04], 'skin', 'hamstrings');
    ball(out, tf, l.hj, [-0.04 * o, 0.135, -0.004], [0.037, 0.115, 0.048], 'skin', 'adductors');
    const sf = basis(l.shin, l.front);
    tube(out, 'shin', l.kn, sf, 'skin');
    ball(out, sf, l.kn, [0, 0.0, 0.024], [0.034, 0.04, 0.03], 'skin');
    for (const k of [0.018, -0.018]) ball(out, sf, l.kn, [k, 0.125, -0.026], [0.03, 0.098, 0.033], 'skin', 'calves');
    // Shoe: the sole is at right angles to the shin side of the foot.
    const footUp = perp(mul(l.shin, -1), l.toeDir);
    const F = [cross(footUp, l.toeDir), footUp, l.toeDir];
    ball(out, F, l.an, [0, -0.028, -0.012], [0.042, 0.05, 0.052], 'shoe');
    ball(out, F, l.an, [0, -0.045, 0.075], [0.046, 0.034, 0.102], 'shoe');
    out.push({ m: 'box', dims: [0.074, 0.018, 0.224], round: 0.009, r: F, t: at(l.an, F, [0, -0.071, 0.052]), s: [1, 1, 1], c: 'sole', body: true });
  }
  return out;
}
