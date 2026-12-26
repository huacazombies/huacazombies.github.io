// First-person hands and arms: one sculpted hand with real joints (handdata.js), subdivided smooth and skinned to 22 bones,
// so every finger bends where a finger bends and can move while you play. The left hand is the right one mirrored.
// gripPose() closes the fingers one joint at a time until each meets the handle it holds.
// Hand frame: wrist at the origin, fingers along -z, palm facing -y, thumb on the -x side of a right hand (side 1),
// the forearm along +z.
import * as THREE from 'three';
import { JOINTS, AXES, TIPS, ARM, POS, TRI, BONE, WGT } from './handdata.js?v=1';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the skeleton. Joints: 0 hand, 1-3 thumb, then for each finger f (index..little) 4+4f metacarpal and three phalanges
const J = JOINTS.map((p) => new V3(...p)), AX = AXES.map((a) => new V3(...a).normalize()), TIP = TIPS.map((p) => new V3(...p));
const NB = 20, parentOf = (b) => (b === 0 ? -1 : b === 1 || (b >= 4 && b % 4 === 0) ? 0 : b - 1);
const BEND = [1.45, 1.62, 1.0]; // how far a curl of 1 takes the knuckle, the middle joint and the last one
// thumb poses: [turn about x, y, z at the base, bend of the second joint, bend of the last]: splayed, closed on a handle, shut over a fist
const THUMB = [[0.1, 0.12, -0.1, -0.1, -0.05], [-0.1, -0.35, 0.35, 0.35, 0.45], [-0.15, -0.5, 0.55, 0.6, 0.75]];
export const setThumbs = (t) => { THUMB.splice(0, 3, ...t); };
const X1 = new V3(1, 0, 0), Y1 = new V3(0, 1, 0), _q = new Q4(), _e = new THREE.Euler();
// the turn of each joint for a pose of the right hand. curl: one number, one per finger, or [knuckle, middle, last] for a finger
export function poseQuats(curl, thumb, out = []) {
  for (let b = 0; b < NB; b++) (out[b] ||= new Q4()).identity();
  const t = Array.isArray(thumb) ? thumb : (() => { const k = clamp(thumb, 0, 2), i = Math.min(1, Math.floor(k)); return THUMB[i].map((v, n) => lerp(v, THUMB[i + 1][n], k - i)); })();
  out[1].setFromEuler(_e.set(t[0], t[1], t[2]));
  out[2].setFromAxisAngle(AX[2], -t[3]); out[3].setFromAxisAngle(AX[3], -t[4]);
  for (let f = 0; f < 4; f++) {
    const c = Array.isArray(curl) ? curl[f] : curl, k = Array.isArray(c) ? c : [c, c, c], b = 4 + f * 4, shut = clamp(k[0], 0, 1);
    out[b].setFromAxisAngle(X1, -[0, 0.01, 0.07, 0.14][f] * shut); // the palm cups: the outer knuckles come forward
    out[b + 1].setFromAxisAngle(Y1, [-0.05, 0.02, 0.17, 0.24][f] * shut + (c && c[3] ? c[3] : 0)); // spread fingers draw together as they close
    out[b + 1].multiply(_q.setFromAxisAngle(AX[b + 1], -k[0] * BEND[0]));
    out[b + 2].setFromAxisAngle(AX[b + 2], -k[1] * BEND[1]); out[b + 3].setFromAxisAngle(AX[b + 3], -k[2] * BEND[2]);
  }
  return out;
}
// ---- closing a hand on a handle. The handle is a rod of radius r across the palm (slanting by tilt, as a real grip does);
// each finger bends one joint at a time until its skin meets the rod, then the thumb is laid where it closes the grip.
// Returns { curl, thumb, hold, axis }: hold is a point on the rod's middle line, axis its direction (toward the little finger)
const _grips = new Map();
export function gripPose(r, { tilt = 0.22, z = -0.066, thumb = 'over', max = [1.0, 1.05, 1.0], loose = 0 } = {}) {
  const key = [r, tilt, z, thumb, max, loose].join(); if (_grips.has(key)) return _grips.get(key);
  const axis = new V3(Math.cos(tilt), 0, Math.sin(tilt)), c = new V3(0, 0, z), v = new V3(), SK = 0.0011;
  const off = (p) => { v.copy(p).sub(c); v.addScaledVector(axis, -v.dot(axis)); return v.length(); };
  // how low the rod must sit to touch the palm
  const palm = handSamples(1, 0, 0, 'palm').filter((p) => p.z < -0.03 && p.x > -0.026 && p.y < 0.004);
  let lo = -0.09, hi = 0; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; c.y = m; if (palm.every((p) => off(p) > r - 0.0012)) lo = m; else hi = m; } c.y = lo;
  const curl = [0, 1, 2, 3].map((f) => {
    const k = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let a = 0.02; a <= max[j] + 1e-6; a += 0.02) {
      const t = k.slice(); t[j] = a; const pts = handSamples(1, [t, t, t, t], 0, f, SK);
      if (pts.some((p) => off(p) < r + loose)) break; k[j] = a;
    }
    return k;
  });
  // the thumb: a small search for the pose that lays its pad on the rod ('along'), or over the first two fingers ('over')
  const F = poseMats(curl, 0).map((m) => m.clone()), rods = []; for (const b of [5, 6, 7, 9, 10, 11]) rods.push([J[b].clone().applyMatrix4(F[b]), boneEnd[b].clone().applyMatrix4(F[b]), b % 4 === 1 ? 0.0086 : 0.0078]);
  const seg = (p, a, b) => { const x = b.x - a.x, y = b.y - a.y, z2 = b.z - a.z, t = clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z2) / (x * x + y * y + z2 * z2), 0, 1); return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t, p.z - a.z - z2 * t); };
  const want = thumb === 'over' ? rods[1][0].clone().lerp(rods[1][1], 0.55).lerp(rods[4][0].clone().lerp(rods[4][1], 0.5), 0.35) : null;
  const TR = 0.0088, p = new V3(), pad = new V3(), cost = (t) => {
    const M = poseMats(curl, t); let e = 0;
    for (const b of [1, 2, 3]) for (let i = b === 1 ? 2 : 0; i <= 4; i++) {
      p.copy(J[b]).lerp(boneEnd[b], i / 4).applyMatrix4(M[b]); const d = off(p) - r - TR + (b === 1 ? 0.004 : 0); if (d < 0) e += d * d * 40;
      if (b > 1) for (const [a, q, rr] of rods) { const g = seg(p, a, q) - rr - TR; if (g < 0) e += g * g * 40; }
      if (thumb === 'along' && b > 1) { e += (Math.max(0, d) ** 2) * 6; }
    }
    p.copy(J[3]).lerp(boneEnd[3], 0.6).applyMatrix4(M[3]); pad.copy(boneUp[3]).transformDirection(M[3]).negate();
    if (want) { e += p.distanceToSquared(want) * 2; v.copy(want).sub(p).normalize(); e += (1 - v.dot(pad)) * 0.00012; }
    else { v.copy(p).sub(c); v.addScaledVector(axis, -v.dot(axis)).normalize(); e += (1 + v.dot(pad)) * 0.0004; pad.copy(boneDir[3]).transformDirection(M[3]); e += (1 - Math.abs(pad.dot(axis))) * 0.0006; }
    const o = THUMB[1]; for (let i = 0; i < 5; i++) e += (t[i] - o[i]) ** 2 * 0.00003;
    return e;
  };
  const LO = [-1.1, -1.2, -0.8, -0.1, -0.2], HI = [0.9, 0.8, 1.4, 1.0, 1.3]; let best = null, be = 1e9;
  for (const x of [-0.6, 0, 0.5]) for (const y of [-0.9, -0.4, 0.2]) for (const zz of [0, 0.5, 1]) for (const k of [0.2, 0.7]) { const t = [x, y, zz, k, k], e = cost(t); if (e < be) { be = e; best = t; } }
  for (let st = 0.32; st > 0.006; st *= 0.72) for (let rep = 0; rep < 3; rep++) for (let i = 0; i < 5; i++) for (const sg of [-1, 1]) { const t = best.slice(); t[i] = clamp(t[i] + sg * st, LO[i], HI[i]); const e = cost(t); if (e < be) { be = e; best = t; } }
  const out = { curl, thumb: best, hold: c.clone(), axis, r }; _grips.set(key, out); return out;
}
// where every joint's matrix ends up (right hand), for sampling the posed skin without drawing it
const _M = Array.from({ length: NB }, () => new THREE.Matrix4()), _t = new THREE.Matrix4(), _pq = [];
function poseMats(curl, thumb) {
  poseQuats(curl, thumb, _pq);
  for (let b = 0; b < NB; b++) {
    const p = J[b]; _M[b].makeRotationFromQuaternion(_pq[b]); // turn about the joint
    _M[b].setPosition(p.clone().sub(p.clone().applyQuaternion(_pq[b])));
    const a = parentOf(b); if (a >= 0) _M[b].premultiply(_M[a]);
  }
  return _M;
}

// a point of a posed right hand: t along bone b, `off` out of its back
export function jointAt(curl, thumb, b, t, off = 0) { const M = poseMats(curl, thumb); return J[b].clone().lerp(boneEnd[b], t).addScaledVector(boneUp[b], off).applyMatrix4(M[b]); }

// ---- the surface: Loop subdivision, twice, on every device that can take it. Attributes ride along
function subdivide(m) { // m: { n, pos, w (n x NB), tri }
  const { n, pos, w, tri } = m, E = new Map(), key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  let ne = n;
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + ((k + 1) % 3)], c = tri[t + ((k + 2) % 3)], q = key(a, b), e = E.get(q); if (e) e.d = c; else E.set(q, { a: Math.min(a, b), b: Math.max(a, b), c, d: -1, i: ne++ }); }
  const P = new Float32Array(ne * 3), W = new Float32Array(ne * NB), T = new Uint32Array(tri.length * 4), sum = new Float32Array(n * 3), val = new Uint16Array(n), rim = new Uint8Array(n), bs = new Float32Array(n * 3);
  for (const e of E.values()) {
    const { a, b, c, d, i } = e;
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = d < 0 ? (pos[a * 3 + k] + pos[b * 3 + k]) / 2 : (pos[a * 3 + k] + pos[b * 3 + k]) * 0.375 + (pos[c * 3 + k] + pos[d * 3 + k]) * 0.125; sum[a * 3 + k] += pos[b * 3 + k]; sum[b * 3 + k] += pos[a * 3 + k]; if (d < 0) { bs[a * 3 + k] += pos[b * 3 + k]; bs[b * 3 + k] += pos[a * 3 + k]; } }
    for (let k = 0; k < NB; k++) W[i * NB + k] = (w[a * NB + k] + w[b * NB + k]) / 2;
    val[a]++; val[b]++; if (d < 0) rim[a] = rim[b] = 1;
  }
  for (let i = 0; i < n; i++) {
    const v = val[i], bt = v === 3 ? 0.1875 : (0.625 - (0.375 + 0.25 * Math.cos((2 * Math.PI) / v)) ** 2) / v;
    for (let k = 0; k < 3; k++) P[i * 3 + k] = rim[i] ? pos[i * 3 + k] * 0.75 + bs[i * 3 + k] * 0.125 : pos[i * 3 + k] * (1 - v * bt) + sum[i * 3 + k] * bt;
  }
  W.set(w);
  for (let t = 0, o = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2], x = E.get(key(a, b)).i, y = E.get(key(b, c)).i, z = E.get(key(c, a)).i; for (const q of [a, x, z, x, b, y, z, y, c, x, y, z]) T[o++] = q; }
  return { n: ne, pos: P, w: W, tri: T };
}
function normalsOf(m) {
  const { n, pos, tri } = m, N = new Float32Array(n * 3);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; }
  }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
const _mesh = [];
function level(k) {
  if (_mesh[k]) return _mesh[k];
  if (k) return (_mesh[k] = subdivide(level(k - 1)));
  const n = POS.length / 3, pos = new Float32Array(n * 3), w = new Float32Array(n * NB);
  for (let i = 0; i < n * 3; i++) pos[i] = POS[i] / 1e5;
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) w[i * NB + BONE[i * 4 + j]] += WGT[i * 4 + j] / 255;
  return (_mesh[0] = { n, pos, w, tri: TRI });
}

// ---- sculpting and colour, done once on the open hand
const SKIN = { back: new THREE.Color('#7c5442'), palm: new THREE.Color('#b3856e'), warm: new THREE.Color('#8e4a3a'), dark: new THREE.Color('#5d3a2e'), nail: new THREE.Color('#9b6b5b'), moon: new THREE.Color('#ad8576'), edge: new THREE.Color('#b3947e') };
const boneEnd = J.map((p, b) => (b === 0 ? new V3(0, 0, -0.09) : b % 4 === 3 ? TIP[(b - 3) / 4] : J[b + 1]));
const boneDir = J.map((p, b) => boneEnd[b].clone().sub(p).normalize()), boneLen = J.map((p, b) => boneEnd[b].distanceTo(p));
const boneUp = J.map((p, b) => new V3().crossVectors(boneDir[b], AX[b]).multiplyScalar(-1).normalize()); // out of the back of each bone
const mainBone = (m, i) => { let b = 0; for (let k = 1; k < NB; k++) if (m.w[i * NB + k] > m.w[i * NB + b]) b = k; return b; };
const _bu = new V3();
const backOf = (m, i) => { _bu.set(0, 0, 0); for (let b = 0; b < NB; b++) { const w = m.w[i * NB + b]; if (w) _bu.addScaledVector(boneUp[b], w); } return _bu.normalize(); }; // blended between bones like the skin is
// signed distance along the finger from its nearest folding joint
const foldAt = (p, b) => { const f = Math.floor(b / 4), J2 = f ? [b - (b % 4) + 2, b - (b % 4) + 3] : [2, 3]; let s = 9; for (const j of J2) { const d = (p.x - J[j].x) * (boneDir[j].x + boneDir[j - 1].x) / 2 + (p.y - J[j].y) * (boneDir[j].y + boneDir[j - 1].y) / 2 + (p.z - J[j].z) * (boneDir[j].z + boneDir[j - 1].z) / 2; if (Math.abs(d) < Math.abs(s)) s = d; } return s; };
const vnoise = (() => { const h = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }; return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), w = smooth(0, 1, z - k), q = (a, b, c) => h(i + a, j + b, k + c); return lerp(lerp(lerp(q(0, 0, 0), q(1, 0, 0), u), lerp(q(0, 1, 0), q(1, 1, 0), u), v), lerp(lerp(q(0, 0, 1), q(1, 0, 1), u), lerp(q(0, 1, 1), q(1, 1, 1), u), v), w); }; })();
// a working hand: fingers a little thicker, the joints knobbed, the knuckles standing proud, tendons fanning over the back
function sculpt(m) {
  const N = normalsOf(m), { n, pos } = m, p = new V3(), u = new V3(), q = new V3();
  for (let i = 0; i < n; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); u.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    const b = mainBone(m, i), fing = b >= 2 && b % 4 !== 0; let d = 0;
    if (fing) {
      const s = q.copy(p).sub(J[b]).dot(boneDir[b]), dors = u.dot(boneUp[b]), end = b % 4 === 3;
      d += 0.00075 * smooth(-0.004, 0.012, b % 4 === 1 ? s : 1);
      const near = Math.min(b % 4 === 1 ? 9 : Math.abs(s), end ? 9 : Math.abs(s - boneLen[b]));
      d += 0.0007 * Math.exp(-((near / 0.0055) ** 2)) * (0.55 + 0.45 * dors); // the joints
      if (end) d += 0.0005 * smooth(0.2, -0.6, dors) * Math.exp(-(((s - boneLen[b] * 0.55) / 0.007) ** 2)); // the pad of the fingertip
    }
    if (u.y > 0 && p.z > -0.11 && p.z < 0.03) for (let f = 0; f < 4; f++) {
      const k = J[5 + f * 4]; d += 0.0013 * u.y * Math.exp(-(((p.x - k.x) / 0.0062) ** 2 + ((p.z - k.z - 0.001) / 0.0075) ** 2)); // knuckles
      const t = clamp((p.z - 0.012) / (k.z - 0.012), 0, 1), x = lerp(-0.004 + f * 0.0045, k.x, t); // tendons
      d += 0.0009 * u.y * smooth(0, 0.25, t) * smooth(1, 0.82, t) * Math.exp(-(((p.x - x) / 0.0021) ** 2));
    }
    pos[i * 3] += u.x * d; pos[i * 3 + 1] += u.y * d; pos[i * 3 + 2] += u.z * d;
  }
}
function paint(m, N) {
  const { n, pos } = m, col = new Float32Array(n * 3), crs = new Float32Array(n * 3), c = new THREE.Color(), p = new V3(), u = new V3(), q = new V3();
  for (let i = 0; i < n; i++) {
    const b = mainBone(m, i), fing = b >= 2 && b % 4 !== 0;
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); u.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    const dors = u.dot(backOf(m, i)), s = q.copy(p).sub(J[b]).dot(boneDir[b]), end = b % 4 === 3;
    const pale = smooth(0.38, -0.62, dors + (vnoise(p.x * 160, p.y * 160, p.z * 160) - 0.5) * 0.12);
    c.copy(SKIN.back).lerp(SKIN.palm, pale * (p.z > 0.01 ? lerp(1, 0.45, smooth(0.01, 0.08, p.z)) : 1));
    let warm = 0, dark = 0; crs[i * 3] = 0.03;
    if (fing) {
      const near = foldAt(p, b), g = Math.exp(-((near / 0.007) ** 2)), amp = 1 - smooth(0.0045, 0.0075, Math.abs(near)); warm = g * 0.5; dark = g * 0.42 * smooth(0, 0.6, dors);
      if (end) warm = Math.max(warm, 0.55 * smooth(0.4, 1, s / boneLen[b]) * pale + 0.25 * smooth(0.2, 0.9, s / boneLen[b]));
      crs[i * 3] = clamp(near, -0.03, 0.03); const weak = b < 4 && p.distanceTo(J[2]) < 0.014 ? 0.25 : 1; crs[i * 3 + 1] = weak * amp * smooth(0.1, 0.65, dors); crs[i * 3 + 2] = weak * amp * smooth(0, -0.55, dors);
      if (b > 4 && b % 4 === 1 && dors < 0 && Math.abs(near) > 0.0075) { const e = s - 0.0165; crs[i * 3] = clamp(e, -0.03, 0.03); crs[i * 3 + 2] = (1 - smooth(0.0035, 0.006, Math.abs(e))) * smooth(-0.3, -0.8, dors) * 0.55; } // where the finger joins the palm
    }
    if (p.z > -0.11 && p.z < 0 && u.y > 0) for (let f = 0; f < 4; f++) { const k = J[5 + f * 4], g = Math.exp(-(((p.x - k.x) ** 2 + (p.z - k.z) ** 2) / 0.00008)) * u.y; warm = Math.max(warm, g * 0.6); dark = Math.max(dark, g * 0.3); }
    if (b === 0 || b === 1) warm = Math.max(warm, 0.3 * pale * smooth(0.01, -0.03, p.z) * vnoise(p.x * 90 + 7, p.y * 90, p.z * 90)); // a flushed palm
    c.lerp(SKIN.warm, clamp(warm, 0, 1)); c.lerp(SKIN.dark, clamp(dark, 0, 1));
    const mot = 0.9 + 0.13 * vnoise(p.x * 75, p.y * 75, p.z * 75) + 0.09 * vnoise(p.x * 260, p.y * 260, p.z * 260);
    col[i * 3] = c.r * mot; col[i * 3 + 1] = c.g * mot; col[i * 3 + 2] = c.b * mot * (1 + 0.04 * (mot - 1));
  }
  return { col, crs };
}
// the nails: plates laid on the skin of each fingertip, a hair proud of it in the middle and tucked under at the rim, with a
// rounded base, a pale half moon and a free edge. They are part of the hand's own mesh and follow the last bone
function addNails(m, col, crs, N) {
  const U = 12, V = 14, P = [], C = [], T = [], B = [], NN = [], c = new THREE.Color(), X = new V3(), o = new V3(), a = new V3(), b1 = new V3(), c1 = new V3(), ray = new THREE.Ray(), hit = new V3();
  for (let f = 0; f < 5; f++) {
    const b = 3 + f * 4, r = [0.0074, 0.0059, 0.0062, 0.0058, 0.005][f], len = [0.0138, 0.0112, 0.0118, 0.0112, 0.0095][f], dir = boneDir[b], up = boneUp[b], base = m.n + P.length / 3;
    X.crossVectors(up, dir).normalize(); const tris = [];
    for (let t = 0; t < m.tri.length; t += 3) if (mainBone(m, m.tri[t]) === b) tris.push(t);
    const mid = TIP[f].clone().addScaledVector(dir, 0.0085 - len / 2);
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const v = j / V, k = (i / U) * 2 - 1, w = v < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - v) / 0.3) ** 2)) * 0.14 + 0.84 : v > 0.82 ? 0.98 - ((v - 0.82) / 0.18) ** 2 * 0.3 : 0.98;
      const x = k * w, root = v + (v < 0.5 ? 0.24 : 0.14) * x * x * (0.5 - v) * 2;
      o.copy(mid).addScaledVector(X, x * r).addScaledVector(dir, (root - 0.5) * len).addScaledVector(up, 0.03); ray.set(o, a.copy(up).negate()); let best = 9;
      const dir2 = ray.direction.clone(), org = ray.origin.clone();
      for (const t of tris) { const g = (z, k2) => z.fromArray(m.pos, m.tri[t + k2] * 3); ray.origin.copy(org); ray.direction.copy(dir2); if (ray.intersectTriangle(g(a, 0), g(b1, 1), g(c1, 2), false, hit)) best = Math.min(best, hit.distanceTo(org)); }
      if (best > 0.045) best = 0.035; // past the side of the finger
      const rise = 0.00055 * Math.sqrt(Math.min(1 - k * k, v * 3 + 0.02, 1)) - 0.00012;
      o.addScaledVector(up, rise - best); P.push(o.x, o.y, o.z); B.push(b);
      c.copy(SKIN.nail); const mo = 1 - Math.hypot(x / 0.55, v / 0.22); if (mo > 0) c.lerp(SKIN.moon, Math.min(1, mo * 4)); if (v > 0.88) c.lerp(SKIN.edge, Math.min(1, (v - 0.88) * 16)); if (Math.abs(k) > 0.86 || v < 0.05) c.lerp(SKIN.dark, 0.5);
      C.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const p = base + j * (U + 1) + i, q = p + 1, d = p + U + 1, e = d + 1; T.push(p, d, q, q, d, e); }
  }
  const add = P.length / 3, n = m.n + add, pos = new Float32Array(n * 3), w = new Float32Array(n * NB), tri = new Uint32Array(m.tri.length + T.length), c2 = new Float32Array(n * 3), k2 = new Float32Array(n * 3);
  pos.set(m.pos); pos.set(P, m.n * 3); w.set(m.w); B.forEach((b, i) => { w[(m.n + i) * NB + b] = 1; }); tri.set(m.tri); tri.set(T, m.tri.length); c2.set(col); c2.set(C, m.n * 3); k2.set(crs);
  for (let i = m.n; i < n; i++) { k2[i * 3] = 0.03; k2[i * 3 + 1] = -1; }
  const out = { n, pos, w, tri }, N2 = normalsOf(out); N2.set(N); return { m: out, N: N2, col: c2, crs: k2 };
}
// what is too fine for the mesh, seen from above and from below the open hand: veins and tendons on the back, the lines of the palm
const VEINS = [[[0.013, 0.1], [0.01, 0.06], [0.0125, 0.022], [0.0085, -0.016], [0.0165, -0.045], [0.0145, -0.062], [0.022, -0.082]], [[0.0165, -0.045], [0.005, -0.058], [0.0015, -0.08]], [[-0.012, 0.07], [-0.014, 0.03], [-0.0085, -0.014], [-0.0125, -0.04], [-0.005, -0.055], [0.005, -0.058]], [[-0.0125, -0.04], [-0.0185, -0.062], [-0.0195, -0.082]]];
const LINES = [[[-0.034, -0.07], [-0.02, -0.066], [-0.006, -0.054], [0.001, -0.036], [-0.004, -0.014]], [[-0.033, -0.071], [-0.012, -0.064], [0.008, -0.05], [0.026, -0.042]], [[0.034, -0.062], [0.016, -0.068], [-0.004, -0.076], [-0.013, -0.084]]];
const RX = 0.06, RZ0 = -0.12, RZ1 = 0.12;
function handRelief(N = 512) {
  const H = [new Float32Array(N * N), new Float32Array(N * N)], out = new Uint8Array(N * N * 4), v = new V3();
  const stroke = (h, pts, wd, amp) => { const cv = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new V3(x, 0, z))), K = pts.length * 60; for (let i = 0; i <= K; i++) { cv.getPoint(i / K, v); const cx = ((v.x + RX) / (2 * RX)) * N, cy = ((v.z - RZ0) / (RZ1 - RZ0)) * N, px = (wd / (2 * RX)) * N, py = (wd / (RZ1 - RZ0)) * N, fade = amp * smooth(0, 0.12, i / K) * smooth(1, 0.88, i / K); for (let y = Math.floor(cy - 3 * py); y <= cy + 3 * py; y++) for (let x = Math.floor(cx - 3 * px); x <= cx + 3 * px; x++) { if (x < 0 || y < 0 || x >= N || y >= N) continue; const g = fade * Math.exp(-(((x - cx) / px) ** 2 + ((y - cy) / py) ** 2)); if (Math.abs(g) > Math.abs(h[y * N + x])) h[y * N + x] = g; } } };
  for (const q of VEINS) stroke(H[0], q, 0.0011, 0.00055);
  for (const q of LINES) stroke(H[1], q, 0.0007, -0.0007);
  for (let f = 0; f < 4; f++) { const k = J[5 + f * 4]; stroke(H[0], [[-0.004 + f * 0.0045, 0.012], [lerp(-0.004 + f * 0.0045, k.x, 0.5), k.z * 0.45], [k.x, k.z + 0.008]], 0.0015, 0.0005); for (const [o, a] of [[0, 1], [0.0026, 0.7], [-0.0028, 0.7]]) stroke(H[0], [[k.x - 0.0075, k.z + o + 0.001], [k.x, k.z + o - 0.0006], [k.x + 0.0075, k.z + o + 0.001]], 0.00055, -0.00022 * a); } // tendons, and the folds over each knuckle
  const mm = (2 * RX) / N, mz = (RZ1 - RZ0) / N, at = (h, x, y) => h[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H.forEach((h, k) => { const o = (y * N + x) * 4 + k * 2; out[o] = 127.5 + clamp((at(h, x + 1, y) - at(h, x - 1, y)) / (2 * mm), -1, 1) * 127; out[o + 1] = 127.5 + clamp((at(h, x, y + 1) - at(h, x, y - 1)) / (2 * mz), -1, 1) * 127; });
  const t = new THREE.DataTexture(out, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// ---- the skin itself. A tiling relief of the skin's fine net of lines (made here from random cells), laid on from three sides
function skinRelief(N = 256, C = 22) {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const px = [], h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let i = 0; i < C * C; i++) px.push([rnd(), rnd(), 0.6 + 0.4 * rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * C, v = (y / N) * C, cu = Math.floor(u), cv = Math.floor(v); let a = 9, b = 9, lift = 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = px[((cv + j + C) % C) * C + ((cu + i + C) % C)], d = Math.hypot(cu + i + p[0] - u, (cv + j + p[1] - v) * 0.8);
      if (d < a) { b = a; a = d; lift = p[2]; } else if (d < b) b = d;
    }
    h[y * N + x] = Math.min(1, (b - a) * 2.6) * lift;
  }
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    out[o] = 127.5 + clamp((at(x + 1, y) - at(x - 1, y)) * 1.2, -1, 1) * 127; out[o + 1] = 127.5 + clamp((at(x, y + 1) - at(x, y - 1)) * 1.2, -1, 1) * 127; out[o + 2] = at(x, y) * 255; out[o + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const QUAL = { lvl: 2, fine: true };
export function setHandQuality(lvl, fine) { QUAL.lvl = lvl; QUAL.fine = fine; }
const _skin = {};
let _tex = null;
function skinMat(side) {
  if (_skin[side]) return _skin[side];
  const fine = QUAL.fine, m = (_skin[side] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }));
  if (fine) _tex ||= { skin: skinRelief(), hand: handRelief() };
  // the bones as rounded rods: how much each point of skin is hidden behind the others, worked out as the fingers move
  const cap = [], caps = (a, b, r, bone) => cap.push({ a, b, r, bone });
  for (let b = 1; b < NB; b++) if (b < 4 || b % 4 !== 0) caps(J[b], boneEnd[b], b < 4 ? 0.0092 : 0.0074 - (b % 4) * 0.0004 - (b > 15 ? 0.0009 : 0), b + 2);
  caps(new V3(-0.012, 0.001, -0.02), new V3(-0.016, 0, -0.078), 0.0125, 0); caps(new V3(0.012, 0, -0.02), new V3(0.019, -0.001, -0.07), 0.0125, 0);
  m.customProgramCacheKey = () => 'skin' + fine;
  m.onBeforeCompile = (sh) => {
    if (fine) { sh.uniforms.skinTex = { value: _tex.skin }; sh.uniforms.handTex = { value: _tex.hand }; sh.uniforms.capA = { value: cap.map((c) => new THREE.Vector4(c.a.x * side, c.a.y, c.a.z, c.r)) }; sh.uniforms.capB = { value: cap.map((c) => new THREE.Vector4(c.b.x * side, c.b.y, c.b.z, c.bone)) }; }
    sh.uniforms.uSide = { value: side };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 crs; varying vec3 vCrs, vRP, vRN; varying float vOcc; ${fine ? `uniform vec4 capA[${cap.length}], capB[${cap.length}];` : ''}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrs = crs; vRP = position; vRN = normal; vOcc = 1.0;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      ${fine ? `for (int i = 0; i < ${cap.length}; i++) {
        mat4 bm = getBoneMatrix(capB[i].w); vec3 a = (bm * vec4(capA[i].xyz, 1.0)).xyz, b = (bm * vec4(capB[i].xyz, 1.0)).xyz, ba = b - a, pa = transformed - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); vec3 d = ba * h - pa; float l = length(d), r = capA[i].w;
        float nd = clamp(dot(normalize(objectNormal), d) / l * 0.8 + 0.1, 0.0, 1.0); l = max(l, r);
        vOcc *= 1.0 - nd * min(1.0, r * r / (l * l)) * 0.95;
      }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCrs, vRP, vRN; varying float vOcc;
      ${fine ? 'uniform sampler2D skinTex, handTex; uniform float uSide;' : ''}
      // relief over and under a finger joint, s metres along the finger from it: folded skin above, one deep line below
      float joint(float s) {
        float wob = sin(vRP.x * 900.0 + vRP.y * 700.0) * 0.9 + sin(vRP.z * 1300.0 + vRP.x * 500.0) * 0.6;
        float a = exp(-s * s / 1.5e-5) * (0.5 + 0.5 * cos(s * 3900.0 + wob));
        float b = exp(-(s - 0.0007) * (s - 0.0007) / 2.2e-7) + 0.6 * exp(-(s + 0.0011) * (s + 0.0011) / 2.0e-7);
        return max(vCrs.y, 0.0) * a * 0.0001 + vCrs.z * b * 0.00022;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float jc = joint(vCrs.x) / 0.0002, nail = step(vCrs.y, -0.5);
      diffuseColor.rgb *= 1.0 - vec3(0.32, 0.42, 0.44) * clamp(jc, 0.0, 1.0);
      ${fine ? `float occ = clamp(vOcc, 0.0, 1.0);
      diffuseColor.rgb *= mix(vec3(0.2, 0.09, 0.07), vec3(1.0), occ); // light that gets into a crease comes back red
      vec3 tw = abs(vRN); tw *= tw * tw; tw /= tw.x + tw.y + tw.z;
      vec3 rp = vRP * 66.0;
      vec4 tx = texture2D(skinTex, rp.yz), ty = texture2D(skinTex, rp.zx), tz = texture2D(skinTex, rp.xy);
      float net = mix(dot(tw, vec3(tx.b, ty.b, tz.b)), 0.7, nail);
      diffuseColor.rgb *= 0.91 + 0.12 * net;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor += 0.18 * clamp(jc, 0.0, 1.0) - 0.26 * nail${fine ? ' + 0.2 * (1.0 - net) * (1.0 - nail)' : ''};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(vRP), py = dFdy(vRP); vec2 dH;
        float e = 0.00012, sl = -(joint(vCrs.x + e) - joint(vCrs.x - e)) / (2.0 * e);
        dH = sl * vec2(dFdx(vCrs.x), dFdy(vCrs.x));
        ${fine ? `vec3 G = tw.x * vec3(0.0, tx.xy * 2.0 - 1.0) + tw.y * vec3(ty.y * 2.0 - 1.0, 0.0, ty.x * 2.0 - 1.0) + tw.z * vec3(tz.xy * 2.0 - 1.0, 0.0);
        G *= 0.24 * (1.0 - nail);
        vec4 ht = texture2D(handTex, vec2((vRP.x * uSide + ${RX}) / ${(2 * RX).toFixed(3)}, (vRP.z - (${RZ0})) / ${(RZ1 - RZ0).toFixed(3)})) * 2.0 - 1.0;
        vec2 hg = vRN.y > 0.0 ? ht.xy * smoothstep(0.25, 0.7, vRN.y) : ht.zw * smoothstep(0.25, 0.7, -vRN.y);
        G += vec3(hg.x * uSide, 0.0, hg.y) * (1.0 - nail);
        dH += vec2(dot(G, px), dot(G, py));` : ''}
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
        float det = dot(sx, R1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2)); }`)
      // light that goes in on the lit side comes out red just past the edge of the shade
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Direct_Skin(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
        RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
        float nl = dot(gn, L.direction), w = max(0.0, (nl + 0.4) / 1.4) - max(0.0, nl);
        r.directDiffuse += w * vec3(0.7, 0.2, 0.11) * L.color * BRDF_Lambert(m.diffuseColor);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Skin`);
  };
  return m;
}
const _geo = new Map(), _fin = [];
function finished(lvl) { // sculpted, painted, with its nails: shared by both sides
  if (_fin[lvl]) return _fin[lvl];
  const b = level(lvl), m = { n: b.n, pos: b.pos.slice(), w: b.w, tri: b.tri }; sculpt(m); const N = normalsOf(m), { col, crs } = paint(m, N);
  return (_fin[lvl] = addNails(m, col, crs, N));
}
// the whole hand and forearm for one side; coarse: a lighter mesh
export function handGeometry(side, coarse = false) {
  const lvl = coarse ? 1 : QUAL.lvl, key = side + '|' + lvl;
  if (_geo.has(key)) return _geo.get(key);
  const { m, N, col, crs } = finished(lvl), n = m.n, pos = m.pos.slice(), nrm = N.slice(), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), all = [];
  for (let i = 0; i < n; i++) {
    all.length = 0;
    const hw = m.w[i * NB], t = smooth(-0.026, 0.03, pos[i * 3 + 2]) * 2, a = t < 1 ? 0 : 1, f = t - a; // the wrist bends over three joints: hand, half way, forearm
    all.push([hw * (1 - f), a], [hw * f, a + 1]);
    for (let b = 1; b < NB; b++) if (m.w[i * NB + b] > 0.004) all.push([m.w[i * NB + b], b + 2]);
    all.sort((x, y) => y[0] - x[0]); let sum = 0; for (let k = 0; k < 4; k++) sum += all[k] ? all[k][0] : 0;
    for (let k = 0; k < 4; k++) if (all[k]) { si[i * 4 + k] = all[k][1]; sw[i * 4 + k] = all[k][0] / sum; }
    if (side < 0) { pos[i * 3] *= -1; nrm[i * 3] *= -1; }
  }
  const tri = m.tri.slice(); if (side < 0) for (let t = 0; t < tri.length; t += 3) { const k = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = k; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('crs', new THREE.BufferAttribute(crs, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(tri) : tri, 1));
  g.computeBoundingSphere(); g.userData.keep = true;
  _geo.set(key, g); return g;
}
// a whole hand and forearm. fa carries whatever is worn on the forearm and turns the wrist: call bend() after turning it.
// pose(curl, thumb) moves the fingers at any time. Returns { g, fa, bend, pose }
export function handMesh(side, curl, thumb, coarse = false) {
  const g = new THREE.Group(), hand = new THREE.Group(), half = new THREE.Group(), fa = new THREE.Group(), bones = [hand, half, fa];
  g.add(hand, half, fa);
  for (let b = 1; b < NB; b++) {
    const o = new THREE.Group(), a = parentOf(b), from = a > 0 ? J[a] : new V3(); o.position.copy(J[b]).sub(a > 0 ? from : J[0]); if (side < 0) o.position.x *= -1;
    (a > 0 ? bones[a + 2] : g).add(o); bones.push(o);
  }
  const inv = bones.map((o, i) => { const m = new THREE.Matrix4(); if (i > 2) { const p = J[i - 2]; m.makeTranslation(-p.x * side, -p.y, -p.z); } return m; });
  const m = new THREE.SkinnedMesh(handGeometry(side, coarse), skinMat(side)); m.frustumCulled = false; m.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4()); g.add(m);
  const qs = [], pose = (c, t) => { poseQuats(c, t, qs); for (let b = 1; b < NB; b++) { const q = qs[b]; if (side < 0) bones[b + 2].quaternion.set(q.x, -q.y, -q.z, q.w); else bones[b + 2].quaternion.copy(q); } };
  pose(curl, thumb);
  return { g, fa, side, curl, thumb, pose, bend: () => { half.quaternion.identity().slerp(fa.quaternion, 0.5); } };
}
// Points on the skin of a posed hand, without drawing it: for fitting a hand to a surface.
// part: 'palm' (palm and thumb) or a finger index 0..3. Each point sits margin outside the skin.
const _parts = {};
export function handSamples(side, curl, thumb, part, margin = 0) {
  const m = level(0), N = (_parts.N ||= normalsOf(m)), M = poseMats(curl, thumb);
  const ids = (_parts[part] ||= (() => { const o = []; for (let i = 0; i < m.n; i++) { let b = 0; for (let k = 1; k < NB; k++) if (m.w[i * NB + k] > m.w[i * NB + b]) b = k; const isF = b >= 5 && b % 4 !== 0; if (m.pos[i * 3 + 2] < 0.03 && (part === 'palm' ? !isF : isF && Math.floor((b - 4) / 4) === part)) o.push(i); } return o; })());
  const out = [], p = new V3(), q = new V3();
  for (const i of ids) {
    p.set(m.pos[i * 3] + N[i * 3] * margin, m.pos[i * 3 + 1] + N[i * 3 + 1] * margin, m.pos[i * 3 + 2] + N[i * 3 + 2] * margin); const r = new V3();
    for (let b = 0; b < NB; b++) { const w = m.w[i * NB + b]; if (w > 0.004) r.addScaledVector(q.copy(p).applyMatrix4(M[b]), w); }
    if (side < 0) r.x *= -1; out.push(r);
  }
  return out;
}

// ---- what is worn on the arm, cut to the arm's own shape
const TAU = Math.PI * 2;
// how far the skin is from the forearm's axis, looking out at angle a (the same rings tools/make_hand.py grew it from)
function armR(side, a, z) {
  let k = 1; while (k < ARM.length - 1 && z > ARM[k][0]) k++;
  const [z0, x0, y0] = ARM[k - 1], [z1, x1, y1] = ARM[k], t = clamp((z - z0) / (z1 - z0), 0, 1), rx = x0 + (x1 - x0) * t, ry = y0 + (y1 - y0) * t;
  return (rx * ry) / Math.hypot(ry * Math.cos(a), rx * Math.sin(a));
}
// a tube round the arm: rows of [clearance from the skin, z, v], n columns; the seam runs along the underside
function wrap(side, rows, n, uRep, extra = () => 0) {
  const pos = [], uv = [], idx = [], W = n + 1;
  rows.forEach(([off, z, v]) => { for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * TAU, r = armR(side, a, z) + off + extra(a, z); pos.push(Math.cos(a) * r, Math.sin(a) * r, z); uv.push((i / n) * uRep, v); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < rows.length; j++) { const a = j * W, b = a + n, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  g.userData.keep = true; return g;
}
function trim(side, z, off, r) { // a cord run round the arm
  const pts = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, R = armR(side, a, z) + off; pts.push(new V3(Math.cos(a) * R, Math.sin(a) * R, z)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, r, 6, true); g.userData.keep = true; return g;
}
const _wear = {};
// the wristband and the tunic sleeve: { band, bandTrim, sleeve, hem, hemTrim } geometries for one side
export function armWear(side) {
  if (_wear[side]) return _wear[side];
  const bz0 = 0.03, bz1 = 0.058, sz = 0.112, hem = 0.027;
  const strip = (z0, z1, lift, th, inner) => [[lift - inner, z0 + 0.003, 0.03], [lift, z0 + 0.0004, 0.03], [lift + th * 0.7, z0, 0.03], [lift + th, z0 + 0.0014, 0.04], [lift + th * 1.1, (z0 + z1) / 2, 0.5], [lift + th, z1 - 0.0014, 0.96], [lift + th * 0.7, z1, 0.96], [lift - inner, z1 - 0.0004, 0.96]];
  // the sleeve hangs loose: soft folds run along it and gather above the hem
  const folds = (a, z) => { const k = smooth(sz, sz + 0.06, z); return (0.0007 + 0.0026 * k) * Math.sin(5 * a + 2.4 * Math.sin(z * 31 + side) + 1.3) + k * 0.0022 * Math.sin(z * 118 + 2.2 * Math.sin(2 * a + side) + 0.8 * Math.sin(5 * a)) - Math.sin(a) * 0.002 * k; };
  const rows = [[0.001, sz + 0.03, 0.3], [0.0045, sz + 0.004, 0.04], [0.0062, sz, 0], [0.0074, sz + 0.0014, 0.014]];
  for (let z = sz + 0.008; z < 0.95; z += z < 0.3 ? 0.006 : 0.04) rows.push([0.0072 + smooth(sz, 0.3, z) * 0.009 + Math.max(0, z - 0.19) * 0.05, z, (z - sz) / 0.1]);
  return (_wear[side] = {
    band: wrap(side, strip(bz0, bz1, 0.0004, 0.0019, 0.002), 56, 1), bandTrim: [trim(side, bz0 + 0.0002, 0.0016, 0.0011), trim(side, bz1 - 0.0002, 0.0016, 0.0011)],
    sleeve: wrap(side, rows, 72, 2, folds),
    hem: wrap(side, strip(sz + 0.0006, sz + hem, 0.0076, 0.001, 0.003), 72, 1, (a, z) => folds(a, z)), hemTrim: [trim(side, sz + 0.0006, 0.0078, 0.0013)],
  });
}
