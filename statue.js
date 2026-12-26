// The guardians: rigid museum scans brought to life as "living statues" (same idea as the arena's puppet.js).
// The clay never bends. Life comes from whole-body motion on springs and from a few pieces cut off the scan
// (head, arms, legs, the warrior's club) that swing rigidly about a pivot, showing the hollow inside.
// Model units: base at y=0, +z = the figure's front, +x = the figure's own left.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const FIGS = {
  // Marañón standing figure, diamond-lattice cape: stiff legs swing, head lolls
  cape: { gait: 'shamble', height: 1.85, radius: 0.36,
    pieces: [
      { name: 'head', role: 'head', pivot: [-0.01, 0.30, -0.005], test: (x, y) => y > 0.30 || (y > 0.285 && Math.abs(x) > 0.075) },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.033, 0.088, 0], test: (x, y) => y < 0.086 && x > 0 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.033, 0.088, 0], test: (x, y) => y < 0.086 && x <= 0 },
    ] },
  // Marañón standing figure with broad headdress: the raised arms reach out and claw
  headdress: { gait: 'shamble', height: 1.95, radius: 0.38,
    pieces: [
      { name: 'head', role: 'head', pivot: [0, 0.365, 0], test: (x, y) => y > 0.37 },
      { name: 'armL', role: 'arm', side: 1, pivot: [0.075, 0.31, 0], test: (x, y) => x > 0.08 && y > 0.27 && y <= 0.37 },
      { name: 'armR', role: 'arm', side: -1, pivot: [-0.075, 0.31, 0], test: (x, y) => x < -0.08 && y > 0.27 && y <= 0.37 },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.03, 0.125, 0], test: (x, y) => y < 0.12 && x > 0 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.03, 0.125, 0], test: (x, y) => y < 0.12 && x <= 0 },
    ] },
  // Jalisco seated figure: scoots along on its haunches, head snapping round
  seated: { gait: 'scoot', height: 1.35, radius: 0.42,
    pieces: [
      { name: 'head', role: 'head', pivot: [-0.01, 0.355, -0.02], test: (x, y) => y > 0.355 && Math.abs(x + 0.01) < 0.095 },
    ] },
  // Jalisco seated warrior: hops forward and brings the club down
  warrior: { gait: 'scoot', height: 1.45, radius: 0.42,
    pieces: [
      { name: 'club', role: 'club', pivot: [0.08, 0.285, -0.04], test: (x, y, z) => (y > 0.215 && x > 0.098) || (y > 0.30 && x > 0.07 && z < -0.03) },
      { name: 'head', role: 'head', pivot: [-0.015, 0.305, -0.03], test: (x, y, z) => y > 0.305 && x < 0.065 && Math.hypot(x + 0.015, z + 0.02) < 0.085 },
    ] },
  // Colima dogs: the soul guides of west Mexican tombs. They gallop, snap their heads, wag their tails.
  dog: { gait: 'trot', height: 0.85, radius: 0.34, quad: true,
    hit: [[0, 0.45, -0.35, 0.3], [0, 0.48, 0.1, 0.3], [0, 0.72, 0.55, 0.2, 1]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0, 0.14, 0.05], test: (x, y, z) => y > 0.10 && z > 0.045 + Math.max(0, 0.15 - y) * 1.2 },
      { name: 'tail', role: 'tail', pivot: [0, 0.15, -0.085], test: (x, y, z) => z < -0.085 && y > 0.125 },
    ] },
  dog2: { gait: 'trot', height: 0.82, radius: 0.36, quad: true,
    hit: [[0, 0.45, -0.3, 0.32], [0, 0.48, 0.15, 0.32], [0, 0.78, 0.6, 0.22, 1]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0, 0.135, 0.08], test: (x, y, z) => z > 0.085 && y > 0.1 },
      { name: 'tail', role: 'tail', pivot: [0, 0.115, -0.11], test: (x, y, z) => z < -0.115 && y > 0.09 },
    ] },
  // Moche Ai Apaec crab deities: scuttle sideways, pincers open wide, then clamp on and hold you
  crab: { gait: 'scuttle', height: 1.0, radius: 0.46, crab: true,
    hit: [[0, 0.4, 0, 0.34], [0.3, 0.62, 0.15, 0.2], [-0.3, 0.62, 0.15, 0.2], [0, 0.85, -0.02, 0.15, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.05, 0.125, 0.0], test: (x, y, z) => y > 0.122 && x > 0.047 && z > -0.045 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.05, 0.125, 0.0], test: (x, y, z) => y > 0.122 && x < -0.047 && z > -0.045 && !(x < -0.025 && z < -0.02 && y > 0.16) },
    ] },
  crab2: { gait: 'scuttle', height: 1.0, radius: 0.42, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.6, 0.05, 0.24], [0, 0.85, 0.08, 0.13, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.04, 0.135, 0.02], test: (x, y, z) => x > 0.05 && y > 0.11 && y < 0.165 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.04, 0.135, 0.02], test: (x, y, z) => x < -0.05 && y > 0.11 && y < 0.165 },
      { name: 'head', role: 'head', pivot: [0, 0.155, 0.02], test: (x, y, z) => y > 0.16 && z > -0.03 },
    ] },
  crab3: { gait: 'scuttle', height: 1.1, radius: 0.38, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.55, 0, 0.26], [0, 0.72, 0.06, 0.12, 1]],
    pieces: [
      { name: 'head', role: 'head', pivot: [0, 0.16, 0.01], test: (x, y, z) => y > 0.165 && Math.abs(x) < 0.045 && z > -0.03 },
    ] },
  crab4: { gait: 'scuttle', height: 1.05, radius: 0.4, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.55, 0.05, 0.26], [0, 0.8, 0.06, 0.13, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.045, 0.11, 0.03], test: (x, y, z) => x > 0.055 && y > 0.09 && y < 0.14 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.045, 0.11, 0.03], test: (x, y, z) => x < -0.055 && y > 0.09 && y < 0.14 },
      { name: 'head', role: 'head', pivot: [0, 0.17, 0.0], test: (x, y, z) => y > 0.175 && z > -0.04 },
    ] },
  // Nazca effigy jar: tips onto its side and rolls at you like a barrel, then rights itself, dazed
  nazca: { gait: 'roll', height: 1.15, radius: 0.36, roller: true, pieces: [] },
  // Wari face-neck jar: rolls like the Nazca one
  warijar: { gait: 'roll', height: 1.2, radius: 0.38, roller: true, pieces: [] },
  // Wari llama: gallops at you, head bobbing
  camelid: { gait: 'trot', height: 1.25, radius: 0.36, quad: true,
    hit: [[0, 0.45, -0.32, 0.27], [0, 0.45, 0.1, 0.27], [0, 0.85, 0.5, 0.17, 1]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0, 0.095, 0.06], test: (x, y, z) => z > 0.05 && y > 0.1 },
    ] },
  // Recuay man leading his llama: they come at you together, the llama's head bobbing
  driver: { gait: 'trot', height: 1.6, radius: 0.46, quad: true,
    hit: [[0.12, 0.38, -0.05, 0.3], [0.26, 0.78, 0.18, 0.2, 1], [-0.14, 0.5, 0.28, 0.2, 1], [-0.14, 0.2, 0.25, 0.22]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0.04, 0.1, 0.012], test: (x, y) => y > 0.1 && x > 0.0195 },
    ] },
  // The musicians: while one plays, every guardian that hears it comes faster (game.js, song)
  colpan: { gait: 'shamble', height: 2.35, radius: 0.38, song: 'pipes',
    hit: [[0, 0.17, 0, 0.13], [0, 0.42, 0, 0.13], [0, 0.69, 0.02, 0.1, 1]],
    pieces: [
      { name: 'head', role: 'head', pivot: [-0.005, 0.243, -0.005], test: (x, y) => y > 0.243 && Math.abs(x) < 0.062 },
      { name: 'armR', role: 'rattle', side: -1, pivot: [-0.052, 0.19, 0], test: (x, y) => x < -0.052 && y > 0.16 && y < 0.243 },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.036, 0.098, 0], test: (x, y) => y < 0.094 && x > 0.021 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.036, 0.098, 0], test: (x, y) => y < 0.094 && x < -0.021 },
    ] },
  piper: { gait: 'scoot', height: 1.65, radius: 0.4, song: 'pipes', hit: [[0, 0.22, 0, 0.24], [0, 0.48, 0, 0.23], [0, 0.72, 0.08, 0.15, 1]], pieces: [] },
  flutist: { gait: 'scoot', height: 1.4, radius: 0.44, song: 'flute', hit: [[0, 0.3, 0, 0.32], [0, 0.72, 0.1, 0.15, 1], [0, 0.9, 0.1, 0.11, 1]], pieces: [] },
  // Nazca warrior: the darts painted in his fist are real enough
  darter: { gait: 'scoot', height: 1.5, radius: 0.4, throws: true, hit: [[0, 0.24, 0, 0.28], [0, 0.48, 0, 0.25], [0, 0.78, 0.05, 0.18, 1]], pieces: [] },
  // Mezcala figure: solid stone, slow and hard to break
  mezcala: { gait: 'shamble', height: 1.95, radius: 0.38, stone: true, hit: [[0, 0.17, 0, 0.14], [0, 0.5, 0, 0.17], [0, 0.83, 0, 0.15, 1]],
    pieces: [
      { name: 'head', role: 'head', pivot: [0, 0.18, 0], test: (x, y) => y > 0.1805 },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.018, 0.074, 0], test: (x, y) => y < 0.071 && x > 0 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.018, 0.074, 0], test: (x, y) => y < 0.071 && x <= 0 },
    ] },
  // The Zapotec lord on his urn: calls lightning down where you stand (game.js, strikes)
  zapo: { gait: 'stomp', height: 2.4, radius: 0.7, tank: true, storm: true, hit: [[0, 0.2, 0, 0.34], [0, 0.46, 0.05, 0.3], [0, 0.55, 0.18, 0.17, 1], [0, 0.82, 0.08, 0.3]], pieces: [] },
  // Maya three-part effigy: the head turns to look back over its shoulder, and when it is hurt
  // the whole upper body lifts off the bowl between its crossed legs (as the real vessel does)
  tank: { gait: 'stomp', height: 2.3, radius: 0.62, tank: true,
    hit: [[0, 0.2, 0, 0.36], [0, 0.52, 0.02, 0.32], [0, 0.85, 0.03, 0.14, 1]],
    pieces: [
      { name: 'head', role: 'turn', follow: true, pivot: [0, 0.2, 0], test: (x, y) => (y > 0.2 && Math.abs(x) < 0.066) || y > 0.215 },
      { name: 'torso', role: 'torso', pivot: [0, 0.116, 0], test: (x, y) => y > 0.116 },
    ] },
  // The Fanged One: the Chavín feline deity, a stirrup-spout head the size of a house, floating
  boss: { gait: 'float', height: 4.6, radius: 1.6, boss: true,
    hit: [[0, 0.27, 0, 0.3], [0, 0.3, 0.2, 0.17, 1], [0, 0.7, -0.02, 0.17]],
    pieces: [] },
  // The Two-Faced Shaman (museum map): the Proto-Nazca Janus effigy, a bust the size of a house, floating
  janus: { gait: 'float', height: 4.4, radius: 1.7, boss: true,
    hit: [[0, 0.28, 0, 0.32], [0, 0.72, 0, 0.2, 1], [0, 0.52, 0, 0.24]],
    pieces: [] },
};
// hit spheres for the upright figures: [x, y, z, r, head?] in units of the figure's height
for (const id of ['cape', 'headdress']) FIGS[id].hit = [[0, 0.28, 0, 0.17], [0, 0.6, 0, 0.17], [0, 0.86, 0, 0.095, 1]];
for (const id of ['seated', 'warrior']) FIGS[id].hit = [[0, 0.28, 0, 0.26], [0, 0.6, 0, 0.24], [0, 0.86, 0, 0.1, 1]];

// ------------------------------------------------------------------ cutting the scan
const splitCache = new Map();
export function splitGeometry(id, src) {
  if (splitCache.has(id)) return splitCache.get(id);
  src.updateWorldMatrix(true, false);
  const geo = src.geometry.clone();
  geo.applyMatrix4(src.matrixWorld);
  const pieces = FIGS[id].pieces;
  const pos = geo.attributes.position;
  const count = pos.count;
  const owner = new Int8Array(count).fill(-1);
  const pArr = pos.array;
  for (let v = 0; v < count; v++) {
    const x = pArr[v * 3], y = pArr[v * 3 + 1], z = pArr[v * 3 + 2];
    for (let p = 0; p < pieces.length; p++) if (pieces[p].test(x, y, z)) { owner[v] = p; break; }
  }
  const index = geo.index ? geo.index.array : null;
  const idxLen = index ? index.length : count;
  // smooth shading: open-addressing numeric spatial hash welds split UV seams with zero string allocations
  {
    const n = new Float32Array(count * 3);
    const qx = new Int32Array(count), qy = new Int32Array(count), qz = new Int32Array(count);
    const ids = new Int32Array(count);
    let cap = 64; while (cap < count * 2) cap <<= 1;
    const mask = cap - 1;
    const table = new Int32Array(cap).fill(-1);
    let uniq = 0;
    for (let v = 0; v < count; v++) {
      const ix = Math.round(pArr[v * 3] * 1e4), iy = Math.round(pArr[v * 3 + 1] * 1e4), iz = Math.round(pArr[v * 3 + 2] * 1e4);
      qx[v] = ix; qy[v] = iy; qz[v] = iz;
      let h = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & mask;
      while (true) {
        const cur = table[h];
        if (cur === -1) { table[h] = v; ids[v] = uniq++; break; }
        if (qx[cur] === ix && qy[cur] === iy && qz[cur] === iz) { ids[v] = ids[cur]; break; }
        h = (h + 1) & mask;
      }
    }
    const acc = new Float32Array(uniq * 3);
    for (let t = 0; t < idxLen; t += 3) {
      const ia = index ? index[t] : t, ib = index ? index[t + 1] : t + 1, ic = index ? index[t + 2] : t + 2;
      const ax = pArr[ia * 3], ay = pArr[ia * 3 + 1], az = pArr[ia * 3 + 2];
      const e1x = pArr[ib * 3] - ax, e1y = pArr[ib * 3 + 1] - ay, e1z = pArr[ib * 3 + 2] - az;
      const e2x = pArr[ic * 3] - ax, e2y = pArr[ic * 3 + 1] - ay, e2z = pArr[ic * 3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; // area-weighted face normal
      const oa = ids[ia] * 3, ob = ids[ib] * 3, oc = ids[ic] * 3;
      acc[oa] += nx; acc[oa + 1] += ny; acc[oa + 2] += nz;
      acc[ob] += nx; acc[ob + 1] += ny; acc[ob + 2] += nz;
      acc[oc] += nx; acc[oc + 1] += ny; acc[oc + 2] += nz;
    }
    for (let v = 0; v < count; v++) {
      const id3 = ids[v] * 3, x = acc[id3], y = acc[id3 + 1], z = acc[id3 + 2], l = Math.hypot(x, y, z) || 1;
      n[v * 3] = x / l; n[v * 3 + 1] = y / l; n[v * 3 + 2] = z / l;
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  }
  const lists = [[], ...pieces.map(() => [])];
  for (let t = 0; t < idxLen; t += 3) {
    const i0 = index ? index[t] : t, i1 = index ? index[t + 1] : t + 1, i2 = index ? index[t + 2] : t + 2;
    const a = owner[i0], b = owner[i1], c = owner[i2];
    let o = -1;
    if (a >= 0 && (a === b || a === c)) o = a; else if (b >= 0 && b === c) o = b;
    lists[o + 1].push(i0, i1, i2);
    // a triangle straddling a joint also goes to the neighbouring piece, so the two overlap there: when a head or
    // arm swings, the joint stays closed instead of opening into a jagged sawtooth gap
    if (a !== o && a >= 0) lists[a + 1].push(i0, i1, i2);
    if (b !== o && b >= 0 && b !== a) lists[b + 1].push(i0, i1, i2);
    if (c !== o && c >= 0 && c !== a && c !== b) lists[c + 1].push(i0, i1, i2);
  }
  const out = lists.map((l) => {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(l);
    g.computeBoundingSphere();
    return g;
  });
  splitCache.set(id, out);
  return out;
}

class Spring {
  constructor(n) { this.x = new Float32Array(n); this.v = new Float32Array(n); }
  step(target, k, zeta, dt) {
    const c = 2 * Math.sqrt(k) * zeta, sub = Math.max(1, Math.ceil(dt * 120)), h = dt / sub;
    for (let s = 0; s < sub; s++) for (let i = 0; i < this.x.length; i++) {
      this.v[i] += (k * (target[i] - this.x[i]) - c * this.v[i]) * h;
      this.x[i] += this.v[i] * h;
    }
  }
  kick(a, s = 1) { for (let i = 0; i < this.x.length; i++) this.v[i] += (a[i] || 0) * s; }
}

const innerMats = new Map();
export class Statue {
  constructor(id, src, scale) {
    this.id = id;
    this.fig = FIGS[id];
    this.height = this.fig.height;
    const parts = splitGeometry(id, src);
    this.mat = src.material.clone();
    this.mat.roughness = 0.78; this.mat.metalness = 0;
    this.mat.emissive = new THREE.Color(0, 0, 0);
    this.mat.emissiveMap = this.mat.map; // always bound so flashing/enraging never triggers a shader recompile
    this.mat.side = THREE.FrontSide; // the inside is drawn by the inner material below (both at once flickered)
    // where a piece is cut free (neck, arms) or a vessel's mouth is open (the Nazca jar, the bosses) you see into it:
    // make that read as fired clay, not a black hole or a see-through shell
    if (!innerMats.has(id)) { const m = src.material.clone(); m.side = THREE.BackSide; m.color = new THREE.Color(0.68, 0.54, 0.42); m.roughness = 0.95; m.metalness = 0; innerMats.set(id, m); }
    const inner = innerMats.get(id);
    const mk = (g) => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(g, this.mat);
      grp.add(outer);
      if (inner) {
        const back = new THREE.Mesh(g, inner);
        back.userData.noShadow = true; // outer mesh already casts the complete silhouette shadow
        grp.add(back);
      }
      return grp;
    };
    this.model = new THREE.Group();
    this.model.scale.setScalar(scale);
    this.model.add(mk(parts[0]));
    this.bodyPart = this.model.children[0];
    this.pieces = this.fig.pieces.map((p, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(...p.pivot);
      pivot.rotation.order = 'YXZ';
      const g = mk(parts[i + 1]);
      g.position.set(-p.pivot[0], -p.pivot[1], -p.pivot[2]);
      pivot.add(g);
      this.model.add(pivot);
      return { def: p, pivot, spr: new Spring(3), base: pivot.position.y };
    });
    this._P = this.pieces.map(() => new Float32Array(3));
    this.scale = scale;
    this.liftK = 0; // the tank's upper body lifting off (0..1)
    this.model.updateMatrixWorld(true);
    this.bb = new THREE.Box3().setFromObject(this.model); // world-unit extents at rest, for the roller
    this.body = new THREE.Group();
    this.body.rotation.order = 'YXZ';
    this.body.add(this.model);
    this.root = new THREE.Group();
    this.root.add(this.body);
    this.B = new Spring(6); // pitch, yaw, roll, lift, fwd, squash
    this.phase = Math.random() * 6;
    // each guardian carries itself a little differently
    this.lean = this.fig.quad || this.fig.crab ? Math.random() * 0.05 : this.fig.roller || this.fig.boss || this.fig.tank ? 0.02 : 0.12 + Math.random() * 0.12;
    this.tilt = (Math.random() - 0.5) * 0.35;
    this.limp = (Math.random() - 0.5) * 0.5;
    this.twitchT = 1 + Math.random() * 2;
  }

  // a hit: v is a local push (x left, y up, z forward)
  impulse(v, s = 1) {
    this.B.kick([v[2] * 2.2, v[0] * 0.8, -v[0] * 2.2, Math.max(0, v[1]) * 0.4, v[2] * 0.3, -v[1] * 0.6], s);
    for (const p of this.pieces) p.spr.kick([v[2] * 5 - v[1] * 2, v[0] * 2, -v[0] * 4], s);
  }

  // c: { time, speed, state: 'walk'|'attack'|'tear'|'rise'|'climb', t, atk (0..1), run }
  update(dt, c) {
    const fig = this.fig;
    let pitch = this.lean, yaw = 0, roll = this.tilt * 0.4, lift = 0, fwd = 0, sq = 0;
    const P = this._P, pieces = this.pieces, np = pieces.length;
    for (let i = 0; i < np; i++) { P[i][0] = 0; P[i][1] = 0; P[i][2] = 0; }
    let jitter = 0;
    const tm = c.time;

    // idle life: breathing, a lolling head, arms reaching forward
    sq += 0.02 * Math.sin(tm * 2.3 + this.phase);
    if (this.lookT === undefined) { this.lookT = 3 + Math.random() * 4; this.look = 0; }
    this.lookT -= dt;
    if (this.lookT < 0) { this.look = this.look ? 0 : (Math.random() < 0.5 ? 1 : -1) * Math.PI; this.lookT = this.look ? 1.2 + Math.random() : 3 + Math.random() * 5; }
    const lookNow = c.state === 'attack' ? 0 : this.look;
    this.liftK += ((c.lift || 0) - this.liftK) * (1 - Math.exp(-1.5 * dt));

    for (let i = 0; i < np; i++) {
      const a = P[i], d = pieces[i].def, role = d.role;
      if (role === 'head') { a[2] += this.tilt + Math.sin(tm * 0.7 + this.phase) * 0.12; a[0] += 0.15; }
      else if (role === 'arm') { a[0] += 0.9 + Math.sin(tm * 1.7 + d.side) * 0.12; a[2] += d.side * -0.1; }
      else if (role === 'club') { a[0] += -0.2; }
      else if (role === 'rattle') { a[0] += Math.sin(tm * 17) * 0.3 * (c.play || 0) + Math.sin(tm * 1.7) * 0.08; }
      else if (role === 'turn') { a[1] += lookNow + Math.sin(tm * 0.9 + this.phase) * 0.15; }
      else if (role === 'torso') { a[1] += Math.sin(tm * 1.3) * 0.25 * this.liftK; a[2] += Math.sin(tm * 2.1) * 0.12 * this.liftK; }
      else if (role === 'tail') { a[1] += Math.sin(tm * (c.speed > 2 ? 18 : 6)) * 0.45; }
      else if (role === 'jaw') { a[0] += Math.sin(tm * 3 + this.phase) * 0.06; a[2] += this.tilt * 0.5; }
      else if (role === 'claw') { a[2] += d.side * (0.15 + 0.12 * Math.sin(tm * 5 + d.side)); }
    }
    // the occasional twitch: something old waking up
    this.twitchT -= dt;
    if (this.twitchT < 0) {
      this.twitchT = 0.8 + Math.random() * 2.5;
      this.B.kick([(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, 0, 0, 0]);
      for (let i = 0; i < np; i++) if (pieces[i].def.role === 'head') pieces[i].spr.kick([(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10]);
    }

    if (c.play) { const b = tm * Math.PI / 0.64; yaw += 0.22 * Math.sin(b) * c.play; roll += 0.09 * Math.sin(b) * c.play; lift += 0.07 * Math.abs(Math.sin(b)) * c.play; } // a musician sways to its tune
    const k = clamp(c.speed / 2.2, 0, 1.6);
    if (c.state === 'walk' || c.state === 'climb') {
      this.phase += dt * c.speed * (fig.gait === 'scoot' ? 2.6 : fig.gait === 'trot' ? 1.5 : fig.gait === 'scuttle' ? 2.0 : 2.3);
      const ph = this.phase, s = Math.sin(ph);
      if (fig.gait === 'shamble') {
        roll += (0.14 * s + this.limp * Math.abs(s) * 0.3) * Math.min(k, 1); yaw += 0.12 * s * Math.min(k, 1);
        lift += Math.abs(Math.cos(ph)) * 0.06 * k; pitch += 0.1 * k + (c.run ? 0.25 : 0);
        for (let i = 0; i < np; i++) {
          const d = pieces[i].def;
          if (d.role === 'leg') P[i][0] += 0.5 * s * d.side * Math.min(k, 1.2);
          else if (d.role === 'arm') P[i][0] += (c.run ? 0.4 : 0.15) * Math.sin(ph + d.side) * k;
        }
      } else if (fig.gait === 'trot') {
        const g = Math.sin(2 * ph);
        pitch += 0.16 * g * Math.min(k, 1.2); lift += Math.abs(g) * 0.14 * Math.min(k, 1.3); roll += 0.05 * s;
        sq += -0.08 * Math.cos(2 * ph) * Math.min(k, 1);
        for (let i = 0; i < np; i++) if (pieces[i].def.role === 'jaw') P[i][0] += 0.2 * Math.sin(2 * ph + 1) * k;
      } else if (fig.gait === 'stomp') {
        const g = Math.sin(ph);
        roll += 0.1 * g * Math.min(k, 1.4); yaw += 0.06 * g; pitch += 0.06 * k;
        lift += Math.abs(Math.cos(ph)) * 0.1 * Math.min(k, 1.5); sq += 0.07 * Math.abs(g) * Math.min(k, 1);
      } else if (fig.gait === 'roll' || fig.gait === 'float') {
      } else if (fig.gait === 'scuttle') {
        const g = Math.sin(3 * ph);
        lift += Math.abs(g) * 0.08 * Math.min(k, 1.2); roll += 0.16 * g * Math.min(k, 1); yaw += 0.08 * s;
        for (let i = 0; i < np; i++) {
          const d = pieces[i].def;
          if (d.role === 'claw') { P[i][2] += d.side * 0.35 * Math.abs(g) * k; P[i][0] -= 0.25 * k; }
        }
      } else {
        lift += Math.abs(s) * 0.24 * Math.min(k, 1.3); pitch += 0.16 * k + (c.run ? 0.2 : 0);
        roll += 0.12 * s * Math.min(k, 1); yaw += 0.1 * s; sq += -0.12 * Math.cos(2 * ph) * Math.min(k, 1);
        for (let i = 0; i < np; i++) if (pieces[i].def.role === 'club') P[i][0] += -0.3 * Math.cos(2 * ph) * k;
      }
    }
    if (c.state === 'attack' || c.state === 'tear') {
      const a = c.atk;
      const w = smooth(0, 0.5, a) * (1 - smooth(0.55, 0.65, a));
      const h = smooth(0.55, 0.65, a) * (1 - smooth(0.8, 1, a));
      pitch += -0.3 * w + 0.55 * h; fwd += 0.25 * h; sq += 0.06 * w - 0.05 * h; yaw += 0.25 * w - 0.2 * h;
      for (let i = 0; i < np; i++) {
        const p = P[i], d = pieces[i].def, role = d.role;
        if (role === 'arm') p[0] += -1.3 * w + 1.0 * h;
        else if (role === 'club') p[0] += -1.2 * w + 1.7 * h;
        else if (role === 'head') p[0] += -0.3 * w + 0.4 * h;
        else if (role === 'jaw') p[0] += -0.55 * w + 0.7 * h;
        else if (role === 'claw') { p[2] += d.side * (0.8 * w - 0.5 * h); p[0] += -0.6 * w + 0.5 * h; }
        else if (role === 'torso') p[0] += -0.35 * w + 0.55 * h;
        else if (role === 'turn') p[0] += -0.2 * w + 0.3 * h;
      }
    }
    if (c.state === 'rise') {
      jitter = 0.05 * (1 - smooth(0.6, 1, c.t));
      pitch += 0.4 * (1 - c.t);
      for (let i = 0; i < np; i++) if (pieces[i].def.role === 'arm') P[i][0] += -1.4 + Math.sin(tm * 14 + pieces[i].def.side) * 0.4;
    }
    this.B.step([pitch, yaw, roll, lift, fwd, sq], 160, 0.38, dt);
    for (let i = 0; i < np; i++) pieces[i].spr.step(P[i], 200, 0.3, dt);

    const [bp, by, br, bl, bf, bs] = this.B.x;
    this.body.rotation.set(bp + (jitter ? (Math.random() - 0.5) * jitter : 0), by, br + (jitter ? (Math.random() - 0.5) * jitter : 0));
    const s = clamp(bs, -0.3, 0.35);
    this.body.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
    this.body.position.set(0, Math.max(-0.05, bl), bf);
    for (let i = 0; i < np; i++) {
      const p = pieces[i];
      p.pivot.rotation.set(p.spr.x[0], p.spr.x[1], p.spr.x[2]);
      if (p.def.role === 'torso' || p.def.follow) p.pivot.position.y = p.base + this.liftK * (0.045 + Math.sin(tm * 2) * 0.008);
    }
    // roller: tipped onto its side (c.tip 0..1), turning about its own long axis (c.spin)
    if (fig.roller) {
      const a = (c.tip || 0) * Math.PI / 2, hl = this.bb.max.y / 2, r = Math.max(this.bb.max.x, this.bb.max.z);
      this.model.rotation.y = c.spin || 0;
      this.body.rotation.z += a;
      this.body.position.x += hl * Math.sin(a);
      this.body.position.y += r * Math.sin(a) * 0.92;
    }
  }

  // break apart: returns the chunks (body + every piece) in world space, for the game to throw about
  shatter() {
    this.root.updateWorldMatrix(true, true);
    const out = [];
    const take = (grp) => {
      const w = new THREE.Group();
      grp.matrixWorld.decompose(w.position, w.quaternion, w.scale);
      const c = grp.children[0].geometry.boundingSphere.center;
      w.position.copy(grp.localToWorld(c.clone())); // spin about the piece's own middle
      for (const m of grp.children) { const mm = new THREE.Mesh(m.geometry, m.material); mm.position.copy(c).negate(); w.add(mm); }
      w.userData.r = grp.children[0].geometry.boundingSphere.radius * w.scale.x;
      out.push(w);
    };
    take(this.bodyPart);
    for (const p of this.pieces) take(p.pivot.children[0]);
    return out;
  }
}
