// Draws the figure and its equipment with WebGL: a handful of round shapes, one light, a shadow on
// the floor. Small enough to need no 3D library.
import { basis, cos, cross, dot, len, mul, norm, sin, sub } from './vec.js';
import { PROFILES } from './body.js';

const VERT = `
attribute vec3 p; attribute vec3 n;
uniform mat3 R; uniform vec3 S, T; uniform mat4 V; uniform vec3 L; uniform float flatten;
varying vec3 vn, vw;
void main() {
  vec3 w = R * (p * S) + T;
  vn = R * (n / S);
  if (flatten > .5) { w -= L * (w.y / L.y); w.y = .002; }
  vw = w;
  gl_Position = V * vec4(w, 1.);
}`;
const FRAG = `
precision mediump float;
varying vec3 vn, vw;
uniform vec3 C, K, E, rim, sky, floorC; uniform float mode, shine;
void main() {
  if (mode > 1.5) { float d = length(vw.xz - floorC.xz) / floorC.y; gl_FragColor = vec4(C, 1.) * (smoothstep(1., .25, d) * shine); return; }
  if (mode > .5) { gl_FragColor = vec4(0., 0., 0., shine); return; }
  vec3 N = normalize(vn), Q = normalize(E - vw);
  float k = max(dot(N, K), 0.), back = max(dot(N, vec3(-K.x, .15, -K.z)), 0.), up = .5 + .5 * N.y;
  float edge = pow(1. - max(dot(N, Q), 0.), 3.);
  float spec = pow(max(dot(N, normalize(K + Q)), 0.), 40.);
  vec3 c = C * (sky * (.42 + .34 * up) + .74 * k + .16 * back) + rim * edge + spec * shine;
  gl_FragColor = vec4(c, 1.);
}`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const THEMES = {
  dark: { skin: '#aaa7a3', shorts: '#3b3e46', shoe: '#44474f', sole: '#d8d5d0', steel: '#a9adb5', iron: '#4b4f59', iron2: '#646974', frame: '#5b606b', pad: '#383c47', cable: '#cfd2d8', rope: '#8d8778', belt: '#30333b', lit: '#ff4d14', help: '#f2a27c', floor: '#ffffff', floorA: 0.075, shadow: 0.42, rim: [0.17, 0.17, 0.19], sky: [1, 1, 1.03] },
  light: { skin: '#cbc6bf', shorts: '#565a64', shoe: '#5c606a', sole: '#f3f1ed', steel: '#9da2ac', iron: '#565a65', iron2: '#717682', frame: '#8d929e', pad: '#6b707d', cable: '#6d717b', rope: '#a39b87', belt: '#565a64', lit: '#f2480f', help: '#f0ae8c', floor: '#1b1b1f', floorA: 0.07, shadow: 0.15, rim: [0.1, 0.1, 0.1], sky: [1.06, 1.06, 1.06] },
};

// ---------- Meshes ----------

/** A shape turned around the y axis from [height, radius] pairs, with smooth sides. */
function lathe(profile, seg = 22, smooth = 3) {
  const pts = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [p0, p1, p2, p3] = [profile[Math.max(0, i - 1)], profile[i], profile[i + 1], profile[Math.min(profile.length - 1, i + 2)]];
    for (let k = 0; k < smooth; k++) {
      const t = k / smooth;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      pts.push(smooth === 1 ? p1 : [cr(p0[0], p1[0], p2[0], p3[0]), Math.max(0, cr(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  pts.push(profile[profile.length - 1]);
  const v = [];
  const ix = [];
  pts.forEach(([y, r], i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dy = b[0] - a[0];
    const dr = b[1] - a[1];
    const l = Math.hypot(dy, dr) || 1;
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      v.push(Math.sin(t) * r, y, Math.cos(t) * r, (Math.sin(t) * dy) / l, -dr / l, (Math.cos(t) * dy) / l);
    }
  });
  const w = seg + 1;
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) ix.push(i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j);
  return { v, ix };
}

/** Hard-edged turned shape: each step of the profile keeps its own normals. */
function turned(profile, seg = 28) {
  const v = [];
  const ix = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const part = lathe([profile[i], profile[i + 1]], seg, 1);
    const o = v.length / 6;
    v.push(...part.v);
    ix.push(...part.ix.map((k) => k + o));
  }
  return { v, ix };
}

function roundBox([w, h, d], r) {
  const v = [];
  const ix = [];
  const half = [w / 2, h / 2, d / 2];
  // Lines at 0, 15, 30 and 45 degrees around each edge, so the corners come out round.
  const line = (H) => [-1, -0.577, -0.268, 0].map((k) => -(H - r) + k * r).concat([0, 0.268, 0.577, 1].map((k) => H - r + k * r));
  for (let ax = 0; ax < 3; ax++)
    for (const s of [1, -1]) {
      const [b, c] = [(ax + 1) % 3, (ax + 2) % 3];
      const o = v.length / 6;
      const B = line(half[b]);
      const C = line(half[c]);
      for (const y of B)
        for (const z of C) {
          const p = [0, 0, 0];
          p[ax] = s * half[ax];
          p[b] = y;
          p[c] = z;
          const q = p.map((x, i) => Math.max(-half[i] + r, Math.min(half[i] - r, x)));
          const n = norm(sub(p, q));
          v.push(...q.map((x, i) => x + n[i] * r), ...n);
        }
      const m = C.length;
      for (let i = 0; i < B.length - 1; i++)
        for (let j = 0; j < m - 1; j++) {
          const k = o + i * m + j;
          if (s > 0) ix.push(k, k + m, k + 1, k + 1, k + m, k + m + 1);
          else ix.push(k, k + 1, k + m, k + 1, k + m + 1, k + m);
        }
    }
  return { v, ix };
}

function sphere(seg, rings) {
  const m = lathe(Array.from({ length: rings + 1 }, (_, i) => [-Math.cos((i / rings) * Math.PI), Math.sin((i / rings) * Math.PI)]), seg, 1);
  for (let i = 0; i < m.v.length; i += 6) for (let k = 0; k < 3; k++) m.v[i + 3 + k] = m.v[i + k];
  return m;
}
const MESH = {
  ball: () => sphere(24, 15),
  bead: () => sphere(14, 9), // small balls
  rod: () => turned([[0, 0], [0, 1], [1, 1], [1, 0]], 14),
  plate: () => turned([[0, 0], [0, 0.26], [0.2, 0.3], [0.2, 0.72], [0, 0.78], [0, 0.9], [0.12, 1], [0.88, 1], [1, 0.9], [1, 0.78], [0.8, 0.72], [0.8, 0.3], [1, 0.26], [1, 0]], 34),
  floor: () => ({ v: [-1, 0, -1, 0, 1, 0, 1, 0, -1, 0, 1, 0, -1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], ix: [0, 2, 1, 1, 2, 3] }),
  ...Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, () => lathe(p.r, 22, 2)])),
};
// Shadows only show outlines, so they get by with a tenth of the triangles.
const COARSE = {
  ball: () => sphere(12, 6),
  rod: () => turned([[0, 1], [1, 1]], 6),
  plate: () => turned([[0, 0], [0, 1], [1, 1], [1, 0]], 18),
  ...Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, () => lathe(p.r, 10, 1)])),
};
const block = ([w, h, d]) => {
  const v = [];
  for (let i = 0; i < 8; i++) v.push(i & 1 ? w / 2 : -w / 2, i & 2 ? h / 2 : -h / 2, i & 4 ? d / 2 : -d / 2, 0, 1, 0);
  return { v, ix: [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5] };
};

// ---------- Camera ----------

const FOV = 24;
/** The eye position and view matrix looking at `c` from `yaw`/`pitch` degrees, `dist` away. */
export function camera(c, yaw, pitch, dist, aspect) {
  const back = [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)];
  const eye = [c[0] + back[0] * dist, c[1] + back[1] * dist, c[2] + back[2] * dist];
  const r = norm(cross([0, 1, 0], back));
  const u = cross(back, r);
  const f = 1 / Math.tan((FOV * Math.PI) / 360);
  const near = 0.2;
  const far = 30;
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  const t = [-dot(r, eye), -dot(u, eye), -dot(back, eye)];
  const m = new Float32Array(16);
  for (let i = 0; i < 3; i++) m.set([(f / aspect) * r[i], f * u[i], a * back[i], -back[i]], i * 4);
  m.set([(f / aspect) * t[0], f * t[1], a * t[2] + b, -t[2]], 12);
  return { eye, m, r, u, back };
}

/** Centre and distance that keep every point in the picture from this side. */
export function fit(points, yaw, pitch, aspect, margin = 1.1) {
  const { r, u, back } = camera([0, 0, 0], yaw, pitch, 1, aspect);
  const range = (ax) => {
    const d = points.map((p) => dot(p, ax));
    return [Math.min(...d), Math.max(...d)];
  };
  const [x0, x1] = range(r);
  const [y0, y1] = range(u);
  const [z0, z1] = range(back);
  const c = [0, 1, 2].map((i) => (r[i] * (x0 + x1)) / 2 + (u[i] * (y0 + y1)) / 2 + (back[i] * (z0 + z1)) / 2);
  const k = Math.tan((FOV * Math.PI) / 360);
  const dist = Math.max((x1 - x0) / 2 / (k * aspect), (y1 - y0) / 2 / k) * margin + (z1 - z0) / 2;
  return { c, dist };
}

// ---------- Renderer ----------

const LIGHT = norm([0.45, 1, 0.62]);

export function createStage(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  let prog;
  let U;
  let meshes;
  const setup = () => {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'p');
    gl.bindAttribLocation(prog, 1, 'n');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    U = Object.fromEntries(['R', 'S', 'T', 'V', 'L', 'K', 'flatten', 'C', 'E', 'rim', 'sky', 'floorC', 'mode', 'shine'].map((k) => [k, gl.getUniformLocation(prog, k)]));
    meshes = new Map();
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };
  if (!setup()) return null;

  const mesh = (p, coarse) => {
    const name = p.m === 'ball' && !coarse && Math.max(...p.s) < 0.05 ? 'bead' : p.m;
    const key = (p.m === 'box' ? `box${p.dims.map((d) => d.toFixed(3))}/${p.round}` : name) + (coarse ? '~' : '');
    let m = meshes.get(key);
    if (!m) {
      const { v, ix } = p.m === 'box' ? (coarse ? block(p.dims) : roundBox(p.dims, p.round)) : ((coarse && COARSE[name]) || MESH[name])();
      m = { vb: gl.createBuffer(), ib: gl.createBuffer(), n: ix.length };
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      meshes.set(key, m);
    }
    return m;
  };
  const colours = new Map();
  const colour = (h) => colours.get(h) || (colours.set(h, rgb(h)), colours.get(h));
  const put = (p, coarse = false) => {
    const m = mesh(p, coarse);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.uniformMatrix3fv(U.R, false, [...p.r[0], ...p.r[1], ...p.r[2]]);
    gl.uniform3fv(U.S, p.s);
    gl.uniform3fv(U.T, p.t);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  };

  return {
    /** Draws one moment. `lit`/`help` are the muscles shown in the strong and the soft colour. */
    draw(shapes, { c, dist, yaw, pitch, theme = 'dark', lit = [], help = [] }) {
      const w = canvas.width;
      const h = canvas.height;
      const T = THEMES[theme] || THEMES.dark;
      const cam = camera(c, yaw, pitch, dist, w / h);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.uniformMatrix4fv(U.V, false, cam.m);
      gl.uniform3fv(U.E, cam.eye);
      gl.uniform3fv(U.L, LIGHT);
      gl.uniform3fv(U.K, LIGHT);
      gl.uniform3fv(U.rim, T.rim);
      gl.uniform3fv(U.sky, T.sky);

      // Floor, then the shadow once per pixel, then the solid shapes.
      gl.enable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(U.mode, 2);
      gl.uniform1f(U.flatten, 0);
      gl.uniform1f(U.shine, T.floorA);
      gl.uniform3fv(U.C, colour(T.floor));
      gl.uniform3fv(U.floorC, [c[0], 1.5, c[2]]);
      put({ m: 'floor', r: basis([0, 1, 0], [0, 0, 1]), s: [1.6, 1, 1.6], t: [c[0], 0, c[2]] });
      gl.uniform1f(U.mode, 1);
      gl.uniform1f(U.flatten, 1);
      gl.uniform1f(U.shine, T.shadow);
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      for (const p of shapes) if (p.c !== 'cable') put(p, true);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform1f(U.mode, 0);
      gl.uniform1f(U.flatten, 0);
      for (const p of shapes) {
        const tone = lit.includes(p.muscle) ? 'lit' : help.includes(p.muscle) ? 'help' : p.c;
        gl.uniform3fv(U.C, colour(T[tone]));
        gl.uniform1f(U.shine, p.c === 'steel' || p.c === 'iron2' ? 0.3 : p.body ? 0.05 : 0.09);
        put(p);
      }
    },
    /** After the phone took the graphics away (long time in the background), start again. */
    restore: setup,
    free() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}


