import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES } from '../data/exercises.js';
import { MUSCLE_KEYS } from '../lib/constants.js';
import { FOREARM, SHIN, THIGH, UPPER_ARM, bodyShapes, solve } from '../lib/demo/body.js';
import { MOVES, cycle, frame, moveKey, phase } from '../lib/demo/moves.js';
import { framePoints } from '../lib/demo/play.js';
import { demoSource } from '../lib/demo/source.js';
import { fit } from '../lib/demo/stage.js';
import { len, sub } from '../lib/demo/vec.js';

const STEPS = 24;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test('every built-in exercise has a movement, and no movement is left over', () => {
  assert.deepEqual(EXERCISES.map((e) => e.key).filter((k) => !MOVES[k]), []);
  assert.deepEqual(Object.keys(MOVES).filter((k) => !EXERCISES.some((e) => e.key === k)), []);
});

test('hands and feet stay where they hold and stand, and nothing goes through the floor', () => {
  for (const [key, move] of Object.entries(MOVES)) {
    for (let i = 0; i <= STEPS; i++) {
      const { J, gear } = frame(move, i / STEPS);
      const at = `${key} at ${i}/${STEPS}`;
      for (const s of [...bodyShapes(J), ...gear]) assert.ok([...s.t, ...s.s, ...s.r.flat()].every(Number.isFinite), `${at}: a ${s.m} has no place`);
      for (const l of [J.L, J.R]) {
        assert.ok(l.miss < 0.01, `${at}: a hand is ${(l.miss * 100).toFixed(1)} cm off`);
        assert.ok(l.slip < 0.01, `${at}: a foot is ${(l.slip * 100).toFixed(1)} cm off`);
        assert.ok(Math.min(l.an[1], l.kn[1], l.grip[1]) > 0.03, `${at}: below the floor`);
        assert.ok(near(len(sub(l.el, l.sh)), UPPER_ARM, 1e-3) && near(len(sub(l.wr, l.el)), FOREARM, 1e-3), `${at}: arm length`);
        assert.ok(near(len(sub(l.kn, l.hj)), THIGH, 1e-3) && near(len(sub(l.an, l.kn)), SHIN, 1e-3), `${at}: leg length`);
      }
    }
  }
});

test('movements are smooth and really move', () => {
  for (const [key, move] of Object.entries(MOVES)) {
    const span = cycle(move);
    const joints = (s) => {
      const { J } = frame(move, phase(move, s));
      return [J.neck, J.hip, ...[J.L, J.R].flatMap((l) => [l.el, l.grip, l.kn, l.an])];
    };
    let before = joints(0);
    const first = before;
    let most = 0;
    for (let i = 1; i <= 120; i++) {
      const now = joints((span * i) / 120);
      now.forEach((p, k) => {
        const step = len(sub(p, before[k]));
        assert.ok(step < 0.12, `${key}: jumps ${(step * 100).toFixed(0)} cm at ${i}/120`);
        most = Math.max(most, len(sub(p, first[k])));
      });
      before = now;
    }
    assert.ok(before.every((p, k) => len(sub(p, first[k])) < 0.02), `${key}: does not end where it began`);
    // Wrist and shrug movements are small, and the twist turns the dumbbell on the spot.
    assert.ok(most > 0.03 || key === 'dumbbell-wrist-twist', `${key}: hardly moves (${(most * 100).toFixed(1)} cm)`);
  }
});

test('each muscle in the library lights up a part of the figure', () => {
  const parts = new Set(bodyShapes(solve({})).map((s) => s.muscle));
  assert.deepEqual(MUSCLE_KEYS.filter((m) => m !== 'cardio' && !parts.has(m)), []);
  for (const move of Object.values(MOVES)) for (const m of move.lit || []) assert.ok(parts.has(m), m);
});

test('the camera keeps the whole movement in the picture', () => {
  for (const [key, move] of Object.entries(MOVES)) {
    for (const aspect of [1, 4 / 3]) {
      const { c, dist } = fit(framePoints(move), move.view[0], move.view[1], aspect);
      assert.ok([...c, dist].every(Number.isFinite) && dist > 0.8 && dist < 12, `${key}: ${dist}`);
    }
  }
});

test('your own exercises use the chosen movement, then the one they vary', () => {
  assert.equal(demoSource({ key: 'push-up' }), 'push-up');
  assert.equal(demoSource({ key: 'custom-a', isCustom: true }), '');
  assert.equal(demoSource({ key: 'custom-a', isCustom: true, parentKey: 'push-up' }), 'push-up');
  assert.equal(demoSource({ key: 'custom-a', isCustom: true, parentKey: 'push-up', demo: 'triceps-dip' }), 'triceps-dip');
  assert.equal(demoSource({ key: 'custom-a', isCustom: true, parentKey: 'push-up', demo: '' }), '');
  assert.equal(demoSource({ key: 'custom-b', isCustom: true, parentKey: 'custom-a' }), '');
  assert.equal(moveKey({ key: 'custom-a', isCustom: true, demo: 'constructor' }), null);
  assert.equal(moveKey(null), null);
});
