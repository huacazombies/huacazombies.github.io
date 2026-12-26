// What you see of yourself: two hands and the weapon in them. Every weapon has two stances: carried low at the side, and
// aimed, where the thing that points at the target (the tube, the arrow, the dart, the drawn sling) lies on the exact line
// from your eye to the crosshair. a (0..1) runs from one to the other. Poses are written in the camera's own frame:
// x right, y up, -z forward, in metres.
import * as THREE from 'three';
import { handMesh, armWear, gripPose, jointAt } from './hands.js?v=11';
import * as WM from './weapons.js?v=7';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const v3 = (x, y, z) => new V3(x, y, z);
const UP = v3(0, 1, 0), FWD = v3(0, 0, 1), X1 = v3(1, 0, 0);

// ---- a dressed hand: the museum's cloth on the arm, the plain crimson weave of a Nazca mantle edged with the diamond band of an Inca tunic
let _wear = null;
export function makeHand(side, curl, thumb, coarse = false) {
  const h = handMesh(side, curl, thumb, coarse), w = armWear(side);
  const m = (_wear ||= { band: WM.wmat('m_band', { rough: 0.92, bump: 1.6 }), cloth: WM.wmat('m_cloth', { rough: 0.95, bump: 2.2, side: THREE.DoubleSide }), cord: WM.wmat('m_braid', { rot: Math.PI / 2, rx: 46, ry: 1, rough: 0.9, bump: 1.5, color: '#e8d8b4' }) });
  const put = (g, mat) => h.fa.add(new THREE.Mesh(g, mat));
  put(w.band, m.band); put(w.sleeve, m.cloth); put(w.hem, m.band);
  for (const t of [...w.bandTrim, ...w.hemTrim]) put(t, m.cord);
  return h;
}
// a hand closed on a rod of radius r (hands.js works out how each finger meets it)
export function grab(side, r, o) {
  const g = gripPose(r, o), h = makeHand(side, g.curl, g.thumb);
  h.hold = v3(g.hold.x * side, g.hold.y, g.hold.z); h.rod = v3(g.axis.x, g.axis.y, g.axis.z * side); h.shut = g;
  return h;
}
const GRIP = v3(0, -0.026, -0.068);
const _m4 = new THREE.Matrix4(), _q = new Q4(), _X = v3(), _Y = v3(), _Z = v3(), _l = v3();
// put a hand round a grip: the rod runs along `axis` (toward the little finger of a right hand, the thumb of a left one), the
// open fingers would point along `fingers`, and the forearm swings to point back at `elbow`, no further than a wrist bends
export function placeHand(h, grip, axis, fingers, elbow) {
  _X.copy(axis).normalize(); _Z.copy(fingers).negate(); _Z.addScaledVector(_X, -_Z.dot(_X)).normalize(); _Y.crossVectors(_Z, _X).normalize();
  _m4.makeBasis(_X, _Y, _Z); h.g.quaternion.setFromRotationMatrix(_m4);
  if (h.rod) h.g.quaternion.multiply(_q.setFromUnitVectors(h.rod, X1));
  h.g.position.copy(grip).sub(_l.copy(h.hold || GRIP).applyQuaternion(h.g.quaternion));
  if (elbow) {
    _l.copy(elbow).sub(h.g.position).applyQuaternion(_q.copy(h.g.quaternion).invert()).normalize();
    const ang = Math.acos(clamp(_l.z, -1, 1)), max = 1.0;
    if (ang > max) { const s = Math.sin(max) / (Math.hypot(_l.x, _l.y) || 1); _l.set(_l.x * s, _l.y * s, Math.cos(max)); }
    h.fa.quaternion.setFromUnitVectors(FWD, _l); h.bend?.();
  }
  return h;
}
const mixCurl = (a, b, t) => a.map((c, f) => c.map((v, j) => lerp(v, b[f][j], t)));
const OPEN = [[0.12, 0.2, 0.15], [0.16, 0.22, 0.16], [0.2, 0.25, 0.18], [0.24, 0.28, 0.2]], T_OPEN = [0.05, 0, 0, 0, 0.05];
// ease a gripping hand open (k 1) or shut (k 0)
const ease = (h, k) => { if (Math.abs((h.k ?? 0) - k) < 0.004) return; h.k = k; h.pose(mixCurl(h.shut.curl, OPEN, k), h.shut.thumb.map((v, i) => lerp(v, T_OPEN[i], k))); };

const CORD_SEGS = 26;
function cord(mat, parent) { const m = new THREE.Mesh(WM.makeTubeGeo(CORD_SEGS, 9), mat); m.geometry.userData.keep = false; m.frustumCulled = false; parent.add(m); return m; }
const _a = v3(), _b = v3(), _c = v3(), _d = v3(), _e = v3();
const mix = (o, a, b, t) => o.copy(a).lerp(b, t);

let _halo = null;
function haloTex() {
  if (_halo) return _halo; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (_halo = new THREE.CanvasTexture(c));
}

// Each builder fills `arm` and returns update(s). s: { a: aim, since: seconds since the shot, rate, mag, re: reload 0..1 or -1, dip: sin of the reload, time, dt }
// `carry` is how the aimed weapon is moved to be carried at the hip: { p, e } about the point `at`
function carried(arm, at, p, e) {
  const q = new Q4().setFromEuler(new THREE.Euler(...e)), I = new Q4(), P = v3(...p), A = v3(...at);
  return (a) => { arm.quaternion.copy(q).slerp(I, a); arm.position.copy(A).addScaledVector(P, 1 - a).sub(_a.copy(A).applyQuaternion(arm.quaternion)); };
}

const BUILD = {
  // ---- slings: the pouch in the left hand, the cord ends in the right. Aimed, the left arm points the stone at the target
  // and the right draws the cords taut back to the cheek
  sling(arm, id, pap) {
    const HR = v3(0.15, -0.14, -0.43), HL = v3(-0.085, -0.175, -0.48), AR = v3(0.125, -0.118, -0.33), AL = v3(-0.004, -0.072, -0.56);
    const rh = grab(1, 0.0062, { tilt: 0.12 }), lh = grab(-1, 0.025, { tilt: 0.1, z: -0.076, thumb: 'along' });
    arm.add(rh.g, lh.g);
    const mat = id === 'illapa' && !pap ? WM.M.cord(false, '#cfe8ff', { emissive: '#3a8ae0', ei: 0.55 }) : WM.M.cord(pap, id === 'triple' ? '#f0b8a0' : null);
    const cords = [];
    for (let k = 0; k < (id === 'triple' ? 3 : 1); k++) {
      const c1 = cord(mat, arm), c2 = cord(mat, arm), pouch = new THREE.Group(), stone = WM.slingStone(pap, 2 + k);
      pouch.add(WM.cradleMesh(pap)); stone.position.z = 0.008; pouch.add(stone); arm.add(pouch); cords.push({ c1, c2, pouch, stone, off: k });
    }
    const tas = WM.tasselMesh(pap), tail = cord(mat, arm); arm.add(tas);
    let glow = null, halo = null; const arcs = [];
    if (id === 'illapa' || pap) { glow = new THREE.PointLight(pap ? '#7fe6cf' : '#9ad8ff', 0.3, 0.5, 2); arm.add(glow); }
    if (id === 'illapa') { // the thunder god's stone: white-hot (bright enough to bloom), a halo, and lightning crackling off the pouch
      cords[0].stone.material = new THREE.MeshBasicMaterial({ color: pap ? new THREE.Color(0.7, 1, 0.92).multiplyScalar(1.1) : new THREE.Color(0.72, 0.9, 1).multiplyScalar(1.1) });
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: (pap ? new THREE.Color(0.2, 0.9, 0.7) : new THREE.Color(0.25, 0.55, 1)).multiplyScalar(0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); halo.renderOrder = 5; arm.add(halo);
      const am = new THREE.MeshBasicMaterial({ color: pap ? new THREE.Color(0.75, 1, 0.95).multiplyScalar(2) : new THREE.Color(0.8, 0.93, 1).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let k = 0; k < 4; k++) { const ln = new THREE.Mesh(WM.makeTubeGeo(10, 3), am); ln.geometry.userData.keep = false; ln.frustumCulled = false; ln.renderOrder = 6; arm.add(ln); arcs.push(ln); }
    }
    const R = v3(), L = v3(), pp = v3(), dir = v3(), e1 = v3(), e2 = v3(), pts = new Float32Array(18);
    return (s) => {
      const T = Math.min(0.3, s.rate * 0.94), t = s.since < T ? s.since / T : 1, firing = t < 1;
      // the stroke: the pouch is let go, swings down, back and over the top beside you, and the arm throws it on forward
      const th = firing ? smooth(0, 0.62, t) * TAU : 0, whirl = firing ? smooth(0, 0.16, t) * (1 - smooth(0.7, 1, t)) : 0, snap = firing ? smooth(0.42, 0.62, t) * (1 - smooth(0.7, 1, t)) : 0;
      const away = Math.max(firing ? Math.sin(Math.PI * smooth(0.05, 1, t)) * 0.55 : 0, s.re >= 0 ? smooth(0, 0.18, s.re) * (1 - smooth(0.42, 0.72, s.re)) : 0);
      const ld = s.re >= 0 ? smooth(0, 0.18, s.re) * (1 - smooth(0.8, 1, s.re)) : 0;
      const idle = Math.sin(s.time * 1.7) * 0.003 * (1 - s.a);
      mix(R, HR, AR, s.a); R.x += 0.03 * whirl; R.y += 0.055 * whirl + idle; R.z -= 0.13 * snap - 0.03 * whirl * (1 - snap); R.x -= 0.035 * ld; R.y += 0.085 * ld;
      mix(L, HL, AL, s.a); L.x += 0.075 * ld; L.y += 0.02 * ld; L.y -= 0.24 * away - idle; L.z += 0.1 * away; L.x -= 0.05 * away;
      dir.copy(R).sub(L).normalize();
      const pull = _c.copy(dir).lerp(_d.set(0.75, 0.05, 0.45), 0.35 + 0.4 * whirl).normalize();
      placeHand(rh, R, pull, _d.set(-0.12, 0.3 - 0.25 * s.a, -1), _e.set(0.36, -0.52, 0.02));
      placeHand(lh, L, _c.set(-0.22, 1, 0.12), _d.set(0.55, -0.05, -1), _e.set(-0.3, -0.5, 0.02)); ease(lh, away * 0.7);
      cords.forEach((c) => {
        const hang = c.off === 1 ? _a.set(0.045, -0.055, 0.012) : c.off === 2 ? _a.set(0.07, 0, -0.035) : _a.set(0, 0, 0);
        if (c.off) hang.x += Math.sin(s.time * 2 + c.off) * 0.005;
        pp.copy(L).add(hang); if (firing) pp.y += away * 0.2; else pp.lerp(_b.set(R.x - 0.1 + 0.03 * c.off + Math.sin(s.time * 5 + c.off) * 0.004, R.y - 0.115, R.z - 0.03 - 0.02 * c.off), ld); // (it does not follow the left hand down when that lets go)
        if (whirl) { const r = 0.21 - 0.02 * c.off, w = th + c.off * 0.35; pp.lerp(_b.set(R.x + 0.035 - 0.05 * c.off, R.y - Math.sin(w) * r + 0.03, R.z - Math.cos(w) * r * 0.8 - 0.05), whirl); }
        c.pouch.position.copy(pp); c.pouch.lookAt(arm.localToWorld(_b.copy(R)));
        c.stone.visible = (s.mag > 0 || firing) && !(firing && t > 0.52 && t < 0.8) && !(s.re >= 0 && s.re < 0.36); c.pouch.updateMatrix();
        if (s.re >= 0.36) { const q = smooth(0.66, 0.8, s.re); c.stone.position.copy(_b.copy(L).applyMatrix4(_m4.copy(c.pouch.matrix).invert())).lerp(_e.set(0, 0, 0.008), q); } else c.stone.position.set(0, 0, 0.008);
        e1.copy(WM.CRADLE_ENDS[1]).applyMatrix4(c.pouch.matrix); e2.copy(WM.CRADLE_ENDS[0]).applyMatrix4(c.pouch.matrix);
        const sag = (1 - whirl) * lerp(0.034, 0.002, s.a) * (1 - 0.0 * away);
        const top = _c.copy(R).addScaledVector(pull, -0.012);
        WM.updateCord(c.c1.geometry, top, _d.copy(top).lerp(e1, 0.5).add(_b.set(0, -sag, 0.004)), e1, 0.0043);
        WM.updateCord(c.c2.geometry, top, _d.copy(top).lerp(e2, 0.5).add(_b.set(0, -sag - 0.008, -0.004)), e2, 0.0043);
      });
      // the cords' knotted ends come out under the fist and hang
      const out = _c.copy(R).addScaledVector(pull, 0.05), sw = Math.sin(s.time * 2.3) * 0.006 + snap * 0.05;
      tas.position.set(out.x + 0.012 + sw, out.y - 0.07, out.z + 0.01 - snap * 0.05); WM.updateCord(tail.geometry, _d.copy(R), _e.copy(out).add(_b.set(0.008, -0.012, 0)), tas.position, 0.0043);
      if (glow) { glow.position.copy(cords[0].pouch.position).add(_a.set(0.02, 0.06, 0.05)); glow.intensity = 0.03 + Math.random() * 0.015; }
      if (halo) {
        const c = cords[0], sp = arm.worldToLocal(c.stone.getWorldPosition(_a)); halo.position.copy(sp); halo.visible = c.stone.visible; halo.scale.setScalar(0.12 + Math.random() * 0.03);
        for (const ln of arcs) {
          if (Math.random() < 0.3) { // re-strike: a jagged bolt from the stone out into the air
            _b.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(0.05 + Math.random() * 0.08);
            for (let i = 0; i < 6; i++) { const q = i / 5, j = i && i < 5 ? 0.016 : 0; pts[i * 3] = _b.x * q + (Math.random() - 0.5) * j; pts[i * 3 + 1] = _b.y * q + (Math.random() - 0.5) * j; pts[i * 3 + 2] = _b.z * q + (Math.random() - 0.5) * j; }
            WM.updateTubePts(ln.geometry, pts, 6, 0.0011);
          }
          ln.position.copy(sp); ln.visible = halo.visible && Math.random() < 0.6;
        }
      }
    };
  },
  // ---- the blowgun: aimed, it is at your lips and you look along it; the resin bead by the muzzle sits just under the target
  blowgun(arm, id, pap) {
    const A0 = v3(0, -0.082, 0.02), A1 = v3(0, -0.0165, -1.42), dir = A1.clone().sub(A0).normalize(), LEN = A0.distanceTo(A1);
    const bg = WM.blowgunMesh(LEN, pap); bg.position.copy(A0); bg.quaternion.setFromUnitVectors(v3(0, 0, -1), dir); arm.add(bg);
    const at = (d) => A0.clone().addScaledVector(dir, d), rh = grab(1, 0.0165, { tilt: 0.3 }), lh = grab(-1, 0.016, { tilt: 0.3 });
    const back = dir.clone().negate(), RF = v3(-1, 0.35, 0), LF = v3(1, 0.1, 0), RE = v3(0.36, -0.46, 0.02), LE = v3(-0.34, -0.5, -0.12);
    placeHand(rh, at(0.33), back, RF, RE); placeHand(lh, at(0.54), dir, LF, LE); arm.add(rh.g, lh.g);
    const dart = WM.blowDartMesh(pap); dart.visible = false; arm.add(dart);
    const carry = carried(arm, [0, -0.06, -0.35], [0.1, -0.075, 0.0], [-0.02, 0.13, -0.1]);
    return (s) => {
      carry(s.a); if (s.since < 0.1) arm.position.z += 0.014 * Math.sin((s.since / 0.1) * Math.PI);
      dart.visible = s.re >= 0.2 && s.re < 0.8;
      const k = s.re >= 0 ? smooth(0, 0.25, s.re) * (1 - smooth(0.72, 1, s.re)) : 0; // the right hand feeds the next darts in at the mouthpiece
      if (k || rh.moved) { rh.moved = k > 0; placeHand(rh, at(lerp(0.33, 0.1, k)).add(_b.set(0.03 * k, 0.045 * k, 0)), back, RF, RE); ease(rh, k * 0.45); }
      if (dart.visible) { const q = smooth(0.25, 0.7, s.re); dart.position.copy(A0).addScaledVector(dir, -0.26 + q * 0.24).add(_b.set(0.02 * (1 - q), 0.05 * (1 - q), 0)); dart.quaternion.setFromUnitVectors(FWD, dir); }
    };
  },
  // ---- the atlatl: a dart laid along the board, its butt on the hook behind your ear, the left hand steadying the shaft.
  // Aimed, the shaft runs from beside your cheek to the target
  atlatl(arm, id, pap) {
    const H = v3(0.115, -0.112, -0.3), hook = v3(0.15, -0.098, 0.21), tip = v3(0.004, -0.0165, -1.32);
    const board = hook.clone().sub(H).normalize(), thr = new THREE.Group(); thr.position.copy(H); arm.add(thr);
    const at = WM.atlatlMesh(pap, H.distanceTo(hook)); { const Xb = v3().crossVectors(UP, board).normalize(); _m4.makeBasis(Xb, v3().crossVectors(board, Xb), board); at.quaternion.setFromRotationMatrix(_m4); } thr.add(at);
    const rh = placeHand(grab(1, 0.0125, { tilt: 0.25 }), v3(0, -0.004, 0), board, v3(-1, 0.25, 0), v3(0.24, -0.36, 0.34)); thr.add(rh.g);
    const butt = hook.clone().addScaledVector(board, -0.012).add(v3(0, 0.02, 0)), dd = tip.clone().sub(butt).normalize();
    const dart = WM.atlatlDartMesh(pap, tip.distanceTo(butt) - 0.075); dart.quaternion.setFromUnitVectors(FWD, dd); arm.add(dart);
    const lh = grab(-1, 0.0065, { tilt: 0.2, z: -0.082, thumb: 'along' }), hold = butt.clone().addScaledVector(dd, 0.79); arm.add(lh.g);
    const carry = carried(arm, [0.08, -0.09, -0.4], [0.06, -0.045, -0.06], [0.03, 0.1, -0.1]);
    return (s) => {
      carry(s.a);
      const t = s.since, thrown = t < 0.3 ? Math.sin(smooth(0, 1, t / 0.3) * Math.PI) : 0, has = s.mag > 0 && s.re < 0;
      thr.position.copy(H).add(_b.set(-0.07 * thrown, 0.05 * thrown, -0.2 * thrown)); thr.rotation.x = -1.15 * thrown; // the arm snaps forward, the hook coming over the top
      const back = s.re >= 0 ? 1 - smooth(0.45, 0.95, s.re) : t < s.rate ? 1 - smooth(0.36, Math.max(0.5, s.rate * 0.95), t) : 0; // the left hand brings up the next dart
      dart.visible = (has || s.re > 0.45) && !(t < 0.36); dart.position.copy(butt).add(_b.set(-0.03 * back, -0.3 * back, 0.1 * back));
      placeHand(lh, _c.copy(hold).add(_b.set(-0.05 * back, -0.32 * back, 0.16 * back)), _d.copy(dd).add(_b.set(0, 0.0, 0)), _e.set(1, 0.35, -0.25), v3(-0.33, -0.46, -0.2));
      ease(lh, t < 0.36 ? smooth(0, 0.06, t) * 0.8 : back * 0.5);
    };
  },
  // ---- the bow. Aimed, it is at full draw: the arrow runs from your jaw to the target, the bow canted out of the way.
  // Carried, the arrow waits on a half-drawn string
  bow(arm, id, pap) {
    const N1 = v3(0.044, -0.098, -0.25), tip = v3(0.003, -0.0125, -1.2), aim = tip.clone().sub(N1).normalize(), up = v3(-0.29, 1, 0); up.addScaledVector(aim, -up.dot(aim)).normalize();
    const bow = WM.bowMesh(pap), Zb = aim.clone().negate(), Xb = v3().crossVectors(up, Zb).normalize(); _m4.makeBasis(Xb, up, Zb); bow.quaternion.setFromRotationMatrix(_m4);
    const rest = N1.clone().addScaledVector(aim, 0.43), B = rest.clone().addScaledVector(Xb, -0.0225).addScaledVector(up, -0.05); bow.position.copy(B); arm.add(bow);
    const inv = bow.quaternion.clone().invert(), brace = bow.userData.brace + 0.004, draw = 0.43;
    const lh = placeHand(grab(-1, 0.0185, { tilt: 0.1 }), B, up, v3(1, 0, -0.45), v3(-0.3, -0.42, 0.0)); arm.add(lh.g);
    // three fingers hooked round the string, the arrow between the first two
    const hookC = [[0.1, 0.98, 0.72], [0.12, 0.98, 0.72], [0.18, 1.0, 0.72], [0.5, 1.0, 0.8]], hookT = [0.1, -0.35, 0.35, 0.5, 0.5];
    const rh = makeHand(1, hookC, hookT); { const p = jointAt(hookC, hookT, 6, 0.86, -0.0085), q = jointAt(hookC, hookT, 10, 0.86, -0.0085); rh.hold = p.lerp(q, 0.5); rh.shut = { curl: hookC, thumb: hookT }; } arm.add(rh.g);
    const arrow = WM.arrowMesh(pap, N1.distanceTo(tip) - 0.045); arrow.quaternion.setFromUnitVectors(FWD, aim); arm.add(arrow);
    const carry = carried(arm, [0, -0.13, -0.5], [0.045, -0.05, -0.03], [-0.04, 0.08, 0.14]), N = v3(), down = up.clone().negate();
    let kk = 0;
    return (s) => {
      carry(s.a);
      const t = s.since, re = s.re >= 0, empty = s.mag <= 0, T = Math.max(0.3, s.rate * 0.95), want = lerp(0.35, 1, s.a);
      const k = re ? smooth(0.8, 1, s.re) * want : empty ? 0 : t < T ? smooth(0.4, 1, t / T) * want : want; kk = t < 0.05 || re ? k : lerp(kk, k, Math.min(1, s.dt * 22));
      const nock = re ? s.re > 0.7 : !empty && t > T * 0.34;
      N.copy(rest).addScaledVector(aim, -lerp(brace, draw, kk)); bow.userData.set(kk, _b.copy(N).sub(B).applyQuaternion(inv));
      // the drawing hand: on the string, thrown back by the shot, or away at the quiver over the shoulder
      const away = re ? smooth(0, 0.25, s.re) * (1 - smooth(0.45, 0.72, s.re)) : t < T * 0.4 ? Math.sin((t / (T * 0.4)) * Math.PI) * 0.42 : 0;
      const hp = _c.copy(N).add(_b.set(0.13, 0.06, 0.26).multiplyScalar(away)); placeHand(rh, hp, down, _d.copy(aim).add(_b.set(-0.1, 0.06, 0)), _e.copy(hp).add(_b.set(0.2, -0.15, 0.3)));
      ease(rh, Math.min(0.75, away * 1.6));
      arrow.visible = nock; if (nock) arrow.position.copy(N);
    };
  },
  // ---- the liwi: the knot in the right fist. Carried, two stones hang and the left hand holds the third; aimed, the stones
  // are already whirling over your head, clear of the view, ready to fly
  liwi(arm, id, pap) {
    const HR = v3(0.15, -0.1, -0.43), HL = v3(-0.05, -0.19, -0.48), AR = v3(0.165, -0.055, -0.44);
    const rh = grab(1, 0.0085, { tilt: 0.12 }), lh = grab(-1, 0.03, { tilt: 0.1, z: -0.078, thumb: 'along' }); arm.add(rh.g, lh.g);
    const cm = WM.M.cord(pap, '#e8d8b8'), knot = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 14, 10), cm); arm.add(knot);
    const st = [0, 1, 2].map((k) => { const m = WM.liwiStone(pap, k); arm.add(m); return { m, c: cord(cm, arm), k, p: v3() }; });
    const R = v3(), L = v3(), K = v3(), w1 = v3(); let spin = 0;
    return (s) => {
      const t = s.since, shot = t < 0.32, gone = s.re >= 0 ? s.re < 0.45 : (t >= 0.32 && t < 0.55) || s.mag <= 0, back = s.re >= 0 ? (s.re < 0.45 ? smooth(0.05, 0.42, s.re) : 1 - smooth(0.48, 0.85, s.re)) : t >= 0.55 && t < 0.85 ? 1 - smooth(0.55, 0.85, t) : 0;
      const w = Math.max(shot ? smooth(0, 0.1, t) : 0, gone ? 0 : smooth(0.35, 1, s.a) * (1 - back)); spin += s.dt * (shot ? 34 : 15) * w;
      mix(R, HR, AR, Math.max(s.a, shot ? w : 0)); R.y += 0.03 * (shot ? w : 0) - 0.22 * back + Math.sin(spin) * 0.006 * w; R.x += Math.cos(spin) * 0.008 * w; if (t >= 0.32 && t < 0.55) R.z -= 0.14 * Math.sin(((t - 0.32) / 0.23) * Math.PI);
      placeHand(rh, R, _d.set(0.12, -1, 0.15), _c.set(-0.35, 0.1, -1), _e.set(0.36, -0.52, 0.03)); K.copy(R).add(_b.set(-0.004, 0.052, -0.006)); knot.position.copy(K); knot.visible = !gone;
      const lk = Math.max(w, s.re >= 0 ? smooth(0, 0.12, s.re) * (1 - smooth(0.75, 1, s.re)) : t < 0.55 ? 1 : 0, back); L.copy(HL).add(_b.set(-0.06 * lk, -0.3 * lk, 0.08 * lk));
      placeHand(lh, L, _d.set(-0.22, 1, 0.12), _c.set(0.55, -0.05, -1), _e.set(-0.3, -0.5, 0.02));
      for (const o of st) {
        const an = spin + (o.k * TAU) / 3; w1.set(K.x + Math.cos(an) * 0.26 - 0.03, K.y + 0.13, K.z + Math.sin(an) * 0.2 - 0.02);
        const sw = Math.sin(s.time * 2.3 + o.k * 1.7) * 0.01; if (o.k === 2) o.p.copy(HL).add(_b.set(0, -0.22 * back, 0)); else o.p.set(K.x + 0.02 + o.k * 0.05 + sw, K.y - 0.2 + o.k * 0.014, K.z + 0.02 + sw * 0.5);
        o.p.lerp(w1, w); o.m.position.copy(o.p); o.m.lookAt(arm.localToWorld(_b.copy(K))); o.m.visible = o.c.visible = !gone;
        if (!gone) WM.updateCord(o.c.geometry, K, _d.copy(K).lerp(o.p, 0.5).add(_b.set(o.k === 2 ? 0 : 0.012 * (1 - w), o.k === 2 ? -0.014 * (1 - w) : 0.0, 0)), o.p, 0.0034);
      }
    };
  },
};
BUILD.triple = BUILD.illapa = BUILD.sling;
// the arms with weapon `id` in them: { arm, update(s) }
export function buildArms(id, pap) { const arm = new THREE.Group(); return { arm, update: BUILD[id](arm, id, pap) }; }
// the war club in the right fist, grip at the origin
export function buildClub(id) {
  const g = new THREE.Group(); g.add(WM.clubMesh(id));
  g.add(placeHand(grab(1, id === 'scepter' ? 0.0092 : 0.0205, { tilt: 0.18 }), v3(0, 0, 0), v3(0, -1, 0), v3(-1, 0, -0.2), v3(0.15, -0.45, 0.25)).g); return g;
}
// work out every grip while the files are still coming in
export const GRIPS = [[0.0062, { tilt: 0.12 }], [0.025, { tilt: 0.1, z: -0.076, thumb: 'along' }], [0.0165, { tilt: 0.3 }], [0.016, { tilt: 0.3 }], [0.0125, { tilt: 0.25 }], [0.0065, { tilt: 0.2, z: -0.082, thumb: 'along' }],
  [0.0185, { tilt: 0.1 }], [0.0085, { tilt: 0.12 }], [0.03, { tilt: 0.1, z: -0.078, thumb: 'along' }], [0.0205, { tilt: 0.18 }], [0.0092, { tilt: 0.18 }]].map((g) => () => gripPose(...g));
