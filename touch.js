// Touch controls for phones and tablets: left thumb walks, right thumb looks and fires.
// Nothing here runs with a mouse and keyboard: the layer stays hidden until a finger touches the screen.

const params = new URLSearchParams(location.search);
// a phone or tablet: its main pointer is a finger (a laptop that also has a touch screen isn't one)
export const PHONE = params.has('touch') || matchMedia('(pointer: coarse)').matches;

const BUTTONS = [
  ['fire', 'FIRE'], ['aim', 'AIM'], ['reload', 'RELOAD'], ['club', 'CLUB'],
  ['horn', 'HORN'], ['jump', 'JUMP'], ['duck', 'DUCK'], ['use', 'USE'], ['swap', ''], ['pause', 'II'],
];
const R = 52; // how far the stick travels, px

// game: { G, P, keys, mouse, reload, club, horn, jump, swap, pause }
export function createTouch(game) {
  const { G, P, keys, mouse } = game;
  const T = { on: PHONE, x: 0, y: 0, run: false, looking: 0, onTarget: false, blocked: false };
  const layer = document.createElement('div'); layer.id = 'touch'; layer.className = 'hidden';
  layer.innerHTML = '<div class="stick"><i></i></div>' + BUTTONS.map(([id, t]) => `<div class="tb ${id}" data-b="${id}" role="button" aria-label="${id}">${t}</div>`).join('');
  const turn = document.createElement('div'); turn.id = 'turn'; turn.className = 'screen hidden';
  turn.innerHTML = '<h2>TURN YOUR PHONE</h2><p class="tag">The night is best seen sideways. If the screen doesn\'t turn, switch off your phone\'s rotation lock.</p><button>PLAY UPRIGHT</button>';
  document.body.append(layer, turn);
  let upright = false;
  turn.querySelector('button').onclick = () => { upright = true; };
  const stick = layer.querySelector('.stick'), knob = stick.firstElementChild;
  const btn = Object.fromEntries(BUTTONS.map(([id]) => [id, layer.querySelector('.' + id)]));

  const fingers = new Map(); // pointerId -> { kind, x, y }
  let slideT = 0;
  const moveStick = (f, x, y) => {
    let dx = x - f.x, dy = y - f.y; const d = Math.hypot(dx, dy), far = d / R;
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, far), dead = 0.16, k = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
    T.x = (dx / R) * k; T.y = (-dy / R) * k;
    // push the thumb past the ring, forwards, to run
    T.run = far > (T.run ? 1 : 1.2) && -dy > Math.abs(dx) * 0.8;
    stick.classList.toggle('run', T.run);
    if (T.run) { keys.add('ShiftLeft'); if (!slideT) keys.delete('KeyC'); } else keys.delete('ShiftLeft');
  };
  const dropStick = () => { T.x = T.y = 0; T.run = false; keys.delete('ShiftLeft'); knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('run', 'held'); };
  const release = (f) => {
    if (f.kind === 'stick') dropStick();
    if (f.kind === 'fire') mouse.left = false;
    if (f.kind === 'use') { keys.delete('KeyE'); keys.eUsed = false; }
    if (f.kind === 'look' || f.kind === 'fire') T.looking = Math.max(0, T.looking - 1);
    btn[f.kind]?.classList.remove('down');
  };
  T.reset = () => {
    for (const f of fingers.values()) release(f);
    fingers.clear(); T.looking = 0; slideT = 0; dropStick();
    keys.delete('KeyC'); keys.delete('KeyE'); keys.eUsed = false; mouse.left = mouse.right = false;
  };

  layer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (G.state !== 'play') return;
    const b = e.target.closest('[data-b]')?.dataset.b;
    let kind = b;
    if (!b) {
      const left = e.clientX < innerWidth * 0.42;
      if (left && ![...fingers.values()].some((f) => f.kind === 'stick')) kind = 'stick'; else kind = 'look';
    }
    const f = { kind, x: e.clientX, y: e.clientY };
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* the finger already left */ }
    fingers.set(e.pointerId, f);
    btn[kind]?.classList.add('down');
    if (kind === 'stick') { stick.style.left = f.x + 'px'; stick.style.top = f.y + 'px'; stick.classList.add('held'); }
    else if (kind === 'look') T.looking++;
    else if (kind === 'fire') { T.looking++; mouse.left = true; mouse.fired = false; }
    else if (kind === 'aim') mouse.right = !mouse.right;
    else if (kind === 'use') keys.add('KeyE');
    else if (kind === 'reload') game.reload();
    else if (kind === 'club') game.club();
    else if (kind === 'horn') game.horn();
    else if (kind === 'jump') { keys.delete('KeyC'); slideT = 0; game.jump(); }
    else if (kind === 'swap') game.swap();
    else if (kind === 'pause') game.pause();
    else if (kind === 'duck') { // running: slide, then stand up again; otherwise crouch until tapped again
      if (T.run) { keys.add('KeyC'); slideT = 0.7; }
      else if (keys.has('KeyC')) keys.delete('KeyC'); else keys.add('KeyC');
    }
  });
  layer.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f || G.state !== 'play') return;
    if (f.kind === 'stick') { moveStick(f, e.clientX, e.clientY); return; }
    if (f.kind !== 'look' && f.kind !== 'fire') return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    const k = 0.0052 * P.sens * (1 - P.aim * 0.45) * (T.onTarget ? 0.65 : 1); // the view slows a little over a guardian
    P.yaw -= dx * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - dy * k * 0.85));
    P.lookDX = (P.lookDX || 0) + dx * 1.6; P.lookDY = (P.lookDY || 0) - dy * 1.6;
  });
  for (const t of ['pointerup', 'pointercancel']) layer.addEventListener(t, (e) => { const f = fingers.get(e.pointerId); if (f) { fingers.delete(e.pointerId); release(f); } });
  // no page zoom, scroll or long-press menu while playing
  layer.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // a laptop with a touch screen: whichever was used last, finger or mouse, is in charge
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') T.on = true;
    else if (e.pointerType === 'mouse' && !PHONE && T.on) { T.on = false; T.reset(); }
  }, true);

  // fill the screen and lie sideways where the browser allows it (Android; iPhones only turn by hand)
  T.enter = () => {
    if (!T.on || params.has('touch')) return;
    const el = document.documentElement, turnIt = () => { try { screen.orientation?.lock?.('landscape')?.catch(() => {}); } catch (e) { /* not allowed here */ } };
    try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(turnIt, () => {}); } catch (e) { /* not allowed here */ }
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && T.on && G.state === 'play') game.pause(); });

  // once a frame; true while the "turn your phone" page holds the game
  T.tick = (dt) => {
    const play = G.state === 'play';
    document.body.classList.toggle('touch', T.on);
    T.blocked = T.on && play && !upright && innerHeight > innerWidth;
    turn.classList.toggle('hidden', !T.blocked);
    const show = T.on && play && !T.blocked && !T.hide; // hidden while a controller is in use
    if (!show && fingers.size) T.reset();
    layer.classList.toggle('hidden', !show);
    if (!show) return T.blocked;
    if (slideT > 0 && (slideT -= dt) <= 0) { slideT = 0; keys.delete('KeyC'); }
    btn.aim.classList.toggle('lit', mouse.right);
    btn.duck.classList.toggle('lit', keys.has('KeyC'));
    btn.swap.classList.toggle('two', P.slots.length > 1);
    return false;
  };
  T.hornReady = (v) => { btn.horn.classList.toggle('can', v); };
  T.canUse = (can) => { btn.use.classList.toggle('can', can); };
  T.words = (s) => (T.on ? s.replace(/(Press|Hold) <b>E<\/b>/g, (m, w) => `${w === 'Press' ? 'Tap' : 'Hold'} <b>USE</b>`) : s);
  return T;
}

// Phones have far less memory than computers: scan textures are halved as they load.
export async function shrinkTextures(root, max) {
  const seen = new Set(), jobs = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const t = m[k]; if (!t || seen.has(t)) continue; seen.add(t);
      const im = t.image, s = im ? max / Math.max(im.width, im.height) : 1;
      if (s >= 1) continue;
      const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
      im.close?.();
      t.image = c;
      // a bitmap frees the canvas (iPhones cap total canvas memory); only for textures that aren't flipped on upload
      if (!t.flipY && self.createImageBitmap) jobs.push(createImageBitmap(c).then((b) => { t.image = b; c.width = c.height = 0; }, () => {}));
      t.needsUpdate = true;
    }
  });
  await Promise.all(jobs);
}

// run jobs a few at a time (a phone asked for 200 files at once stalls and runs out of memory)
export function limiter(n) {
  let busy = 0; const wait = [];
  return async (job) => {
    if (busy >= n) await new Promise((r) => wait.push(r)); else busy++;
    try { return await job(); } finally { if (wait.length) wait.shift()(); else busy--; }
  };
}
