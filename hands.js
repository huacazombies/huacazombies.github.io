// First-person hands, modelled as one smooth surface instead of a pile of spheres and capsules.
// The bones (metacarpals, three-jointed fingers, the thumb with its fleshy base) are rounded shapes in a signed
// distance field, blended where flesh joins (palm into fingers, thumb into palm) and kept apart between the fingers.
// Surface nets turns that field into one mesh per pose, with normals from the field so the skin shades smoothly,
// and vertex colours for the skin: paler palms, darker backs, warmer knuckles and tips, shading in the creases.
// Hand frame matches the old builder: wrist at the origin, fingers along -z, palm facing -y,
// thumb on the -x side of a right hand (side 1).
import * as THREE from 'three';

const V3 = THREE.Vector3;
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
function skeleton(side, curl, thumbCurl) {
  const palm = [], fingers = [], nails = [];
  // metacarpals fanning from the wrist to the knuckles, and the soft pads of the palm
  const knuck = [];
  for (let f = 0; f < 4; f++) {
    const bx = side * (-0.025 + f * 0.0168), bz = -0.085 + Math.abs(f - 1.2) * 0.005;
    knuck.push(new V3(bx, 0, bz));
    palm.push(cone(side * (-0.011 + f * 0.0075), 0.003, -0.006, bx, 0.001, bz + 0.006, 0.0102, 0.0094 - f * 0.0005));
    palm.push(cone(bx, 0.0035, bz + 0.002, bx, 0.0035, bz + 0.002, RAD[f] * 1.13, RAD[f] * 1.13)); // knuckle
  }
  palm.push(ell(side * 0.004, -0.004, -0.046, 0.029, 0.0098, 0.029)); // palm pad (stops short of the fingers)
  palm.push(ell(side * 0.02, -0.004, -0.034, 0.011, 0.0105, 0.027)); // heel on the little-finger side
  palm.push(cone(0, 0.001, -0.014, 0, 0, 0.034, 0.0205, 0.0215)); // wrist
  // fingers: three phalanges bending toward the palm
  const curls = Array.isArray(curl) ? curl : [curl, curl, curl, curl]; // one curl per finger, so they can each meet a surface
  for (let f = 0; f < 4; f++) {
    const curl = curls[f], r = RAD[f], open = Math.max(0, 1 - curl);
    const yaw = -side * (f - 1.5) * 0.085 * open; // spread when open
    const F = new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
    let p = knuck[f].clone(), ang = 0;
    const chain = [];
    for (let s = 0; s < 3; s++) {
      ang += curl * BEND[s] * (f === 3 ? 1.06 : 1) + (s === 0 ? 0.08 : 0.05) * open; // a relaxed hand is never dead straight
      const dir = F.clone().multiplyScalar(Math.cos(ang)).add(new V3(0, -Math.sin(ang), 0));
      const up = new V3(0, Math.cos(ang), 0).addScaledVector(F, Math.sin(ang));
      const len = LEN[f][s];
      const q = p.clone().addScaledVector(dir, len);
      const ra = r * [1, 0.9, 0.82][s], rb = r * [0.9, 0.82, 0.7][s];
      chain.push(cone(p.x, p.y, p.z, q.x, q.y, q.z, ra, rb));
      if (s === 2) nails.push({ pos: q.clone().addScaledVector(dir, -len * 0.4).addScaledVector(up, rb * 0.9), dir, up, r: rb * 1.05, len: len * 1.05 });
      p = q;
    }
    fingers.push(chain);
  }
  // thumb: placed by where its joints are, blended from splayed out (thumbCurl 0) to wrapped across the front of the
  // index finger (thumbCurl 1), then its two phalanges re-measured so it never stretches
  const tc = clamp(thumbCurl, 0, 1), sx = (x, y, z) => new V3(side * x, y, z);
  const lerpP = (a, b) => a.clone().lerp(b, tc);
  const cmc = sx(-0.016, -0.006, -0.012);
  const mcp = lerpP(sx(-0.042, -0.013, -0.041), sx(-0.035, -0.024, -0.049));
  let ip = lerpP(sx(-0.061, -0.015, -0.064), sx(-0.029, -0.041, -0.072));
  let tip = lerpP(sx(-0.074, -0.015, -0.086), sx(-0.009, -0.044, -0.091));
  ip = mcp.clone().add(ip.clone().sub(mcp).setLength(0.028));
  tip = ip.clone().add(tip.clone().sub(ip).setLength(0.024));
  const thumb = [
    cone(cmc.x, cmc.y, cmc.z, mcp.x, mcp.y, mcp.z, 0.0118, 0.0098), // the fleshy base and metacarpal
    cone(mcp.x, mcp.y, mcp.z, ip.x, ip.y, ip.z, 0.0094, 0.0083),
    cone(ip.x, ip.y, ip.z, tip.x, tip.y, tip.z, 0.0083, 0.0066),
  ];
  const d2 = tip.clone().sub(ip).normalize();
  const away = new V3(side * -0.5, 1, 0).lerp(tip.clone().sub(new V3(0, -0.025, -0.07)), tc).normalize(); // the nail faces away from the hand
  const tup = away.addScaledVector(d2, -away.dot(d2)).normalize();
  nails.push({ pos: tip.clone().addScaledVector(d2, -0.0085).addScaledVector(tup, 0.0058), dir: d2, up: tup, r: 0.0072, len: 0.02 });
  const t3 = tip;
  const tips = fingers.map((c) => { const l = c[2]; return new V3(l.ax + l.dx, l.ay + l.dy, l.az + l.dz); }).concat([t3]);
  return { palm, fingers, thumb, nails, tips };
}

function fieldOf(sk) {
  const palm = sk.palm, nPalm = palm.length;
  const thumbBox = groupBox(sk.thumb);
  const fingerBoxes = sk.fingers.map(groupBox);
  const nThumb = sk.thumb.length, nFing = sk.fingers.length;
  const dist = (x, y, z) => {
    let pd = 1e9;
    // same order as the skeleton lists them: the blend is not order-independent
    for (let i = 0; i < nPalm; i++) { const p = palm[i]; pd = smin(pd, p.L2 !== undefined ? dCone(p, x, y, z) : dEll(p, x, y, z), 0.011); }
    let d = pd;
    const tbLim = pd + 0.0145; // blend width 0.012 + what the thumb's own joint blends can dip below its bounds
    if (boxDist(thumbBox, x, y, z) <= tbLim * tbLim) {
      let th = 1e9;
      for (let i = 0; i < nThumb; i++) th = smin(th, dCone(sk.thumb[i], x, y, z), 0.0022);
      d = smin(pd, th, 0.012);
    }
    const fLim = pd + 0.0055; // blend width 0.0042 + 2 joint blends of 0.0018 / 4
    const fLim2 = fLim * fLim;
    for (let f = 0; f < nFing; f++) {
      if (boxDist(fingerBoxes[f], x, y, z) > fLim2) continue;
      const ch = sk.fingers[f];
      let fd = dCone(ch[0], x, y, z);
      fd = smin(fd, dCone(ch[1], x, y, z), 0.0018);
      fd = smin(fd, dCone(ch[2], x, y, z), 0.0018);
      const b = smin(pd, fd, 0.0042);
      if (b < d) d = b;
    }
    return d;
  };
  return dist;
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
  // Since |grad(dist)| <= 1, any block whose center has |d| > sqrt(3) * (B/2 + 2.2) * h cannot cross zero or border one
  const margin = 1.75 * (B * 0.5 + 2.2) * h;
  const activeCells = [];
  for (let k0 = 0; k0 < nz - 1; k0 += B) {
    const k1 = Math.min(nz - 1, k0 + B), cz = lo[2] + ((k0 + k1) * 0.5) * h;
    for (let j0 = 0; j0 < ny - 1; j0 += B) {
      const j1 = Math.min(ny - 1, j0 + B), cy = lo[1] + ((j0 + j1) * 0.5) * h;
      for (let i0 = 0; i0 < nx - 1; i0 += B) {
        const i1 = Math.min(nx - 1, i0 + B), cx = lo[0] + ((i0 + i1) * 0.5) * h;
        if (Math.abs(dist(cx, cy, cz)) > margin) continue;
        // Evaluate fine grid inside block + 1-cell border needed for neighbor quads
        const ka = Math.max(0, k0 - 1), kb = Math.min(nz - 1, k1 + 1);
        const ja = Math.max(0, j0 - 1), jb = Math.min(ny - 1, j1 + 1);
        const ia = Math.max(0, i0 - 1), ib = Math.min(nx - 1, i1 + 1);
        for (let k = ka; k <= kb; k++) for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) evalAt(i, j, k);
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
const SKIN = { base: new THREE.Color('#9a6244'), palm: new THREE.Color('#c38f6e'), back: new THREE.Color('#87543a'), warm: new THREE.Color('#b45f48') };
function noise3(x, y, z) { return Math.sin(x * 171 + y * 53) * Math.sin(y * 133 - z * 97) * Math.sin(z * 149 + x * 61); }
function paint(pos, nrm, dist, tips, knucks) {
  const col = new Float32Array(pos.length), c = new THREE.Color(), e = 0.004;
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2], ny = nrm[v + 1];
    c.copy(SKIN.base);
    if (ny < 0) c.lerp(SKIN.palm, Math.min(1, -ny * 0.9)); else c.lerp(SKIN.back, ny * 0.6);
    let warm = 0;
    for (const t of tips) { const d = Math.hypot(x - t.x, y - t.y, z - t.z); warm = Math.max(warm, 1 - d / 0.016); }
    for (const k of knucks) { const d = Math.hypot(x - k.x, y - k.y - 0.006, z - k.z); warm = Math.max(warm, (1 - d / 0.012) * 0.7); }
    c.lerp(SKIN.warm, clamp(warm, 0, 1) * 0.45);
    // creases: how much room there is just outside the skin
    const ao = clamp(dist(x + nrm[v] * e, y + ny * e, z + nrm[v + 2] * e) / e, 0, 1);
    const k = (0.55 + 0.45 * ao) * (1 + noise3(x, y, z) * 0.05);
    col[v] = c.r * k; col[v + 1] = c.g * k; col[v + 2] = c.b * k;
  }
  return col;
}

const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, sheen: 0.5, sheenColor: new THREE.Color('#ff9a7a'), sheenRoughness: 0.55 });
const nailMat = new THREE.MeshStandardMaterial({ color: '#c99880', roughness: 0.3 });
const nailGeo = new THREE.SphereGeometry(1, 12, 8);
const cache = new Map();

export function handGeometry(side, curl, thumbCurl) {
  const key = side + '|' + [].concat(curl).map((c) => c.toFixed(3)).join(',') + '|' + thumbCurl.toFixed(3);
  if (cache.has(key)) return cache.get(key);
  const sk = skeleton(side, curl, thumbCurl), dist = fieldOf(sk);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of [...sk.palm, ...sk.thumb, ...sk.fingers.flat()]) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.lo[a]); hi[a] = Math.max(hi[a], p.hi[a]); }
  for (let a = 0; a < 3; a++) { lo[a] -= 0.006; hi[a] += 0.006; }
  hi[2] = Math.min(hi[2], 0.03); // the wrist ends under the woven band
  const { pos, idx } = mesh(dist, lo, hi, 0.0018);
  // normals from the field, then make every triangle face the way its normal does
  const nrm = new Float32Array(pos.length), e = 0.0006;
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2];
    const gx = dist(x + e, y, z) - dist(x - e, y, z), gy = dist(x, y + e, z) - dist(x, y - e, z), gz = dist(x, y, z + e) - dist(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nrm[v] = gx / l; nrm[v + 1] = gy / l; nrm[v + 2] = gz / l;
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * (nrm[a] + nrm[b] + nrm[c]) + fy * (nrm[a + 1] + nrm[b + 1] + nrm[c + 1]) + fz * (nrm[a + 2] + nrm[b + 2] + nrm[c + 2]) < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  }
  const knucks = sk.fingers.map((ch) => new V3(ch[0].ax, ch[0].ay, ch[0].az));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint(pos, nrm, dist, sk.tips, knucks), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.keep = true;
  const out = { geo: g, nails: sk.nails };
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
  for (const c of list) {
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
// a whole hand as a group: the skin mesh and its nails
export function handMesh(side, curl, thumbCurl) {
  const { geo, nails } = handGeometry(side, curl, thumbCurl);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, skin));
  const m4 = new THREE.Matrix4();
  for (const n of nails) {
    const nl = new THREE.Mesh(nailGeo, nailMat);
    const X = new V3().crossVectors(n.up, n.dir).normalize(), Z = n.dir.clone().negate();
    m4.makeBasis(X, n.up, Z); nl.quaternion.setFromRotationMatrix(m4);
    nl.position.copy(n.pos); nl.scale.set(n.r * 0.82, n.r * 0.26, n.len * 0.4);
    g.add(nl);
  }
  return g;
}

// the forearm: wrist to elbow, oval and tapering, the muscle swelling toward the elbow
let armGeo = null;
export function forearmMesh() {
  if (!armGeo) {
    const prof = [[0, 0.005], [0.0205, 0.006], [0.022, 0.03], [0.025, 0.06], [0.0305, 0.11], [0.0355, 0.17], [0.038, 0.23], [0.037, 0.3], [0.0345, 0.36], [0, 0.365]];
    armGeo = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 28);
    armGeo.rotateX(Math.PI / 2); armGeo.scale(1, 0.8, 1);
    const p = armGeo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    armGeo.computeVertexNormals();
    const n = armGeo.attributes.normal;
    for (let v = 0; v < p.count; v++) {
      c.copy(SKIN.base); const ny = n.getY(v);
      if (ny < 0) c.lerp(SKIN.palm, -ny * 0.7); else c.lerp(SKIN.back, ny * 0.5);
      const k = 1 + noise3(p.getX(v), p.getY(v), p.getZ(v)) * 0.05;
      col[v * 3] = c.r * k; col[v * 3 + 1] = c.g * k; col[v * 3 + 2] = c.b * k;
    }
    armGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    armGeo.userData.keep = true;
  }
  return new THREE.Mesh(armGeo, skin);
}
