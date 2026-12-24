// Small vector helpers for the moving figure. Metres; x = the figure's left, y = up, z = the way it faces.
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => mul(a, 1 / (len(a) || 1));
export const mix = (a, b, t) => a + (b - a) * t;
export const mid = (a, b) => mul(add(a, b), 0.5);
/** a + b·k, the most common step along a direction. */
export const along = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** The part of `a` at right angles to the unit vector `n`, as a unit vector. */
export const perp = (a, n) => norm(along(a, n, -dot(a, n)));

const DEG = Math.PI / 180;
export const sin = (d) => Math.sin(d * DEG);
export const cos = (d) => Math.cos(d * DEG);

/**
 * A direction from two angles in degrees. `el`: 0 hangs straight down, 90 is level, 180 straight
 * up, negative goes backwards. `az`: 0 is forwards, 90 out to the side, negative across the body.
 */
export const dir = (el, az = 0) => [sin(el) * sin(az), -cos(el), sin(el) * cos(az)];

/** Columns of a rotation whose y axis is `y` and whose z axis is as close to `z` as possible. */
export function basis(y, z) {
  const Y = norm(y);
  let Z = along(z, Y, -dot(z, Y));
  if (len(Z) < 1e-4) Z = along([0.02, 0.01, 1], Y, -dot([0.02, 0.01, 1], Y));
  if (len(Z) < 1e-4) Z = [1, 0, 0];
  Z = norm(Z);
  return [cross(Y, Z), Y, Z];
}
/** A point given in a frame of [x, y, z] columns. */
export const at = (o, f, p) => along(along(along(o, f[0], p[0]), f[1], p[1]), f[2], p[2]);
