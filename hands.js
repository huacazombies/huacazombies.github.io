// First-person hands and arms, sculpted as one smooth surface: bones, pads, joints, tendons and veins are rounded shapes
// in a signed distance field, blended where flesh joins (palm into fingers, thumb into palm, hand into forearm) and kept
// apart between the fingers. Surface nets turns that field into one mesh per pose. The wrist bends smoothly: the mesh is
// built with a straight wrist and skinned to three joints (hand, half way, forearm). The skin shader adds what is too fine
// for the mesh: the wrinkles over each finger joint, the net of fine lines, and light bleeding warm through the flesh.
// Hand frame: wrist at the origin, fingers along -z, palm facing -y, thumb on the -x side of a right hand (side 1),
// the forearm along +z.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); };

// a capsule whose radius runs from r0 at a to r1 at b
function cone(ax, ay, az, bx, by, bz, r0, r1) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const rm = Math.max(r0, r1);
  return { ax, ay, az, dx, dy, dz, L2, invL2: 1 / L2, r0, dr: r1 - r0, r1,
    lo: [Math.min(ax, bx) - rm, Math.min(ay, by) - rm, Math.min(az, bz) - rm],
    hi: [Math.max(ax, bx) + rm, Math.max(ay, by) + rm, Math.max(az, bz) + rm] };
}
function dCone(c, x, y, z) {
  const px = x - c.ax, py = y - c.ay, pz = z - c.az;
  let t = (px * c.dx + py * c.dy + pz * c.dz) * c.invL2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const qx = px - c.dx * t, qy = py - c.dy * t, qz = pz - c.dz * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - (c.r0 + c.dr * t);
}
// an ellipsoid (approximate distance, fine for soft pads)
function ell(cx, cy, cz, rx, ry, rz) {
  return { cx, cy, cz, rx, ry, rz, invRx: 1 / rx, invRy: 1 / ry, invRz: 1 / rz, minR: Math.min(rx, ry, rz),
    lo: [cx - rx, cy - ry, cz - rz], hi: [cx + rx, cy + ry, cz + rz] };
}
function dEll(e, x, y, z) {
  const ux = (x - e.cx) * e.invRx, uy = (y - e.cy) * e.invRy, uz = (z - e.cz) * e.invRz;
  return (Math.sqrt(ux * ux + uy * uy + uz * uz) - 1) * e.minR;
}
function boxDist(b, x, y, z) {
  const dx = x < b[0] ? b[0] - x : x > b[3] ? x - b[3] : 0;
  const dy = y < b[1] ? b[1] - y : y > b[4] ? y - b[4] : 0;
  const dz = z < b[2] ? b[2] - z : z > b[5] ? z - b[5] : 0;
  return dx * dx + dy * dy + dz * dz;
}
function groupBox(list) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of list) {
    if (p.lo[0] < b[0]) b[0] = p.lo[0]; if (p.lo[1] < b[1]) b[1] = p.lo[1]; if (p.lo[2] < b[2]) b[2] = p.lo[2];
    if (p.hi[0] > b[3]) b[3] = p.hi[0]; if (p.hi[1] > b[4]) b[4] = p.hi[1]; if (p.hi[2] > b[5]) b[5] = p.hi[2];
  }
  return b;
}

// ---- the skeleton for one pose. Real proportions: each finger nearly as long as the palm (proximal : middle : distal
// about 48 : 30 : 22), slim and tapering so there are gaps between them, fanning a little when the hand is open.
// Index (f 0), middle, ring, little; the index is on the thumb side.
const LEN = [[0.034, 0.021, 0.017], [0.037, 0.024, 0.018], [0.035, 0.022, 0.017], [0.028, 0.017, 0.015]];
const RAD = [0.0079, 0.0081, 0.0076, 0.0067];
const BEND = [1.32, 1.27, 0.62]; // knuckle, middle joint, last joint: a fist doesn't drive the fingertips back into the palm
const K_PALM = 0.011, K_FING = 0.0035, K_WEB = 0.0055, K_CORD = 0.0055;
// curl: one number for the hand, one per finger, or for any finger [knuckle, middle, last] on its own
function skeleton(side, curl, thumbCurl) {
  const palm = [], fingers = [], nails = [], joints = [];
  // metacarpals fanning from the wrist to the knuckles, and the soft pads of the palm
  const knuck = [];
  for (let f = 0; f < 4; f++) {
    const bx = side * (-0.025 + f * 0.0168), bz = -0.085 + Math.abs(f - 1.2) * 0.005, by = [0, 0.0012, 0.0006, -0.0012][f];
    knuck.push(new V3(bx, by, bz));
    palm.push(cone(side * (-0.012 + f * 0.0078), 0.003, -0.006, bx, by + 0.0008, bz + 0.006, 0.0102, 0.009 - f * 0.0005));
    palm.push(cone(bx, by + 0.0035, bz + 0.002, bx, by + 0.0035, bz + 0.002, RAD[f] * 1.1, RAD[f] * 1.1)); // knuckle
  }
  palm.push(ell(side * 0.004, -0.004, -0.046, 0.029, 0.0098, 0.029)); // palm pad (stops short of the fingers)
  palm.push(ell(side * 0.02, -0.005, -0.034, 0.011, 0.0115, 0.027)); // heel on the little-finger side
  palm.push(ell(side * -0.019, -0.0075, -0.032, 0.0125, 0.0105, 0.022)); // the ball of the thumb
  // fingers: three phalanges bending toward the palm, each a little waisted, thicker at the joints, padded underneath
  const curls = Array.isArray(curl) ? curl : [curl, curl, curl, curl]; // one curl per finger, so they can each meet a surface
  for (let f = 0; f < 4; f++) {
    const three = Array.isArray(curls[f]) ? curls[f] : [curls[f], curls[f], curls[f]];
    const r = RAD[f], open = Math.max(0, 1 - three[0]);
    const yaw = -side * (f - 1.5) * 0.085 * open; // spread when open
    const F = new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
    let p = knuck[f].clone(), ang = 0;
    const chain = [], segs = [];
    for (let s = 0; s < 3; s++) {
      const bend = three[s] * BEND[s] * (f === 3 ? 1.06 : 1) + (s === 0 ? 0.08 : 0.05) * Math.max(0, 1 - three[s]); // a relaxed hand is never dead straight
      ang += bend;
      const dir = F.clone().multiplyScalar(Math.cos(ang)).add(new V3(0, -Math.sin(ang), 0));
      const up = new V3(0, Math.cos(ang), 0).addScaledVector(F, Math.sin(ang));
      const len = LEN[f][s];
      const q = p.clone().addScaledVector(dir, len);
      const ra = r * [1, 0.9, 0.82][s], rb = r * [0.9, 0.82, 0.7][s];
      const at = (t, down) => p.clone().addScaledVector(dir, len * t).addScaledVector(up, -down);
      const cap = (a, b, r0, r1) => chain.push(cone(a.x, a.y, a.z, b.x, b.y, b.z, r0, r1));
      cap(p, q, ra * 0.97, rb * (s < 2 ? 0.97 : 1));
      if (s < 2) { const j = at(1, -0.0005); cap(j, j, rb * 0.92, rb * 0.92); cap(at(0.34, ra * 0.26), at(0.68, ra * 0.26), ra * 0.85, ra * 0.8); }
      else { cap(at(0.22, ra * 0.2), at(0.78, rb * 0.2), ra * 0.92, rb * 1.0); nails.push({ pos: at(0.55, -rb * 1.1), dir: dir.clone(), up: up.clone(), r: rb * 1.08, len: len * 0.72 }); }
      segs.push({ p: p.clone(), dir, up, len, bend, r: ra });
      p = q;
    }
    fingers.push(chain); joints.push(segs);
  }
  // thumb: placed by where its joints are, blended from splayed out (thumbCurl 0) to wrapped across the front of the
  // index finger (thumbCurl 1) to shut over the folded fingers of a tight fist (thumbCurl 2), then its two phalanges
  // re-measured so it never stretches
  const tc = clamp(thumbCurl, 0, 1), tf = clamp(thumbCurl - 1, 0, 1), sx = (x, y, z) => new V3(side * x, y, z);
  const lerpP = (a, b, c) => a.clone().lerp(b, tc).lerp(c, tf);
  const cmc = sx(-0.016, -0.006, -0.012);
  const mcp = lerpP(sx(-0.042, -0.013, -0.041), sx(-0.035, -0.024, -0.049), sx(-0.036, -0.03, -0.044));
  let ip = lerpP(sx(-0.061, -0.015, -0.064), sx(-0.029, -0.041, -0.072), sx(-0.027, -0.049, -0.064));
  let tip = lerpP(sx(-0.074, -0.015, -0.086), sx(-0.009, -0.044, -0.091), sx(-0.005, -0.0505, -0.074));
  ip = mcp.clone().add(ip.clone().sub(mcp).setLength(0.028));
  tip = ip.clone().add(tip.clone().sub(ip).setLength(0.024));
  const d1 = ip.clone().sub(mcp).normalize(), d2 = tip.clone().sub(ip).normalize();
  const away = new V3(side * -0.5, 1, 0).lerp(tip.clone().sub(new V3(0, -0.025, -0.07)).normalize().multiplyScalar(0.05), tc).normalize(); // the nail faces away from the hand
  const upOn = (d) => away.clone().addScaledVector(d, -away.dot(d)).normalize(), tup = upOn(d2), tup1 = upOn(d1);
  const tp = ip.clone().addScaledVector(d2, 0.007).addScaledVector(tup, -0.0016), tq = tip.clone().addScaledVector(d2, -0.003).addScaledVector(tup, -0.0014);
  const thumb = [
    cone(cmc.x, cmc.y, cmc.z, mcp.x, mcp.y, mcp.z, 0.0118, 0.0096), // the fleshy base and metacarpal
    cone(mcp.x, mcp.y, mcp.z, ip.x, ip.y, ip.z, 0.0091, 0.008),
    cone(ip.x, ip.y, ip.z, tip.x, tip.y, tip.z, 0.0082, 0.0066),
    cone(ip.x, ip.y, ip.z, ip.x, ip.y, ip.z, 0.0086, 0.0086), // the joint
    cone(tp.x, tp.y, tp.z, tq.x, tq.y, tq.z, 0.0082, 0.0068), // the pad of the thumb
  ];
  joints.push([
    { p: mcp.clone(), dir: d1, up: tup1, len: 0.028, bend: 0.3, r: 0.0091 },
    { p: ip.clone(), dir: d2, up: tup, len: 0.024, bend: d1.angleTo(d2), r: 0.0082 },
  ]);
  nails.push({ pos: ip.clone().addScaledVector(d2, 0.0135).addScaledVector(tup, 0.0077), dir: d2.clone(), up: tup, r: 0.0082, len: 0.0145 });
  // the forearm: two bones side by side at the wrist, the muscle swelling toward the elbow
  const X = (x) => side * x;
  const arm = [
    cone(X(-0.0095), 0.0005, -0.012, X(-0.0105), 0, 0.05, 0.0158, 0.0168), cone(X(0.0095), 0.0005, -0.012, X(0.0095), 0, 0.05, 0.0152, 0.0162),
    cone(X(-0.0105), 0, 0.05, X(-0.014), -0.002, 0.2, 0.0168, 0.0285), cone(X(0.0095), 0, 0.05, X(0.012), -0.001, 0.2, 0.0162, 0.027),
    cone(X(0.0165), 0.0078, 0.008, X(0.0165), 0.0078, 0.008, 0.0082, 0.0082), // the bump of the ulna on the back of the wrist
  ];
  const tips = fingers.map((c, f) => { const g = joints[f][2]; return g.p.clone().addScaledVector(g.dir, g.len); }).concat([tip]);
  return { palm, fingers, thumb, arm, nails, tips, joints, side, knuck };
}

// one body made of parts, all blended; a part further off than the blend reaches can't change the answer and is skipped
function blend(list, k, x, y, z, d) {
  for (let i = 0; i < list.length; i++) {
    const p = list[i], lim = (d + k) * (p.L2 === undefined ? 3 : 1); // (the pads' distance is only roughly true: up to 3x short)
    if (d < 1) {
      if (lim <= 0) continue;
      const dx = x < p.lo[0] ? p.lo[0] - x : x > p.hi[0] ? x - p.hi[0] : 0, dy = y < p.lo[1] ? p.lo[1] - y : y > p.hi[1] ? y - p.hi[1] : 0, dz = z < p.lo[2] ? p.lo[2] - z : z > p.hi[2] ? z - p.hi[2] : 0;
      if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
    }
    d = smin(d, p.L2 !== undefined ? dCone(p, x, y, z) : dEll(p, x, y, z), k);
  }
  return d;
}
// the cords under the skin of the back of the hand: a tendon to each knuckle, and a few veins. Laid on the surface of the flesh
const VEINS = [[[0.013, 0.1], [0.01, 0.06], [0.0125, 0.022], [0.0085, -0.016], [0.0135, -0.04], [0.0125, -0.056], [0.017, -0.07]], [[0.0135, -0.04], [0.004, -0.053], [0.0005, -0.07]],
  [[-0.012, 0.07], [-0.014, 0.03], [-0.0085, -0.014], [-0.0105, -0.036], [-0.004, -0.05], [0.004, -0.053]], [[-0.0105, -0.036], [-0.0165, -0.056], [-0.0165, -0.07]]];
function cords(sk, flesh) {
  const out = [], top = (x, z, sink) => { let a = 0, b = 0.05; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (flesh(x, m, z) > 0) b = m; else a = m; } return b - sink; };
  for (let f = 0; f < 4; f++) {
    const k = sk.knuck[f], x0 = sk.side * (-0.004 + f * 0.0028), z0 = 0.004, z1 = k.z + 0.011;
    let prev = null;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, x = x0 + (k.x - x0) * t, z = z0 + (z1 - z0) * t, p = [x, top(x, z, 0.0026 + 0.0026 * (1 - t) * (1 - t)), z];
      if (prev) out.push(cone(...prev, ...p, 0.0019, 0.0019)); prev = p;
    }
  }
  for (const v of VEINS) {
    let prev = null;
    for (let i = 0; i < v.length - 1; i++) for (let j = i ? 1 : 0; j <= 3; j++) {
      const t = j / 3, x = sk.side * (v[i][0] + (v[i + 1][0] - v[i][0]) * t), z = v[i][1] + (v[i + 1][1] - v[i][1]) * t, p = [x, top(x, z, 0.0023), z];
      if (prev) out.push(cone(...prev, ...p, 0.00105, 0.00105)); prev = p;
    }
  }
  return out;
}
function fieldOf(sk) {
  const body = sk.palm.concat(sk.arm);
  const thumbBox = groupBox(sk.thumb), fingerBoxes = sk.fingers.map(groupBox), nFing = sk.fingers.length;
  const flesh = (x, y, z) => blend(body, K_PALM, x, y, z, 1e9);
  const cd = cords(sk, flesh), CZ = 12, bins = []; // sorted into slices along the arm, so each point only looks at the few near it
  for (const c of cd) for (let b = Math.floor((c.lo[2] - K_CORD) * 1000 / CZ); b <= Math.floor((c.hi[2] + K_CORD) * 1000 / CZ); b++) (bins[b + 20] ||= []).push(c);
  return (x, y, z) => {
    let pd = flesh(x, y, z);
    if (y > 0 && pd < 0.006 && pd > -0.008) { const b = bins[Math.floor(z * 1000 / CZ) + 20]; if (b) pd = blend(b, K_CORD, x, y, z, pd); }
    let d = pd;
    const tbLim = pd + 0.0155; // blend width 0.012 + what the thumb's own joint blends can dip below its bounds
    if (tbLim > 0 && boxDist(thumbBox, x, y, z) <= tbLim * tbLim) d = smin(pd, blend(sk.thumb, 0.0035, x, y, z, 1e9), 0.012);
    const fLim = pd + K_WEB + 0.002, fLim2 = fLim * fLim;
    if (fLim > 0) for (let f = 0; f < nFing; f++) {
      if (boxDist(fingerBoxes[f], x, y, z) > fLim2) continue;
      const b = smin(pd, blend(sk.fingers[f], K_FING, x, y, z, 1e9), K_WEB);
      if (b < d) d = b;
    }
    return d;
  };
}

// ---- narrow-band surface nets (coarse block culling keeps exact output while skipping ~85-90% of empty space)
function mesh(dist, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const total = nx * ny * nz, F = new Float32Array(total).fill(NaN);
  const sxy = nx, szStride = nx * ny;
  const evalAt = (i, j, k) => {
    const idx = i + sxy * j + szStride * k;
    let v = F[idx];
    if (v !== v) { v = dist(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); F[idx] = v; }
    return v;
  };
  const B = 4;
  // Since |grad(dist)| <= 1, a block whose center has |d| > sqrt(3) * (B/2) * h cannot cross zero (a little slack on top)
  const margin = 1.75 * (B * 0.5 + 0.25) * h;
  const activeCells = [];
  for (let k0 = 0; k0 < nz - 1; k0 += B) {
    const k1 = Math.min(nz - 1, k0 + B), cz = lo[2] + ((k0 + k1) * 0.5) * h;
    for (let j0 = 0; j0 < ny - 1; j0 += B) {
      const j1 = Math.min(ny - 1, j0 + B), cy = lo[1] + ((j0 + j1) * 0.5) * h;
      for (let i0 = 0; i0 < nx - 1; i0 += B) {
        const i1 = Math.min(nx - 1, i0 + B), cx = lo[0] + ((i0 + i1) * 0.5) * h;
        if (Math.abs(dist(cx, cy, cz)) > margin) continue;
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) evalAt(i, j, k);
        activeCells.push([i0, i1, j0, j1, k0, k1]);
      }
    }
  }
  const vid = new Int32Array(total).fill(-1), pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const v = new Float32Array(8);
  for (let b = 0; b < activeCells.length; b++) {
    const [i0, i1, j0, j1, k0, k1] = activeCells[b];
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      let m = 0;
      const base = i + sxy * j + szStride * k;
      for (let c = 0; c < 8; c++) {
        const val = F[base + C[c][0] + sxy * C[c][1] + szStride * C[c][2]];
        v[c] = val;
        if (val < 0) m |= 1 << c;
      }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const ea = E[e][0], eb = E[e][1];
        if ((v[ea] < 0) === (v[eb] < 0)) continue;
        const t = v[ea] / (v[ea] - v[eb]);
        sx += C[ea][0] + (C[eb][0] - C[ea][0]) * t;
        sy += C[ea][1] + (C[eb][1] - C[ea][1]) * t;
        sz += C[ea][2] + (C[eb][2] - C[ea][2]) * t;
        n++;
      }
      vid[base] = pos.length / 3;
      pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
    }
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let b = 0; b < activeCells.length; b++) {
    const [i0, i1, j0, j1, k0, k1] = activeCells[b];
    const ka = Math.max(1, k0), kb = Math.min(nz - 1, k1), ja = Math.max(1, j0), jb = Math.min(ny - 1, j1), ia = Math.max(1, i0), ib = Math.min(nx - 1, i1);
    for (let k = ka; k < kb; k++) for (let j = ja; j < jb; j++) for (let i = i0; i < i1; i++) {
      const p = i + sxy * j + szStride * k;
      const s0 = F[p] < 0, s1 = F[p + 1] < 0; if (s0 === s1) continue;
      quad(vid[p - sxy - szStride], vid[p - szStride], vid[p], vid[p - sxy], s1);
    }
    for (let k = ka; k < kb; k++) for (let j = j0; j < j1; j++) for (let i = ia; i < ib; i++) {
      const p = i + sxy * j + szStride * k;
      const s0 = F[p] < 0, s1 = F[p + sxy] < 0; if (s0 === s1) continue;
      quad(vid[p - 1 - szStride], vid[p - 1], vid[p], vid[p - szStride], s1);
    }
    for (let k = k0; k < k1; k++) for (let j = ja; j < jb; j++) for (let i = ia; i < ib; i++) {
      const p = i + sxy * j + szStride * k;
      const s0 = F[p] < 0, s1 = F[p + szStride] < 0; if (s0 === s1) continue;
      quad(vid[p - 1 - sxy], vid[p - sxy], vid[p], vid[p - 1], s1);
    }
  }
  return { pos, idx };
}

// ---- skin colour: paler palm, darker back, warm knuckles and tips, shade in the creases; slow mottling
const SKIN = { base: new THREE.Color('#95624a'), palm: new THREE.Color('#b98a70'), back: new THREE.Color('#835340'), warm: new THREE.Color('#a4543f'), vein: new THREE.Color('#6f5350'), deep: new THREE.Color('#7a3022') };
function noise3(x, y, z) { return Math.sin(x * 171 + y * 53) * Math.sin(y * 133 - z * 97) * Math.sin(z * 149 + x * 61); }
const near = (p, x, y, z, r) => 1 - Math.hypot(x - p.x, y - p.y, z - p.z) / r;
function paint(pos, nrm, dist, sk) {
  const n = pos.length / 3, col = new Float32Array(pos.length), crs = new Float32Array(pos.length), c = new THREE.Color();
  const veins = VEINS.flatMap((v) => v.slice(1).map((b, i) => [v[i][0] * sk.side, v[i][1], b[0] * sk.side, b[1]]));
  for (let i = 0; i < n; i++) {
    const v = i * 3, x = pos[v], y = pos[v + 1], z = pos[v + 2], nx = nrm[v], ny = nrm[v + 1], nz = nrm[v + 2];
    // which bone is this skin over? Fingers carry their own up and down, so the pale side follows the curl
    let best = 1e9, seg = null, along = 0, chain = null, si = 0;
    if (z < -0.004) for (const ch of sk.joints) for (let s = 0; s < ch.length; s++) {
      const g = ch[s], px = x - g.p.x, py = y - g.p.y, pz = z - g.p.z, t = px * g.dir.x + py * g.dir.y + pz * g.dir.z, tt = clamp(t, 0, g.len);
      const d = Math.hypot(px - g.dir.x * tt, py - g.dir.y * tt, pz - g.dir.z * tt) - g.r;
      if (d < best) { best = d; seg = g; along = t; chain = ch; si = s; }
    }
    const fade = smooth(-0.014, -0.034, z); // nothing of the fingers reaches back to the wrist
    const onF = seg ? clamp(1 - (best - 0.0015) / 0.004, 0, 1) * fade : 0;
    const up = ny * (1 - onF) + (onF ? (nx * seg.up.x + ny * seg.up.y + nz * seg.up.z) * onF : 0);
    c.copy(SKIN.base);
    if (up < 0) c.lerp(SKIN.palm, Math.min(1, -up * 1.1) * (z > 0 ? Math.max(0.35, 1 - z * 12) : 1)); else c.lerp(SKIN.back, Math.min(1, up * 0.8));
    let warm = 0;
    if (fade) for (const t of sk.tips) warm = Math.max(warm, near(t, x, y, z, 0.018));
    if (fade) for (const ch of sk.joints) for (const g of ch) warm = Math.max(warm, near(g.p, x, y, z, 0.0135) * 1.1);
    c.lerp(SKIN.warm, clamp(warm, 0, 1) * 0.6 * fade);
    if (up > 0.3 && onF < 0.5) { // veins show faintly bluish through the back of the hand
      let vd = 1; for (const [ax, az, bx, bz] of veins) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); vd = Math.min(vd, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
      c.lerp(SKIN.vein, clamp(1 - vd / 0.0034, 0, 1) * 0.24 * up);
    }
    // creases and the gaps between fingers: how much room there is outside the skin, near and further out
    let occ = 0, w = 0.5;
    if (z < 0.02) for (const e of [0.0025, 0.009, 0.022]) { occ += Math.max(0, 1 - dist(x + nx * e, y + ny * e, z + nz * e) / e) * w; w *= 0.72; }
    const ao = clamp(1 - occ, 0.12, 1);
    c.lerp(SKIN.deep, (1 - ao) * 0.45); // light that gets into a crease comes back red
    const k = (0.22 + 0.78 * ao) * (1 + noise3(x, y, z) * 0.05 + noise3(x * 2.7 + 1, y * 2.7, z * 2.7) * 0.05);
    col[v] = c.r * k; col[v + 1] = c.g * k; col[v + 2] = c.b * k;
    // for the shader: how far along the finger from the nearest joint, and how strongly it wrinkles above and below
    if (onF > 0) {
      const toNext = along - seg.len, isLast = si === chain.length - 1;
      let s = along, bend = seg.bend, amp = si === 0 ? 0.35 : 1;
      if (!isLast && Math.abs(toNext) < Math.abs(along)) { s = toNext; bend = chain[si + 1].bend; amp = 1; }
      const side = clamp(up * 1.6, -1, 1); amp *= 1 - smooth(0.0045, 0.0068, Math.abs(s));
      crs[v] = s; crs[v + 1] = onF * amp * Math.max(0, side) * (1 - 0.6 * clamp(bend / 1.2, 0, 1)); crs[v + 2] = onF * Math.max(0, -side) * (si === 0 && s === along ? 0.4 : 1) * (1 - smooth(0.0025, 0.0055, Math.abs(s)));
    } else crs[v] = 0.02;
  }
  return { col, crs };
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
const QUAL = { h: 0.0019, fine: true };
export function setHandQuality(h, fine) { QUAL.h = h; QUAL.fine = fine; }
let _skin = null;
function skinMat() {
  if (_skin) return _skin;
  const fine = QUAL.fine;
  _skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0 });
  _skin.customProgramCacheKey = () => 'skin' + fine;
  _skin.onBeforeCompile = (sh) => {
    if (fine) sh.uniforms.skinTex = { value: skinRelief() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 crs; varying vec3 vCrs, vRP, vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrs = crs; vRP = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCrs, vRP, vRN;
      ${fine ? 'uniform sampler2D skinTex;' : ''}
      // relief over and under a finger joint, s metres along the finger from it: folded skin above, one deep line below
      float joint(float s) {
        float wob = sin(vRP.x * 900.0 + vRP.y * 700.0) * 0.9 + sin(vRP.z * 1300.0 + vRP.x * 500.0) * 0.6;
        float a = exp(-s * s / 1.7e-5) * (0.5 + 0.5 * cos(s * 3700.0 + wob));
        float b = exp(-(s - 0.0007) * (s - 0.0007) / 2.2e-7) + 0.6 * exp(-(s + 0.0011) * (s + 0.0011) / 2.0e-7);
        return vCrs.y * a * 0.00012 + vCrs.z * b * 0.00026;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float jc = joint(vCrs.x) / 0.0002;
      diffuseColor.rgb *= 1.0 - vec3(0.3, 0.4, 0.42) * clamp(jc, 0.0, 1.0);
      ${fine ? `vec3 tw = abs(vRN); tw *= tw * tw; tw /= tw.x + tw.y + tw.z;
      vec3 rp = vRP * 52.0;
      vec4 tx = texture2D(skinTex, rp.yz), ty = texture2D(skinTex, rp.zx), tz = texture2D(skinTex, rp.xy);
      float net = dot(tw, vec3(tx.b, ty.b, tz.b));
      diffuseColor.rgb *= 0.9 + 0.14 * net;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor += 0.18 * clamp(jc, 0.0, 1.0)${fine ? ' + 0.16 * (1.0 - net)' : ''};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(vRP), py = dFdy(vRP); vec2 dH;
        float e = 0.00012, sl = -(joint(vCrs.x + e) - joint(vCrs.x - e)) / (2.0 * e);
        dH = sl * vec2(dFdx(vCrs.x), dFdy(vCrs.x));
        ${fine ? `vec3 G = tw.x * vec3(0.0, tx.xy * 2.0 - 1.0) + tw.y * vec3(ty.y * 2.0 - 1.0, 0.0, ty.x * 2.0 - 1.0) + tw.z * vec3(tz.xy * 2.0 - 1.0, 0.0);
        dH += 0.24 * vec2(dot(G, px), dot(G, py));` : ''}
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
        float det = dot(sx, R1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2)); }`)
      // light that goes in on the lit side comes out red just past the edge of the shade
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Direct_Skin(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
        RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
        float nl = dot(gn, L.direction), w = max(0.0, (nl + 0.4) / 1.4) - max(0.0, nl);
        r.directDiffuse += w * vec3(0.75, 0.22, 0.12) * L.color * BRDF_Lambert(m.diffuseColor);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Skin`);
  };
  return _skin;
}
// the nails of one hand, in one mesh: plates laid on the finger's own surface, a hair proud of it in the middle and tucked
// under at the rim, each with a rounded base, a pale half moon and a free edge
let _nailMat = null;
function nailGeo(nails, dist) {
  const U = 12, V = 14, pos = [], col = [], idx = [], c = new THREE.Color(), pink = new THREE.Color('#a06a56'), moon = new THREE.Color('#ab7c69'), edge = new THREE.Color('#b08c76'), rim = new THREE.Color('#7c4636');
  const X = new V3(), q = new V3();
  for (const n of nails) {
    X.crossVectors(n.up, n.dir).normalize(); const base = pos.length / 3;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const v = j / V, u = (i / U) * 2 - 1; // v from the root (0) to the tip (1)
      const w = v < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - v) / 0.3) ** 2)) * 0.12 + 0.86 : v > 0.82 ? 0.98 - ((v - 0.82) / 0.18) ** 2 * 0.22 : 0.98;
      const x = u * w, root = v - 0.1 * x * x * (v < 0.5 ? -1 : 1) * (v < 0.5 ? (0.5 - v) * 2 : (v - 0.5) * 2); // both ends rounded
      q.copy(n.pos).addScaledVector(X, x * n.r * 0.8).addScaledVector(n.dir, (root - 0.5) * n.len).addScaledVector(n.up, 0.004);
      const rise = 0.00036 * Math.sqrt(Math.min(1 - u * u, v * 3 + 0.02, 1)) - 0.00009; // height over the skin here
      for (let k = 0; k < 12; k++) { const d = dist(q.x, q.y, q.z) - rise; if (Math.abs(d) < 2e-5) break; q.addScaledVector(n.up, -clamp(d, -0.002, 0.002)); }
      pos.push(q.x, q.y, q.z);
      c.copy(pink); const m = 1 - Math.hypot(x / 0.55, v / 0.24); if (m > 0) c.lerp(moon, Math.min(1, m * 5));
      if (v > 0.86) c.lerp(edge, Math.min(1, (v - 0.86) * 14)); if (Math.abs(u) > 0.8 || v < 0.05) c.lerp(rim, 0.55);
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = base + j * (U + 1) + i, b = a + 1, d = a + U + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // every triangle faces out of the finger
  const N = g.attributes.normal, W = (U + 1) * (V + 1); let flip = false;
  nails.forEach((n, f) => { const m = f * W + Math.floor(W / 2); if (N.getX(m) * n.up.x + N.getY(m) * n.up.y + N.getZ(m) * n.up.z < 0) flip = true; });
  if (flip) { for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; } g.setIndex(idx); g.computeVertexNormals(); }
  g.userData.keep = true; return g;
}
const cache = new Map(), JOIN = 0.044, ARM_END = 0.165; // hand and forearm meet under the wristband: one forearm serves every pose

// coarse: a lighter mesh (the shading comes from the field and the shader, so it shows only in the outline)
export function handGeometry(side, curl, thumbCurl, forearm = false, coarse = false) {
  const key = forearm ? 'arm' + side : side + '|' + JSON.stringify(curl) + '|' + thumbCurl.toFixed(3);
  if (cache.has(key)) return cache.get(key);
  const sk = skeleton(side, curl, thumbCurl), dist = fieldOf(sk);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of [...sk.palm, ...sk.thumb, ...sk.arm, ...sk.fingers.flat()]) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.lo[a]); hi[a] = Math.max(hi[a], p.hi[a]); }
  for (let a = 0; a < 3; a++) { lo[a] -= 0.006; hi[a] += 0.006; }
  if (forearm) { for (let a = 0; a < 2; a++) { lo[a] = -0.05; hi[a] = 0.05; } lo[2] = JOIN - 0.004; }
  hi[2] = forearm ? ARM_END : JOIN; // the rest is up the sleeve
  const { pos, idx } = mesh(dist, lo, hi, forearm ? QUAL.h * 1.4 : coarse ? Math.max(QUAL.h, 0.0025) : QUAL.h);
  // normals from the field, then make every triangle face the way its normal does
  const nrm = new Float32Array(pos.length), e = 0.0005;
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2];
    const a = dist(x + e, y - e, z - e), b = dist(x - e, y - e, z + e), c = dist(x - e, y + e, z - e), d = dist(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.hypot(gx, gy, gz) || 1;
    nrm[v] = gx / l; nrm[v + 1] = gy / l; nrm[v + 2] = gz / l;
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * (nrm[a] + nrm[b] + nrm[c]) + fy * (nrm[a + 1] + nrm[b + 1] + nrm[c + 1]) + fz * (nrm[a + 2] + nrm[b + 2] + nrm[c + 2]) < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  }
  // which joint of the wrist each bit of skin follows: hand, half way, forearm
  const n = pos.length / 3, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = smooth(-0.024, 0.026, pos[i * 3 + 2]) * 2, a = t < 1 ? 0 : 1, f = t - a;
    si[i * 4] = a; si[i * 4 + 1] = Math.min(2, a + 1); sw[i * 4] = 1 - f; sw[i * 4 + 1] = f;
  }
  const { col, crs } = paint(pos, nrm, dist, sk);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('crs', new THREE.BufferAttribute(crs, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.keep = true;
  const out = { geo: g, nails: forearm ? null : nailGeo(sk.nails, dist) };
  cache.set(key, out);
  return out;
}

// Sample points on the skin of the hand's bones, cheaply, without sculpting it: for fitting a hand to a surface.
// part: 'palm' (palm and thumb) or a finger index 0..3. Each point sits margin outside the bone's surface.
export function handSamples(side, curl, thumbCurl, part, margin = 0) {
  const sk = skeleton(side, curl, thumbCurl), out = [];
  const list = part === 'palm' ? sk.palm.filter((p) => p.L2 !== undefined).concat(sk.thumb) : sk.fingers[part];
  if (part === 'palm') for (const e of sk.palm) if (e.L2 === undefined) { // the soft pads
    for (let i = 1; i < 6; i++) for (let k = 0; k < 12; k++) {
      const ph = (i / 6) * Math.PI, th = (k / 12) * Math.PI * 2;
      out.push(new V3(e.cx + (e.rx + margin) * Math.sin(ph) * Math.cos(th), e.cy + (e.ry + margin) * Math.cos(ph), e.cz + (e.rz + margin) * Math.sin(ph) * Math.sin(th)));
    }
  }
  const u = new V3(), w = new V3(), ax = new V3();
  for (const c of part === 'palm' ? list.concat(sk.arm.slice(0, 2)) : list) {
    ax.set(c.dx, c.dy, c.dz); const L = ax.length() || 1e-9; ax.divideScalar(L);
    u.set(1, 0, 0); if (Math.abs(ax.x) > 0.9) u.set(0, 1, 0); u.addScaledVector(ax, -u.dot(ax)).normalize(); w.crossVectors(ax, u);
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, r = c.r0 + (c.r1 - c.r0) * t + margin, cx = c.ax + c.dx * t, cy = c.ay + c.dy * t, cz = c.az + c.dz * t;
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; out.push(new V3(cx + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r, cy + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r, cz + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r)); }
      if (i === 4) out.push(new V3(cx, cy, cz).addScaledVector(ax, c.r1 + margin)); // the tip end
    }
  }
  return out;
}
// a whole hand and forearm: the skin and its nails. fa carries whatever is worn on the forearm and turns the wrist;
// call bend() after turning it. Returns { g, fa, bend }
export function handMesh(side, curl, thumbCurl, coarse = false) {
  const { geo, nails } = handGeometry(side, curl, thumbCurl, false, coarse), armGeo = handGeometry(side, 0, 0, true).geo;
  const g = new THREE.Group(), hand = new THREE.Group(), half = new THREE.Group(), fa = new THREE.Group();
  const bones = new THREE.Skeleton([hand, half, fa], [0, 1, 2].map(() => new THREE.Matrix4()));
  g.add(hand, half, fa);
  for (const p of [geo, armGeo]) { const m = new THREE.SkinnedMesh(p, skinMat()); m.frustumCulled = false; m.bind(bones, new THREE.Matrix4()); g.add(m); }
  const nl = new THREE.Mesh(nails, (_nailMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })));
  nl.userData.noCast = true; g.add(nl); // (a nail lies a hair above the skin: it would only shade itself, in patches)
  return { g, fa, bend: () => { half.quaternion.identity().slerp(fa.quaternion, 0.5); } };
}

// ---- what is worn on the arm, cut to the arm's own shape
const TAU = Math.PI * 2;
const _armField = {};
function armR(side, a, z) { // how far the skin is from the forearm's axis, looking out at angle a
  const f = (_armField[side] ||= (() => { const l = skeleton(side, 0, 0).arm; return (x, y, zz) => blend(l, K_PALM, x, y, zz, 1e9); })());
  const c = Math.cos(a), s = Math.sin(a), zz = Math.min(z, 0.19); let lo = 0, hi = 0.07;
  for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (f(c * m, s * m, zz) > 0) hi = m; else lo = m; }
  return hi;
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
  const strip = (z0, z1, lift, th, inner) => [[lift - inner, z0 + 0.003, 0], [lift, z0 + 0.0004, 0], [lift + th * 0.7, z0, 0.01], [lift + th, z0 + 0.0014, 0.04], [lift + th * 1.1, (z0 + z1) / 2, 0.5], [lift + th, z1 - 0.0014, 0.96], [lift + th * 0.7, z1, 0.99], [lift - inner, z1 - 0.0004, 1]];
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
