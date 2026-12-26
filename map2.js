// The map: A Night at the Museum. The Precolumbian Museum after closing: one gallery per culture, joined by a domed
// rotunda. Every gallery shows that culture's real pieces (scans on plinths under glass, framed photos on the walls),
// and when you open a gallery its pieces join the guardians that hunt you (M.roster).
//   1 Andean Highlands (start: the Marañón figures)  2 Jalisco (seated figures)  3 Colima (the dogs)
//   4 the Great Rotunda (the Shell Lord, the Two-Faced Shaman on its pedestal)  5 Moche (the Ai Apaec crabs)
//   6 Nazca (the rolling jar)  7 Maya (the three-part effigy)  8 the Chavín hall (a cast of the Lanzón: the upgrade)
// Galleries are closed by roll-up security shutters; the guardians break in through the storerooms' plank barricades.
// Every room has a challenge (M.rooms): its shutters stay locked from the inside until the player beats it.
// buildMap(scene, A) returns M.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, bumpTex, normalTex, softGlow, emissiveMat, speckle, noiseField, pixelTex, masonryTex, stoneTex, carveTex, quadGeo, flatGeo, arcGeo, flameTexs } from './map.js?v=72';

const V3 = THREE.Vector3;
export const CELL = 0.5, GX0 = -36, GZ0 = -30, GW = 144, GH = 120; // walk grid: x -36..36, z -30..30
const TAU = Math.PI * 2;
const GAL_H = 4.2, PASS_H = 3.0, HALL_H = 5.4, ROT_R = 10, ROT_WALL = 6.2;

let seed = 7654321;
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rr = (a, b) => a + rnd() * (b - a);

// ------------------------------------------------------------------ textures (all procedural surfaces; every picture is a museum photo)
const BIG = matchMedia('(pointer: coarse)').matches ? 512 : 1024; // texture size: phones keep the lighter one
// painted plaster, one pale sheet 4 m wide that every wall shares and tints with its own paint: slow clouds of wear,
// the sweep of the trowel, and a fine roller grain that holds up with your nose against the wall
let _plaster = null;
function plaster() {
  if (_plaster) return _plaster;
  const N = BIG, big = noiseField(N, 4, 5, 3), mid = noiseField(N, 16, 4, 5), fine = noiseField(N, N / 4, 2, 9, 0.8), tw = noiseField(N, 8, 3, 11);
  const map = pixelTex(N, (i) => { const v = 0.86 + (big[i] - 0.5) * 0.3 + (mid[i] - 0.5) * 0.1 + (fine[i] - 0.5) * 0.09; return 255 * Math.max(0, Math.min(1, v)); });
  const bump = pixelTex(N, (i) => 255 * Math.max(0, Math.min(1, 0.5 + (fine[i] - 0.5) * 0.42 + (tw[i] - 0.5) * 0.7 + (mid[i] - 0.5) * 0.25)), false);
  return (_plaster = { map, normal: normalTex(bump, 0.75) });
}
const plasterMat = (color, ru, rv, extra = {}) => {
  const p = plaster(), map = p.map.clone(), normalMap = p.normal.clone(); map.repeat.set(ru, rv); normalMap.repeat.set(ru, rv); // clones share one upload
  return new THREE.MeshStandardMaterial({ map, normalMap, color: new THREE.Color(color).multiplyScalar(1.3), roughness: 0.82, side: THREE.DoubleSide, ...extra });
};
// polished stone tiles, 60 cm (the sheet is 3 m): each cut from a different spot of the same veined stone
function tileTex() {
  const N = BIG, n = 5, cloud = noiseField(N, 6, 5, 21), warp = noiseField(N, 5, 4, 23), fine = noiseField(N, N / 4, 2, 27, 0.7), smear = noiseField(N, 10, 4, 29);
  const g0 = N / n * 0.007, tone = [], off = []; for (let k = 0; k < n * n; k++) { const h = Math.sin(k * 91.7 + 3) * 43758.5; const f = h - Math.floor(h); tone.push(0.86 + f * 0.28); off.push([Math.floor(f * 7919) % N, Math.floor(f * 104729) % N]); }
  const at = (i, x, y) => {
    const tx = Math.floor(x * n / N), ty = Math.floor(y * n / N), u = x * n / N - tx, v = y * n / N - ty, e = Math.min(u, v, 1 - u, 1 - v) * N / n; // pixels from the joint
    const k = ty * n + tx, j = ((y + off[k][1]) % N) * N + (x + off[k][0]) % N;
    return [e, k, j];
  };
  const map = pixelTex(N, (i, x, y) => {
    const [e, k, j] = at(i, x, y); if (e < g0) return [15, 13, 11];
    const vein = Math.pow(1 - Math.min(1, Math.abs(warp[j] + (cloud[j] - 0.5) * 0.9 - 0.5) * 9), 2) * Math.max(0, smear[j] * 2 - 0.9);
    let L = (58 + (cloud[j] - 0.5) * 34 + (fine[i] - 0.5) * 12) * tone[k] + vein * 13; if (e < g0 * 2.2) L *= 0.8;
    return [L * 1.06, L * 0.99, L * 0.9];
  });
  const rough = pixelTex(N, (i, x, y) => { const [e, , j] = at(i, x, y); return e < g0 ? 255 : 118 + (smear[i] - 0.5) * 120 + (cloud[j] - 0.5) * 50; }, false);
  const bump = pixelTex(N, (i, x, y) => { const [e] = at(i, x, y); return e < g0 ? 90 : e < g0 * 2.5 ? 90 + 130 * (e / g0 - 1) / 1.5 : 220; }, false);
  return { map, rough, bump };
}
// pale veined marble (the rotunda's floor, plinth tops): 512 px = one slab sheet with its joints
let _marble = null;
function marbleTex() {
  const N = BIG, sheet = (_marble ||= (() => {
    const cloud = noiseField(N, 4, 6, 41), warp = noiseField(N, 3, 5, 43), w2 = noiseField(N, 6, 5, 47), fine = noiseField(N, N / 4, 2, 49, 0.7);
    return pixelTex(N, (i, x, y) => {
      const v1 = Math.pow(1 - Math.min(1, Math.abs(warp[i] - 0.5) * 11), 4), v2 = Math.pow(1 - Math.min(1, Math.abs(w2[i] - 0.52) * 22), 3);
      let L = 184 + (cloud[i] - 0.5) * 66 + (fine[i] - 0.5) * 10 - v1 * 58 - v2 * 34;
      const q = N / 4, e = Math.min(x % q, q - x % q, y % q, q - y % q); if (e < N / 420) L *= 0.55;
      return [L, L * 0.955, L * 0.885];
    });
  })());
  return sheet.clone();
}
function shutterTex() { // a roll-up steel shutter: horizontal slats
  return canvasTex(64, 256, (g, w, h) => {
    for (let y = 0; y < h; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#7a7e84'); gr.addColorStop(0.5, '#a3a8ae'); gr.addColorStop(0.85, '#5a5e64'); gr.addColorStop(1, '#2a2c30'); g.fillStyle = gr; g.fillRect(0, y, w, 16); }
    speckle(g, 0, 0, w, h, 300, 0.12);
  }, [1, 1]);
}
function woodTex() { // rough crate planks
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#7a5a38'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(${rr(40, 80)},${rr(25, 50)},10,${rr(0.15, 0.4)})`; g.lineWidth = rr(0.5, 2); const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rr(-4, 4), w * 0.7, y + rr(-4, 4), w, y + rr(-3, 3)); g.stroke(); }
    speckle(g, 0, 0, w, h, 300, 0.15);
    g.fillStyle = '#222'; for (const x of [10, w - 12]) { g.beginPath(); g.arc(x, h / 2, 2.5, 0, TAU); g.fill(); }
  }, [1, 1]);
}
function cofferTex() { // the dome's coffers
  return canvasTex(256, 256, (g, W) => {
    g.fillStyle = '#9c958a'; g.fillRect(0, 0, W, W);
    for (const [i, c] of [[0, '#6e685f'], [18, '#857e73'], [34, '#5c564e']]) { g.fillStyle = c; g.fillRect(24 + i, 24 + i, W - 48 - 2 * i, W - 48 - 2 * i); }
    speckle(g, 0, 0, W, W, 1500, 0.06);
  });
}
// a sign over a doorway: gold letters on a dark plaque (lettering, not a picture)
function signTex(text, sub) {
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#14100d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#e2c486'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 64px Georgia, serif'; g.fillText(text, w / 2, sub ? 78 : h / 2);
    if (sub) { g.fillStyle = '#a8957a'; g.font = 'italic 34px Georgia, serif'; g.fillText(sub, w / 2, 140); }
  }, [1, 1]);
}

const uvScale = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; }; // so a picture keeps its proportions on a long face

// ------------------------------------------------------------------ build
export function buildMap(scene, A) {
  const M = {
    grid: new Uint8Array(GW * GH), // 0 solid, 1..9 zone, 10+ door
    windows: [], rises: [], doors: [], wallbuys: [], flames: [], offerings: [], lights: [], beams: [],
    start: { x: -27, z: 0, yaw: -Math.PI / 2 },
  };
  const vis = new Float32Array(GW * GH); // 0 solid, -1 open (the rotunda: built by hand), h = room ceiling height
  const sty = new Uint8Array(GW * GH);   // which room's paint a cell's walls get
  const sky = new Uint8Array(GW * GH);   // skylight cells: no ceiling, a light well instead
  const ci = (x) => Math.floor((x - GX0) / CELL), cj = (z) => Math.floor((z - GZ0) / CELL);
  M.ci = ci; M.cj = cj;
  const paint = (arr, x0, z0, x1, z1, v) => { for (let j = cj(z0); j < cj(z1); j++) for (let i = ci(x0); i < ci(x1); i++) arr[j * GW + i] = v; };
  const paintCircle = (arr, cx, cz, r, v) => { for (let j = cj(cz - r) - 1; j <= cj(cz + r) + 1; j++) for (let i = ci(cx - r) - 1; i <= ci(cx + r) + 1; i++) { if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL; if (Math.hypot(x - cx, z - cz) < r) arr[j * GW + i] = v; } };
  const add = (o) => { scene.add(o); return o; };
  const mesh = (geo, mat, cast = false, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return add(m); };
  const block = (x0, z0, x1, z1) => paint(M.grid, x0, z0, x1, z1, 0);

  // ---- room paint (index = style)
  const STYLES = [
    null,
    { wall: '#33404f' }, // 1 Andean highlands: slate
    { wall: '#6a3424' }, // 2 Jalisco: terracotta
    { wall: '#7a5222' }, // 3 Colima: ochre
    { wall: '#b0a690' }, // 4 rotunda: pale plaster
    { wall: '#5e1714' }, // 5 Moche: deep red
    { wall: '#6f5232' }, // 6 Nazca: desert sand
    { wall: '#1d4236' }, // 7 Maya: jade green
    { stone: true },     // 8 Chavín: cut stone, like the temple
    { wall: '#3a3a38' }, // 9 storerooms: bare concrete
    { wall: '#4a443e' }, // 10 passages
    { wall: '#66476e' }, // 11 Hall of Empires: the purple of Wari cloth
  ];
  const wallMats = STYLES.map((s) => {
    if (!s) return null;
    if (!s.stone) return plasterMat(s.wall, 0.5, 0.5);
    const tex = masonryTex(220, 5, 34, '#121314');
    return new THREE.MeshStandardMaterial({
      map: tex,
      normalMap: normalTex(bumpTex(tex, 'grayscale(1) contrast(1.9)'), 1.3),
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
  });
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 0.5 });
  const tTex = tileTex();
  const floorMat = new THREE.MeshStandardMaterial({
    map: tTex.map, normalMap: normalTex(tTex.bump, 0.7), roughnessMap: tTex.rough, roughness: 0.55, metalness: 0.05,
  });
  const ceilMat = plasterMat('#6e6a64', 0.5, 0.5, { roughness: 1 });
  const mTex = marbleTex();
  const capMat = new THREE.MeshStandardMaterial({
    map: mTex,
    bumpMap: bumpTex(mTex, 'grayscale(1) contrast(1.4)'),
    bumpScale: 0.006,
    roughnessMap: bumpTex(mTex, 'grayscale(1) contrast(1.3)', true),
    roughness: 0.35,
  }); // marble: plinth tops, the Shell Lord's dais
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#d9d3c7', roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.65 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b48a46', roughness: 0.3, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#b8d4e0', transparent: true, opacity: 0.11, roughness: 0.15, metalness: 0.25, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide });
  const glassEdge = new THREE.LineBasicMaterial({ color: '#2a2620' });

  // ---- rooms, passages and storerooms
  const room = (x0, z0, x1, z1, h, zone, style) => { paint(vis, x0, z0, x1, z1, h); paint(sty, x0, z0, x1, z1, style ?? zone ?? 10); if (zone != null) paint(M.grid, x0, z0, x1, z1, zone); };
  const R = { // the galleries: [x0, z0, x1, z1]
    1: [-30, -6, -14, 6], 2: [-30, -24, -14, -10], 3: [-12, -26, 4, -12], 5: [6, -26, 24, -12],
    6: [-12, 12, 4, 26], 7: [6, 12, 24, 26], 8: [14, -6, 32, 6], 9: [-30, 10, -14, 26],
  };
  M.rects = { ...R, 4: [-10, -10, 10, 10] }; // the ground each room covers (game.js skips the rooms a phone can't see)
  for (const [z, r] of Object.entries(R)) room(...r, +z === 8 ? HALL_H : GAL_H, +z, +z === 9 ? 11 : +z); // (paint 9 is the storerooms')
  // a passage between two galleries, a shutter (door id) in its middle: [x0, z0, x1, z1] along x or z
  const passage = (x0, z0, x1, z1, id, zA, zB, alongX) => {
    room(x0, z0, x1, z1, PASS_H, zA, 10);
    if (alongX) { const m = (x0 + x1) / 2; paint(M.grid, m - 0.5, z0, m + 0.5, z1, id); paint(M.grid, m + 0.5, z0, x1, z1, zB); }
    else { const m = (z0 + z1) / 2; paint(M.grid, x0, m - 0.5, x1, m + 0.5, id); paint(M.grid, x0, m + 0.5, x1, z1, zB); }
  };
  passage(-14, -1.5, -9.6, 1.5, 10, 1, 4, true);    // highlands → rotunda
  passage(-23.5, -10, -20.5, -6, 11, 2, 1, false);  // jalisco ↔ highlands
  passage(-14, -19.5, -12, -16.5, 12, 2, 3, true);  // jalisco → colima
  passage(-1.5, -12, 1.5, -9.6, 13, 3, 4, false);   // colima ↔ rotunda
  passage(-1.5, 9.6, 1.5, 12, 14, 4, 6, false);     // rotunda → nazca
  passage(9.6, -1.5, 14, 1.5, 15, 4, 8, true);      // rotunda → chavín
  passage(4, -20.5, 6, -17.5, 16, 3, 5, true);      // colima → moche
  passage(4, 17.5, 6, 20.5, 17, 6, 7, true);        // nazca → maya
  passage(19, -12, 22, -6, 18, 5, 8, false);        // moche ↔ chavín
  passage(19, 6, 22, 12, 19, 8, 7, false);          // chavín ↔ maya
  passage(-23.5, 6, -20.5, 10, 20, 1, 9, false);    // highlands ↔ hall of empires
  passage(-14, 17.5, -12, 20.5, 21, 9, 6, true);    // hall of empires ↔ nazca
  // the passages' shutter strips sit on the far side of their middles for the rotunda doors: fix which side is which zone
  paint(M.grid, -14, -1.5, -12.3, 1.5, 1); paint(M.grid, -11.3, -1.5, -9.6, 1.5, 4);
  paint(M.grid, -1.5, -12, 1.5, -11.3, 3); paint(M.grid, -1.5, -10.3, 1.5, -9.6, 4);
  paint(M.grid, -1.5, 9.6, 1.5, 10.3, 4); paint(M.grid, -1.5, 11.3, 1.5, 12, 6);
  paint(M.grid, 9.6, -1.5, 10.3, 1.5, 4); paint(M.grid, 11.3, -1.5, 14, 1.5, 8);
  // storerooms behind plank barricades: [wall x, wall z, outward nx, nz, zone]
  const STORES = [
    [-30, -3, -1, 0, 1], [-30, 3, -1, 0, 1], [-14, -4, 1, 0, 1],
    [-30, -17, -1, 0, 2], [-22, -24, 0, -1, 2],
    [-8, -26, 0, -1, 3], [0, -26, 0, -1, 3],
    [10, -26, 0, -1, 5], [18, -26, 0, -1, 5], [24, -19, 1, 0, 5],
    [-8, 26, 0, 1, 6], [0, 26, 0, 1, 6], [-10, 12, 0, -1, 6],
    [10, 26, 0, 1, 7], [18, 26, 0, 1, 7], [24, 19, 1, 0, 7],
    [28, -6, 0, -1, 8], [28, 6, 0, 1, 8],
    [-30, 18, -1, 0, 9], [-26, 26, 0, 1, 9], [-18, 26, 0, 1, 9],
  ];
  const rect = (x, z, nx, nz, a0, a1, w) => { // a rectangle reaching a0..a1 out from a wall point, w wide along it
    const tx = Math.abs(nz), tz = Math.abs(nx);
    const xs = [x + nx * a0 - tx * w / 2, x + nx * a1 + tx * w / 2], zs = [z + nz * a0 - tz * w / 2, z + nz * a1 + tz * w / 2];
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  };
  for (const [x, z, nx, nz] of STORES) { room(...rect(x, z, nx, nz, 0.5, 3.5, 3), 2.4, null, 9); room(...rect(x, z, nx, nz, 0, 0.5, 1), 2.0, null, 9); }
  // the rotunda: open in the visual grid (its walls and dome are built by hand), zone 4 to walk
  paintCircle(vis, 0, 0, ROT_R, -1);
  paintCircle(M.grid, 0, 0, ROT_R - 0.2, 4);
  // skylights: [x0, z0, x1, z1]
  const SKY = [[-26, -1, -18, 1], [-26, -18, -18, -16], [-8, -20, 0, -18], [10, -16, 20, -14], [-8, 14, 0, 16], [10, 19.5, 20, 21], [17, -1, 27, 1], [-26, 17, -18, 19]];
  for (const s of SKY) paint(sky, ...s, 1);
  // Only objects inside the Rotunda or under a skylight shaft ever receive direct moonL rays
  const inMoon = (x, z, r = 2) => Math.hypot(x, z) < 11.5 || SKY.some(([x0, z0, x1, z1]) => x >= x0 - 4 - r && x <= x1 + 4 + r && z >= z0 - 4 - r && z <= z1 + 4 + r);
  M.inMoon = inMoon;
  M.visAt = (x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : vis[j * GW + i]; };

  // ---- walls (with a dark skirting board), floors and ceilings from the visual grid
  const V = (i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 0 : vis[j * GW + i]);
  const S = (i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 10 : sty[j * GW + i] || 10);
  const runs = new Map();
  const emit = (r) => {
    const u0 = Math.abs(r.ax - r.bx) > 1e-6 ? r.ax : r.az;
    const mx = (r.ax + r.bx) * 0.5, mz = (r.az + r.bz) * 0.5;
    mesh(quadGeo(r.ax, r.az, r.bx, r.bz, r.y0, r.y1, 2, 2, u0), r.mat, r.y1 - r.y0 > 0.3 && inMoon(mx, mz, 6), true);
  };
  const push = (key, mat, ax, az, bx, bz, y0, y1) => {
    const k = key + '|' + y0 + '|' + y1 + '|' + mat.uuid, r = runs.get(k);
    if (r && Math.abs(r.bx - ax) < 1e-6 && Math.abs(r.bz - az) < 1e-6) { r.bx = bx; r.bz = bz; return; }
    if (r) emit(r);
    runs.set(k, { mat, ax, az, bx, bz, y0, y1 });
  };
  for (let j = 0; j <= GH; j++) for (let i = 0; i < GW; i++) {
    const a = V(i, j - 1), b = V(i, j), x0 = GX0 + i * CELL, z = GZ0 + j * CELL;
    for (const [h, n, own] of [[a, b, j - 1], [b, a, j]]) {
      if (h <= 0 || n < 0) continue;
      const y0 = n === 0 ? 0 : n; if (h <= y0) continue;
      const side = own === j - 1 ? 's' : 'n', st = S(i, own), off = side === 's' ? -0.012 : 0.012;
      push('h' + z + side, wallMats[st], x0, z, x0 + CELL, z, y0, h);
      if (y0 === 0 && st !== 9) push('k' + z + side, skirtMat, x0, z + off, x0 + CELL, z + off, 0, 0.14);
    }
  }
  for (const r of runs.values()) emit(r); runs.clear();
  for (let i = 0; i <= GW; i++) for (let j = 0; j < GH; j++) {
    const a = V(i - 1, j), b = V(i, j), x = GX0 + i * CELL, z0 = GZ0 + j * CELL;
    for (const [h, n, own] of [[a, b, i - 1], [b, a, i]]) {
      if (h <= 0 || n < 0) continue;
      const y0 = n === 0 ? 0 : n; if (h <= y0) continue;
      const side = own === i - 1 ? 'e' : 'w', st = S(own, j), off = side === 'e' ? -0.012 : 0.012;
      push('v' + x + side, wallMats[st], x, z0, x, z0 + CELL, y0, h);
      if (y0 === 0 && st !== 9) push('q' + x + side, skirtMat, x + off, z0, x + off, z0 + CELL, 0, 0.14);
    }
  }
  for (const r of runs.values()) emit(r);
  const lidAt = (i, j) => { // 0 = open to the sky
    if (sky[j * GW + i] || V(i, j) < 0) return 0;
    let h = V(i, j); if (!h) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) h = Math.max(h, V(i + a, j + b));
    return (h > GAL_H ? h : GAL_H) + 0.25;
  };
  // a lid over the ceilings, seen only by the moon: they are one sheet thick, and its light crept in along the tops of the walls
  {
    const lids = [];
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW;) {
      const y = lidAt(i, j); let k = i + 1; while (k < GW && lidAt(k, j) === y) k++;
      if (y) lids.push(flatGeo(GX0 + i * CELL, GZ0 + j * CELL, GX0 + k * CELL, GZ0 + (j + 1) * CELL, y, 2));
      i = k;
    }
    const lid = mesh(mergeGeometries(lids), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), true, false); lid.name = 'lid';
    lids.forEach((g) => g.dispose());
  }
  const storeFloor = new THREE.MeshStandardMaterial({ color: '#2a2824', roughness: 1 });
  for (let j = 0; j < GH; j++) {
    let i = 0;
    while (i < GW) {
      const h = V(i, j); if (h <= 0) { i++; continue; }
      const s = S(i, j), sk = sky[j * GW + i];
      let k = i; while (k < GW && V(k, j) === h && (S(k, j) === 9) === (s === 9) && sky[j * GW + k] === sk) k++;
      const x0 = GX0 + i * CELL, x1 = GX0 + k * CELL, z0 = GZ0 + j * CELL, z1 = z0 + CELL;
      mesh(flatGeo(x0, z0, x1, z1, 0, 3), s === 9 ? storeFloor : floorMat);
      if (!sk) mesh(flatGeo(x0, z0, x1, z1, h, 2, true), ceilMat, true, true);
      i = k;
    }
  }
  // light wells over the skylights, glass on top; moonlight falls through onto the floor
  const wellMat = new THREE.MeshStandardMaterial({ color: '#3a3c44', roughness: 1, side: THREE.DoubleSide });
  const skyGlass = new THREE.MeshBasicMaterial({ color: '#1c2a48', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: '#8fa6d8', transparent: true, opacity: 0.02, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  // the plain shafts (LOW graphics and weaker computers) thin out toward the floor instead of standing there like glass
  beamMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vTop;\nvoid main() {').replace('#include <fog_vertex>', 'vTop = clamp(position.y < 0.51 && position.y > -0.51 && length(position.xz) < 2.1 ? position.y + 0.5 : position.y / 4.6, 0.0, 1.0);\n#include <fog_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vTop;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= vTop * vTop * 1.3;\n#include <opaque_fragment>');
  };
  const MOON = new V3(-0.3, 1, 0.22).normalize(); // toward the moon
  for (const [x0, z0, x1, z1] of SKY) {
    const h = M.visAt((x0 + x1) / 2, (z0 + z1) / 2), top = h + 1.3;
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) mesh(quadGeo(ax, az, bx, bz, h, top, 2, 2), wellMat, true, true);
    mesh(flatGeo(x0, z0, x1, z1, top, 2, true), skyGlass, false, false);
    for (let x = x0 + 1; x < x1; x += 1) { const m = mesh(new THREE.BoxGeometry(0.06, 0.08, z1 - z0), darkMat, true, false); m.position.set(x, top - 0.05, (z0 + z1) / 2); }
    // the shaft of moonlight: a slanted prism from the glass down to the floor
    const dx = -MOON.x / MOON.y * h, dz = -MOON.z / MOON.y * h;
    const p = [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [x0 + dx, 0.02, z0 + dz], [x1 + dx, 0.02, z0 + dz], [x1 + dx, 0.02, z1 + dz], [x0 + dx, 0.02, z1 + dz]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
    g.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
    const b = mesh(g, beamMat, false, false); b.renderOrder = 2; M.beams.push(b);
  }

  // ---- lights. Display spots and night lights are virtual (game.js gives the nearest a real light each frame)
  function vlight(color, intensity, distance, decay) { const l = { isVLight: true, color: new THREE.Color(color), intensity, distance, decay, position: new V3() }; M.lights.push(l); return l; }
  const canMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.5, metalness: 0.6 });
  const lensMat = new THREE.MeshBasicMaterial({ color: '#fff2d8' });
  const spot = (x, z, ceil, intensity = 8, color = '#ffe7c4', dist = 8) => { // a ceiling spot over a piece
    const c = mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 10), canMat); c.position.set(x, ceil - 0.11, z);
    const l = mesh(new THREE.CircleGeometry(0.07, 10).rotateX(Math.PI / 2), lensMat, false, false); l.position.set(x, ceil - 0.225, z);
    const v = vlight(color, intensity, dist, 1.7); v.position.set(x, ceil - 1.5, z); return v;
  };
  // cold night lights in every gallery, so the rooms read when no piece is near
  for (const [z, [x0, z0, x1, z1]] of Object.entries(R)) {
    const h = +z === 8 ? HALL_H : GAL_H;
    for (const fx of [0.25, 0.75]) { const v = vlight('#a8b6e0', 8, 15, 1.5); v.position.set(x0 + (x1 - x0) * fx, h - 0.8, (z0 + z1) / 2 + (z1 - z0) * 0.22 * (fx < 0.5 ? -1 : 1)); }
  }

  // ---- the pieces: scans on plinths under glass, lit from above, each with its label
  const glow = (o, color, k, cast = false) => o.traverse((c) => { if (c.isMesh) { c.material = emissiveMat(c.material, color, k); c.castShadow = cast; } });
  const vitrine = (ids, x, z, { w = 1.0, d = 0.8, ph = 0.95, size = 0.55, ry = 0, ceil = GAL_H, glass = true, lit = true } = {}) => {
    const cast = inMoon(x, z, Math.max(w, d));
    const pl = mesh(new THREE.BoxGeometry(w, ph, d), plinthMat, cast, true); pl.position.set(x, ph / 2, z); pl.rotation.y = ry;
    const top = mesh(new THREE.BoxGeometry(w + 0.04, 0.03, d + 0.04), capMat, false, true); top.position.set(x, ph + 0.015, z); top.rotation.y = ry;
    const ax = Math.cos(ry), az = -Math.sin(ry); // along the plinth's width
    let maxH = 0;
    ids.forEach((id, k) => {
      const tpl = A.models[id]; if (!tpl) return;
      const o = tpl.clone(true), sz = A.meta.models[id].size, s = size / Math.max(sz[1], sz[0] * 0.8, sz[2] * 0.8);
      o.scale.setScalar(s); glow(o, '#ffd8a8', 0.16, cast);
      const t = ids.length > 1 ? (k / (ids.length - 1) - 0.5) * (w - size * 0.9) : 0;
      o.position.set(x + ax * t, ph + 0.03, z + az * t); o.rotation.y = ry + rr(-0.25, 0.25);
      add(o); maxH = Math.max(maxH, sz[1] * s);
      M.offerings.push({ id, pos: new V3(x + ax * t, 0, z + az * t), look: new V3(x + ax * t, ph + sz[1] * s * 0.5, z + az * t), meta: A.meta.models[id] });
    });
    if (glass) {
      const gh = maxH + 0.18, g = new THREE.BoxGeometry(w, gh, d);
      const c = mesh(g, glassMat, false, false); c.position.set(x, ph + 0.036 + gh / 2, z); c.rotation.y = ry; c.renderOrder = 3;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), glassEdge); e.position.copy(c.position); e.rotation.y = ry; add(e);
    }
    if (lit) spot(x, z, ceil, 9);
    const hw = Math.abs(ax) * w / 2 + Math.abs(az) * d / 2 + 0.15, hd = Math.abs(az) * w / 2 + Math.abs(ax) * d / 2 + 0.15;
    block(x - hw, z - hd, x + hw, z + hd);
  };
  // framed photos of the collection, each with a brass picture light
  const frameMat = new THREE.MeshStandardMaterial({ color: '#16120e', roughness: 0.5 });
  const printAt = (id, x, z, nx, nz, h = 1.0, y = 1.55) => {
    const t = A.img[id], meta = A.meta.images[id]; if (!t) return;
    const ar = t.image.width / t.image.height; let w = h * ar; if (w > 1.7 * h) { w = 1.7 * h; h = w / ar; }
    const g = new THREE.Group();
    const mat = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.03), new THREE.MeshStandardMaterial({ color: '#e8e2d6', roughness: 0.9 })); mat.position.z = 0.03; g.add(mat);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, h + 0.44, 0.04), frameMat); fr.position.z = 0.02; g.add(fr);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.32 }));
    pic.position.z = 0.047; g.add(pic);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, Math.min(w, 0.8), 8).rotateZ(Math.PI / 2), brassMat); bar.position.set(0, h / 2 + 0.3, 0.2); g.add(bar);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.2), brassMat); arm.position.set(0, h / 2 + 0.3, 0.1); g.add(arm);
    g.position.set(x + nx * 0.01, y, z + nz * 0.01); g.rotation.y = Math.atan2(nx, nz); add(g);
    M.offerings.push({ id, pos: new V3(x + nx * 1.5, 0, z + nz * 1.5), look: new V3(x, y, z), meta });
  };
  // a tall exhibition banner: the culture's name over one of its pieces (the photo is the museum's)
  const bannerAt = (id, title, sub, color, x, z, nx, nz) => {
    const im = A.img[id]?.image; if (!im) return;
    const tex = canvasTex(256, 768, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      const s = Math.max(w / im.width, 520 / im.height), dw = im.width * s, dh = im.height * s;
      g.save(); g.beginPath(); g.rect(0, 40, w, 520); g.clip(); g.drawImage(im, (w - dw) / 2, 40 + (520 - dh) / 2, dw, dh); g.restore();
      g.fillStyle = '#f2e6cc'; g.textAlign = 'center'; g.font = '700 40px Georgia, serif'; g.fillText(title, w / 2, 630);
      g.fillStyle = 'rgba(242,230,204,.75)'; g.font = 'italic 22px Georgia, serif'; g.fillText(sub, w / 2, 675);
    }, [1, 1]);
    const b = mesh(new THREE.PlaneGeometry(1.1, 3.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.14, side: THREE.DoubleSide }));
    b.position.set(x + nx * 0.06, 2.3, z + nz * 0.06); b.rotation.y = Math.atan2(nx, nz);
    const rod = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 8).rotateZ(Math.PI / 2), brassMat); rod.position.set(x + nx * 0.07, 3.97, z + nz * 0.07); rod.rotation.y = Math.atan2(nx, nz);
  };
  const signAt = (text, sub, x, z, nx, nz, y = 3.55) => {
    const s = mesh(new THREE.PlaneGeometry(2.6, 0.49), new THREE.MeshStandardMaterial({ map: signTex(text, sub), roughness: 0.6, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 }));
    s.material.emissiveMap = s.material.map; s.material.emissiveIntensity = 0.25;
    s.position.set(x + nx * 0.03, y, z + nz * 0.03); s.rotation.y = Math.atan2(nx, nz);
  };
  const bench = (x, z, alongX) => {
    const w = alongX ? 2.2 : 0.6, d = alongX ? 0.6 : 2.2, cast = inMoon(x, z, 1.5);
    const top = mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.55 }), cast, true); top.position.set(x, 0.45, z);
    for (const s of [-1, 1]) { const leg = mesh(new THREE.BoxGeometry(alongX ? 0.08 : 0.5, 0.4, alongX ? 0.5 : 0.08), canMat, cast, true); leg.position.set(x + (alongX ? s * 0.9 : 0), 0.2, z + (alongX ? 0 : s * 0.9)); }
    block(x - w / 2 - 0.1, z - d / 2 - 0.1, x + w / 2 + 0.1, z + d / 2 + 0.1);
  };
  const rises = (zone, pts) => { for (const [x, z] of pts) M.rises.push({ zone, pos: new V3(x, 0, z) }); };

  // ---- the collection on display: the museum's own object photos, cut out of their backdrops (tools/make_objects.py),
  // given rounded depth from their outlines, so they stand in the cases as solid pieces. One merged mesh per gallery.
  const atlasPix = {};
  const pix = (room) => {
    if (atlasPix[room]) return atlasPix[room];
    const im = A.atlas?.[room]?.image; if (!im) return null;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    return (atlasPix[room] = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
  };
  const geoCache = {};
  const inflate = (id, N = 44, depthK = 1) => {
    const key = `${id}|${N}|${depthK}`; if (geoCache[key]) return geoCache[key];
    const o = A.meta.objects[id], P = pix(o.room);
    const [u0, v0, u1, v1] = o.rect, ar = o.ar;
    const nx = ar >= 1 ? N : Math.max(4, Math.round(N * ar)), ny = ar >= 1 ? Math.max(4, Math.round(N / ar)) : N;
    const W = nx + 1, H = ny + 1;
    // a grid point is inside the object where the cut-out is opaque (a few samples round it, so thin parts survive)
    const alphaAt = (fx, fy) => {
      let m = 0;
      for (const [ox, oy] of [[0, 0], [-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]) {
        const x = Math.min(P.w - 1, Math.max(0, Math.round((u0 + ((fx + ox) / nx) * (u1 - u0)) * P.w - 0.5)));
        const y = Math.min(P.h - 1, Math.max(0, Math.round((v0 + ((fy + oy) / ny) * (v1 - v0)) * P.h - 0.5)));
        m = Math.max(m, P.data[(y * P.w + x) * 4 + 3]);
      }
      return m;
    };
    const sharp = (fx, fy) => P.data[(Math.min(P.h - 1, Math.max(0, Math.round((v0 + (fy / ny) * (v1 - v0)) * P.h - 0.5))) * P.w + Math.min(P.w - 1, Math.max(0, Math.round((u0 + (fx / nx) * (u1 - u0)) * P.w - 0.5)))) * 4 + 3];
    const inside = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) inside[j * W + i] = alphaAt(i, j) > 128 ? 1 : 0;
    // distance to the outline (two-pass chamfer), then a rounded profile: round bodies get depth equal to their width,
    // thin parts (handles, spouts, limbs) stay thin
    const BIG = 1e6, d = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) d[k] = inside[k] ? BIG : 0;
    const R2 = Math.SQRT2;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (!d[k]) continue; let v = d[k]; if (i > 0) v = Math.min(v, d[k - 1] + 1); else v = Math.min(v, 1); if (j > 0) { v = Math.min(v, d[k - W] + 1); if (i > 0) v = Math.min(v, d[k - W - 1] + R2); if (i < W - 1) v = Math.min(v, d[k - W + 1] + R2); } else v = Math.min(v, 1); d[k] = v; }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (!d[k]) continue; let v = d[k]; if (i < W - 1) v = Math.min(v, d[k + 1] + 1); else v = Math.min(v, 1); if (j < H - 1) { v = Math.min(v, d[k + W] + 1); if (i < W - 1) v = Math.min(v, d[k + W + 1] + R2); if (i > 0) v = Math.min(v, d[k + W - 1] + R2); } else v = Math.min(v, 1); d[k] = v; }
    // round cross-sections: most pieces are vessels and figures, as deep as they are wide. Each horizontal run of the
    // outline becomes a circle (so a pot is round, not a pillow); the vertical run caps it (handles, stirrups, rims stay
    // slim); a little of the outline distance keeps the rim soft where runs jump from row to row
    const hr = new Float32Array(W * H), hc = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; ) {
      if (!inside[j * W + i]) { i++; continue; }
      let e = i; while (e + 1 < W && inside[j * W + e + 1]) e++;
      const r = (e - i) / 2 + 0.5, c = (i + e) / 2;
      for (let a = i; a <= e; a++) hr[j * W + a] = Math.sqrt(Math.max(0, r * r - (a - c) * (a - c)));
      i = e + 1;
    }
    for (let i = 0; i < W; i++) for (let j = 0; j < H; ) {
      if (!inside[j * W + i]) { j++; continue; }
      let e = j; while (e + 1 < H && inside[(e + 1) * W + i]) e++;
      const r = (e - j) / 2 + 0.5, c = (j + e) / 2;
      for (let b = j; b <= e; b++) hc[b * W + i] = Math.sqrt(Math.max(0, r * r - (b - c) * (b - c)));
      j = e + 1;
    }
    let dmax = 1;
    let hgt = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) { if (!inside[k]) continue; hgt[k] = Math.min(hr[k], 1.3 * hc[k] + 0.5, 2.6 * d[k]); dmax = Math.max(dmax, hgt[k]); }
    for (let pass = 0; pass < 3; pass++) { // smooth the profile (outside stays flat)
      const s = new Float32Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i; if (!inside[k]) continue;
        let sum = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= W || jj >= H) { n++; continue; } sum += hgt[jj * W + ii]; n++; }
        s[k] = sum / n;
      }
      hgt = s;
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!i || !j || i === W - 1 || j === H - 1) hgt[j * W + i] = 0; // the photo is cut tight: front and back meet at its border too
    const cell = 1 / ny, pos = new Float32Array(W * H * 2 * 3), uv = new Float32Array(W * H * 2 * 2), idx = [];
    let jmax = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; let fi = i, fj = j;
      if (!inside[k]) { // the ring just outside the outline: pulled in onto it, where front and back meet, so no gap shows down the side
        let to = null;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < W && jj < H && inside[jj * W + ii]) { to = [a, b]; break; } }
        if (to) { let t = 0.1; while (t < 0.95 && sharp(i + to[0] * t, j + to[1] * t) < 140) t += 0.1; fi = i + to[0] * t; fj = j + to[1] * t; }
      }
      const x = (fi / nx - 0.5) * ar, y = 1 - fj / ny, z = hgt[k] * cell * depthK;
      pos.set([x, y, z], k * 3); pos.set([x, y, -z], (W * H + k) * 3);
      // the colour at the very edge is taken from a little further in: there the photo's dark backdrop bleeds into the clay
      let ui = fi, uj = fj;
      if (d[k] < 2) {
        let ga = 0, gb = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < W && jj < H) { const q = d[jj * W + ii]; ga += a * q; gb += b * q; } }
        const gl = Math.hypot(ga, gb);
        if (gl > 1e-3) for (const step of [1.7, 1.1, 0.6]) { const a = fi + ga / gl * step, b = fj + gb / gl * step; if (sharp(a, b) > 250 && sharp(a + ga / gl * 0.5, b + gb / gl * 0.5) > 200) { ui = a; uj = b; break; } }
      }
      const u = u0 + (ui / nx) * (u1 - u0), v = 1 - (v0 + (uj / ny) * (v1 - v0));
      uv.set([u, v], k * 2); uv.set([u, v], (W * H + k) * 2);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * W + i, b = a + 1, c = a + W, e = c + 1;
      if (!(inside[a] | inside[b] | inside[c] | inside[e])) continue;
      jmax = Math.max(jmax, j + 1);
      idx.push(a, c, b, b, c, e);
      const o2 = W * H; idx.push(o2 + a, o2 + b, o2 + c, o2 + b, o2 + e, o2 + c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const yMin = 1 - jmax / ny; g.translate(0, -yMin, 0); g.computeVertexNormals();
    g.userData = { w: ar, h: 1 - yMin, d: 2 * dmax * cell * depthK };
    return (geoCache[key] = g);
  };
  const OPENWORK = { 'nayarit-circular-platform-five-figure-ring': 0.3, 'nayarit-funeral-procession': 0.3, 'sican-royal-silvered-copper-funerary-mask': 0.22 };
  const shown = {}, labels = {};
  // put object `id` standing at (x, y, z), facing (sin ry, cos ry); it is `size` tall unless that makes it wider than maxW
  const shadows = [];
  const showObj = (id, x, y, z, ry, size, { N = 52, depth = 1, maxW = 9, maxD = 9 } = {}) => {
    if (isScan(id)) { // a real scan: placed as it is, facing the room
      const meta = A.meta.scans[id], [w, h, d] = meta.size;
      const s = Math.min(size / h, maxW / w, maxD / d);
      const o = A.scan[id].clone(true); o.scale.setScalar(s);
      const yaw = ry + rr(-0.12, 0.12); o.position.set(x, y, z); o.rotation.y = yaw;
      const cast = inMoon(x, z, 1);
      o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = true; c.material = emissiveMat(c.material, '#ffffff', 0.12); } });
      add(o);
      const sh = new THREE.PlaneGeometry(w * s * 1.15, Math.max(d * s * 1.15, 0.08)).rotateX(-Math.PI / 2);
      sh.rotateY(yaw); sh.translate(x, y + 0.002, z); shadows.push(sh);
      M.offerings.push({ id, pos: new V3(x + Math.sin(ry) * 1.3, 0, z + Math.cos(ry) * 1.3), look: new V3(x, y + h * s * 0.5, z), meta });
      return { h: h * s, w: w * s, room: meta.room };
    }
    const o = A.meta.objects?.[id]; if (!o || !pix(o.room)) return null;
    // openwork scenes (a ring of dancers, a procession on a bier) are mostly air: rounding every row of the outline into a
    // pot makes them a lumpy crown, so they get a fine grid and a shallow relief instead
    const flat = OPENWORK[o.source];
    if (flat) { N = Math.max(N, 84); depth = flat; }
    const g0 = inflate(id, N, depth), u = g0.userData;
    const s = Math.min(size / u.h, maxW / u.w, maxD / Math.max(u.d, 0.01));
    const yaw = ry + rr(-0.1, 0.1);
    const g = g0.clone(); g.scale(s, s, s); g.rotateY(yaw); g.translate(x, y, z);
    (shown[o.room + (flat ? '|open' : '')] ||= []).push(g);
    // a soft contact shadow where it stands, so nothing seems to hover
    const sh = new THREE.PlaneGeometry(u.w * s * 1.15, Math.max(u.d * s * 1.3, 0.08)).rotateX(-Math.PI / 2);
    sh.rotateY(yaw); sh.translate(x, y + 0.002, z); shadows.push(sh);
    M.offerings.push({ id, pos: new V3(x + Math.sin(ry) * 1.3, 0, z + Math.cos(ry) * 1.3), look: new V3(x, y + u.h * s * 0.5, z), meta: o });
    return { h: u.h * s, w: u.w * s, room: o.room };
  };
  // an object label: a little card with the record's title, culture, date and accession number (lettering only)
  const labelAt = (id, x, y, z, ry, tilt = -1.0) => {
    const o = A.meta.objects?.[id] || A.meta.scans?.[id]; if (!o) return;
    (labels[o.room] ||= []).push({ o, x, y, z, ry, tilt });
  };
  // the gallery's pieces in the order they get a place: its real 3D scans first, then the photo pieces
  // (a photo piece of an object that also has a scan is left out)
  // (only scans that actually downloaded count: if one never arrived, its photo piece stands in)
  const scanned = new Set(Object.entries(A.meta.scans || {}).filter(([k]) => A.scan[k]).map(([, s]) => s.source));
  const isScan = (id) => !!A.meta.scans?.[id];
  const arOf = (id) => isScan(id) ? A.meta.scans[id].size[0] / A.meta.scans[id].size[1] : A.meta.objects[id].ar;
  const queue = {};
  const OWN = new Set(['maya-jadeite-omphacitite-carved-mask', 'zapotec-seated-figure-urn-curled-nose-ornament', 'veracruz-seated-elder-figure', 'nazca-face-neck-jar-two-modeled-birds', 'nazca-polychrome-vertical-striped-ceramic-drum'].map((s) => 's_' + s)); // these stand on pedestals of their own
  const take = (room, n, wide) => { // next n pieces of a gallery; the deck of a case gets the widest ones
    if (!queue[room]) queue[room] = [
      ...Object.keys(A.meta.scans || {}).filter((k) => A.meta.scans[k].room === room && A.scan[k] && !OWN.has(k)),
      ...Object.keys(A.meta.objects || {}).filter((k) => A.meta.objects[k].room === room && A.atlas[room] && !scanned.has(A.meta.objects[k].source)),
    ];
    const q = queue[room];
    if (wide) q.sort((a, b) => (isScan(b) - isScan(a)) || (arOf(b) - arOf(a)));
    return q.splice(0, n);
  };
  const caseDark = new THREE.MeshStandardMaterial({ color: '#1b1917', roughness: 0.55 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#cfc6b4', roughness: 0.95 });
  const caseGlass = new THREE.MeshStandardMaterial({ color: '#cfe4ee', transparent: true, opacity: 0.1, roughness: 0.16, metalness: 0.18, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide });
  const shelfGlass = new THREE.MeshStandardMaterial({ color: '#d6ecf2', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.15, envMapIntensity: 1.2, depthWrite: false });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#fff1dc' });
  const railMat = new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.5, metalness: 0.5 });
  const cans = []; // track-light heads (one instanced mesh at the end)
  const trackLights = (ax, az, bx, bz, ceil, n, aimX, aimZ) => { // a ceiling rail from a to b with n heads aimed at (aimX, aimZ)
    const L = Math.hypot(bx - ax, bz - az), r = mesh(new THREE.BoxGeometry(L, 0.035, 0.05), railMat, false, false);
    r.position.set((ax + bx) / 2, ceil - 0.02, (az + bz) / 2); r.rotation.y = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, p = new V3(ax + (bx - ax) * t, ceil - 0.17, az + (bz - az) * t);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), new V3(aimX + (bx - ax) * (t - 0.5) * 0.3 - p.x, 0.9 - p.y, aimZ + (bz - az) * (t - 0.5) * 0.3 - p.z).normalize());
      cans.push(new THREE.Matrix4().compose(p, q, new V3(1, 1, 1)));
    }
  };
  const backMats = {}, has = (id) => isScan(id) ? !!A.scan[id] : !!(A.meta.objects?.[id] && A.atlas[A.meta.objects[id].room]);
  // a built-in wall case: from (ax, az) to (bx, bz) along a wall, opening toward the room's normal (nx, nz);
  // `room` names the atlas, deck/shelf how many pieces sit on the floor of the case and on its glass shelf
  const wallCase = (room, ax, az, bx, bz, nx, nz, deck, shelf, { ceil = GAL_H, back = '#2a2622', ids } = {}) => {
    const L = Math.hypot(bx - ax, bz - az), D = 0.66, ry = Math.atan2(nx, nz);
    const rx = nz, rz = -nx; // the case's right-hand direction, seen from the room
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const at = (lx, lz) => [mx + rx * lx + nx * lz, mz + rz * lx + nz * lz];
    const part = (geo, mat, lx, y, lz, cast = false) => { const m = mesh(geo, mat, cast, true); const [x, z] = at(lx, lz); m.position.set(x, y, z); m.rotation.y = ry; return m; };
    part(new THREE.BoxGeometry(L, 0.8, D), caseDark, 0, 0.4, D / 2);                      // the cabinet
    part(new THREE.BoxGeometry(L - 0.04, 0.02, D - 0.06), deckMat, 0, 0.81, D / 2 - 0.01);  // the deck: linen
    backMats[back] ||= plasterMat(back, 1, 0.5, { roughness: 1, emissive: back, emissiveIntensity: 0.35 });
    part(new THREE.BoxGeometry(L, 1.45, 0.03), backMats[back], 0, 1.55, 0.02);              // the back panel
    part(new THREE.BoxGeometry(L, 0.22, D), caseDark, 0, 2.39, D / 2);                       // the light box on top
    part(new THREE.BoxGeometry(L - 0.1, 0.03, 0.05), ledMat, 0, 2.268, D * 0.75, false); // its LED strip
    part(new THREE.BoxGeometry(L - 0.04, 0.014, 0.42), shelfGlass, 0, 1.46, 0.24, false);   // the glass shelf
    for (const s of [-1, 1]) { part(new THREE.BoxGeometry(0.05, 1.46, D), caseDark, s * (L / 2 - 0.025), 1.55, D / 2); }
    const fr = part(new THREE.PlaneGeometry(L - 0.1, 1.46), caseGlass, 0, 1.55, D - 0.01, false); fr.renderOrder = 3;
    for (const lx of L > 3.2 ? [-L / 4, L / 4] : [0]) { const v = vlight('#ffeedd', 2.6, 2.6, 1.4); const [x, z] = at(lx, D * 0.6); v.position.set(x, 2.2, z); }
    // the pieces: the deck along the front, the shelf behind and above
    const put = (ids, y, lz, hmax, dmax, ly, risers) => {
      const n = ids.length, slot = (L - 0.3) / Math.max(1, n);
      ids.forEach((id, k) => {
        const lx = -L / 2 + 0.15 + slot * (k + 0.5);
        // every other piece on the deck stands on a linen-covered riser, as in a real case
        const rh = risers && k % 2 ? 0.12 : 0;
        if (rh) part(new THREE.BoxGeometry(Math.min(0.5, slot * 0.7), rh, 0.42), deckMat, lx, y + rh / 2, lz);
        const [x, z] = at(lx, lz);
        showObj(id, x, y + rh, z, ry, hmax - rh, { maxW: slot * 0.8, maxD: dmax });
        const [lxw, lzw] = at(lx + Math.min(0.3, slot * 0.36), ly); labelAt(id, lxw, y + 0.004, lzw, ry);
      });
    };
    put(ids?.[0].filter(has) ?? take(room, deck, true), 0.82, 0.38, 0.6, 0.5, D - 0.05, true);
    put(ids?.[1].filter(has) ?? take(room, shelf), 1.468, 0.21, 0.66, 0.4, 0.41);
    trackLights(...at(-L / 2, D + 1.0), ...at(L / 2, D + 1.0), ceil, Math.max(2, Math.round(L / 1.6)), ...at(0, D / 2));
    const [x0, z0] = at(-L / 2 - 0.05, -0.05), [x1, z1] = at(L / 2 + 0.05, D + 0.15);
    block(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  };
  // a freestanding pedestal with an acrylic cover over one or two pieces, a spot above, a label on its face
  const pedestal = (room, x, z, ry, n = 1, { w = n > 1 ? 1.25 : 0.8, h = 1.0, size = 0.62, ceil = GAL_H, ids } = {}) => {
    const pl = mesh(new THREE.BoxGeometry(w, h, w * 0.8), plinthMat, true, true); pl.position.set(x, h / 2, z); pl.rotation.y = ry;
    const cap = mesh(new THREE.BoxGeometry(w + 0.03, 0.03, w * 0.8 + 0.03), capMat, false, true); cap.position.set(x, h + 0.015, z); cap.rotation.y = ry;
    const ax = Math.cos(ry), az = -Math.sin(ry), fx = Math.sin(ry), fz = Math.cos(ry);
    let top = 0;
    (ids?.filter(has) ?? take(room, n, n > 1)).forEach((id, k) => {
      const t = n > 1 ? (k - (n - 1) / 2) * (w / n) : 0;
      const r = showObj(id, x + ax * t, h + 0.03, z + az * t, ry, size, { N: 64, maxW: (w / n) * 0.9, maxD: w * 0.7 });
      if (r) top = Math.max(top, r.h);
      labelAt(id, x + ax * t + fx * (w * 0.4 + 0.012), h - 0.16, z + az * t + fz * (w * 0.4 + 0.012), ry, 0);
    });
    const gh = top + 0.16, g = new THREE.BoxGeometry(w - 0.04, gh, w * 0.8 - 0.04);
    const c = mesh(g, glassMat, false, false); c.position.set(x, h + 0.036 + gh / 2, z); c.rotation.y = ry; c.renderOrder = 3;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), glassEdge); e.position.copy(c.position); e.rotation.y = ry; add(e);
    spot(x, z, ceil, 8);
    const hw = Math.abs(ax) * w / 2 + Math.abs(az) * w * 0.4 + 0.15, hd = Math.abs(az) * w / 2 + Math.abs(ax) * w * 0.4 + 0.15;
    block(x - hw, z - hd, x + hw, z + hd);
  };
  // the little things every gallery has: a camera in two corners, STAFF ONLY over the storerooms
  const camMat = new THREE.MeshStandardMaterial({ color: '#e8e6e0', roughness: 0.4 });
  const domeMat = new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.1, metalness: 0.4 });
  const ledRed = new THREE.MeshBasicMaterial({ color: '#ff2a1a' });
  const secCam = (x, z, h) => {
    const b = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), camMat, false, false); b.position.set(x, h - 0.025, z);
    const d = mesh(new THREE.SphereGeometry(0.085, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), domeMat, false, false); d.position.set(x, h - 0.05, z);
    const l = mesh(new THREE.SphereGeometry(0.012, 6, 4), ledRed, false, false); l.position.set(x + 0.09, h - 0.04, z);
  };
  const staffTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#e9e6df'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; g.font = '700 58px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STAFF ONLY', w / 2, h / 2 + 2); }, [1, 1]);
  const staffMat = new THREE.MeshStandardMaterial({ map: staffTex, roughness: 0.7 });

  // ================================================================== 1. the Andean highlands (start)
  vitrine(['cape'], -22, -2.6, { w: 0.9, d: 0.9, ph: 0.8, size: 0.75 });
  vitrine(['headdress'], -22, 2.6, { w: 0.9, d: 0.9, ph: 0.8, size: 0.75 });
  wallCase('andes', -19.9, -6, -14.5, -6, 0, 1, 4, 3, { back: '#1e2833' });
  wallCase('andes', -29.6, 6, -24.2, 6, 0, -1, 3, 3, { back: '#1e2833' });
  printAt('h_cape', -18.95, 6, 0, -1, 1.1); printAt('h_head', -14, 4, -1, 0, 1.2);
  bannerAt('h_head', 'ANDES', 'Marañón · Recuay', '#26323f', -30, 0, 1, 0);
  vitrine(['flutist', 'driver'], -16.2, 3.1, { w: 2.0, d: 0.9, ph: 0.8, size: 0.62, ry: Math.PI });
  bench(-17.5, 0, false);
  signAt('THE GREAT ROTUNDA', null, -14, 0, -1, 0); signAt('WEST MEXICO', 'Jalisco', -22, -6, 0, 1); signAt('HALL OF EMPIRES', 'Inca · Wari · Chimú', -22, 6, 0, -1);
  rises(1, [[-25, -4], [-19, -4], [-25, 4], [-19, 4]]);

  // ================================================================== 2. Jalisco
  vitrine(['seated'], -25, -17, { w: 0.9, d: 0.9, ph: 0.8, size: 0.65 });
  vitrine(['warrior'], -19, -17, { w: 0.9, d: 0.9, ph: 0.8, size: 0.65 });
  wallCase('jalisco', -29.6, -24, -24.0, -24, 0, 1, 4, 3, { back: '#3e1d14' });
  wallCase('jalisco', -20.2, -10, -14.5, -10, 0, -1, 3, 2, { back: '#3e1d14' });
  printAt('j_matron', -19.5, -24, 0, 1); printAt('j_child', -25.2, -10, 0, -1, 0.9);
  printAt('j_nayarit', -14, -22, -1, 0, 1.1); printAt('j_warrior', -14, -12.5, -1, 0);
  bannerAt('j_couple', 'JALISCO', 'shaft-tomb figures', '#4a2418', -30, -21.5, 1, 0);
  signAt('COLIMA', null, -14, -18, -1, 0); signAt('THE ANDES', null, -22, -10, 0, -1);
  rises(2, [[-26.5, -13], [-26.5, -21], [-17.5, -13], [-17.5, -21], [-22, -17]]);

  // ================================================================== 3. Colima
  vitrine(['dog'], -9, -15, { w: 0.9, d: 0.9, ph: 0.85, size: 0.5 });
  vitrine(['dogs'], -9, -22.5, { w: 1.0, d: 0.9, ph: 0.85, size: 0.5 });
  vitrine(['dog2'], 0.8, -22.5, { w: 0.9, d: 0.9, ph: 0.85, size: 0.5 });
  vitrine(['colpan'], -3.5, -17.5, { w: 0.9, d: 0.9, ph: 0.8, size: 0.85 });
  printAt('c_village', -4, -26, 0, 1, 0.9); printAt('c_parrot', -10.6, -26, 0, 1, 0.9); printAt('c_dancer', 2.4, -26, 0, 1, 1.0);
  wallCase('colima', -11.5, -12, -7.1, -12, 0, -1, 4, 4, { back: '#4a3114' });
  wallCase('colima', -6.4, -12, -2.2, -12, 0, -1, 4, 3, { back: '#4a3114' });
  printAt('c_scratch', 3, -12, 0, -1, 0.9);
  bannerAt('c_scratch', 'COLIMA', 'the dogs of the dead', '#4f3414', -12, -23.5, 1, 0);
  signAt('THE GREAT ROTUNDA', null, 0, -12, 0, -1); signAt('MOCHE', null, 4, -19, -1, 0); signAt('JALISCO', null, -12, -18, 1, 0);
  rises(3, [[-6, -14], [-2, -24.5], [-10.5, -19], [2, -16.5], [-5.5, -23]]);

  // ================================================================== 5. Moche
  vitrine(['crab', 'crab2', 'crab3', 'crab4'], 13, -19, { w: 4.4, d: 1.0, ph: 0.85, size: 0.42, lit: false });
  vitrine(['shelled', 'crabjar', 'strombus'], 19.2, -19, { w: 3.2, d: 1.0, ph: 0.85, size: 0.4, lit: false });
  vitrine(['piper'], 16.5, -15.8, { w: 0.9, d: 0.9, ph: 0.85, size: 0.6, ry: Math.PI });
  for (const x of [11.3, 14.7, 18.3, 20.3]) spot(x, -19, GAL_H, 7);
  wallCase('moche', 13.6, -12, 18.6, -12, 0, -1, 4, 3, { back: '#3a0e0c' });
  wallCase('moche', 11.8, -26, 16.2, -26, 0, 1, 4, 3, { back: '#3a0e0c' });
  printAt('mo_owl', 7.5, -26, 0, 1); printAt('mo_combat', 21.5, -26, 0, 1);
  printAt('mo_portrait', 8, -12, 0, -1); printAt('mo_drummer', 23, -12, 0, -1, 0.9);
  printAt('mo_fisher', 24, -14.3, -1, 0);
  bannerAt('mo_mask', 'MOCHE', 'lords of the north coast', '#3e0d0a', 24, -23.4, -1, 0);
  signAt('COLIMA', null, 6, -19, 1, 0); signAt('THE CHAVÍN HALL', null, 20.5, -12, 0, -1);
  rises(5, [[9, -15], [21, -15], [9, -23], [15, -23], [21.5, -22.5]]);

  // ================================================================== 6. Nazca
  vitrine(['nazca'], -4, 19, { w: 1.1, d: 1.1, ph: 0.8, size: 0.7 });
  wallCase('nazca', -6.3, 26, -1.7, 26, 0, -1, 5, 3, { back: '#43301c' });
  wallCase('nazca', -6.0, 12, -1.9, 12, 0, 1, 5, 4, { back: '#43301c' });
  wallCase('nazca', -12, 13.2, -12, 16.7, 1, 0, 4, 3, { back: '#43301c' }); // the Paracas and Topará bottles
  wallCase('nazca', -12, 21.2, -12, 23.4, 1, 0, 2, 2, { back: '#43301c' });
  printAt('p_monkey', 4, 16.3, -1, 0, 0.8); printAt('n_feline', 2.9, 12, 0, 1, 0.9);
  printAt('n_demon', -10.4, 26, 0, -1, 0.9); printAt('n_trophy', 2.6, 26, 0, -1, 0.9);
  printAt('n_horned', -12, 24.8, 1, 0, 0.9); printAt('p_serp', 4, 21.6, -1, 0, 0.7);
  bannerAt('n_orca', 'NAZCA', 'painters of the desert', '#4a3420', 4, 14.2, -1, 0);
  vitrine(['darter'], 0.6, 19, { w: 0.95, d: 0.95, ph: 0.85, size: 0.62, ry: Math.PI / 2 });
  pedestal('nazca', -3.8, 15.6, Math.PI, 2, { w: 1.3, h: 0.95, size: 0.6, ids: ['s_nazca-face-neck-jar-two-modeled-birds', 's_nazca-polychrome-vertical-striped-ceramic-drum'] });
  bench(-4, 23.2, true);
  signAt('THE GREAT ROTUNDA', null, 0, 12, 0, 1); signAt('MAYA', null, 4, 19, -1, 0); signAt('HALL OF EMPIRES', 'Inca · Wari · Chimú', -12, 19, 1, 0);
  rises(6, [[-8, 15.5], [0, 15.5], [-8.5, 22], [0.5, 22], [-6.5, 19]]);

  // ================================================================== 7. Maya
  { // the three-part effigy, big, on a stepped plinth
    const s1 = mesh(new THREE.BoxGeometry(2.0, 0.3, 2.0), plinthMat, false, true); s1.position.set(15, 0.15, 16.6);
    vitrine(['tank'], 15, 16.6, { w: 1.4, d: 1.4, ph: 0.6, size: 1.05, glass: false });
    block(13.9, 15.5, 16.1, 17.7);
  }
  vitrine(['maize', 'monkey', 'flute'], 9.2, 21.6, { w: 2.2, d: 0.8, ph: 0.9, size: 0.34, ry: Math.PI / 2 });
  wallCase('maya', 13.6, 12, 18.6, 12, 0, 1, 4, 3, { back: '#10281f' });
  wallCase('maya', 6.3, 26, 8.3, 26, 0, -1, 2, 2, { back: '#10281f' });
  printAt('y_warriors', 8, 12, 0, 1, 0.9); printAt('y_yoke', 23, 12, 0, 1, 0.6);
  printAt('y_urn', 14, 26, 0, -1, 1.0); printAt('y_dignitary', 22, 26, 0, -1, 1.0);
  printAt('p_deer', 24, 14.6, -1, 0, 0.9); printAt('p_bee', 24, 23.4, -1, 0, 0.9);
  // their neighbours: a Veracruz elder at nearly his real size, the jade mask and a Zapotec urn
  pedestal('maya', 19.3, 18.2, Math.PI, 1, { w: 1.15, h: 0.6, size: 0.95, ids: ['s_veracruz-seated-elder-figure'] });
  pedestal('maya', 11, 18.2, Math.PI, 2, { w: 1.4, h: 1.0, size: 0.5, ids: ['s_maya-jadeite-omphacitite-carved-mask', 's_zapotec-seated-figure-urn-curled-nose-ornament'] });
  bannerAt('y_mask', 'MAYA', 'and their neighbours', '#173a30', 6, 14.2, 1, 0);
  signAt('NAZCA', null, 6, 19, 1, 0); signAt('THE CHAVÍN HALL', null, 20.5, 12, 0, 1);
  rises(7, [[9, 15], [21, 15.5], [12, 23.5], [21, 20.5], [18.5, 23.5]]);

  // ================================================================== 9. the Hall of Empires: Inca, Wari, Chimú, Sicán, Chancay
  {
    const back = '#3a2540', oi = (...k) => k.map((n) => 'oi' + String(n).padStart(2, '0'));
    if (A.models.warijar) vitrine(['warijar'], -22, 18, { w: 1.1, d: 1.1, ph: 0.8, size: 0.85 });       // the two pieces that wake here
    if (A.models.camelid) vitrine(['camelid'], -18.2, 14, { w: 1.1, d: 0.9, ph: 0.85, size: 0.6 });
    pedestal('inca', -26, 14, 0, 1, { ids: oi(21), w: 1.15, size: 0.62 });                                // the Sicán royal mask
    pedestal('inca', -26.2, 22, Math.PI, 1, { ids: oi(22), w: 0.9, size: 0.72 });                         // the pierced copper vessel
    pedestal('inca', -18.2, 21.6, Math.PI, 1, { ids: oi(24), w: 0.7, size: 0.8 });                        // the Chimú-Inca wooden lord
    wallCase('inca', -29.6, 10, -24.3, 10, 0, 1, 4, 3, { back, ids: [[A.scan['s_wari-four-cornered-hat-winged-llamas'] ? 's_wari-four-cornered-hat-winged-llamas' : 'oi00', ...oi(5, 4, 1)], oi(2, 3, 6)] });     // the four-cornered hats
    wallCase('inca', -30, 10.9, -30, 16.3, 1, 0, 4, 4, { back, ids: [oi(16, 15, 18, 23), oi(14, 17, 19, 13)] }); // Wari and Inca clay
    wallCase('inca', -14, 21.2, -14, 25.4, -1, 0, 3, 3, { back, ids: [oi(7, 11, 10), oi(9, 12, 8)] });    // Chimú blackware
    printAt('i_hang', -14, 14, -1, 0, 2.3, 2.05); printAt('i_arch', -22, 26, 0, -1, 1.75, 2.1);
    printAt('p_crimson', -19.3, 10, 0, 1, 0.95); printAt('p_warrior', -15.1, 10, 0, 1, 1.05);
    printAt('i_cloth', -30, 23.2, 1, 0, 0.95, 1.9); printAt('p_hbirds', -15.6, 26, 0, -1, 1.0); printAt('p_fish', -28.7, 26, 0, -1, 0.95);
    bannerAt('i_hat', 'WARI', 'Inca · Chimú · Sicán', '#4a2a52', -30, 20.6, 1, 0);
    bench(-22, 22.4, true);
    signAt('THE ANDES', null, -22, 10, 0, 1); signAt('NAZCA', null, -14, 19, -1, 0);
    rises(9, [[-27.5, 19.8], [-16.5, 17], [-19.5, 12.5], [-24, 12.4], [-22, 24.2]]);
  }

  // ================================================================== 8. the Chavín hall, with a cast of the Lanzón
  {
    const lt = carveTex(384, 1920, [
      { im: A.img.p_face.image, x: 0.03, y: 0.02, w: 0.94, h: 0.3 },
      { im: A.img.p_staff.image, x: 0.03, y: 0.34, w: 0.94, h: 0.3 },
      { im: A.img.p_curls.image, x: 0.03, y: 0.66, w: 0.94, h: 0.32 },
    ], { hue: 38, sat: 6, lit: 56, depth: 5 });
    const sideMat = new THREE.MeshStandardMaterial({ map: stoneTex(35, 8, 45), roughness: 0.8 });
    const fm = new THREE.MeshStandardMaterial({ map: lt, bumpMap: lt.userData.bump, bumpScale: 0.06, roughness: 0.72 });
    const l = mesh(new THREE.BoxGeometry(0.9, 4.6, 0.6), [sideMat, sideMat, sideMat, sideMat, fm, fm], false, true);
    l.position.set(30, 2.3, 0); l.rotation.y = -Math.PI / 2; // its carved face looks west, down the hall
    const base = mesh(new THREE.BoxGeometry(1.4, 0.25, 1.8), capMat, false, true); base.position.set(30, 0.12, 0);
    paintCircle(M.grid, 30, 0, 0.95, 0);
    const glowL = new THREE.PointLight('#7fd6c0', 0, 7, 1.5); glowL.position.set(29.3, 2.5, 0); add(glowL); M.lanzonGlow = glowL;
    for (const z of [-1.6, 1.6]) spot(28.6, z, HALL_H, 10, '#ffe0b8', 9);
    // brass stanchions and a rope in front of it
    for (const z of [-1.4, -0.47, 0.47, 1.4]) { const p = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.95, 10), brassMat, false); p.position.set(28.4, 0.47, z); }
    { const rope = mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.8, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6a1414', roughness: 0.8 })); rope.position.set(28.4, 0.88, 0); block(28.2, -1.5, 28.65, 1.5); }
    // the Tello Obelisk, cast in plaster, freestanding across the hall
    const obFace = (ims) => { const t = carveTex(256, 1280, ims.map((im, k) => ({ im: A.img[im].image, x: 0.05, y: 0.02 + k * (0.96 / ims.length), w: 0.9, h: 0.96 / ims.length - 0.02 })), { hue: 36, sat: 5, lit: 58, depth: 5 }); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t.userData.bump, bumpScale: 0.055, roughness: 0.78 }); };
    const obA = obFace(['p_eyes', 'p_fanged', 'p_face']), obB = obFace(['p_curls', 'p_cross']), obTop = new THREE.MeshStandardMaterial({ map: stoneTex(36, 5, 58), roughness: 0.85 });
    const ob = mesh(new THREE.BoxGeometry(0.62, 3.4, 0.42), [obB, obB, obTop, obTop, obA, obA], inMoon(24, 3.4, 1), true); ob.position.set(24, 1.95, 3.4);
    const obBase = mesh(new THREE.BoxGeometry(1.4, 0.25, 1.2), capMat, false, true); obBase.position.set(24, 0.125, 3.4); block(23.2, 2.7, 24.8, 4.1);
    spot(24, 2.4, HALL_H, 9);
    vitrine(['raptor'], 24, -3.4, { w: 0.8, d: 0.8, ph: 1.0, size: 0.42, ceil: HALL_H });
    wallCase('chavin', 22.4, -6, 26.2, -6, 0, 1, 3, 3, { ceil: HALL_H, back: '#1a1a1a' });
    wallCase('chavin', 22.4, 6, 26.2, 6, 0, -1, 2, 2, { ceil: HALL_H, back: '#1a1a1a' });
    printAt('p_staff', 17.6, 6, 0, -1, 1.5, 2.1); printAt('ch_jaguar', 31, -6, 0, 1, 0.9);
    printAt('ch_mortar', 31, 6, 0, -1, 0.9);
    printAt('p_face', 14, -4, 1, 0, 1.0); printAt('p_eyes', 14, 4, 1, 0, 1.0);
    signAt('THE GREAT ROTUNDA', null, 14, 0, 1, 0); signAt('MOCHE', null, 20.5, -6, 0, 1); signAt('MAYA', null, 20.5, 6, 0, -1);
    rises(8, [[18, -3], [18, 3], [22, 0], [27, -4], [27, 4]]);
  }

  // ================================================================== 4. the Great Rotunda
  const rotMat = plasterMat('#a79c86', 1.5, 0.5);
  const dadoMat = new THREE.MeshStandardMaterial({ map: mTex, roughnessMap: capMat.roughnessMap, roughness: 0.36, side: THREE.DoubleSide });
  {
    const OW = 0.155, PI = Math.PI;
    const open = [-PI / 2, 0, PI / 2, PI];
    const arcs = [[-PI / 2 + OW, -OW], [OW, PI / 2 - OW], [PI / 2 + OW, PI - OW], [-PI + OW, -PI / 2 - OW]];
    for (const [a0, a1] of arcs) { mesh(arcGeo(0, 0, ROT_R, a0, a1, 1.1, ROT_WALL, 6, 2), rotMat, true, true); mesh(arcGeo(0, 0, ROT_R - 0.01, a0, a1, 0, 1.1, 3, 3), dadoMat, true, true); }
    for (const a of open) mesh(arcGeo(0, 0, ROT_R, a - OW, a + OW, PASS_H, ROT_WALL, 6, 2), rotMat, true, true); // lintels
    for (const a of open) for (const s of [-1, 1]) { const b = a + s * OW, p = mesh(uvScale(new THREE.BoxGeometry(0.45, PASS_H + 0.2, 0.45), 0.25, 1.75), capMat, true, true); p.position.set(Math.cos(b) * (ROT_R - 0.1), (PASS_H + 0.2) / 2, Math.sin(b) * (ROT_R - 0.1)); p.rotation.y = -b; }
    // floor: marble, a dark ring at the wall
    const flMap = marbleTex(); flMap.repeat.set(5, 5);
    const fl = mesh(new THREE.CircleGeometry(ROT_R, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: flMap, roughnessMap: bumpTex(flMap, 'grayscale(1) contrast(1.3)', true), roughness: 0.26, metalness: 0.04 }));
    const ring = mesh(new THREE.RingGeometry(ROT_R - 0.7, ROT_R, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 0.3 })); ring.position.y = 0.005;
    const ring2 = mesh(new THREE.RingGeometry(2.6, 2.9, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 0.3 })); ring2.position.y = 0.005;
    // the passages meet the round wall in steps: close the slivers left at the floor and over the doors, and the open joints
    // under and over the cornice, where the sky showed as a blue line and the moon came in as a streak across the floor
    const annulus = (r0, r1, y, mat, cast) => { const m = mesh(new THREE.RingGeometry(r0, r1, 96).rotateX(-Math.PI / 2), mat, cast, true); m.position.y = y; return m; };
    annulus(ROT_R - 0.1, ROT_R + 0.55, -0.006, ring.material, false);
    const lip = new THREE.MeshStandardMaterial({ color: '#8d8474', roughness: 0.8, side: THREE.DoubleSide });
    for (const a of open) { const m = mesh(new THREE.RingGeometry(ROT_R - 0.01, ROT_R + 0.55, 12, 1, a - OW, OW * 2).rotateX(-Math.PI / 2), lip, true, true); m.position.y = PASS_H + 0.006; } // over the doors only
    annulus(ROT_R - 0.16, ROT_R + 0.55, ROT_WALL, lip, true); annulus(ROT_R - 0.16, ROT_R + 0.55, ROT_WALL + 0.4, lip, true);
    // cornice, coffered dome, the open oculus
    const cor = mesh(uvScale(new THREE.CylinderGeometry(ROT_R - 0.15, ROT_R - 0.15, 0.4, 72, 1, true), 34, 0.22), capMat, true, true); cor.position.y = ROT_WALL + 0.2; cor.material.side = THREE.DoubleSide;
    const dTex = cofferTex(); dTex.repeat.set(24, 6);
    const dome = mesh(new THREE.SphereGeometry(ROT_R, 72, 24, 0, TAU, 0.2, Math.PI / 2 - 0.2), new THREE.MeshStandardMaterial({ map: dTex, bumpMap: bumpTex(dTex, 'grayscale(1) contrast(1.6)'), bumpScale: 0.04, roughness: 0.92, side: THREE.BackSide, shadowSide: THREE.DoubleSide }), true, true);
    dome.scale.y = 0.6; dome.position.y = ROT_WALL + 0.4;
    // a skin over the dome so the moon only reaches in through the oculus
    const shell = mesh(new THREE.SphereGeometry(ROT_R + 0.3, 48, 16, 0, TAU, 0.2, Math.PI / 2 - 0.2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), true, false); shell.scale.y = 0.6; shell.position.y = ROT_WALL + 0.4;
    const ocY = ROT_WALL + 0.4 + ROT_R * 0.6 * Math.cos(0.2), ocR = ROT_R * Math.sin(0.2);
    const oc = mesh(new THREE.TorusGeometry(ocR, 0.12, 8, 40).rotateX(Math.PI / 2), capMat); oc.position.y = ocY;
    // the moonbeam down through the oculus
    const dx = -MOON.x / MOON.y * ocY, dz = -MOON.z / MOON.y * ocY;
    const beam = mesh(new THREE.CylinderGeometry(ocR, ocR, 1, 32, 1, true), beamMat, false, false);
    const L = Math.hypot(dx, ocY, dz); beam.scale.y = L; beam.position.set(dx / 2, ocY / 2, dz / 2);
    beam.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(-dx, ocY, -dz).normalize()); beam.material = beamMat.clone(); beam.material.onBeforeCompile = beamMat.onBeforeCompile; beam.material.opacity = 0.04; beam.renderOrder = 2; M.beams.push(beam);
    // night lights round the drum
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.5, v = vlight('#ffd9a8', 8, 12, 1.5); v.position.set(Math.cos(a) * 7.5, 4.6, Math.sin(a) * 7.5); }
  }
  // the photos round the drum, and the passages' signs
  for (const [id, a, h] of [['t_condors', -2.88, 1.0], ['t_hat', -0.8, 1.0], ['t_kero', 0.8, 1.0], ['t_jar', 2.88, 1.0], ['p_pumas', -1.15, 1.0], ['p_mantle', 1.2, 0.8]]) {
    const r = ROT_R - 0.03; printAt(id, Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a), h, 1.85);
  }
  // masterpieces of the other cultures on pedestals round the drum, two more inside the ring
  for (const [a, r, n] of [[0.45, 8.2, 2], [-0.45, 8.2, 2], [1.0, 8.2, 2], [-1.0, 8.2, 2], [-2.05, 8.2, 2], [2.62, 8.2, 2], [-2.62, 8.2, 2], [0.785, 4.7, 2], [-0.785, 4.7, 2], [2.05, 8.2, 2]]) {
    pedestal('rotunda', Math.cos(a) * r, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)), n, { ceil: ROT_WALL, h: 0.95, w: n > 1 ? 1.4 : 0.85, size: n > 1 ? 0.68 : 0.8 });
  }
  // two that wake with the rotunda: the Zapotec lord and the stone figure of Mezcala
  for (const [id, a, size] of [['zapo', -2.36, 0.85], ['mezcala', 2.36, 0.95]]) vitrine([id], Math.cos(a) * 4.9, Math.sin(a) * 4.9, { w: 0.9, d: 0.8, ph: 0.85, size, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), ceil: ROT_WALL });
  for (const [t, a] of [['THE ANDES', Math.PI], ['COLIMA', -Math.PI / 2], ['NAZCA', Math.PI / 2], ['THE CHAVÍN HALL', 0]]) signAt(t, null, Math.cos(a) * (ROT_R - 0.32), Math.sin(a) * (ROT_R - 0.32), -Math.cos(a), -Math.sin(a), 3.5);
  // the Two-Faced Shaman on its pedestal at the heart of the rotunda: where it is woken
  {
    const topTex = carveTex(512, 512, [{ im: A.img.janus_p.image, x: 0.1, y: 0.1, w: 0.8, h: 0.8 }], { hue: 34, sat: 8, lit: 60, round: true, pigment: 0.12 });
    const sideMap = marbleTex(); sideMap.repeat.set(4, 0.6); const side = new THREE.MeshStandardMaterial({ map: sideMap, roughness: 0.4 });
    const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.6, emissive: '#ff5a1a', emissiveMap: topTex, emissiveIntensity: 0 });
    const ped = mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.0, 36), [side, topMat, side], true, true); ped.position.set(0, 0.5, 0);
    const statue = new THREE.Group(); add(statue);
    const tpl = A.models.janus;
    if (tpl) {
      const o = tpl.clone(true), sz = A.meta.models.janus.size, s = 0.9 / sz[1];
      o.scale.setScalar(s); glow(o, '#ffd0a0', 0.22); o.position.set(0, 1.0, 0); o.rotation.y = -Math.PI / 2; statue.add(o);
      const g = new THREE.CylinderGeometry(0.75, 0.75, 1.05, 36, 1, true), c = new THREE.Mesh(g, glassMat); c.position.y = 1.55; c.renderOrder = 3; statue.add(c);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 36), brassMat); cap.position.y = 2.1; statue.add(cap);
      M.offerings.push({ id: 'janus', pos: new V3(-2, 0, 0), look: new V3(0, 1.4, 0), meta: A.meta.models.janus });
    }
    spot(0, 0, ROT_WALL, 6, '#ffe0c0', 9);
    const altLight = new THREE.PointLight('#ff6a2a', 0, 9, 1.6); altLight.position.set(0, 2.4, 0); add(altLight);
    M.altar = { pos: new V3(0, 0, 0), mat: topMat, light: altLight, statue };
    paintCircle(M.grid, 0, 0, 1.15, 0);
  }
  rises(4, [[6.5, 1.5], [5, 5.5], [1.5, 6.6], [-6.6, -1.5], [-3, -6], [2, -6.4], [-6, 2.5]]);
  M.bossRises = M.rises.filter((r) => r.zone === 4);

  // ---- storerooms: crates inside, a dim work light, plank barricades the guardians tear down
  const wTex = woodTex(), wBump = bumpTex(wTex, 'grayscale(1) contrast(1.8)');
  const plankGeo = new THREE.BoxGeometry(1.06, 0.36, 0.08), plankMat = new THREE.MeshStandardMaterial({ map: wTex, bumpMap: wBump, bumpScale: 0.02, roughness: 0.9 });
  const crateMat = new THREE.MeshStandardMaterial({ map: wTex, bumpMap: wBump, bumpScale: 0.02, roughness: 0.95 });
  for (const [x, z, nx, nz, zone] of STORES) {
    const at = new V3(x + nx * 0.25, 0, z + nz * 0.25);
    const w = { zone, inside: new V3(x + nx * 2.2, 0, z + nz * 2.2), front: new V3(x - nx * 1.0, 0, z - nz * 1.0), n: 5, max: 5, blocks: [], home: [], dir: new V3(-nx, 0, -nz) };
    const cast = inMoon(at.x, at.z, 1);
    for (let k = 0; k < 5; k++) {
      const b = mesh(plankGeo, plankMat, cast, true);
      b.position.set(at.x, 0.2 + k * 0.4, at.z); b.rotation.y = (Math.abs(nx) > 0 ? Math.PI / 2 : 0) + rr(-0.06, 0.06); b.rotation.z = rr(-0.05, 0.05);
      w.blocks.push(b); w.home.push(b.position.clone());
    }
    M.windows.push(w);
    // crates stacked in the corners of the store
    const tx = Math.abs(nz), tz = Math.abs(nx);
    for (const [s, d, hh] of [[-1, 2.9, 0.7], [1, 3.0, 0.9], [-1, 2.9, 0.5]]) {
      const c = mesh(new THREE.BoxGeometry(0.75, hh, 0.75), crateMat, false, true);
      c.position.set(x + nx * d + tx * s * 1.0, hh / 2 + (hh === 0.5 ? 0.7 : 0), z + nz * d + tz * s * 1.0); c.rotation.y = rr(-0.2, 0.2);
    }
    const v = vlight('#ff7a4a', 3, 4.5, 2); v.position.set(x + nx * 2.2, 2.1, z + nz * 2.2);
  }

  // ---- shutters: roll-up steel doors in the passages (game.js lifts them by y0 + dy)
  const sTex = shutterTex(); sTex.repeat.set(1, PASS_H / 1.2);
  const shMat = new THREE.MeshStandardMaterial({ map: sTex, bumpMap: bumpTex(sTex, 'grayscale(1) contrast(1.8)'), bumpScale: 0.025, roughness: 0.45, metalness: 0.6 });
  const mkDoor = (id, cost, zoneTo, x, z, alongX) => {
    const cast = inMoon(x, z, 2);
    const m = mesh(new THREE.BoxGeometry(3.0, PASS_H, 0.1), shMat, cast, true);
    m.position.set(x, PASS_H / 2, z); m.rotation.y = alongX ? Math.PI / 2 : 0;
    const hood = mesh(new THREE.BoxGeometry(3.0, 0.28, 0.34), darkMat, false, true); hood.position.set(x, PASS_H - 0.14, z); hood.rotation.y = m.rotation.y;
    M.doors.push({ id, cost, zone: zoneTo, mesh: m, open: false, t: 0, pos: new V3(x, 0, z), alongX, y0: PASS_H / 2, dy: PASS_H - 0.1 });
  };
  mkDoor(10, 750, 4, -11.8, 0, true);
  mkDoor(11, 750, 2, -22, -8, false);
  mkDoor(12, 1000, 3, -13, -18, true);
  mkDoor(13, 1000, 3, 0, -10.8, false);
  mkDoor(14, 1250, 6, 0, 10.8, false);
  mkDoor(15, 1500, 8, 10.8, 0, true);
  mkDoor(16, 1250, 5, 5, -19, true);
  mkDoor(17, 1250, 7, 5, 19, true);
  mkDoor(18, 1000, 8, 20.5, -9, false);
  mkDoor(19, 1000, 8, 20.5, 9, false);
  mkDoor(20, 1000, 9, -22, 8, false);
  mkDoor(21, 1000, 9, -13, 19, true);
  // the shutter strips must match the doors exactly
  for (const d of M.doors) { const a = d.mesh.rotation.y !== 0; paint(M.grid, d.pos.x - (a ? 0.5 : 1.5), d.pos.z - (a ? 1.5 : 0.5), d.pos.x + (a ? 0.5 : 1.5), d.pos.z + (a ? 1.5 : 0.5), d.id); }

  // ---- wall-buys: a textile on the wall, the weapon racked in a niche beside it (game.js hangs the weapon in .rack)
  const wallBuy = (weapon, tex, x, z, nx, nz) => {
    const g = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.6), new THREE.MeshStandardMaterial({ map: A.img[tex], roughness: 1, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: A.img[tex], emissiveIntensity: 0.15 }));
    cloth.position.set(-0.75, 1.55, 0); g.add(cloth);
    const niche = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.0, 0.1), darkMat); niche.position.set(0.5, 1.45, 0.05); niche.castShadow = inMoon(x, z); niche.receiveShadow = true; g.add(niche);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.8), new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1, emissive: '#3a2410', emissiveIntensity: 0.5 })); back.position.set(0.5, 1.45, 0.101); g.add(back);
    for (const px of [0.1, 0.9]) { const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).rotateX(Math.PI / 2), brassMat); peg.position.set(px, 1.36, 0.18); g.add(peg); }
    const rack = new THREE.Group(); rack.position.set(0.5, 1.41, 0.2); g.add(rack);
    g.position.set(x + nx * 0.02, 0, z + nz * 0.02); g.rotation.y = Math.atan2(nx, nz); add(g);
    const v = vlight('#ffe2b8', 5, 4, 2); v.position.set(x + nx * 0.8, 2.6, z + nz * 0.8);
    M.wallbuys.push({ weapon, pos: new V3(x + nx * 0.8, 0, z + nz * 0.8), mesh: g, rack });
  };
  wallBuy('blowgun', 'tex_birds', -27, -6, 0, 1);
  wallBuy('triple', 'tex_faces', -27.3, -10, 0, -1);
  { const a = Math.PI * 0.62; wallBuy('atlatl', 'tex_snake', Math.cos(a) * 9.97, Math.sin(a) * 9.97, -Math.cos(a), -Math.sin(a)); }
  wallBuy('liwi', 'tex_red', 12, -12, 0, -1);
  wallBuy('scepter', 'tex_red', 6, -14.6, 1, 0);
  wallBuy('champi', 'tex_faces', -7.6, 12, 0, 1);
  wallBuy('bow', 'tex_birds', 12, 12, 0, 1);

  // ---- perk shrines: as in Chavín, the real vessel on its altar, its photo on a stele, a glow in the perk's colour
  M.shrines = [];
  const altarTex = carveTex(384, 288, [{ im: A.img.tex_faces.image, x: 0.03, y: 0.06, w: 0.94, h: 0.88 }], { hue: 30, sat: 9, lit: 44, pigment: 0.12 });
  const altarMat = new THREE.MeshStandardMaterial({ map: altarTex, bumpMap: altarTex.userData.bump, bumpScale: 0.04, roughness: 0.88 });
  const altarSide = new THREE.MeshStandardMaterial({ map: stoneTex(30, 9, 42), roughness: 0.95 });
  const glowTex = canvasTex(64, 64, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (let k = 0; k <= 10; k++) gr.addColorStop(k / 10, `rgba(255,255,255,${0.5 * (1 - k / 10) ** 2.4})`); c.fillStyle = gr; c.fillRect(0, 0, w, w); });
  const shrine = (perk, imgId, modelId, color, x, z, nx, nz) => {
    const g = new THREE.Group();
    let held = null;
    const cast = inMoon(x, z, 1);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.6), [altarSide, altarSide, altarSide, altarSide, altarMat, altarSide]);
    altar.position.set(0, 0.425, 0.1); altar.castShadow = cast; altar.receiveShadow = true; g.add(altar);
    const im = A.img[imgId].image;
    const steleTex = canvasTex(256, 384, (c, W, H) => {
      c.fillStyle = '#4d4338'; c.fillRect(0, 0, W, H); speckle(c, 0, 0, W, H, 3000, 0.2);
      c.fillStyle = color; c.fillRect(18, 18, W - 36, H - 36); c.fillStyle = '#0d0907'; c.fillRect(28, 28, W - 56, H - 56);
      const s = Math.min((W - 64) / im.width, (H - 64) / im.height); c.drawImage(im, W / 2 - (im.width * s) / 2, H / 2 - (im.height * s) / 2, im.width * s, im.height * s);
    });
    const stele = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.14), [altarSide, altarSide, altarSide, altarSide, new THREE.MeshStandardMaterial({ map: steleTex, roughness: 0.8, emissive: '#ffffff', emissiveMap: steleTex, emissiveIntensity: 0.18 }), altarSide]);
    stele.position.set(0, 1.6, -0.2); stele.castShadow = cast; stele.receiveShadow = true; g.add(stele);
    if (modelId && A.models[modelId]) {
      const o = A.models[modelId].clone(true), sz = A.meta.models[modelId].size, s = 0.42 / Math.max(sz[0], sz[1], sz[2]);
      o.scale.setScalar(s); o.position.set(0, 0.85, 0.12);
      if (modelId === 'bowl') o.rotation.x = Math.PI;
      { o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o); o.position.y += 0.85 - bb.min.y; }
      o.traverse((c) => { if (c.isMesh) { c.material = emissiveMat(c.material, color, 0.25); c.castShadow = cast; } });
      g.add(o); held = o;
    }
    const gl = new THREE.Sprite(softGlow(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0.9));
    gl.scale.setScalar(1.6); gl.position.set(0, 1.15, 0.05); g.add(gl);
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(nx, nz); add(g);
    paintCircle(M.grid, x + nx * 0.1, z + nz * 0.1, 0.65, 0);
    const v = vlight(color, 4, 4, 2); v.position.set(x + nx * 0.9, 1.8, z + nz * 0.9);
    M.shrines.push({ perk, pos: new V3(x + nx * 1.1, 0, z + nz * 1.1), base: new V3(x, 0, z), glow: gl, color, model: modelId, held });
  };
  shrine('breath', 'maize_p', 'maize', '#e0b45a', -17, 5.55, 0, -1);
  shrine('quick', 'monkey_p', 'monkey', '#3fa860', -17, -23.55, 0, 1);
  { const a = -2.3, r = 9.45; shrine('stone', 'bowl_p', 'bowl', '#c8372a', Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a)); }
  shrine('run', 'raptor_p', 'raptor', '#6a8ad8', 3.55, 23.4, -1, 0);
  shrine('fang', 'fanged_p', 'fanged', '#e08a2a', 16.5, -5.55, 0, 1);
  shrine('store', 'q_qero', 'qero', '#d9702a', -17.1, 10.45, 0, 1);

  // ---- the quest: three ancient incense burners (incensarios), each beside a photo of the real one
  const flameMesh = (s) => {
    const m = new THREE.Object3D();
    m.userData = { isFlame: true, baseScale: s };
    return m;
  };
  M.bowls = [];
  const burner = (imgId, x, z, nx, nz) => {
    const cast = inMoon(x, z, 1);
    const st = mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.75, 16), plinthMat, cast, true); st.position.set(x, 0.375, z);
    const b = mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.42, 16), new THREE.MeshStandardMaterial({ color: '#5b3420', roughness: 0.85 }), cast, true); b.position.set(x, 0.96, z);
    const coals = mesh(new THREE.CircleGeometry(0.36, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a1408', emissive: '#ff4a10', emissiveIntensity: 0.4 })); coals.position.set(x, 1.12, z);
    const fl = add(flameMesh(2.2)); fl.position.set(x, 1.5, z);
    const pl = vlight('#ff9040', 14, 14, 1.6); pl.position.set(x, 2.0, z);
    // the real incensario's photo on a stand behind it
    const t = A.img[imgId]; if (t) {
      const ar = t.image.width / t.image.height, h = 1.1, w = h * ar;
      const st2 = mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), frameMat, cast, true); st2.position.set(x - nx * 1.1, 1.7, z - nz * 1.1); st2.rotation.y = Math.atan2(nx, nz);
      const pic = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.3 }));
      pic.position.set(x - nx * 1.06, 1.7, z - nz * 1.06); pic.rotation.y = Math.atan2(nx, nz);
      const post = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8), brassMat, cast); post.position.set(x - nx * 1.12, 0.575, z - nz * 1.12);
      M.offerings.push({ id: imgId, pos: new V3(x + nx * 0.5, 0, z + nz * 0.5), look: new V3(x - nx * 1.06, 1.7, z - nz * 1.06), meta: A.meta.images[imgId] });
      block(x - nx * 1.1 - 0.3, z - nz * 1.1 - 0.3, x - nx * 1.1 + 0.3, z - nz * 1.1 + 0.3);
    }
    paintCircle(M.grid, x, z, 0.55, 0);
    const o = { fl, pl, ph: rnd() * 10, base: 14, pos: new V3(x, 0, z), baseScale: 2.2 };
    M.flames.push(o); M.bowls.push(o);
  };
  burner('c_tlaloc', -4, -20.5, 0, 1);                // Colima: the Tlaloc rain-face burner
  burner('serpent', -5.6, 5.6, 0.707, -0.707);      // the rotunda: the Aztec coiled-serpent burner
  burner('y_censer', 15, 22.4, 0, -1);                // Maya: the modelled deity-face censer

  // ---- the traps: a lever on the wall either side of four doorways (game.js runs them). `fire` = a grille of gas flames
  // across the opening; `drop` = the shutter itself comes down on whoever is under it.
  M.traps = [];
  const plateMat = new THREE.MeshStandardMaterial({ color: '#8f3a22', roughness: 0.5, metalness: 0.3 });
  const trapPlate = {};
  const trap = (kind, id, cost, levers) => {
    const d = M.doors.find((q) => q.id === id), t = { kind, id, cost, door: d, levers: [], flames: [], light: null };
    for (const [x, z, nx, nz] of levers) {
      const ry = Math.atan2(nx, nz), g = new THREE.Group(), cast = false;
      g.position.set(x, 1.3, z); g.rotation.y = ry; add(g);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.1), plateMat); box.position.z = 0.05; g.add(box);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.012), darkMat); slot.position.set(0, -0.02, 0.104); g.add(slot);
      const arm = new THREE.Group(); arm.position.set(0, -0.02, 0.1); arm.rotation.x = -0.75; g.add(arm); // up = ready; game.js throws it down
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8).rotateX(Math.PI / 2), brassMat); rod.position.z = 0.12; arm.add(rod);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), darkMat); knob.position.z = 0.25; arm.add(knob);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.02), null); lamp.position.set(0, 0.17, 0.105); g.add(lamp);
      const plate = trapPlate[kind] ||= new THREE.MeshStandardMaterial({ map: signTex(kind === 'fire' ? 'FIRE' : 'SHUTTER'), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.3 }); plate.emissiveMap = plate.map;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62 * 192 / 1024), plate); sg.position.set(0, 0.32, 0.02); g.add(sg);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } });
      t.levers.push({ pos: new V3(x + nx * 0.8, 0, z + nz * 0.8), at: new V3(x, 1.3, z), arm, lamp });
    }
    if (kind === 'fire') {
      const grille = mesh(new THREE.BoxGeometry(d.alongX ? 0.34 : 2.9, 0.02, d.alongX ? 2.9 : 0.34), darkMat, false, true); grille.position.set(d.pos.x, 0.012, d.pos.z);
      for (let k = 0; k < 9; k++) { const b = mesh(new THREE.BoxGeometry(d.alongX ? 0.3 : 0.05, 0.02, d.alongX ? 0.05 : 0.3), brassMat, false, true); const o = -1.28 + k * 0.32; b.position.set(d.pos.x + (d.alongX ? 0 : o), 0.022, d.pos.z + (d.alongX ? o : 0)); }
      for (let k = 0; k < 7; k++) {
        const o = -1.26 + k * 0.42, fl = add(flameMesh(3.4)); fl.position.set(d.pos.x + (d.alongX ? (k % 2 ? 0.12 : -0.12) : o), 0.72, d.pos.z + (d.alongX ? o : (k % 2 ? 0.12 : -0.12))); fl.visible = false;
        const f = { fl, ph: rnd() * 10, k: 0, trap: true }; M.flames.push(f); t.flames.push(f);
      }
      t.light = vlight('#ff8a3a', 0, 11, 1.5); t.light.position.set(d.pos.x, 1.5, d.pos.z);
    }
    M.traps.push(t);
  };
  trap('drop', 20, 500, [[-23.86, 6, 0, -1], [-23.86, 10, 0, 1]]);              // highlands ↔ hall of empires
  trap('fire', 21, 1000, [[-14, 17.1, -1, 0], [-12, 17.1, 1, 0]]);              // hall of empires ↔ nazca
  { const a = 0.235, r = 9.97; trap('fire', 15, 1000, [[Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a)], [14, 2.0, 1, 0]]); } // rotunda ↔ chavín
  trap('drop', 16, 500, [[4, -17.0, -1, 0], [6, -17.0, 1, 0]]);                 // colima ↔ moche

  // ---- the Shell Lord's spots (the first is where he starts)
  const face = (x, z, cx, cz) => Math.atan2(cx - x, cz - z);
  M.boxSpots = [
    { zone: 4, pos: new V3(4.95, 0, -4.95), yaw: face(4.95, -4.95, 0, 0) },
    { zone: 5, pos: new V3(22.4, 0, -14.4), yaw: face(22.4, -14.4, 15, -19) },
    { zone: 6, pos: new V3(-10.2, 0, 24.3), yaw: face(-10.2, 24.3, -4, 19) },
    { zone: 7, pos: new V3(22.4, 0, 23.8), yaw: face(22.4, 23.8, 15, 19) },
    { zone: 3, pos: new V3(2.4, 0, -14.2), yaw: face(2.4, -14.2, -4, -19) },
    { zone: 9, pos: new V3(-28.2, 0, 24.2), yaw: face(-28.2, 24.2, -22, 18) },
  ];
  M.boxPos = M.boxSpots[0].pos.clone(); M.boxYaw = M.boxSpots[0].yaw;
  M.capMat = capMat;
  M.lanzonPos = new V3(27.9, 0, 0); // in front of the rope

  // ---- outside: night sky (seen through the oculus and the skylights) and the moon
  const skyM = add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#05070f') }, hor: { value: new THREE.Color('#1b2436') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, hor; varying vec3 vP; void main(){ float h = max(vP.y, 0.0); gl_FragColor = vec4(mix(hor, top, pow(h, 0.5)), 1.0); }',
  })));
  skyM.renderOrder = -2;
  {
    const n = 1500, p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const u = rnd() * TAU, v = rr(0.2, 1), r = 850, cv = Math.sqrt(1 - v * v); p.set([Math.cos(u) * cv * r, v * r, Math.sin(u) * cv * r], k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
    const moon = add(new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), new THREE.MeshBasicMaterial({ color: '#f4efe0', fog: false })));
    moon.position.copy(MOON).multiplyScalar(600);
  }
  // ---- light: dim night air inside, the moon through the glass
  M.hemi = new THREE.HemisphereLight('#7a88a8', '#241c14', 0.85); scene.add(M.hemi);
  const moonL = new THREE.DirectionalLight('#a9bdf0', 2.2);
  moonL.position.copy(MOON).multiplyScalar(80); moonL.target.position.set(0, 0, 0);
  moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048);
  Object.assign(moonL.shadow.camera, { left: -34, right: 34, top: 28, bottom: -28, near: 10, far: 160 });
  moonL.shadow.bias = -0.0006; moonL.shadow.normalBias = 0.04;
  scene.add(moonL, moonL.target);
  M.moonDirLight = moonL; M.moonLow = { light: moonL, high: 2.2, low: 0.12 }; // without shadows (LOW graphics) the moon would light every floor
  scene.fog = new THREE.Fog('#0b0d14', 26, 140);

  // ---- the displays, finished: one mesh per gallery's pieces, one label sheet per gallery, the track-light heads
  for (const [key, list] of Object.entries(shown)) {
    const [room, open] = key.split('|'); // the solid pieces are closed shells; only openwork is cut by its photo's outline
    const t = A.atlas[room]; if (!t) continue;
    const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: open ? 0.5 : 0, roughness: 0.62, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.2 });
    const m = mesh(mergeGeometries(list), mat, room === 'rotunda', true); m.name = 'display_' + key;
    list.forEach((g) => g.dispose());
  }
  if (shadows.length) {
    const st = canvasTex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(0.55, 'rgba(0,0,0,0.35)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }, [1, 1]);
    const sm = mesh(mergeGeometries(shadows), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false, false);
    sm.renderOrder = 1; shadows.forEach((g) => g.dispose());
  }
  for (const [room, list] of Object.entries(labels)) {
    const cols = 4, CW = 256, CH = 96, rows = Math.ceil(list.length / cols);
    const tex = canvasTex(cols * CW, rows * CH, (g) => {
      list.forEach(({ o }, k) => {
        const x = (k % cols) * CW, y = Math.floor(k / cols) * CH;
        g.fillStyle = '#efebe2'; g.fillRect(x + 2, y + 2, CW - 4, CH - 4);
        g.fillStyle = '#1b1814'; g.textBaseline = 'top'; g.font = '600 17px Georgia, serif';
        const words = (o.title || '').split(' '); let line = '', ly = y + 9, lines = 0;
        for (const wd of words) { if (g.measureText(line + wd).width > CW - 24 && line) { g.fillText(line.trim(), x + 12, ly); ly += 20; line = ''; if (++lines === 2) break; } line += wd + ' '; }
        if (lines < 2 && line) g.fillText(line.trim(), x + 12, ly);
        g.fillStyle = '#5a5248'; g.font = 'italic 14px Georgia, serif'; g.fillText(`${o.culture || ''}${o.date ? ' · ' + o.date : ''}`.slice(0, 40), x + 12, y + 54);
        g.font = '12px Arial, sans-serif'; g.fillText(o.accession || '', x + 12, y + 74);
      });
    }, [1, 1]);
    const geos = list.map(({ x, y, z, ry, tilt }, k) => {
      const w = tilt ? 0.17 : 0.22, p = new THREE.PlaneGeometry(w, w * CH / CW);
      const c = k % cols, r = Math.floor(k / cols), uv = p.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (c + uv.getX(i)) / cols, 1 - (r + 1 - uv.getY(i)) / rows);
      p.rotateX(tilt); p.rotateY(ry); p.translate(x, y + (tilt ? 0.02 : 0), z); return p;
    });
    mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.05 }), false, true);
  }
  if (cans.length) {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.065, 0.2, 10).translate(0, -0.06, 0), canMat, cans.length);
    cans.forEach((mx, k) => im.setMatrixAt(k, mx)); add(im);
  }
  for (const [x, z, nx, nz] of STORES) { const s = mesh(new THREE.PlaneGeometry(0.8, 0.2), staffMat, false, false); s.position.set(x - nx * 0.02, 2.25, z - nz * 0.02); s.rotation.y = Math.atan2(-nx, -nz); }
  for (const [zn, [x0, z0, x1, z1]] of Object.entries(R)) { const h = +zn === 8 ? HALL_H : GAL_H; secCam(x0 + 0.3, z0 + 0.3, h); secCam(x1 - 0.3, z1 - 0.3, h); }

  M.update = () => {};

  // ---- gaps too narrow for a body (one 50 cm cell, beside a burner or behind a pedestal) aren't floor: guardians used to
  // be routed through them and wedge there. A cell stays walkable only if it is part of a clear 1 m square.
  {
    const g = M.grid, was = g.slice(), W = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && was[j * GW + i] > 0;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (was[j * GW + i] > 0) {
      let fits = false;
      for (const a of [-1, 0]) for (const b of [-1, 0]) fits ||= W(i + a, j + b) && W(i + a + 1, j + b) && W(i + a, j + b + 1) && W(i + a + 1, j + b + 1);
      if (!fits) g[j * GW + i] = 0;
    }
    // ... and only if a body can walk there from the start: pockets behind pedestals would be places nothing can reach you
    // (counting the Shell Lord as standing on all of his places: he used to close off a pocket behind him, with you in it)
    const lord = new Uint8Array(GW * GH);
    for (const b of M.boxSpots) for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (Math.hypot(GX0 + (i + 0.5) * CELL - b.pos.x, GZ0 + (j + 0.5) * CELL - b.pos.z) < 0.95) lord[j * GW + i] = 1;
    const on = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && g[j * GW + i] > 0 && !lord[j * GW + i], seen = new Uint8Array(GW * GH), q = [cj(M.start.z) * GW + ci(M.start.x)];
    seen[q[0]] = 1;
    for (const k of q) {
      const i = k % GW, j = (k / GW) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = (j + dj) * GW + i + di;
        if (!on(i + di, j + dj) || seen[n]) continue;
        if (di ? !((on(i, j - 1) && on(i + di, j - 1)) || (on(i, j + 1) && on(i + di, j + 1))) : !((on(i - 1, j) && on(i - 1, j + dj)) || (on(i + 1, j) && on(i + 1, j + dj)))) continue;
        seen[n] = 1; q.push(n);
      }
    }
    for (let k = 0; k < g.length; k++) if (!seen[k] && !lord[k]) g[k] = 0;
  }

  // ---- walk queries
  M.cell = (x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : M.grid[j * GW + i]; };
  M.doorOpen = {};
  M.walkVal = (v) => v >= 1 && v <= 9 ? true : v >= 10 ? !!M.doorOpen[v] : false;
  M.walkable = (x, z) => M.walkVal(M.cell(x, z));

  // ---- the rooms and their challenges. A room's shutters can only be opened from inside it once its challenge is beaten.
  // Each one can always be finished with what the room itself has. kind: kill, head (shots that hit a head), melee,
  // hold (stand in the room while a round is on), plank (reseal barricades), study (find the glowing pieces),
  // streak (breaks in a row without being hit), near (breaks within r metres of a point)
  M.rooms = {
    1: { name: 'Andean Highlands', sub: 'the guardians of the high valleys wake', kind: 'kill', goal: 6, text: 'Break 6 guardians in this room' },
    2: { name: 'Jalisco', sub: 'the seated figures of the shaft tombs wake', kind: 'head', goal: 8, text: 'Land 8 head shots' },
    3: { name: 'Colima', sub: 'the dogs that guide the dead wake, and a musician', kind: 'melee', goal: 5, text: 'Break 5 guardians with your club <b>(V)</b>' },
    4: { name: 'Great Rotunda', sub: 'the Shell Lord keeps his court · the stone figures wake', kind: 'hold', goal: 45, unit: ' s', text: 'Hold your ground under the dome for 45 seconds' },
    5: { name: 'Moche', sub: 'the Ai Apaec crabs of the north coast wake', kind: 'plank', goal: 6, text: 'Put 6 planks back on the broken doorways' },
    6: { name: 'Nazca', sub: 'the painted jars wake, and a warrior with his darts', kind: 'study', goal: 3, text: 'Find the 3 glowing pieces and study them' },
    7: { name: 'Maya', sub: 'the three-part effigy wakes', kind: 'streak', goal: 6, text: 'Break 6 guardians in a row without being hit' },
    8: { name: 'Chavín Hall', sub: 'a cast of the Lanzón stands at the far end', kind: 'near', goal: 8, r: 9, at: new V3(29.65, 0, 0), text: 'Break 8 guardians close to the Lanzón' },
    9: { name: 'Hall of Empires', sub: 'the jars and the llamas of the Wari wake', kind: 'trap', goal: 5, text: 'Break 5 guardians with the traps in this hall’s two doorways' },
  };
  // a lamp over each side of every shutter: red while that room's challenge stands, green once it is beaten
  const lampGeo = new THREE.BoxGeometry(0.42, 0.07, 0.03);
  M.lampRed = new THREE.MeshBasicMaterial({ color: '#ff3a20' }); M.lampGreen = new THREE.MeshBasicMaterial({ color: '#4dff7a' });
  for (const t of M.traps) for (const l of t.levers) l.lamp.material = M.lampGreen;
  for (const d of M.doors) {
    d.lamps = [-1, 1].map((s) => {
      const nx = d.alongX ? s : 0, nz = d.alongX ? 0 : s;
      const m = mesh(lampGeo, M.lampRed, false, false);
      m.position.set(d.pos.x + nx * 0.19, PASS_H - 0.14, d.pos.z + nz * 0.19); m.rotation.y = d.alongX ? Math.PI / 2 : 0;
      return { mesh: m, room: M.cell(d.pos.x + nx, d.pos.z + nz) };
    });
    d.sides = d.lamps.map((l) => l.room); // the two rooms it joins
  }

  Object.assign(M, {
    id: 'museum', CELL, GX0, GZ0, GW, GH,
    zoneOpen0: [false, true, false, false, false, false, false, false, false, false],
    zoneOpen: [false, true, false, false, false, false, false, false, false, false],
    // each gallery's pieces: they join the hunt once the gallery is open
    roster: [
      { zone: 1, types: ['cape', 'headdress', 'driver', 'flutist'] }, { zone: 2, types: ['seated', 'warrior'] }, { zone: 3, types: ['dog', 'dog2', 'colpan'] }, { zone: 4, types: ['mezcala', 'zapo'] },
      { zone: 5, types: ['crab', 'crab2', 'crab3', 'crab4', 'piper'] }, { zone: 6, types: ['nazca', 'darter'] }, { zone: 7, types: ['tank'] },
      { zone: 9, types: ['warijar', 'camelid'] },
    ],
    solids: [{ x: 30, z: 0, r: 0.5, h: 4.6 }], solidH: 99, mist: 0,
    lanzonZone: 8, lanzonBlade: new V3(29.65, 0, 0), lanzonFace: new V3(-1, 0, 0), lanzonH: 4.6,
    arena: new V3(0, 0, 0), arenaR: ROT_R, questZone: 4, bossType: 'janus',
    fog: { color: '#0b0d14', near: 26, far: 140 },
    story: {
      bowls: 'Incense burners lit', bowlsCold: 'The Two-Faced Shaman sleeps. Light the three incense burners first.',
      hint: ['THE INCENSE BURNERS ARE COLD', 'break guardians beside the three incensarios to feed them souls'],
      lit: 'AN INCENSE BURNER SMOKES', wake: ['THE SHAMAN STIRS', 'wake the Two-Faced Shaman on its pedestal in the rotunda — if you dare'],
      call: 'Press <b>E</b> to wake the Two-Faced Shaman — <i>every gallery will be locked until it falls</i>', callHud: '<b>Wake the Two-Faced Shaman</b> in the rotunda',
      boss: 'THE TWO-FACED SHAMAN', bossSub: 'it looks both ways: there is no way out', rage: 'THE SHAMAN TURNS ITS OTHER FACE',
      broken: ['THE SHAMAN IS BROKEN', 'dawn is coming'], bestWon: 'the Shaman broken',
      pauseWon: 'You broke the Two-Faced Shaman. Now see how long you last until the doors open.',
      pauseCall: 'The incense burns: wake the Two-Faced Shaman on its pedestal in the rotunda.',
      pauseLight: (n) => `The way out: light the three incense burners (in the Colima gallery, the rotunda and the Maya gallery) by breaking guardians beside them (${n}/3 lit), then wake the Two-Faced Shaman and break it.`,
      pauseStart: 'Beat the challenge of the room you are in and its shutters unlock: then buy your way through. Every gallery you open wakes its pieces.',
      overSub: (r) => `You survived ${r < 1 ? 'no' : r} round${r === 1 ? '' : 's'} in the museum after dark.`,
    },
  });
  return M;
}
