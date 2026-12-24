// What the picture has to hold for the whole movement, so the camera stays still while it plays.
import { at } from './vec.js';
import { frame } from './moves.js';

/** Points of the body and anything held, over a full repetition. */
export function framePoints(m) {
  if (m.close) {
    const [c, r] = m.close;
    return [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((d) => [c[0] + a * r * 0.8, c[1] + b * r, c[2] + d * r * 0.8])));
  }
  const out = [];
  for (let i = 0; i <= 4; i++) {
    const { J, gear } = frame(m, i / 4);
    out.push(at(J.neck, J.head, [0, 0.3, 0]), at(J.neck, J.head, [0, 0.2, 0.1]), J.hip);
    for (const l of [J.L, J.R]) out.push(l.sh, l.el, l.grip, l.kn, [l.an[0], l.an[1] - 0.08, l.an[2]], at(l.an, [l.toeDir, l.shin, l.front], [0.18, 0.06, 0]));
    for (const p of gear) if (p.held) out.push(p.t, at(p.t, p.r, [0, p.m === 'rod' || p.m === 'plate' ? p.s[1] : 0, 0]));
  }
  return out;
}
