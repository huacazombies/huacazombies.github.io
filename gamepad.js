// Controllers (Xbox, PlayStation, Switch and most others), on a computer or paired with a phone.
// Plug one in or pair it and press any button: it takes over, and the prompts show its buttons. Touch the keyboard,
// mouse or screen and they take over again. The menus work with it too.

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, SELECT = 8, START = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const NAMES = {
  xbox: { [A]: 'A', [B]: 'B', [X]: 'X', [Y]: 'Y', [LB]: 'LB', [RB]: 'RB', [LT]: 'LT', [RT]: 'RT', [START]: 'Menu', [SELECT]: 'View', [L3]: 'L3' },
  sony: { [A]: '✕', [B]: '○', [X]: '□', [Y]: '△', [LB]: 'L1', [RB]: 'R1', [LT]: 'L2', [RT]: 'R2', [START]: 'Options', [SELECT]: 'Create', [L3]: 'L3' },
  nintendo: { [A]: 'B', [B]: 'A', [X]: 'Y', [Y]: 'X', [LB]: 'L', [RB]: 'R', [LT]: 'ZL', [RT]: 'ZR', [START]: '+', [SELECT]: '−', [L3]: 'L stick' },
};
const brand = (id) => /054c|dualsense|dualshock|playstation|sony|wireless controller/i.test(id) && !/xbox/i.test(id) ? 'sony' : /057e|nintendo|switch|joy-?con|pro controller/i.test(id) ? 'nintendo' : 'xbox';
// a round dead zone, then a curve: small pushes are fine and slow, full pushes are full speed
const stick = (x = 0, y = 0, dead = 0.14, pow = 1) => { const m = Math.hypot(x, y); if (m < dead) return [0, 0]; const k = Math.pow(Math.min(1, (m - dead) / (0.96 - dead)), pow) / m; return [x * k, y * k]; };

// game: { G, P, keys, mouse, touch, reload, club, horn, jump, swap, skip, pause, resume, wake, lost }
export function createPad(game) {
  const { G, P, keys, mouse, touch } = game;
  const T = { on: false, x: 0, y: 0, run: false, can: false, invert: false, brand: 'xbox' };
  let index = -1, was = [], slideT = 0, turnT = 0, tapT = 0, hp = 0, focus = null, nav = 0, sawState = '', used = false;
  const mine = new Set(); // keys this controller is holding down
  const hold = (c, on) => { if (on && !mine.has(c)) { mine.add(c); keys.add(c); } else if (!on && mine.has(c)) { mine.delete(c); keys.delete(c); if (c === 'KeyE') keys.eUsed = false; } };
  const letGo = () => { for (const c of [...mine]) hold(c, false); T.x = T.y = 0; T.run = false; slideT = 0; mouse.left = mouse.right = false; };
  const setOn = (v) => {
    if (T.on === v) return; T.on = v; document.body.classList.toggle('pad', v);
    if (!v) { letGo(); setFocus(null); }
  };
  // whichever was used last is in charge
  addEventListener('keydown', () => setOn(false), true);
  addEventListener('pointerdown', () => setOn(false), true);
  addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) setOn(false); }, true);
  addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index !== index) return; index = -1; was = []; const live = T.on && G.state === 'play'; if (live) game.pause(); setOn(false); if (live) game.lost(); });

  // ---- menus: the buttons and sliders of whichever screen is up
  const screenNow = () => [...document.querySelectorAll('.screen')].reverse().find((s) => !s.classList.contains('hidden') && s.offsetParent !== undefined && getComputedStyle(s).display !== 'none');
  const items = (s) => [...s.querySelectorAll('button, input[type=range]')].filter((b) => b.offsetWidth > 0);
  function setFocus(el) { focus?.classList.remove('padfocus'); focus = el; if (el) { el.classList.add('padfocus'); el.scrollIntoView?.({ block: 'nearest' }); } }
  // the nearest item in that direction, straight ahead before sideways
  function step(list, dx, dy) {
    const r0 = focus.getBoundingClientRect(), cx = r0.x + r0.width / 2, cy = r0.y + r0.height / 2; let best = null, bs = Infinity;
    for (const el of list) {
      if (el === focus) continue; const r = el.getBoundingClientRect(), ex = r.x + r.width / 2 - cx, ey = r.y + r.height / 2 - cy;
      const along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 6 || (dx && off > 40)) continue;
      const s = along + off * (dy ? 0.35 : 2); if (s < bs) { bs = s; best = el; }
    }
    if (best) setFocus(best);
  }
  function menu(gp, hit, dt) {
    const s = screenNow(); if (!s) { setFocus(null); return; }
    const list = items(s); if (!list.length) { setFocus(null); return; }
    if (!list.includes(focus)) setFocus(list.find((b) => b.classList.contains('big')) || list[0]);
    const [sx, sy] = stick(gp.axes[0], gp.axes[1], 0.5), dn = (b) => gp.buttons[b]?.pressed;
    const dx = dn(RIGHT) || sx > 0.3 ? 1 : dn(LEFT) || sx < -0.3 ? -1 : 0, dy = dx ? 0 : dn(DOWN) || sy > 0.3 ? 1 : dn(UP) || sy < -0.3 ? -1 : 0;
    if (!dx && !dy) nav = 0;
    else if ((nav -= dt) <= 0) {
      const first = !(nav < 0 && tapT); nav = tapT ? 0.13 : 0.38; tapT = 1;
      if (dx && focus.type === 'range') { const st = +focus.step || 0.05; focus.value = +focus.value + dx * st; focus.dispatchEvent(new Event('input', { bubbles: true })); nav = first ? 0.2 : 0.06; }
      else step(list, dx, dy);
    }
    if (!dx && !dy) tapT = 0;
    const scroll = stick(gp.axes[2], gp.axes[3])[1]; if (scroll) s.scrollTop += scroll * 900 * dt;
    if (hit(A) && focus.tagName === 'BUTTON') focus.click();
    else if (G.state === 'pause' && (hit(B) || hit(START))) game.resume();
    else if (G.state === 'title' && hit(START)) document.querySelector('#btnPlay').click();
  }

  T.rumble = (ms, strong, weak = strong) => {
    if (!T.on || index < 0) return;
    try { const a = navigator.getGamepads()[index]?.vibrationActuator; a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch (e) { /* no motors */ }
  };

  // once a frame, before the player moves
  T.tick = (dt) => {
    if (G.state !== sawState) { if (sawState === 'play') letGo(); sawState = G.state; hp = P.hp; }
    let gp = null;
    try { const all = navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected && g.buttons.length >= 8) : [];
      const busy = all.find((g) => g.buttons.some((b) => b.pressed || b.value > 0.4) || Math.hypot(g.axes[0] || 0, g.axes[1] || 0) > 0.45 || Math.hypot(g.axes[2] || 0, g.axes[3] || 0) > 0.45);
      gp = (T.on && all.find((g) => g.index === index)) || busy || null;
      if (gp && busy && gp.index !== index) was = [];
      if (gp && !T.on) { index = gp.index; T.brand = brand(gp.id); setOn(true); labels(); }
    } catch (e) { /* controllers aren't allowed here */ }
    if (!gp || !T.on) return;
    const val = (b) => gp.buttons[b] ? Math.max(gp.buttons[b].value, gp.buttons[b].pressed ? 1 : 0) : 0;
    const now = gp.buttons.map((b, i) => val(i) > (was[i] ? 0.2 : 0.35)), hit = (b) => now[b] && !was[b], up = (b) => !now[b] && was[b];
    if (now.some((v, i) => v && !was[i])) { game.wake(); used = true; }
    if (G.state !== 'play') menu(gp, hit, dt);
    else if (touch.blocked) { if (hit(A)) document.querySelector('#turn button').click(); }
    else {
      setFocus(null);
      const [mx, my] = stick(gp.axes[0], gp.axes[1]); T.x = mx; T.y = -my;
      // click the left stick to run, in any direction; it lasts until you let the stick back or aim
      if (hit(L3)) T.run = true;
      if (T.run && (Math.hypot(T.x, T.y) < 0.45 || mouse.right)) T.run = false;
      hold('ShiftLeft', T.run);
      const [lx, ly] = stick(gp.axes[2], gp.axes[3], 0.12, 1.7);
      turnT = Math.hypot(lx, ly) > 0.92 ? Math.min(1, turnT + dt * 2.2) : 0; // held right over: the turn speeds up
      const k = P.sens * (1 - P.aim * 0.5) * (touch.onTarget ? 0.6 : 1) * dt, yaw = lx * (2.9 + 2.3 * turnT * (1 - P.aim)) * k, pit = ly * 2.0 * k * (T.invert ? -1 : 1);
      P.yaw -= yaw; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - pit));
      P.lookDX = (P.lookDX || 0) + yaw / 0.0022; P.lookDY = (P.lookDY || 0) - pit / 0.0022;
      if (hit(RT)) { mouse.left = true; mouse.fired = false; } else if (up(RT)) mouse.left = false;
      if (hit(LT)) mouse.right = true; else if (up(LT)) mouse.right = false;
      if (hit(A)) { hold('KeyC', false); slideT = 0; game.jump(); }
      if (hit(B)) { if (T.run) { hold('KeyC', true); slideT = 0.7; } else hold('KeyC', !mine.has('KeyC')); }
      if (slideT > 0 && (slideT -= dt) <= 0) { slideT = 0; hold('KeyC', false); }
      if (hit(X)) { if (T.can) hold('KeyE', true); else game.reload(); } else if (up(X)) hold('KeyE', false);
      if (hit(Y) || hit(LEFT) || hit(RIGHT)) game.swap();
      if (hit(RB) || hit(R3)) game.club();
      if (hit(LB)) game.horn();
      if (P.hp < hp - 1) T.rumble(220, 0.8, 0.5); hp = P.hp;
      if (hit(SELECT)) game.skip();
      if (hit(START)) game.pause();
    }
    was = now;
  };
  const label = (b) => NAMES[T.brand][b];
  const BY = { A, B, X, Y, LB, RB, LT, RT, SELECT, START, L3 };
  T.label = (n) => label(BY[n]) ?? n;
  function labels() { document.querySelectorAll('[data-pad]').forEach((k) => { k.textContent = k.dataset.pad.split(' ').map(T.label).join(' '); }); }
  T.words = (s) => (T.on ? s.replace(/<b>E<\/b>/g, `<b>${label(X)}</b>`).replace(/\(V\)/g, `(${label(RB)})`) : s);
  return T;
}
