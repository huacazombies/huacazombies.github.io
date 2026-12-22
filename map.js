// Shared surface and geometry helpers for the museum (map2.js) and the game: stone, plaster and flame textures,
// carving a museum photo into stone, and wall/floor/arc geometry.
import * as THREE from 'three';

const TAU = Math.PI * 2;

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

export function speckle(g, x, y, w, h, n, a = 0.18) {
  for (let i = 0; i < n; i++) {
    const l = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${l},${l},${l},${rnd() * a})`;
    g.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
  }
}

// cloudy noise that tiles, 0..1, as an N x N array (its own seed, so textures never shift where things stand)
export function noiseField(N, cells, octaves, seed0 = 1, gain = 0.55) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < octaves && cells <= N; o++, cells *= 2, amp *= gain) {
    let q = seed0 * 7919 + o * 104729; const L = new Float32Array(cells * cells);
    for (let i = 0; i < L.length; i++) { q = (q + 0x6D2B79F5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; L[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    const st = cells / N, X0 = new Int32Array(N), X1 = new Int32Array(N), F = new Float32Array(N);
    for (let x = 0; x < N; x++) { const u = x * st, i = Math.floor(u), f = u - i; X0[x] = i; X1[x] = (i + 1) % cells; F[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) {
      const a = X0[y] * cells, b = X1[y] * cells, fy = F[y];
      for (let x = 0; x < N; x++) { const p = L[a + X0[x]], r = L[a + X1[x]], u = L[b + X0[x]], v = L[b + X1[x]], f = F[x], h = p + (r - p) * f, k = u + (v - u) * f; out[y * N + x] += (h + (k - h) * fy) * amp; }
    }
    sum += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
// a texture filled pixel by pixel: px(i, x, y) returns grey or [r, g, b] in 0..255
export function pixelTex(N, px, color = true) {
  const t = canvasTex(N, N, (g) => {
    const im = g.createImageData(N, N), d = im.data;
    for (let i = 0; i < N * N; i++) { const v = px(i, i % N, (i / N) | 0), k = i * 4; if (v.length) { d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = v[2]; } else d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; }
    g.putImageData(im, 0, 0);
  });
  if (!color) t.colorSpace = THREE.NoColorSpace;
  return t;
}

// relief from a height picture, worked out once into a normal map. A plain bump map is measured from one screen pixel to the
// next, so thin joints seen from far off broke up into dotted, crawling lines; this one averages out with distance instead
export function normalTex(src, k = 1, max = 1) {
  const im = src.image, N = im.width, H = im.height, d = im.getContext('2d').getImageData(0, 0, N, H).data;
  const at = (x, y) => d[(((y + H) % H) * N + (x + N) % N) * 4] / 255, cl = (v) => Math.max(-max, Math.min(max, v));
  const t = canvasTex(N, H, (g) => {
    const o = g.createImageData(N, H), q = o.data;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < N; x++, i += 4) {
      const nx = cl((at(x - 1, y) - at(x + 1, y)) * k * 0.5), ny = cl((at(x, y + 1) - at(x, y - 1)) * k * 0.5), l = 127 / Math.hypot(nx, ny, 1);
      q[i] = 128 + nx * l; q[i + 1] = 128 + ny * l; q[i + 2] = 128 + l; q[i + 3] = 255;
    }
    g.putImageData(o, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace; t.repeat.copy(src.repeat);
  return t;
}
// a glow sprite drawn as if it hung `m` metres nearer the eye, so the plinth or floor it sits on can't cut it off in a straight line
export function softGlow(mat, m) {
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  { vec4 q = projectionMatrix * vec4(mvPosition.xy, min(mvPosition.z + ${m.toFixed(2)}, -0.06), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`); };
  mat.customProgramCacheKey = () => 'glow' + m;
  return mat;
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
