// The weapons as objects: carved, lashed and knapped shapes whose every surface is a close crop of a real object in
// The Precolumbian Museum's collection (img/m_*.jpg, built by tools/make_assets.py):
//   m_wood   the board of a Chancay wooden mask               m_wood2  a slender carved Chimú hardwood staff
//   m_chert  a Maya eccentric flint                           m_copper a Sicán pierced copper vessel (bronze patina)
//   m_bone   an Andean carved bone handle                     m_stone  an Olmec dark-stone figure
//   m_braid  the cords of an Andean braided sling             m_cradle the woven headband of the Chancay mask
// Conventions: shafts and blades are built along +Y; things that fly (darts, arrows) have the butt at the origin and the
// tip along +Z, so lookAt() aims them. Sizes in metres, life size.
import * as THREE from 'three';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
let IMG = {};
export function setWeaponImages(img) { IMG = img; }

// ---------------------------------------------------------------- materials
// The photo is both the colour and the relief (bump) of the surface. Mirrored repeats hide the seams of the crops.
const _mats = {};
export function wmat(id, o = {}) {
  const key = id + '|' + JSON.stringify(o);
  if (_mats[key]) return _mats[key];
  let map = null;
  if (id && IMG[id]) {
    map = IMG[id].clone();
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    map.anisotropy = 16;
    map.repeat.set(o.rx ?? 1, o.ry ?? 1);
    if (o.rot) { map.center.set(0.5, 0.5); map.rotation = o.rot; }
    map.needsUpdate = true;
  }
  const m = new THREE.MeshStandardMaterial({
    map, bumpMap: o.bump === 0 ? null : map, bumpScale: o.bump ?? 2,
    color: o.color ?? '#ffffff', roughness: o.rough ?? 0.75, metalness: o.metal ?? 0,
    emissive: o.emissive ?? '#000000', emissiveIntensity: o.ei ?? 0, side: o.side ?? THREE.FrontSide,
  });
  return (_mats[key] = m);
}
// A plaited cord: strands crossing over and under round it. The relief is made here; the colour, changing along its length,
// is the museum's braided sling. A cord's u runs round it and its v along it, 6 cm to a repeat of v.
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let _plait = null;
function plait() {
  if (_plait) return _plait;
  const W = 64, H = 128, [hc, hg] = canvasOf(W, H), hd = hg.createImageData(W, H), k = new Float32Array(W * H), fr = (x) => x - Math.floor(x), hump = (x) => Math.sqrt(Math.max(0, Math.sin(Math.PI * x)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (x / W) * 4 + (y / H) * 6, b = (x / W) * 4 - (y / H) * 6, top = (Math.floor(a) + Math.floor(b)) & 1, u = top ? fr(a) : fr(b), v = top ? fr(b) : fr(a);
    const q = hump(u) * (0.62 + 0.38 * hump(v)) * (0.93 + 0.07 * Math.sin(u * 26 + v * 5)); k[y * W + x] = q;
    const o = (y * W + x) * 4; hd.data[o] = hd.data[o + 1] = hd.data[o + 2] = q * 255; hd.data[o + 3] = 255;
  }
  hg.putImageData(hd, 0, 0);
  const R = 4, [cc, cg] = canvasOf(W, H * R); cg.fillStyle = '#d8c8a8'; cg.fillRect(0, 0, W, H * R);
  if (IMG.m_braid) cg.drawImage(IMG.m_braid.image, 0, 0, W, H * R);
  const cd = cg.getImageData(0, 0, W, H * R); for (let y = 0; y < H * R; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, q = 0.52 + 0.55 * k[(y % H) * W + x]; cd.data[o] *= q; cd.data[o + 1] *= q * (0.94 + 0.06 * q); cd.data[o + 2] *= q * (0.88 + 0.12 * q); }
  cg.putImageData(cd, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const map = tex(cc, true), bump = tex(hc, false); map.repeat.set(1, 1 / R); return (_plait = { map, bump });
}
function cordMat(color, o) {
  const key = 'cord|' + color + JSON.stringify(o); if (_mats[key]) return _mats[key];
  const p = plait(); return (_mats[key] = new THREE.MeshStandardMaterial({ map: p.map, bumpMap: p.bump, bumpScale: 2.5, color, roughness: 0.92, emissive: o.emissive ?? '#000000', emissiveIntensity: o.ei ?? 0 }));
}
// the barbs of a feather, slanting off its shaft
let _barb = null;
function barbTex() {
  if (_barb) return _barb; const [c, g] = canvasOf(64, 64), d = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const q = 128 + 100 * Math.sin(((x + y) / 64) * Math.PI * 2 * 6), o = (y * 64 + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = q; d.data[o + 3] = 255; }
  g.putImageData(d, 0, 0); _barb = new THREE.CanvasTexture(c); _barb.wrapS = _barb.wrapT = THREE.RepeatWrapping; _barb.repeat.set(1, 6); return _barb;
}
const PAPGLOW = { emissive: '#1f9a82', ei: 0.75 };
export const M = {
  wood: (pap) => wmat('m_wood', { rx: 1, ry: 2, rough: 0.55, bump: 2.5, color: pap ? '#6a7a78' : '#a3a08c' }),
  wood2: (pap) => wmat('m_wood2', { rx: 1, ry: 1, rough: 0.6, bump: 3, color: pap ? '#6a7a78' : '#ffffff' }),
  cane: () => wmat('m_wood', { rx: 1, ry: 4, rough: 0.5, color: '#f0dcb8' }),
  chert: (pap) => wmat('m_chert', { rx: 2, ry: 2, rough: 0.32, metal: 0.08, bump: 3, ...(pap ? PAPGLOW : {}) }),
  obsidian: (pap) => wmat('m_chert', { rx: 2, ry: 2, rough: 0.14, metal: 0.25, bump: 3, color: '#9a96a4', ...(pap ? PAPGLOW : {}) }),
  copper: (pap) => wmat('m_copper', { rx: 1, ry: 1, rough: 0.42, metal: 0.55, bump: 4, ...(pap ? PAPGLOW : {}) }),
  bone: () => wmat('m_bone', { rx: 1, ry: 0.5, rough: 0.45, color: '#fff4e4' }),
  stone: (pap) => wmat('m_stone', { rx: 1, ry: 1, rough: 0.58, bump: 3, ...(pap ? { emissive: '#1f9a82', ei: 0.5 } : {}) }),
  // cords are tubes: their texture runs along u, so the crop is turned a quarter
  cord: (pap, tint, o) => cordMat(tint || '#ffffff', { ...(pap ? PAPGLOW : {}), ...o }),
  lash: (pap) => wmat('m_braid', { rot: Math.PI / 2, rx: 40, ry: 1, rough: 0.9, bump: 1.5, color: '#d6ccbc', ...(pap ? PAPGLOW : {}) }),
  cradle: (pap) => wmat('m_cradle', { rx: 0.5, ry: 0.55, rough: 0.95, bump: 2.5, side: THREE.DoubleSide, ...(pap ? PAPGLOW : {}) }),
  feather: () => (_mats.feather ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, bumpMap: barbTex(), bumpScale: 1.2 })),
  resin: () => (_mats.resin ||= new THREE.MeshStandardMaterial({ color: '#1c120c', roughness: 0.3 })),
};

// Reusable zero-allocation dynamic tube geometry for cords & lightning arcs
export function makeTubeGeo(segs = 14, radSegs = 5) {
  const cols = radSegs + 1, rows = segs + 1;
  const pos = new Float32Array(rows * cols * 3), nrm = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
  const idx = [];
  for (let i = 0; i < rows; i++) {
    const v = i / segs;
    for (let j = 0; j < cols; j++) { uv[(i * cols + j) * 2] = j / radSegs; uv[(i * cols + j) * 2 + 1] = v; }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radSegs; j++) {
    const a = i * cols + j, b = (i + 1) * cols + j, c = (i + 1) * cols + j + 1, d = i * cols + j + 1;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData = { segs, radSegs, keep: true, cp: new Float32Array(rows * 3), sin: new Float32Array(cols), cos: new Float32Array(cols) };
  for (let j = 0; j < cols; j++) { const a = (j / radSegs) * TAU; g.userData.cos[j] = Math.cos(a); g.userData.sin[j] = Math.sin(a); }
  return g;
}
// Update a 3-point quadratic Bezier tube in-place (zero allocations)
export function updateTube3(geo, p0, p1, p2, r = 0.004) {
  const { segs, radSegs, cp, sin, cos } = geo.userData;
  const rows = segs + 1, cols = radSegs + 1;
  for (let i = 0; i < rows; i++) {
    const t = i / segs, omt = 1 - t, w0 = omt * omt, w1 = 2 * omt * t, w2 = t * t;
    cp[i * 3] = p0.x * w0 + p1.x * w1 + p2.x * w2;
    cp[i * 3 + 1] = p0.y * w0 + p1.y * w1 + p2.y * w2;
    cp[i * 3 + 2] = p0.z * w0 + p1.z * w1 + p2.z * w2;
  }
  updateTubeFromPts(geo, cp, rows, cols, r, sin, cos);
}
// A hanging cord through p0, p1, p2: rebuilt in place, its frame carried along so the plait never twists, v in metres / 0.06
export function updateCord(geo, p0, p1, p2, r = 0.004) {
  const { segs, radSegs, cp, sin, cos } = geo.userData, rows = segs + 1, cols = radSegs + 1, pa = geo.attributes.position.array, na = geo.attributes.normal.array, ua = geo.attributes.uv.array;
  // a quadratic curve that passes through p1 at its middle
  const cx = 2 * p1.x - (p0.x + p2.x) / 2, cy = 2 * p1.y - (p0.y + p2.y) / 2, cz = 2 * p1.z - (p0.z + p2.z) / 2;
  for (let i = 0; i < rows; i++) { const t = i / segs, o = 1 - t, a = o * o, b = 2 * o * t, c = t * t; cp[i * 3] = p0.x * a + cx * b + p2.x * c; cp[i * 3 + 1] = p0.y * a + cy * b + p2.y * c; cp[i * 3 + 2] = p0.z * a + cz * b + p2.z * c; }
  let ux = 0.31, uy = 0.52, uz = 0.79, len = 0;
  for (let i = 0; i < rows; i++) {
    const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(rows - 1, i + 1) * 3; let tx = cp[i1] - cp[i0], ty = cp[i1 + 1] - cp[i0 + 1], tz = cp[i1 + 2] - cp[i0 + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux, x = cp[i * 3], y = cp[i * 3 + 1], z = cp[i * 3 + 2];
    if (i) len += Math.hypot(x - cp[i * 3 - 3], y - cp[i * 3 - 2], z - cp[i * 3 - 1]);
    for (let j = 0; j < cols; j++) { const o = i * cols + j, nx = ux * cos[j] + wx * sin[j], ny = uy * cos[j] + wy * sin[j], nz = uz * cos[j] + wz * sin[j]; na[o * 3] = nx; na[o * 3 + 1] = ny; na[o * 3 + 2] = nz; pa[o * 3] = x + nx * r; pa[o * 3 + 1] = y + ny * r; pa[o * 3 + 2] = z + nz * r; ua[o * 2 + 1] = (len / 0.06) * (0.0042 / r); }
  }
  geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true;
}
// Update a polyline tube (from flat Float32Array of length >= nPts*3) in-place
export function updateTubePts(geo, ptsFlat, nPts, r = 0.0011) {
  const { segs, radSegs, cp, sin, cos } = geo.userData;
  const rows = segs + 1, cols = radSegs + 1;
  for (let i = 0; i < rows; i++) {
    const f = (i / segs) * (nPts - 1);
    const k = Math.min(nPts - 2, f | 0), t = f - k, o = k * 3;
    cp[i * 3] = ptsFlat[o] + (ptsFlat[o + 3] - ptsFlat[o]) * t;
    cp[i * 3 + 1] = ptsFlat[o + 1] + (ptsFlat[o + 4] - ptsFlat[o + 1]) * t;
    cp[i * 3 + 2] = ptsFlat[o + 2] + (ptsFlat[o + 5] - ptsFlat[o + 2]) * t;
  }
  updateTubeFromPts(geo, cp, rows, cols, r, sin, cos);
}
function updateTubeFromPts(geo, cp, rows, cols, r, sin, cos) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const pa = pos.array, na = nrm.array;
  for (let i = 0; i < rows; i++) {
    const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(rows - 1, i + 1) * 3;
    let tx = cp[i1] - cp[i0], ty = cp[i1 + 1] - cp[i0 + 1], tz = cp[i1 + 2] - cp[i0 + 2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let ux = Math.abs(tx) > 0.9 ? 0 : 1, uy = Math.abs(tx) > 0.9 ? 1 : 0, uz = 0;
    const dot = ux * tx + uy * ty;
    ux -= tx * dot; uy -= ty * dot; uz = -tz * dot;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
    const cx = cp[i * 3], cy = cp[i * 3 + 1], cz = cp[i * 3 + 2];
    for (let j = 0; j < cols; j++) {
      const ca = cos[j], sa = sin[j];
      const nx = ux * ca + wx * sa, ny = uy * ca + wy * sa, nz = uz * ca + wz * sa;
      const o = (i * cols + j) * 3;
      na[o] = nx; na[o + 1] = ny; na[o + 2] = nz;
      pa[o] = cx + nx * r; pa[o + 1] = cy + ny * r; pa[o + 2] = cz + nz * r;
    }
  }
  pos.needsUpdate = true;
  nrm.needsUpdate = true;
}

// ---------------------------------------------------------------- shapes
// a surface swept along v (0..1) with a closed cross-section in u (0..1): fn(v, u) -> [x, y, z]
export function loft(nv, nu, fn, closed = true) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const p = fn(i / nv, j / nu); pos.push(p[0], p[1], p[2]); uv.push(j / nu, i / nv); }
  const row = nu + 1;
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * row + j, b = a + row; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (closed) seamNormals(g, nv, nu);
  return g;
}
// average the normals across the u seam, so a closed loft has no visible crease where it wraps round
function seamNormals(g, nv, nu) {
  const n = g.attributes.normal, row = nu + 1;
  for (let i = 0; i <= nv; i++) {
    const a = i * row, b = a + nu;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
// a deterministic random, so each piece always comes out the same
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
// knapping: flake scars (shallow scoops) over a thin stone blade, as a Voronoi of scar centres in the blade's plane
function scars(n, seed) { const r = rng(seed), pts = []; for (let k = 0; k < n; k++) pts.push([r() * 2 - 1, r()]); return (x, y) => { let d = 9; for (const p of pts) d = Math.min(d, Math.hypot(x - p[0], (y - p[1]) * 1.6)); return d; }; }

const _pointCache = new Map();
// a stone point (chert or obsidian), leaf-shaped with a short stem, tip along +Y from the origin
export function pointGeo(len, w, t, seed = 1) {
  const key = `${len}|${w}|${t}|${seed}`;
  if (_pointCache.has(key)) return _pointCache.get(key);
  const sc = scars(14, seed);
  const g = loft(28, 16, (v, u) => {
    const a = u * TAU;
    const lv = Math.max(0, (v - 0.14) / 0.86); // along the leaf, past the stem
    const half = v < 0.14 ? 0.24 + v * 0.8 : 0.5 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.35 + 0.65 * lv))), 0.8);
    const W = w * half, x = Math.cos(a) * W, s = Math.sin(a);
    const d = sc(Math.cos(a), v);
    const T = t * (1 - v * 0.6) * (0.65 + 0.35 * Math.min(1, d * 2.2)); // scooped where a flake came off
    return [x, v * len, s * T * 0.5 * (1 - Math.pow(Math.abs(Math.cos(a)), 6) * 0.6)];
  });
  g.userData.keep = true;
  _pointCache.set(key, g);
  return g;
}
// a wooden rod between two points, tapering r0 -> r1
export function rod(a, b, r0, r1, mat, seg = 12) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg, 1), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
// cord wound tight round a shaft from a to b: a lashing
export function lashing(a, b, r, turns, mat, thick = 0.0018) {
  const ax = b.clone().sub(a), len = ax.length(); ax.normalize();
  const u = new V3(1, 0, 0); if (Math.abs(ax.x) > 0.9) u.set(0, 1, 0);
  u.addScaledVector(ax, -u.dot(ax)).normalize(); const w = new V3().crossVectors(ax, u);
  const pts = [], n = Math.max(8, Math.round(turns * 10));
  for (let i = 0; i <= n; i++) { const t = i / n, ang = t * turns * TAU; pts.push(a.clone().addScaledVector(ax, t * len).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r)); }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, thick, 5, false), mat);
}
const _stoneCache = new Map();
// a river stone (sling shot, bola weight): an egg with low bumps; grooved round its middle for a bola cord
export function stoneGeo(r, seed = 1, groove = false) {
  const key = `${r}|${seed}|${groove ? 1 : 0}`;
  if (_stoneCache.has(key)) return _stoneCache.get(key);
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, q = rng(seed), f = [q() * 9, q() * 9, q() * 9];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    let k = 1 + 0.06 * Math.sin(x * 3 + f[0]) * Math.sin(y * 2.5 + f[1]) + 0.04 * Math.sin(z * 4 + f[2]);
    if (groove) k *= 1 - 0.13 * Math.exp(-Math.pow(y / 0.16, 2));
    p.setXYZ(i, x * r * k * 1.08, y * r * k * 0.86, z * r * k * 0.96);
  }
  g.computeVertexNormals();
  g.userData.keep = true;
  _stoneCache.set(key, g);
  return g;
}

// ---------------------------------------------------------------- the weapons
// Cerbatana: a palm-wood blowgun, mouth at the origin and muzzle along -Z. A carved mouthpiece of dark resin, the tube
// wrapped end to end in a spiral bark strip, lashed at three places, a resin sighting lump and a bone muzzle ring.
export function blowgunMesh(L = 1.8, pap = false) {
  const g = new THREE.Group();
  const prof = [[0.009, 0], [0.02, 0.002], [0.024, 0.02], [0.0225, 0.055], [0.0175, 0.075], [0.0165, 0.12], [0.0148, L * 0.6], [0.0132, L - 0.035], [0.0132, L]];
  const tube = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16), wmat('m_wood2', { rx: 1, ry: L / 0.75, rough: 0.42, bump: 3, color: pap ? '#4f6a66' : '#e8c8a8' }));
  g.add(tube);
  const mouth = new THREE.Mesh(new THREE.LatheGeometry([[0.0085, -0.004], [0.0215, 0], [0.0255, 0.022], [0.0232, 0.052], [0.0172, 0.07]].map(([r, y]) => new THREE.Vector2(r, y)), 16), M.resin());
  g.add(mouth);
  const ring = new THREE.Mesh(new THREE.LatheGeometry([[0.0132, L - 0.04], [0.0162, L - 0.036], [0.0166, L - 0.004], [0.0134, L], [0.007, L + 0.0005]].map(([r, y]) => new THREE.Vector2(r, y)), 16), M.bone());
  g.add(ring);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0072, 14), new THREE.MeshBasicMaterial({ color: '#050302' })); bore.position.y = L + 0.0008; bore.rotation.x = -Math.PI / 2; g.add(bore);
  const lash = M.lash(pap);
  const rAt = (y) => 0.0165 + (0.0132 - 0.0165) * Math.min(1, y / L);
  for (const f of [0.18, 0.5, 0.82]) { const y = f * L; g.add(lashing(new V3(0, y - 0.03, 0), new V3(0, y + 0.03, 0), rAt(y) + 0.0015, 16, lash, 0.0016)); }
  // the bark strip spiralling down the whole tube
  const bark = wmat('m_wood', { rot: Math.PI / 2, rx: 30, ry: 1, rough: 0.8, color: '#a89a80' });
  { const pts = [], n = 160; for (let i = 0; i <= n; i++) { const t = i / n, y = 0.09 + t * (L - 0.15), a = t * 22 * TAU; pts.push(new V3(Math.cos(a) * (rAt(y) + 0.0006), y, Math.sin(a) * (rAt(y) + 0.0006))); }
    const s = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.0012, 3, false), bark); s.scale.set(1, 1, 1); g.add(s); }
  const sight = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), M.resin()); sight.scale.set(1, 2.2, 1); sight.position.set(0, L - 0.12, rAt(L) + 0.002); g.add(sight);
  g.rotation.x = -Math.PI / 2; // along -Z
  const out = new THREE.Group(); out.add(g);
  return out;
}

// a blowgun dart: a palm splinter with a tuft of kapok fluff at the butt; tip along +Z
export function blowDartMesh(pap = false) {
  const g = new THREE.Group();
  g.add(rod(new V3(0, 0, 0), new V3(0, 0, 0.24), 0.0022, 0.0008, wmat('m_wood', { rx: 1, ry: 1, color: '#ffe0b8' }), 5));
  const tuft = new THREE.Mesh(new THREE.LatheGeometry([[0.0005, -0.004], [0.007, 0.002], [0.0085, 0.012], [0.006, 0.024], [0.002, 0.03]].map(([r, y]) => new THREE.Vector2(r, y)), 10), new THREE.MeshStandardMaterial({ color: pap ? '#9ff2dd' : '#efe7d4', roughness: 1, emissive: pap ? '#1f9a82' : '#000' }));
  tuft.rotation.x = Math.PI / 2; g.add(tuft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0012, 0.03, 5), new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.4 })); tip.rotation.x = Math.PI / 2; tip.position.z = 0.25; g.add(tip); // curare-dark
  return g;
}

// feathers set into a shaft just ahead of the butt, a little spiralled so it spins: each a pale shaft with a vane on its outer
// side, barred like a hawk's wing feather, its edge split here and there
function fletching(g, z0, z1, r, n, seed) {
  const q = rng(seed), NV = 34, NU = 5, cr = new THREE.Color('#e9dcc2'), br = new THREE.Color('#5b3d28'), c = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU + 0.5, splits = [0.2 + q() * 0.2, 0.5 + q() * 0.15, 0.78 + q() * 0.1], wide = 0.0135 + (z1 - z0) * 0.03, cols = [];
    const geo = loft(NV, NU, (v, u) => {
      const env = Math.pow(Math.sin(Math.PI * Math.pow(v * 0.96 + 0.03, 0.62)), 0.7), cut = Math.min(...splits.map((s) => Math.abs(v - s) / 0.018)), h = wide * env * u * (1 - 0.3 * u * Math.max(0, 1 - cut)), z = z0 + (z1 - z0) * (1 - v) - u * env * 0.014, a = a0 + v * 0.3 + u * u * 0.12;
      return [Math.cos(a) * (r + h), Math.sin(a) * (r + h), z];
    }, false);
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) { const v = i / NV, u = j / NU, bar = Math.sin((v * 5.2 + u * 0.5) * Math.PI * 2 * 0.8); c.copy(cr).lerp(br, Math.max(0, Math.min(1, bar * 2.2 + 0.1)) * (0.35 + 0.65 * u)); if (v < 0.12) c.lerp(br, 0.5); cols.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.add(new THREE.Mesh(geo, M.feather()));
    g.add(rod(new V3(Math.cos(a0 + 0.3) * (r + 0.0006), Math.sin(a0 + 0.3) * (r + 0.0006), z0 - 0.004), new V3(Math.cos(a0) * (r + 0.0006), Math.sin(a0) * (r + 0.0006), z1 + 0.012), 0.0011, 0.0007, M.bone(), 5));
  }
}
// an atlatl dart: cane shaft, hardwood foreshaft, a knapped chert point lashed on with sinew; butt at the origin, tip along +Z
export function atlatlDartMesh(pap = false, L = 1.55) {
  const g = new THREE.Group(), lash = M.lash(pap);
  const cup = new THREE.Mesh(new THREE.LatheGeometry([[0.003, -0.002], [0.0068, 0], [0.0068, 0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 10), M.bone()); cup.rotation.x = Math.PI / 2; g.add(cup);
  const fs = L - 0.24;
  g.add(rod(new V3(0, 0, 0.0), new V3(0, 0, fs), 0.0058, 0.0066, wmat('m_bone', { rx: 0.3, ry: 0.9, rough: 0.5, color: '#dcc090' }), 10));
  g.add(rod(new V3(0, 0, fs - 0.02), new V3(0, 0, L), 0.0056, 0.0046, M.wood(pap), 10));
  g.add(lashing(new V3(0, 0, fs - 0.03), new V3(0, 0, fs + 0.02), 0.0073, 10, lash));
  g.add(lashing(new V3(0, 0, L - 0.035), new V3(0, 0, L + 0.004), 0.0056, 8, lash));
  g.add(lashing(new V3(0, 0, 0.02), new V3(0, 0, 0.04), 0.0066, 5, lash));
  g.add(lashing(new V3(0, 0, 0.2), new V3(0, 0, 0.215), 0.0066, 4, lash));
  fletching(g, 0.035, 0.205, 0.0062, 2, 3);
  const pt = new THREE.Mesh(pointGeo(0.095, 0.034, 0.008, 7), pap ? M.chert(true) : M.chert(false)); pt.rotation.x = Math.PI / 2; pt.position.z = L - 0.02; g.add(pt);
  return g;
}
// a bow arrow: a lighter cane shaft with three feathers and a small chert point; butt at the origin, tip along +Z
export function arrowMesh(pap = false, L = 0.92) {
  const g = new THREE.Group(), lash = M.lash(pap);
  g.add(rod(new V3(0, 0, 0), new V3(0, 0, L), 0.0045, 0.005, wmat('m_bone', { rx: 0.3, ry: 0.7, rough: 0.5, color: '#dcc090' }), 8));
  const nock = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.012, 8), M.bone()); nock.rotation.x = Math.PI / 2; nock.position.z = 0.006; g.add(nock);
  g.add(lashing(new V3(0, 0, 0.018), new V3(0, 0, 0.03), 0.0055, 4, lash));
  g.add(lashing(new V3(0, 0, 0.15), new V3(0, 0, 0.16), 0.0055, 3, lash));
  fletching(g, 0.025, 0.155, 0.0048, 3, 11);
  g.add(lashing(new V3(0, 0, L - 0.025), new V3(0, 0, L + 0.002), 0.0055, 6, lash));
  const pt = new THREE.Mesh(pointGeo(0.06, 0.022, 0.006, 5), M.chert(pap)); pt.rotation.x = Math.PI / 2; pt.position.z = L - 0.012; g.add(pt);
  return g;
}

// Atlatl: a hardwood spear-thrower. Grip at the origin, the board running back along +Z to a bone hook that takes the
// dart's butt; a cast copper finial on the grip end (Moche atlatls carry little bronze figures there), shell finger loops.
export function atlatlMesh(pap = false, L = 0.52) {
  const g = new THREE.Group();
  const board = loft(30, 14, (v, u) => {
    const z = -0.05 + v * (L + 0.05), a = u * TAU;
    const W = 0.02 - 0.006 * v + 0.004 * Math.exp(-Math.pow((v - 0.08) / 0.06, 2)), T = 0.0048 - 0.0012 * v;
    const y = -Math.sin(a) * T; // (minus: so the surface faces outward, lofted along +Z)
    return [Math.cos(a) * W, y * (y > 0 ? 0.8 : 1), z];
  });
  g.add(new THREE.Mesh(board, wmat('m_wood2', { rx: 1, ry: 0.7, rough: 0.5, bump: 3, color: pap ? '#6a7a78' : '#f0dcc8' })));
  // the hook: a carved bone spur standing up off the back end
  const hook = new THREE.Mesh(new THREE.LatheGeometry([[0.0065, 0], [0.006, 0.008], [0.0045, 0.018], [0.002, 0.026], [0.0005, 0.028]].map(([r, y]) => new THREE.Vector2(r, y)), 10), M.bone());
  hook.position.set(0, 0.004, L - 0.012); hook.rotation.x = -0.35; g.add(hook);
  g.add(lashing(new V3(0, 0, L - 0.04), new V3(0, 0, L - 0.015), 0.0115, 7, M.lash(pap)));
  // the copper finial: a stepped knob with a little crested head
  const fin = new THREE.Mesh(new THREE.LatheGeometry([[0.004, 0], [0.016, 0.002], [0.018, 0.01], [0.012, 0.016], [0.014, 0.024], [0.009, 0.034], [0.011, 0.042], [0.004, 0.052], [0.0005, 0.054]].map(([r, y]) => new THREE.Vector2(r, y)), 14), M.copper(pap));
  fin.rotation.x = -Math.PI / 2; fin.position.set(0, 0, -0.045); g.add(fin);
  // finger loops of shell either side of the grip
  for (const sx of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0032, 8, 18), M.bone()); loop.position.set(sx * 0.026, -0.002, 0.03); loop.rotation.set(0, Math.PI / 2, 0); g.add(loop); }
  { const l = lashing(new V3(0, 0, -0.03), new V3(0, 0, 0.055), 0.0225, 22, M.lash(pap), 0.002); l.scale.y = 0.36; g.add(l); } // wound flat round the board
  return g;
}

// Macana: a hardwood war club, its paddle edged both sides with knapped obsidian blades set into the wood.
// Grip at the origin, the club along +Y.
export function macanaMesh(pap = false) {
  const g = new THREE.Group();
  g.add(rod(new V3(0, -0.1, 0), new V3(0, 0.22, 0), 0.0175, 0.02, M.wood(pap), 12));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), M.wood(pap)); knob.scale.set(1, 0.7, 1); knob.position.y = -0.105; g.add(knob);
  g.add(lashing(new V3(0, -0.08, 0), new V3(0, 0.12, 0), 0.0195, 26, M.lash(pap), 0.0024));
  const paddle = loft(36, 16, (v, u) => {
    const y = 0.16 + v * 0.62, a = u * TAU;
    const W = (0.02 + 0.034 * Math.min(1, v / 0.22)) * (v > 0.9 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.9) / 0.1, 2))) * 0.85 + 0.15 : 1);
    const T = 0.012 - 0.003 * v;
    return [Math.cos(a) * W, y, Math.sin(a) * T];
  });
  g.add(new THREE.Mesh(paddle, wmat('m_wood', { rx: 1, ry: 3, rough: 0.5, bump: 3, color: pap ? '#6a7a78' : '#93917e' })));
  const obs = M.obsidian(pap), q = rng(5);
  for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) {
    const y = 0.3 + k * 0.058 + (q() - 0.5) * 0.01, half = 0.054 * (k > 6 ? 0.75 : 1);
    const b = new THREE.Mesh(pointGeo(0.034 + q() * 0.008, 0.034 + q() * 0.01, 0.007, 20 + k + (sx > 0 ? 50 : 0)), obs);
    b.position.set(sx * (half - 0.012), y, 0); b.rotation.z = -sx * (Math.PI / 2 + (q() - 0.5) * 0.25); g.add(b);
  }
  const loop = new THREE.Mesh(cordUV(new THREE.TorusGeometry(0.03, 0.0028, 8, 28), 0.24, 0.0028), M.cord(pap)); loop.position.y = -0.14; loop.rotation.y = 0.3; loop.scale.set(1, 1.6, 1); g.add(loop);
  return g;
}

// Champi: the Inca star-headed mace. A six-pointed bronze star on a hardwood haft. Grip at the origin, along +Y.
export function champiMesh(pap = false) {
  const g = new THREE.Group();
  g.add(rod(new V3(0, -0.12, 0), new V3(0, 0.52, 0), 0.0165, 0.0135, M.wood(pap), 12));
  g.add(lashing(new V3(0, -0.1, 0), new V3(0, 0.13, 0), 0.018, 30, M.lash(pap), 0.0024));
  const butt = new THREE.Mesh(new THREE.LatheGeometry([[0.0005, -0.14], [0.015, -0.135], [0.019, -0.125], [0.017, -0.112], [0.0165, -0.105]].map(([r, y]) => new THREE.Vector2(r, y)), 14), M.copper(pap)); g.add(butt);
  // the star: six pyramidal points round a socket
  const s = new THREE.Shape(), R = 0.068, r0 = 0.036;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, rr = k % 2 ? r0 : R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (k) s.lineTo(x, y); else s.moveTo(x, y); }
  s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.0135, 0, TAU, true); s.holes.push(hole);
  const star = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.006, bevelSegments: 3, curveSegments: 16 });
  star.translate(0, 0, -0.006); star.rotateX(Math.PI / 2);
  const head = new THREE.Mesh(star, wmat('m_copper', { rx: 6, ry: 12, rough: 0.45, metal: 0.55, bump: 4, ...(pap ? PAPGLOW : {}) }));
  head.position.y = 0.46; g.add(head);
  for (const dy of [-0.03, 0.03]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.022, 14), M.copper(pap)); c.position.y = 0.46 + dy; g.add(c); }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8, 0, TAU, 0, Math.PI / 2), M.copper(pap)); cap.position.y = 0.501; g.add(cap);
  return g;
}

// The Moche rattle scepter: the museum's own scan, the copper green with age, three pellets loose in its lattice
let SCEPTER = null;
export function setScepter(o) { SCEPTER = o; }
export function scepterMesh() {
  if (!SCEPTER) return champiMesh(false);
  const g = new THREE.Group(), o = SCEPTER.clone(true), S = 1.45; o.scale.setScalar(S); o.position.y = -0.15 * S; g.add(o); // the fist closes 15 cm up its shaft
  o.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.roughness = 0.55; c.material.metalness = 0.25; } });
  return g;
}
export const clubMesh = (id) => (id === 'scepter' ? scepterMesh() : id === 'champi' ? champiMesh(false) : macanaMesh(false));

// Bow of chonta palm, as the archers of the Antisuyu (the Amazon side of the empire) carried. Grip at the origin, limbs
// along ±Y, the string on the +Z side (toward the archer). bend(k) flexes the limbs as it is drawn (0 braced .. 1 full).
export function bowMesh(pap = false, H = 0.72) {
  const g = new THREE.Group(), wood = wmat('m_wood2', { rx: 0.5, ry: 1.2, rough: 0.42, bump: 3, color: pap ? '#5f7470' : '#f0c8a0' });
  const BRACE = 0.14, PIV = 0.07;
  const limbs = [];
  for (const sy of [1, -1]) {
    const piv = new THREE.Group(); piv.position.y = sy * PIV; g.add(piv);
    const geo = loft(28, 10, (v, u) => {
      const y = sy * v * (H - PIV), a = sy * u * TAU, t = v; // (the lower limb is mirrored: so is its winding)
      const W = 0.0145 - 0.0075 * t, T = 0.0115 - 0.0055 * t; // flat limbs that taper to the tips
      const z = BRACE * Math.pow((Math.abs(y) + PIV) / H, 2.2) - BRACE * Math.pow(PIV / H, 2.2);
      return [Math.cos(a) * W, y, z + Math.sin(a) * T];
    });
    piv.add(new THREE.Mesh(geo, wood));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), M.bone()); tip.position.set(0, sy * (H - PIV), BRACE - BRACE * Math.pow(PIV / H, 2.2)); tip.scale.set(1, 2.2, 1); piv.add(tip);
    limbs.push({ piv, tip, sy });
  }
  g.add(rod(new V3(0, -PIV - 0.003, 0), new V3(0, PIV + 0.003, 0), 0.0155, 0.0155, wood, 10));
  g.add(lashing(new V3(0, -0.055, 0), new V3(0, 0.055, 0), 0.0172, 22, M.lash(pap), 0.0022));
  const strMat = wmat('m_braid', { rot: Math.PI / 2, rx: 60, ry: 1, rough: 0.9, bump: 0, color: '#f0e2c0', ...(pap ? PAPGLOW : {}) });
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 1, 6), strMat), s2 = s1.clone();
  g.add(s1, s2);
  const _b = new V3(), up = new V3(0, 1, 0);
  const place = (m, a, b) => { m.position.copy(a).lerp(b, 0.5); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(up, _b.copy(b).sub(a).normalize()); };
  const tipAt = (l) => l.tip.position.clone().applyEuler(l.piv.rotation).add(l.piv.position);
  // k: how far it is drawn (the limbs flex, tips toward the archer); nock: where the string is held, in the bow's frame
  g.userData.set = (k, nock) => {
    for (const l of limbs) l.piv.rotation.x = l.sy * k * 0.22;
    const t1 = tipAt(limbs[0]), t2 = tipAt(limbs[1]);
    const n = nock || t1.clone().lerp(t2, 0.5);
    place(s1, t1, n); place(s2, t2, n);
  };
  g.userData.brace = BRACE - BRACE * Math.pow(PIV / H, 2.2);
  g.userData.set(0);
  return g;
}

// Liwi: three grooved stones, each on a braided cord, the cords knotted together. The stones and cords are returned
// apart so the hand can whirl them; liwiMesh() lays them out still.
export function liwiStone(pap = false, k = 0) { return new THREE.Mesh(stoneGeo(0.028, 31 + k, true), M.stone(pap)); }
export function liwiMesh(pap = false, spread = 0.32) {
  const g = new THREE.Group(), cm = M.cord(pap, '#e8d8b8');
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), cm); g.add(knot);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4, p = new V3(Math.cos(a) * spread, -0.02 * k, Math.sin(a) * spread);
    const st = liwiStone(pap, k); st.position.copy(p); st.lookAt(0, 0, 0); g.add(st);
    const mid = p.clone().multiplyScalar(0.5).add(new V3(0, -0.03, 0));
    g.add(new THREE.Mesh(cordUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(), mid, p]), 16, 0.0034, 8), spread, 0.0034), cm));
  }
  return g;
}

// the sling's cradle: a lens of the woven cradle folded round the stone. Its ends (where the cords tie on) are at
// (±0.046, 0, 0.022) in its own frame; the hand is toward +Z.
export const CRADLE_ENDS = [new V3(-0.046, 0, 0.024), new V3(0.046, 0, 0.024)];
let _cradleGeo = null, _knotGeo = null;
// a whipping: a few turns of cord round the join
function knotGeo() { const g = loft(18, 10, (v, u) => { const r = (0.0046 + 0.0007 * Math.abs(Math.sin(v * Math.PI * 5))) * Math.min(1, Math.sin(Math.PI * clamp01(v * 0.94 + 0.03)) * 3), a = u * TAU; return [Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * 0.016]; }); g.userData.keep = true; return g; }
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function cradleMesh(pap = false) {
  if (!_cradleGeo) {
    _cradleGeo = loft(20, 10, (v, u) => {
      const x = (v - 0.5) * 0.092, w = 0.0028 + 0.029 * Math.pow(Math.sin(Math.PI * v), 0.9), y = (u - 0.5) * 2 * w;
      const fold = 0.03 * Math.pow(Math.abs(2 * v - 1), 2), cup = 0.01 * (1 - Math.pow((u - 0.5) * 2, 2)) * Math.sin(Math.PI * v);
      return [x, y, fold - cup - 0.006];
    }, false);
    _cradleGeo.userData.keep = true;
  }
  const c = new THREE.Mesh(_cradleGeo, wmat('m_cradle', { rot: Math.PI / 2, rx: 0.42, ry: 0.42, rough: 0.95, bump: 2.5, side: THREE.DoubleSide, ...(pap ? PAPGLOW : {}) }));
  for (const e of CRADLE_ENDS) { const k = new THREE.Mesh((_knotGeo ||= knotGeo()), M.lash(pap)); k.position.copy(e); k.rotation.y = Math.sign(e.x) * 0.5; c.add(k); } // each cord is bound onto its end
  return c;
}
export function slingStone(pap = false, seed = 2) { return new THREE.Mesh(stoneGeo(0.024, seed), M.stone(pap)); }
// a tassel: the cord's frayed end, knotted
// the pututu: a marine conch blown as a trumpet, after the Maya conch-shell trumpet in the collection (its photo is the
// skin, m_shell). One loft along the axis: a stepped spire with the blowing hole at its tip, a knobbed shoulder, the
// body whorl with its coral opening on one side, and the long canal. Spire at -Z, canal at +Z, one unit long.
export function conchMesh() {
  const R = [[0, 0.028], [0.05, 0.05], [0.24, 0.15], [0.3, 0.255], [0.42, 0.262], [0.58, 0.2], [0.76, 0.105], [0.92, 0.055], [1, 0.03]];
  const rad = (t) => { let k = 1; while (k < R.length - 1 && t > R[k][0]) k++; const [a, ra] = R[k - 1], [b, rb] = R[k], q = Math.min(1, Math.max(0, (t - a) / (b - a))); return ra + (rb - ra) * q * q * (3 - 2 * q); };
  const NV = 110, NU = 72, open = (u, t) => { const d = Math.abs(((u - 0.68 + 1.5) % 1) - 0.5); return Math.exp(-((d / 0.085) ** 2)) * Math.min(1, Math.max(0, (t - 0.34) / 0.08)) * Math.min(1, Math.max(0, (1 - t) / 0.12)); };
  const g = loft(NV, NU, (v, u) => {
    const a = u * TAU, spire = 1 - Math.min(1, Math.max(0, (v - 0.22) / 0.1)), w = (v / 0.26) * 4.2 - u, fr = w - Math.floor(w);
    let r = rad(v) * (1 + spire * 0.3 * (fr - 0.5) * Math.min(1, (1 - fr) * 6));
    const kn = Math.max(0, Math.cos(a * 8)) ** 3;
    r += kn * (0.05 * Math.exp(-(((v - 0.305) / 0.025) ** 2)) + spire * 0.02 * Math.exp(-(((fr - 0.8) / 0.15) ** 2)) * Math.min(1, v * 8));
    r *= 1 + 0.012 * Math.sin(v * 120) * (1 - spire); // growth lines
    r *= 1 - 0.55 * open(u, v); r += 0.03 * open(u + 0.13, v); // the opening, and the lip beside it
    return [Math.cos(a) * r, Math.sin(a) * r, v - 0.5];
  });
  const col = []; for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) { const v = i / NV, o = open(j / NU, v), tip = Math.max(0, 1 - v / 0.2); col.push(1 - tip * 0.12, 1 - 0.42 * o - tip * 0.3, 1 - 0.6 * o - tip * 0.5); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = wmat('m_shell', { rx: 4, ry: 3, rough: 0.42, bump: 1.6, side: THREE.DoubleSide }).clone(); m.vertexColors = true;
  return new THREE.Mesh(g, m);
}
// TubeGeometry runs u along its length and v round it: turn that to the cords' own way (v in metres / 0.06 along it)
export function cordUV(g, len, r = 0.0042) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const x = u.getX(i), y = u.getY(i); u.setXY(i, y, ((x * len) / 0.06) * (0.0042 / r)); } return g; }
export function tasselMesh(pap = false) {
  const g = new THREE.Group(), cm = M.cord(pap), knot = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10), cm); knot.scale.y = 1.25; g.add(knot);
  const q = rng(9); // a brush of loose strands under the knot
  for (let k = 0; k < 14; k++) { const a = q() * TAU, r = 0.0015 + q() * 0.0045, sp = 1.5 + q() * 0.9; g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(Math.cos(a) * r, -0.006, Math.sin(a) * r), new V3(Math.cos(a) * r * 1.5, -0.022, Math.sin(a) * r * 1.5), new V3(Math.cos(a + 0.5) * r * sp, -0.04 - q() * 0.014, Math.sin(a + 0.5) * r * sp)), 5, 0.0013, 4), M.lash(pap))); }
  return g;
}
