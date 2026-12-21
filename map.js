// The map: Chavín de Huántar at night, after the real site in the Peruvian Andes.
//  1. Galería de las Ofrendas — the long, low stone gallery under the Old Temple where excavators found
//     hundreds of smashed offering vessels. Side chambers hold offerings (museum scans); five sealed
//     doorways are where the guardians break through.
//  2. Plaza Circular Hundida — the sunken circular plaza, its stone walls set with photographs of carved stone
//     objects from the collection. Guardians rise from the ground.
//  3. The Lanzón gallery — a narrow cruciform passage around the Lanzón, the carved granite blade-shaped
//     idol at the heart of the temple.
// Outside: the U-shaped Old Temple with its tenon heads, the Black-and-White Portal, the Cordillera Blanca.
import * as THREE from 'three';

const V3 = THREE.Vector3;
export const CELL = 0.5, GX0 = -24, GZ0 = -32, GW = 200, GH = 108; // walk grid: x -24..76, z -32..22
const TAU = Math.PI * 2;
const GAL_H = 2.7; // gallery ceiling: everything underground stays below the terrace at 2.8 m

// seeded random so the map looks the same every time
let seed = 1234567;
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rr = (a, b) => a + rnd() * (b - a);

// ------------------------------------------------------------------ textures
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16; // the renderer clamps this to what the GPU allows
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  return t;
}

// Fast procedural bump/roughness map derived from an existing canvas texture (for relief under torchlight)
export function bumpTex(src, filter = 'grayscale(1) contrast(1.8)', invert = false) {
  const im = src.image;
  const t = canvasTex(im.width, im.height, (g, w, h) => {
    g.filter = filter;
    g.drawImage(im, 0, 0);
    g.filter = 'none';
    if (invert) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
  });
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  t.repeat.copy(src.repeat);
  return t;
}

const _emCache = new Map();
export function emissiveMat(src, color, intensity) {
  const key = src.uuid + '|' + color + '|' + intensity;
  let m = _emCache.get(key);
  if (!m) {
    m = src.clone();
    m.emissive = new THREE.Color(color);
    m.emissiveMap = m.map;
    m.emissiveIntensity = intensity;
    _emCache.set(key, m);
  }
  return m;
}

// Build instanced meshes for a repeated GLB template (e.g. tenon heads, strombus trumpets)
export function instanceModel(scene, tpl, matsFn, matrices, cast = false, recv = true) {
  if (!tpl || !matrices.length) return;
  tpl.updateMatrixWorld(true);
  const m4 = new THREE.Matrix4();
  tpl.traverse((c) => {
    if (!c.isMesh) return;
    const mat = matsFn ? matsFn(c.material) : c.material;
    const im = new THREE.InstancedMesh(c.geometry, mat, matrices.length);
    for (let k = 0; k < matrices.length; k++) { m4.multiplyMatrices(matrices[k], c.matrixWorld); im.setMatrixAt(k, m4); }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = cast; im.receiveShadow = recv;
    scene.add(im);
  });
}

export function speckle(g, x, y, w, h, n, a = 0.18) {
  for (let i = 0; i < n; i++) {
    const l = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${l},${l},${l},${rnd() * a})`;
    g.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
  }
}

// one cut stone, wrapped across the texture edge
export function stone(g, W, x, y, w, h, hue, sat, lit) {
  for (const ox of [0, -W]) {
    const X = x + ox;
    if (X + w < 0 || X > W) continue;
    const L = lit + rr(-6, 6);
    const gr = g.createLinearGradient(X, y, X + w * 0.3, y + h);
    gr.addColorStop(0, `hsl(${hue + rr(-4, 4)},${sat}%,${L + 4}%)`);
    gr.addColorStop(1, `hsl(${hue + rr(-4, 4)},${sat}%,${L - 5}%)`);
    g.fillStyle = gr;
    g.beginPath(); g.roundRect(X + 2, y + 2, w - 4, h - 4, 5); g.fill();
    g.fillStyle = 'rgba(255,245,230,.12)'; g.fillRect(X + 4, y + 3, w - 8, 3);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X + 4, y + h - 6, w - 8, 3);
    speckle(g, X + 2, y + 2, w - 4, h - 4, (w * h) / 60);
  }
}

// Chavín masonry: a row of big ashlars, then a row of thin flat slabs, repeating. 512 px = 2 m.
export function masonryTex(hue, sat, lit, mortar) {
  return canvasTex(512, 512, (g, W) => {
    g.fillStyle = mortar; g.fillRect(0, 0, W, W);
    let y = 0;
    for (const [h, lo, hi, d] of [[188, 120, 230, 0], [68, 36, 80, -8], [188, 130, 250, 0], [68, 40, 90, -8]]) {
      let x = rr(0, 60);
      const x0 = x;
      while (x < x0 + W) { const w = Math.min(rr(lo, hi), x0 + W - x); if (w > 12) stone(g, W, x % W, y, w, h, hue, sat, lit + d); x += w; }
      y += h;
    }
  });
}

export function flagTex() { // 512 px = 3 m
  return canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#2a221c'; g.fillRect(0, 0, W, W);
    let y = 0;
    while (y < W) {
      const h = Math.min(rr(70, 130), W - y); let x = rr(0, 80); const x0 = x;
      while (x < x0 + W) { const w = Math.min(rr(80, 170), x0 + W - x); if (w > 15) stone(g, W, x % W, y, w, h, 30, 12, 38); x += w; }
      y += h;
    }
    g.fillStyle = 'rgba(30,20,10,.25)'; // grime
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rnd() * W, rnd() * W, rr(10, 50), 0, TAU); g.fill(); }
  });
}

let _flameTexs = null;
export function flameTexs() {
  if (_flameTexs) return _flameTexs;
  const flameTex = canvasTex(64, 128, (g, w, h) => {
    g.save(); g.translate(w / 2, h * 0.72); g.scale(1, 2.3);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    gr.addColorStop(0, 'rgba(255,246,210,1)'); gr.addColorStop(0.25, 'rgba(255,200,110,.95)'); gr.addColorStop(0.55, 'rgba(255,120,40,.55)'); gr.addColorStop(1, 'rgba(200,50,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, w / 2, 0, Math.PI * 2); g.fill(); g.restore();
  });
  const haloTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,170,90,.9)'); gr.addColorStop(0.3, 'rgba(255,120,50,.3)'); gr.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  return (_flameTexs = { flameTex, haloTex });
}

function slabCeilTex() { // long roof slabs spanning the gallery
  return canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#16110d'; g.fillRect(0, 0, W, W);
    let x = 0;
    while (x < W) { const w = Math.min(rr(90, 150), W - x); for (let k = 0; k < 2; k++) stone(g, W, x, k * 256, w, 256 + 2, 28, 12, 36); x += w; }
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let i = 0; i < 14; i++) g.fillRect(rnd() * W, 0, rr(10, 40), W); // soot
  });
}

function adobeTex() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#8a6342'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${200 + rnd() * 40},${170 + rnd() * 30},90,${rr(0.15, 0.4)})`; g.lineWidth = 1; const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = rr(4, 12); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    speckle(g, 0, 0, w, h, 500, 0.2);
    g.strokeStyle = 'rgba(40,25,15,.6)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  });
}

// ---- carving in relief: draw the motif in white on a mask, then press it into the stone
export function relief(g, w, h, draw, depth = 3) {
  const m = document.createElement('canvas'); m.width = w; m.height = h;
  const mg = m.getContext('2d');
  mg.strokeStyle = mg.fillStyle = '#fff'; mg.lineCap = mg.lineJoin = 'round';
  draw(mg);
  const tint = (c) => { const t = document.createElement('canvas'); t.width = w; t.height = h; const tg = t.getContext('2d'); tg.drawImage(m, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = c; tg.fillRect(0, 0, w, h); return t; };
  g.drawImage(tint('rgba(255,240,215,.45)'), depth, depth); // lit lower edge of the groove
  g.drawImage(tint('rgba(18,10,6,.8)'), 0, 0); // the groove
  g.drawImage(tint('rgba(60,40,28,.5)'), depth * 0.6, depth * 0.6);
}

// ---- carve museum photos into stone: the painted or incised lines of a real object become grooves.
// parts: [{ im, x, y, w, h }] in fractions of the texture. Nothing here is drawn by hand: every line comes from a photo.
export function carveTex(W, H, parts, { hue = 32, sat = 8, lit = 50, pigment = 0.1, depth = 4, round = false } = {}) {
  let grooveMask = null;
  const tex = canvasTex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, `hsl(${hue},${sat}%,${lit - 9}%)`); gr.addColorStop(0.5, `hsl(${hue},${sat}%,${lit + 3}%)`); gr.addColorStop(1, `hsl(${hue},${sat}%,${lit - 10}%)`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    speckle(g, 0, 0, W, H, (W * H) / 40, 0.22);
    const p = document.createElement('canvas'); p.width = W; p.height = H; const pg = p.getContext('2d');
    for (const q of parts) {
      const aw = q.w * W, ah = q.h * H, s = Math.min(aw / q.im.width, ah / q.im.height), dw = q.im.width * s, dh = q.im.height * s;
      pg.save(); pg.beginPath();
      if (round) pg.arc(W / 2, H / 2, Math.min(aw, ah) / 2, 0, TAU); else pg.rect(q.x * W, q.y * H, aw, ah);
      pg.clip(); pg.drawImage(q.im, q.x * W + (aw - dw) / 2, q.y * H + (ah - dh) / 2, dw, dh); pg.restore();
    }
    // the lines: pixels darker than their neighbourhood, on a contrast-stretched grey copy so faded cloths still carve
    const k2 = document.createElement('canvas'); k2.width = W; k2.height = H; const kg = k2.getContext('2d');
    kg.filter = 'grayscale(1) contrast(2.4)'; kg.drawImage(p, 0, 0);
    const b = document.createElement('canvas'); b.width = W; b.height = H; const bg = b.getContext('2d');
    bg.filter = `blur(${Math.max(3, Math.round(W / 64))}px)`; bg.drawImage(k2, 0, 0);
    const A = kg.getImageData(0, 0, W, H).data, B = bg.getImageData(0, 0, W, H).data;
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); const md = mg.createImageData(W, H);
    for (let i = 0; i < A.length; i += 4) {
      if (A[i + 3] < 8) continue;
      const L = A[i] * 0.3 + A[i + 1] * 0.59 + A[i + 2] * 0.11, Lb = B[i] * 0.3 + B[i + 1] * 0.59 + B[i + 2] * 0.11;
      const e = Math.max(0, Math.min(1, (Lb - L - 6) / 22));
      md.data[i] = md.data[i + 1] = md.data[i + 2] = 255; md.data[i + 3] = e * 255;
    }
    mg.putImageData(md, 0, 0);
    grooveMask = m;
    if (pigment > 0) { g.globalAlpha = pigment; g.globalCompositeOperation = 'multiply'; g.drawImage(p, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    relief(g, W, H, (mm) => { mm.drawImage(m, 0, 0); mm.drawImage(m, 0, 0); }, depth);
  });
  // Attach physical groove height map so torchlight and moonbeams graze every carved Chavín line in 3D
  const bt = canvasTex(W, H, (bg) => {
    bg.fillStyle = '#cfcfcf'; bg.fillRect(0, 0, W, H);
    const t = document.createElement('canvas'); t.width = W; t.height = H; const tg = t.getContext('2d');
    tg.drawImage(grooveMask, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#181818'; tg.fillRect(0, 0, W, H);
    bg.drawImage(t, 0, 0);
  });
  bt.colorSpace = THREE.NoColorSpace;
  tex.userData.bump = bt;
  return tex;
}

export function stoneTex(hue, sat, lit) {
  return canvasTex(256, 256, (g, W) => {
    g.fillStyle = `hsl(${hue},${sat}%,${lit}%)`; g.fillRect(0, 0, W, W);
    speckle(g, 0, 0, W, W, 5000, 0.3);
    for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(0,0,0,${rr(0.05, 0.2)})`; g.lineWidth = rr(1, 3); g.beginPath(); g.moveTo(rnd() * W, rnd() * W); g.lineTo(rnd() * W, rnd() * W); g.stroke(); }
  });
}

// ------------------------------------------------------------------ geometry helpers
export function quadGeo(ax, az, bx, bz, y0, y1, us = 2, vs = 2, u0 = 0) {
  const len = Math.hypot(bx - ax, bz - az);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0 / us, y0 / vs, (u0 + len) / us, y0 / vs, (u0 + len) / us, y1 / vs, u0 / us, y1 / vs], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
export function flatGeo(x0, z0, x1, z1, y, s = 3, down = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([x0 / s, -z0 / s, x1 / s, -z0 / s, x1 / s, -z1 / s, x0 / s, -z1 / s], 2));
  g.setIndex(down ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  return g;
}
export function arcGeo(cx, cz, r, a0, a1, y0, y1, us, vs, inward = true) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.06));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, u = (a * r) / us;
    pos.push(x, y0, z, x, y1, z); uv.push(u, y0 / vs, u, y1 / vs);
    if (i < n) { const b = i * 2; inward ? idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) : idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ build
export function buildMap(scene, A) {
  const M = {
    grid: new Uint8Array(GW * GH), // 0 solid, 1..3 zone, 10+ door
    windows: [], rises: [], doors: [], wallbuys: [], flames: [], offerings: [], lights: [],
    start: { x: -13, z: 0, yaw: -Math.PI / 2 },
    zoneOpen: [false, true, false, false, false, false, false, false, false],
  };
  const vis = new Float32Array(GW * GH); // 0 solid, -1 open sky, h = room ceiling height
  const ci = (x) => Math.floor((x - GX0) / CELL), cj = (z) => Math.floor((z - GZ0) / CELL);
  M.ci = ci; M.cj = cj;
  const paint = (arr, x0, z0, x1, z1, v) => { for (let j = cj(z0); j < cj(z1); j++) for (let i = ci(x0); i < ci(x1); i++) arr[j * GW + i] = v; };
  const paintCircle = (arr, cx, cz, r, v) => { for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL; if (Math.hypot(x - cx, z - cz) < r) arr[j * GW + i] = v; } };
  const add = (o) => { scene.add(o); return o; };
  const mesh = (geo, mat, cast = false, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return add(m); };

  // ---- materials (with procedural relief bump & roughness maps so torchlight and moonbeams catch real stone depth)
  const wallTex = masonryTex(32, 12, 44, '#1d1712');
  const wallBump = bumpTex(wallTex, 'grayscale(1) contrast(2.0)');
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: wallBump, bumpScale: 0.032, roughness: 0.92, side: THREE.DoubleSide });
  const darkTex = masonryTex(220, 6, 30, '#0d0c0c');
  const darkWallMat = new THREE.MeshStandardMaterial({ map: darkTex, bumpMap: bumpTex(darkTex, 'grayscale(1) contrast(2.0)'), bumpScale: 0.032, roughness: 0.88, side: THREE.DoubleSide });
  const flTex = flagTex();
  const flBump = bumpTex(flTex, 'grayscale(1) contrast(1.8)');
  const flRough = bumpTex(flTex, 'grayscale(1) contrast(1.6)', true);
  const floorMat = new THREE.MeshStandardMaterial({ map: flTex, bumpMap: flBump, bumpScale: 0.024, roughnessMap: flRough, roughness: 0.85 });
  const clTex = slabCeilTex();
  const ceilMat = new THREE.MeshStandardMaterial({ map: clTex, bumpMap: bumpTex(clTex, 'grayscale(1) contrast(1.8)'), bumpScale: 0.03, roughness: 0.96, side: THREE.DoubleSide });
  const facTex = masonryTex(30, 12, 50, '#2a221b');
  const facadeMat = new THREE.MeshStandardMaterial({ map: facTex, bumpMap: bumpTex(facTex, 'grayscale(1) contrast(2.0)'), bumpScale: 0.035, roughness: 0.92, side: THREE.DoubleSide });
  const capTex = stoneTex(32, 10, 52);
  const capMat = new THREE.MeshStandardMaterial({ map: capTex, bumpMap: bumpTex(capTex, 'grayscale(1) contrast(1.6)'), bumpScale: 0.018, roughness: 0.88, side: THREE.DoubleSide });
  const adTex = adobeTex();
  const adobeMat = new THREE.MeshStandardMaterial({ map: adTex, bumpMap: bumpTex(adTex, 'grayscale(1) contrast(1.7)'), bumpScale: 0.025, roughness: 0.96 });
  const groundMat = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, W) => { g.fillStyle = '#3a3427'; g.fillRect(0, 0, W, W); for (let i = 0; i < 3000; i++) { g.fillStyle = `hsla(${rr(60, 100)},${rr(15, 35)}%,${rr(15, 35)}%,${rr(0.2, 0.7)})`; g.fillRect(rnd() * W, rnd() * W, rr(1, 3), rr(3, 9)); } speckle(g, 0, 0, W, W, 2000, 0.2); }), roughness: 1 });
  groundMat.map.repeat.set(1, 1);
  // outside surfaces glow faintly with moonlight bounce, so the temples read at night without lighting the tunnels
  for (const m of [facadeMat, groundMat]) { m.emissive = new THREE.Color('#5a6890'); m.emissiveMap = m.map; m.emissiveIntensity = 0.55; }

  // ---- rooms (visual grid + walk grid)
  const room = (x0, z0, x1, z1, h, zone) => { paint(vis, x0, z0, x1, z1, h); if (zone != null) paint(M.grid, x0, z0, x1, z1, zone); };
  // 1. gallery of offerings
  room(-16, -2, 16, 2, GAL_H, 1);
  const CELLS = [ // side chambers: x centre, side (-1 north, +1 south), kind
    [-12, -1, 'spawn'], [-6, -1, 'offer'], [0, -1, 'spawn'], [6, -1, 'offer'], [12, -1, 'spawn'],
    [-12, 1, 'offer'], [-6, 1, 'spawn'], [0, 1, 'offer'], [6, 1, 'spawn'], [12, 1, 'offer'],
  ];
  for (const [cx, sd, kind] of CELLS) {
    const zA = sd < 0 ? -5.5 : 2.5, zB = sd < 0 ? -2.5 : 5.5, zd0 = sd < 0 ? -2.5 : 2, zd1 = sd < 0 ? -2 : 2.5;
    room(cx - 1.5, zA, cx + 1.5, zB, 2.3, null);
    if (kind === 'spawn') room(cx - 0.5, zd0, cx + 0.5, zd1, 2.0, null);
    else room(cx - 0.5, zd0, cx + 0.5, zd1, 1.3, null);
  }
  // door 1 and the passage to the plaza
  room(16, -1.5, 17, 1.5, 2.5, 10);
  room(17, -1.5, 24.5, 1.5, 2.5, 2);
  // 2. the sunken circular plaza
  paintCircle(vis, 34, 0, 10, -1);
  paintCircle(M.grid, 34, 0, 9.8, 2);
  paint(M.grid, 43, -2.5, 45, 2.5, 0); // fallen blocks at the foot of the east stair
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL; if (Math.hypot(x - 34, z) > 9.6 && Math.abs(z) < 2.5 && x > 40) M.grid[j * GW + i] = 0; }
  // door 2 and the Lanzón gallery
  room(32.5, -11, 35.5, -10, 2.5, 11);
  room(32.5, -20, 35.5, -11, 2.5, 3);
  room(31, -28, 37, -20, 4.8, 3);
  room(28, -25.5, 40, -22.5, 2.7, 3);
  room(24.5, -25.5, 27.5, -22.5, 2.3, null); room(27.5, -24.5, 28, -23.5, 2.0, null); // west side chamber + sealed doorway
  room(40.5, -25.5, 43.5, -22.5, 2.3, null); room(40, -24.5, 40.5, -23.5, 2.0, null); // east side chamber
  paintCircle(M.grid, 34, -25, 0.9, 0); // the Lanzón itself
  // 4. Galería de los Laberintos: narrow passages north of the gallery, with a canal roaring through them
  //    (Chavín's builders ran water through the galleries; the noise carried through the whole temple)
  room(-10, -2.5, -8, -2, 2.3, 12); // door (in the gallery's north wall)
  room(-10, -8, -8, -2.5, 2.3, 4); // passage
  room(-20, -10, -2, -8, 2.3, 4); // south corridor
  room(-20, -22, -18, -10, 2.3, 4); room(-4, -22, -2, -10, 2.3, 4); // west and east corridors
  room(-20, -24, -2, -21, 2.4, 4); // north corridor, the canal along its far wall
  room(-14, -18.5, -6, -13, 2.6, 4); // the inner chamber
  room(-11, -13, -9, -10, 2.3, 4); room(-18, -16.5, -14, -14.5, 2.3, 4); // spurs into it
  paint(M.grid, -20, -24, -2, -23, 0); // the canal itself
  room(-23.5, -17.5, -20.5, -14.5, 2.3, null); room(-20.5, -16.5, -20, -15.5, 2.0, null); // side chambers, sealed doorways
  room(-1.5, -19.5, 1.5, -16.5, 2.3, null); room(-2, -18.5, -1.5, -17.5, 2.0, null);
  // 5. Galería de las Caracolas: where twenty carved Strombus-shell trumpets were found, south of the plaza
  room(32.5, 10, 35.5, 11, 2.5, 13); // door
  room(32.5, 11, 35.5, 14, 2.5, 5);
  room(24, 14, 63, 17.5, 2.6, 5);
  paint(M.grid, 25, 14, 31.5, 14.5, 0); paint(M.grid, 36.5, 14, 47, 14.5, 0); // stone benches with the shells
  room(20.5, 14.5, 23.5, 17, 2.3, null); room(23.5, 15.5, 24, 16.5, 2.0, null);
  for (const x of [40, 52]) { room(x - 1.5, 18, x + 1.5, 21, 2.3, null); room(x - 0.5, 17.5, x + 0.5, 18, 2.0, null); }
  room(59.5, 11, 62.5, 11.5, 2.5, 14); // door up into the square plaza
  room(59.5, 11.5, 62.5, 14, 2.5, 5);
  // 6. Plaza Cuadrada: the big square sunken plaza before the Black-and-White Portal
  paint(vis, 50, -11, 72, 11, -1);
  paint(M.grid, 50.5, -10.5, 71.5, 10.5, 6); paint(M.grid, 59.5, 10.5, 62.5, 11, 6);
  paintCircle(M.grid, 61, 0, 1.1, 0); // the obelisk
  // 7. Galería de las Telas Pintadas: a long pillared hall north of the square plaza, hung with painted cloths
  room(59.5, -11.5, 62.5, -11, 2.5, 15); paint(M.grid, 59.5, -11, 62.5, -10.5, 6); // door, and the strip joining it to the plaza
  room(59.5, -14, 62.5, -11.5, 2.5, 7); // passage
  room(48, -23, 74, -14, 2.7, 7); // the hall
  for (const x of [54, 68]) { room(x - 1.5, -26.5, x + 1.5, -23.5, 2.3, null); room(x - 0.5, -23.5, x + 0.5, -23, 2.0, null); } // sealed doorways
  for (const x of [52.5, 57, 65, 69.5]) paint(M.grid, x - 0.45, -18.95, x + 0.45, -18.05, 0); // pillars
  // 8. Galería de las Rocas: a long canal hall south of the gallery; water roars along it under three stone bridges
  room(19, 1.5, 21.5, 2, 2.5, 16); // door, in the south wall of the passage to the plaza
  room(19, 2, 21.5, 7.5, 2.5, 8); // passage
  room(-14, 7.5, 21.5, 13.5, 2.7, 8); // the hall
  for (const x of [-8, 2, 12]) { room(x - 1.5, 14, x + 1.5, 17, 2.3, null); room(x - 0.5, 13.5, x + 0.5, 14, 2.0, null); } // sealed doorways
  const ROCAS_CANAL = [[-14, -6], [-4, 4], [6, 13], [15, 21.5]]; // the canal between the bridges
  for (const [a, b] of ROCAS_CANAL) paint(M.grid, a, 10, b, 11, 0);
  M.visAt = (x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : vis[j * GW + i]; };

  // ---- walls, headers, floors and ceilings from the visual grid
  const regionMat = (x, z) => ((z < -10.5 && x > 24) || (z < -7.5 && x < -1) ? darkWallMat : wallMat);
  const wallRuns = new Map();
  const pushRun = (key, mat, ax, az, bx, bz, y0, y1) => {
    const k = key + '|' + y0 + '|' + y1 + '|' + mat.uuid;
    const r = wallRuns.get(k);
    if (r && Math.abs(r.bx - ax) < 1e-6 && Math.abs(r.bz - az) < 1e-6) { r.bx = bx; r.bz = bz; return; }
    if (r) emitRun(r);
    wallRuns.set(k, { mat, ax, az, bx, bz, y0, y1 });
  };
  // Only open-sky/plaza geometry needs to cast into the moon directional shadow; underground tunnels sit beneath the shadowOnly roofs
  const nearMoon = (x, z) => (x > 21 && x < 76 && Math.abs(z) < 14) || Math.hypot(x - 34, z) < 13;
  const emitRun = (r) => {
    const u0 = Math.abs(r.ax - r.bx) > 1e-6 ? r.ax : r.az;
    const mx = (r.ax + r.bx) * 0.5, mz = (r.az + r.bz) * 0.5;
    mesh(quadGeo(r.ax, r.az, r.bx, r.bz, r.y0, r.y1, 2, 2, u0), r.mat, r.y1 > 2.75 || nearMoon(mx, mz), true);
  };
  const V = (i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 0 : vis[j * GW + i]);
  // horizontal edges (between rows j-1 and j), then vertical edges
  for (let j = 0; j <= GH; j++) for (let i = 0; i < GW; i++) {
    const a = V(i, j - 1), b = V(i, j), x0 = GX0 + i * CELL, z = GZ0 + j * CELL;
    for (const [h, n] of [[a, b], [b, a]]) {
      if (h <= 0 || n < 0) continue;
      const y0 = n === 0 ? 0 : n, y1 = h;
      if (y1 > y0) pushRun('h' + z + (h === a ? 's' : 'n'), regionMat(x0, z), x0, z, x0 + CELL, z, y0, y1);
    }
  }
  for (const r of wallRuns.values()) emitRun(r);
  wallRuns.clear();
  for (let i = 0; i <= GW; i++) for (let j = 0; j < GH; j++) {
    const a = V(i - 1, j), b = V(i, j), x = GX0 + i * CELL, z0 = GZ0 + j * CELL;
    for (const [h, n] of [[a, b], [b, a]]) {
      if (h <= 0 || n < 0) continue;
      const y0 = n === 0 ? 0 : n, y1 = h;
      if (y1 > y0) pushRun('v' + x + (h === a ? 'e' : 'w'), regionMat(x, z0), x, z0, x, z0 + CELL, y0, y1);
    }
  }
  for (const r of wallRuns.values()) emitRun(r);
  // floors and ceilings, merged along rows (the canal trench has a ceiling but no floor)
  const noFloor = new Uint8Array(GW * GH); paint(noFloor, -20, -24, -2, -23, 1);
  for (const [a, b] of ROCAS_CANAL) paint(noFloor, a, 10, b, 11, 1);
  for (let j = 0; j < GH; j++) {
    let i = 0;
    while (i < GW) {
      const h = V(i, j);
      if (h <= 0 || noFloor[j * GW + i]) { i++; continue; }
      let k = i; while (k < GW && V(k, j) === h && !noFloor[j * GW + k]) k++;
      const x0 = GX0 + i * CELL, x1 = GX0 + k * CELL, z0 = GZ0 + j * CELL, z1 = z0 + CELL;
      mesh(flatGeo(x0, z0, x1, z1, 0, 3), floorMat);
      mesh(flatGeo(x0, z0, x1, z1, h, 2, true), ceilMat, false, true);
      i = k;
    }
  }
  mesh(flatGeo(-20, -24, -2, -23, 2.4, 2, true), ceilMat, false, true); // ceiling over the canal trench
  for (const [a, b] of ROCAS_CANAL) mesh(flatGeo(a, 10, b, 11, 2.7, 2, true), ceilMat, false, true);
  // gallery roof beams and a slab over everything underground, so moonlight can't leak in
  const beamMat = new THREE.MeshStandardMaterial({ map: stoneTex(28, 10, 30), roughness: 1 });
  for (let x = -14; x <= 14; x += 4) { const b = mesh(new THREE.BoxGeometry(0.45, 0.3, 4), beamMat, false, true); b.position.set(x, GAL_H - 0.15, 0); }
  // invisible slabs that only cast shadows, so moonlight can't reach underground
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const roof = (x0, z0, x1, z1, y) => { const b = mesh(new THREE.BoxGeometry(x1 - x0, 0.4, z1 - z0), shadowOnly, true, false); b.position.set((x0 + x1) / 2, y + 0.2, (z0 + z1) / 2); return b; };
  roof(-17, -6, 17.5, 6, GAL_H); roof(16.5, -1.8, 24.2, 1.8, 2.5); roof(32.2, -20.2, 35.8, -10.3, 2.5); roof(24, -28.5, 44, -19.8, 4.8);
  roof(-24, -25, 2, -2.2, 2.6); roof(20, 11.5, 64, 21.5, 2.6); roof(47.5, -27, 74.5, -13.6, 2.7); roof(59.2, -14.2, 62.8, -11.2, 2.5);
  roof(-14.5, 7.2, 22, 17.5, 2.7); roof(18.8, 1.6, 21.8, 7.8, 2.5);

  // ---- offerings in the side chambers (museum scans), broken pottery on the gallery floor
  const shardMat = new THREE.MeshStandardMaterial({ roughness: 0.8 }); // colour comes per instance
  {
    const geo = new THREE.TetrahedronGeometry(0.08);
    const n = 260, im = new THREE.InstancedMesh(geo, shardMat, n);
    const cols = ['#8c4a2c', '#a5603a', '#3b2a22', '#c49a6c', '#6b3420', '#d9c3a0'];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const cs = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const wall = rnd() < 0.5 ? -1 : 1;
      const x = rr(-15.6, 15.6), z = wall * rr(1.2, 1.9) * (rnd() < 0.85 ? 1 : 0.3);
      e.set(rr(0, 3), rr(0, 6), rr(0, 3)); q.setFromEuler(e);
      const s = rr(0.6, 2.2);
      m4.compose(new V3(x, 0.02, z), q, new V3(s, s * 0.35, s * rr(0.7, 1.4)));
      im.setMatrixAt(k, m4);
      const c = new THREE.Color(cols[Math.floor(rnd() * cols.length)]); cs.set([c.r, c.g, c.b], k * 3);
    }
    im.instanceColor = new THREE.InstancedBufferAttribute(cs, 3);
    im.receiveShadow = true; add(im);
  }
  const benchMat = new THREE.MeshStandardMaterial({ map: stoneTex(30, 10, 36), roughness: 1 });
  const OFFER_SETS = [['raptor', 'maize'], ['strombus', 'bowl'], ['fanged', 'monkey'], ['shelled', 'dogs'], ['crabjar', 'flute']];
  let oi = 0;
  for (const [cx, sd, kind] of CELLS) {
    if (kind !== 'offer') continue;
    const zc = sd * 4; // centre of the chamber
    const bench = mesh(new THREE.BoxGeometry(2.6, 0.5, 0.8), benchMat); bench.position.set(cx, 0.25, zc + sd * 1.0);
    const set = OFFER_SETS[oi++ % OFFER_SETS.length];
    set.forEach((id, k) => {
      const tpl = A.models[id]; if (!tpl) return;
      const o = tpl.clone(true);
      const sz = A.meta.models[id].size, s = 0.55 / Math.max(sz[1], sz[0] * 0.8);
      o.scale.setScalar(s);
      o.traverse((c) => { if (c.isMesh) { c.material = emissiveMat(c.material, '#ffb070', 0.32); c.castShadow = false; } });
      o.position.set(cx + (k ? 0.6 : -0.6), 0.5, zc + sd * 1.0);
      o.rotation.y = sd > 0 ? Math.PI + rr(-0.3, 0.3) : rr(-0.3, 0.3); // face out of the chamber
      add(o);
      M.offerings.push({ id, pos: new V3(o.position.x, 0.8, sd < 0 ? -2.2 : 2.2), look: new V3(o.position.x, 0.8, o.position.z), meta: A.meta.models[id] });
    });
    // a little oil lamp in each chamber
    M.flames.push(lamp(cx, 0.55, zc + sd * 0.4, 0.5, false));
  }

  // ---- sealed doorways the guardians break through
  const blockGeo = new THREE.BoxGeometry(0.98, 0.39, 0.42);
  const mkWindow = (zone, inside, front, dx, dz, at) => {
    const w = { zone, inside, front, n: 5, max: 5, blocks: [], home: [], dir: new V3(dx, 0, dz) };
    const cast = nearMoon(at.x, at.z);
    for (let k = 0; k < 5; k++) {
      const b = mesh(blockGeo, adobeMat, cast, true);
      b.position.set(at.x, 0.2 + k * 0.4, at.z); b.rotation.y = Math.abs(dx) > 0 ? Math.PI / 2 : 0; b.rotation.y += rr(-0.04, 0.04);
      w.blocks.push(b); w.home.push(b.position.clone());
    }
    M.windows.push(w);
  };
  for (const [cx, sd, kind] of CELLS) if (kind === 'spawn') mkWindow(1, new V3(cx, 0, sd * 4.2), new V3(cx, 0, sd * 1.2), 0, -sd, new V3(cx, 0, sd * 2.25));
  mkWindow(3, new V3(26, 0, -24), new V3(29.2, 0, -24), 1, 0, new V3(27.75, 0, -24));
  mkWindow(3, new V3(42, 0, -24), new V3(38.8, 0, -24), -1, 0, new V3(40.25, 0, -24));
  mkWindow(4, new V3(-22, 0, -16), new V3(-18.8, 0, -16), 1, 0, new V3(-20.25, 0, -16));
  mkWindow(4, new V3(0, 0, -18), new V3(-3.2, 0, -18), -1, 0, new V3(-1.75, 0, -18));
  mkWindow(5, new V3(22, 0, 16), new V3(25.2, 0, 16), 1, 0, new V3(23.75, 0, 16));
  for (const x of [40, 52]) mkWindow(5, new V3(x, 0, 19.7), new V3(x, 0, 16.2), 0, -1, new V3(x, 0, 17.75));
  for (const x of [54, 68]) mkWindow(7, new V3(x, 0, -25.2), new V3(x, 0, -21.7), 0, 1, new V3(x, 0, -23.25));
  for (const x of [-8, 2, 12]) mkWindow(8, new V3(x, 0, 15.7), new V3(x, 0, 12.3), 0, -1, new V3(x, 0, 13.75));

  // ---- the sunken circular plaza
  const plazaTex = masonryTex(32, 10, 50, '#241d17'); plazaTex.repeat.set(4.2, 1.4);
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, bumpMap: bumpTex(plazaTex, 'grayscale(1) contrast(1.9)'), bumpScale: 0.032, roughness: 0.9, side: THREE.DoubleSide });
  const OW = 0.155, ON = Math.PI / 2, OE = 0.21; // half-angles of the openings: west passage, north door, east stair
  const arcs = [[-ON + OW, -OE], [OE, ON - OW], [ON + OW, Math.PI - OW], [-Math.PI + OW, -ON - OW]];
  for (const [a0, a1] of arcs) mesh(arcGeo(34, 0, 10, a0, a1, 0, 2.8, 8.4, 2.8), plazaMat, true, true);
  for (const a of [Math.PI, -ON, ON]) mesh(arcGeo(34, 0, 10, a - OW, a + OW, 2.5, 2.8, 8.4, 2.8), plazaMat); // lintels over the openings
  const plazaFloor = mesh(new THREE.CircleGeometry(10, 72).rotateX(-Math.PI / 2), floorMat);
  { const uv = plazaFloor.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 6, uv.getY(k) * 6); }
  plazaFloor.position.x = 34;
  const cap = mesh(new THREE.RingGeometry(10, 10.6, 96, 1).rotateX(-Math.PI / 2), capMat); cap.position.set(34, 2.81, 0);
  for (const a of [Math.PI - OW, Math.PI + OW, -ON - OW, -ON + OW, ON - OW, ON + OW, -OE, OE]) { // jamb pillars at the openings
    const p = mesh(new THREE.BoxGeometry(0.5, 2.82, 0.5), capMat, true, true);
    p.position.set(34 + Math.cos(a) * 10.15, 1.41, Math.sin(a) * 10.15); p.rotation.y = -a;
  }
  // east stair up to the terrace, choked with fallen blocks at the foot
  for (let s = 0; s < 7; s++) { const st = mesh(new THREE.BoxGeometry(0.5, 0.4 * (s + 1), 4.0), capMat, true, true); st.position.set(43.95 + s * 0.5, 0.2 * (s + 1), 0); }
  for (const sz of [-2, 2]) mesh(quadGeo(43.9, sz, 47.5, sz, 0, 2.8, 2, 2, 43.9), facadeMat);
  for (const [x, z, ry, s] of [[43.6, -1.2, 0.4, 0.9], [43.1, 0.6, -0.3, 0.8], [43.9, 1.4, 0.9, 0.7], [42.8, -0.3, 0.2, 0.6]]) {
    const b = mesh(new THREE.BoxGeometry(1.0 * s, 0.6 * s, 0.7 * s), capMat, true, true); b.position.set(x, 0.3 * s, z); b.rotation.set(rr(-0.2, 0.2), ry, rr(-0.3, 0.3));
  }
  // the terrace above the plaza, with holes for the plaza and the stair
  {
    const sh = new THREE.Shape(); sh.moveTo(-400, -400); sh.lineTo(460, -400); sh.lineTo(460, 400); sh.lineTo(-400, 400); sh.closePath();
    const lz = new THREE.Path(); lz.moveTo(30.9, 19.9); lz.lineTo(30.9, 28.1); lz.lineTo(37.1, 28.1); lz.lineTo(37.1, 19.9); lz.closePath(); sh.holes.push(lz); // over the tall Lanzón chamber
    const hole = new THREE.Path(); const R = 10.6, a0 = Math.asin(2 / R);
    for (let k = 0; k <= 64; k++) { const a = a0 + (TAU - 2 * a0) * (k / 64); const x = 34 + Math.cos(a) * R, z = Math.sin(a) * R; k ? hole.lineTo(x, -z) : hole.moveTo(x, -z); }
    hole.lineTo(47.5, 2); hole.lineTo(47.5, -2); hole.closePath(); sh.holes.push(hole);
    const sq = new THREE.Path(); sq.moveTo(50, -11); sq.lineTo(50, 11); sq.lineTo(72, 11); sq.lineTo(72, 3); sq.lineTo(75.5, 3); sq.lineTo(75.5, -3); sq.lineTo(72, -3); sq.lineTo(72, -11); sq.closePath(); sh.holes.push(sq); // the square plaza and its stair
    const t = mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), groundMat, true, true); t.position.y = 2.8;
    const uv = t.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 6, uv.getY(k) / 6);
  }
  // rise points for the guardians, the Shell Lord (mystery box) and two fire bowls
  for (let k = 0; k < 7; k++) { const a = -2.6 + k * 0.85; M.rises.push({ zone: 2, pos: new V3(34 + Math.cos(a) * 6.8, 0, Math.sin(a) * 6.8) }); }
  M.boxPos = new V3(38.2, 0, 6.2); M.boxYaw = Math.atan2(34 - 38.2, 0 - 6.2);
  // every place the Shell Lord can stand (it moves on after a few offerings); the game blocks the floor under it
  M.boxSpots = [
    { zone: 2, pos: M.boxPos.clone(), yaw: M.boxYaw },
    { zone: 6, pos: new V3(51.6, 0, 7.2), yaw: Math.atan2(61 - 51.6, 0 - 7.2) },
    { zone: 7, pos: new V3(72.4, 0, -18.5), yaw: -Math.PI / 2 },
    { zone: 4, pos: new V3(-7.3, 0, -17.6), yaw: 0 },
    { zone: 8, pos: new V3(-12.9, 0, 12.2), yaw: Math.PI / 2 },
  ];
  M.capMat = capMat;
  M.bowls = [];
  for (const [x, z] of [[27.5, -4.5], [27.5, 4.5], [40.5, -4.5]]) { const b = brazier(x, z, true); b.pos = new V3(x, 0, z); M.flames.push(b); M.bowls.push(b); paintCircle(M.grid, x, z, 0.5, 0); }
  // the offering stone at the heart of the plaza: where the Fanged One is called
  {
    const topTex = carveTex(512, 512, [{ im: A.img.p_cross.image, x: 0.04, y: 0.04, w: 0.92, h: 0.92 }], { hue: 30, sat: 9, lit: 44, round: true, pigment: 0.14 });

    const side = new THREE.MeshStandardMaterial({ map: stoneTex(30, 9, 40), roughness: 0.92 });
    const topMat = new THREE.MeshStandardMaterial({ map: topTex, bumpMap: topTex.userData.bump, bumpScale: 0.045, roughness: 0.85, emissive: '#ff5a1a', emissiveMap: topTex, emissiveIntensity: 0 });
    const alt = mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.7, 28), [side, topMat, side], true, true); alt.position.set(34, 0.35, 0);
    const altLight = new THREE.PointLight('#ff6a2a', 0, 9, 1.6); altLight.position.set(34, 1.6, 0); add(altLight);
    M.altar = { pos: new V3(34, 0, 0), mat: topMat, light: altLight };
    paintCircle(M.grid, 34, 0, 0.95, 0);
  }

  // ---- the Lanzón
  {
    const lt = carveTex(384, 1920, [
      { im: A.img.p_face.image, x: 0.03, y: 0.02, w: 0.94, h: 0.3 },
      { im: A.img.p_staff.image, x: 0.03, y: 0.34, w: 0.94, h: 0.3 },
      { im: A.img.p_curls.image, x: 0.03, y: 0.66, w: 0.94, h: 0.32 },
    ], { hue: 38, sat: 6, lit: 56, depth: 5 });
    const sideMat = new THREE.MeshStandardMaterial({ map: stoneTex(35, 8, 45), roughness: 0.8 });
    const fm = new THREE.MeshStandardMaterial({ map: lt, bumpMap: lt.userData.bump, bumpScale: 0.06, roughness: 0.72 });
    const g = new THREE.BoxGeometry(0.9, 4.6, 0.6);
    const l = mesh(g, [sideMat, sideMat, sideMat, sideMat, fm, fm], false, true);
    l.position.set(34, 2.3, -25); M.lanzon = l; M.lanzonPos = new V3(34, 0, -23.9);
    const base = mesh(new THREE.BoxGeometry(1.8, 0.25, 1.4), capMat, false, true); base.position.set(34, 0.12, -25);
    // spondylus and strombus offerings at its feet
    if (A.models.strombus) { const o = A.models.strombus.clone(true); o.scale.setScalar(1.6); o.position.set(33.1, 0.25, -24.4); o.rotation.y = 0.6; add(o); }
    if (A.models.bowl) { const o = A.models.bowl.clone(true); o.scale.setScalar(2.2); o.position.set(34.9, 0.25, -24.3); add(o); }
    M.flames.push(lamp(32.0, 1.9, -20.4, 1, true), lamp(36.0, 1.9, -20.4, 1, true));
    // torches down both arms of the cross and one high on the back wall, so the chamber isn't a black void round the blade
    for (const x of [29.5, 38.5]) M.flames.push(lamp(x, 1.9, -22.72, 1, true, true), lamp(x, 1.9, -25.28, 1, true, true));
    M.flames.push(lamp(34, 2.9, -27.78, 1.1, true, true));
    const glow = new THREE.PointLight('#7fd6c0', 0, 7, 1.5); glow.position.set(34, 2.5, -23.6); add(glow); M.lanzonGlow = glow;
  }

  // ---- the square sunken plaza: jaguar-frieze walls, the Tello Obelisk, four fire bowls, a stair choked with rubble
  {
    const SX0 = 50, SX1 = 72, SZ = 11;
    const wall = (ax, az, bx, bz, y0 = 0, y1 = 2.8) => mesh(quadGeo(ax, az, bx, bz, y0, y1, 8.4, 2.8, Math.abs(bx - ax) > 0.01 ? ax : az), plazaMat, true, true);
    wall(SX0, -SZ, 59.5, -SZ); wall(62.5, -SZ, SX1, -SZ); wall(59.5, -SZ, 62.5, -SZ, 2.5, 2.8); wall(SX0, -SZ, SX0, SZ);
    wall(SX0, SZ, 59.5, SZ); wall(62.5, SZ, SX1, SZ); wall(59.5, SZ, 62.5, SZ, 2.5, 2.8);
    wall(SX1, -SZ, SX1, -3); wall(SX1, 3, SX1, SZ);
    for (const sz of [-3, 3]) mesh(quadGeo(SX1, sz, 75.5, sz, 0, 2.8, 2, 2, SX1), facadeMat);
    for (let s = 0; s < 7; s++) { const st = mesh(new THREE.BoxGeometry(0.5, 0.4 * (s + 1), 6.0), capMat, true, true); st.position.set(SX1 + 0.25 + s * 0.5, 0.2 * (s + 1), 0); }
    for (const [x, z, ry, s] of [[71.4, -1.8, 0.4, 1.0], [70.9, 0.9, -0.3, 0.9], [71.6, 2.2, 0.9, 0.7], [70.6, -0.4, 0.2, 0.7], [71.2, -2.6, 0.7, 0.6]]) {
      const b = mesh(new THREE.BoxGeometry(1.0 * s, 0.6 * s, 0.7 * s), capMat, true, true); b.position.set(x, 0.3 * s, z); b.rotation.set(rr(-0.2, 0.2), ry, rr(-0.3, 0.3));
    }
    paint(M.grid, 69.8, -3.2, 72, 3.2, 0);
    // a coping of cut stone around the rim
    for (const [x0, z0, x1, z1] of [[SX0 - 0.6, -SZ - 0.6, SX1 + 0.6, -SZ], [SX0 - 0.6, SZ, SX1 + 0.6, SZ + 0.6], [SX0 - 0.6, -SZ, SX0, SZ], [SX1, -SZ, SX1 + 0.6, -3], [SX1, 3, SX1 + 0.6, SZ]]) {
      const c = mesh(new THREE.BoxGeometry(x1 - x0, 0.16, z1 - z0), capMat, true, true); c.position.set((x0 + x1) / 2, 2.88, (z0 + z1) / 2);
    }
    mesh(flatGeo(SX0, -SZ, SX1, SZ, 0, 3.4), floorMat);
    // the Tello Obelisk: a granite shaft carved with Chavín painted cloths from the collection, a different one on each face
    const obFace = (ims) => { const t = carveTex(256, 1280, ims.map((im, k) => ({ im: A.img[im].image, x: 0.05, y: 0.02 + k * (0.96 / ims.length), w: 0.9, h: 0.96 / ims.length - 0.02 })), { hue: 36, sat: 5, lit: 54, depth: 5 }); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t.userData.bump, bumpScale: 0.055, roughness: 0.78 }); };
    const obA = obFace(['p_eyes', 'p_fanged', 'p_face']), obB = obFace(['p_curls', 'p_cross']), obTop = new THREE.MeshStandardMaterial({ map: stoneTex(36, 5, 54), roughness: 0.85 });
    const ob = mesh(new THREE.BoxGeometry(0.62, 3.4, 0.42), [obB, obB, obTop, obTop, obA, obA], true, true); ob.position.set(61, 1.95, 0); ob.rotation.y = 0.2;
    const obBase = mesh(new THREE.BoxGeometry(1.5, 0.25, 1.3), capMat, true, true); obBase.position.set(61, 0.125, 0);
    for (const [x, z] of [[53.5, -7.5], [53.5, 7.5], [68.5, -7.5], [68.5, 7.5]]) { M.flames.push(brazier(x, z, true)); paintCircle(M.grid, x, z, 0.5, 0); }
    for (const [x, z] of [[55, -3.5], [55, 3.5], [67, -3.5], [67, 3.5], [61, -8], [57.5, 8.5], [64.5, -8.5], [61, 6]]) M.rises.push({ zone: 6, pos: new V3(x, 0, z) });
  }

  // ---- the gallery of the shells: twenty Strombus trumpets laid out on stone benches (one InstancedMesh draw call!)
  {
    for (const [x0, x1] of [[25, 31.5], [36.5, 47]]) {
      const b = mesh(new THREE.BoxGeometry(x1 - x0, 0.5, 0.5), benchMat, false, true); b.position.set((x0 + x1) / 2, 0.25, 14.25);
    }
    const tpl = A.models.strombus;
    if (tpl) {
      const sz = A.meta.models.strombus.size, s = 0.34 / Math.max(sz[0], sz[1], sz[2]);
      const xs = []; for (let k = 0; k < 7; k++) xs.push(25.5 + k * 0.92); for (let k = 0; k < 13; k++) xs.push(37 + k * 0.82);
      const mats = xs.map((x) => new THREE.Matrix4().compose(new V3(x, 0.5, 14.25), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rr(0, TAU), 0)), new V3(s, s, s)));
      instanceModel(scene, tpl, (m) => emissiveMat(m, '#ffd0a0', 0.18), mats, false, true);
    }
    for (const x of [28, 46, 57]) M.flames.push(lamp(x, 2.0, 17.28, 1, true, true));
    for (const x of [31.9, 41, 53]) M.flames.push(lamp(x, 1.9, 14.22, 1, true, true));
    { const b = mesh(new THREE.PlaneGeometry(6, 0.45), new THREE.MeshStandardMaterial({ map: A.img.tex_snake, roughness: 1, side: THREE.DoubleSide })); b.position.set(52, 2.2, 14.02); }
  }

  // ---- the labyrinth: a stone canal roars along the north corridor; a fanged head waits in the inner chamber
  {
    const wTex = canvasTex(256, 256, (g, W) => {
      g.fillStyle = '#0d2a33'; g.fillRect(0, 0, W, W);
      for (let k = 0; k < 160; k++) { g.strokeStyle = `rgba(${rr(120, 200)},${rr(200, 240)},255,${rr(0.08, 0.3)})`; g.lineWidth = rr(1, 3); const x = rnd() * W, y = rnd() * W, l = rr(10, 50); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + rr(-6, 6), x + l, y); g.stroke(); }
    });
    wTex.repeat.set(6, 0.4);
    const water = mesh(new THREE.PlaneGeometry(18, 0.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.15, metalness: 0.2, emissive: '#2a6f86', emissiveMap: wTex, emissiveIntensity: 0.9 }), false, true);
    water.position.set(-11, -0.18, -23.5);
    // cut the floor away over the canal: a dark trench with stone curbs
    const trench = mesh(new THREE.BoxGeometry(18, 0.22, 1.0), new THREE.MeshStandardMaterial({ color: '#0a0d10', roughness: 1, side: THREE.BackSide }), false, true); trench.position.set(-11, -0.1, -23.5);
    const curb = mesh(new THREE.BoxGeometry(18, 0.28, 0.22), capMat, true, true); curb.position.set(-11, 0.14, -22.9);
    M.water = wTex; M.waterMat = water.material;
    M.canal = new V3(-11, 0, -23.4);
    for (const [x, z, ry] of [[-15, -9.78, 0], [-7, -8.22, Math.PI], [-19.78, -15, 0], [-2.22, -13, 0], [-6, -21.22, 0], [-15, -21.22, 0]]) M.flames.push(lamp(x, 1.75, z, 0.9, true, true));
    const ped = mesh(new THREE.BoxGeometry(1.0, 0.8, 1.0), benchMat, false, true); ped.position.set(-10, 0.4, -16.5);
    paintCircle(M.grid, -10, -16.5, 0.75, 0);
    if (A.models.fanged) {
      const o = A.models.fanged.clone(true), sz = A.meta.models.fanged.size, s = 0.6 / Math.max(sz[0], sz[1]);
      o.scale.setScalar(s); o.position.set(-10, 0.8, -16.5); o.rotation.y = 0;
      o.traverse((c) => { if (c.isMesh) c.material = emissiveMat(c.material, '#7fd6c0', 0.3); });
      add(o);
    }
    M.flames.push(lamp(-10.35, 0.85, -16.1, 0.8, true, false));
  }
  // ---- framed prints of the museum's painted cloths, plates and tapestries; look at one to read its label
  const frameMat = new THREE.MeshStandardMaterial({ map: stoneTex(24, 30, 20), roughness: 0.6 });
  const printAt = (id, x, z, nx, nz, h = 1.0, y = 1.45) => {
    const t = A.img[id], meta = A.meta.images[id]; if (!t) return;
    const ar = t.image.width / t.image.height; let w = h * ar; if (w > 1.7 * h) { w = 1.7 * h; h = w / ar; }
    const g = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.05), frameMat); fr.position.z = 0.025; fr.receiveShadow = true; g.add(fr);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.1 }));
    pic.position.z = 0.052; pic.receiveShadow = true; g.add(pic);
    g.position.set(x + nx * 0.01, y, z + nz * 0.01); g.rotation.y = Math.atan2(nx, nz); add(g);
    M.offerings.push({ id, pos: new V3(x + nx * 1.5, 0, z + nz * 1.5), look: new V3(x, y, z), meta });
  };
  // carved stone objects from the collection, set into the round plaza's walls in deep stone frames
  const panelAt = (id, x, z, nx, nz, h = 1.15, y = 1.45) => {
    const t = A.img[id]; if (!t) return;
    const ar = t.image.width / t.image.height, w = h * ar;
    const g = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, h + 0.36, 0.14), capMat); fr.position.z = 0.07; fr.castShadow = fr.receiveShadow = true; g.add(fr);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 }));
    pic.position.z = 0.142; pic.receiveShadow = true; g.add(pic);
    g.position.set(x, y, z); g.rotation.y = Math.atan2(nx, nz); add(g);
    M.offerings.push({ id, pos: new V3(x + nx * 1.5, 0, z + nz * 1.5), look: new V3(x, y, z), meta: A.meta.images[id] });
  };
  [['s_olmec', -2.85], ['s_volcanic', -1.85], ['s_cacique', -1.25], ['s_jaguar', -0.36], ['s_aztec', 0.45], ['s_warrior', 1.2], ['s_feline', 2.25], ['s_mortar', 2.85]].forEach(([id, a]) => {
    const r = 9.86; panelAt(id, 34 + Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a), id === 's_feline' || id === 's_mortar' ? 0.8 : 1.15);
  });
  // the gallery of offerings
  printAt('p_face', -3, -2, 0, 1); printAt('p_eyes', 14.4, -2, 0, 1); printAt('p_curls', 3, 2, 0, -1); printAt('p_fanged', 9, 2, 0, -1);
  // the Lanzón passage
  printAt('p_staff', 32.5, -15.5, 1, 0, 1.1); printAt('p_fanged', 35.5, -15.5, -1, 0, 1.1);
  // the labyrinth
  printAt('p_mask', -12.5, -18.5, 0, 1); printAt('p_warrior', -6, -14.8, -1, 0); printAt('p_radiant', -5, -10, 0, 1, 0.8); printAt('p_monkey', -15, -8, 0, -1, 0.9);
  // the gallery of the shells
  printAt('p_fish', 28, 14, 0, 1, 0.85, 1.6); printAt('p_bee', 44.3, 14, 0, 1, 0.85, 1.6); printAt('p_curls', 57.5, 14, 0, 1, 0.9, 1.5);
  printAt('p_pumas', 34, 17.5, 0, -1, 1.05); printAt('p_deer', 43.2, 17.5, 0, -1, 0.95); printAt('p_eyes', 49, 17.5, 0, -1, 0.95); printAt('p_mantle', 61, 17.5, 0, -1, 0.95);
  // the square plaza: big cloths hung on its walls
  printAt('p_staff', 55, -11, 0, 1, 1.6, 1.4); printAt('p_fish', 67, -11, 0, 1, 1.5, 1.4);
  printAt('p_monkey', 55, 11, 0, -1, 1.4, 1.4); printAt('p_warrior', 67, 11, 0, -1, 1.6, 1.4); printAt('p_radiant', 50, 4.5, 1, 0, 1.2, 1.4);

  // ---- 7. the gallery of the painted cloths
  {
    const pil = new THREE.MeshStandardMaterial({ map: stoneTex(30, 10, 40), roughness: 0.9 });
    const headTex = carveTex(256, 256, [{ im: A.img.p_face.image, x: 0.08, y: 0.06, w: 0.84, h: 0.88 }], { lit: 46 });
    const head = new THREE.MeshStandardMaterial({ map: headTex, bumpMap: headTex.userData.bump, bumpScale: 0.04, roughness: 0.88 });
    for (const x of [52.5, 57, 65, 69.5]) {
      const p = mesh(new THREE.BoxGeometry(0.8, 2.7, 0.8), pil, false, true); p.position.set(x, 1.35, -18.5);
      const cap2 = mesh(new THREE.BoxGeometry(1.0, 0.2, 1.0), capMat, false, true); cap2.position.set(x, 2.6, -18.5);
      for (const sd of [-1, 1]) { const h = mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), [pil, pil, pil, pil, head, head]); h.position.set(x, 1.9, -18.5 + sd * 0.43); }
      // a torch on each end face, so the pillars aren't black slabs when you look down the hall
      for (const sd of [-1, 1]) { const f = lamp(x + sd * 0.56, 1.85, -18.5, 0.85, true, true); f.pl.position.x += sd * 0.55; f.pl.intensity = f.base = 6; M.flames.push(f); }
    }
    // beams across the ceiling
    for (let x = 50; x <= 72; x += 4) { const b = mesh(new THREE.BoxGeometry(0.4, 0.25, 9), beamMat, false, true); b.position.set(x, 2.57, -18.5); }
    // the Staff God himself, big, facing the door; the other cloths along the walls
    printAt('p_staff', 61, -23, 0, 1, 1.6, 1.6);
    printAt('p_deer', 50.6, -23, 0, 1); printAt('p_monkey', 57.5, -23, 0, 1); printAt('p_mantle', 64.5, -23, 0, 1); printAt('p_bee', 71.5, -23, 0, 1, 0.9);
    printAt('p_pumas', 51, -14, 0, -1, 1.1); printAt('p_fish', 55.5, -14, 0, -1); printAt('p_radiant', 66.5, -14, 0, -1, 0.8); printAt('p_warrior', 71, -14, 0, -1, 1.1);
    printAt('p_mask', 48, -18.5, 1, 0, 1.2);
    for (const x of [52.3, 55.8, 59.2, 62.8, 66.2, 69.8]) M.flames.push(lamp(x, 2.0, -22.78, 1, true, true));
    for (const x of [53.3, 68.8]) M.flames.push(lamp(x, 2.0, -14.22, 1, true, true));
    // a low altar of offerings under the Staff God
    const alt = mesh(new THREE.BoxGeometry(2.2, 0.55, 0.6), benchMat, false, true); alt.position.set(61, 0.275, -22.6); paint(M.grid, 59.9, -23, 62.1, -22.2, 0);
    for (const [id, dx] of [['raptor', -0.7], ['maize', 0], ['dogs', 0.7]]) {
      const tpl = A.models[id]; if (!tpl) continue;
      const o = tpl.clone(true), sz = A.meta.models[id].size, s = 0.42 / Math.max(sz[1], sz[0] * 0.8);
      o.scale.setScalar(s); o.position.set(61 + dx, 0.55, -22.6); o.rotation.y = rr(-0.3, 0.3);
      o.traverse((c) => { if (c.isMesh) c.material = emissiveMat(c.material, '#ffb070', 0.3); });
      add(o);
    }
    for (const [x, z] of [[51, -16], [51, -21], [58, -21], [64, -16], [71, -16], [61, -15.5]]) M.rises.push({ zone: 7, pos: new V3(x, 0, z) });
    // the Janus shaman, one of the newest scans on the museum's 3D page, on a pedestal at the west end
    // (the other, the Wari shell lord, is the Shell Lord: the mystery box)
    for (const [id, x, z] of [['janus', 49.1, -18.5]]) {
      const tpl = A.models[id]; if (!tpl) continue;
      const ped = mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), benchMat, false, true); ped.position.set(x, 0.45, z); paint(M.grid, x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0);
      const o = tpl.clone(true), sz = A.meta.models[id].size, s = 0.6 / Math.max(sz[1], sz[0] * 0.8);
      o.scale.setScalar(s); o.position.set(x, 0.9, z); o.rotation.y = Math.PI / 2;
      o.traverse((c) => { if (c.isMesh) c.material = emissiveMat(c.material, '#ffd0a0', 0.25); });
      add(o);
      M.offerings.push({ id, pos: new V3(x + 1.6, 0, z), look: new V3(x, 1.2, z), meta: A.meta.models[id] });
    }
  }

  // ---- 8. the gallery of the rocks
  {
    // the canal: a dark trench of running water with stone curbs, crossed by three slab bridges
    for (const [a, b] of ROCAS_CANAL) {
      const L = b - a, cx = (a + b) / 2;
      const w = mesh(new THREE.PlaneGeometry(L, 1.0).rotateX(-Math.PI / 2), M.waterMat, false, true); w.position.set(cx, -0.2, 10.5);
      const tr = mesh(new THREE.BoxGeometry(L, 0.5, 1.0), new THREE.MeshStandardMaterial({ color: '#0a0d10', roughness: 1, side: THREE.BackSide }), false, true); tr.position.set(cx, -0.25, 10.5);
      for (const z of [9.95, 11.05]) { const c = mesh(new THREE.BoxGeometry(L, 0.24, 0.16), capMat, false, true); c.position.set(cx, 0.12, z); }
    }
    for (const x of [-5, 5, 14]) {
      const br = mesh(new THREE.BoxGeometry(2.0, 0.16, 1.5), capMat, false, true); br.position.set(x, 0.04, 10.5);
      for (const sd of [-1, 1]) { const post = mesh(new THREE.BoxGeometry(0.22, 0.5, 0.22), capMat, false, true); post.position.set(x + sd * 0.95, 0.25, 9.85); const p2 = post.clone(); p2.position.z = 11.15; add(p2); }
    }
    const fall = mesh(new THREE.PlaneGeometry(1.0, 2.7), M.waterMat, false, false); fall.position.set(-13.98, 1.35, 10.5); fall.rotation.y = Math.PI / 2; // where the water comes in
    // beams across the roof, lamps along both walls
    for (let x = -12; x <= 20; x += 4) { const b = mesh(new THREE.BoxGeometry(0.4, 0.25, 6), beamMat, false, true); b.position.set(x, 2.57, 10.5); }
    for (const x of [-11, -3, 7, 17]) M.flames.push(lamp(x, 2.0, 7.72, 1, true, true));
    for (const x of [-12.5, -3.5, 6.5, 17.5]) M.flames.push(lamp(x, 2.0, 13.28, 1, true, true));
    M.flames.push(lamp(19.22, 1.9, 4.5, 0.9, true, true));
    // cloths, tapestries and plates from the collection along the walls
    printAt('p_staff2', -9, 7.5, 0, 1, 1.1); printAt('p_cfel', -1, 7.5, 0, 1, 1.0); printAt('p_hbirds', 9, 7.5, 0, 1, 1.15); printAt('p_crimson', 15, 7.5, 0, 1, 1.0);
    printAt('p_croc', -5, 13.5, 0, -1, 0.85); printAt('p_camelid', 5, 13.5, 0, -1, 1.15); printAt('p_serp', 16, 13.5, 0, -1, 0.85);
    printAt('p_cross', 21.5, 10.5, -1, 0, 1.2);
    // offerings from the collection on stone stands along the north wall
    for (const [id, x] of [['flute', -12.6], ['shelled', -6.8], ['crabjar', 3], ['strombus', 12.2], ['dogs', 19.6]]) {
      const tpl = A.models[id]; if (!tpl) continue;
      const ped = mesh(new THREE.BoxGeometry(0.8, 0.75, 0.6), benchMat, false, true); ped.position.set(x, 0.375, 7.85); paint(M.grid, x - 0.5, 7.5, x + 0.5, 8.3, 0);
      const o = tpl.clone(true), sz = A.meta.models[id].size, s = 0.45 / Math.max(sz[0], sz[1], sz[2]);
      o.scale.setScalar(s); o.position.set(x, 0.75, 7.85);
      o.traverse((c) => { if (c.isMesh) c.material = emissiveMat(c.material, '#ffb070', 0.25); });
      add(o);
      M.offerings.push({ id, pos: new V3(x, 0, 9.3), look: new V3(x, 1.0, 7.85), meta: A.meta.models[id] });
    }
    for (const [x, z] of [[-10, 8.8], [-1, 12.2], [8, 8.8], [10, 12.2], [18, 12.2], [-9.5, 12.4]]) M.rises.push({ zone: 8, pos: new V3(x, 0, z) });
  }

  M.update = (dt) => { if (M.water) M.water.offset.x -= dt * 0.35; };

  // ---- what game.js needs to know about this map (the museum map, map2.js, answers the same questions)
  Object.assign(M, {
    id: 'chavin', CELL, GX0, GZ0, GW, GH,
    zoneOpen0: [false, true, false, false, false, false, false, false, false],
    solids: [{ x: 34, z: -25, r: 0.5, h: 4.6 }], // the Lanzón: projectiles stop on it
    lanzonZone: 3, lanzonBlade: new V3(34, 0, -24.65), lanzonFace: new V3(0, 0, 1), lanzonH: 4.6,
    arena: new V3(34, 0, 0), arenaR: 10, questZone: 2, bossType: 'boss',
    fog: { color: '#0f121b', near: 30, far: 420 },
    story: {
      bowls: 'Fire bowls lit', bowlsCold: 'The offering stone is cold. Light the three fire bowls.',
      hint: ['THE FIRE BOWLS ARE COLD', 'break guardians beside them to feed them souls'],
      lit: 'A FIRE BOWL BURNS', wake: ['THE OFFERING STONE WAKES', 'call the Fanged One at the heart of the plaza — if you dare'],
      call: 'Press <b>E</b> to call the Fanged One — <i>the plaza will be sealed until it falls</i>', callHud: '<b>Call the Fanged One</b> at the offering stone',
      boss: 'THE FANGED ONE', bossSub: 'the god of Chavín will not let you leave', rage: 'THE FANGED ONE RAGES',
      broken: ['THE FANGED ONE IS BROKEN', 'Chavín is quiet'], bestWon: 'the Fanged One broken',
      pauseWon: 'You broke the Fanged One. Now see how long you last.',
      pauseCall: 'The offering stone is awake: call the Fanged One at the heart of the plaza.',
      pauseLight: (n) => `The way out: light the plaza's three fire bowls by breaking guardians beside them (${n}/3 lit), then call the Fanged One and break it.`,
      pauseStart: 'The way out lies beyond the carved stone at the east end of the gallery.',
      overSub: (r) => `You survived ${r < 1 ? 'no' : r} round${r === 1 ? '' : 's'} beneath Chavín.`,
    },
  });

  // ---- doors (carved stone slabs that sink into the floor once paid for)
  const dTex = carveTex(512, 448, [{ im: A.img.p_staff.image, x: 0.05, y: 0.05, w: 0.9, h: 0.9 }], { hue: 30, sat: 8, lit: 40, depth: 5 });
  const dMat = new THREE.MeshStandardMaterial({ map: dTex, bumpMap: dTex.userData.bump, bumpScale: 0.055, roughness: 0.82 });
  const dSide = new THREE.MeshStandardMaterial({ map: stoneTex(30, 8, 38), roughness: 0.9 });
  const mkDoor = (id, cost, zoneTo, x, z, ry, w, name, sub) => {
    const m = mesh(new THREE.BoxGeometry(w, 2.5, 0.3), [dSide, dSide, dSide, dSide, dMat, dMat], nearMoon(x, z), true);
    m.position.set(x, 1.25, z); m.rotation.y = ry;
    M.doors.push({ id, cost, zone: zoneTo, mesh: m, open: false, t: 0, pos: new V3(x, 0, z), name, sub });
  };
  mkDoor(10, 750, 2, 16.5, 0, Math.PI / 2, 3.0, 'THE SUNKEN PLAZA', 'Plaza Circular Hundida');
  mkDoor(11, 1250, 3, 34, -10.5, 0, 3.0, 'THE LANZÓN', 'the heart of the temple');
  mkDoor(12, 1000, 4, -9, -2.25, 0, 2.0, 'THE LABYRINTH', 'Galería de los Laberintos — listen to the water');
  mkDoor(13, 1000, 5, 34, 10.5, 0, 3.0, 'GALLERY OF THE SHELLS', 'where the twenty pututus were buried');
  mkDoor(14, 1500, 6, 61, 11.25, 0, 3.0, 'THE SQUARE PLAZA', 'Plaza Cuadrada, before the Black-and-White Portal');
  mkDoor(15, 1250, 7, 61, -11.25, 0, 3.0, 'GALLERY OF THE PAINTED CLOTHS', 'cloths painted with the Staff God, carried here from the coast');
  mkDoor(16, 1000, 8, 20.25, 1.75, 0, 2.5, 'GALLERY OF THE ROCKS', 'Galería de las Rocas — the water under the temple');

  // ---- wall-buys: a textile hung on the wall, the weapon itself racked on pegs in a stone niche beside it
  //      (game.js hangs the weapon's 3D model in the niche: M.wallbuys[k].rack)
  const wallBuy = (weapon, tex, x, z, nx, nz) => {
    const g = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.6), new THREE.MeshStandardMaterial({ map: A.img[tex], roughness: 1, side: THREE.DoubleSide }));
    cloth.position.set(-0.75, 1.55, 0); g.add(cloth);
    const niche = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.0, 0.1), capMat); niche.position.set(0.5, 1.45, 0.05); niche.castShadow = nearMoon(x, z); niche.receiveShadow = true; g.add(niche);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.8), new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1, emissive: '#3a2410', emissiveIntensity: 0.5 })); back.position.set(0.5, 1.45, 0.101); g.add(back);
    for (const px of [0.1, 0.9]) { const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).rotateX(Math.PI / 2), beamMat); peg.position.set(px, 1.36, 0.18); g.add(peg); }
    const rack = new THREE.Group(); rack.position.set(0.5, 1.41, 0.2); g.add(rack);
    g.position.set(x + nx * 0.02, 0, z + nz * 0.02); g.rotation.y = Math.atan2(nx, nz); add(g);
    M.wallbuys.push({ weapon, pos: new V3(x + nx * 0.8, 0, z + nz * 0.8), mesh: g, rack });
  };
  wallBuy('blowgun', 'tex_birds', -9, 2, 0, -1);
  wallBuy('triple', 'tex_faces', 50, -5.5, 1, 0);
  { const a = Math.PI * 0.62; wallBuy('atlatl', 'tex_snake', 34 + Math.cos(a) * 9.97, Math.sin(a) * 9.97, -Math.cos(a), -Math.sin(a)); }
  wallBuy('liwi', 'tex_red', 46, 14, 0, 1);       // gallery of the shells, its north wall
  wallBuy('champi', 'tex_faces', 4, 7.5, 0, 1);   // gallery of the rocks: the star mace
  wallBuy('bow', 'tex_birds', 67, -14, 0, -1);    // gallery of the painted cloths
  // a long textile band along the gallery's west end, and the crimson one in the passage
  { const b = mesh(new THREE.PlaneGeometry(3.6, 0.48), new THREE.MeshStandardMaterial({ map: A.img.tex_faces, roughness: 1, side: THREE.DoubleSide })); b.position.set(-15.97, 2.5, 0); b.rotation.y = Math.PI / 2; }
  { const b = mesh(new THREE.PlaneGeometry(0.42, 2.0), new THREE.MeshStandardMaterial({ map: A.img.tex_red, roughness: 1, side: THREE.DoubleSide })); b.position.set(20.5, 1.3, -1.48); }

  // ---- perk shrines: a carved altar, a stele with the object's photo set into it, the scan itself where we have one,
  // and an offering fire in the perk's colour
  M.shrines = [];
  // the altar fronts carry the band of nine frontal faces from a woven textile in the collection
  const altarTex = carveTex(384, 288, [{ im: A.img.tex_faces.image, x: 0.03, y: 0.06, w: 0.94, h: 0.88 }], { hue: 30, sat: 9, lit: 44, pigment: 0.12 });
  const altarMat = new THREE.MeshStandardMaterial({ map: altarTex, bumpMap: altarTex.userData.bump, bumpScale: 0.04, roughness: 0.88 });
  const altarSide = new THREE.MeshStandardMaterial({ map: stoneTex(30, 9, 42), roughness: 0.95 });
  const shrine = (perk, imgId, modelId, color, x, z, nx, nz) => {
    const g = new THREE.Group();
    let held = null; // the scan on the altar: the game lifts this very piece into your hands when you drink
    const cast = nearMoon(x, z);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.6), [altarSide, altarSide, altarSide, altarSide, altarMat, altarSide]);
    altar.position.set(0, 0.425, 0.1); altar.castShadow = cast; altar.receiveShadow = true; g.add(altar);
    const im = A.img[imgId].image;
    const steleTex = canvasTex(256, 384, (c, W, H) => {
      c.fillStyle = '#4d4338'; c.fillRect(0, 0, W, H); speckle(c, 0, 0, W, H, 3000, 0.2);
      c.fillStyle = color; c.fillRect(18, 18, W - 36, H - 36);
      c.fillStyle = '#0d0907'; c.fillRect(28, 28, W - 56, H - 56);
      const s = Math.min((W - 64) / im.width, (H - 64) / im.height);
      c.drawImage(im, W / 2 - (im.width * s) / 2, H / 2 - (im.height * s) / 2, im.width * s, im.height * s);
    });
    const stele = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.14), [altarSide, altarSide, altarSide, altarSide, new THREE.MeshStandardMaterial({ map: steleTex, roughness: 0.8, emissive: '#ffffff', emissiveMap: steleTex, emissiveIntensity: 0.18 }), altarSide]);
    stele.position.set(0, 1.6, -0.2); stele.castShadow = cast; stele.receiveShadow = true; g.add(stele);
    if (modelId && A.models[modelId]) {
      const o = A.models[modelId].clone(true), sz = A.meta.models[modelId].size, s = 0.42 / Math.max(sz[0], sz[1], sz[2]);
      o.scale.setScalar(s); o.position.set(0, 0.85, 0.12);
      if (modelId === 'bowl') o.rotation.x = Math.PI; // the scan lies rim-down; a bowl you drink from stands rim-up
      { o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o); o.position.y += 0.85 - bb.min.y; } // rest it on the altar top
      o.traverse((c) => { if (c.isMesh) { c.material = emissiveMat(c.material, color, 0.25); c.castShadow = cast; } });
      g.add(o); held = o;
    } else { // a small cup of the offering on the altar
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#8a3e22', roughness: 0.6 }));
      cup.position.set(0, 0.93, 0.15); g.add(cup);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); }), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(1.6); glow.position.set(0, 1.15, 0.05); g.add(glow);
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(nx, nz); add(g);
    paintCircle(M.grid, x + nx * 0.1, z + nz * 0.1, 0.65, 0);
    M.shrines.push({ perk, pos: new V3(x + nx * 1.1, 0, z + nz * 1.1), base: new V3(x, 0, z), glow, color, model: modelId, held });
  };
  shrine('breath', 'maize_p', 'maize', '#e0b45a', -15.55, 0, 1, 0);
  shrine('quick', 'monkey_p', 'monkey', '#3fa860', 9, -1.62, 0, 1);
  { const a = -2.3, r = 9.45; shrine('stone', 'bowl_p', 'bowl', '#c8372a', 34 + Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a)); }
  { const a = -0.9, r = 9.45; shrine('run', 'raptor_p', 'raptor', '#6a8ad8', 34 + Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), -Math.sin(a)); }
  shrine('fang', 'fanged_p', 'fanged', '#e08a2a', 38, -25.12, 0, 1);

  // ---- torches inside
  for (const [x, z, sd] of [[-14.5, -1, -1], [-9, 1, 1], [-3, 1, 1], [3, -1, -1], [9, 1, 1], [14.5, 1, 1], [20.5, 1, 1]]) M.flames.push(lamp(x, 2.0, z + sd * 0.78, 1, true, true));

  // ---- outside: the Old Temple's U, tenon heads, the Black-and-White Portal, the Andes
  const headSide = new THREE.MeshStandardMaterial({ color: '#7d7264', roughness: 0.95 });
  // tenon heads: the collection's scan of a Chavín fanged deity, turned to grey stone (all rendered in 1 InstancedMesh)
  const tenonHeadMat = (() => {
    const tpl = A.models.fanged; if (!tpl) return null;
    let srcMat = null; tpl.traverse((c) => { if (c.isMesh && !srcMat) srcMat = c.material; });
    if (!srcMat) return null;
    const m = srcMat.clone(); m.color = new THREE.Color('#b9b2a6'); m.roughness = 0.95; m.emissive = new THREE.Color('#000');
    return m;
  })();
  const tenonMats = [];
  const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
  const block = (x0, z0, x1, z1, y0, y1, mat = facadeMat) => {
    const b = mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), [mat, mat, mat, hiddenMat, mat, mat], true, true); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); // no bottom: chambers rise into it
    const uv = b.geometry.attributes.uv, p = b.geometry.attributes.position, n = b.geometry.attributes.normal;
    for (let k = 0; k < uv.count; k++) { const ax = Math.abs(n.getX(k)) > 0.5; uv.setXY(k, ((ax ? p.getZ(k) : p.getX(k)) + (ax ? (z0 + z1) / 2 : (x0 + x1) / 2)) / 2, (p.getY(k) + (y0 + y1) / 2) / 2); }
    return b;
  };
  const tenons = (x0, z0, x1, z1, y, nx, nz) => { // a row of heads tenoned into the facade, glaring out
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 3.2);
    const s = A.models.fanged ? 1.25 / A.meta.models.fanged.size[1] : 1;
    const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(s, s, s);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      const tn = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), headSide); tn.position.set(px + nx * 0.25, y + 0.2, pz + nz * 0.25); add(tn); // the tenon in the wall
      if (tenonHeadMat) {
        e.set(0, Math.atan2(nx, nz) + rr(-0.15, 0.15), 0); q.setFromEuler(e);
        tenonMats.push(new THREE.Matrix4().compose(new V3(px + nx * 0.55, y - 0.45, pz + nz * 0.55), q, sc));
      }
    }
  };
  const cornice = (x0, z0, x1, z1, y) => block(x0, z0, x1, z1, y, y + 0.45, capMat);
  // west body of the Old Temple (the gallery runs inside it) and its two wings
  block(-24, -16, 21.5, 16, 2.8, 13); cornice(-24.3, -16.3, 21.9, 16.3, 13); tenons(21.5, -14, 21.5, 14, 11.6, 1, 0);
  block(21.5, -36, 52, -13.5, 2.8, 11); cornice(21.5, -36.3, 52.3, -13.2, 11); tenons(23, -13.5, 50, -13.5, 9.6, 0, 1);
  block(21.5, 13.5, 52, 32, 2.8, 11); cornice(21.5, 13.2, 52.3, 32.3, 11); tenons(23, 13.5, 50, 13.5, 9.6, 0, -1);
  // the New Temple to the east, with the Black-and-White Portal: white granite on the south, black limestone on the north
  const NT = 82; // west face of the New Temple, across the square plaza
  block(NT, -22, NT + 26, -2.4, 2.8, 14); block(NT, 2.4, NT + 26, 22, 2.8, 14); block(NT, -2.4, NT + 26, 2.4, 7.2, 14); cornice(NT - 0.3, -22.3, NT + 26, 22.3, 14);
  tenons(NT, -21, NT, -3, 12.4, -1, 0); tenons(NT, 3, NT, 21, 12.4, -1, 0);
  if (A.models.fanged && tenonHeadMat && tenonMats.length) instanceModel(scene, A.models.fanged, () => tenonHeadMat, tenonMats, false, true);
  for (let s = 0; s < 8; s++) { const st = mesh(new THREE.BoxGeometry(0.6, 0.4, 6), capMat, true, true); st.position.set(NT - 4.8 + s * 0.6, 2.8 + 0.2 + s * 0.4, 0); }
  block(NT - 0.6, -3.2, NT + 0.2, 3.2, 2.8, 6.0, capMat);
  {
    const white = new THREE.MeshStandardMaterial({ map: stoneTex(40, 6, 78), roughness: 0.7 });
    const black = new THREE.MeshStandardMaterial({ map: stoneTex(220, 6, 12), roughness: 0.5 });
    for (const [z, m] of [[-1.3, black], [1.3, white]]) {
      const c = mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 24), m, true, true); c.position.set(NT + 0.3, 6.0 + 1.8, z);
    }
    const lin = mesh(new THREE.BoxGeometry(1.2, 0.6, 3.6), [black, black, black, black, white, black], true, true); lin.position.set(NT + 0.3, 9.9, 0);
    for (const [z, m] of [[-1.2, black], [1.2, white]]) { const s = mesh(new THREE.BoxGeometry(1.0, 0.2, 2.4), m, false, true); s.position.set(NT, 6.05, z); }
  }
  // low platform mounds north and south of the square plaza, so the skyline isn't empty
  block(52.4, -36, 78, -15, 2.8, 6.5); cornice(52.4, -36, 78.3, -14.7, 6.5);
  block(64, 22.5, 78, 36, 2.8, 6.5); cornice(63.7, 22.2, 78.3, 36, 6.5);
  // moon, stars and the Cordillera Blanca
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#05070f') }, hor: { value: new THREE.Color('#1b2436') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, hor; varying vec3 vP; void main(){ float h = max(vP.y, 0.0); gl_FragColor = vec4(mix(hor, top, pow(h, 0.5)), 1.0); }',
  })));
  sky.renderOrder = -2;
  {
    const n = 1800, p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const u = rnd() * TAU, v = rr(0.05, 1); const r = 850, cv = Math.sqrt(1 - v * v); p.set([Math.cos(u) * cv * r, v * r, Math.sin(u) * cv * r], k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
    const moon = add(new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), new THREE.MeshBasicMaterial({ color: '#f4efe0', fog: false })));
    moon.position.set(300, 420, 380);
  }
  {
    const geo = new THREE.BufferGeometry(), pos = [], col = [];
    const rock = new THREE.Color('#1c1f26'), snow = new THREE.Color('#c9d3e6');
    const N = 200, ring = (k) => k % N;
    const pts = [];
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU, r = 420 + Math.sin(a * 3.1) * 50;
      const h = 60 + Math.abs(Math.sin(a * 7.3) * 120) + Math.abs(Math.sin(a * 17.1) * 60) + (Math.cos(a) > 0.3 ? 80 : 0); // highest peaks to the east
      pts.push([Math.cos(a) * r + 30, h, Math.sin(a) * r]);
    }
    for (let k = 0; k < N; k++) {
      const [x0, h0, z0] = pts[k], [x1, h1, z1] = pts[ring(k + 1)];
      const b0 = [x0 * 0.8, -20, z0 * 0.8], b1 = [x1 * 0.8, -20, z1 * 0.8];
      for (const v of [b0, [x0, h0, z0], [x1, h1, z1], b0, [x1, h1, z1], b1]) {
        pos.push(...v);
        const c = v[1] > 110 ? snow : rock; col.push(c.r, c.g, c.b);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })));
  }

  // ---- light: a cold moon over the plaza, warm fire below ground
  scene.add(new THREE.HemisphereLight('#5d6c96', '#1a120c', 0.35));
  const moonL = new THREE.DirectionalLight('#9fb4e8', 1.1);
  moonL.position.set(44 + 30, 60, 38); moonL.target.position.set(44, 0, 0);
  moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048);
  Object.assign(moonL.shadow.camera, { left: -42, right: 56, top: 42, bottom: -42, near: 8, far: 180 });
  moonL.shadow.bias = -0.0007; moonL.shadow.normalBias = 0.04;
  scene.add(moonL, moonL.target);
  scene.fog = new THREE.Fog('#0f121b', 30, 420);

  // ---- helpers for fire: flames are lightweight state nodes rendered in one GPU-instanced FlameBatch in game.js
  function flameMesh(s) {
    const m = new THREE.Object3D();
    m.userData = { isFlame: true, baseScale: s };
    return m;
  }
  function lamp(x, y, z, s, light, wall) {
    if (wall) { const br = mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.18, 10), new THREE.MeshStandardMaterial({ color: '#4a2c1c', roughness: 0.8 }), false, true); br.position.set(x, y - 0.1, z); }
    else { const br = mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#7a4a2c' }), false, true); br.position.set(x, y - 0.03, z); }
    const fl = add(flameMesh(s)); fl.position.set(x, y + 0.16 * s, z);
    let pl = null;
    if (light) {
      // a little below the flame and out from the wall, so the light reaches across the ceiling slabs instead of
      // grazing them, and doesn't burn the stone right behind the torch white
      pl = vlight('#ff9a48', 9, 11, 1.7); pl.position.set(x, y - 0.3, z);
      if (wall) { let ox = 0, oz = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (M.visAt(x + dx * 0.4, z + dz * 0.4) === 0) { ox -= dx; oz -= dz; } pl.position.x += ox * 0.45; pl.position.z += oz * 0.45; }
    }
    return { fl, pl, ph: rnd() * 10, base: pl ? 9 : 0, baseScale: s };
  }
  function brazier(x, z, light) {
    const b = mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.5, 14), new THREE.MeshStandardMaterial({ color: '#5b3420', roughness: 0.85 }), true, true); b.position.set(x, 0.85, z);
    const st = mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.6, 10), capMat, true, true); st.position.set(x, 0.3, z);
    const fl = add(flameMesh(2.4)); fl.position.set(x, 1.45, z);
    let pl = null;
    if (light) { pl = vlight('#ff9040', 14, 16, 1.6); pl.position.set(x, 2.0, z); }
    return { fl, pl, ph: rnd() * 10, base: pl ? 14 : 0, baseScale: 2.4 };
  }

  // fire lights are virtual: the game hands the nearest ones a fixed pool of real lights each frame,
  // so the shaders never change and the far fires cost nothing
  function vlight(color, intensity, distance, decay) { const l = { isVLight: true, color: new THREE.Color(color), intensity, distance, decay, position: new V3() }; M.lights.push(l); return l; }

  // ---- walk queries
  M.cell = (x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : M.grid[j * GW + i]; };
  M.doorOpen = {};
  M.walkVal = (v) => v >= 1 && v <= 9 ? true : v >= 10 ? !!M.doorOpen[v] : false;
  M.walkable = (x, z) => M.walkVal(M.cell(x, z));
  return M;
}
