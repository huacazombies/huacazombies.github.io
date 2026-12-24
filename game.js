// Huaca: A Night at the Museum — a round-based survival shooter in the galleries of The Precolumbian Museum.
// The guardians are real 3D scans from the museum's open-access collection (CC0), brought to life as rigid
// "living statues" (see statue.js). The museum itself is in map2.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { handMesh, armWear, handGeometry, handSamples, setHandQuality } from './hands.js?v=10';
import { canvasTex, flameTexs, softGlow } from './map.js?v=72';
import { Statue, FIGS } from './statue.js?v=64';

// where the best run is kept in this browser
const BEST_KEY = 'huacaZombiesBest_museum';
// the walk grid's size comes from the map that was built
let CELL = 0.5, GX0 = 0, GZ0 = 0, GW = 1, GH = 1;
import { createPost, museumEnv } from './post.js?v=4';
import * as WM from './weapons.js?v=5';
import { PHONE, createTouch, shrinkTextures, limiter } from './touch.js?v=3';
import { createPad } from './gamepad.js?v=3';
import { createTips } from './tips.js?v=2';

const $ = (s) => document.querySelector(s);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- weapons
// Period weapons of the Andes and Mesoamerica. "pap" is what the Lanzón makes of them.
const WEAPONS = {
  sling:   { name: 'Huaraca', sub: 'braided wool sling', dmg: 130, rate: 0.27, mag: 8, res: 80, reload: 1.2, speed: 90, grav: 3, spread: 0.003, proj: 'stone',
             pap: { name: "Inti's Huaraca", dmg: 420, mag: 12, res: 120, speed: 110, blast: 2.2 } },
  blowgun: { name: 'Cerbatana', sub: 'blowgun', dmg: 90, rate: 0.09, mag: 30, res: 240, reload: 1.6, speed: 120, grav: 1, spread: 0.011, auto: true, proj: 'dart', cost: 1000, ammo: 500,
             pap: { name: 'Night Viper', dmg: 260, mag: 45, res: 360, rate: 0.075 } },
  atlatl:  { name: 'Atlatl', sub: 'spear-thrower', dmg: 900, rate: 0.65, mag: 4, res: 36, reload: 1.6, speed: 72, grav: 5, spread: 0.002, pierce: 6, proj: 'spear', cost: 1500, ammo: 750,
             pap: { name: 'Thunderbird Atlatl', dmg: 2600, mag: 6, res: 54, pierce: 12, blast: 1.6 } },
  triple:  { name: 'Tri-Huaraca', sub: 'stone shower', dmg: 150, rate: 0.5, mag: 6, res: 54, reload: 1.9, speed: 70, grav: 4, spread: 0.06, pellets: 8, proj: 'stone', cost: 1250, ammo: 600,
             pap: { name: 'Hail of the Huaca', dmg: 400, mag: 8, res: 72, pellets: 10 } },
  illapa:  { name: "Illapa's Sling", sub: 'sling of the thunder god', dmg: 4000, rate: 0.75, mag: 8, res: 40, reload: 2.2, speed: 140, grav: 0, spread: 0.002, chain: 7, proj: 'bolt', wonder: true,
             pap: { name: 'Illapa Unbound', dmg: 12000, mag: 10, res: 60, chain: 12 } },
  // three grooved stones on cords: whirled overhead and thrown, they wrap a guardian's legs and hold it where it stands
  liwi:    { name: 'Liwi', sub: 'bolas of the Andean herders', dmg: 300, rate: 0.85, mag: 3, res: 30, reload: 1.5, speed: 34, grav: 5, spread: 0.004, snare: 4, proj: 'bola', cost: 1250, ammo: 600,
             pap: { name: "Condor's Liwi", dmg: 900, mag: 5, res: 50, snare: 6, snareR: 2.6 } },
  // the palm-wood bow of the Antisuyu archers; its chert-tipped arrows go through one guardian into the next
  bow:     { name: 'Chonta Bow', sub: 'palm-wood bow of the Antisuyu', dmg: 650, rate: 0.6, mag: 12, res: 72, reload: 1.7, speed: 115, grav: 1.5, spread: 0.0015, pierce: 3, proj: 'arrow', cost: 2000, ammo: 1000,
             pap: { name: "Amaru's Bow", dmg: 1900, mag: 18, res: 108, pierce: 8, blast: 1.2 } },
};
// the melee weapons: the macana you start with, and the champi (the Inca star mace) bought off a wall to replace it
const MELEE = {
  macana: { name: 'Macana', sub: 'obsidian-edged war club' },
  champi: { name: 'Champi', sub: 'the bronze star mace of the Inca', cost: 3000 },
};
const BOX_POOL = [['sling', 2], ['blowgun', 4], ['atlatl', 4], ['triple', 4], ['liwi', 3], ['bow', 3], ['illapa', 1]];
const BOX_COST = 950, PAP_COST = 5000, GOD_COST = 2500;
// A weapon the Lanzón has awakened can be brought back: a god enters it (a different one each time), and now and then a shot
// that lands lets that god loose around the guardian it hit.
const GODS = {
  inti:   { name: 'Inti', tag: 'fire', what: 'the sun: its shots set guardians on fire', color: '#ffb648' },
  illapa: { name: 'Illapa', tag: 'thunder', what: 'the thunder: its shots stun a whole crowd', color: '#a8e0ff' },
  apu:    { name: 'Apu', tag: 'frost', what: 'the mountain: its shots freeze them to a crawl', color: '#e2f4ff' },
};
// The pututu, the shell trumpet: breaking guardians charges it (a little more each time), blowing it clears the space round you.
const HORN = { r: 7.5, stun: 3.2, T: 1.5, at: 0.5, need: () => Math.min(35, 15 + 5 * (G.hornUses || 0)) };
const hornReady = () => (G.hornN || 0) >= HORN.need();
function weaponStats(slot) {
  const w = WEAPONS[slot.id], s = slot.pap ? { ...w, ...w.pap, slot } : w;
  return P.perks?.includes('store') ? { ...s, res: s.res * 2 } : s; // the Inca storehouse: twice the stones and darts
}

const POWERS = {
  insta:  { img: 'maskette', name: 'INSTA-KILL', sub: 'the greenstone maskette', dur: 30 },
  double: { img: 'balance', name: 'DOUBLE SHELLS', sub: 'the woven balance pans', dur: 30 },
  nuke:   { img: 'ehecatl', name: 'WIND OF EHÉCATL', sub: 'the wind god clears the gallery' },
  ammo:   { img: 'sling', name: 'FULL POUCHES', sub: 'the ceremonial sling' },
  carpenter: { img: 'llama', name: 'LLAMA CARAVAN', sub: 'every doorway sealed again' },
};

// ---------------------------------------------------------------- renderer
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
// Graphics built into the processor (most office laptops) share their memory with it: they start with fewer lights and
// without the extra lighting passes, so the game is smooth there from the first second instead of after it has struggled.
const GPU = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) { return ''; } })();
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(GPU);
const WEAK = PHONE || SOFTWARE || (/intel|radeon(\(tm\))? (r\d |vega \d+ )?graphics|mali|adreno|powervr|geforce (gt|mx|\d{3}m)\b/i.test(GPU) && !/arc/i.test(GPU)) || /[?&]weak/.test(location.search);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 1500);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
const vmHemi = new THREE.HemisphereLight('#dcd8e2', '#3a302c', 1.2);
const vmKey = new THREE.DirectionalLight('#ffe2c4', 1.4); vmKey.position.set(-0.8, 0.65, 0.3); vmKey.target.position.set(0, -0.15, -0.5);
vmScene.add(vmHemi, vmKey, vmKey.target);
if (!WEAK) { // the hands shade each other and what they hold (only while shadows are on: HIGH)
  const sh = vmKey.shadow, c = sh.camera; vmKey.castShadow = true; sh.mapSize.set(1024, 1024);
  c.left = c.bottom = -0.42; c.right = c.top = 0.42; c.near = 0.1; c.far = 2.4; sh.bias = -0.0006; sh.normalBias = 0.0016; sh.radius = 2.5;
}
const vmShade = (o) => { if (!WEAK) o.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial) { m.receiveShadow = true; m.castShadow = !m.userData.noCast; } }); };
// HIGH draws the world through post.js: contact shadows, floor reflections, moon shafts, bloom and the grade; the viewmodel goes on top after it
const post = createPost(renderer, scene, camera, WEAK ? 2 : 4), { bloom, grade } = post;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (quality === 'high') post.setSize(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  vmCam.fov = vmCam.aspect < 1 ? 84 : 58; // a phone held upright: keep the hands in view
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
let quality = PHONE || SOFTWARE ? 'low' : 'high'; // phones start light; HIGH is still there in the pause menu
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- audio (all synthesized)
let ac = null, master = null, noiseBuf = null, muted = false, ambient = null;
function audioInit() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.connect(ac.destination); setGain();
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // wind over the mountains, always
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 0.6;
    const g = ac.createGain(); g.gain.value = 0.035;
    s.connect(f).connect(g).connect(master); s.start();
    ambient = { f, g };
  } catch (e) { ac = null; }
}
function out(pan) { if (pan == null || !ac.createStereoPanner) return master; const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(master); return p; }
function noise(dur, freq, q, gain, type = 'lowpass', to, delay = 0, pan) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out(pan)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(freq, dur, gain, type = 'sine', to, delay = 0, pan, attack = 0.005) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(pan)); o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  sling() { noise(0.22, 400, 2, 0.35, 'bandpass', 2400); noise(0.05, 3000, 1, 0.25, 'highpass', null, 0.18); },
  dart() { noise(0.09, 2500, 3, 0.4, 'bandpass', 900); tone(1800, 0.05, 0.05, 'sine', 900); },
  spear() { noise(0.35, 250, 1.5, 0.5, 'bandpass', 1200); tone(120, 0.2, 0.2, 'triangle', 60); },
  // the bowstring: a low twang that dies fast, and the arrow's hiss
  bow() { tone(110, 0.25, 0.35, 'triangle', 70); tone(220, 0.12, 0.12, 'sawtooth', 140); noise(0.2, 1800, 2, 0.25, 'bandpass', 700, 0.02); },
  // the liwi: cords whirring overhead, then let go
  bola() { for (let k = 0; k < 3; k++) noise(0.12, 500 + k * 150, 3, 0.22, 'bandpass', 1400, k * 0.1); noise(0.3, 900, 1.5, 0.3, 'bandpass', 300, 0.32); },
  snare(pan) { noise(0.15, 700, 2, 0.4, 'bandpass', 250, 0, pan); tone(90, 0.12, 0.25, 'sine', 60, 0.04, pan); },
  thunder() { noise(0.12, 5000, 0.7, 0.7, 'highpass'); noise(1.3, 600, 0.8, 0.9, 'lowpass', 40, 0.03); tone(60, 0.8, 0.6, 'sine', 30, 0.02); },
  clay(head, pan) { tone(head ? 900 : 420, 0.07, 0.3, 'triangle', head ? 500 : 250, 0, pan); noise(0.06, head ? 4000 : 2200, 1, 0.35, 'highpass', null, 0, pan); },
  shatter(pan, big = 1) { noise(0.25 * big, 300, 1, 0.6, 'lowpass', 80, 0, pan); for (let k = 0; k < 7; k++) { noise(rand(0.03, 0.08), rand(2500, 6500), 3, rand(0.1, 0.3), 'bandpass', null, rand(0, 0.35), pan); tone(rand(1500, 3800), 0.06, 0.04, 'sine', null, rand(0.02, 0.4), pan); } },
  wallHit() { noise(0.08, 1800, 1, 0.18, 'bandpass'); },
  crumble(pan) { noise(0.5, 500, 0.8, 0.5, 'lowpass', 90, 0, pan); for (let k = 0; k < 4; k++) noise(0.05, 900, 2, 0.2, 'bandpass', null, rand(0.05, 0.3), pan); },
  thunk() { tone(110, 0.15, 0.4, 'sine', 70); noise(0.1, 400, 1, 0.3); },
  buy() { for (let k = 0; k < 5; k++) { tone(rand(2400, 3600), 0.05, 0.12, 'triangle', null, k * 0.05); noise(0.03, 5000, 4, 0.1, 'bandpass', null, k * 0.05); } },
  deny() { tone(150, 0.2, 0.25, 'square', 110); },
  door() { noise(1.4, 200, 1.5, 0.6, 'lowpass', 60); tone(45, 1.2, 0.4, 'sawtooth', 35); },
  horn(end) { // the pututu: a Strombus shell trumpet, like the ones found buried at Chavín
    const f0 = end ? 92 : 110;
    for (const [m, g] of [[1, 0.35], [2, 0.12], [3, 0.06]]) tone(f0 * m, 2.6, g, 'sawtooth', f0 * m * (end ? 0.85 : 1.02), 0, null, 0.35);
    noise(2.4, 700, 2, 0.08, 'bandpass', 500);
  },
  powerup() { [523, 659, 784, 1046].forEach((f, k) => tone(f, 0.5, 0.12, 'sine', null, k * 0.07)); },
  grab() { [784, 988, 1175, 1568].forEach((f, k) => tone(f, 0.4, 0.15, 'triangle', null, k * 0.05)); noise(0.4, 3000, 2, 0.15, 'bandpass', 6000); },
  hurt() { tone(80, 0.3, 0.7, 'sine', 40); noise(0.25, 700, 1, 0.5, 'lowpass', 100); },
  heart() { tone(55, 0.12, 0.5, 'sine', 40); tone(55, 0.12, 0.35, 'sine', 40, 0.22); },
  groan(pan, gain, run) { const f = rand(70, 110) * (run ? 1.3 : 1); tone(f, rand(0.6, 1.1), 0.12 * gain, 'sawtooth', f * 0.7, 0, pan, 0.15); noise(0.8, rand(350, 600), 4, 0.12 * gain, 'bandpass', 250, 0, pan); },
  rise(pan) { noise(1.0, 250, 1, 0.5, 'lowpass', 70, 0, pan); },
  swing() { noise(0.18, 600, 1.5, 0.35, 'bandpass', 2000); },
  reload() { noise(0.05, 2000, 2, 0.15, 'bandpass'); noise(0.05, 1400, 2, 0.15, 'bandpass', null, 0.3); },
  empty() { tone(900, 0.03, 0.1, 'square'); },
  step() { noise(0.06, 300, 1, 0.08); },
  bark(pan, gain = 1) { tone(rand(190, 240), 0.14, 0.25 * gain, 'sawtooth', 120, 0, pan); noise(0.12, 900, 3, 0.2 * gain, 'bandpass', 500, 0, pan); },
  bray(pan, gain = 1) { tone(rand(300, 360), 0.45, 0.13 * gain, 'sawtooth', 210, 0, pan, 0.04); tone(rand(150, 180), 0.5, 0.1 * gain, 'triangle', 110, 0.05, pan, 0.05); noise(0.3, 1100, 3, 0.07 * gain, 'bandpass', 600, 0, pan); },
  lever() { noise(0.06, 1800, 3, 0.4, 'bandpass'); tone(150, 0.12, 0.3, 'square', 80, 0.03); },
  buzz() { for (const d of [0, 0.26, 0.52]) tone(620, 0.16, 0.1, 'square', 600, d); },
  burn(pan, gain) { noise(1.1, 420, 0.7, 0.5 * gain, 'lowpass', 200, 0, pan); noise(0.9, 1500, 0.8, 0.16 * gain, 'bandpass', 800, 0.05, pan); },
  howl() { for (const [d, p] of [[0, -0.6], [0.5, 0.5], [1.1, 0]]) tone(rand(280, 330), 1.6, 0.09, 'sine', rand(520, 600), d, p, 0.3); noise(2.5, 200, 1, 0.15, 'lowpass', 60); },
  click(pan) { for (let k = 0; k < 3; k++) noise(0.025, 3500, 5, 0.18, 'bandpass', null, k * 0.07, pan); },
  gulp() { for (let k = 0; k < 3; k++) { tone(160, 0.12, 0.25, 'sine', 90, k * 0.28); noise(0.1, 500, 2, 0.12, 'bandpass', 250, k * 0.28); } },
  chant() { [220, 277, 330, 277, 247].forEach((f, k) => tone(f, 0.8, 0.12, 'triangle', f * 1.01, k * 0.45, null, 0.15)); },
  drum() { for (let k = 0; k < 3; k++) { tone(58, 0.5, 0.6, 'sine', 34, k * 0.32); noise(0.3, 160, 1, 0.4, 'lowpass', 50, k * 0.32); } },
  roll(pan, gain) { noise(0.35, 140, 1.2, 0.25 * gain, 'lowpass', 90, 0, pan); },
  bonk(pan) { tone(160, 0.25, 0.5, 'triangle', 90, 0, pan); noise(0.15, 1200, 2, 0.3, 'bandpass', 400, 0, pan); },
  stomp(pan, gain = 1) { tone(48, 0.35, 0.5 * gain, 'sine', 30, 0, pan); noise(0.25, 220, 1, 0.3 * gain, 'lowpass', 60, 0, pan); },
  roar(big = 1) { for (const m of [1, 1.5, 2.02]) tone(70 * m / big, 1.8, 0.22 / m, 'sawtooth', 45 * m / big, 0, null, 0.2); noise(1.8, 380, 1.5, 0.35, 'bandpass', 150); },
  charged() { [392, 523, 784].forEach((f, k) => tone(f, 0.5, 0.1, 'triangle', null, k * 0.08)); },
  pututu() { for (const [m, g] of [[1, 0.5], [2, 0.2], [3, 0.1], [4.02, 0.05]]) tone(104 * m, 1.3, g, 'sawtooth', 118 * m, 0, null, 0.06); noise(0.5, 180, 0.8, 0.8, 'lowpass', 50); noise(1.1, 800, 2, 0.12, 'bandpass', 500); },
  zap(pan) { noise(0.12, 5200, 0.8, 0.4, 'highpass', null, 0, pan); tone(1400, 0.18, 0.12, 'sawtooth', 180, 0, pan); noise(0.4, 700, 1, 0.3, 'lowpass', 90, 0.03, pan); },
  frost(pan) { for (let k = 0; k < 6; k++) tone(rand(1800, 3800), 0.18, 0.05, 'triangle', null, k * 0.035, pan); noise(0.5, 4200, 1.5, 0.22, 'highpass', null, 0, pan); },
  charge(pan) { noise(0.8, 260, 2, 0.45, 'bandpass', 2400, 0, pan); tone(80, 0.8, 0.22, 'sawtooth', 300, 0, pan, 0.3); },
  spit(pan) { noise(0.3, 900, 2, 0.35, 'bandpass', 2600, 0, pan); tone(240, 0.25, 0.15, 'square', 120, 0, pan); },
  slam() { tone(36, 1.2, 0.9, 'sine', 22); noise(1.2, 300, 0.8, 0.9, 'lowpass', 40); noise(0.2, 2500, 1, 0.4, 'highpass'); },
  whoosh() { noise(1.2, 200, 1, 0.5, 'bandpass', 1800); tone(90, 1, 0.2, 'triangle', 180); },
  soul(pan) { tone(rand(700, 900), 0.6, 0.05, 'sine', rand(1300, 1600), 0, pan, 0.1); },
  victory() { [262, 330, 392, 523, 392, 523, 659].forEach((f, k) => tone(f, 1.1, 0.14, 'triangle', f, k * 0.3, null, 0.08)); },
};
let fluteT = 20;
function flute() { // a distant bone flute, pentatonic, now and then
  const notes = [392, 440, 523, 587, 659, 784];
  let t = 0;
  for (let k = 0; k < 5; k++) { const f = pick(notes), d = rand(0.35, 0.8); tone(f, d, 0.035, 'sine', f * 0.995, t, rand(-0.6, 0.6), 0.08); t += d * 0.8; }
}

// ---------------------------------------------------------------- loading
const A = { models: {}, img: {}, atlas: {}, scan: {}, meta: null };
const WALKERS = ['cape', 'headdress', 'seated', 'warrior'];
const DOGS = ['dog', 'dog2'];
const CRABS = ['crab', 'crab2', 'crab3', 'crab4'];
// perks: you drink from (or make an offering at) a shrine to a real object in the collection
const PERKS = {
  stone:  { name: 'STONE SKIN', sub: 'chicha from the Chimú silver bowl', cost: 2500, img: 'bowl_p', tilt: 0.75, color: '#c8372a', what: 'take five blows instead of two' },
  quick:  { name: 'QUICK HANDS', sub: 'cacao from the spider-monkey cup', cost: 3000, img: 'monkey_p', tilt: 1.25, color: '#3fa860', what: 'reload twice as fast' },
  breath: { name: 'SECOND BREATH', sub: 'chicha from the Maize God vessel', cost: 500, img: 'maize_p', tilt: 1.25, color: '#e0b45a', what: 'rise again once when you fall' },
  fang:   { name: 'JAGUAR FANG', sub: 'from the spout of the fanged deity vessel', cost: 2000, img: 'fanged_p', tilt: 1.75, spout: true, color: '#e08a2a', what: 'faster and harder throws' },
  run:    { name: 'LONG RUN', sub: 'from the spout of the raptor-fish vessel', cost: 2000, img: 'raptor_p', tilt: 1.75, spout: true, color: '#6a8ad8', what: 'run faster and farther' },
  store:  { name: 'STOREHOUSE', sub: 'chicha from the lacquered Inca qero', cost: 2500, img: 'q_qero', tilt: 1.25, color: '#d9702a', what: 'fill your pouches and carry twice the stones and darts' },
};
const MAX_PERKS = 4;
const OFFERINGS = ['maize', 'monkey', 'bowl', 'raptor', 'fanged', 'strombus', 'shelled', 'crabjar', 'dogs', 'flute', 'janus', 'lord'];
const UNHUNG = 'temple poporo chicome p_radiant p_mask s_olmec s_volcanic s_cacique s_aztec s_jaguar s_feline s_mortar s_warrior p_cfel p_croc p_staff2 p_camelid h_snakes h_twin h_bag h_face j_mask c_sleep c_shark mo_runners n_hunter y_split ch_feline'.split(' ');
const ASSET_V = 6; // bump when models/ or img/ change, so browsers drop their cached copies
const NEWER = { janus: 7 }; // single files rebuilt since: only these are fetched again
const ver = (id) => NEWER[id] || ASSET_V;
// One file, however bad the line is. It only counts as stuck when not a single byte has come for 12 s (30 s for the first), and then
// it goes on from the bytes it already has. It gives up when 3 minutes bring nothing new, or when the site keeps answering with an error.
async function download(url) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let parts = [], got = 0, best = 0, dry = 0, gain = performance.now(), tag = '', type = '';
  for (;;) {
    const ctl = new AbortController(); let last = performance.now(), dead = false, limit = 30000;
    const watch = setInterval(() => { if (performance.now() - last > limit) { dead = true; ctl.abort(); } }, 1000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: got ? { Range: `bytes=${got}-` } : {} });
      if (!r.ok) throw Object.assign(new Error(`${r.status} for ${url}`), { restart: r.status === 416, status: r.status });
      last = performance.now(); limit = 12000;
      const t = (r.headers.get('ETag') || '').replace(/^W\/|"/g, '').split('-').pop(); // GitHub's servers date the same file differently: its size is what they agree on
      if (got && r.status === 206 && (!(r.headers.get('Content-Range') || '').startsWith(`bytes ${got}-`) || t !== tag || r.headers.get('Content-Encoding'))) throw Object.assign(new Error('changed: ' + url), { restart: true });
      if (r.status !== 206) { parts = []; got = 0; type = r.headers.get('Content-Type') || ''; } // the whole file from the start
      tag = t;
      for (const rd = r.body.getReader(); ;) {
        const { done, value } = await rd.read(); if (done) break;
        last = download.last = performance.now(); parts.push(value); got += value.length; download.bytes += value.length;
        if (got > best) { best = got; dry = 0; gain = last; }
      }
      return new Blob(parts, { type });
    } catch (e) {
      if (e.restart) { parts = []; got = 0; }
      dry++;
      if (e.status && dry >= (e.status === 404 ? 3 : 6) || performance.now() - gain > 180000) throw dead ? new Error('the connection stopped at ' + url) : e;
      await wait(Math.min(8000, 500 * 2 ** dry));
    } finally { clearInterval(watch); }
  }
}
download.bytes = 0; download.last = 0; download.quiet = () => (performance.now() - download.last) / 1000;
async function load() {
  A.meta = JSON.parse(await (await download('assets.json?v=16')).text());
  sculptHands();
  // photos in the collection list that nothing in the museum hangs aren't fetched
  for (const id of UNHUNG) delete A.meta.images[id];
  // the museum's cut-out object photos, one atlas per gallery (map2.js gives them depth)
  const atlases = Object.entries(A.meta.atlases || {});
  const scans = Object.keys(A.meta.scans || {}); // the museum's own 3D scans for the gallery cases
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  // A few files at a time (all 200 at once starve each other on a slow line), each one patiently: see download()
  const turn = limiter(8);
  const get = async (url, make) => {
    if (PHONE) return turn(async () => { const r = await make(await download(url)); if (r.scene) await shrinkTextures(r.scene, url.startsWith('models/s_') ? 512 : 1024); return r; }); // unpacked in turn too: a phone has little memory
    return make(await turn(() => download(url)));
  };
  const loader = { loadAsync: (url) => get(url, async (b) => gl.parseAsync(await b.arrayBuffer(), 'models/')) };
  const tlr = { loadAsync: (url) => get(url, async (b) => { const u = URL.createObjectURL(b); try { return await tl.loadAsync(u); } finally { URL.revokeObjectURL(u); } }) };
  const optional = (p) => p.catch((e) => console.warn('left out:', e.message)); // a display piece that never arrives isn't worth a frozen game
  const ids = [...WALKERS, ...DOGS, ...CRABS, 'nazca', 'tank', ...OFFERINGS];
  let done = 0;
  const total = ids.length + Object.keys(A.meta.images).length + atlases.length + scans.length;
  const began = performance.now(), say = () => { // on a slow line one file can take a while: the megabytes show it is still coming
    const slow = performance.now() - began > 12000;
    $('#loadText').textContent = `Lighting the torches… ${done}/${total}` + (slow ? ` · ${(download.bytes / 1e6).toFixed(1)} MB` : '') + (slow && download.quiet() > 6 ? ' · waiting for the connection' : '');
  };
  const tick = () => { done++; say(); }, clock = setInterval(say, 1000);
  try { await Promise.all([
    ...ids.map(async (id) => {
      const g = await loader.loadAsync(`models/${id}.glb?v=${ver(id)}`);
      // scans of open vessels have no inside surface: draw both sides so they never look hollow or see-through
      g.scene.traverse((c) => { if (c.isMesh) { c.material.side = THREE.DoubleSide; if (c.material.map) c.material.map.anisotropy = PHONE ? 4 : 16; } });
      A.models[id] = g.scene; tick();
    }),
    ...Object.keys(A.meta.images).map(async (id) => { const t = await tlr.loadAsync(`img/${id}.jpg?v=${ASSET_V}`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = PHONE ? 4 : 16; A.img[id] = t; tick(); }),
    ...atlases.map(([room, a]) => optional((async () => { const t = await tlr.loadAsync(`${a.file}?v=${ASSET_V}`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = PHONE ? 4 : 8; A.atlas[room] = t; })()).then(tick)),
    ...scans.map((id) => optional((async () => {
      const g = await loader.loadAsync(`models/${id}.glb?v=${ASSET_V}`);
      g.scene.traverse((c) => { if (c.isMesh) { c.material.side = THREE.DoubleSide; if (c.material.map) c.material.map.anisotropy = PHONE ? 4 : 8; } });
      A.scan[id] = g.scene;
    })()).then(tick)),
  ]); } finally { clearInterval(clock); }
  WM.setWeaponImages(A.img);
  // the two Wari pieces that wake in the Hall of Empires are display scans: the jar stands as it is, the llama turns so its head leads
  const wake = (id, scan, ry) => {
    const o = A.scan[scan]; if (!o) return;
    const g = new THREE.Group(), c = o.clone(true), m = A.meta.scans[scan]; c.rotation.y = ry; g.add(c); A.models[id] = g;
    A.meta.models[id] = { ...m, size: ry ? [m.size[2], m.size[1], m.size[0]] : m.size };
  };
  wake('warijar', 's_wari-face-neck-jar-confronting-felines', 0);
  wake('camelid', 's_wari-recumbent-camelid-effigy-vessel', Math.PI / 2);
  makeQero();
}
// The lacquered qero, turned on a lathe from the outline of its own photo: a cup you can really drink from
function makeQero() {
  const o = A.meta.objects?.oi20, t = A.atlas.inca; if (!o || !t) return;
  const c = document.createElement('canvas'), [u0, v0, u1, v1] = o.rect, W = 96, H = 120; c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }), im = t.image; g.drawImage(im, u0 * im.width, v0 * im.height, (u1 - u0) * im.width, (v1 - v0) * im.height, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, half = [], mid = [];
  for (let y = 0; y < H; y++) { let a = W, b = 0; for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 128) { a = Math.min(a, x); b = Math.max(b, x); } half.push(Math.max(0, b - a) / 2); mid.push((a + b) / 2); }
  const NY = 28, NT = 40, top = 0.085, foot = 0.96, pos = [], uv = [], idx = [], R = [];
  for (let j = 0; j <= NY; j++) {
    const k = j / NY, y = Math.round((top + (foot - top) * k) * (H - 1)), r = (half[Math.max(0, y - 1)] + half[y] + half[Math.min(H - 1, y + 1)]) / 3 / H; R.push(r);
    const v = 0.17 + (0.95 - 0.17) * k, row = Math.round(v * (H - 1)); // the photo looks down into the cup a little: its painted side starts below the rim
    for (let i = 0; i <= NT; i++) {
      const a = i / NT * TAU, s = Math.sin(a);
      pos.push(r * s, (1 - k) * (foot - top), r * Math.cos(a)); uv.push(u0 + (mid[row] + half[row] * s * 0.95) / W * (u1 - u0), 1 - (v0 + v * (v1 - v0)));
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NT; i++) { const a = j * (NT + 1) + i, b = a + NT + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const h = foot - top, r0 = R[0], inside = new THREE.LatheGeometry([[0, 0.12], [R[NY - 4] * 0.8, 0.12], [R[NY >> 1] * 0.86, h * 0.5], [r0 * 0.9, h - 0.01], [r0 * 0.95, h + 0.008], [r0, h]].map(([x, y]) => new THREE.Vector2(x, y)), NT);
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, side: THREE.DoubleSide })), new THREE.Mesh(inside, new THREE.MeshStandardMaterial({ color: '#1c120e', roughness: 0.6, side: THREE.DoubleSide })));
  A.models.qero = grp; A.meta.models.qero = { ...o, size: [r0 * 2, h, r0 * 2] };
}

// ---------------------------------------------------------------- game state
let M = null; // the map
const G = {
  state: 'loading', time: 0, round: 0, points: 500, kills: 0, heads: 0, downs: 0,
  toSpawn: 0, spawnT: 0, breakT: 0, roundKills: 0, drops: 0, zhp: 150,
  powers: {}, boxUses: 0,
  dogRound: false, nextDog: 5, firstDog: Infinity, fogK: 0, breathBuys: 0,
};
const P = {
  pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, onGround: true, hp: 100, hurtT: 9, regen: 0,
  slots: [], cur: 0, fireT: 0, reloadT: 0, reloadDur: 1, meleeT: 0, swapT: 0, aim: 0, bob: 0, bobAmp: 0, kick: 0, stepT: 0, sens: 1, melee: 'macana',
  maxHp: 100, perks: [], drinkT: 0, drinkPerk: null, grabT: 0, invT: 0, shake: 0,
};
const zombies = [];
const projectiles = [];
const fx = { parts: [], chunks: [], bolts: [], dust: [] };
const drops = [];
let box = null, lanzon = null;

const keys = new Set();
keys.add = (c) => { if (c === 'KeyE' && !keys.has(c) && G.state === 'play') keys.tapE = true; return Set.prototype.add.call(keys, c); }; // a press shorter than one frame still counts
const mouse = { left: false, right: false };

// ---------------------------------------------------------------- collision on the walk grid
function walkIJ(i, j) { return i >= 0 && j >= 0 && i < GW && j < GH && M.walkVal(M.grid[j * GW + i]); }
function pushOut(p, r) {
  for (let it = 0; it < 3; it++) {
    let moved = false;
    const i0 = Math.floor((p.x - r - GX0) / CELL), i1 = Math.floor((p.x + r - GX0) / CELL);
    const j0 = Math.floor((p.z - r - GZ0) / CELL), j1 = Math.floor((p.z + r - GZ0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (walkIJ(i, j)) continue;
      const bx0 = GX0 + i * CELL, bz0 = GZ0 + j * CELL;
      const nx = clamp(p.x, bx0, bx0 + CELL), nz = clamp(p.z, bz0, bz0 + CELL);
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) { p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); }
        else { const cx = bx0 + CELL / 2, cz = bz0 + CELL / 2; if (Math.abs(p.x - cx) > Math.abs(p.z - cz)) p.x = p.x > cx ? bx0 + CELL + r : bx0 - r; else p.z = p.z > cz ? bz0 + CELL + r : bz0 - r; }
        moved = true;
      }
    }
    if (!moved) break;
  }
}
function lineWalkable(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
  for (let k = 1; k < n; k++) { const t = k / n; if (!M.walkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  return true;
}
function solidAt(x, y, z) { // for projectiles
  if (y < 0) return true;
  for (const s of M.solids) if (y < s.h && Math.hypot(x - s.x, z - s.z) < s.r) return true; // the Lanzón
  const c = M.cell(x, z); if (c >= 10 && !M.doorOpen[c]) return true; // a closed shutter
  const v = M.visAt(x, z);
  if (v === 0) return y < (M.solidH ?? 2.8); // a wall this high, open air above it
  if (v > 0) return y > v;
  return false;
}

// ---------------------------------------------------------------- flow field toward the player
let flow = new Int16Array(1); // sized when the map is built
let flowCell = -1, flowDirty = true;
// can a body step from a cell to the one beside it? Only where the way is a clear metre wide: two objects set corner to
// corner leave a pinch that single cells pass through but guardians don't
let floor = new Uint8Array(1);
const fl = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && floor[j * GW + i];
const stepOK = (i, j, di, dj) => fl(i + di, j + dj) && (di ? (fl(i, j - 1) && fl(i + di, j - 1)) || (fl(i, j + 1) && fl(i + di, j + 1))
  : (fl(i - 1, j) && fl(i - 1, j + dj)) || (fl(i + 1, j) && fl(i + 1, j + dj)));
function updateFlow() {
  const pi = Math.floor((P.pos.x - GX0) / CELL), pj = Math.floor((P.pos.z - GZ0) / CELL);
  const c = pj * GW + pi;
  if (c === flowCell && !flowDirty) return;
  if (flowDirty) { floor = new Uint8Array(GW * GH); for (let k = 0; k < floor.length; k++) floor[k] = M.walkVal(M.grid[k]) ? 1 : 0; }
  flowCell = c; flowDirty = false;
  flow.fill(-1);
  const q = new Int32Array(GW * GH); let h = 0, t = 0;
  if (!walkIJ(pi, pj)) return;
  flow[c] = 0; q[t++] = c;
  while (h < t) {
    const k = q[h++], i = k % GW, j = (k / GW) | 0, d = flow[k] + 1;
    if (i > 0 && flow[k - 1] < 0 && stepOK(i, j, -1, 0)) { flow[k - 1] = d; q[t++] = k - 1; }
    if (i < GW - 1 && flow[k + 1] < 0 && stepOK(i, j, 1, 0)) { flow[k + 1] = d; q[t++] = k + 1; }
    if (j > 0 && flow[k - GW] < 0 && stepOK(i, j, 0, -1)) { flow[k - GW] = d; q[t++] = k - GW; }
    if (j < GH - 1 && flow[k + GW] < 0 && stepOK(i, j, 0, 1)) { flow[k + GW] = d; q[t++] = k + GW; }
  }
}
function flowAt(x, z) { const i = Math.floor((x - GX0) / CELL), j = Math.floor((z - GZ0) / CELL); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : flow[j * GW + i]; }
// is there room for a body (30 cm either side) along a straight line?
function bodyLine(ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / l * 0.3, oz = (bx - ax) / l * 0.3;
  return lineWalkable(ax + ox, az + oz, bx + ox, bz + oz) && lineWalkable(ax - ox, az - oz, bx - ox, bz - oz);
}
// next waypoint along the field: the lowest neighbour, looking two cells ahead
function flowNext(x, z, outV) {
  let i = Math.floor((x - GX0) / CELL), j = Math.floor((z - GZ0) / CELL);
  for (let step = 0; step < 2; step++) {
    const d0 = flow[j * GW + i];
    let best = d0 < 0 ? 1e9 : d0, bi = i, bj = j;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj;
      if (di && dj ? !walkIJ(ni, nj) || !walkIJ(i + di, j) || !walkIJ(i, j + dj) : !stepOK(i, j, di, dj)) continue;
      const d = flow[nj * GW + ni];
      if (d >= 0 && d + (di && dj ? 0.4 : 0) < best) { best = d + (di && dj ? 0.4 : 0); bi = ni; bj = nj; }
    }
    if (bi === i && bj === j) break;
    // the second cell only if a body fits on the straight line to it: aiming past a corner wedged guardians against it
    if (step && !bodyLine(x, z, GX0 + (bi + 0.5) * CELL, GZ0 + (bj + 0.5) * CELL)) break;
    i = bi; j = bj;
  }
  outV.set(GX0 + (i + 0.5) * CELL, 0, GZ0 + (j + 0.5) * CELL);
  return outV;
}

// ---------------------------------------------------------------- fx
// broken clay: irregular flattened chips (sherds), not flat triangles, with a fired-clay grain so they read in torchlight
const shardGeos = [0, 1, 2, 3, 4, 5].map((k) => {
  const g = new THREE.IcosahedronGeometry(0.06, 0), p = g.attributes.position;
  const sx = 0.8 + Math.random() * 0.6, sy = 0.28 + Math.random() * 0.22, sz = 0.7 + Math.random() * 0.6;
  for (let i = 0; i < p.count; i++) { const j = 0.75 + Math.random() * 0.5; p.setXYZ(i, p.getX(i) * sx * j, p.getY(i) * sy * j, p.getZ(i) * sz * j); }
  g.computeVertexNormals(); return g;
});
const clayGrain = canvasTex(64, 64, (g, w) => { g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, w, w); for (let i = 0; i < 700; i++) { const v = 150 + Math.random() * 105; g.fillStyle = `rgba(${v},${v * 0.92},${v * 0.84},${0.4 + Math.random() * 0.5})`; g.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); } });
// every chip in the air or on the floor, drawn with one call per shape (they used to cost one each, up to 400 in a big fight)
const PARTS = 400, shardMat = new THREE.MeshStandardMaterial({ map: clayGrain, roughness: 0.8, flatShading: true });
const shardLots = shardGeos.map((g) => {
  const m = new THREE.InstancedMesh(g, shardMat, PARTS); m.setColorAt(0, new THREE.Color(1, 1, 1));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
  m.count = 0; m.frustumCulled = false; m.name = 'shards'; scene.add(m); return m;
});
const shardCols = {}, shardCol = (c) => (shardCols[c] ||= new THREE.Color(c).multiplyScalar(1.15).addScalar(0.004));
function drawShards() {
  for (const l of shardLots) l.count = 0;
  for (const p of fx.parts) { const l = shardLots[p.g], i = l.count++; p.m.updateMatrix(); l.setMatrixAt(i, p.m.matrix); l.setColorAt(i, p.c); }
  for (const l of shardLots) if (l.count) for (const a of [l.instanceMatrix, l.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.count * a.itemSize); a.needsUpdate = true; }
}
function burst(pos, n, color, speed = 4, size = 1, up = 2) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Object3D(); // only its place and turn: drawShards() draws it
    m.position.copy(pos);
    const s = size * rand(0.5, 1.5); m.scale.setScalar(s);
    const v = new V3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.3, 1)); v.y += up;
    fx.parts.push({ m, g: i % shardGeos.length, c: shardCol(color), v, life: rand(0.5, 1.2), s, spin: new V3(rand(-12, 12), rand(-12, 12), rand(-12, 12)) });
  }
  while (fx.parts.length > PARTS) fx.parts.shift();
}
const dustTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
function dust(pos, n = 4, color = '#8a7a66', size = 0.6, up = 0.6) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, opacity: 0.55, depthWrite: false }));
    s.position.copy(pos).add(new V3(rand(-0.2, 0.2), rand(0, 0.2), rand(-0.2, 0.2)));
    s.scale.setScalar(size * rand(0.6, 1.2)); scene.add(s);
    fx.dust.push({ s, v: new V3(rand(-0.4, 0.4), rand(0.2, up), rand(-0.4, 0.4)), life: rand(0.6, 1.2), max: 1.2, g: size });
  }
}
function lightning(a, b, color = '#a8e8ff') {
  const pts = [a.clone()];
  const n = Math.max(4, Math.floor(a.distanceTo(b) / 0.5));
  for (let k = 1; k < n; k++) pts.push(a.clone().lerp(b, k / n).add(new V3(rand(-0.25, 0.25), rand(-0.25, 0.25), rand(-0.25, 0.25))));
  pts.push(b.clone());
  // two flat ribbons turned to your eye, a wide faint one round a thin bright one (plain lines are a hair wide on any screen)
  const l = new THREE.Group(), side = new V3(), eye = new V3();
  for (const [w, o] of [[0.075, 0.3], [0.02, 1]]) {
    const pos = [], idx = [];
    for (let k = 0; k < pts.length; k++) {
      side.subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]).cross(eye.subVectors(camera.position, pts[k])).normalize().multiplyScalar(Math.min(w * (k && k < pts.length - 1 ? 1 : 0.3), eye.length() * w * 0.2)); // (never fat, even right by your eye)
      pos.push(pts[k].x + side.x, pts[k].y + side.y, pts[k].z + side.z, pts[k].x - side.x, pts[k].y - side.y, pts[k].z - side.z);
      if (k) { const q = k * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1, q - 2, q, q - 1, q, q + 1, q - 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.userData.o = o; l.add(m);
  }
  scene.add(l); fx.bolts.push({ l, life: 0.18 });
}
// ---------------------------------------------------------------- air: dust in the torchlight, embers off the fires, mist on the ground
const atmos = { motes: null, embers: [], mist: [], emberT: 0 };
const softTex = canvasTex(32, 32, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const mistTex = canvasTex(256, 256, (g, w) => { // soft cloud, made of overlapping blobs
  for (let k = 0; k < 40; k++) { const x = rand(0.2, 0.8) * w, y = rand(0.2, 0.8) * w, r = rand(0.12, 0.3) * w; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }
});
const MOTES = 520, MOTE_BOX = 18;
function initAtmos() {
  const pos = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) { pos[i * 3] = rand(-1, 1) * MOTE_BOX / 2; pos[i * 3 + 1] = rand(0.1, 3.2); pos[i * 3 + 2] = rand(-1, 1) * MOTE_BOX / 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  atmos.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: softTex, color: '#ffd9a8', size: 0.035, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  atmos.motes.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, scale * 0.013);\n#include <fog_vertex>'); }; // no balloons right at the eye
  atmos.motes.frustumCulled = false; scene.add(atmos.motes);
  atmos.seed = new Float32Array(MOTES).map(() => Math.random() * TAU);
  // low mist lying in the open courts (none in the museum): only where there is sky
  for (let k = 0; k < (M.mist ?? 70); k++) {
    let x, z, tries = 0;
    do { x = GX0 + Math.random() * GW * CELL; z = GZ0 + Math.random() * GH * CELL; tries++; } while ((!M.walkable(x, z) || M.visAt(x, z) >= 0) && tries < 60);
    if (tries >= 60) continue;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: '#8f9bb8', transparent: true, opacity: 0, depthWrite: false, fog: true }));
    s.position.set(x, rand(0.2, 0.55), z); s.scale.set(rand(5, 9), rand(1.2, 2), 1); s.material.rotation = rand(0, TAU);
    s.userData = { ph: rand(0, TAU), base: rand(0.15, 0.3), vx: rand(-0.15, 0.15), vz: rand(-0.15, 0.15), x, z };
    scene.add(s); atmos.mist.push(s);
  }
}
function updateAtmos(dt) {
  if (!atmos.motes) { if (M && M.walkable) initAtmos(); else return; }
  // motes: a box of dust that follows the camera, drifting and wrapping, so the air always has some in it
  const p = atmos.motes.geometry.attributes.position, a = p.array, cx = camera.position.x, cz = camera.position.z, hb = MOTE_BOX / 2;
  for (let i = 0; i < MOTES; i++) {
    const sd = atmos.seed[i];
    let x = a[i * 3] + Math.sin(G.time * 0.3 + sd) * 0.05 * dt, y = a[i * 3 + 1] + Math.sin(G.time * 0.5 + sd * 3) * 0.04 * dt + 0.01 * dt, z = a[i * 3 + 2] + Math.cos(G.time * 0.27 + sd) * 0.05 * dt;
    if (x - cx > hb) x -= MOTE_BOX; else if (x - cx < -hb) x += MOTE_BOX;
    if (z - cz > hb) z -= MOTE_BOX; else if (z - cz < -hb) z += MOTE_BOX;
    if (y > 3.3) y = 0.1;
    a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
  }
  p.needsUpdate = true;
  // embers: sparks lifting off the fires near you, swaying, dimming
  atmos.emberT -= dt;
  if (atmos.emberT < 0) {
    atmos.emberT = 0.05;
    for (const f of M.flames) {
      if (!f.fl || !f.fl.visible || Math.random() > 0.35) continue;
      const w = f.fl.getWorldPosition(_pp); if (w.distanceTo(camera.position) > 22) continue;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: pick(['#ffb347', '#ff8a2a', '#ffd27a']), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.copy(w).add(new V3(rand(-0.12, 0.12), 0.15, rand(-0.12, 0.12))); s.scale.setScalar(rand(0.03, 0.06)); scene.add(s);
      atmos.embers.push({ s, v: new V3(rand(-0.2, 0.2), rand(0.6, 1.3), rand(-0.2, 0.2)), life: rand(1.2, 2.4), max: 2.4, ph: rand(0, TAU) });
    }
    while (atmos.embers.length > 160) { const e = atmos.embers.shift(); scene.remove(e.s); e.s.material.dispose(); }
  }
  for (let i = atmos.embers.length - 1; i >= 0; i--) {
    const e = atmos.embers[i]; e.life -= dt;
    e.v.x += Math.sin(G.time * 3 + e.ph) * 0.6 * dt; e.s.position.addScaledVector(e.v, dt);
    e.s.material.opacity = clamp(e.life / 1.2, 0, 1) * (0.7 + 0.3 * Math.sin(G.time * 20 + e.ph));
    if (e.life <= 0) { scene.remove(e.s); e.s.material.dispose(); atmos.embers.splice(i, 1); }
  }
  // mist: slow drift round its spot, fading in and out, thinner close up so it never blinds you
  for (const s of atmos.mist) {
    const u = s.userData;
    s.position.x = u.x + Math.sin(G.time * 0.05 + u.ph) * 2 + u.vx * Math.sin(G.time * 0.02) * 10;
    s.position.z = u.z + Math.cos(G.time * 0.04 + u.ph) * 2 + u.vz * Math.sin(G.time * 0.02) * 10;
    const d = s.position.distanceTo(camera.position);
    s.material.opacity = u.base * (0.7 + 0.3 * Math.sin(G.time * 0.2 + u.ph)) * smooth(1.5, 5, d);
  }
}
// where a shot strikes stone: a chipped, scorched pock that fades out after a while
const markTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(10,8,6,.95)'); gr.addColorStop(0.35, 'rgba(25,20,15,.75)'); gr.addColorStop(0.7, 'rgba(60,50,40,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(15,12,9,.6)'; g.lineWidth = 1.5;
  for (let k = 0; k < 7; k++) { const a = Math.random() * TAU, r0 = w * 0.14, r1 = w * rand(0.3, 0.48); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r0, w / 2 + Math.sin(a) * r0); g.lineTo(w / 2 + Math.cos(a + rand(-0.2, 0.2)) * r1, w / 2 + Math.sin(a + rand(-0.2, 0.2)) * r1); g.stroke(); }
});
const markGeo = new THREE.PlaneGeometry(1, 1);
const markMat = new THREE.MeshBasicMaterial({ map: markTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
fx.marks = [];
function impactMark(q, dir, size) {
  // walk in to the surface, then find which way it faces
  let s = null;
  for (let t = 0; t <= 0.3; t += 0.01) { const x = q.x + dir.x * t, y = q.y + dir.y * t, z = q.z + dir.z * t; if (solidAt(x, y, z)) { s = new V3(x, y, z); break; } }
  if (!s) return;
  const ax = [[Math.abs(dir.x), new V3(-Math.sign(dir.x), 0, 0)], [Math.abs(dir.y), new V3(0, -Math.sign(dir.y), 0)], [Math.abs(dir.z), new V3(0, 0, -Math.sign(dir.z))]].sort((a, b) => b[0] - a[0]);
  let n = null;
  for (const [, c] of ax) if (!solidAt(s.x + c.x * 0.03, s.y + c.y * 0.03, s.z + c.z * 0.03)) { n = c; break; }
  if (!n) return;
  // snap onto the face of the stone
  for (let k = 0; k < 12 && !solidAt(s.x - n.x * 0.006, s.y - n.y * 0.006, s.z - n.z * 0.006); k++) s.addScaledVector(n, -0.006);
  const m = new THREE.Mesh(markGeo, markMat.clone());
  m.position.copy(s).addScaledVector(n, 0.012); m.lookAt(m.position.clone().add(n)); m.rotateZ(rand(0, TAU));
  m.scale.setScalar(size * rand(0.8, 1.2)); scene.add(m);
  fx.marks.push({ m, life: 25 });
  while (fx.marks.length > 70) { const o = fx.marks.shift(); scene.remove(o.m); o.m.material.dispose(); }
}
function updateFx(dt) {
  for (let i = fx.marks.length - 1; i >= 0; i--) {
    const o = fx.marks[i]; o.life -= dt;
    if (o.life < 3) o.m.material.opacity = Math.max(0, o.life / 3);
    if (o.life <= 0) { scene.remove(o.m); o.m.material.dispose(); fx.marks.splice(i, 1); }
  }
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.v.y -= 15 * dt; p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt;
    if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; p.spin.multiplyScalar(0.7); }
    p.life -= dt;
    if (p.life < 0.25) p.m.scale.setScalar(p.s * Math.max(0, p.life / 0.25));
    if (p.life <= 0) fx.parts.splice(i, 1);
  }
  drawShards();
  for (let i = fx.chunks.length - 1; i >= 0; i--) {
    const c = fx.chunks[i];
    c.v.y -= 14 * dt;
    const ox = c.o.position.x, oz = c.o.position.z;
    c.o.position.addScaledVector(c.v, dt);
    // pieces bounce off walls and the gallery roof instead of passing through them
    if (solidAt(c.o.position.x, Math.max(0.05, c.o.position.y), c.o.position.z)) {
      const bx = solidAt(c.o.position.x, Math.max(0.05, c.o.position.y), oz), bz = solidAt(ox, Math.max(0.05, c.o.position.y), c.o.position.z);
      if (bx || !bz) { c.o.position.x = ox; c.v.x *= -0.35; }
      if (bz || !bx) { c.o.position.z = oz; c.v.z *= -0.35; }
      if (solidAt(c.o.position.x, Math.max(0.05, c.o.position.y), c.o.position.z) && c.v.y > 0) { c.v.y *= -0.3; }
      c.spin *= 0.6;
      if (!c.knocked && P.pos.distanceTo(c.o.position) < 18) { c.knocked = true; sfx.clay(false, panOf(c.o.position)); dust(c.o.position.clone(), 1, '#7a6a58', 0.5, 0.2); }
    }
    c.o.rotateOnAxis(c.axis, c.spin * dt);
    const floor = c.r * 0.5;
    if (c.o.position.y < floor) { c.o.position.y = floor; c.v.y *= -0.25; c.v.x *= 0.5; c.v.z *= 0.5; c.spin *= 0.5; }
    c.life -= dt;
    if (c.life < 0.6) c.o.scale.setScalar(c.s * Math.max(0.001, c.life / 0.6));
    if (c.life <= 0) { scene.remove(c.o); fx.chunks.splice(i, 1); }
  }
  for (let i = fx.dust.length - 1; i >= 0; i--) {
    const d = fx.dust[i];
    d.s.position.addScaledVector(d.v, dt); d.life -= dt;
    d.s.material.opacity = 0.5 * clamp(d.life / d.max, 0, 1); d.s.scale.multiplyScalar(1 + dt * 0.8);
    if (d.life <= 0) { scene.remove(d.s); d.s.material.dispose(); fx.dust.splice(i, 1); }
  }
  for (let i = fx.bolts.length - 1; i >= 0; i--) {
    const b = fx.bolts[i]; b.life -= dt; for (const m of b.l.children) m.material.opacity = m.userData.o * Math.max(0, b.life / 0.18);
    if (b.life <= 0) { scene.remove(b.l); for (const m of b.l.children) { m.geometry.dispose(); m.material.dispose(); } fx.bolts.splice(i, 1); }
  }
  for (const f of M.flames) {
    f.ph += dt * 10;
    const k = f.k ?? 1;
    const s = (1 + Math.sin(f.ph) * 0.12 + Math.sin(f.ph * 2.7) * 0.08) * k;
    f.fl.scale.set(k, s, k); f.fl.rotation.y += dt * 2;
    if (f.pl) f.pl.intensity = f.base * (0.85 + Math.sin(f.ph * 1.3) * 0.08 + Math.sin(f.ph * 3.1) * 0.05);
  }
  updateFlames();
}

// ---------------------------------------------------------------- flames, all in three draw calls
// The maps place a flame as an empty node (map.js / map2.js flameMesh). Every flame used to be three camera-facing
// sprites (halo, outer tongue, white-hot core): ~250 draw calls. Here each layer is one instanced quad
// that faces the camera in its vertex shader, sized and placed exactly as those sprites were.
const flameBatch = { layers: [], n: 0 };
function initFlames() {
  const list = M.flames.filter((f) => f.fl);
  flameBatch.n = list.length;
  if (!list.length) return;
  const { flameTex, haloTex } = flameTexs();
  const LAYERS = [ // texture, colour (× brightness so it blooms), opacity, size, y offset, sprite centre
    [haloTex, '#ff9a50', 1, 0.35, [0.9, 0.9], -0.05, [0.5, 0.5]],
    [flameTex, '#ffb060', 2.4, 0.95, [0.3, 0.62], -0.2, [0.5, 0.15]],
    [flameTex, '#fff0c8', 3, 0.9, [0.13, 0.3], -0.19, [0.5, 0.15]],
  ];
  const quad = new THREE.PlaneGeometry(1, 1);
  for (const [map, col, mul, opacity, size, offY, ctr] of LAYERS) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    const iPos = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const iScl = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', iPos); geo.setAttribute('iScl', iScl);
    geo.instanceCount = list.length;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        map: { value: null }, color: { value: new THREE.Color(col).multiplyScalar(mul) }, opacity: { value: opacity },
        size: { value: new THREE.Vector2(...size) }, offY: { value: offY }, ctr: { value: new THREE.Vector2(...ctr) },
      }]),
      vertexShader: `
        attribute vec3 iPos; attribute vec2 iScl;
        uniform vec2 size; uniform float offY; uniform vec2 ctr;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vec4 mvPosition = viewMatrix * vec4(iPos + vec3(0.0, offY * iScl.y, 0.0), 1.0);
          mvPosition.xy += (position.xy - (ctr - 0.5)) * size * iScl;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 color; uniform float opacity;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        void main() {
          gl_FragColor = texture2D(map, vUv) * vec4(color, opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
    });
    mat.uniforms.map.value = map;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.name = 'flames';
    scene.add(mesh);
    flameBatch.layers.push({ mesh, iPos, iScl });
  }
  flameBatch.list = list;
}
function updateFlames() {
  if (!flameBatch.list) { if (M?.flames) initFlames(); if (!flameBatch.list) return; }
  const list = flameBatch.list, P0 = flameBatch.layers[0].iPos.array, S0 = flameBatch.layers[0].iScl.array;
  for (let i = 0; i < list.length; i++) {
    const fl = list[i].fl, b = fl.userData.baseScale ?? list[i].baseScale ?? 1;
    let vis = fl.visible; for (let p = fl.parent; vis && p; p = p.parent) vis = p.visible;
    fl.updateWorldMatrix(true, false);
    const e = fl.matrixWorld.elements;
    P0[i * 3] = e[12]; P0[i * 3 + 1] = e[13]; P0[i * 3 + 2] = e[14];
    S0[i * 2] = vis ? b * fl.scale.x : 0; S0[i * 2 + 1] = vis ? b * fl.scale.y : 0;
  }
  for (const L of flameBatch.layers) {
    if (L.iPos.array !== P0) { L.iPos.array.set(P0); L.iScl.array.set(S0); }
    L.iPos.needsUpdate = true; L.iScl.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the guardians
const avgColor = {};
function sampleColor(id) {
  if (avgColor[id]) return avgColor[id];
  let src = null; A.models[id].traverse((o) => { if (o.isMesh && !src) src = o; });
  const img = src.material.map?.image;
  let col = '#8a5a3c';
  if (img) { try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; } const n = d.length / 4; col = `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})`; } catch (e) { /* keep default */ } }
  return (avgColor[id] = col);
}
function zombieHp(r) { return r < 10 ? 150 + 100 * (r - 1) : Math.round(950 * Math.pow(1.1, r - 9)); }
function zombieCount(r) { return r <= 4 ? [6, 8, 13, 18][r - 1] : Math.min(24 + (r - 5) * 4, 140); }

// How hard the night presses, 0 up to round 4 and 1 from round 9: more of them run, the slow ones shuffle faster, they come
// closer together and your health waits longer to return. Few of them sprint: a thick crowd to steer round is a better fight than a race. Their blows and their toughness stay as they were. Thumbs get less of it.
function heat() { return clamp((G.round - 4) / 5, 0, 1) * (touch.on && !pad.on ? 0.6 : 1); }
function makeZombie(type, spawn) {
  let src = null; A.models[type].traverse((o) => { if (o.isMesh && !src) src = o; });
  const fig = FIGS[type], size = A.meta.models[type].size;
  const h = fig.height * rand(0.94, 1.06);
  const st = new Statue(type, src, h / size[1]);
  st.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; } });
  const r = G.round, ht = heat();
  const kind = fig.quad ? 'dog' : fig.crab ? 'crab' : fig.roller ? 'roller' : fig.tank ? 'tank' : fig.boss ? 'boss' : 'walker';
  const roll = Math.random();
  let run = kind === 'walker' && r >= 3 && roll < Math.min(0.92, 0.15 + r * 0.07 + ht * 0.2);
  const sprint = run && r >= 5 && roll < Math.min(0.6, Math.max(0, r - 6) * 0.05 + ht * 0.1);
  const scoot = fig.gait === 'scoot' ? 0.9 : 1;
  let speed = (sprint ? rand(3.6, 4.1) : run ? rand(2.3, 2.8) * (1 + ht * 0.25) : rand(0.85, 1.15) * (1 + ht * 0.5)) * scoot, hp = G.zhp;
  if (kind === 'dog') { speed = rand(4.6, 5.4); hp = Math.round(G.zhp * 0.45) + 50; run = true; }
  if (kind === 'crab') { speed = rand(1.8, 2.5); hp = Math.round(G.zhp * 1.3); }
  if (kind === 'roller') { speed = rand(5, 6); hp = Math.round(G.zhp * 1.1); }
  if (kind === 'tank') { speed = 0.95; hp = Math.max(3000, G.zhp * 10); }
  if (kind === 'boss') { speed = 2.2; hp = Math.max(40000, G.zhp * 28); }
  const z = {
    type, kind, st, fig, h, r: fig.radius * (h / fig.height), color: sampleColor(type),
    pos: new V3(), yaw: 0, hp, maxHp: hp, run, speed, riseDur: kind === 'dog' ? 0.7 : kind === 'tank' || kind === 'boss' ? 3 : kind === 'roller' ? 1 : 1.7, side: Math.random() < 0.5 ? 1 : -1,
    tip: 0, spin: 0, lift: 0, roll: 0,
    state: 'rise', t: 0, atk: 0, window: null, alive: true, groanT: rand(1, 5), flashT: 0, stuck: 0, lastFlow: 1e9, way: new V3(), wayT: 0,
  };
  if (run && kind === 'walker') { st.mat.emissive = new THREE.Color(sprint ? '#ff4a18' : '#c0300c'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = sprint ? 0.35 : 0.2; }
  if (kind === 'dog') { st.mat.emissive = new THREE.Color('#ff3a10'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = 0.3; } // soul fire
  if (kind === 'boss') { z.run = true; st.mat.emissive = new THREE.Color('#ff5a1a'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = 0.2; st.mat.roughness = 0.6; }
  z.root = st.root;
  scene.add(st.root);
  if (spawn.window) {
    const w = spawn.window;
    z.window = w; z.state = 'approach';
    z.pos.copy(w.inside).add(new V3(rand(-0.6, 0.6), 0, rand(-0.4, 0.4)).multiplyScalar(1));
    z.tearPos = w.home[0].clone().setY(0).addScaledVector(w.dir, -0.75);
  } else {
    z.pos.copy(spawn.pos).add(kind === 'dog' ? new V3() : new V3(rand(-0.8, 0.8), 0, rand(-0.8, 0.8)));
    z.state = 'rise'; z.t = 0;
    if (kind === 'dog') { // a soul guide arrives in a burst of cinnabar, the red pigment of burials
      dust(z.pos.clone().setY(0.4), 8, '#c8321e', 1.4, 1.2); burst(z.pos.clone().setY(0.3), 18, '#b8281a', 4, 1, 3);
      (type === 'camelid' ? sfx.bray : sfx.bark)(panOf(z.pos), volOf(z.pos) + 0.3);
    } else if (kind === 'tank' || kind === 'boss') { // the floor heaves
      const big = kind === 'boss' ? 2 : 1;
      dust(z.pos.clone().setY(0.3), 14 * big, '#5a4a38', 2.2 * big, 1.2); burst(z.pos.clone().setY(0.1), 30 * big, '#3a2e22', 5, 2, 3);
      sfx.drum(); P.shake = Math.max(P.shake, 0.6 * big);
    } else {
      dust(z.pos.clone().setY(0.1), 6, '#5a4a38', 1.0, 0.8); burst(z.pos.clone().setY(0.05), 10, '#3a2e22', 2.5, 1.4, 2.5);
      sfx.rise(panOf(z.pos));
    }
  }
  z.yaw = Math.atan2(P.pos.x - z.pos.x, P.pos.z - z.pos.z);
  zombies.push(z);
  return z;
}

function panOf(p) {
  const dx = p.x - P.pos.x, dz = p.z - P.pos.z;
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const d = Math.hypot(dx, dz) || 1;
  return ((dx * rx + dz * rz) / d) * 0.8;
}
function volOf(p) { return clamp(1.4 / (1 + P.pos.distanceTo(p) * 0.25), 0, 1); }

function killZombie(z, how, dir) {
  if (!z.alive) return;
  z.alive = false; unsnare(z);
  G.kills++; G.roundKills++;
  if (how === 'head') G.heads++;
  if (how !== 'nuke') award(z.kind === 'boss' ? 5000 : z.kind === 'tank' ? 600 : how === 'melee' ? 130 : how === 'head' ? 100 : how === 'trap' ? 40 : 60);
  if (z.kind === 'boss') { bossDeath(z); return; }
  if (how !== 'nuke') multiKill();
  if (how !== 'nuke' && how !== 'horn' && !hornReady()) { G.hornN = (G.hornN || 0) + 1; if (hornReady()) sfx.charged(); }
  challengeEvent('kill', z, how);
  if (how === 'trap' && z.trap?.door.sides.includes(9) && !G.ch[9].done) challengeAdd(9, 1); // from either side of the doorway
  if (z.kind === 'tank') { spawnDrop(z.pos.clone().add(new V3(0.6, 0, 0))); P.shake = Math.max(P.shake, 0.5); }
  feedBowls(z);
  // shatter: the pieces fly apart, the clay breaks into sherds
  const chunks = z.st.shatter();
  scene.remove(z.root);
  const push = dir ? dir.clone().setY(0).normalize() : new V3();
  const pow = z.killPow || 1;
  if (P.pos.distanceTo(z.pos) < 6) P.shake = Math.max(P.shake, 0.1 * pow); // you feel the big ones break
  for (const o of chunks) {
    scene.add(o);
    const v = new V3(rand(-1.5, 1.5), rand(1.5, 4) * (0.8 + pow * 0.3), rand(-1.5, 1.5)).addScaledVector(push, rand(2, 5) * pow);
    fx.chunks.push({ o, v, axis: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), spin: rand(3, 9), life: rand(2.2, 3.2), s: o.scale.x, r: o.userData.r || 0.3 });
    o.scale.multiplyScalar(0.999);
  }
  const mid = z.pos.clone().setY(z.root.position.y + z.h * 0.5);
  burst(mid, z.kind === 'tank' ? 60 : 26, z.color, 5, z.kind === 'tank' ? 2.6 : 1.6, 2.5); burst(mid, 10, '#5a3e2a', 4, 1.2, 2);
  dust(mid, 5, '#7a6a58', 1.2, 0.5);
  sfx.shatter(panOf(z.pos), 1);
  if (z.window && z.window.user === z) z.window.user = null;
  if (P.grabber === z) { P.grabT = 0; P.grabber = null; }
  // the last soul guide of a dog round leaves full pouches behind
  if (G.dogRound && G.toSpawn <= 0 && !zombies.some((o) => o.alive)) { spawnDrop(z.pos, 'ammo'); return; }
  // a power-up, now and then
  if (how !== 'nuke' && !G.dogRound && G.drops < 4 && Math.random() < 0.035 + (G.round <= 2 ? 0.02 : 0)) spawnDrop(z.pos);
}

// several broken within a second of each other pay extra
const MULTI = { 3: 100, 5: 250, 8: 500, 12: 1000 };
let medalT = 0;
function multiKill() {
  G.multi = G.time - (G.multiT ?? -9) < 1.1 ? G.multi + 1 : 1; G.multiT = G.time;
  const n = MULTI[G.multi]; if (!n) return;
  award(n); $('#medal').textContent = `${G.multi} at once · +${n * (G.powers.double > 0 ? 2 : 1)}`; medalT = 1.6;
}
function damageZombie(z, dmg, head, dir, how = 'shot') {
  if (!z.alive || z.dying || (z.state === 'rise' && (z.kind === 'boss' || z.kind === 'tank'))) return false;
  const big = z.kind === 'boss' || z.kind === 'tank';
  if (G.powers.insta > 0 && !big) dmg = 1e9;
  if (z.frostT > 0) dmg *= 1.3; // frozen clay cracks
  if (z.kind === 'roller' && z.state === 'stand') dmg *= 2; // dazed and upright: its weak moment
  // the Shaman can't be burst down: no single blow takes more than 5% of it (Illapa's Sling used to end the finale in 4 shots)
  z.hp -= z.kind === 'boss' ? Math.min(dmg * (head ? 2.5 : 1), z.maxHp * 0.05) : dmg * (head ? 2.5 : 1);
  if (z.kind === 'tank' && !z.lift && z.hp < z.maxHp * 0.5) { // hurt, the upper body lifts off the bowl and it comes faster
    z.lift = 1; z.run = true; z.speed = 2.3; sfx.roar(0.8);
    z.st.mat.emissive = new THREE.Color('#ff4a18'); z.st.mat.emissiveMap = z.st.mat.map;
    dust(z.pos.clone().setY(z.h * 0.45), 8, '#7a6a58', 1.4, 0.8);
  }
  if (z.kind === 'boss') bossHurt(z);
  z.flashT = 0.12;
  if (head) challengeEvent('head', z);
  if (P.grabber === z && how === 'melee') { P.grabT = 0; P.grabber = null; } // a macana blow breaks the grip
  const loc = dir ? [dir.x, 0, dir.z] : [0, 0, 0];
  // push in the figure's local frame
  const s = Math.sin(-z.yaw), c = Math.cos(-z.yaw);
  const heavy = how === 'melee' || head || dmg >= z.maxHp * 0.3;
  z.st.impulse([loc[0] * c + loc[2] * s, 0.5, -loc[0] * s + loc[2] * c].map((v) => v * -2.5), (head ? 1.4 : 1) * (heavy ? 1.8 : 1));
  if (z.hp <= 0) { z.killPow = how === 'melee' ? 1.6 : dmg >= 800 ? 1.8 : head ? 1.3 : 1; killZombie(z, head && how === 'shot' ? 'head' : how, dir); return true; }
  // a hit that lands rocks them back: a short stagger (a heavy one breaks off their swing) and a shove
  if (!big && z.kind !== 'roller' && dir && (z.state === 'walk' || z.state === 'attack')) {
    z.stagT = Math.max(z.stagT || 0, heavy ? 0.4 : 0.12);
    if (heavy && z.state === 'attack' && z.atk < 0.6) z.atk = 0;
    const kb = (how === 'melee' ? 0.55 : heavy ? 0.25 : 0.06) * (z.kind === 'dog' ? 1.5 : 1);
    z.pos.x += dir.x * kb; z.pos.z += dir.z * kb; pushOut(z.pos, 0.3);
  }
  if (how !== 'trap' && how !== 'burn') award(10);
  const k = clamp(z.hp / z.maxHp, 0, 1);
  if (!big) z.st.mat.color.setScalar(0.55 + 0.45 * k); // darkened by its wounds
  return false;
}

// ---------------------------------------------------------------- spawning and rounds
function spawnPoints() {
  const pts = [];
  for (const w of M.windows) if (M.zoneOpen[w.zone]) {
    const d = flowAt(w.home[0].x + w.dir.x * 1.2, w.home[0].z + w.dir.z * 1.2);
    pts.push({ window: w, d: d < 0 ? 999 : d * CELL });
  }
  for (const r of M.rises) if (M.zoneOpen[r.zone]) { const d = flowAt(r.pos.x, r.pos.z); if (P.pos.distanceTo(r.pos) > 4) pts.push({ pos: r.pos, d: d < 0 ? 999 : d * CELL }); }
  pts.sort((a, b) => a.d - b.d);
  return pts.slice(0, 5);
}
// soul guides appear anywhere open, out of sight distance but not far: 8–16 m of walking from you
function dogSpot(lo = 8, hi = 16, open = 0) {
  const cand = [];
  for (let tries = 0; tries < 400 && cand.length < 12; tries++) {
    const i = Math.floor(Math.random() * GW), j = Math.floor(Math.random() * GH);
    const d = flow[j * GW + i];
    if (d < 0) continue;
    if (open && !(walkIJ(i - 2, j) && walkIJ(i + 2, j) && walkIJ(i, j - 2) && walkIJ(i, j + 2))) continue; // room for a big one
    const m = d * CELL;
    if (m >= lo && m <= hi) cand.push(new V3(GX0 + (i + 0.5) * CELL, 0, GZ0 + (j + 0.5) * CELL));
  }
  return cand.length ? pick(cand) : null;
}
// Which guardians may wake (M.roster): only the pieces of the galleries you have opened, so each room you open adds
// its culture's artifacts to the horde.
const KIND_OF = (t) => { const f = FIGS[t]; return f.quad ? 'dog' : f.crab ? 'crab' : f.roller ? 'roller' : f.tank ? 'tank' : f.boss ? 'boss' : 'walker'; };
function awake(kind) {
  const out = [];
  for (const r of M.roster) if (M.zoneOpen[r.zone]) for (const t of r.types) if (A.models[t] && KIND_OF(t) === kind && !out.includes(t)) out.push(t);
  return out;
}
// the first round each kind can come, once its gallery is open
const FROM = { crab: 2, roller: 3, tank: 5 };
const fromRound = (k) => FROM[k];
function trySpawn() {
  const alive = zombies.filter((z) => z.alive).length;
  if (G.toSpawn <= 0) return;
  const dogs = awake('dog').filter((t) => DOGS.includes(t));
  if (G.dogRound) {
    if (alive >= 8) return;
    const at = dogSpot(); if (!at) return;
    makeZombie(pick(dogs.length ? dogs : DOGS), { pos: at });
    G.toSpawn--;
    return;
  }
  if (alive >= 24) return;
  // after the first dog round, a stray soul guide now and then
  if (dogs.length && G.round > G.firstDog && Math.random() < 0.06) { const at = dogSpot(); if (at) { makeZombie(pick(dogs), { pos: at }); G.toSpawn--; return; } }
  // the pack llama of the Wari comes at a gallop
  if (awake('dog').includes('camelid') && G.round >= 3 && Math.random() < 0.07) { const at = dogSpot(); if (at) { makeZombie('camelid', { pos: at }); G.toSpawn--; return; } }
  // the Nazca and Wari jars come rolling in
  const r0 = fromRound('roller');
  if (awake('roller').length && G.round >= r0 && Math.random() < Math.min(0.14, 0.06 + (G.round - r0) * 0.01)) { const at = dogSpot(9, 20, 1); if (at) { makeZombie(pick(awake('roller')), { pos: at }); G.toSpawn--; return; } }
  const pts = spawnPoints();
  if (!pts.length) return;
  const sp = pick(pts);
  const c0 = fromRound('crab'), crabs = awake('crab'), walkers = awake('walker');
  const crabChance = crabs.length && G.round >= c0 ? Math.min(0.35, 0.18 + (G.round - c0) * 0.02) : 0;
  makeZombie(Math.random() < crabChance || !walkers.length ? pick(crabs.length ? crabs : CRABS) : pick(walkers), sp);
  G.toSpawn--;
}
function startRound() {
  G.round++;
  G.zhp = zombieHp(G.round);
  G.roundKills = 0; G.drops = 0;
  G.spawnT = 2.5;
  // no soul guides until their gallery is open (museum): the dog round waits for the first round after it opens
  if (G.round >= G.nextDog && !awake('dog').some((t) => DOGS.includes(t))) G.nextDog = G.round + 1;
  G.dogRound = G.round === G.nextDog;
  G.tanksLeft = 0;
  drawQuipu();
  if (G.dogRound) {
    // a dog round: the gallery fills with red haze and the soul guides come for you
    G.firstDog = Math.min(G.firstDog, G.round);
    G.toSpawn = clamp(8 + (G.round - 5) * 2, 6, 40);
    G.nextDog = G.round + 4 + Math.floor(Math.random() * 2);
    G.spawnT = 4;
    sfx.howl();
    banner('THE SOUL GUIDES', 'the dogs of the dead come for you');
    return;
  }
  G.toSpawn = zombieCount(G.round);
  // the Maya effigy comes every third round from round 8, more of them later
  const t0 = fromRound('tank');
  G.tanksLeft = awake('tank').length && G.round >= t0 && (G.round - t0) % 3 === 0 ? 1 + Math.floor((G.round - t0) / 9) : 0;
  G.tankT = rand(20, 40);
  sfx.horn(false);
  banner(`ROUND ${G.round}`, G.round === 1 ? 'The offerings are waking' : pick(['The pututu sounds', 'More of them stir', 'The huaca is not finished with you', 'Stone remembers']));
}
function endRound() {
  G.breakT = 9;
  sfx.horn(true);
  banner(`ROUND ${G.round} SURVIVED`, G.dogRound ? 'the soul guides return to the dead' : '');
  G.dogRound = false;
}
// red haze during dog rounds
let FOG_N = new THREE.Color('#0f121b'), FOG_NEAR = 30, FOG_FAR = 420; const FOG_D = new THREE.Color('#3a0c06');
function updateFog(dt) {
  G.fogK += ((G.dogRound ? 1 : 0) - G.fogK) * Math.min(1, dt * 0.8);
  scene.fog.color.copy(FOG_N).lerp(FOG_D, G.fogK);
  scene.fog.near = FOG_NEAR - (FOG_NEAR - 4) * G.fogK; scene.fog.far = FOG_FAR - (FOG_FAR - 40) * G.fogK;
  if (ambient) ambient.g.gain.value = 0.035 + 0.06 * G.fogK;
}

// ---------------------------------------------------------------- power-ups
// a museum photo's object lifted off its backdrop (black, white or grey) onto a transparent w×w canvas, scaled by s
function cutout(im, w, s) {
  const cut = document.createElement('canvas'); cut.width = cut.height = w; const cg = cut.getContext('2d', { willReadFrequently: true });
  cg.drawImage(im, w / 2 - (im.width * s) / 2, w / 2 - (im.height * s) / 2, im.width * s, im.height * s);
  const id = cg.getImageData(0, 0, w, w), px = id.data;
  // the backdrop colour: the median of the photo's border pixels
  const x0 = Math.max(0, Math.round(w / 2 - (im.width * s) / 2)), y0 = Math.max(0, Math.round(w / 2 - (im.height * s) / 2)), x1 = w - 1 - x0, y1 = w - 1 - y0, bs = [[], [], []];
  for (let k = 0; k < 200; k++) { const t = k / 200, side = k % 4, x = side < 2 ? Math.round(x0 + t * (x1 - x0)) : side === 2 ? x0 + 2 : x1 - 2, y = side >= 2 ? Math.round(y0 + t * (y1 - y0)) : side === 0 ? y0 + 2 : y1 - 2, i = (y * w + x) * 4; for (let c = 0; c < 3; c++) bs[c].push(px[i + c]); }
  const bg = bs.map((a) => a.sort((p, q) => p - q)[a.length >> 1]);
  for (let i = 0; i < px.length; i += 4) {
    const d = Math.hypot(px[i] - bg[0], px[i + 1] - bg[1], px[i + 2] - bg[2]);
    px[i + 3] = Math.round(px[i + 3] * clamp((d - 18) / 40, 0, 1));
  }
  cg.putImageData(id, 0, 0);
  return cut;
}
function medallion(imgId) {
  return canvasTex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,210,120,.0)'); gr.addColorStop(0.75, 'rgba(255,190,90,.55)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.save(); g.beginPath(); g.arc(w / 2, w / 2, w * 0.36, 0, TAU); g.clip();
    const im = A.img[imgId].image, s = Math.min(w * 0.7 / im.width, w * 0.7 / im.height) * 1.08; // the whole object fits the disc
    // the object cut out of its photo backdrop (black, white or grey) and set on a warm gold disc: the bare photo
    // left a black hole in the middle of the medallion for objects shot on black
    const cut = cutout(im, w, s);
    const disc = g.createRadialGradient(w / 2, w * 0.4, w * 0.04, w / 2, w / 2, w * 0.38);
    disc.addColorStop(0, '#e8c27a'); disc.addColorStop(0.7, '#a8702e'); disc.addColorStop(1, '#5a3414');
    g.fillStyle = disc; g.fillRect(0, 0, w, w);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10; g.drawImage(cut, 0, 0); g.shadowBlur = 0;
    g.restore();
    g.strokeStyle = '#e9c27a'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2, w / 2, w * 0.37, 0, TAU); g.stroke();
    g.strokeStyle = '#7a2a16'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * 0.405, 0, TAU); g.stroke();
  });
}
const medTex = {};
function spawnDrop(at, type) {
  type ||= pick(['insta', 'double', 'nuke', 'ammo', 'ammo', 'carpenter', 'double', 'insta']);
  if (type === 'carpenter' && !M.windows.some((w) => w.n < w.max)) type = 'ammo';
  G.drops++;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (medTex[type] ||= medallion(POWERS[type].img)), transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(1.0);
  s.position.set(at.x, 1.0, at.z);
  scene.add(s);
  const pl = { color: new THREE.Color('#ffc86a'), intensity: 4, distance: 4, decay: 2, position: s.position.clone() }; // lit from the light pool
  drops.push({ type, s, pl, t: 26 });
  sfx.powerup();
}
function grabDrop(d) {
  scene.remove(d.s); scene.remove(d.pl);
  const p = POWERS[d.type];
  sfx.grab();
  banner(p.name, p.sub);
  if (p.dur) G.powers[d.type] = p.dur;
  if (d.type === 'nuke') {
    flash(0.8);
    let k = 0;
    for (const z of zombies) if (z.alive) {
      const zz = z;
      if (z.kind === 'boss') continue;
      if (z.kind === 'tank') { damageZombie(zz, zz.maxHp * 0.4, false, null, 'nuke'); continue; }
      setTimeout(() => killZombie(zz, 'nuke'), 80 + 60 * k++);
    }
    award(400);
  }
  if (d.type === 'ammo') for (const s of P.slots) s.res = weaponStats(s).res;
  if (d.type === 'carpenter') { for (const w of M.windows) while (w.n < w.max) restoreBlock(w); award(200); }
  renderPowers();
}
function renderPowers() {
  const el = $('#powers'); el.innerHTML = '';
  for (const [k, t] of Object.entries(G.powers)) if (t > 0) {
    const d = document.createElement('div'); d.className = 'pw' + (t < 5 ? ' blink' : '');
    // the same gold medallion that floated over the floor (the bare photo is a black hole for objects shot on black)
    const tex = (medTex[k] ||= medallion(POWERS[k].img));
    d.style.backgroundImage = `url(${(tex.userData.url ||= tex.image.toDataURL())})`; d.title = POWERS[k].name; el.appendChild(d);
  }
}

// ---------------------------------------------------------------- the sealed doorways
const blockAnims = [];
function pullBlock(w, z) {
  if (w.n <= 0) return;
  w.n--;
  const b = w.blocks[w.n];
  blockAnims.push({ b, t: 0, from: b.position.clone(), v: w.dir.clone().multiplyScalar(-2.5).add(new V3(rand(-0.5, 0.5), 2, 0)), mode: 'out' });
  sfx.crumble(panOf(b.position));
  dust(b.position.clone(), 3, '#8a6a4a', 0.7);
}
function restoreBlock(w) {
  if (w.n >= w.max) return;
  const b = w.blocks[w.n];
  w.n++;
  b.visible = true; b.position.copy(w.home[w.n - 1]).add(new V3(0, 0.6, 0)); b.rotation.x = 0;
  blockAnims.push({ b, t: 0, from: b.position.clone(), to: w.home[w.n - 1].clone(), mode: 'in' });
}
function updateBlocks(dt) {
  for (let i = blockAnims.length - 1; i >= 0; i--) {
    const a = blockAnims[i]; a.t += dt;
    if (a.mode === 'out') {
      a.v.y -= 12 * dt; a.b.position.addScaledVector(a.v, dt); a.b.rotation.x += dt * 4;
      if (a.t > 0.7) { a.b.visible = false; blockAnims.splice(i, 1); }
    } else {
      const k = smooth(0, 0.25, a.t); a.b.position.lerpVectors(a.from, a.to, k);
      if (a.t > 0.25) { a.b.position.copy(a.to); blockAnims.splice(i, 1); }
    }
  }
}

// ---------------------------------------------------------------- the Shell Lord (mystery box)
// the weapon itself, laid out along X and about 1.15 m long: what the Shell Lord holds up and what hangs in the wall niches
function weaponModel(id, pap) {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const Y = new V3(0, 1, 0), X = new V3(1, 0, 0), Z = new V3(0, 0, 1);
  if (id === 'blowgun') { const b = WM.blowgunMesh(1.8, pap); b.quaternion.setFromUnitVectors(new V3(0, 0, -1), X); inner.add(b); }
  else if (id === 'atlatl') {
    const a = WM.atlatlMesh(pap); a.quaternion.setFromUnitVectors(Z, X.clone().negate()); inner.add(a);
    const d = WM.atlatlDartMesh(pap); d.quaternion.setFromUnitVectors(Z, X); d.position.set(-0.5, 0.012, 0); inner.add(d);
  } else if (id === 'bow') {
    const b = WM.bowMesh(pap); b.rotation.set(Math.PI / 2, 0, Math.PI / 2); inner.add(b);
    const ar = WM.arrowMesh(pap); ar.quaternion.setFromUnitVectors(Z, X); ar.position.set(-0.3, 0.03, 0.02); inner.add(ar);
  } else if (id === 'liwi') { const l = WM.liwiMesh(pap, 0.42); l.rotation.x = Math.PI / 2; inner.add(l); }
  else if (id === 'champi' || id === 'macana') { const m = id === 'champi' ? WM.champiMesh(pap) : WM.macanaMesh(pap); m.quaternion.setFromUnitVectors(Y, X); inner.add(m); }
  else { // the slings: cords laid in a long loop from the finger loop to the tassel, the cradle and its stone at the bottom
    const n = id === 'triple' ? 3 : 1, cm = WM.M.cord(pap, id === 'illapa' ? '#bfe6ff' : id === 'triple' ? '#e8a890' : null);
    for (let k = 0; k < n; k++) {
      // (shown bigger than life: a sling laid out full length is otherwise a thread you can't see across a room)
      const z = (k - (n - 1) / 2) * 0.16, S = 2.2;
      const cr = WM.cradleMesh(pap); cr.scale.setScalar(S); cr.position.set(0, -0.02 * S, z); cr.rotation.set(-Math.PI / 2, 0, 0); inner.add(cr);
      const st = id === 'illapa' ? new THREE.Mesh(WM.stoneGeo(0.026, 3), new THREE.MeshBasicMaterial({ color: '#d8f6ff' })) : WM.slingStone(pap, 2 + k); st.scale.setScalar(S); st.position.set(0, 0.006 * S, z); inner.add(st);
      for (const sx of [-1, 1]) {
        const end = new V3(sx * 0.55, 0.0, z + sx * 0.02), a = new V3(sx * 0.046 * S, -0.02 * S, z), mid = a.clone().lerp(end, 0.5).add(new V3(0, 0.01, 0.04 * sx));
        inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, mid, end]), 20, 0.0085, 6), cm));
        if (sx > 0) { const t = WM.tasselMesh(pap); t.scale.setScalar(S); t.position.copy(end); t.rotation.z = Math.PI / 2; inner.add(t); }
        else { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 14), cm); loop.position.copy(end).add(new V3(-0.035, 0, 0)); loop.rotation.x = Math.PI / 2; inner.add(loop); }
      }
    }
  }
  // the same size whatever it is
  const bb = new THREE.Box3().setFromObject(inner), sz = bb.getSize(new V3()), mid = bb.getCenter(new V3()), s = 1.15 / Math.max(sz.x, sz.y, sz.z);
  inner.scale.setScalar(s); inner.position.copy(mid).multiplyScalar(-s);
  return g;
}
// The Shell Lord: the Wari Spondylus-shell lord from the collection (a real scan), standing life-size on a stone dais.
// You pay him in Spondylus shells (the currency of the game, and of the Andes) and he trades you a weapon.
function buildBox() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.05, 0.3, 24), M.capMat); disc.position.y = 0.15; disc.receiveShadow = true; disc.castShadow = true; g.add(disc);
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.22, 20), M.capMat); dais.position.y = 0.41; dais.castShadow = dais.receiveShadow = true; g.add(dais);
  const lord = A.models.lord.clone(true), lsz = A.meta.models.lord.size, ls = 1.3 / lsz[1];
  lord.scale.setScalar(ls);
  const sm = []; // his materials: they glow coral, the colour of Spondylus, while he deals
  lord.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.emissive = new THREE.Color('#ff7a4a'); c.material.emissiveMap = c.material.map; c.material.emissiveIntensity = 0.12; c.castShadow = true; sm.push(c.material); } });
  lord.updateMatrixWorld(true);
  { const bb = new THREE.Box3().setFromObject(lord), mid = bb.getCenter(new V3()); lord.position.set(-mid.x, 0.52 - bb.min.y, -mid.z - 0.12); }
  const roofPivot = new THREE.Group(); roofPivot.add(lord); g.add(roofPivot); // (kept the name: it is what lifts when he deals)
  const glow = new THREE.PointLight('#ff9a6a', 0, 6, 1.6); glow.position.set(0, 1.5, 0.7); g.add(glow);
  // a pillar of light over him, so you can find him from anywhere (it rises through the roofs)
  const beamTex = canvasTex(32, 256, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,170,120,0.55)'); gr.addColorStop(0.2, 'rgba(255,140,90,0.22)'); gr.addColorStop(1, 'rgba(255,120,70,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    const sx = c.createLinearGradient(0, 0, w, 0); sx.addColorStop(0, 'rgba(0,0,0,1)'); sx.addColorStop(0.5, 'rgba(0,0,0,0)'); sx.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = sx; c.fillRect(0, 0, w, h); });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 30, 20, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.material.onBeforeCompile = (sh) => { // thins out toward its edges, like light in dusty air rather than a tube
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vEdge;\nvoid main() {').replace('#include <fog_vertex>', '{ vec3 n = normalize(mat3(modelMatrix) * vec3(position.x, 0.0, position.z)); vec3 e = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz; e.y = 0.0; vEdge = abs(dot(n, normalize(e))); }\n#include <fog_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vEdge;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= vEdge * vEdge * vEdge;\n#include <opaque_fragment>');
  };
  beam.position.y = 15.4; g.add(beam);
  const llamaIm = A.img.llama.image, llamaTex = new THREE.CanvasTexture(cutout(llamaIm, 256, 256 / Math.max(llamaIm.width, llamaIm.height)));
  llamaTex.colorSpace = THREE.SRGBColorSpace;
  // the llama that carries him off, without its photo's black backdrop
  const llama = new THREE.Sprite(new THREE.SpriteMaterial({ map: llamaTex, transparent: true })); llama.scale.set(0.9, 0.9, 1); llama.visible = false; g.add(llama);
  scene.add(g);
  box = { g, roofPivot, sm, glow, beam, llama, state: 'idle', t: 0, weapon: null, show: null, spot: 0, uses: 0, moveAt: 4 + Math.floor(Math.random() * 4), pos: new V3() };
  placeBox(0);
}
// stand him on one of his spots and block the floor under it (restoring the floor where it was)
function placeBox(k) {
  if (box.block) for (const [i, v] of box.block) M.grid[i] = v;
  const sp = M.boxSpots[k];
  box.spot = k; box.pos.copy(sp.pos); box.g.position.copy(sp.pos); box.g.rotation.y = sp.yaw;
  box.block = [];
  for (let j = M.cj(sp.pos.z - 1.2); j <= M.cj(sp.pos.z + 1.2); j++) for (let i = M.ci(sp.pos.x - 1.2); i <= M.ci(sp.pos.x + 1.2); i++) {
    const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL;
    if (Math.hypot(x - sp.pos.x, z - sp.pos.z) < 0.95) { const n = j * GW + i; box.block.push([n, M.grid[n]]); M.grid[n] = 0; }
  }
  flowDirty = true;
}
function useBox() {
  if (box.state === 'idle') {
    if (!spend(BOX_COST)) return;
    G.boxUses++; box.uses++;
    box.state = 'rolling'; box.t = 0; box.weapon = null;
    // after a few trades he refuses: a llama comes out instead, you get your shells back and it moves on
    box.leave = box.uses >= box.moveAt && M.boxSpots.some((s, k) => k !== box.spot && M.zoneOpen[s.zone]);
    sfx.chant();
  } else if (box.state === 'ready') {
    giveWeapon(box.weapon);
    closeBox();
  }
}
function closeBox() { box.state = 'closing'; box.t = 0; if (box.show) { box.g.remove(box.show); box.show = null; } }
function rollWeapon() {
  const owned = new Set(P.slots.map((s) => s.id));
  const pool = BOX_POOL.filter(([id]) => !owned.has(id));
  const tot = pool.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * tot;
  for (const [id, w] of pool) { r -= w; if (r <= 0) return id; }
  return pool[0]?.[0] || 'sling';
}
function updateBox(dt) {
  box.t += dt;
  const lift = box.state === 'rolling' || box.state === 'ready' ? smooth(0, 0.6, box.t) : box.state === 'closing' ? 1 - smooth(0, 0.5, box.t) : 0;
  // he rises a little off the dais and glows while he deals; at rest he only breathes
  box.roofPivot.position.y = lift * 0.18 + Math.sin(G.time * 1.3) * 0.012;
  box.roofPivot.rotation.y = lift * Math.sin(G.time * 2.2) * 0.06;
  box.glow.intensity = 0.6 + lift * (6 + Math.sin(G.time * 12) * 1.5);
  for (const m of box.sm) m.emissiveIntensity = 0.12 + lift * (0.45 + Math.sin(G.time * 9) * 0.08);
  if (box.state === 'rolling') {
    // weapons appear in the air before him, cycling ever slower
    const period = 0.06 + box.t * 0.06;
    if (!box.show || box.t - (box.lastSwap || 0) > period) {
      box.lastSwap = box.t;
      if (box.show) box.g.remove(box.show);
      const id = box.t > 3.2 ? (box.weapon ||= rollWeapon()) : pick(Object.keys(WEAPONS));
      box.show = weaponModel(id, false); box.show.scale.setScalar(0.8);
      box.g.add(box.show);
    }
    box.show.position.set(0, 0.95 + smooth(0, 3.2, box.t) * 0.6, 0.85); box.show.rotation.y = G.time * 2;
    if (box.leave && box.t > 3.2) { // the llama: he is leaving
      box.g.remove(box.show); box.show = null; box.llama.visible = true; box.llama.position.set(0, 2.2, 0.3);
      G.points += BOX_COST; sfx.drum(); banner('THE SHELL LORD MOVES ON', 'his llama carries him elsewhere · your shells are returned');
      box.state = 'leaving'; box.t = 0; return;
    }
    if (box.t > 3.6) { box.state = 'ready'; box.t = 0; box.lastSwap = 0; }
  } else if (box.state === 'ready') {
    box.show.rotation.y = G.time * 1.5; box.show.position.y = 1.55 - smooth(6, 12, box.t) * 0.7;
    if (box.t > 12) closeBox();
  } else if (box.state === 'closing' && box.t > 0.6) box.state = 'idle';
  else if (box.state === 'leaving') { // the llama rises, he sinks into the floor and comes up somewhere else
    box.llama.position.y = 2.2 + box.t * 0.9; box.llama.material.opacity = 1 - smooth(1.5, 3, box.t);
    box.g.position.y = -smooth(2, 4, box.t) * 2.2;
    if (box.t > 4) {
      box.llama.visible = false; box.llama.material.opacity = 1;
      const open = M.boxSpots.map((s, k) => k).filter((k) => k !== box.spot && M.zoneOpen[M.boxSpots[k].zone]);
      placeBox(pick(open)); box.g.position.y = -2.2;
      box.uses = 0; box.moveAt = 4 + Math.floor(Math.random() * 4); box.leave = false;
      box.state = 'arriving'; box.t = 0;
    }
  } else if (box.state === 'arriving') { box.g.position.y = -2.2 * (1 - smooth(0, 2, box.t)); if (box.t > 2) { box.g.position.y = 0; box.state = 'idle'; } }
  box.beam.material.opacity = box.state === 'leaving' ? 1 - smooth(0, 2, box.t) : box.state === 'arriving' ? smooth(0, 2, box.t) : 0.45 + Math.sin(G.time * 1.7) * 0.1;
  // first sight of the Shell Lord and of the Lanzón: say what they're for
  if (!G.seenBox && P.pos.distanceTo(box.pos) < 11 && M.visAt(P.pos.x, P.pos.z) !== 0) { G.seenBox = true; banner('THE SHELL LORD', `pay him ${BOX_COST} Spondylus shells · he trades you a weapon at random`); }
  if (!G.seenLanzon && M.zoneOpen[M.lanzonZone] && Math.hypot(P.pos.x - M.lanzonBlade.x, P.pos.z - M.lanzonBlade.z) < 6) { G.seenLanzon = true; banner('THE LANZÓN', `lay your weapon before it · ${PAP_COST} shells to awaken it`); }
}

// ---------------------------------------------------------------- the Lanzón (upgrades a weapon)
function useLanzon() {
  const s = P.slots[P.cur];
  if (!s || lanzon.busy > 0) return;
  if (!spend(s.pap ? GOD_COST : PAP_COST)) return;
  lanzon.busy = 3.0; lanzon.slot = s;
  sfx.chant();
}
function updateLanzon(dt) {
  if (lanzon.busy > 0) {
    lanzon.busy -= dt;
    M.lanzonGlow.intensity = 25 * Math.sin(Math.PI * clamp(1 - lanzon.busy / 3, 0, 1)) + 4;
    if (Math.random() < 0.3) { // arcs from the blade's carved face out to the weapon laid before it
      const b = M.lanzonBlade, f = M.lanzonFace, sx = -f.z, sz = f.x, a = rand(-0.4, 0.4), c = rand(-0.8, 0.8), o = rand(1.05, 2.05);
      lightning(new V3(b.x + sx * a, rand(0.5, M.lanzonH - 0.3), b.z + sz * a), new V3(b.x + sx * c + f.x * o, rand(0.3, 2.5), b.z + sz * c + f.z * o), '#9ff2dd');
    }
    if (lanzon.busy <= 0) {
      lanzon.busy = 0; // exactly: a hair below zero once kept it 'busy' for every weapon after the first
      const s = lanzon.slot;
      const god = s.pap && pick(Object.keys(GODS).filter((g) => g !== s.mod));
      s.pap = true; if (god) s.mod = god;
      const w = weaponStats(s); s.mag = w.mag; s.res = Math.max(s.res, w.res);
      flash(0.5); sfx.thunder();
      if (god) banner(`${GODS[god].name.toUpperCase()} ENTERS YOUR WEAPON`, GODS[god].what);
      else banner(w.name.toUpperCase(), 'blessed by the Lanzón · bring it back to call a god into it');
      buildViewmodel();
    }
  } else M.lanzonGlow.intensity = 2 + Math.sin(G.time * 1.3) * 1.2;
}

// ---------------------------------------------------------------- points and HUD
function award(n) {
  if (G.powers.double > 0) n *= 2;
  G.points += n;
  floatPts('+' + n);
}
function spend(n) {
  if (G.points < n) { sfx.deny(); return false; }
  G.points -= n; floatPts('-' + n, true); sfx.buy();
  return true;
}
function floatPts(t, neg) {
  const el = document.createElement('span'); el.textContent = t; if (neg) el.className = 'neg';
  el.style.left = rand(0, 40) + 'px';
  $('#ptsFloat').appendChild(el); setTimeout(() => el.remove(), 900);
}
let bannerT = 0;
function banner(t, sub) { const b = $('#banner'); b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.classList.add('show'); bannerT = 3.2; }
let flashV = 0;
function flash(v) { flashV = Math.max(flashV, v); }
let hitT = 0;
function hitmark(head) { const h = $('#hitmark'); h.classList.toggle('head', !!head); h.style.opacity = 1; hitT = 0.12; }

// the round counter is a quipu: a knotted cord record. Pendant cords hang from the main cord;
// up to 10 rounds, one cord per round; past that, each cord carries tens and units as knots (Inca decimal).
function drawQuipu() {
  const c = $('#quipu'), g = c.getContext('2d'), r = G.round;
  g.clearRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.strokeStyle = '#d8c08a'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(6, 10); g.quadraticCurveTo(130, 18, 254, 8); g.stroke();
  const cols = ['#c8372a', '#e0b45a', '#efe2c4', '#6a3a8a', '#2f6a4a'];
  const n = r <= 10 ? r : Math.ceil(r / 10) + 0;
  const digits = r <= 10 ? Array.from({ length: r }, () => 1) : String(r).split('').map(Number);
  const N = r <= 10 ? r : digits.length;
  for (let k = 0; k < N; k++) {
    const x = 18 + k * (r <= 10 ? 23 : 40), sway = Math.sin(k * 1.7) * 4;
    g.strokeStyle = cols[k % cols.length]; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 13); g.quadraticCurveTo(x + sway, 60, x + sway * 0.5, 112); g.stroke();
    g.fillStyle = '#3a1c10';
    if (r <= 10) { g.beginPath(); g.ellipse(x + sway * 0.6, 70, 5, 7, 0, 0, TAU); g.fill(); }
    else { // a cluster of knots for each digit
      const d = digits[k], y0 = 30 + (k === N - 1 ? 40 : 10);
      for (let q = 0; q < d; q++) { g.beginPath(); g.arc(x + sway * 0.4, y0 + q * 7, 4.5, 0, TAU); g.fill(); }
    }
  }
  void n;
  $('#roundNum').textContent = r;
}

// ---------------------------------------------------------------- the viewmodel (hands and weapon)
// Real hands: a palm, four three-jointed fingers with nails, a two-jointed thumb, a wrist wrapped in a woven band
// and a sleeve cut from a museum textile. Each weapon says where each hand grips it and the hand is built round that grip.
let vm = null;
const UP = new V3(0, 1, 0), FWD = new V3(0, 0, 1);
function limb(a, b, r0, r1, mat, seg = 10) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}
// hand frame: wrist at the origin, fingers along -z, palm facing -y, thumb on the -x side of a right hand (side 1)
const GRIP = new V3(0, -0.026, -0.068); // where a handle sits inside the closed fist
let _wearMats = null;
function makeHand(side, curl, thumbCurl, coarse = false) {
  // one smooth sculpted hand and forearm per pose (hands.js), a woven band on the wrist, the sleeve of a tunic. The cloth is
  // the museum's: the plain crimson weave of a Nazca mantle, edged with the diamond band of an Inca tunic
  const h = handMesh(side, curl, thumbCurl, coarse), w = armWear(side);
  const m = (_wearMats ||= { band: WM.wmat('m_band', { rough: 0.92, bump: 1.6 }), cloth: WM.wmat('m_cloth', { rough: 0.95, bump: 2.2, side: THREE.DoubleSide }), cord: WM.wmat('m_braid', { rot: Math.PI / 2, rx: 46, ry: 1, rough: 0.9, bump: 1.5, color: '#e8d8b4' }) });
  const put = (g, mat) => h.fa.add(new THREE.Mesh(g, mat));
  put(w.band, m.band); put(w.sleeve, m.cloth); put(w.hem, m.band);
  for (const t of [...w.bandTrim, ...w.hemTrim]) put(t, m.cord);
  return h;
}
// put a hand round a grip: the handle runs along `axis` through the fist, the fingers wrap the way `fingers` points,
// and the forearm swings to point back at `elbow`
const _m4 = new THREE.Matrix4();
function placeHand(h, grip, axis, fingers, elbow) {
  const X = axis.clone().normalize();
  const Z = fingers.clone().multiplyScalar(-1); Z.addScaledVector(X, -Z.dot(X)).normalize();
  const Y = new V3().crossVectors(Z, X).normalize();
  _m4.makeBasis(X, Y, Z); h.g.quaternion.setFromRotationMatrix(_m4);
  h.g.position.copy(grip).sub((h.hold || GRIP).clone().applyQuaternion(h.g.quaternion));
  if (elbow) {
    const local = elbow.clone().sub(h.g.position).applyQuaternion(h.g.quaternion.clone().invert()).normalize();
    h.fa.quaternion.setFromUnitVectors(FWD, local); h.bend?.();
  }
  return h;
}
// a braided cord through a few points, rebuilt each frame as it swings
function cordMesh(mat) { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.frustumCulled = false; return m; }
function setCord(m, pts, r = 0.0045) {
  m.geometry.dispose();
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, r, 8, false), uv = g.attributes.uv; let len = 0;
  for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + (uv.getX(i) * len) / (r * 7.5)); // the strands wind round the cord
  m.geometry = g;
}
const _arcP = new V3();
let _haloVM = null;
function haloTexVM() {
  return (_haloVM ||= canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }));
}
const FIST = [[1.12, 1.3, 1.1], [1.14, 1.32, 1.1], [1.16, 1.32, 1.1], [1.12, 1.3, 1.1]]; // shut tight on a cord
const BALL = [[0.68, 0.62, 0.8], [0.72, 0.64, 0.85], [0.74, 0.66, 0.85], [0.8, 0.7, 0.9]]; // open round a stone
const AIM_CURL = [0.05, 0.12, 0.17, 0.2], DRAW_CURL = [[0.35, 1.2, 0.8], [0.35, 1.2, 0.8], [0.4, 1.2, 0.8], [0.85, 1.05, 0.9]];
const HAND_POSES = [[1, FIST, 1.9], [-1, 0.8, 0.7], [1, 1.0, 0.8], [-1, 0.95, 0.75], [1, 1.0, 0.7], [-1, AIM_CURL, 0.05], [1, 1.05, 0.8], [1, DRAW_CURL, 0.5], [-1, 1.0, 0.8], [-1, BALL, 0.45]];
if (WEAK) setHandQuality(0.0024, false); // phones and small graphics chips: a lighter mesh, no fine skin relief
async function sculptHands() { for (const p of HAND_POSES) { await new Promise((r) => setTimeout(r, 30)); handGeometry(...p); } } // one at a time, between downloads
function buildViewmodel() {
  if (vm) { vm.cup?.clear(); /* the held vessels are cached: never dispose them */ vmScene.remove(vm.root); vm.root.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); o.skeleton?.dispose(); }); }
  const s = P.slots[P.cur]; if (!s) return;
  const id = s.id, pap = s.pap;
  const root = new THREE.Group(), arm = new THREE.Group();
  root.add(arm); vmScene.add(root);
  vm = { root, arm, id };
  const glowCol = pap ? '#7fe6cf' : '#9ad8ff';
  if (id === 'sling' || id === 'triple' || id === 'illapa') {
    // right fist holds the cord ends up by the shoulder; the left hand pinches the loaded pouch out in front
    const R = new V3(0.165, -0.15, -0.46), L = new V3(-0.02, -0.19, -0.56);
    const rh = placeHand(makeHand(1, FIST, 1.9), R, new V3(0.08, -1, 0.1), new V3(-0.35, 0, -1), new V3(0.4, -0.55, 0.05));
    const lh = placeHand(makeHand(-1, 0.8, 0.7), L, new V3(-0.05, 1, 0.05), new V3(0.45, 0, -1), new V3(-0.35, -0.6, -0.05));
    arm.add(rh.g, lh.g);
    vm.rh = rh; vm.lh = lh; vm.R = R; vm.L = L; vm.lhHome = lh.g.position.clone();
    // the cords are the museum's braided sling; Illapa's glow pale blue, the Lanzón's blessing teal
    const cordMat = id === 'illapa' && !pap ? WM.wmat('m_braid', { rot: Math.PI / 2, rx: 14, ry: 2, rough: 0.9, bump: 1.5, color: '#cfe8ff', emissive: '#3a8ae0', ei: 0.7 })
      : WM.M.cord(pap, id === 'triple' ? '#f0b8a0' : null);
    const n = id === 'triple' ? 3 : 1;
    vm.cords = [];
    for (let k = 0; k < n; k++) {
      const c1 = cordMesh(cordMat), c2 = cordMesh(cordMat);
      const pouch = new THREE.Group();
      pouch.add(WM.cradleMesh(pap));
      const stone = WM.slingStone(pap, 2 + k);
      stone.position.z = 0.008; pouch.add(stone);
      arm.add(c1, c2, pouch);
      vm.cords.push({ c1, c2, pouch, stone, off: k });
    }
    // the release cord's knotted tassel hangs out under the fist
    const tas = WM.tasselMesh(pap); tas.position.copy(R).add(new V3(-0.01, -0.07, 0.01)); arm.add(tas);
    const tc = cordMesh(cordMat); setCord(tc, [R.clone().add(new V3(0.002, 0.012, 0)), R.clone().add(new V3(-0.006, -0.045, 0.006)), tas.position.clone()], 0.0035); arm.add(tc);
    if (id === 'illapa' || pap) { const l = new THREE.PointLight(glowCol, 0.3, 0.5, 2); l.position.copy(L); arm.add(l); vm.glow = l; }
    if (id === 'illapa') {
      // the thunder god's stone: white-hot (bright enough to bloom), a halo, and lightning crackling off the pouch
      vm.cords[0].stone.material = new THREE.MeshBasicMaterial({ color: pap ? new THREE.Color(0.7, 1, 0.92).multiplyScalar(1.5) : new THREE.Color(0.72, 0.9, 1).multiplyScalar(1.5) });
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexVM(), color: (pap ? new THREE.Color(0.2, 0.9, 0.7) : new THREE.Color(0.25, 0.55, 1)).multiplyScalar(2.2), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      halo.scale.setScalar(0.2); halo.renderOrder = 5; arm.add(halo); vm.halo = halo;
      const arcMat = new THREE.MeshBasicMaterial({ color: pap ? new THREE.Color(0.75, 1, 0.95).multiplyScalar(2) : new THREE.Color(0.8, 0.93, 1).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      vm.arcs = [];
      for (let k = 0; k < 4; k++) { const ln = new THREE.Mesh(new THREE.BufferGeometry(), arcMat); ln.frustumCulled = false; ln.renderOrder = 6; arm.add(ln); vm.arcs.push(ln); }
    }
  } else if (id === 'blowgun') {
    // the palm-wood blowgun raised to the mouth, held in both hands
    const A0 = new V3(0.09, -0.14, -0.1), A1 = new V3(0.02, -0.05, -1.75), dir = A1.clone().sub(A0).normalize();
    const bg = WM.blowgunMesh(A0.distanceTo(A1) + 0.05, pap);
    bg.position.copy(A0).addScaledVector(dir, -0.05); bg.quaternion.setFromUnitVectors(new V3(0, 0, -1), dir); arm.add(bg);
    const rh = placeHand(makeHand(1, 1.0, 0.8), A0.clone().lerp(A1, 0.2), dir, new V3(-1, 0.55, 0), new V3(0.38, -0.55, 0.1));
    const lh = placeHand(makeHand(-1, 0.95, 0.75), A0.clone().lerp(A1, 0.5), dir, new V3(1, 0.5, 0), new V3(-0.42, -0.5, -0.45));
    arm.add(rh.g, lh.g);
    const dart = WM.blowDartMesh(pap); vm.blowDart = dart; dart.visible = false; arm.add(dart); // the next dart, seen sliding in on reload
    vm.A0 = A0; vm.dir = dir;
  } else if (id === 'atlatl') {
    // right hand raised by the shoulder, gripping the spear-thrower with the dart laid along it;
    // the left hand reaches out ahead, pointing at the target the way throwers aim
    const H = new V3(0.2, -0.16, -0.44), hook = new V3(0.24, -0.17, 0.1);
    const boardDir = hook.clone().sub(H).normalize();
    const at = WM.atlatlMesh(pap, H.distanceTo(hook));
    { const Zb = boardDir, Xb = new V3().crossVectors(UP, Zb).normalize(), Yb = new V3().crossVectors(Zb, Xb); _m4.makeBasis(Xb, Yb, Zb); at.quaternion.setFromRotationMatrix(_m4); at.position.copy(H); }
    arm.add(at);
    const rh = placeHand(makeHand(1, 1.0, 0.7), H, boardDir.clone().negate(), new V3(-1, 0.4, 0), new V3(0.45, -0.5, 0.1));
    const lh = placeHand(makeHand(-1, AIM_CURL, 0.05), new V3(-0.17, -0.17, -0.66), new V3(1, 0.32, 0.1), new V3(0.2, 0.12, -1), new V3(-0.36, -0.4, -0.2));
    arm.add(rh.g, lh.g);
    const dart = WM.atlatlDartMesh(pap);
    dart.position.copy(hook).addScaledVector(boardDir, -0.02).add(new V3(0, 0.017, 0)); dart.lookAt(new V3(0.05, -0.09, -1.6));
    arm.add(dart); vm.dart = dart; vm.lh = lh;
  } else if (id === 'bow') {
    // the bow upright in the left hand, canted a little; the right hand draws the string back to the cheek
    const B = new V3(-0.055, -0.135, -0.5), up = new V3(Math.sin(-0.07), Math.cos(0.05), 0);
    const bow = WM.bowMesh(pap);
    { const Zb = new V3(0, 0, 1).addScaledVector(up, -up.z).normalize(), Xb = new V3().crossVectors(up, Zb).normalize(); _m4.makeBasis(Xb, up, Zb); bow.quaternion.setFromRotationMatrix(_m4); bow.position.copy(B); }
    arm.add(bow);
    const xb = new V3(1, 0, 0).applyQuaternion(bow.quaternion);
    const rest = B.clone().addScaledVector(xb, 0.023).addScaledVector(up, 0.045); // the arrow rides on the thumb of the left fist, on the bow's right, and points where you look
    const anchor = new V3(-0.022, -0.112, -0.235), aim = rest.clone().sub(anchor).normalize(); // drawn to the right jaw
    const lh = placeHand(makeHand(-1, 1.0, 0.8), B, up, new V3(1, 0, 0.35), new V3(-0.3, -0.4, -0.1));
    const rh = makeHand(1, DRAW_CURL, 0.5); rh.hold = new V3(-0.0166, -0.0235, -0.105); arm.add(lh.g, rh.g); // three fingers hooked round the string, the arrow between the first two
    const arrow = WM.arrowMesh(pap); arm.add(arrow);
    vm.bow = { bow, B, up, rest, aim, rh, arrow, inv: bow.quaternion.clone().invert(), brace: bow.userData.brace, draw: rest.distanceTo(anchor) };
  } else if (id === 'liwi') {
    // the right fist holds the knot, two stones swinging under it; the left hand holds the third ready
    const R = new V3(0.16, -0.085, -0.44), L = new V3(-0.03, -0.18, -0.52);
    const rh = placeHand(makeHand(1, FIST, 1.9), R, new V3(0.05, -1, 0.1), new V3(-0.35, 0, -1), new V3(0.4, -0.55, 0.05));
    const lh = placeHand(makeHand(-1, BALL, 0.45), L, new V3(-0.05, 1, 0.05), new V3(0.45, 0, -1), new V3(-0.35, -0.6, -0.05));
    arm.add(rh.g, lh.g);
    const cm = WM.M.cord(pap, '#e8d8b8');
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), cm); arm.add(knot);
    const stones = [0, 1, 2].map((k) => { const st = WM.liwiStone(pap, k); arm.add(st); const c = cordMesh(cm); arm.add(c); return { st, c, k }; });
    vm.liwi = { R, L, knot, stones, rh, lh, lhHome: lh.g.position.clone() };
  }
  // the macana (an obsidian-edged war club), or the champi (the bronze star mace) once bought: swung with the right hand
  const mac = new THREE.Group();
  mac.add(P.melee === 'champi' ? WM.champiMesh(false) : WM.macanaMesh(false));
  const mh = placeHand(makeHand(1, 1.05, 0.8), new V3(0, 0, 0), new V3(0, -1, 0), new V3(-1, 0, -0.2), new V3(0.15, -0.45, 0.25)); mac.add(mh.g);
  mac.visible = false; root.add(mac); vm.mac = mac;
  // what you drink from at a shrine: the very scan standing on that altar, lifted off it in both hands (see heldVessel)
  const cup = new THREE.Group();
  cup.visible = false; root.add(cup); vm.cup = cup; vm.held = {};
  vmShade(root);
}
// the shrine's own vessel, as it stands on the altar, sized for the hands and gripped on both sides
const heldCache = {};
function heldVessel(sh) {
  if (heldCache[sh.perk]) return heldCache[sh.perk];
  const g = new THREE.Group();
  const o = sh.held.clone(true);
  o.position.set(0, 0, 0); o.scale.setScalar(1); // keeps the altar's rotation (the bowl stands rim-up)
  o.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.emissiveIntensity = 0.12; c.castShadow = false; } });
  const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(new V3()), mid = bb.getCenter(new V3());
  const s = (sh.size || 0.19) / Math.max(sz.x, sz.y, sz.z);
  o.scale.setScalar(s); o.position.copy(mid).multiplyScalar(-s);
  const turn = new THREE.Group(); turn.rotation.y = Math.PI; turn.add(o); // its face toward you, as it faced you on the altar
  g.add(turn);
  // the hands are fitted to this vessel's real shape: nothing of either hand may end up inside it
  const shape = vesselShape(g);
  for (const sx of [-1, 1]) { const { hy, bear } = holdSpot(shape, sx); g.add(fitHandOnVessel(g, shape, sx, hy, bear).g); }
  vmShade(g);
  heldCache[sh.perk] = g; // kept across weapon swaps: the fit is the slow part
  return g;
}
// The vessel's outer envelope around its upright axis: for each height and bearing, the furthest the clay reaches out.
// Neighbouring cells are merged so the envelope errs on the side of too big. Handles and spouts count as solid.
const VS_NY = 32, VS_NT = 48;
function vesselShape(g) {
  g.updateMatrixWorld(true);
  const pts = [], p = new V3();
  g.traverse((c) => { if (c.isMesh) { const a = c.geometry.attributes.position; for (let i = 0; i < a.count; i++) pts.push(p.fromBufferAttribute(a, i).applyMatrix4(c.matrixWorld).clone()); } });
  let y0 = 1e9, y1 = -1e9; for (const q of pts) { y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const raw = new Float32Array(VS_NY * VS_NT);
  const iy = (y) => clamp(Math.floor(((y - y0) / (y1 - y0 || 1)) * VS_NY), 0, VS_NY - 1);
  const it = (x, z) => ((Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * VS_NT) % VS_NT) + VS_NT) % VS_NT;
  for (const q of pts) { const k = iy(q.y) * VS_NT + it(q.x, q.z); raw[k] = Math.max(raw[k], Math.hypot(q.x, q.z)); }
  const r = new Float32Array(VS_NY * VS_NT);
  for (let j = 0; j < VS_NY; j++) for (let i = 0; i < VS_NT; i++) {
    let m = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj < 0 || jj >= VS_NY) continue; m = Math.max(m, raw[jj * VS_NT + ((i + di + VS_NT) % VS_NT)]); }
    r[j * VS_NT + i] = m;
  }
  return { y0, y1, r, iy, it, rAt: (y, x, z) => r[iy(y) * VS_NT + it(x, z)] };
}
// how far the deepest point of the hand (fingers, nails, wrist band, sleeve) sits inside the vessel's envelope
const _hv = new V3();
function handDepthIn(h, shape, margin) {
  h.g.updateMatrixWorld(true);
  let worst = 0;
  h.g.traverse((c) => {
    if (!c.isMesh) return;
    const a = c.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      (c.isSkinnedMesh ? c.getVertexPosition(i, _hv) : _hv.fromBufferAttribute(a, i)).applyMatrix4(c.matrixWorld);
      if (_hv.y < shape.y0 - margin || _hv.y > shape.y1 + margin) continue;
      const d = shape.rAt(_hv.y, _hv.x, _hv.z) + margin - Math.hypot(_hv.x, _hv.z);
      if (d > worst) worst = d;
    }
  });
  return worst;
}
// where to hold it: the narrowest stretch of its body near this side (a hand spans ~7 cm of height and wraps
// ~45° round toward the front), so spouts, wings and handles are held around rather than pushed away from
function holdSpot(shape, sx) {
  const H = shape.y1 - shape.y0, span = 0.035;
  let best = null;
  for (let f = 0.22; f <= 0.66; f += 0.04) for (let b = -0.45; b <= 0.451; b += 0.15) {
    const hy = shape.y0 + H * f, a0 = (sx > 0 ? 0 : Math.PI) + b * sx; // bearing measured round toward the front (-z)
    let m = 0;
    for (let y = hy - span; y <= hy + span; y += span / 3) for (let da = -0.2; da <= 0.8; da += 0.2) {
      const a = a0 - da * sx; m = Math.max(m, shape.rAt(clamp(y, shape.y0, shape.y1), Math.cos(a), Math.sin(a)));
    }
    const score = m + Math.abs(f - 0.4) * 0.02 + Math.abs(b) * 0.01; // prefer the middle and the sides when it's a tie
    if (!best || score < best.score) best = { score, hy, bear: b };
  }
  return best;
}
// one hand on one side of the vessel: the palm rests on the clay, each finger curls on its own until it meets the clay,
// and the finished hand backs straight out from the vessel until not one vertex of it is inside
function fitHandOnVessel(g, shape, sx, hy, bear = 0) {
  const a = (sx > 0 ? 0 : Math.PI) + bear * sx, TC = 0.3, M2 = 0.002;
  const out = new V3(Math.cos(a), 0, Math.sin(a)).normalize();
  const surf = shape.rAt(hy, out.x, out.z);
  // right hand on the right, left on the left: palm on the clay, thumb up, fingers running forward round its side
  // (the grip point is inside the fist, -GRIP.y in front of the palm: so this puts the palm itself on the surface)
  const grip = out.clone().multiplyScalar(surf + GRIP.y).setY(hy), axis = new V3(0, -sx, 0);
  const fingersDir = new V3(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(sx).addScaledVector(out, 0.12), elbow = new V3(sx * 0.3, -0.4, 0.3); // straight, the fingers lean off the clay; curling brings them onto it
  const frame = placeHand({ g: new THREE.Group(), fa: new THREE.Group() }, grip, axis, fingersDir, elbow);
  frame.g.updateMatrix();
  const m = frame.g.matrix, q = new V3();
  const depth = (pts, push) => { let worst = 0; for (const p of pts) { q.copy(p).applyMatrix4(m).addScaledVector(out, push); if (q.y < shape.y0 || q.y > shape.y1) continue; const d = shape.rAt(q.y, q.x, q.z) - Math.hypot(q.x, q.z); if (d > worst) worst = d; } return worst; };
  const minPush = (pts, from) => { if (depth(pts, from) <= 0) return from; let lo = from, hi = from + 0.01; while (depth(pts, hi) > 0 && hi < 0.4) hi += 0.01; for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (depth(pts, mid) > 0) lo = mid; else hi = mid; } return hi; };
  // 1: palm and thumb rest on the clay; straight fingers must clear it too before they start to curl
  let push = minPush(handSamples(sx, 0, TC, 'palm', M2), 0);
  for (let f = 0; f < 4; f++) push = minPush(handSamples(sx, 0, TC, f, M2), push);
  // 2: each finger curls until the next step would put it into the clay
  const curls = [0, 0, 0, 0];
  for (let f = 0; f < 4; f++) for (let c = 0.05; c <= 1.05; c += 0.05) { const cs = curls.slice(); cs[f] = c; if (depth(handSamples(sx, cs, TC, f, M2), push) > 0) break; curls[f] = c; }
  // 3: sculpt that hand; 4: the real skin (with its blends, nails, band and sleeve) gets the final say
  const h = placeHand(makeHand(sx, curls, TC, true), grip, axis, fingersDir, elbow);
  const base = h.g.position.clone();
  // every vertex once, where it stands now; backing out only shifts them all the same way
  h.g.updateMatrixWorld(true);
  const vs = [];
  h.g.traverse((c) => { if (!c.isMesh) return; const pa = c.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { (c.isSkinnedMesh ? c.getVertexPosition(i, q) : q.fromBufferAttribute(pa, i)).applyMatrix4(c.matrixWorld); if (q.y > shape.y0 - 0.002 && q.y < shape.y1 + 0.002) vs.push(q.x, q.y, q.z); } });
  const at = (p) => { h.g.position.copy(base).addScaledVector(out, p); const dx = out.x * p, dz = out.z * p; let worst = 0; for (let i = 0; i < vs.length; i += 3) { const x = vs[i] + dx, z = vs[i + 2] + dz, d = shape.rAt(vs[i + 1], x, z) + 0.0015 - Math.hypot(x, z); if (d > worst) worst = d; } return worst; };
  if (at(push) > 0) { let lo = push, hi = push + 0.005; while (at(hi) > 0 && hi < 0.4) hi += 0.005; for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (at(mid) > 0) lo = mid; else hi = mid; } push = hi; }
  at(push);
  h.g.userData.fit = { curls: curls.map((c) => +c.toFixed(2)), push: +push.toFixed(4) };
  return h;
}
const _pp = new V3();
function updateViewmodel(dt, moving) {
  if (!vm) return;
  const s = P.slots[P.cur], w = weaponStats(s);
  const sprinting = moving && keys.has('ShiftLeft') && P.onGround;
  P.bob += dt * (moving ? (sprinting ? 13 : 9) : 1.5);
  P.bobAmp += ((moving ? 1 : 0.15) - P.bobAmp) * Math.min(1, dt * 6);
  P.sprintK = (P.sprintK || 0) + ((sprinting && P.reloadT <= 0 ? 1 : 0) - (P.sprintK || 0)) * Math.min(1, dt * 8);
  const bx = Math.sin(P.bob) * 0.012 * P.bobAmp, by = -Math.abs(Math.cos(P.bob)) * 0.014 * P.bobAmp;
  const aimOff = P.aim;
  P.kick = Math.max(0, P.kick - dt * 6);
  // weapon sway: the hands lag a little behind the turn of the head
  P.swayX = ((P.swayX || 0) + ((P.lookDX || 0) * -0.0009 - (P.swayX || 0)) * Math.min(1, dt * 10));
  P.swayY = ((P.swayY || 0) + ((P.lookDY || 0) * -0.0009 - (P.swayY || 0)) * Math.min(1, dt * 10));
  P.lookDX = 0; P.lookDY = 0;
  const reloadDip = P.reloadT > 0 ? Math.sin(Math.PI * clamp(1 - P.reloadT / P.reloadDur, 0, 1)) : 0;
  // drinking at a shrine: the weapon drops away and a cup comes up to your mouth
  const dk = P.drinkT > 0 ? Math.sin(Math.PI * clamp(1 - P.drinkT / DRINK_T, 0, 1)) : 0;
  vm.cup.visible = P.drinkT > 0 && !!P.drinkHeld; vm.arm.visible = dk < 0.3 && P.meleeT <= 0;
  if (vm.cup.visible) {
    // lift it off the altar, bring it up to your mouth, tip it back and drink (a gulp or two), lower it
    const k = clamp(1 - P.drinkT / DRINK_T, 0, 1), pk = PERKS[P.drinkPerk];
    const up = smooth(0, 0.22, k) * (1 - smooth(0.82, 1, k)), tip = smooth(0.22, 0.4, k) * (1 - smooth(0.72, 0.88, k));
    const gulp = tip > 0.95 ? Math.sin((k - 0.4) * 40) * 0.006 : 0;
    vm.cup.position.set(0.0, -0.55 + up * 0.38 + tip * 0.04 + gulp, -0.46 + tip * 0.1);
    vm.cup.rotation.set(tip * (pk.tilt || 1.2), 0, (1 - up) * 0.25);
    if (vm.cup.children[0] !== P.drinkHeld) { vm.cup.clear(); vm.cup.add(P.drinkHeld); }
    camera.rotation.x += tip * 0.22; // the head goes back as you drink
  }
  if (P.hornT > 0 && hornSh) { // the shell trumpet: up to your lips, blown, and away
    const k = 1 - P.hornT / HORN.T, up = smooth(0, 0.26, k) * (1 - smooth(0.76, 1, k)), blow = smooth(0.3, 0.36, k) * (1 - smooth(0.7, 0.78, k)), h = heldVessel(hornSh);
    vm.cup.visible = true; vm.arm.visible = up < 0.3;
    vm.cup.position.set(blow * rand(-0.0015, 0.0015), -0.5 + up * 0.36, -0.4 + blow * 0.02);
    vm.cup.rotation.set(0.12 + blow * 0.12, 0, (1 - up) * 0.3);
    if (vm.cup.children[0] !== h) { vm.cup.clear(); vm.cup.add(h); }
  }
  const swapDip = P.swapT > 0 ? P.swapT / 0.4 : 0;
  const sk = P.sprintK;
  // reloading and sprinting tip the weapon, but it stays in view so you see the hands work (both used to drop it off screen)
  vm.root.position.set(bx * (1 + sk) - aimOff * 0.1 + clamp(P.swayX, -0.04, 0.04) - sk * 0.02, by * (1 + sk) - reloadDip * 0.07 - swapDip * 0.5 - aimOff * 0.02 + clamp(P.swayY, -0.03, 0.03) - sk * 0.025, P.kick * 0.08);
  vm.root.rotation.set(P.kick * 0.22 + reloadDip * 0.16 - sk * 0.1, aimOff * 0.08 + sk * 0.12, -reloadDip * 0.18 + sk * 0.24);
  const since = w.rate - P.fireT;
  if (vm.cords) {
    // sling: the left hand lets the pouch go, it whirls once round the right fist and flies, then the hand reloads it
    const firing = P.fireT > 0 && since < 0.3;
    const reloading = P.reloadT > 0;
    const lk = firing ? Math.sin(Math.min(1, since / 0.3) * Math.PI) : reloading ? reloadDip : 0;
    vm.lh.g.position.copy(vm.lhHome).add(_pp.set(-0.05 * lk, -0.18 * lk, 0.05 * lk));
    const hand = vm.R, rel = vm.L.clone().add(_pp.set(-0.05 * lk, -0.18 * lk, 0.05 * lk));
    for (const c of vm.cords) {
      let pp;
      if (firing) { const a = (since / 0.3) * TAU * 1.3 + c.off * 0.5 - Math.PI / 2; pp = new V3(hand.x - 0.02 + Math.cos(a) * 0.1, hand.y + 0.16 + Math.sin(a) * 0.2, hand.z - 0.1 + Math.sin(a) * 0.12); }
      else { const sw = Math.sin(G.time * 2 + c.off) * 0.006; pp = rel.clone().add(c.off === 1 ? _pp.set(0.04 + sw, -0.052, 0.012) : c.off === 2 ? _pp.set(0.066 + sw, 0.002, -0.03) : _pp.set(sw, 0.012, 0)); } // one in the hand, any others hanging by it
      c.pouch.position.copy(pp);
      c.pouch.lookAt(hand);
      c.stone.visible = s.mag > 0 && !(firing && since > 0.16);
      const top1 = hand.clone().add(new V3(-0.004, 0.012, 0)), top2 = hand.clone().add(new V3(0.004, -0.012, 0));
      // each cord ties onto one end of the woven cradle
      c.pouch.updateMatrix();
      const e1 = WM.CRADLE_ENDS[1].clone().applyMatrix4(c.pouch.matrix), e2 = WM.CRADLE_ENDS[0].clone().applyMatrix4(c.pouch.matrix);
      const sag = firing ? 0 : 0.035;
      const m1 = top1.clone().lerp(e1, 0.5).add(new V3(0, -sag, 0.004)), m2 = top2.clone().lerp(e2, 0.5).add(new V3(0, -sag - 0.006, -0.004));
      setCord(c.c1, [top1, m1, e1], 0.004);
      setCord(c.c2, [top2, m2, e2], 0.004);
    }
    if (vm.glow) { vm.glow.position.copy(vm.cords[0].pouch.position); vm.glow.intensity = 0.22 + Math.random() * 0.15; }
    if (vm.halo) {
      const c = vm.cords[0], sp = c.stone.getWorldPosition(_arcP); vm.halo.parent.worldToLocal(sp);
      vm.halo.position.copy(sp); vm.halo.visible = c.pouch.visible && c.stone.visible; vm.halo.scale.setScalar(0.18 + Math.random() * 0.04);
      for (const ln of vm.arcs) {
        if (Math.random() < 0.3) { // re-strike: a jagged bolt from the stone out into the air
          const dir = new V3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize(), len = 0.05 + Math.random() * 0.08, pts = [];
          for (let i = 0; i < 6; i++) { const t = i / 5, j = i && i < 5 ? 0.016 : 0; pts.push(new V3(sp.x + dir.x * len * t + (Math.random() - 0.5) * j, sp.y + dir.y * len * t + (Math.random() - 0.5) * j, sp.z + dir.z * len * t + (Math.random() - 0.5) * j)); }
          ln.geometry.dispose(); ln.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 10, 0.0011, 3, false);
        }
        ln.visible = vm.halo.visible && Math.random() < 0.6;
      }
    }
  }
  if (vm.dart) { // atlatl: the arm snaps forward over the shoulder and the dart leaves
    vm.dart.visible = s.mag > 0 && !(P.fireT > 0 && since < 0.4);
    const t = P.fireT > 0 && since < 0.3 ? Math.sin((since / 0.3) * Math.PI) : 0;
    vm.arm.rotation.x = -t * 0.2; vm.arm.position.set(-t * 0.05, t * 0.03, -t * 0.17); // (tipping it further dropped both arms out of view)
  }
  if (vm.blowDart) { // blowgun: the cheeks puff, the tube kicks a touch; on reload a dart is pushed into the mouthpiece
    vm.arm.position.z = P.fireT > 0 && since < 0.08 ? 0.015 : 0;
    vm.blowDart.visible = P.reloadT > 0;
    if (vm.blowDart.visible) { const k = clamp(1 - P.reloadT / P.reloadDur, 0, 1); vm.blowDart.position.copy(vm.A0).addScaledVector(vm.dir, -0.3 + k * 0.3).add(new V3(0, 0.05 * (1 - k), 0)); vm.blowDart.lookAt(vm.blowDart.position.clone().add(vm.dir)); }
  }
  if (vm.bow) {
    // the string snaps forward and the arrow is gone; a new one is nocked and drawn back to the cheek, and held there.
    // Reloading: the right hand goes back to the quiver over the shoulder for a fresh handful
    const b = vm.bow, shot = P.fireT > 0 ? since : 9;
    const reloading = P.reloadT > 0, empty = s.mag <= 0;
    let k = reloading || empty ? 0 : smooth(0.14, Math.max(0.3, w.rate * 0.95), shot);
    const nockd = !(reloading || empty) && shot > 0.1;
    const N = b.rest.clone().addScaledVector(b.aim, -(b.brace + 0.02 + k * (b.draw - b.brace - 0.02))); // drawn back to the cheek
    b.bow.userData.set(k, N.clone().sub(b.B).applyQuaternion(b.inv));
    // the drawing hand: hooked on the string, or away at the quiver
    const away = reloading ? Math.sin(Math.PI * clamp(1 - P.reloadT / P.reloadDur, 0, 1)) : shot < 0.14 ? Math.sin((shot / 0.14) * Math.PI) * 0.4 : 0;
    const hp = N.clone().add(new V3(0.12, 0.08, 0.3).multiplyScalar(away));
    placeHand(b.rh, hp, b.up.clone().negate(), b.aim.clone().add(new V3(-0.12, 0.05, 0)), hp.clone().add(new V3(0.2, -0.16, 0.3)));
    b.arrow.visible = nockd;
    if (nockd) { b.arrow.position.copy(N); b.arrow.lookAt(N.clone().add(b.aim)); }
  }
  if (vm.liwi) {
    // still: two stones swing under the fist, the left hand holds the third. Thrown: the left hand lets go, the fist goes
    // up and whirls all three round over your head, and lets them fly; then a fresh liwi comes up from the belt
    const l = vm.liwi, t = P.fireT > 0 ? since : 9;
    const whirl = t < 0.32, gone = (t >= 0.32 && t < 0.55) || s.mag <= 0 || P.reloadT > 0;
    const back = t >= 0.55 && t < 0.8 ? 1 - smooth(0.55, 0.8, t) : 0;
    const lift = whirl ? smooth(0, 0.1, t) : 0;
    const R = l.R.clone().add(new V3(-0.04 * lift, 0.13 * lift, 0.02 * lift)).add(new V3(0, -0.2 * back, 0));
    placeHand(l.rh, R, new V3(0.05, -1, 0.1), new V3(-0.35, 0, -1), new V3(0.4, -0.55, 0.05));
    const lk = whirl ? Math.sin(Math.min(1, t / 0.32) * Math.PI) : 0;
    l.lh.g.position.copy(l.lhHome).add(_pp.set(-0.04 * lk, -0.16 * lk, 0.04 * lk));
    const K = R.clone().add(new V3(0, 0.02, 0));
    l.knot.position.copy(K); l.knot.visible = !gone;
    for (const o of l.stones) {
      let p;
      if (whirl && lift > 0.3) { const a = t * 34 + (o.k * TAU) / 3; p = K.clone().add(new V3(Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.22)); }
      else if (o.k === 2 && !whirl) p = l.L.clone().add(new V3(0.015, 0.004, 0.006)).add(new V3(0, -0.2 * back, 0)); // in the left hand
      else { const sw = Math.sin(G.time * 2.3 + o.k * 1.7) * 0.012; p = K.clone().add(new V3((o.k - 0.5) * 0.05 + sw, -0.15 + o.k * 0.012, sw * 0.5)); }
      o.st.position.copy(p); o.st.lookAt(K); o.st.visible = o.c.visible = !gone;
      if (!gone) setCord(o.c, [K, K.clone().lerp(p, 0.5).add(new V3(0, whirl ? 0 : -0.012, 0)), p], 0.0032);
    }
  }
  // macana swing
  if (P.meleeT > 0) {
    // a diagonal chop: cocked over the right shoulder, driven down and across, then dropped away.
    // The club only tilts a little about the view axis, so the forearm always trails back to the lower right
    // (spinning it round the grip used to swing the whole arm flat across the screen)
    const k = 1 - P.meleeT / 0.55;
    const wind = smooth(0, 0.22, k), strike = smooth(0.22, 0.5, k), away = smooth(0.62, 0.95, k);
    vm.mac.visible = k < 0.95;
    vm.mac.position.set(0.26 - wind * 0.02 - strike * 0.44, -0.22 + wind * 0.08 - strike * 0.2 - away * 0.35, -0.46 - strike * 0.08);
    vm.mac.rotation.set(0.15 + wind * 0.35 - strike * 1.25, 0.1 - strike * 0.25, -0.35 - wind * 0.3 + strike * 0.9);
    vm.arm.visible = false;
  } else vm.mac.visible = false;
  // light the hands like the room around them
  let lum = 0.14;
  for (const l of M.lights) { const d = l.position.distanceTo(camera.position); lum += (l.intensity / 9) * 1.4 / (1 + d * d * 0.12); }
  if (M.visAt(P.pos.x, P.pos.z) === -1) lum += 0.45;
  lum = clamp(lum, 0.16, 1.6);
  vmHemi.intensity = 0.9 * lum; vmKey.intensity = 1.2 * lum;
}

// ---------------------------------------------------------------- weapons
function giveWeapon(id) {
  const w = WEAPONS[id];
  const have = P.slots.findIndex((s) => s.id === id);
  if (have >= 0) { P.slots[have].res = weaponStats(P.slots[have]).res; P.cur = have; }
  else {
    const slot = { id, pap: false, mag: w.mag, res: weaponStats({ id }).res };
    if (P.slots.length < 2) { P.slots.push(slot); P.cur = P.slots.length - 1; } else P.slots[P.cur] = slot;
  }
  P.reloadT = 0; P.swapT = 0.4;
  buildViewmodel();
  banner(w.name.toUpperCase(), w.sub);
}
function fire() {
  const s = P.slots[P.cur]; if (!s) return;
  const w = weaponStats(s);
  if (P.fireT > 0 || P.reloadT > 0 || P.swapT > 0 || P.meleeT > 0 || P.drinkT > 0 || P.hornT > 0) return;
  if (s.mag <= 0) { sfx.empty(); P.fireT = 0.25; if (s.res > 0) startReload(); return; }
  s.mag--;
  const fang = P.perks.includes('fang');
  P.fireT = w.rate * (fang ? 0.75 : 1);
  P.kick = Math.min(1, P.kick + (w.pellets ? 0.8 : w.proj === 'dart' ? 0.25 : 0.55));
  const dir = new V3(); camera.getWorldDirection(dir);
  const spread = w.spread * (1 - P.aim * 0.7) * (P.onGround ? 1 : 2) * (P.vel.lengthSq() > 4 ? 1.6 : 1);
  const n = w.pellets || 1;
  if (w.proj === 'bola') { // whirled overhead first: it leaves the hand a third of a second later, where you're looking then
    setTimeout(() => { if (G.state === 'over' || G.state === 'title') return; const d = new V3(); camera.getWorldDirection(d); shoot(camera.position.clone(), d, w, s.pap, fang ? 1.5 : 1); }, 300);
  } else for (let k = 0; k < n; k++) {
    const d = dir.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
    shoot(camera.position.clone(), d, w, s.pap, fang ? 1.5 : 1);
  }
  ({ stone: sfx.sling, dart: sfx.dart, spear: sfx.spear, bolt: sfx.thunder, arrow: sfx.bow, bola: sfx.bola })[w.proj]();
  if (w.proj === 'bolt') flash(0.15);
  P.pitch += (w.pellets ? 0.012 : 0.006) * (1 - P.aim * 0.5);
  if (s.mag === 0 && s.res > 0) setTimeout(() => { if (P.slots[P.cur] === s && s.mag === 0) startReload(); }, w.rate * 1000);
}
function startReload() {
  const s = P.slots[P.cur]; if (!s) return;
  const w = weaponStats(s);
  if (P.reloadT > 0 || s.mag >= w.mag || s.res <= 0 || P.drinkT > 0 || P.hornT > 0) return;
  P.reloadT = P.reloadDur = w.reload * (P.perks.includes('quick') ? 0.5 : 1); sfx.reload();
}
const projGeo = {
  stone: new THREE.DodecahedronGeometry(0.035),
  dart: new THREE.CylinderGeometry(0.005, 0.005, 0.28, 4).rotateX(Math.PI / 2),
  spear: new THREE.CylinderGeometry(0.012, 0.012, 1.5, 5).rotateX(Math.PI / 2),
  bolt: new THREE.SphereGeometry(0.09, 10, 8),
};
const projMat = {
  stone: new THREE.MeshStandardMaterial({ color: '#77716a', roughness: 0.6 }),
  dart: new THREE.MeshStandardMaterial({ color: '#d8c08a' }),
  spear: new THREE.MeshStandardMaterial({ color: '#c8a46a' }),
  bolt: new THREE.MeshBasicMaterial({ color: '#d8f6ff' }),
  pap: new THREE.MeshBasicMaterial({ color: '#9ff2dd' }),
};
// what flies: the same carved darts, arrows, stones and liwi you hold, tip first (the hit point is the tip)
const projTpl = {};
function projObj(w, pap) {
  const key = w.proj + (pap ? '+' : '');
  if (!(key in projTpl)) {
    const tipFirst = (o, len) => { const g = new THREE.Group(); o.position.z = -len; g.add(o); return g; };
    projTpl[key] = w.proj === 'spear' ? tipFirst(WM.atlatlDartMesh(pap), 1.6)
      : w.proj === 'arrow' ? tipFirst(WM.arrowMesh(pap), 0.97)
      : w.proj === 'dart' ? tipFirst(WM.blowDartMesh(pap), 0.27)
      : w.proj === 'bola' ? (() => { const g = new THREE.Group(); g.add(WM.liwiMesh(pap, 0.3)); return g; })()
      : w.proj === 'stone' ? WM.slingStone(pap, 4)
      : null;
  }
  return projTpl[key] ? projTpl[key].clone() : new THREE.Mesh(projGeo[w.proj], pap ? projMat.pap : projMat[w.proj]);
}
function shoot(from, dir, w, pap, mult = 1) {
  const m = projObj(w, pap);
  // the shot flies (and hits) along the exact line from your eye; only the visible stone starts at the
  // weapon in your hands and is drawn in to that line over the first few metres
  const off = new V3(0.16, -0.14, 0).applyQuaternion(camera.quaternion).multiplyScalar(1 - P.aim * 0.8);
  m.position.copy(from).add(off); m.lookAt(from.clone().add(dir)); m.visible = false; scene.add(m);
  projectiles.push({ p: from, v: dir.clone().multiplyScalar(w.speed), w, pap, m, life: 3, age: 0, off, pierce: w.pierce || 1, hit: new Set(), dmg: w.dmg * mult });
}
const _seg = new V3(), _oc = new V3();
// each figure's hit spheres (statue.js FIGS[id].hit, in units of its height), turned with its body
function hitSpheres(z) {
  const yaw = z.root.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw), h = z.h;
  let list = z.fig.hit;
  if (z.kind === 'roller') { // points along its long axis, tipped by z.tip (see Statue.update)
    const a = z.tip * Math.PI / 2, sa = Math.sin(a), ca = Math.cos(a);
    const at = (y, r, hd) => [(0.5 - y) * sa, y * ca + 0.3 * sa, 0, r, hd];
    list = [at(0.25, 0.3), at(0.55, 0.28), at(0.82, 0.14, 1)];
  }
  return list.map(([x, y, zz, r, hd]) => ({
    c: new V3(z.pos.x + (x * cs + zz * sn) * h, z.root.position.y + y * h, z.pos.z + (-x * sn + zz * cs) * h),
    r: r * h, head: !!hd,
  }));
}
function segSphere(p0, dir, len, c, r) {
  _oc.subVectors(p0, c);
  const b = _oc.dot(dir), cc = _oc.lengthSq() - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  if (t < 0) return cc < 0 ? 0 : -1;
  return t <= len ? t : -1;
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.age += dt;
    if (pr.age > 0.3) pr.v.y -= pr.w.grav * dt; // true to the crosshair at fighting range, dropping only far off
    const len = pr.v.length() * dt, dir = pr.v.clone().normalize();
    let dead = false;
    // the stone first: where along this step would it meet the wall/floor/ceiling?
    let wallT = Infinity;
    { const steps = Math.ceil(len / 0.1);
      for (let k = 1; k <= steps; k++) { const t = (len * k) / steps; if (solidAt(pr.p.x + dir.x * t, pr.p.y + dir.y * t, pr.p.z + dir.z * t)) { wallT = t; break; } } }
    // guardians along the way (nearest first), but never through stone
    const hits = [];
    for (const z of zombies) {
      if (!z.alive || pr.hit.has(z) || (z.state === 'rise' && z.t < 0.35)) continue;
      let t = -1, head = false;
      for (const s of hitSpheres(z)) {
        const ts = segSphere(pr.p, dir, len, s.c, s.r);
        if (ts >= 0 && (t < 0 || ts < t - (s.head ? -0.02 : 0.05))) { t = ts; head = s.head; }
      }
      if (t >= 0 && t < wallT) hits.push({ z, t, head });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const h of hits) {
      const at = pr.p.clone().addScaledVector(dir, h.t);
      pr.hit.add(h.z);
      hitmark(h.head);
      sfx.clay(h.head, panOf(at));
      burst(at, h.head ? 8 : 5, h.z.color, 3, 0.8, 1.5);
      const killed = damageZombie(h.z, pr.dmg, h.head, dir);
      if (pr.w.chain) { // Illapa: lightning leaps from guardian to guardian
        let from = at, cur = h.z, n = pr.w.chain;
        const done = new Set([h.z]);
        while (n-- > 0) {
          let best = null, bd = 7;
          for (const z of zombies) if (z.alive && !done.has(z)) { const d = z.pos.distanceTo(cur.pos); if (d < bd) { bd = d; best = z; } }
          if (!best) break;
          const to = best.pos.clone().setY(best.h * 0.6);
          lightning(from, to); done.add(best);
          damageZombie(best, pr.dmg * 0.6, false, to.clone().sub(from).normalize());
          from = to; cur = best;
        }
        lightning(camera.position.clone().add(new V3(0, -0.2, 0)), at);
      }
      if (pr.w.blast) blast(at, pr.w.blast, pr.dmg * 0.5);
      if (pr.w.snare) snare(h.z, pr.w, at, pr.pap);
      if (pr.w.slot?.mod) godStrike(h.z, at, pr.w);
      if (--pr.pierce <= 0 || (!killed && pr.w.proj !== 'spear' && pr.w.proj !== 'arrow')) { dead = true; break; }
    }
    if (!dead && wallT < Infinity) {
      // walls, floor, ceiling: chips of stone, a puff, and a mark that stays a while
      dead = true;
      const q = pr.p.clone().addScaledVector(dir, Math.max(0, wallT - 0.08));
      burst(q, pr.w.proj === 'spear' ? 8 : 5, '#9a8a76', 2.5, 0.7, 1.2); dust(q, 2, '#9a8a76', 0.45, 0.3);
      impactMark(q, dir, pr.w.proj === 'bolt' ? 0.5 : pr.w.proj === 'spear' ? 0.28 : pr.w.proj === 'dart' || pr.w.proj === 'arrow' ? 0.08 : 0.16);
      if (pr.w.blast) blast(q, pr.w.blast, pr.dmg * 0.5);
      if (P.pos.distanceTo(q) < 20) sfx.wallHit();
    }
    pr.p.addScaledVector(dir, len);
    pr.off.multiplyScalar(Math.max(0, 1 - dt * 14));
    pr.m.position.copy(pr.p).add(pr.off); pr.m.lookAt(pr.m.position.clone().add(dir)); pr.m.visible = true;
    if (pr.w.proj === 'bola') pr.m.children[0].rotation.y = pr.age * 26; // the liwi spins flat as it flies
    pr.life -= dt;
    if (dead || pr.life <= 0) { scene.remove(pr.m); projectiles.splice(i, 1); }
  }
}
// the liwi wraps a guardian's legs: it stands where it is (it can still swing at you if you're in reach).
// The Condor's Liwi wraps every guardian near the one it hits.
function snare(z0, w, at, pap) {
  const list = w.snareR ? zombies.filter((z) => z.alive && z.pos.distanceTo(z0.pos) < w.snareR) : [z0];
  for (const z of list) {
    if (!z.alive || z.kind === 'boss') continue;
    z.snareT = w.snare * (z.kind === 'tank' ? 0.5 : 1);
    if (!z.snareMesh) {
      const g = new THREE.Group(), l = WM.liwiMesh(pap, clamp(z.r * 0.75, 0.18, 0.5)); g.add(l); scene.add(g); z.snareMesh = g;
    }
  }
  sfx.snare(panOf(at));
}
function godStrike(z0, at, w) {
  const s = w.slot;
  if (G.time < (s.modT || 0) || Math.random() > (w.auto || w.pellets ? 0.12 : 0.4)) return;
  s.modT = G.time + 3;
  if (z0.kind === 'boss') { damageZombie(z0, G.zhp * 2, false, null, 'burn'); dust(at, 6, GODS[s.mod].color, 1.4, 0.8); return; }
  const near = (r) => zombies.filter((z) => z.alive && z.state !== 'rise' && z.pos.distanceTo(z0.pos) < r), slow = (z) => (z.kind === 'tank' ? 0.4 : 1);
  if (s.mod === 'inti') { for (const z of [z0, ...near(2.6)]) if (z.alive) z.burnT = 4 * slow(z); dust(at, 8, '#ff9a3a', 1.6, 1.2); sfx.burn(panOf(at), 0.8); }
  else if (s.mod === 'illapa') {
    let from = at; for (const z of near(6).slice(0, 7)) { const to = z.pos.clone().setY(z.root.position.y + z.h * 0.6); lightning(from, to); from = to; z.stagT = Math.max(z.stagT || 0, 2.6 * slow(z)); z.atk = 0; damageZombie(z, G.zhp * 0.3, false, null, 'burn'); }
    sfx.zap(panOf(at));
  } else { for (const z of near(3.4)) z.frostT = 5 * slow(z); dust(at, 10, '#dff2ff', 1.8, 0.5); burst(at, 14, '#dff2ff', 4, 0.8, 2); sfx.frost(panOf(at)); }
}
// what a god's touch goes on doing: burning (a quarter of a guardian's strength a second), or frost (a crawl, and the clay goes the colour of ice).
// True if it broke.
function godTouch(z, dt) {
  if (z.frostT > 0) {
    z.frostT -= dt; const k = 0.55 + 0.45 * clamp(z.hp / z.maxHp, 0, 1);
    if (z.frostT > 0) z.st.mat.color.setRGB(0.75 * k, 1.75 * k, 2.8 * k); else z.st.mat.color.setScalar(z.kind === 'tank' ? 1 : k);
  }
  if (!(z.burnT > 0)) return false;
  z.burnT -= dt; z.burnK = (z.burnK || 0) - dt;
  if (z.burnK > 0) return false;
  z.burnK = 0.35; dust(z.pos.clone().setY(z.root.position.y + z.h * rand(0.3, 0.8)), 2, '#ff8a2a', 0.7, 1.4);
  return damageZombie(z, G.zhp * 0.09, false, null, 'burn');
}
// ---- the shell trumpet
let hornSh = null, hornRing = null, hornAge = 9;
function blowHorn() {
  if (G.state !== 'play' || P.hornT > 0 || P.drinkT > 0 || P.meleeT > 0) return;
  if (!hornReady()) { sfx.empty(); return; }
  P.hornT = HORN.T; P.hornBlown = false; P.reloadT = 0; G.hornN = 0; G.hornUses = (G.hornUses || 0) + 1;
}
function updateHorn(dt) {
  if (P.hornT > 0) {
    P.hornT = Math.max(0, P.hornT - dt);
    if (!P.hornBlown && HORN.T - P.hornT >= HORN.at) {
      P.hornBlown = true; hornAge = 0; hornRing.position.set(P.pos.x, 0.12, P.pos.z);
      sfx.pututu(); P.shake = Math.max(P.shake, 0.7); pad.rumble?.(500, 0.9, 0.7);
      if (P.grabT > 0) { P.grabT = 0; P.grabber = null; }
      for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; dust(P.pos.clone().add(new V3(Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6)), 1, '#c8b090', 1.4, 0.4); }
      for (const z of zombies) {
        if (!z.alive || z.state === 'rise' || z.state === 'approach' || z.state === 'tear' || z.state === 'climb') continue;
        const d = z.pos.distanceTo(P.pos); if (d > HORN.r + z.r) continue;
        if (z.kind === 'boss') { z.atkT = Math.max(z.atkT, 1) + 1.5; continue; }
        const dir = z.pos.clone().sub(P.pos).setY(0).normalize();
        if (z.kind === 'roller') { z.state = 'stand'; z.t = 0; z.roll = 0; }
        z.atk = 0; z.shove = z.kind === 'tank' ? null : { x: dir.x, z: dir.z, v: 9 * (1.25 - d / (HORN.r + 2)) };
        if (!damageZombie(z, G.zhp * 0.5, false, dir, 'horn')) z.stagT = HORN.stun * (z.kind === 'tank' ? 0.4 : 1);
      }
    }
  }
  hornAge += dt; hornRing.visible = hornAge < 0.55;
  if (hornRing.visible) { const k = hornAge / 0.55; hornRing.scale.setScalar(0.5 + HORN.r * (1 - (1 - k) ** 2)); hornRing.material.opacity = 0.7 * (1 - k); }
}
function unsnare(z) { z.snareT = 0; if (z.snareMesh) { scene.remove(z.snareMesh); z.snareMesh = null; } }
function blast(at, r, dmg) {
  burst(at, 14, '#ffd27a', 5, 0.8, 2); dust(at, 3, '#ffcf8a', 1.0, 0.6);
  for (const z of zombies) if (z.alive && z.pos.distanceTo(at) < r + z.r) damageZombie(z, dmg, false, z.pos.clone().sub(at).normalize());
}
function melee() {
  if (P.meleeT > 0 || P.swapT > 0 || P.hornT > 0) return;
  P.meleeT = 0.55; sfx.swing();
  setTimeout(() => {
    const f = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    // the champi reaches a little further and kills a walker or a soul guide with one blow, every round
    const champi = P.melee === 'champi';
    let best = null, bd = champi ? 2.15 : 1.9;
    for (const z of zombies) {
      if (!z.alive) continue;
      const d = z.pos.clone().sub(P.pos); d.y = 0;
      const dist = d.length() - z.r;
      if (dist < bd && d.normalize().dot(f) > 0.55) { bd = dist; best = z; }
    }
    const light = best && (best.kind === 'walker' || best.kind === 'dog');
    const dmg = champi ? (light ? Math.max(1000, best.maxHp) : 1000) : light ? Math.max(250, G.zhp * 0.5) : 250;
    if (best) { sfx.clay(false, 0); burst(best.pos.clone().setY(best.h * 0.6), champi ? 16 : 10, best.color, 3, 1, 1.5); hitmark(false); damageZombie(best, dmg, false, f, 'melee'); }
  }, 150);
}

// ---------------------------------------------------------------- the guardians' minds
const _w = new V3();
function updateZombies(dt) {
  for (const z of zombies) {
    if (!z.alive) continue;
    z.t += dt;
    if (godTouch(z, dt)) continue;
    if (z.stagT > 0) z.stagT -= dt;
    if (z.snareT > 0) { z.snareT -= dt; if (z.snareT <= 0) unsnare(z); else z.snareMesh.position.set(z.pos.x, z.root.position.y + z.h * 0.2, z.pos.z); }
    const toP = new V3(P.pos.x - z.pos.x, 0, P.pos.z - z.pos.z);
    const dist = toP.length();
    let moveSpeed = 0, faceYaw = z.yaw;
    z.groanT -= dt;
    if (z.groanT < 0) {
      z.groanT = z.kind === 'dog' ? rand(1, 2.5) : rand(3, 8);
      if (dist < 30 && z.kind !== 'roller' && z.kind !== 'boss') (z.type === 'camelid' ? sfx.bray : z.kind === 'dog' ? sfx.bark : z.kind === 'crab' ? sfx.click : sfx.groan)(panOf(z.pos), volOf(z.pos), z.run);
    }
    if (z.kind === 'boss') { updateBoss(z, dt, toP, dist); continue; }
    switch (z.state) {
      case 'rise': {
        const k = clamp(z.t / z.riseDur, 0, 1);
        z.root.position.y = -z.h * (1 - smooth(0, 1, k)) * 0.95;
        if (Math.random() < dt * 8) burst(z.pos.clone().setY(0.05), 2, '#3a2e22', 1.5, 1, 1.5);
        faceYaw = Math.atan2(toP.x, toP.z);
        if (k >= 1) { z.state = z.kind === 'roller' ? 'stand' : 'walk'; z.t = 0; z.root.position.y = 0; }
        break;
      }
      // ---- the Nazca jar: rolls on its side, steering wide, then rams you and rights itself, dazed
      case 'roll': {
        z.tip = Math.min(1, z.tip + dt * 3.5);
        let tx = P.pos.x, tz = P.pos.z;
        if (!(dist < 12 && lineWalkable(z.pos.x, z.pos.z, P.pos.x, P.pos.z))) { z.wayT -= dt; if (z.wayT <= 0) { flowNext(z.pos.x, z.pos.z, z.way); z.wayT = 0.15; } tx = z.way.x; tz = z.way.z; }
        const want = Math.atan2(tx - z.pos.x, tz - z.pos.z);
        let dyaw = want - z.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        z.yaw += clamp(dyaw, -dt * 2.2, dt * 2.2); faceYaw = z.yaw;
        z.roll = Math.min(z.speed, z.roll + dt * 6) * (Math.abs(dyaw) > 1.4 ? 0.97 : 1);
        moveSpeed = z.roll * z.tip;
        z.pos.x += Math.sin(z.yaw) * moveSpeed * dt; z.pos.z += Math.cos(z.yaw) * moveSpeed * dt;
        z.spin -= (moveSpeed * dt) / Math.max(0.15, z.r * 0.85);
        z.rumbleT = (z.rumbleT || 0) - dt;
        if (z.rumbleT < 0 && dist < 25) { z.rumbleT = 0.3; sfx.roll(panOf(z.pos), volOf(z.pos)); }
        if (Math.random() < dt * 10) dust(z.pos.clone().setY(0.05), 1, '#6a5a48', 0.5, 0.3);
        if (dist < 1.05 + z.r && z.tip > 0.8) { hitPlayer(z); sfx.bonk(panOf(z.pos)); z.state = 'stand'; z.t = 0; z.roll = 0; z.st.impulse([0, 1, -2], 2); break; }
        // ran into a wall: bounces up and stands, dazed
        const bx = z.pos.x, bz = z.pos.z; pushOut(z.pos, 0.34);
        if (Math.hypot(z.pos.x - bx, z.pos.z - bz) > 0.02 && z.roll > 3) { sfx.bonk(panOf(z.pos)); dust(z.pos.clone().setY(0.3), 3, '#7a6a58', 0.8); z.state = 'stand'; z.t = 0; z.roll = 0; }
        if (z.t > 7) { z.state = 'stand'; z.t = 0; z.roll = 0; }
        // one that keeps bumping about in the same corner, away from you, comes in again elsewhere (it used to hold up the round for ever)
        if (!z.anchor || z.pos.distanceTo(z.anchor) > 2) { z.anchor = z.pos.clone(); z.cornerT = 0; } else if ((z.cornerT = (z.cornerT || 0) + dt) > 3.5 && dist > 6) { respawnZombie(z); continue; }
        if (!M.walkable(z.pos.x, z.pos.z)) { z.offT = (z.offT || 0) + dt; if (z.offT > 1) { respawnZombie(z); continue; } } else z.offT = 0;
        break;
      }
      case 'stand': {
        z.tip = Math.max(0, z.tip - dt * 3);
        faceYaw = Math.atan2(toP.x, toP.z);
        if (z.t > (z.tip > 0 ? 9 : 1.6)) { z.state = 'roll'; z.t = 0; z.st.impulse([0, 0.6, 1], 1.5); }
        break;
      }
      case 'approach': { // inside the side chamber, shuffling to the sealed doorway
        const w = z.window;
        if (w.user && w.user !== z && w.user.alive) { faceYaw = Math.atan2(w.dir.x, w.dir.z); break; }
        w.user = z;
        _w.subVectors(z.tearPos, z.pos); _w.y = 0;
        if (_w.length() < 0.1) { z.state = 'tear'; z.atk = 0; break; }
        moveSpeed = Math.min(z.speed, 1.4); faceYaw = Math.atan2(_w.x, _w.z);
        z.pos.addScaledVector(_w.normalize(), Math.min(moveSpeed * dt, _w.length()));
        break;
      }
      case 'tear': {
        const w = z.window;
        faceYaw = Math.atan2(w.dir.x, w.dir.z);
        const prev = z.atk;
        z.atk += dt / (z.run ? 0.9 : 1.25);
        if (z.atk >= 0.6 && prev < 0.6) {
          if (w.n > 0) pullBlock(w, z);
          else if (dist < 1.9 && w.n <= 1) hitPlayer(z);
        }
        if (z.atk >= 1) { z.atk = 0; if (w.n === 0) { z.state = 'climb'; z.t = 0; z.climbFrom = z.pos.clone(); z.climbTo = w.home[0].clone().setY(0).addScaledVector(w.dir, 1.1); } }
        break;
      }
      case 'climb': {
        const k = clamp(z.t / 0.9, 0, 1);
        z.pos.lerpVectors(z.climbFrom, z.climbTo, smooth(0, 1, k));
        z.root.position.y = Math.sin(k * Math.PI) * 0.45;
        faceYaw = Math.atan2(z.window.dir.x, z.window.dir.z); moveSpeed = 1.5;
        if (k >= 1) { z.state = 'walk'; z.root.position.y = 0; if (z.window.user === z) z.window.user = null; }
        break;
      }
      case 'walk': {
        if (dist < 1.05 + z.r * 0.5) { z.state = 'attack'; z.atk = 0; break; }
        let tx, tz;
        if (dist < 7 && bodyLine(z.pos.x, z.pos.z, P.pos.x, P.pos.z)) { tx = P.pos.x; tz = P.pos.z; }
        else { z.wayT -= dt; if (z.wayT <= 0) { flowNext(z.pos.x, z.pos.z, z.way); z.wayT = 0.15; } tx = z.way.x; tz = z.way.z; }
        _w.set(tx - z.pos.x, 0, tz - z.pos.z);
        const l = _w.length();
        moveSpeed = z.speed * (z.stagT > 0 ? 0.1 : 1) * (z.snareT > 0 ? 0 : 1) * (z.frostT > 0 ? 0.35 : 1);
        if (l > 0.01) {
          _w.multiplyScalar(1 / l);
          faceYaw = Math.atan2(_w.x, _w.z);
          if (z.kind === 'crab' && dist > 2.6) { // crabs come at you sideways, zig-zagging
            const zig = Math.sin(z.t * 2.2) * 0.7 * z.side;
            _w.set(_w.x - _w.z * zig, 0, _w.z + _w.x * zig).normalize();
            faceYaw += z.side * Math.PI / 2;
            if (!M.walkable(z.pos.x + _w.x * 0.6, z.pos.z + _w.z * 0.6)) _w.set(tx - z.pos.x, 0, tz - z.pos.z).normalize();
          }
          // steer round the others ahead instead of walking into their backs
          let ax = 0, az = 0;
          for (const o of zombies) {
            if (o === z || !o.alive || o.kind === 'boss') continue;
            const ox = o.pos.x - z.pos.x, oz = o.pos.z - z.pos.z, od = Math.hypot(ox, oz), reach = (z.r + o.r) * 1.6;
            if (od < reach && od > 1e-4 && ox * _w.x + oz * _w.z > 0) { const k = (1 - od / reach) * 0.9, sd = ox * _w.z - oz * _w.x > 0 ? 1 : -1; ax += -_w.z * sd * k - (ox / od) * k * 0.4; az += _w.x * sd * k - (oz / od) * k * 0.4; }
          }
          if (ax || az) { const nx = _w.x + ax, nz = _w.z + az, nl = Math.hypot(nx, nz) || 1; if (M.walkable(z.pos.x + (nx / nl) * 0.5, z.pos.z + (nz / nl) * 0.5)) _w.set(nx / nl, 0, nz / nl); }
          z.pos.addScaledVector(_w, moveSpeed * dt);
        }
        // stuck somewhere for a long time far from the player? come back through a doorway
        // (stuck = hasn't got half a metre from where it was; one that is wedged squeezes past after two seconds, see pushOut below)
        if (!z.anchor) z.anchor = z.pos.clone();
        if (z.snareT > 0 || z.pos.distanceTo(z.anchor) > 0.5) { z.anchor.copy(z.pos); z.stuck = z.stuck > 2 ? 1.6 : 0; } else z.stuck += dt;
        if (z.stuck > 12 && dist > 14) { respawnZombie(z); continue; }
        if (!M.walkable(z.pos.x, z.pos.z)) { z.offT = (z.offT || 0) + dt; if (z.offT > 1) { respawnZombie(z); continue; } } else z.offT = 0;
        break;
      }
      case 'attack': {
        faceYaw = Math.atan2(toP.x, toP.z);
        const prev = z.atk;
        if (z.stagT > 0) break;
        z.atk += dt / (z.kind === 'dog' ? 0.5 : z.kind === 'crab' ? 0.8 : z.kind === 'tank' ? (z.lift ? 1.0 : 1.4) : z.run ? 0.75 : 0.95);
        if (z.atk >= 0.6 && prev < 0.6) {
          if (z.kind === 'tank') { // both fists down: the floor jumps
            sfx.stomp(panOf(z.pos), 1.4); P.shake = Math.max(P.shake, 0.45 * volOf(z.pos) * 2);
            dust(z.pos.clone().addScaledVector(toP.clone().normalize(), 1).setY(0.1), 6, '#6a5a48', 1.6, 0.4);
            if (dist < 2.7) hitPlayer(z);
          } else if (dist < 1.75 + z.r * 0.4) hitPlayer(z);
        }
        if (z.atk >= 1) { z.atk = 0; if (dist > 1.25 + z.r * 0.5) z.state = 'walk'; }
        break;
      }
    }
    // turn, collide, separate
    let dy = faceYaw - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    z.yaw += dy * Math.min(1, dt * (z.kind === 'tank' ? 3 : z.run ? 9 : 5));
    if (z.kind === 'tank' && z.state === 'walk') { z.stepT = (z.stepT || 0) - dt * z.speed; if (z.stepT < 0) { z.stepT = 1.35; sfx.stomp(panOf(z.pos), volOf(z.pos)); } }
    if (z.state === 'walk' || z.state === 'attack' || z.state === 'roll' || z.state === 'stand') {
      if (z.shove) { z.pos.x += z.shove.x * z.shove.v * dt; z.pos.z += z.shove.z * z.shove.v * dt; z.shove.v -= dt * 26; if (z.shove.v <= 0) z.shove = null; } // thrown by the trumpet
      for (const o of zombies) {
        if (o === z || !o.alive || o.kind === 'boss' || (o.state !== 'walk' && o.state !== 'attack' && o.state !== 'roll' && o.state !== 'stand')) continue;
        const dx = z.pos.x - o.pos.x, dz = z.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = (z.r + o.r) * 0.92;
        if (d < m && d > 1e-4) { const p = (m - d) * 0.5; z.pos.x += (dx / d) * p; z.pos.z += (dz / d) * p; }
      }
      const dx = z.pos.x - P.pos.x, dz = z.pos.z - P.pos.z, d = Math.hypot(dx, dz), m = z.r * 0.7 + 0.3;
      if (d < m && d > 1e-4) { z.pos.x += (dx / d) * (m - d); z.pos.z += (dz / d) * (m - d); }
      pushOut(z.pos, z.stuck > 2 && dist > 2.5 ? 0.1 : clamp(z.r * 0.85, 0.3, z.kind === 'tank' ? 0.55 : 0.42));
    }
    z.root.position.x = z.pos.x; z.root.position.z = z.pos.z;
    z.root.rotation.y = z.yaw;
    if (z.flashT > 0) { z.flashT -= dt; z.st.mat.emissiveIntensity = z.run ? 0.6 : 0.5; if (!z.run) { z.st.mat.emissive.set('#ff7a3a'); z.st.mat.emissiveMap = null; } }
    else if (!z.run) z.st.mat.emissiveIntensity = 0;
    else z.st.mat.emissiveIntensity = z.speed > 3.4 ? 0.35 : 0.2;
    if (z.frostT > 0 && !(z.flashT > 0)) { z.em0 ||= z.st.mat.emissive.clone(); z.st.mat.emissive.set('#4a9ce0'); z.st.mat.emissiveIntensity = z.st.mat.emissiveMap ? 1.2 : 0.2; } // ice
    else if (z.em0 && !(z.frostT > 0)) { z.st.mat.emissive.copy(z.em0); z.em0 = null; }
    // only animate the detail of nearby ones every frame
    z.st.update(dt, { time: G.time, speed: moveSpeed, state: z.state === 'walk' || z.state === 'approach' ? 'walk' : z.state === 'roll' || z.state === 'stand' ? 'idle' : z.state, t: clamp(z.t / z.riseDur, 0, 1), atk: z.atk, run: z.run, tip: z.tip, spin: z.spin, lift: z.lift });
  }
  for (let i = zombies.length - 1; i >= 0; i--) if (!zombies[i].alive) zombies.splice(i, 1);
}
function respawnZombie(z) {
  z.alive = false; scene.remove(z.root); unsnare(z);
  if (z.window && z.window.user === z) z.window.user = null;
  G.toSpawn++;
}
const HIT = { dog: 35, crab: 30, roller: 45, tank: 80 };
function hitPlayer(z) {
  if (!hurtPlayer(HIT[z.kind] ?? (z.run ? 55 : 50), z.pos, z.kind === 'crab' ? 0 : z.kind === 'roller' ? 7 : z.kind === 'tank' ? 7 : 3)) return;
  if (z.kind === 'crab') { // the pincers clamp on: you can barely move until it lets go (or you club it)
    P.grabT = 1.8; P.grabber = z; sfx.click(0);
    banner('', ''); $('#banner').innerHTML = '<small>GRABBED · hit it with the macana (V)</small>'; $('#banner').innerHTML = pad.words($('#banner').innerHTML); $('#banner').classList.add('show'); bannerT = 1.4;
  }
}
const hitFrom = []; // where the last blows came from
// any harm to the player: returns false if nothing happened
function hurtPlayer(dmg, from, knock = 3) {
  if (G.state !== 'play' || G.god || P.invT > 0 || (bossFall && !bossFall.shown)) return false; // G.god: test harness only; nor can you die while the Shaman falls
  P.hp -= dmg;
  P.hurtT = 0;
  if (from) { hitFrom.unshift({ x: from.x, z: from.z, t: 1.1 }); hitFrom.length = Math.min(3, hitFrom.length); }
  challengeEvent('hurt');
  sfx.hurt();
  if (knock && from) { const away = new V3(P.pos.x - from.x, 0, P.pos.z - from.z).normalize(); P.vel.addScaledVector(away, knock); if (knock > 5) P.vel.y = Math.max(P.vel.y, 3); }
  P.pitch += 0.04; P.yaw += rand(-0.04, 0.04);
  P.shake = Math.max(P.shake, Math.min(0.8, dmg / 100));
  if (P.hp <= 0) {
    if (P.perks.includes('breath')) secondBreath(); else gameOver();
  }
  return true;
}
// Second Breath: the Maize God lifts you back up, scattering everything around you
function secondBreath() {
  P.perks = P.perks.filter((p) => p !== 'breath'); renderPerks();
  P.hp = P.maxHp; P.invT = 3; P.grabT = 0; P.grabber = null;
  flash(0.9); sfx.thunder(); sfx.chant();
  banner('SECOND BREATH', 'the Maize God lifts you up');
  for (const z of zombies) if (z.alive && z.kind !== 'boss' && z.kind !== 'tank' && z.pos.distanceTo(P.pos) < 4) killZombie(z, 'nuke', z.pos.clone().sub(P.pos));
}

// ---------------------------------------------------------------- player
function updatePlayer(dt) {
  const f = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const wish = new V3();
  if (keys.has('KeyW')) wish.add(f); if (keys.has('KeyS')) wish.sub(f);
  if (keys.has('KeyD')) wish.add(r); if (keys.has('KeyA')) wish.sub(r);
  wish.addScaledVector(f, touch.y).addScaledVector(r, touch.x).addScaledVector(f, pad.y).addScaledVector(r, pad.x);
  const moving = wish.lengthSq() > 0;
  if (wish.lengthSq() > 1) wish.normalize(); // a thumbstick pushed half way walks slowly
  const crouchKey = keys.has('KeyC') || keys.has('ControlLeft');
  // run in any direction; but to run sideways or backwards you have to stop throwing, so nobody outruns a crowd while breaking it
  const ahead = moving ? (wish.x * f.x + wish.z * f.z) / wish.length() : 0;
  if (mouse.left) P.threwT = 0.35; else P.threwT = Math.max(0, (P.threwT || 0) - dt);
  const sprint = keys.has('ShiftLeft') && moving && (ahead > 0.6 || P.threwT <= 0) && P.aim < 0.3 && !crouchKey && !(P.slideT > 0);
  const longRun = P.perks.includes('run');
  // slide: crouch while sprinting (CoD style); crouch otherwise
  if (crouchKey && !P.crouchHeld && P.wasSprint && P.onGround && !(P.slideT > 0)) {
    P.slideT = 0.75; P.slideDir = new V3(P.vel.x, 0, P.vel.z).normalize(); sfx.step(); dust(P.pos.clone().setY(0.05), 3, '#7a6a58', 0.7, 0.3);
  }
  // dive: crouch in the air at a run. Low, fast and between them, then a moment on the floor
  if (crouchKey && !P.crouchHeld && !P.onGround && !P.diving && Math.hypot(P.vel.x, P.vel.z) > 4) {
    P.diving = true; const d = new V3(P.vel.x, 0, P.vel.z).normalize(); P.vel.x = d.x * 9.5; P.vel.z = d.z * 9.5; P.vel.y = Math.max(P.vel.y, 1.6); sfx.swing();
  }
  if (P.diving && P.onGround) { P.diving = false; P.slideT = 0.4; P.slideDir = new V3(P.vel.x, 0, P.vel.z).normalize(); P.shake = Math.max(P.shake, 0.35); sfx.thunk(); dust(P.pos.clone().setY(0.05), 5, '#7a6a58', 0.9, 0.3); }
  P.crouchHeld = crouchKey; P.wasSprint = sprint && P.vel.lengthSq() > 16;
  P.crouch = clamp((P.crouch || 0) + ((crouchKey || P.diving || P.slideT > 0 ? 1 : 0) - (P.crouch || 0)) * Math.min(1, dt * 12), 0, 1);
  let speed = (sprint ? (longRun ? 7.8 : 6.4) * (ahead > 0.6 ? 1 : 0.88) : longRun ? 4.8 : 4.4) * (1 - P.aim * 0.35) * (crouchKey ? 0.55 : 1);
  if (P.grabT > 0) { // held by a crab's pincers
    P.grabT -= dt; speed *= 0.25;
    if (P.grabber && (!P.grabber.alive || P.grabber.pos.distanceTo(P.pos) > 2.5)) P.grabT = 0;
    if (P.grabT <= 0) P.grabber = null;
  }
  P.invT = Math.max(0, P.invT - dt);
  if (P.slideT > 0) { // sliding: carried along, steering only a little, slowing down
    P.slideT -= dt;
    const k = Math.max(0, P.slideT / 0.75), sv = 3 + 7.5 * k;
    if (moving) P.slideDir.lerp(wish, Math.min(1, dt * 1.5)).normalize();
    P.vel.x = P.slideDir.x * sv; P.vel.z = P.slideDir.z * sv;
    if (Math.random() < dt * 14) dust(P.pos.clone().setY(0.05), 1, '#7a6a58', 0.5, 0.2);
  } else if (!P.diving) {
    const accel = P.onGround ? 14 : 3;
    P.vel.x += (wish.x * speed - P.vel.x) * Math.min(1, accel * dt);
    P.vel.z += (wish.z * speed - P.vel.z) * Math.min(1, accel * dt);
  }
  // jump: a short buffer and coyote time, so a slightly early or late press still counts
  P.coyote = P.onGround ? 0.1 : Math.max(0, (P.coyote || 0) - dt);
  P.jumpBuf = Math.max(0, (P.jumpBuf || 0) - dt);
  if (P.jumpBuf > 0 && P.coyote > 0 && P.vel.y <= 0.01) { P.vel.y = 6.2; P.onGround = false; P.coyote = 0; P.jumpBuf = 0; P.slideT = 0; }
  P.vel.y -= 20 * dt;
  P.pos.addScaledVector(P.vel, dt);
  if (P.pos.y <= 0) {
    if (!P.onGround && P.vel.y < -3) { sfx.step(); P.land = Math.min(1, -P.vel.y / 9); }
    P.pos.y = 0; P.vel.y = 0; P.onGround = true;
  } else P.onGround = false;
  // guardians are solid: you can't walk through them (they shove back in updateZombies)
  if (!P.diving) for (const z of zombies) { // (a dive goes through between them)
    if (!z.alive || z.kind === 'boss' || z.state === 'rise' || z.state === 'approach' || z.state === 'tear') continue;
    const dx = P.pos.x - z.pos.x, dz = P.pos.z - z.pos.z, d = Math.hypot(dx, dz), m = z.r * 0.8 + 0.3;
    if (d < m && d > 1e-4) { const p = (m - d) * 0.6; P.pos.x += (dx / d) * p; P.pos.z += (dz / d) * p; }
  }
  pushOut(P.pos, 0.32);
  // never let anything leave you inside the stone: back to the last floor you stood on
  if (M.walkable(P.pos.x, P.pos.z)) { (P.lastGood ||= new V3()).copy(P.pos); P.offT = 0; }
  else if (P.lastGood && (P.offT = (P.offT || 0) + dt) > 0.15) { P.pos.x = P.lastGood.x; P.pos.z = P.lastGood.z; P.vel.x = P.vel.z = 0; }
  if (moving && P.onGround) { P.stepT -= dt * (sprint ? 1.5 : 1); if (P.stepT < 0) { P.stepT = 0.42; sfx.step(); } }
  // health comes back if you stay clear
  P.hurtT += dt;
  // like CoD: 3.5 s without a hit (4.5 s late in the night) and it fills back up quickly (full in about 1.5 s)
  if (P.hurtT > 3.5 + heat() && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 70 * (P.maxHp / 100) * dt);
  if (P.hp < P.maxHp * 0.5 && Math.floor(G.time * 1.2) !== Math.floor((G.time - dt) * 1.2)) sfx.heart();
  // aim, fire, reload, timers
  P.aim += ((mouse.right ? 1 : 0) - P.aim) * Math.min(1, dt * 12);
  P.fireT = Math.max(0, P.fireT - dt); P.swapT = Math.max(0, P.swapT - dt); P.meleeT = Math.max(0, P.meleeT - dt);
  if (P.reloadT > 0) {
    P.reloadT -= dt;
    if (P.reloadT <= 0) { const s = P.slots[P.cur], w = weaponStats(s); const n = Math.min(w.mag - s.mag, s.res); s.mag += n; s.res -= n; P.reloadT = 0; }
  }
  if (P.drinkT > 0) { // drinking at a shrine: hands busy
    P.drinkT -= dt;
    if (P.drinkT <= 0) { gainPerk(P.drinkPerk); if (P.drinkShrine) { P.drinkShrine.held.visible = true; P.drinkShrine = null; } }
  }
  const s = P.slots[P.cur];
  if (s && P.drinkT <= 0 && mouse.left && (weaponStats(s).auto || !mouse.fired || touch.on || pad.on)) { fire(); mouse.fired = true; }
  if (!lockOK && !lockWorked) { // edge turning runs down by itself once the mouse rests, so the view can never spin on and on
    edgeT = Math.max(0, edgeT - dt); const e = Math.min(1, edgeT / 0.3);
    P.yaw -= edgeX * e * 2.4 * P.sens * dt; P.pitch -= edgeY * e * 1.2 * P.sens * dt;
  }
  if (touch.on || pad.on) aimAssist(dt); else touch.onTarget = false;
  const fovT = (camera.aspect < 1 ? 92 : 74) - P.aim * 20 + (sprint ? 6 : 0) + (P.diving || P.slideT > 0 ? 8 : 0);
  camera.fov += (fovT - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix();
  // the head: crouch/slide height, a walk bob in step with the footfalls, a dip when you land, a lean into strafes
  P.land = Math.max(0, (P.land || 0) - dt * 3.5);
  const amp = P.onGround && P.slideT <= 0 ? (P.bobAmp || 0) * (sprint ? 1.6 : 1) * (1 - P.aim * 0.8) : 0, ph = P.bob || 0;
  const eye = 1.62 - (P.crouch || 0) * (P.diving || P.slideT > 0 ? 0.72 : 0.5) - Math.sin(Math.min(1, P.land) * Math.PI) * 0.16;
  camera.position.set(P.pos.x + Math.cos(P.yaw) * Math.sin(ph * 0.5) * 0.025 * amp, P.pos.y + eye - Math.abs(Math.sin(ph * 0.5)) * 0.045 * amp, P.pos.z - Math.sin(P.yaw) * Math.sin(ph * 0.5) * 0.025 * amp);
  if (P.shake > 0) { P.shake = Math.max(0, P.shake - dt * 1.6); const s = P.shake * P.shake * 0.12; camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s); }
  const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + touch.x + pad.x;
  P.roll = (P.roll || 0) + ((-strafe * 0.018 + (P.slideT > 0 ? 0.05 : 0)) - (P.roll || 0)) * Math.min(1, dt * 8);
  camera.rotation.set(P.pitch, P.yaw, P.roll);
  P.pitch = clamp(P.pitch, -1.5, 1.5);
  return moving && P.onGround;
}

// thumbs are less exact than a mouse: over a guardian the view turns slower, and while you fire or aim it leans
// towards the nearest one to the crosshair. It never picks the head for you, and it never sees through stone.
function aimAssist(dt) {
  touch.onTarget = false;
  let best = null, bestA = 0.17;
  const o = camera.position;
  for (const z of zombies) {
    if (!z.alive || z.state === 'rise') continue;
    const s = hitSpheres(z); if (!s.length) continue;
    const b = s[0].c, dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz);
    if (d < 0.6 || d > 20) continue;
    let dy = Math.atan2(-dx, -dz) - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const wide = Math.atan(s[0].r / d); // half the body's width, as seen from here
    if (Math.abs(dy) - wide > bestA) continue;
    let clear = true;
    for (let t = 0.5; t < d - 0.5 && clear; t += 0.4) { const k = t / d; if (solidAt(o.x + dx * k, o.y + (b.y - o.y) * k, o.z + dz * k)) clear = false; }
    if (!clear) continue;
    let lo = Infinity, hi = -Infinity;
    for (const p of s) { lo = Math.min(lo, p.c.y - p.r * 0.6); hi = Math.max(hi, p.c.y + p.r * 0.6); }
    best = { dy, wide, lo: Math.atan2(lo - o.y, d), hi: Math.atan2(hi - o.y, d) }; bestA = Math.max(0, Math.abs(dy) - wide);
  }
  if (!best) return;
  touch.onTarget = Math.abs(best.dy) < best.wide * 1.3 && P.pitch > best.lo - 0.05 && P.pitch < best.hi + 0.05;
  if (!mouse.left && !mouse.right) return;
  const step = dt * (mouse.right ? 1.5 : 1.1), off = Math.abs(best.dy) - best.wide * 0.35;
  if (off > 0) P.yaw += Math.sign(best.dy) * Math.min(off, step);
  const pt = clamp(P.pitch, best.lo, best.hi);
  P.pitch += clamp(pt - P.pitch, -step * 0.7, step * 0.7);
}

// ---------------------------------------------------------------- interaction
let holdT = 0;
function interactions(dt) {
  let prompt = '', act = null, hold = false;
  const near = (p, r) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < r;
  const look = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  const facing = (p) => { const d = new V3(p.x - P.pos.x, 0, p.z - P.pos.z).normalize(); return d.dot(look) > 0.3; };
  for (const d of M.doors) if (!d.open && near(d.pos, 2.6)) {
    const c = G.ch[G.room], other = M.rooms[d.sides[0] === G.room ? d.sides[1] : d.sides[0]];
    if (d.sealed || G.quest === 2) prompt = 'Locked until the Two-Faced Shaman falls';
    else if (!c.done) { prompt = `<i>Locked</i> · ${M.rooms[G.room].text} · <b>${chCount(G.room)}</b>`; act = () => sfx.deny(); }
    else { prompt = `Press <b>E</b> to open the shutter to ${other.name} · <b>${d.cost}</b> shells`; act = () => { if (spend(d.cost)) openDoor(d); }; }
  }
  for (const t of M.traps) if (t.door.open) for (const l of t.levers) if (near(l.pos, 1.15) && facing(l.at)) { prompt = trapPrompt(t); act = t.state === 'ready' ? () => pullTrap(t) : null; }
  for (const wb of M.wallbuys) if (near(wb.pos, 1.5)) {
    if (MELEE[wb.weapon]) { // the champi replaces the macana for good
      const mw = MELEE[wb.weapon];
      if (P.melee === wb.weapon) prompt = `The ${mw.name} is already in your hand`;
      else { prompt = `Press <b>E</b> to take the ${mw.name} (${mw.sub}) · <b>${mw.cost}</b>`; act = () => { if (spend(mw.cost)) { P.melee = wb.weapon; buildViewmodel(); banner(mw.name.toUpperCase(), `${mw.sub} · swing it with ${touch.on ? 'CLUB' : 'V'}`); } }; }
      continue;
    }
    const w = WEAPONS[wb.weapon], have = P.slots.find((s) => s.id === wb.weapon);
    const cost = have ? (have.pap ? 4500 : w.ammo) : w.cost;
    prompt = have ? `Press <b>E</b> for ${w.name} stones and darts · <b>${cost}</b>` : `Press <b>E</b> to take the ${w.name} (${w.sub}) · <b>${cost}</b>`;
    act = () => { if (spend(cost)) giveWeapon(wb.weapon); };
  }
  if (box && near(box.pos, 2.0) && facing(box.pos)) {
    if (box.state === 'idle') { prompt = `Press <b>E</b> to pay the Shell Lord for a weapon · <b>${BOX_COST}</b>`; act = useBox; }
    else if (box.state === 'ready') { prompt = `Press <b>E</b> to take the ${WEAPONS[box.weapon].name}`; act = useBox; }
  }
  if (M.zoneOpen[M.lanzonZone] && (near(M.lanzonPos, 2.0) || near(M.lanzonBlade, 2.8))) { // from any side of it
    const s = P.slots[P.cur];
    if (lanzon.busy > 0) prompt = 'The Lanzón is listening…';
    else if (s && !s.pap) { prompt = `Press <b>E</b> to offer your ${WEAPONS[s.id].name} to the Lanzón · <b>${PAP_COST}</b>`; act = useLanzon; }
    else if (s) { prompt = `Press <b>E</b> to call ${s.mod ? 'a different god' : 'a god'} into ${weaponStats(s).name} (fire, thunder or frost) · <b>${GOD_COST}</b>`; act = useLanzon; }
  }
  if (near(M.altar.pos, 2.1)) {
    if (G.quest === 0) prompt = M.story.bowlsCold;
    else if (G.quest === 1) { prompt = M.story.call; act = summonBoss; }
  }
  for (const sh of M.shrines) if (near(sh.pos, 1.4) && facing(sh.base)) {
    const pk = PERKS[sh.perk];
    if (P.drinkT > 0) prompt = '';
    else if (P.perks.includes(sh.perk)) prompt = `${pk.name} is already with you`;
    else if (P.perks.length >= MAX_PERKS) prompt = `You can carry only ${MAX_PERKS} blessings`;
    else if (sh.perk === 'breath' && G.breathBuys >= 3) prompt = 'The Maize God has lifted you enough';
    else { prompt = `Press <b>E</b> to drink ${pk.name} — ${pk.what} · <b>${pk.cost}</b>`; act = () => { if (spend(pk.cost)) drinkPerk(sh.perk); }; }
  }
  for (const s of studies) if (!s.done && G.room === s.room && near(s.o.pos, 1.5) && facing(s.o.look)) {
    prompt = `Press <b>E</b> to study: <b>${s.o.meta.title}</b>`; act = () => study(s);
  }
  for (const w of M.windows) if (M.zoneOpen[w.zone] && w.n < w.max && near(w.home[0].clone().addScaledVector(w.dir, 1.0), 1.6)) {
    prompt = 'Hold <b>E</b> to reseal the doorway'; hold = true;
    act = () => { holdT += dt; if (holdT > 0.55) { holdT = 0; restoreBlock(w); sfx.thunk(); award(10); challengeEvent('plank'); } };
  }
  const el = $('#prompt');
  el.style.display = prompt ? 'block' : 'none';
  if (prompt) el.innerHTML = pad.on ? pad.words(prompt) : touch.words(prompt);
  touch.canUse(!!act); pad.can = !!act;
  if (act && (keys.has('KeyE') || keys.tapE) && (hold || !keys.eUsed)) { act(); keys.eUsed = keys.has('KeyE'); }
  keys.tapE = false;
  if (!keys.has('KeyE')) holdT = 0;
  // museum labels on the offerings
  let lab = null;
  for (const o of M.offerings) {
    const d = o.look.clone().sub(camera.position), l = d.length();
    if (l < 4.2) { const cd = new V3(); camera.getWorldDirection(cd); if (cd.dot(d.normalize()) > 0.975) lab = o; }
  }
  const le = $('#label');
  if (lab) { le.style.display = 'block'; le.innerHTML = `${lab.meta.title}<br><i>${lab.meta.culture}${lab.meta.date ? ' · ' + lab.meta.date : ''} · ${lab.meta.accession || ''}</i>`; }
  else le.style.display = 'none';
}
const DRINK_T = 2.1;
function drinkPerk(id) {
  P.drinkT = DRINK_T; P.drinkPerk = id; P.reloadT = 0;
  for (const s of M.shrines) if (s.held) s.held.visible = true;
  // pick up the vessel standing on this shrine's altar: it leaves the altar while it is in your hands
  const sh = M.shrines.filter((s) => s.perk === id).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0];
  P.drinkShrine = sh && sh.held ? sh : null;
  P.drinkHeld = P.drinkShrine ? heldVessel(sh) : null;
  if (P.drinkShrine) setTimeout(() => { if (P.drinkShrine === sh) sh.held.visible = false; }, DRINK_T * 0.1 * 1000);
  setTimeout(() => sfx.gulp(), DRINK_T * 0.45 * 1000);
  setTimeout(() => sfx.gulp(), DRINK_T * 0.62 * 1000);
  if (id === 'breath') G.breathBuys++;
}
// a small copy of a photo already in memory, for the HUD: a link to the photo itself downloaded and unpacked it again mid-fight
const icons = {};
function icon(id) {
  if (icons[id]) return icons[id];
  const im = A.img[id]?.image; if (!im) return `img/${id}.jpg`;
  const c = document.createElement('canvas'), k = 128 / Math.min(im.width, im.height); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  return (icons[id] = c.toDataURL('image/jpeg', 0.9));
}
function gainPerk(id) {
  if (!P.perks.includes(id)) P.perks.push(id);
  if (id === 'stone') P.maxHp = 250;
  if (id === 'store') for (const s of P.slots) s.res = weaponStats(s).res;
  if (P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 50);
  const pk = PERKS[id];
  banner(pk.name, pk.sub); sfx.chant();
  renderPerks();
}
function renderPerks() {
  if (!P.perks.includes('stone')) { P.maxHp = 100; P.hp = Math.min(P.hp, 100); }
  $('#perks').innerHTML = P.perks.map((id) => {
    const pk = PERKS[id];
    return `<div class="perk" style="--c:${pk.color};background-image:url(${icon(pk.img)})" title="${pk.name}"></div>`;
  }).join('');
}
function openDoor(d) {
  const fresh = d.sides.find((r) => !M.zoneOpen[r]) ?? d.zone; // the room this opens, from whichever side
  d.open = true; M.doorOpen[d.id] = true; for (const r of d.sides) M.zoneOpen[r] = true; flowDirty = true;
  sfx.door(); dust(d.pos.clone().setY(0.4), 8, '#7a6a58', 1.4, 0.8);
  banner(M.rooms[fresh].name.toUpperCase(), M.rooms[fresh].sub);
}

// ---------------------------------------------------------------- the room challenges (M.rooms in map2.js)
// Every room sets one simple task. Its shutters won't open from inside until it is beaten; only what you do while
// you are in the room counts, and what you have done stays done if you step out and come back.
const CH_REWARD = 500;
const ROOM_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const studies = []; // the glowing pieces to find: { o: an M.offerings entry, room, s: its glow, done }
const chCount = (r) => `${Math.floor(G.ch[r].n)} / ${M.rooms[r].goal}${M.rooms[r].unit || ''}`;
const chCleared = () => ROOM_IDS.filter((r) => G.ch[r].done).length;
function setLamps() { for (const d of M.doors) for (const l of d.lamps) l.mesh.material = G.ch[l.room].done ? M.lampGreen : M.lampRed; }
function resetChallenges() {
  G.ch = {}; for (const r of ROOM_IDS) G.ch[r] = { n: 0, done: false, seen: false };
  G.room = M.cell(M.start.x, M.start.z); G.chText = null;
  for (const s of studies) scene.remove(s.s); studies.length = 0;
  for (const r of ROOM_IDS) if (M.rooms[r].kind === 'study') { // different pieces every game, spread around the room
    const pool = M.offerings.filter((o) => M.cell(o.pos.x, o.pos.z) === r && o.meta?.title && o.look.y < 2.2
      && !M.shrines.some((q) => q.pos.distanceTo(o.pos) < 2.2) && !M.wallbuys.some((q) => q.pos.distanceTo(o.pos) < 2.2));
    for (let gap = 5; studies.length < M.rooms[r].goal && gap > 0; gap -= 1) for (const o of pool.sort(() => Math.random() - 0.5)) {
      if (studies.length >= M.rooms[r].goal) break;
      if (studies.some((q) => q.o === o || q.o.pos.distanceTo(o.pos) < gap || q.o.meta.title === o.meta.title)) continue;
      const s = glowSprite('#8fe8ff', 0.8); s.position.copy(o.look).lerp(new V3(o.pos.x, o.look.y, o.pos.z), 0.3);
      studies.push({ o, room: r, s, done: false });
    }
  }
  setLamps();
}
function challengeEvent(type, z, how) {
  const r = G.room, c = G.ch?.[r], m = M.rooms[r];
  if (!c || c.done) return;
  if (type === 'hurt') { if (m.kind === 'streak') c.n = 0; return; }
  const hit = type === 'kill' ? m.kind === 'kill' || m.kind === 'streak' || (m.kind === 'melee' && how === 'melee')
    || (m.kind === 'near' && Math.hypot(z.pos.x - m.at.x, z.pos.z - m.at.z) < m.r) : type === m.kind;
  if (hit) challengeAdd(r, 1);
}
function challengeAdd(r, n) {
  const c = G.ch[r], m = M.rooms[r];
  c.n = Math.min(m.goal, c.n + n);
  if (c.n < m.goal) return;
  c.done = true; setLamps();
  sfx.grab(); award(CH_REWARD);
  const k = chCleared();
  if (k < ROOM_IDS.length) { banner(`${m.name.toUpperCase()} CLEARED`, 'its shutters are unlocked'); return; }
  sfx.victory(); banner('EVERY ROOM CLEARED', 'the whole museum is yours'); // all nine: full pouches and double shells
  spawnDrop(P.pos.clone().add(new V3(1.5, 0, 0)), 'ammo'); spawnDrop(P.pos.clone().add(new V3(-1.5, 0, 0)), 'double');
}
function study(s) {
  s.done = true; scene.remove(s.s); sfx.soul(0); burst(s.o.look.clone(), 10, '#8fe8ff', 1.5, 0.5, 1);
  const m = s.o.meta; banner(m.title.length > 46 ? m.title.slice(0, 44) + '…' : m.title, [m.culture, /\d/.test(m.date || '') && m.date].filter(Boolean).join(' · '));
  challengeAdd(s.room, 1);
}
function updateChallenge(dt) {
  const v = M.cell(P.pos.x, P.pos.z); if (v >= 1 && v <= 9) G.room = v; // under a shutter you still belong to the room you left
  const r = G.room, c = G.ch[r], m = M.rooms[r];
  if (!c.done && m.kind === 'hold' && (G.boss || (G.round > 0 && G.breakT <= 0))) challengeAdd(r, dt);
  if (!c.done && !c.seen && bannerT <= 0 && G.quest !== 2) { c.seen = true; banner(`${m.name.toUpperCase()} CHALLENGE`, pad.words(m.text)); }
  for (const s of studies) if (!s.done) { s.s.visible = M.zoneOpen[s.room]; s.s.material.opacity = (0.5 + 0.3 * Math.sin(G.time * 3 + s.o.pos.x)) * clamp((P.pos.distanceTo(s.o.pos) - 0.6) / 3, 0.12, 1); }
  // the panel in the corner
  const t = G.quest === 2 ? '' : c.done ? `<em>${m.name} · cleared</em><span>Shutters unlocked</span><small>Rooms cleared ${chCleared()} / ${ROOM_IDS.length}</small>`
    : `<em>${m.name} · challenge</em><span>${pad.words(m.text)}</span><i><u style="width:${(Math.floor(c.n) / m.goal) * 100}%"></u></i><small>${m.kind === 'hold' && !G.boss && G.breakT > 0 ? 'waits for the next round · ' : ''}${chCount(r)}</small>`;
  if (t !== G.chText) { G.chText = t; const el = $('#challenge'); el.innerHTML = t; el.classList.toggle('done', c.done); el.style.display = t ? 'block' : 'none'; }
}
function updateDoors(dt) {
  // the shutters roll up into the lintel
  for (const d of M.doors) if (d.open && d.t < 1) { d.t = Math.min(1, d.t + dt / 1.4); d.mesh.position.y = d.y0 + d.dy * smooth(0, 1, d.t); if (d.t >= 1) d.mesh.visible = false; }
}

// ---------------------------------------------------------------- the doorway traps (M.traps in map2.js)
// A lever on either side of four doorways. Pay, and fire bursts from the grille across the opening for a while, or the
// shutter comes down on whoever is under it and stays shut for a few seconds. Then the trap rests. It hurts you too.
const FIRE_T = 10, FIRE_COOL = 35, DROP_WARN = 0.45, DROP_HOLD = 7, DROP_COOL = 30;
function restTrap(t) {
  Object.assign(t, { state: 'ready', t: 0, k: 0, tick: 0, burnT: 0 });
  for (const f of t.flames) { f.k = 0; f.fl.visible = false; }
  if (t.light) t.light.intensity = 0;
  for (const l of t.levers) { l.arm.rotation.x = -0.75; l.lamp.material = M.lampGreen; }
}
function pullTrap(t) {
  if (!spend(t.cost)) return;
  sfx.lever(); t.t = 0; t.tick = 0; t.burnT = 0;
  if (t.kind === 'fire') { t.state = 'fire'; sfx.whoosh(); } else { t.state = 'warn'; sfx.buzz(); }
}
// how far along the passage and across it a point is from the middle of the doorway
const trapAt = (d, p) => d.alongX ? [p.x - d.pos.x, p.z - d.pos.z] : [p.z - d.pos.z, p.x - d.pos.x];
const underTrap = (d, p, r) => { const [u, v] = trapAt(d, p); return Math.abs(u) < r && Math.abs(v) < 1.6; };
function shoveOut(d, p) { const u = trapAt(d, p)[0], side = (u < 0 ? -1 : 1) * 0.95; if (d.alongX) p.x = d.pos.x + side; else p.z = d.pos.z + side; }
function trapHit(t, z, dmg) { z.trap = t; damageZombie(z, dmg, false, null, 'trap'); }
function updateTraps(dt) {
  for (const t of M.traps) {
    const d = t.door;
    if (!G.trapHint && d.open && bannerT <= 0 && P.pos.distanceTo(d.pos) < 5) { G.trapHint = true; banner('THIS DOORWAY HAS A TRAP', 'pull the lever beside it when they crowd through'); }
    const down = t.state === 'ready' ? -0.75 : 0.75;
    for (const l of t.levers) {
      l.arm.rotation.x += clamp(down - l.arm.rotation.x, -dt * 9, dt * (t.state === 'cool' ? 1 : 9));
      l.lamp.material = t.state === 'ready' || (t.state === 'warn' && (t.t * 8) % 2 < 1) ? M.lampGreen : M.lampRed;
    }
    if (t.kind === 'fire') {
      t.k = clamp(t.k + (t.state === 'fire' ? dt * 3 : -dt * 1.5), 0, 1);
      for (const f of t.flames) { f.k = t.k; f.fl.visible = t.k > 0.02; }
      t.light.intensity = t.k * (19 + Math.sin(G.time * 17) * 3 + Math.sin(G.time * 29) * 3);
    }
    if (t.state === 'ready') continue;
    t.t += dt;
    if (t.state === 'fire') {
      t.tick -= dt; t.burnT -= dt; t.roarT = (t.roarT || 0) - dt;
      if (t.roarT <= 0) { t.roarT = 0.8; sfx.burn(panOf(d.pos), volOf(d.pos)); }
      if (t.tick <= 0) { // nothing walks through it for long
        t.tick = 0.15;
        for (const z of zombies) if (z.alive && z.kind !== 'boss' && underTrap(d, z.pos, 0.55 + z.r)) {
          burst(z.pos.clone().setY(z.h * rand(0.2, 0.8)), 3, '#ffb060', 1.5, 0.5, 1.2);
          trapHit(t, z, z.kind === 'tank' ? z.maxHp * 0.03 : z.maxHp * 0.36);
        }
      }
      if (t.burnT <= 0 && underTrap(d, P.pos, 0.6)) { t.burnT = 0.45; hurtPlayer(18, null, 0); }
      if (t.t > FIRE_T) { t.state = 'cool'; t.t = 0; }
    } else if (t.state === 'warn' && t.t > DROP_WARN) {
      t.state = 'fall'; t.t = 0; d.mesh.visible = true;
    } else if (t.state === 'fall') {
      const k = Math.min(1, t.t / 0.16); d.mesh.position.y = d.y0 + d.dy * (1 - k * k);
      if (k >= 1) {
        t.state = 'shut'; t.t = 0; M.doorOpen[d.id] = false; flowDirty = true;
        sfx.slam(); dust(d.pos.clone().setY(0.2), 12, '#7a6a58', 2, 0.9); if (P.pos.distanceTo(d.pos) < 14) P.shake = Math.max(P.shake, 0.45);
        for (const z of zombies) if (z.alive && z.kind !== 'boss') {
          if (underTrap(d, z.pos, 0.9 + z.r)) { trapHit(t, z, z.kind === 'tank' ? z.maxHp * 0.35 : z.maxHp * 1.1); if (z.alive && underTrap(d, z.pos, 0.95)) shoveOut(d, z.pos); }
          else if (z.state !== 'approach' && z.state !== 'tear' && underTrap(d, z.pos, 2.9)) { // the ones beside it are thrown back, cracked
            const side = Math.sign(trapAt(d, z.pos)[0]) || 1; trapHit(t, z, z.maxHp * (z.kind === 'tank' ? 0.1 : 0.6));
            if (z.alive) { z.stagT = 1.1; if (d.alongX) z.pos.x += side * 0.9; else z.pos.z += side * 0.9; pushOut(z.pos, 0.3); }
          }
        }
        if (underTrap(d, P.pos, 0.85)) { hurtPlayer(50, null, 0); shoveOut(d, P.pos); }
      }
    } else if (t.state === 'shut' && t.t > DROP_HOLD) {
      t.state = 'cool'; t.t = 0; M.doorOpen[d.id] = true; flowDirty = true; d.t = 0; sfx.door(); // updateDoors rolls it up again
    } else if (t.state === 'cool' && t.t > (t.kind === 'fire' ? FIRE_COOL : DROP_COOL)) { t.state = 'ready'; t.t = 0; if (P.pos.distanceTo(d.pos) < 12) sfx.lever(); }
  }
}
const trapPrompt = (t) => t.state === 'ready'
  ? `Press <b>E</b> to pull the lever: ${t.kind === 'fire' ? 'fire across the doorway' : 'drop the shutter on them'} · <b>${t.cost}</b> shells`
  : t.state === 'cool' ? `The trap is resting · <b>${Math.ceil((t.kind === 'fire' ? FIRE_COOL : DROP_COOL) - t.t)}</b> s` : t.kind === 'fire' ? 'Stay out of the doorway: it burns you too' : 'Stand clear of the shutter';

// ---------------------------------------------------------------- the quest: light the incense burners, wake the Two-Faced Shaman
// The three incense burners are cold. Guardians broken beside a cold one give up their soul to it; when all three
// burn, the pedestal in the rotunda wakes, and there you can call the Shaman.
const SOULS = 12;
const souls = [], bossOrbs = [];
let slamRing = null, slamFill = null, mouthGlow = null, bossFall = null, warnWas = '';
// the Shaman's leap: it follows you until LOCK, the circle on the floor then stays put, and it drops at FALL.
// From the lock you have time to walk out of the circle, which is exactly as wide as the blow.
const SLAM = { lock: 1.2, fall: 1.95, land: 2.15, end: 3.6, r: 3.6 };
function buildBossFx() {
  const mat = () => new THREE.MeshBasicMaterial({ color: '#ff3a10', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  slamRing = new THREE.Mesh(new THREE.RingGeometry(SLAM.r - 0.28, SLAM.r, 64).rotateX(-Math.PI / 2), mat());
  slamFill = new THREE.Mesh(new THREE.CircleGeometry(SLAM.r - 0.28, 48).rotateX(-Math.PI / 2), mat());
  slamRing.add(slamFill); slamRing.visible = false; scene.add(slamRing);
  mouthGlow = glowSprite('#ff7a2a', 1); mouthGlow.visible = false;
  hornRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 72).rotateX(-Math.PI / 2), mat()); hornRing.material.color.set('#ffd9a0'); hornRing.visible = false; scene.add(hornRing);
}
function clearBossFx() {
  for (const o of bossOrbs) { scene.remove(o.s); scene.remove(o.core); } bossOrbs.length = 0;
  if (slamRing) slamRing.visible = mouthGlow.visible = false;
  warn('');
}
// what it is about to do, in words, under its health bar
function warn(t, good) { if (t === warnWas) return; warnWas = t; const el = $('#warn'); el.innerHTML = t; el.style.display = t ? 'block' : 'none'; el.classList.toggle('good', !!good); }
let PLAZA = new V3(34, 0, 0), ARENA_R = 10; // set from the map at boot (M.arena, M.arenaR)
function resetQuest() {
  for (const b of M.bowls) { b.souls = 0; b.lit = false; b.k = 0.3; b.base = 2.5; b.pl?.color.set('#ff4a20'); }
  G.quest = 0; G.boss = null; G.questHint = false; bossFall = null;
  M.altar.mat.emissiveIntensity = 0; M.altar.light.intensity = 0;
  for (const s of souls) scene.remove(s.s); souls.length = 0;
  clearBossFx();
  for (const d of M.doors) d.sealed = false;
  if (M.altar.statue) M.altar.statue.visible = true;
  $('#bossbar').classList.add('hidden');
}
function glowSprite(color, scale) {
  const s = new THREE.Sprite(softGlow(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0.4));
  s.scale.setScalar(scale); scene.add(s); return s;
}
function feedBowls(z) {
  if (G.quest !== 0) return;
  let best = null, bd = 7;
  for (const b of M.bowls) if (!b.lit) { const d = Math.hypot(z.pos.x - b.pos.x, z.pos.z - b.pos.z); if (d < bd) { bd = d; best = b; } }
  if (!best) return;
  const pending = souls.filter((s) => s.b === best).length;
  if (best.souls + pending >= SOULS) return;
  souls.push({ s: glowSprite('#ffd27a', 0.5), b: best, from: z.pos.clone().setY(z.h * 0.6), t: 0 });
}
function updateQuest(dt) {
  // souls drifting to their bowl
  for (let i = souls.length - 1; i >= 0; i--) {
    const s = souls[i]; s.t += dt / 0.9;
    const to = s.b.pos.clone().setY(1.5), k = Math.min(1, s.t);
    s.s.position.lerpVectors(s.from, to, k); s.s.position.y += Math.sin(k * Math.PI) * 1.5;
    s.s.material.opacity = 0.6 + 0.4 * Math.sin(G.time * 30);
    if (k >= 1) { scene.remove(s.s); souls.splice(i, 1); soulArrives(s.b); }
  }
  // the offering stone breathes once it is awake
  if (G.quest === 1) {
    const p = 0.5 + 0.5 * Math.sin(G.time * 2.5);
    M.altar.mat.emissiveIntensity = 0.35 + 0.4 * p; M.altar.light.intensity = 4 + 4 * p;
  }
  if (!G.questHint && M.zoneOpen[M.questZone] && P.pos.distanceTo(PLAZA) < 9) {
    G.questHint = true; banner(...M.story.hint);
  }
  let q = '';
  if (G.quest === 0 && M.zoneOpen[M.questZone]) q = `${M.story.bowls} <b>${M.bowls.filter((b) => b.lit).length} / ${M.bowls.length}</b>`;
  else if (G.quest === 1) q = M.story.callHud;
  if (q !== G.questText) { G.questText = q; $('#quest').innerHTML = q; }
  updateBossFx(dt);
}
function soulArrives(b) {
  if (b.lit) return;
  b.souls++; b.k = 0.3 + 0.5 * (b.souls / SOULS); b.base = 2.5 + 6 * (b.souls / SOULS);
  sfx.soul(panOf(b.pos));
  burst(b.pos.clone().setY(1.3), 3, '#ffb347', 1.5, 0.6, 1.5);
  if (b.souls < SOULS) return;
  b.lit = true; b.k = 1.3; b.base = 16; b.pl?.color.set('#ff9040');
  sfx.whoosh(); burst(b.pos.clone().setY(1.4), 24, '#ffb347', 4, 1, 4); dust(b.pos.clone().setY(1.6), 6, '#ffcf80', 1.4, 1.5);
  const n = M.bowls.filter((x) => x.lit).length;
  if (n < M.bowls.length) { banner(M.story.lit, `${n} of ${M.bowls.length}`); return; }
  G.quest = 1;
  sfx.roar(1.6); P.shake = 0.6;
  banner(...M.story.wake);
}

// ---- The Shaman
function summonBoss() {
  G.quest = 2;
  G.bossSave = { perks: P.perks.slice(), pos: P.pos.clone(), yaw: P.yaw }; // for the second try
  for (const t of M.traps) restTrap(t);
  // the guardians fall back into the earth; the rotunda is sealed behind you
  for (const z of zombies) if (z.alive) { dust(z.pos.clone().setY(0.4), 3, '#5a4a38', 1); respawnZombie(z); }
  for (const d of M.doors) if (d.open) { d.open = false; d.sealed = true; d.t = 0; d.mesh.visible = true; d.mesh.position.y = d.y0; M.doorOpen[d.id] = false; sfx.door(); }
  if (M.altar.statue) M.altar.statue.visible = false; // the piece on the pedestal is what wakes
  flowDirty = true;
  M.altar.mat.emissiveIntensity = 0.8; M.altar.light.intensity = 3;
  const away = PLAZA.clone().sub(P.pos).setY(0); if (away.lengthSq() < 0.01) away.set(1, 0, 0);
  const at = PLAZA.clone().addScaledVector(away.normalize(), 5);
  const z = makeZombie(M.bossType, { pos: at });
  z.mode = 'hover'; z.atkT = 3; z.summons = [0.66, 0.33]; z.pending = 0; z.contactT = 0; z.base = 0.9;
  G.boss = z;
  sfx.roar(1.8); sfx.horn(false); flash(0.4);
  banner(M.story.boss, M.story.bossSub);
  $('#bossbar').classList.remove('hidden'); $('#bossbar .bar i').style.width = '100%';
}
// Fallen to the Shaman: one more try, straight back into the fight, with your weapons, full pouches and the blessings you woke it with.
const canRetry = () => G.quest === 2 && !!G.boss && !G.bossRetried;
function retryBoss() {
  const s = G.bossSave;
  G.bossRetried = true;
  for (const z of zombies) { z.alive = false; scene.remove(z.root); unsnare(z); if (z.window?.user === z) z.window.user = null; }
  zombies.length = 0;
  for (const p of projectiles) scene.remove(p.m); projectiles.length = 0;
  clearBossFx(); G.boss = null;
  if (P.drinkShrine) { P.drinkShrine.held.visible = true; P.drinkShrine = null; }
  Object.assign(P, { perks: [...new Set([...s.perks, ...P.perks])].slice(0, MAX_PERKS), hurtT: 9, fireT: 0, reloadT: 0, meleeT: 0, swapT: 0, slideT: 0, aim: 0, pitch: 0, yaw: s.yaw, drinkT: 0, hornT: 0, diving: false, grabT: 0, grabber: null, shake: 0, lastGood: null });
  P.maxHp = P.perks.includes('stone') ? 250 : 100; P.hp = P.maxHp;
  for (const w of P.slots) { const q = weaponStats(w); w.mag = q.mag; w.res = q.res; }
  P.pos.copy(s.pos); P.vel.set(0, 0, 0); hitFrom.length = 0;
  G.hornN = HORN.need();
  renderPerks(); buildViewmodel(); lightSnap = true;
  summonBoss();
  P.invT = 3;
}
function bossHurt(z) {
  $('#bossbar .bar i').style.width = `${clamp(z.hp / z.maxHp, 0, 1) * 100}%`;
  while (z.summons.length && z.hp < z.maxHp * z.summons[0]) { z.summons.shift(); z.pending++; }
  if (!z.angry && z.hp < z.maxHp * 0.5) { z.angry = true; banner(M.story.rage, ''); sfx.roar(1.4); }
}
const _bt = new V3();
function updateBoss(z, dt, toP, dist) {
  z.st.update(dt, { time: G.time, speed: 0, state: 'idle', t: 1, atk: 0 });
  const y0 = z.root.position.y;
  if (z.state === 'rise') {
    const k = clamp(z.t / z.riseDur, 0, 1);
    z.root.position.y = -z.h * (1 - smooth(0, 1, k)) + z.base * smooth(0.6, 1, k);
    if (Math.random() < dt * 20) burst(z.pos.clone().setY(0.1), 3, '#3a2e22', 3, 1.6, 3);
    P.shake = Math.max(P.shake, 0.3);
    if (k >= 1) z.state = 'boss';
  } else {
    const rate = z.angry ? 1.45 : 1;
    z.atkT -= dt * rate; z.contactT -= dt;
    let ty = z.base + Math.sin(G.time * 1.3) * 0.35, mv = 0;
    switch (z.mode) {
      case 'hover': {
        // keep about five metres off, inside the rotunda
        _bt.copy(P.pos).addScaledVector(toP.clone().normalize(), -5).setY(0);
        const off = _bt.clone().sub(PLAZA); if (off.length() > ARENA_R * 0.72) off.setLength(ARENA_R * 0.72); _bt.copy(PLAZA).add(off);
        mv = z.speed * (z.angry ? 1.3 : 1);
        _w.subVectors(_bt, z.pos).setY(0); if (_w.length() > 0.2) z.pos.addScaledVector(_w.normalize(), Math.min(mv * dt, _w.length()));
        if (z.atkT <= 0) {
          if (z.pending > 0) { z.pending--; z.mode = 'summon'; z.mt = 0; z.called = 0; sfx.roar(1.2); }
          else if (P.pos.distanceTo(PLAZA) < ARENA_R * 0.98 && Math.random() < 0.42) { z.mode = 'slam'; z.mt = 0; z.target = P.pos.clone().setY(0); sfx.roar(1); }
          else { z.mode = 'spit'; z.mt = z.wind = z.angry ? 0.65 : 0.85; z.shots = z.angry ? 6 : 4; sfx.charge(panOf(z.pos)); }
        }
        break;
      }
      case 'spit': { // gouts of burning cinnabar from the mouth
        z.mt -= dt;
        if (z.wind) { // first it draws breath: the mouth lights up, brighter and brighter
          const k = clamp(1 - z.mt / z.wind, 0, 1);
          mouthGlow.visible = true; mouthGlow.scale.setScalar(0.4 + 2.2 * k); mouthGlow.material.opacity = 0.35 + 0.65 * k;
          mouthGlow.position.set(z.pos.x + Math.sin(z.yaw) * z.h * 0.36, z.root.position.y + z.h * 0.24, z.pos.z + Math.cos(z.yaw) * z.h * 0.36);
          if (z.mt <= 0) { z.wind = 0; mouthGlow.visible = false; }
        }
        if (z.mt <= 0 && z.shots > 0) {
          z.shots--; z.mt = z.angry ? 0.26 : 0.36;
          const fwd = new V3(Math.sin(z.yaw), 0, Math.cos(z.yaw));
          const from = z.pos.clone().addScaledVector(fwd, z.h * 0.32).setY(z.root.position.y + z.h * 0.24);
          const aim = P.pos.clone().setY(1.1).add(new V3(rand(-0.8, 0.8), rand(-0.2, 0.4), rand(-0.8, 0.8))).add(P.vel.clone().multiplyScalar(0.35));
          const v = aim.sub(from).normalize().multiplyScalar(z.angry ? 13 : 10.5);
          bossOrbs.push({ s: glowSprite('#ff5a1a', 0.9), core: glowSprite('#fff1c0', 0.35), p: from, v, life: 4 });
          z.st.impulse([0, 0.3, -1.5], 1);
          sfx.spit(panOf(from));
        }
        if (z.shots <= 0 && z.mt <= 0) { z.mode = 'hover'; z.atkT = rand(2.2, 3.4); }
        break;
      }
      case 'slam': { // up out of reach, over you, and down
        z.mt += dt;
        if (z.mt < SLAM.lock) { // rise and track
          z.target.lerp(P.pos.clone().setY(0), Math.min(1, dt * 3));
          const off = z.target.clone().sub(PLAZA); if (off.length() > ARENA_R * 0.74) off.setLength(ARENA_R * 0.74); z.target.copy(PLAZA).add(off);
          ty = 7.5; _w.subVectors(z.target, z.pos).setY(0); z.pos.addScaledVector(_w, Math.min(1, dt * 4));
        } else if (z.mt < SLAM.fall) { ty = 7.5; } // hang there
        else if (z.mt < SLAM.land) { ty = 0.15; } // fall
        else if (!z.landed) {
          z.landed = true; z.root.position.y = 0.15;
          sfx.slam(); P.shake = 1.1; flash(0.15);
          for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; dust(z.pos.clone().add(new V3(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 2.5)), 1, '#6a5a48', 2, 0.5); }
          burst(z.pos.clone().setY(0.3), 30, '#3a2e22', 7, 1.8, 3);
          const d = Math.hypot(P.pos.x - z.pos.x, P.pos.z - z.pos.z);
          if (d < SLAM.r && P.pos.y < 1.2) hurtPlayer(Math.round(90 * (1 - d / 5)), z.pos, 7);
        }
        slamRing.visible = z.mt < SLAM.land;
        slamRing.position.set(z.target.x, 0.04, z.target.z);
        { // blinking red while it follows you; once it stays put it turns gold and fills up until the blow
          const set = z.mt >= SLAM.lock, k = clamp((z.mt - SLAM.lock) / (SLAM.land - SLAM.lock), 0, 1);
          slamRing.material.color.set(set ? '#ffb03a' : '#ff3a10'); slamRing.material.opacity = set ? 0.95 : 0.5 + 0.3 * Math.sin(G.time * 18);
          slamFill.scale.setScalar(Math.max(0.02, k)); slamFill.material.opacity = set ? 0.4 : 0;
        }
        if (z.mt >= SLAM.land) ty = 0.15;
        if (z.mt > SLAM.end) { z.mode = 'hover'; z.landed = false; z.atkT = rand(2, 3); } // lingers low, dazed: shoot the face
        break;
      }
      case 'summon': { // the god breathes out guardians from the rotunda floor
        z.mt += dt; ty = z.base + 1.2;
        if (z.called < 6 && z.mt > 0.6 + z.called * 0.3) {
          const r = pick(M.bossRises || M.rises), wk = awake('walker'), dg = awake('dog');
          makeZombie(z.called % 3 === 2 || !dg.length ? pick(wk.length ? wk : WALKERS) : pick(dg), { pos: r.pos });
          z.called++;
        }
        if (z.mt > 3) { z.mode = 'hover'; z.atkT = rand(1.5, 2.5); }
        break;
      }
    }
    warn(z.mode === 'spit' ? '<b>Fire</b> · keep moving sideways' : z.mode === 'summon' ? '<b>It calls guardians</b> from the floor'
      : z.mode !== 'slam' ? '' : z.mt < SLAM.land ? '<b>It is coming down</b> · get out of the circle' : '<b>It is dazed</b> · hit its face now', z.mode === 'slam' && z.mt >= SLAM.land);
    // height: quick on the way down, slow going up
    const yr = ty < z.root.position.y ? (z.mode === 'slam' ? 40 : 3) : 2.2;
    z.root.position.y += (ty - z.root.position.y) * Math.min(1, dt * yr);
    if (z.mode !== 'slam' || z.mt < SLAM.lock) { let dy = Math.atan2(toP.x, toP.z) - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); z.yaw += dy * Math.min(1, dt * 2.5); }
    // a head the size of a house: you cannot stand inside it, and touching it burns
    if (z.root.position.y < 2.2 && dist < z.r + 0.4) { // the god gives way (moving you could put you inside a wall)
      const push = toP.clone().normalize(); z.pos.x = P.pos.x - push.x * (z.r + 0.4); z.pos.z = P.pos.z - push.z * (z.r + 0.4);
      if (z.contactT <= 0) { z.contactT = 1; hurtPlayer(30, z.pos, 6); }
    }
    // embers fall from it
    if (Math.random() < dt * 6) dust(z.pos.clone().setY(z.root.position.y + z.h * 0.2).add(new V3(rand(-1, 1), 0, rand(-1, 1))), 1, '#ff6a2a', 0.6, -0.3);
  }
  z.root.position.x = z.pos.x; z.root.position.z = z.pos.z; z.root.rotation.y = z.yaw;
  if (z.flashT > 0) { z.flashT -= dt; z.st.mat.emissiveIntensity = 0.75; }
  else z.st.mat.emissiveIntensity = (z.angry ? 0.3 : 0.1) + 0.08 * Math.sin(G.time * 3);
  void y0;
}
function updateBossFx(dt) {
  for (let i = bossOrbs.length - 1; i >= 0; i--) {
    const o = bossOrbs[i];
    o.p.addScaledVector(o.v, dt); o.life -= dt;
    o.s.position.copy(o.p); o.core.position.copy(o.p);
    o.s.material.rotation += dt * 6;
    if (Math.random() < dt * 25) dust(o.p.clone(), 1, '#ff5a1a', 0.35, 0.1);
    const hitP = o.p.distanceTo(P.pos.clone().setY(P.pos.y + 1.1)) < 0.8;
    if (hitP || o.life <= 0 || solidAt(o.p.x, o.p.y, o.p.z)) {
      if (hitP) hurtPlayer(28, o.p, 3);
      burst(o.p.clone(), 10, '#ff5a1a', 3, 0.8, 1.5); dust(o.p.clone(), 2, '#ff6a2a', 0.8, 0.5);
      scene.remove(o.s); scene.remove(o.core); bossOrbs.splice(i, 1);
    }
  }
  if (slamRing && (!G.boss || G.boss.mode !== 'slam')) slamRing.visible = false;
  if (!G.boss && warnWas) { warn(''); mouthGlow.visible = false; }
  // the god's fall: it shudders, sinks and bursts
  if (bossFall) {
    const f = bossFall, z = f.z; f.t += dt;
    if (!f.burst) {
      z.root.position.x = z.pos.x + rand(-0.15, 0.15) * f.t; z.root.position.z = z.pos.z + rand(-0.15, 0.15) * f.t;
      z.root.position.y = Math.max(0, z.root.position.y - dt * 0.4);
      z.st.mat.emissiveIntensity = 0.4 + f.t * 0.5; P.shake = Math.max(P.shake, 0.35);
      if (Math.random() < dt * 14) burst(z.pos.clone().setY(z.root.position.y + rand(0.5, 3)), 4, z.color, 4, 1.6, 2);
      if (f.t > 2.4) {
        f.burst = true;
        const chunks = z.st.shatter(); scene.remove(z.root);
        for (const o of chunks) { scene.add(o); fx.chunks.push({ o, v: new V3(rand(-2, 2), rand(5, 8), rand(-2, 2)), axis: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), spin: rand(1, 3), life: 4, s: o.scale.x, r: o.userData.r || 1 }); }
        const mid = z.pos.clone().setY(1.8);
        for (let k = 0; k < 4; k++) { burst(mid, 40, k % 2 ? z.color : '#d8b48a', 9, 3, 5); }
        dust(mid, 14, '#7a6a58', 3, 1.5);
        flash(1); sfx.thunder(); sfx.shatter(0, 3); P.shake = 1.2;
        // the rotunda opens again
        for (const d of M.doors) if (d.sealed) { d.sealed = false; d.open = true; d.t = 0; M.doorOpen[d.id] = true; sfx.door(); }
        flowDirty = true;
        for (const [k, t] of [[0, 'ammo'], [1, 'double'], [2, 'insta']]) { const a = k * 2.1; spawnDrop(z.pos.clone().add(new V3(Math.cos(a) * 2, 0, Math.sin(a) * 2)), t); }
        M.altar.mat.emissiveIntensity = 0.25; M.altar.light.intensity = 2;
        $('#bossbar').classList.add('hidden');
        banner(...M.story.broken);
      }
    } else if (f.t > 6.5 && !f.shown) { f.shown = true; showWin(); }
  }
}
function bossDeath(z) {
  G.quest = 3; G.boss = null; G.bossTime = G.time;
  bossFall = { z, t: 0 };
  sfx.roar(2); setTimeout(() => sfx.victory(), 2600);
}
function showWin() {
  G.state = 'won'; G.won = true;
  mouse.left = mouse.right = false; keys.clear();
  document.exitPointerLock?.();
  saveBest();
  $('#winStats').innerHTML = [['Rounds survived', G.round], ['Rooms cleared', `${chCleared()} / ${ROOM_IDS.length}`], ['Guardians broken', G.kills], ['Headshots', G.heads], ['Spondylus left', G.points]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  $('#win').classList.remove('hidden');
  $('#banner').classList.remove('show'); bannerT = 0; // a round banner mustn't show through the ending
}
// best runs, kept in this browser
function loadBest() { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { return {}; } }
function saveBest() {
  const b = loadBest();
  const n = { round: Math.max(b.round || 0, G.round), kills: Math.max(b.kills || 0, G.kills), won: (b.won || 0) + (G.won && !G.wonSaved ? 1 : 0) };
  if (G.won) G.wonSaved = true;
  try { localStorage.setItem(BEST_KEY, JSON.stringify(n)); } catch (e) { /* private mode */ }
  showBest();
}
function showBest() {
  const b = loadBest();
  $('#best').innerHTML = b.round ? `Your best: round <b>${b.round}</b> · <b>${b.kills}</b> guardians broken${b.won ? ` · Shaman broken <b>${b.won}×</b>` : ''}` : '';
}

// ---------------------------------------------------------------- HUD
let hornWas = '';
function updateHud(dt) {
  $('#pts').textContent = G.points;
  const s = P.slots[P.cur];
  if (s) {
    const w = weaponStats(s);
    $('#wname').textContent = w.name + (s.mod ? ` · ${GODS[s.mod].tag}` : ''); $('#wname').classList.toggle('pap', !!s.pap); $('#wname').classList.toggle('mod', !!s.mod); $('#wname').style.color = s.mod ? GODS[s.mod].color : '';
    $('#mag').textContent = s.mag; $('#res').textContent = s.res;
    $('#ammo').classList.toggle('low', s.mag <= Math.ceil(w.mag / 4));
    $('#slots').textContent = P.slots.length < 2 ? '' : P.slots.map((x, i) => (i === P.cur ? '▸ ' : '  ') + weaponStats(x).name).join('   ');
  }
  const spread = (s ? weaponStats(s).spread : 0.01) * 600 * (1 - P.aim * 0.7) + (P.vel.lengthSq() > 4 ? 5 : 0) + P.kick * 8;
  $('#cross').style.setProperty('--sp', (4 + spread).toFixed(1) + 'px');
  $('#cross').style.opacity = P.aim > 0.6 ? 0.35 : 1;
  { // blood at the edges that thickens as you get hurt, flares on each hit and pulses when you're close to dying
    const lost = clamp((P.maxHp - P.hp) / (P.maxHp * 0.75), 0, 1), hit = clamp(1 - P.hurtT / 0.35, 0, 1);
    const pulse = P.hp < P.maxHp * 0.4 ? 0.12 * (0.5 + 0.5 * Math.sin(G.time * 7.5)) : 0;
    $('#vignette').style.opacity = clamp(lost * 0.85 + hit * 0.35 + pulse, 0.004, 1); // (never quite gone: laying it over the picture afresh made the browser miss 5 frames at your first wound)
  }
  $('#grab').style.opacity = P.grabT > 0 ? 1 : 0;
  { // a red arc on the side each blow came from, turning with your head
    const els = $('#hits').children, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
    for (let i = 0; i < 3; i++) {
      const h = hitFrom[i]; if (!h) { if (els[i].on) { els[i].on = false; els[i].style.opacity = 0; } continue; }
      h.t -= dt; const dx = h.x - P.pos.x, dz = h.z - P.pos.z;
      els[i].on = true; els[i].style.opacity = clamp(h.t / 0.6, 0, 1); els[i].style.transform = `rotate(${Math.atan2(dx * cs - dz * sn, -dx * sn - dz * cs)}rad)`;
    }
    while (hitFrom.length && hitFrom.at(-1).t <= 0) hitFrom.pop();
    if (medalT > 0) { medalT -= dt; $('#medal').style.opacity = clamp(medalT / 0.4, 0, 1); }
    const k = Math.round(100 * Math.min(1, (G.hornN || 0) / HORN.need())), key = pad.on ? pad.label('LB') : 'Q';
    if (k + key !== hornWas) { hornWas = k + key; const el = $('#horn'); el.style.setProperty('--k', k); el.classList.toggle('ready', k >= 100); el.lastElementChild.textContent = key; touch.hornReady(k >= 100); }
  }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('#hitmark').style.opacity = 0; }
  flashV = Math.max(0, flashV - dt * 2.5); $('#flash').style.opacity = flashV;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('#banner').classList.remove('show'); }
  let changed = false;
  for (const k of Object.keys(G.powers)) { const before = G.powers[k]; G.powers[k] = Math.max(0, before - dt); if ((before > 5) !== (G.powers[k] > 5) || (before > 0) !== (G.powers[k] > 0)) changed = true; }
  if (changed) renderPowers();
}

// ---------------------------------------------------------------- flow of the game
function resetGame() {
  for (const z of zombies) { scene.remove(z.root); unsnare(z); }
  zombies.length = 0;
  for (const p of projectiles) scene.remove(p.m); projectiles.length = 0;
  for (const d of drops) { scene.remove(d.s); scene.remove(d.pl); } drops.length = 0;
  for (const d of M.doors) { d.open = false; d.t = 0; d.mesh.visible = true; d.mesh.position.y = d.y0; M.doorOpen[d.id] = false; }
  for (const t of M.traps) restTrap(t);
  G.trapHint = false;
  M.zoneOpen = M.zoneOpen0.slice();
  for (const w of M.windows) { w.n = w.max; w.user = null; w.blocks.forEach((b, k) => { b.visible = true; b.position.copy(w.home[k]); b.rotation.x = 0; }); }
  Object.assign(G, { round: 0, points: 500, kills: 0, heads: 0, toSpawn: 0, spawnT: 0, breakT: tips.first ? 14 : 4, bossRetried: false, bossSave: null, hornN: 0, hornUses: 0, multi: 0, multiT: -9, powers: {}, boxUses: 0, dogRound: false, nextDog: 5 + Math.floor(Math.random() * 2), firstDog: Infinity, breathBuys: 0 });
  Object.assign(P, { hp: 100, maxHp: 100, hurtT: 9, slots: [], cur: 0, melee: 'macana', fireT: 0, reloadT: 0, meleeT: 0, swapT: 0, aim: 0, pitch: 0, yaw: M.start.yaw, perks: [], drinkT: 0, hornT: 0, diving: false, slideT: 0, grabT: 0, grabber: null, invT: 0 });
  hitFrom.length = 0; hornAge = 9;
  renderPerks();
  if (bossFall && !bossFall.burst) scene.remove(bossFall.z.root);
  resetQuest(); resetChallenges();
  Object.assign(G, { won: false, wonSaved: false, tanksLeft: 0, questText: null });
  for (const b of M.bowls) b.pl && (b.pl.intensity = b.base);
  P.pos.set(M.start.x, 0, M.start.z); P.vel.set(0, 0, 0); P.lastGood = null;
  if (box.show) closeBox();
  Object.assign(box, { state: 'idle', uses: 0, moveAt: 4 + Math.floor(Math.random() * 4), leave: false });
  box.llama.visible = false; box.g.position.y = 0; placeBox(0);
  G.seenBox = false; G.seenLanzon = false;
  lanzon.busy = 0;
  giveWeapon('sling'); bannerT = 0; // the first room's challenge is announced instead
  flowDirty = true;
  renderPowers();
  drawQuipu(); // the first round starts when breakT runs out
}
function gameOver() {
  G.state = 'over';
  saveBest();
  const again = canRetry();
  if (again) $('#overBoss').innerHTML = `The Shaman had <b>${Math.max(1, Math.round(G.boss.hp / G.boss.maxHp * 100))}%</b> of its strength left. You get one more try, with your weapons, your blessings and full pouches.`;
  for (const id of ['#overBoss', '#btnBoss']) $(id).classList.toggle('hidden', !again);
  $('#btnAgain').textContent = again ? 'START OVER' : 'TRY AGAIN'; $('#btnAgain').classList.toggle('big', !again);
  document.exitPointerLock?.();
  sfx.horn(true);
  $('#hud').classList.add('hidden');
  $('#over').classList.remove('hidden');
  $('#overSub').textContent = M.story.overSub(G.round - 1);
  $('#overStats').innerHTML = [['Round reached', G.round], ['Rooms cleared', `${chCleared()} / ${ROOM_IDS.length}`], ['Guardians broken', G.kills], ['Headshots', G.heads], ['Spondylus left', G.points]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
}

let last = performance.now();
// A fixed pool of real point lights, so the shaders never change. They go to the lamps and fires that can reach what you
// see: those of the room you are in first, then the rooms joined to it by an open shutter. (They used to go to the nearest
// ones, walls or not, which left corners black while lamps in the next room were burning.) Each fades in and out.
const POOL = SOFTWARE ? 4 : PHONE ? 7 : WEAK ? 8 : 12, pool = [], cand = [], litNow = new Set(), roomSteps = {};
const slots = Array.from({ length: POOL }, () => ({ v: null, k: 0 }));
let lightSnap = true;
function lightRoom(x, z) { for (const r in M.rects) { const [x0, z0, x1, z1] = M.rects[r]; if (x > x0 - 0.6 && x < x1 + 0.6 && z > z0 - 0.6 && z < z1 + 0.6) return +r; } return 0; }
function updateLightPool(dt) {
  if (!M) return;
  const cp = camera.position; cand.length = 0;
  for (const r in M.rects) roomSteps[r] = 99;
  const c = M.cell(cp.x, cp.z), here = c >= 10 ? M.doors.find((d) => d.id === c)?.sides : c >= 1 && c <= 9 ? [c] : null;
  if (here) {
    const q = [...here]; for (const r of q) roomSteps[r] = 0;
    for (const r of q) for (const d of M.doors) if ((d.open || d.mesh.position.y > d.y0 + 0.02) && d.sides.includes(r)) { const o = d.sides[0] === r ? d.sides[1] : d.sides[0]; if (roomSteps[o] === 99) { roomSteps[o] = roomSteps[r] + 1; q.push(o); } }
  } else for (const r in roomSteps) roomSteps[r] = 0;
  const add = (l, r) => { if (l.intensity < 0.01) return; const s = r ? roomSteps[r] : 0; if (s < 4) cand.push([l.position.distanceTo(cp) + s * 7 - Math.min(4, l.intensity * 0.25), l]); };
  for (const l of M.lights) add(l, l.room ??= lightRoom(l.position.x, l.position.z));
  for (const d of drops) add(d.pl, 0);
  cand.sort((a, b) => a[0] - b[0]);
  litNow.clear(); for (let k = 0; k < Math.min(POOL, cand.length); k++) litNow.add(cand[k][1]);
  for (const s of slots) { if (s.v && litNow.has(s.v)) { s.k = Math.min(1, s.k + dt * 3); litNow.delete(s.v); } else if (s.v) { s.k -= dt * 3; if (s.k <= 0 || lightSnap) { s.v = null; s.k = 0; } } }
  for (const v of litNow) { const s = slots.find((o) => !o.v); if (!s) break; s.v = v; s.k = lightSnap ? 1 : 0.02; }
  lightSnap = false;
  for (let k = 0; k < POOL; k++) {
    const p = pool[k], { v, k: f } = slots[k];
    if (!v) { p.intensity = 0; continue; }
    p.position.copy(v.position); p.color.copy(v.color); p.distance = v.distance; p.decay = v.decay; p.intensity = v.intensity * f * f * (3 - 2 * f);
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  watchPerf(now);
  pad.tick(dt); touch.hide = pad.on;
  if (!touch.tick(dt) && G.state === 'play') {
    G.time += dt;
    const moving = updatePlayer(dt);
    updateFlow();
    // rounds
    if (G.boss) { /* the Shaman holds the rotunda: the round waits */ }
    else if (G.breakT > 0) { G.breakT -= dt; if (G.breakT <= 0) startRound(); }
    else {
      G.spawnT -= dt;
      if (G.spawnT <= 0) { trySpawn(); G.spawnT = Math.max(0.4, (2.0 - G.round * 0.12) * (1 - heat() * 0.5)); }
      if (G.tanksLeft > 0) {
        G.tankT -= dt;
        if (G.tankT <= 0) {
          const at = dogSpot(10, 22, 1);
          if (at) { makeZombie('tank', { pos: at }); G.tanksLeft--; G.tankT = rand(12, 25); banner('THE EFFIGY WAKES', 'something heavy is coming'); }
          else G.tankT = 1;
        }
      }
      if (G.toSpawn <= 0 && !G.tanksLeft && !zombies.some((z) => z.alive)) endRound();
    }
    updateQuest(dt);
    updateChallenge(dt);
    updateZombies(dt);
    updateProjectiles(dt);
    updateBlocks(dt);
    updateDoors(dt);
    updateTraps(dt);
    updateHorn(dt);
    updateBox(dt);
    updateLanzon(dt);
    updateFog(dt);
    M.update(dt);
    for (const sh of M.shrines) { sh.glow.material.opacity = 0.55 + 0.25 * Math.sin(G.time * 2.3 + sh.pos.x) + (P.perks.includes(sh.perk) ? -0.3 : 0); }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.t -= dt;
      d.s.position.y = 1.0 + Math.sin(G.time * 3) * 0.12; d.pl.position.y = d.s.position.y;
      d.s.material.rotation = Math.sin(G.time * 2) * 0.2;
      d.s.visible = d.t > 6 || Math.sin(G.time * (d.t > 3 ? 10 : 20)) > 0;
      if (Math.hypot(P.pos.x - d.s.position.x, P.pos.z - d.s.position.z) < 1.1) { drops.splice(i, 1); grabDrop(d); continue; }
      if (d.t <= 0) { scene.remove(d.s); scene.remove(d.pl); drops.splice(i, 1); }
    }
    interactions(dt);
    updateViewmodel(dt, moving);
    updateHud(dt);
    if (ac) { fluteT -= dt; if (fluteT < 0) { fluteT = rand(25, 50); flute(); } }
  }
  tips.tick(dt, G.state === 'play' && !touch.blocked);
  updateFx(dt);
  updateAtmos(dt);
  updateLightPool(dt);
  cullRooms(); updateFeet();
  { // The moon's shadows are redrawn only when something standing in the moonlight can have moved (every other frame on a
    // computer that can't keep up); otherwise the last ones still hold. A newly seen room always gets its own at once.
    let rooms = 0; for (const r of seenRooms) rooms |= 1 << r;
    let doorY = 0; for (const d of M.doors) doorY += d.mesh.position.y;
    const slow = prScale < startScale() || prStuck, moved = fx.chunks.length > 0 || doorY !== shadowDoors || box.state !== 'idle' || G.boss || zombies.some((z) => z.casting && z.root.visible);
    renderer.shadowMap.autoUpdate = rooms !== shadowRooms || (moved && (!slow || (shadowTick = !shadowTick))) || ++shadowAge > 20;
    if (renderer.shadowMap.autoUpdate) shadowAge = 0;
    shadowRooms = rooms; shadowDoors = doorY;
  }
  grade.uniforms.time.value = now / 1000;
  grade.uniforms.hurt.value = G.state === 'play' ? clamp(1 - P.hp / P.maxHp, 0, 1) * 0.9 : 0;
  renderer.clear();
  if (quality === 'high') post.render(); else renderer.render(scene, camera);
  if (G.state === 'play') { renderer.clearDepth(); renderer.shadowMap.needsUpdate = true; renderer.render(vmScene, vmCam); }
}

// ---------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && G.state === 'pause') { resume(); return; }
  if (e.code === 'Escape' && G.state === 'play') { pause(); return; }
  keys.add(e.code);
  if (G.state !== 'play') return;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV' || e.code === 'KeyF') melee();
  if (e.code === 'KeyQ') blowHorn();
  if (e.code === 'Digit1' || e.code === 'Digit2') swapTo(e.code === 'Digit1' ? 0 : 1);
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyT') tips.skip();
  if (e.code === 'Space') P.jumpBuf = 0.15;
  if (e.code === 'KeyP') pause();
  if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyE') keys.eUsed = false; });
function swapTo(i) { if (i === P.cur || !P.slots[i] || P.meleeT > 0) return; P.cur = i; P.reloadT = 0; P.swapT = 0.4; buildViewmodel(); }
addEventListener('wheel', (e) => { if (G.state === 'play' && P.slots.length > 1) swapTo((P.cur + 1) % P.slots.length); });
// Pointer lock isn't allowed everywhere (embedded previews refuse it). Without it, moving the mouse still
// turns the view, a screen edge keeps turning it for about a second after the mouse last moved, and clicks fire.
// Browsers also refuse the lock now and then where it normally works (Chrome does if you click back in within about
// a second of pressing Esc or switching windows). That must never switch on the edge-turning fallback for good, or the
// free cursor resting at a screen edge spins the view in circles: once the lock has worked, a refusal just pauses and
// the next click asks again. Only a page that has never got the lock (an embedded preview) uses the fallback.
const touch = createTouch({ G, P, keys, mouse, reload: startReload, club: melee, horn: blowHorn, jump: () => { P.jumpBuf = 0.15; }, swap: () => { if (P.slots.length > 1) swapTo((P.cur + 1) % P.slots.length); }, pause: () => pause() });
const pad = createPad({ G, P, keys, mouse, touch, reload: startReload, club: melee, horn: blowHorn, jump: () => { P.jumpBuf = 0.15; }, swap: () => { if (P.slots.length > 1) swapTo((P.cur + 1) % P.slots.length); }, skip: () => tips.skip(), pause: () => pause(), resume: () => resume(),
  wake: () => { if (ac && ac.state !== 'running') ac.resume(); }, lost: () => { $('#pauseQuest').innerHTML = '<b>The controller disconnected.</b> Turn it back on and press any button, or carry on with ' + (PHONE ? 'your thumbs' : 'the keyboard and mouse') + '.<br>' + $('#pauseQuest').innerHTML; } });
const tips = createTips({ G, P, zombies, drops, touch, pad, hornReady, map: () => M, box: () => box, banner: () => bannerT > 0 });
// another app, a call or a locked screen: hold the game and its sound
document.addEventListener('visibilitychange', () => { if (document.hidden && touch.on) { pause(); ac?.suspend?.(); } else if (!document.hidden && ac && ac.state !== 'running') ac.resume(); });
// a phone short of memory can drop the graphics: say so instead of leaving a black screen
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); pause(); G.state = 'lost';
  $('#pause').classList.add('hidden'); $('#loading').classList.remove('hidden');
  $('#loadText').innerHTML = 'Your device ran low on memory and dropped the graphics.<br><br><button class="big">RELOAD</button>';
  $('#loadText button').onclick = () => location.reload();
});
let lockOK = true, lockWorked = false, edgeX = 0, edgeY = 0, edgeT = 0;
function lockRefused() {
  if (lockWorked) pause(); else lockOK = false;
}
function requestLock() {
  if (touch.on) { touch.enter(); return; } // fingers don't need the mouse locked
  if (pad.on) return; // nor does a controller
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(lockRefused); } catch (e) { lockRefused(); }
}
document.addEventListener('pointerlockerror', lockRefused);
// the fallback never turns while the cursor is outside the window or the window is in the background
document.addEventListener('mouseleave', () => { edgeX = edgeY = 0; });
addEventListener('blur', () => { edgeX = edgeY = 0; if (!lockOK || pad.on) pause(); });
canvas.addEventListener('mousedown', (e) => {
  if (G.state !== 'play') return;
  if (document.pointerLockElement !== canvas) { requestLock(); if (lockOK) return; } // in the fallback the click asks again, and still fires
  if (e.button === 0) { mouse.left = true; mouse.fired = false; }
  if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (G.state !== 'play' || touch.on || pad.on) return;
  const locked = document.pointerLockElement === canvas;
  if (!locked && lockOK) return;
  if (!locked) { // fallback: edges keep turning
    edgeT = 1;
    const ex = e.clientX / innerWidth, ey = e.clientY / innerHeight;
    edgeX = ex < 0.08 ? -(0.08 - ex) / 0.08 : ex > 0.92 ? (ex - 0.92) / 0.08 : 0;
    edgeY = ey < 0.06 ? -(0.06 - ey) / 0.06 : ey > 0.94 ? (ey - 0.94) / 0.06 : 0;
  }
  const k = 0.0022 * P.sens * (1 - P.aim * 0.4);
  P.yaw -= e.movementX * k; P.pitch -= e.movementY * k;
  P.lookDX = (P.lookDX || 0) + e.movementX; P.lookDY = (P.lookDY || 0) - e.movementY;
  P.pitch = clamp(P.pitch, -1.5, 1.5);
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { lockWorked = true; lockOK = true; edgeX = edgeY = 0; return; }
  if (G.state === 'play') pause();
});
function pause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; mouse.left = mouse.right = false; keys.clear(); $('#pause').classList.remove('hidden'); document.exitPointerLock?.();
  const c = G.ch[G.room], rm = M.rooms[G.room];
  $('#pauseQuest').innerHTML = (G.quest === 2 ? '' : `<b>${rm.name}</b>: ${c.done ? 'challenge beaten, its shutters are unlocked.' : `${rm.text} (${chCount(G.room)}) to unlock its shutters.`}<br>`) + (G.won ? M.story.pauseWon
    : G.quest === 1 ? M.story.pauseCall
    : M.zoneOpen[M.questZone] ? M.story.pauseLight(M.bowls.filter((b) => b.lit).length)
    : M.story.pauseStart);
}
function resume() { audioInit(); G.state = 'play'; $('#pause').classList.add('hidden'); requestLock(); last = performance.now(); }
let volume = 0.8;
function setGain() { if (master) master.gain.value = muted ? 0 : 0.62 * volume; }
function toggleMute() { muted = !muted; setGain(); $('#btnMute').textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON'); }
$('#vol').oninput = (e) => { volume = +e.target.value; audioInit(); setGain(); savePrefs(); };
// graphics: HIGH = full resolution and moon shadows; LOW = lighter for older machines
// Adaptive sharpness: if a computer can't keep up (under ~52 fps for 2 s of play) the game renders fewer pixels, sized to
// what it measured, down to about half; with headroom it climbs back, but never to a size that was already too slow.
// Every step down is checked: if the next 2 s aren't clearly faster, the frame rate is capped by something else
// (a 30 Hz screen, a throttled browser, the CPU) and fewer pixels would only blur the game, so the step is undone.
// A computer still crawling after that gets LOW graphics by itself, once, unless the player picked the graphics.
let prScale = 1, prCeil = 1, perfT = 0, perfN = 0, perfLast = 0, prTry = null, prStuck = false, crawl = 0, picked = false;
const PR_MIN = SOFTWARE ? 0.42 : 0.55;
// The extra lighting passes go first when a computer can't keep up (2 all, 1 no reflections, 0 none): that costs far less
// to the eye than a blurrier picture. They come back only if dropping them didn't help either.
const FX_START = WEAK ? 0 : 2;
function setFx(k) { post.level = k; const flat = quality !== 'high' || k === 0; for (const b of M?.beams || []) b.visible = flat; }
const basePR = () => quality === 'high' ? Math.min(devicePixelRatio, 1.5) : PHONE ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 0.75);
// a 4K screen asks for four times the pixels of a normal one: start at a size most graphics cards manage and climb from there
const startScale = () => Math.max(PR_MIN, Math.min(1, Math.sqrt((WEAK && !PHONE ? 1.3e6 : 3.7e6) / (innerWidth * innerHeight * basePR() ** 2))));
function setScale(s) { prScale = s; renderer.setPixelRatio(basePR() * prScale); resize(); }
function watchPerf(now) {
  const gap = (now - perfLast) / 1000; perfLast = now;
  if (G.state !== 'play' || document.hidden || gap > 0.5) { perfT = perfN = 0; return; } // paused, hidden, or a hitch: don't judge
  perfT += gap; perfN++;
  if (perfT < 2) return;
  const f = perfN / perfT; perfT = perfN = 0;
  if (prTry) { // did the last step down help?
    const t = prTry; prTry = null;
    if (f < t.f * 1.1) { prCeil = Math.max(prCeil, t.s); prStuck = true; setFx(FX_START); setScale(t.s); return; } // no: undo it, stop trying
  }
  if (f < 52 && quality === 'high' && post.level > 0 && !prStuck) { setFx(f < 42 ? 0 : post.level - 1); return; }
  if (f < 52 && prScale > PR_MIN && !prStuck) {
    prTry = { s: prScale, f }; prCeil = Math.min(prCeil, prScale - 0.01);
    setScale(Math.max(PR_MIN, +Math.min(prScale - 0.1, prScale * Math.sqrt(f / 60)).toFixed(2))); return;
  }
  if (f > 57 && prScale < prCeil) setScale(Math.min(prCeil, +(prScale + 0.1).toFixed(2)));
  crawl = f < 27 ? crawl + 1 : 0;
  if (crawl >= 2 && quality === 'high' && !picked) { quality = 'low'; applyQuality(); banner('SMOOTHER GRAPHICS', 'set to LOW for this computer · change it in the pause menu'); }
}
function applyQuality() {
  setFx(FX_START); prCeil = 1; prScale = startScale(); prTry = null; prStuck = false; crawl = 0; // a new setting starts sharp and finds its own level again
  renderer.setPixelRatio(basePR() * prScale);
  renderer.shadowMap.enabled = quality === 'high';
  if (M?.moonLow) M.moonLow.light.intensity = quality === 'high' ? M.moonLow.high : M.moonLow.low;
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  resize();
  $('#btnQuality').textContent = 'GRAPHICS: ' + quality.toUpperCase();
}
$('#btnQuality').onclick = () => { picked = true; quality = quality === 'high' ? 'low' : 'high'; applyQuality(); savePrefs(); };
function savePrefs() { try { localStorage.setItem('huacaZombiesPrefs', JSON.stringify({ sens: P.sens, volume, invert: pad.invert, ...(picked ? { quality, picked } : {}) })); } catch (e) { /* ignore */ } }
function setInvert(v) { pad.invert = v; $('#btnInvert').textContent = 'CONTROLLER LOOK: ' + (v ? 'INVERTED' : 'NORMAL'); }
$('#btnInvert').onclick = () => { setInvert(!pad.invert); savePrefs(); };
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('huacaZombiesPrefs') || '{}');
    if (p.sens) { P.sens = p.sens; $('#sens').value = p.sens; }
    setInvert(!!p.invert);
    if (p.volume != null) { volume = p.volume; $('#vol').value = p.volume; }
    if (p.quality) { quality = p.quality; picked = !!p.picked || p.quality === 'low'; } // older saves noted HIGH even when nobody chose it
  } catch (e) { /* ignore */ }
}
$('#btnStay').onclick = () => { $('#win').classList.add('hidden'); G.state = 'play'; requestLock(); last = performance.now(); banner(`ROUND ${G.round}`, 'the rounds go on'); };
$('#btnLeave').onclick = () => { $('#win').classList.add('hidden'); $('#hud').classList.add('hidden'); $('#title').classList.remove('hidden'); G.state = 'title'; showBest(); };
$('#btnResume').onclick = resume;
$('#btnRestart').onclick = () => { $('#pause').classList.add('hidden'); resetGame(); G.state = 'play'; requestLock(); };
$('#btnMute').onclick = toggleMute;
$('#sens').oninput = (e) => { P.sens = +e.target.value; savePrefs(); };
$('#btnAgain').onclick = () => { $('#over').classList.add('hidden'); $('#hud').classList.remove('hidden'); resetGame(); G.state = 'play'; requestLock(); };
$('#btnBoss').onclick = () => { $('#over').classList.add('hidden'); $('#hud').classList.remove('hidden'); retryBoss(); G.state = 'play'; requestLock(); last = performance.now(); };
$('#btnPlay').onclick = () => {
  audioInit();
  requestLock(); // now, while the click still counts as one
  const begin = () => { $('#loading').classList.add('hidden'); $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden'); resetGame(); lightSnap = true; G.state = 'play'; last = performance.now(); };
  if (!warm?.left) { begin(); return; }
  // clicked before the galleries were ready: finish that first, so the first round doesn't stutter
  G.state = 'opening'; $('#loadText').textContent = 'Opening the galleries…'; $('#loading').classList.remove('hidden');
  warm.finish((k) => { $('#loadText').textContent = `Opening the galleries… ${Math.round(k * 100)}%`; }).then(begin);
};

// ---------------------------------------------------------------- warm-up on the title screen
// The first guardian of each kind used to cost 20-50 ms (cutting its scan into pieces) and the first draw of a new
// weapon compiled shaders mid-fight: both showed as a hitch. While the title screen is up, cut every guardian once,
// send its textures to the GPU, build every weapon's viewmodel once, and compile all their shaders.
function warmUp() {
  const types = Object.keys(FIGS).filter((t) => A.models[t]);
  const holder = new THREE.Group(); holder.position.set(0, -200, 0); scene.add(holder);
  const world = () => quality === 'high' ? post.target : null; // where the world is drawn: it decides which shaders it needs
  const into = (rt, draw) => { const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); try { draw(); } catch (e) { console.warn('warm-up', e); } renderer.setRenderTarget(prev); };
  into(world(), () => renderer.compile(scene, camera)); // the whole map now, at load: its first look round would otherwise compile mid-play
  const inHands = () => { renderer.shadowMap.needsUpdate = true; renderer.render(vmScene, vmCam); }; // with the shadows the hands cast, as in play
  const eye = new THREE.PerspectiveCamera(60, 1.6, 0.05, 30);
  const steps = [];
  // every weapon in the hands once (plain and Lanzón-blessed), then back to what was held
  for (const [id, w] of Object.entries(WEAPONS)) if (w.mag) steps.push(() => {
    const saved = { slots: P.slots, cur: P.cur };
    for (const pap of [false, true]) {
      P.slots = [{ id, pap, mag: w.mag, res: w.res }]; P.cur = 0; buildViewmodel();
      vm?.root.traverse((o) => { o.visible = true; o.userData.fc = o.frustumCulled; o.frustumCulled = false; }); // parts shown only mid-shot too
      into(null, inHands); // really drawn: a shader only finishes compiling at its first use
      vm?.root.traverse((o) => { o.frustumCulled = o.userData.fc; });
    }
    P.slots = saved.slots; P.cur = saved.cur; buildViewmodel();
  });
  // the stone, spear, dart, arrow or bolas each one lets fly, out in the room's light
  steps.push(() => {
    const made = [];
    for (const w of Object.values(WEAPONS)) for (const pap of [false, true]) { try { const m = projObj({ ...w, ...(pap ? w.pap : {}) }, pap); m.position.set(0, 0, 0); m.traverse((o) => { o.frustumCulled = false; }); holder.add(m); made.push(m); } catch (e) { console.warn('warm-up', w.name, e); } }
    for (const id in WEAPONS) { const m = weaponModel(id, false); m.traverse((o) => { o.frustumCulled = false; }); holder.add(m); made.push(m); } // as the Shell Lord holds them out
    for (const id in POWERS) made.push(holder.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: (medTex[id] ||= medallion(POWERS[id].img)), transparent: true, depthWrite: false, fog: false }))).children.at(-1));
    made.push(glowSprite('#ffd27a', 0.5)); holder.add(made.at(-1));
    eye.position.set(0, -199, 3); into(world(), () => renderer.render(scene, eye));
    for (const m of made) { m.traverse((o) => { o.frustumCulled = true; }); m.removeFromParent(); }
  });
  // the hands fitted round each shrine's vessel, so the first drink never stalls
  hornSh = { perk: '_horn', held: WM.conchMesh(), size: 0.27 };
  for (const sh of [...M.shrines, hornSh]) if (sh.held) steps.push(() => {
    const h = heldVessel(sh), was = h.parent, on = []; h.traverse((o) => { if (o.frustumCulled) { on.push(o); o.frustumCulled = false; } }); vmScene.add(h);
    into(null, inHands);
    const l = new THREE.PointLight('#fff', 0.1); vmScene.add(l); into(null, inHands); l.removeFromParent(); // and while a glowing weapon lights the hands
    if (sh !== hornSh) icon(PERKS[sh.perk].img); for (const o of on) o.frustumCulled = true; if (was) was.add(h); else h.removeFromParent();
  });
  for (const t of types) steps.push(() => {
    let src = null; A.models[t].traverse((o) => { if (o.isMesh && !src) src = o; });
    if (src) {
      const st = new Statue(t, src, 0.01);
      st.root.traverse((o) => { if (o.isMesh) { for (const c of LOD_CELLS) if (c && !FIGS[t].boss) lighter(o.geometry, c); o.castShadow = !o.userData.noShadow; o.frustumCulled = false; } });
      holder.add(st.root); eye.position.set(0, -199, 3);
      into(world(), () => renderer.render(scene, eye)); holder.remove(st.root);
    }
    sampleColor(t); // reads the texture back from the GPU: slow the first time
  });
  // the chips, dust and ground shadows of the first guardian
  steps.push(() => {
    holder.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, opacity: 0.55, depthWrite: false })), new THREE.Mesh(markGeo, markMat));
    for (const o of [...shardLots, feet]) { o.setMatrixAt(0, _fm.makeTranslation(0, -200, 0)); o.instanceMatrix.needsUpdate = true; o.count = 1; }
    buildBossFx(); slamRing.position.set(0, -200, 0); mouthGlow.position.set(0, -199, 0); slamRing.visible = mouthGlow.visible = true; // and the Shaman's warnings
    into(world(), () => renderer.render(scene, eye));
    slamRing.visible = mouthGlow.visible = false;
    for (const o of [...shardLots, feet]) o.count = 0;
    scene.remove(holder);
  });
  // rooms you can't see aren't drawn, so their scans and photos would only reach the graphics card when a shutter first
  // opens, as a hitch. Draw each one once now, out of sight. (Phones skip this: they keep the memory free instead.)
  const cam = new THREE.PerspectiveCamera(110, 1.6, 0.05, 60);
  if (!PHONE) for (const r of Object.keys(roomGroups || {})) for (let q = 0; q < 4; q++) steps.push(() => {
    const [x0, z0, x1, z1] = M.rects[r], was = roomGroups[r].visible;
    cam.position.set((x0 + x1) / 2, 1.7, (z0 + z1) / 2); cam.rotation.set(0, q * Math.PI / 2, 0); roomGroups[r].visible = true;
    into(world(), () => renderer.render(scene, cam)); roomGroups[r].visible = was;
  });
  const total = steps.length, one = () => { const f = steps.shift(); if (f) try { f(); } catch (e) { console.warn('warm-up', e); } return steps.length; };
  warm = {
    get left() { return steps.length; },
    async finish(show) { while (steps.length) { const t = performance.now(); while (steps.length && performance.now() - t < 60) one(); show(1 - steps.length / total); await new Promise((r) => setTimeout(r, 0)); } },
  };
  { // the browser prepares its own effects (glowing letters, the banner's fade) the first time each is shown: show them now, far too faint to see
    const hud = $('#hud'), b = $('#banner'), pr = $('#prompt'), was = [b.innerHTML, pr.innerHTML];
    hud.classList.add('warm'); hud.classList.remove('hidden'); b.innerHTML = 'ROUND 1<small>the collection wakes</small>'; b.classList.add('show'); pr.innerHTML = 'Press <b>E</b>'; pr.style.display = 'block';
    $('#medal').textContent = '3 at once'; floatPts('+10'); floatPts('-10', true);
    // first all of it as one faint picture, then the hit mark, the red edges and the blow arcs each fading alone, as they do in a fight
    setTimeout(() => { hud.classList.replace('warm', 'warm2'); $('#hitmark').classList.add('head'); floatPts('+10'); }, 450);
    setTimeout(() => { hud.classList.remove('warm', 'warm2'); $('#hitmark').classList.remove('head'); b.classList.remove('show'); [b.innerHTML, pr.innerHTML] = was; pr.style.display = 'none'; if (G.state === 'title' || G.state === 'loading') hud.classList.add('hidden'); }, 900);
  }
  const idle = () => { if (steps.length && G.state === 'title') { one(); setTimeout(idle, 40); } };
  setTimeout(idle, 300);
}
let warm = null;

// ---------------------------------------------------------------- the moon's shadow, fitted to the map
// The moon's shadow map is spread over exactly the ground you can walk on (seen along the moon's rays), so no texel
// is spent on mountains you never reach and every room, underground ones included, sits inside it. Outside a
// shadow map the moon lights everything, which would light the underground galleries through their roofs.
function fitMoonShadow() {
  let moon = null;
  scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow && !moon) moon = o; });
  if (!moon) return;
  moon.updateMatrixWorld(); moon.target.updateMatrixWorld();
  const cam = moon.shadow.camera;
  cam.position.setFromMatrixPosition(moon.matrixWorld);
  cam.lookAt(new V3().setFromMatrixPosition(moon.target.matrixWorld));
  cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse, v = new V3();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, d1 = 0, n = 0;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL;
    if (!M.walkable(x, z)) continue;
    n++;
    for (const y of [0, 3.2]) {
      v.set(x, y, z).applyMatrix4(inv);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); d1 = Math.max(d1, -v.z);
    }
  }
  if (!n) return;
  const pad = 2.5;
  Object.assign(cam, { left: x0 - pad, right: x1 + pad, bottom: y0 - pad, top: y1 + pad, near: 1, far: d1 + 12 });
  cam.updateProjectionMatrix();
  // keep the texels about 2.5 cm wide or finer
  const size = WEAK ? 2048 : Math.min(4096, Math.max(2048, 2 ** Math.ceil(Math.log2(Math.max(x1 - x0, y1 - y0) / 0.025))));
  if (moon.shadow.mapSize.x !== size) { moon.shadow.mapSize.set(size, size); moon.shadow.map?.dispose(); moon.shadow.map = null; }
}

// ---------------------------------------------------------------- static batching
// The maps are built from thousands of separate walls, beams, plinths and frames: drawn one by one that was
// ~2,200 draw calls a frame (plus ~1,450 more for the shadows), which is what made slower computers lag.
// Pieces that never move or change are merged here, one mesh per material per 20 m square, so they look
// exactly the same but cost a few hundred calls. Anything the game can touch later is left alone: whatever
// the map object M points to (doors, barricades, racks, shrines, braziers...), anything see-through or drawn
// in a set order (glass, flames, sky), multi-material pieces, and pieces with children.
function staticCandidates() {
  const keep = new Set(), seen = new Set();
  const mark = (v, d) => {
    if (!v || typeof v !== 'object' || seen.has(v) || d > 5 || v === scene) return;
    seen.add(v);
    if (v.isObject3D) { v.traverse((o) => keep.add(o)); return; }
    if (v.isMaterial || v.isTexture || v.isBufferGeometry || ArrayBuffer.isView(v) || v instanceof Map) return;
    if (Array.isArray(v)) { for (const x of v) mark(x, d + 1); return; }
    for (const k in v) mark(v[k], d + 1);
  };
  mark(M, 0);
  const ok = (m) => m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
  return scene.children.filter((o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !keep.has(o) && o.visible && !o.children.length
    && o.renderOrder === 0 && !Array.isArray(o.material) && ok(o.material) && !o.material.transparent
    && o.material.fog !== false && !o.geometry.morphAttributes?.position && o.geometry.attributes.position);
}
// Only the rooms you can see are drawn: the one you're in, and any other whose open shutter is in view (and rooms seen
// through that one, and so on). Everything standing wholly inside one room goes into that room's group, switched on and off
// as a whole; passages, shutters and anything that moves between rooms stay out and are always drawn.
const _bx = new THREE.Box3();
function roomOf(o) {
  o.updateMatrixWorld(true); _bx.setFromObject(o);
  if (_bx.isEmpty()) return 0;
  const fits = (pad) => Object.keys(M.rects).filter((r) => { const [x0, z0, x1, z1] = M.rects[r]; return _bx.min.x > x0 - pad && _bx.max.x < x1 + pad && _bx.min.z > z0 - pad && _bx.max.z < z1 + pad; });
  const near = fits(0.9), wide = near.length ? near : fits(4.2); // 4.2: the storerooms behind the barricades
  return wide.length === 1 ? +wide[0] : 0;
}
let roomGroups = null;
function groupRooms() {
  const groups = {}; let n = 0;
  for (const o of [...scene.children]) {
    if (o === box.g || o.isLight) continue;
    let own = false; o.traverse((c) => { if (c.isLight || c.isInstancedMesh) own = true; }); // a light switched off would recompile every shader
    const r = own ? 0 : roomOf(o); if (!r) continue;
    if (!groups[r]) { groups[r] = new THREE.Group(); groups[r].name = 'room' + r; }
    groups[r].add(o); n++;
  }
  for (const g of Object.values(groups)) scene.add(g);
  roomGroups = groups;
  console.info(`rooms: ${n} pieces in ${Object.keys(groups).length} groups`);
}
// ---------------------------------------------------------------- lighter copies for guardians further away
// A scan has up to 40,000 triangles; a few metres off that is more triangles than pixels. Vertices that would land on
// the same spot of the screen are joined: one shared position per small cell (so nothing cracks open), with the photo
// coordinates kept apart where the texture has a seam. All the pieces of a figure use the same cells, so cuts still meet.
const lodVerts = new WeakMap(); // position attribute -> { cells: { map, geo } }
function joinVertices(geo, cells) {
  const pos = geo.attributes.position, uv = geo.attributes.uv, nor = geo.attributes.normal, n = pos.count;
  let all = lodVerts.get(pos); if (!all) lodVerts.set(pos, all = {});
  if (all[cells]) return all[cells];
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.max(x1 - x0, y1 - y0, z1 - z0) / cells, spots = new Map(), verts = new Map(), spotOf = new Uint32Array(n), vertOf = new Uint32Array(n);
  const P = [], V = [];
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = Math.floor((x - x0) / s) + 4096 * (Math.floor((y - y0) / s) + 4096 * Math.floor((z - z0) / s));
    let a = spots.get(key); if (a === undefined) { a = P.length; spots.set(key, a); P.push([0, 0, 0, 0]); }
    const p = P[a]; p[0] += x; p[1] += y; p[2] += z; p[3]++; spotOf[i] = a;
    const u = uv.getX(i), w = uv.getY(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    const k2 = a * 32768 + (Math.floor(u * 63) & 63) * 512 + (Math.floor(w * 63) & 63) * 8 + (nx > 0 ? 1 : 0) + (ny > 0 ? 2 : 0) + (nz > 0 ? 4 : 0);
    let b = verts.get(k2); if (b === undefined) { b = V.length; verts.set(k2, b); V.push([a, 0, 0, 0, 0, 0, 0]); }
    const v = V[b]; v[1] += u; v[2] += w; v[3] += nx; v[4] += ny; v[5] += nz; v[6]++; vertOf[i] = b;
  }
  const po = new Float32Array(V.length * 3), uo = new Float32Array(V.length * 2), no = new Float32Array(V.length * 3);
  V.forEach((v, b) => {
    const p = P[v[0]], l = Math.hypot(v[3], v[4], v[5]) || 1;
    po.set([p[0] / p[3], p[1] / p[3], p[2] / p[3]], b * 3); uo.set([v[1] / v[6], v[2] / v[6]], b * 2); no.set([v[3] / l, v[4] / l, v[5] / l], b * 3);
  });
  return all[cells] = { spotOf, vertOf, position: new THREE.BufferAttribute(po, 3), uv: new THREE.BufferAttribute(uo, 2), normal: new THREE.BufferAttribute(no, 3) };
}
const lodGeos = new WeakMap();
function lighter(geo, cells) {
  let all = lodGeos.get(geo); if (!all) lodGeos.set(geo, all = {});
  if (all[cells]) return all[cells];
  if (!geo.index || !geo.attributes.uv || !geo.attributes.normal || Object.keys(geo.attributes).length !== 3) return all[cells] = geo;
  const j = joinVertices(geo, cells), ix = geo.index, out = [];
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), p = j.spotOf[a], q = j.spotOf[b], r = j.spotOf[c];
    if (p !== q && q !== r && p !== r) out.push(j.vertOf[a], j.vertOf[b], j.vertOf[c]);
  }
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'uv', 'normal']) g.setAttribute(k, j[k]);
  g.setIndex(out);
  if (!geo.boundingSphere) geo.computeBoundingSphere(); g.boundingSphere = geo.boundingSphere.clone();
  if (geo.boundingBox) g.boundingBox = geo.boundingBox.clone();
  return all[cells] = g;
}
// how much detail a guardian needs from here: full close up, then lighter copies whose change stays around a pixel
const LOD_CELLS = [0, 100, 54];
function setDetail(z) {
  if (z.kind === 'boss') return;
  const d = z.pos.distanceTo(camera.position) / (z.h / 1.7) / Math.max(0.6, renderer.domElement.height / 1080) * (1 - P.aim * 0.3);
  const was = z.detail || 0, far = (at) => (d > at + (was ? -0.4 : 0.4)); // a little slack, so it never flickers between two
  const k = far(9) ? 2 : far(4) ? 1 : 0;
  if (k === was) return;
  z.detail = k;
  z.root.traverse((o) => { if (!o.isMesh) return; const g = (o.userData.full ||= o.geometry); o.geometry = k ? lighter(g, LOD_CELLS[k]) : g; });
}
// a soft dark patch on the floor under every guardian: the lamps cast no shadows of their own, and without it they seemed to float
const footMat = new THREE.MeshBasicMaterial({ map: softTex, color: '#000', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), footMat, 64); feet.count = 0; feet.frustumCulled = false; feet.renderOrder = 1; scene.add(feet);
const _fm = new THREE.Matrix4();
function updateFeet() {
  let n = 0;
  for (const z of zombies) {
    if (n >= 64 || !z.alive || !z.root.visible || z.kind === 'boss') continue;
    const y = Math.max(0, z.root.position.y), s = (z.foot ||= clamp(z.h * 0.85, 0.7, 2)) * (1 + y * 0.4) * (y > 1.5 ? 0 : 1);
    if (z.root.position.y < -0.35) continue; // still climbing out of the floor
    feet.setMatrixAt(n++, _fm.makeScale(s, 1, s).setPosition(z.pos.x, 0.012, z.pos.z));
  }
  feet.count = n; if (n) { feet.instanceMatrix.clearUpdateRanges(); feet.instanceMatrix.addUpdateRange(0, n * 16); feet.instanceMatrix.needsUpdate = true; }
}
const seenRooms = new Set();
let shadowRooms = -1, shadowTick = false, shadowDoors = 0, shadowAge = 0;
function cullRooms() {
  if (!roomGroups) return;
  seenRooms.clear();
  const cx = camera.position.x, cz = camera.position.z, norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const look = (r, mid, half, path) => {
    seenRooms.add(r);
    for (const d of M.doors) {
      if (!d.sides.includes(r) || (!d.open && d.mesh.position.y < d.y0 + 0.02)) continue;
      const other = d.sides[0] === r ? d.sides[1] : d.sides[0]; if (path.includes(other)) continue;
      if (Math.hypot(d.pos.x - cx, d.pos.z - cz) < 2.6) { look(other, mid, half, [...path, other]); continue; } // standing in the opening
      const ex = d.alongX ? 0 : 1.6, ez = d.alongX ? 1.6 : 0;
      const at = (s) => norm(Math.atan2(-(d.pos.x + ex * s - cx), -(d.pos.z + ez * s - cz)) - mid);
      let a = at(-1), b = at(1); if (a > b) [a, b] = [b, a];
      if (b - a > Math.PI) { if (half > 2) look(other, mid, half, [...path, other]); continue; } // straddles the line behind you
      a = Math.max(a, -half); b = Math.min(b, half);
      if (a < b) look(other, norm(mid + (a + b) / 2), (b - a) / 2, [...path, other]);
    }
  };
  const c = M.cell(P.pos.x, P.pos.z), d0 = c >= 10 && M.doors.find((d) => d.id === c);
  const wide = G.state !== 'play' || Math.abs(P.pitch) > 0.45;
  const half = wide ? Math.PI : Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect)) + 0.15;
  for (const r of d0 ? d0.sides : c >= 1 && c <= 9 ? [c] : ROOM_IDS) look(r, P.yaw, half, [r]);
  for (const r in roomGroups) roomGroups[r].visible = seenRooms.has(+r);
  for (const z of zombies) { const zc = M.cell(z.pos.x, z.pos.z); z.root.visible = !(zc >= 1 && zc <= 9) || seenRooms.has(zc);
    setDetail(z);
    const cast = M.inMoon(z.pos.x, z.pos.z, 3); // out of the moonlight's reach there is no shadow to draw
    if (z.casting !== cast) { z.casting = cast; z.root.traverse((o) => { if (o.isMesh) o.castShadow = cast && !o.userData.noShadow; }); }
  }
}
function batchStatic() {
  const groups = new Map(), CH = 20;
  for (const o of staticCandidates()) {
    const g = o.geometry, names = Object.keys(g.attributes).sort();
    o.updateMatrixWorld(true);
    if (!g.boundingSphere) g.computeBoundingSphere();
    const ctr = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, !!g.index, names.map((n) => n + g.attributes[n].itemSize).join(','),
      roomOf(o) ? 'room' + roomOf(o) : [Math.floor(ctr.x / CH), Math.floor(ctr.z / CH)]].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  let before = 0, after = 0;
  for (const list of groups.values()) {
    before += list.length;
    if (list.length < 2) { after++; continue; }
    const geos = list.map((o) => { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k]; g.clearGroups(); return g; });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) { after += list.length; continue; } // incompatible after all: leave them as they were
    const m = new THREE.Mesh(merged, list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.name = 'static';
    for (const o of list) scene.remove(o);
    scene.add(m); after++;
  }
  console.info(`static batching: ${before} pieces -> ${after} meshes`);
}

// ---------------------------------------------------------------- boot
(async () => {
  let buildMap;
  try { [{ buildMap }] = await Promise.all([import('./map2.js?v=20'), load()]); } catch (e) { $('#loadText').textContent = 'Could not load the collection: ' + e.message; throw e; }
  M = buildMap(scene, A);
  ({ CELL, GX0, GZ0, GW, GH } = M);
  flow = new Int16Array(GW * GH);
  PLAZA = M.arena.clone(); ARENA_R = M.arenaR;
  FOG_N = new THREE.Color(M.fog.color); FOG_NEAR = M.fog.near; FOG_FAR = M.fog.far;
  // each wall-buy's weapon, racked in its niche
  // the weapon racked in its niche, lit a little from within (its own surface, warm) so it reads in the dark gallery
  for (const wb of M.wallbuys) if (wb.rack) { const w = weaponModel(wb.weapon, false); w.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.material = c.material.clone(); if (c.material.emissive) { c.material.emissive.set('#ffb070'); c.material.emissiveMap = c.material.map; c.material.emissiveIntensity = 0.3; } } }); wb.rack.add(w); }
  for (let k = 0; k < POOL; k++) { const l = new THREE.PointLight('#ffffff', 0, 10, 2); scene.add(l); pool.push(l); }
  post.moon = M.moonDirLight;
  if (WEAK) M.hemi.intensity *= 2.8; // fewer lamps and no mirrored room light: a little more night light instead
  if (!WEAK) { scene.environment = vmScene.environment = museumEnv(renderer); scene.environmentIntensity = 0.5; vmScene.environmentIntensity = 0.45; }
  buildBox();
  for (const p of HAND_POSES) handGeometry(...p); // whatever wasn't sculpted while the files came in: the first swap to a weapon must not stall
  lanzon = { busy: 0 };
  if (!/[?&]nobatch/.test(location.search)) batchStatic();
  fitMoonShadow();
  if (!/[?&]norooms/.test(location.search)) groupRooms();
  loadPrefs(); // before the warm-up, which compiles for the quality in use
  if (SOFTWARE && !picked) quality = 'low';
  applyQuality();
  warmUp();
  P.pos.set(M.start.x, 0, M.start.z); P.yaw = M.start.yaw;
  camera.position.set(P.pos.x, 1.62, P.pos.z); camera.rotation.set(0, P.yaw, 0);
  $('#credits').innerHTML = 'From The Precolumbian Museum open-access collection (CC0):<br>' +
    Object.values(A.meta.models).concat(Object.values(A.meta.images), Object.values(A.meta.scans || {}), Object.values(A.meta.objects || {})).map((m) => `${m.title} (${m.culture})`).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  { // a browser with hardware acceleration switched off draws everything on the processor: say so, and start light
    if (SOFTWARE) {
      const p = document.createElement('p'); p.className = 'fine'; p.style.color = '#ff9a48';
      p.textContent = 'Your browser is not using your graphics card, so the game will be slow. Turn on hardware (graphics) acceleration in the browser settings and restart the browser.';
      $('#btnPlay').after(p);
    }
  }
  { const im = A.img.conch?.image; if (im) $('#horn i').style.backgroundImage = `url(${cutout(im, 128, 118 / Math.max(im.width, im.height)).toDataURL()})`; }
  showBest();
  resetQuest();
  $('#loading').classList.add('hidden');
  G.state = 'title';
  requestAnimationFrame(loop);
  window.__z = { blowHorn, HORN, GODS, godStrike, hornReady, hitFrom, get lanzon() { return lanzon; }, useLanzon, tips, retryBoss, hurtPlayer, SLAM, heat, get slamRing() { return slamRing; }, pad, post, fx, feet, get warmLeft() { return warm?.left; }, get shadowNow() { return renderer.shadowMap.autoUpdate; }, pool, slots, GPU, WEAK, bloom, grade, cullRooms, groupRooms, seenRooms, get roomGroups() { return roomGroups; }, touch, mouse, keys, get quality() { return quality; }, get prCeil() { return prCeil; }, get prStuck() { return prStuck; }, watchPerf, staticCandidates, get prScale() { return prScale; }, G, P, M, updateZombies, updateFlow, studies, chCleared, awake, zombies, spawnDrop, giveWeapon, startRound, scene, camera, renderer, openDoor, makeZombie, gainPerk, PERKS, summonBoss, soulArrives, damageZombie, killZombie, dogSpot, bossOrbs, souls, get vm() { return vm; }, get box() { return box; }, useBox, fire, melee, placeBox, vmScene, vmCam, buildViewmodel, heldVessel, vesselShape, handDepthIn };
})();
