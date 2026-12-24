// The tutorial: short hints in the corner, each shown the first time it matters and never again.
// They say the buttons of whatever is in use (keyboard, thumbs or controller) and can be skipped for good at any moment
// (T, the controller's View button or the button on the card), and switched back on from the title or the pause menu.
const KEY = 'huacaZombiesTips';

// game: { G, P, zombies, drops, touch, pad, map: () => M, box: () => box, banner: () => is one showing }
export function createTips(game) {
  const { G, P, zombies, drops, touch, pad } = game;
  let off = false, seen = new Set(), cur = null, t = 0, gap = 0, done = -1, moved = 0, was = null, html = '', look = 0;
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); off = !!s.off; seen = new Set(s.seen || []); } catch (e) { /* private mode */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ off, seen: [...seen] })); } catch (e) { /* private mode */ } };

  const d2 = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), near = (p, r) => d2(P.pos, p) < r;
  const by = (keys, thumbs, stick) => (pad.on ? stick : touch.on ? thumbs : keys); // the words for what is in the player's hands
  const b = (n) => `<b>${pad.label(n)}</b>`;
  const use = () => by('press <b>E</b>', 'tap <b>USE</b>', `press ${b('X')}`);
  const slot = () => P.slots[P.cur];
  const awake = (z) => z.alive && z.state !== 'approach' && z.state !== 'rise' && z.state !== 'tear';
  const seenBy = (p) => game.map().cell(p.x, p.z) === G.room; // in the same room, not through a wall
  // in order of importance: the first one whose moment has come is shown. done() ends it early; otherwise it stays a while.
  const TIPS = [
    { id: 'move', now: true, when: () => true, done: () => moved > 5 && t > 3,
      text: () => by('Walk with <b>W A S D</b> and look with the <b>mouse</b>. Hold <b>Shift</b> to run.', 'Drag on the <b>left</b> to walk, further up to run. Drag on the <b>right</b> to look around.', `Walk with the <b>left stick</b> and click it to run. Look with the <b>right stick</b>.`) },
    { id: 'fire', when: () => G.round > 0 || seen.has('move'), done: () => G.kills > 0,
      text: () => by('<b>Left click</b> to throw, <b>right click</b> to aim.', 'Hold <b>FIRE</b> to throw, and drag it to aim.', `${b('RT')} throws, ${b('LT')} aims.`) + ' A hit to the head does more than double.' },
    { id: 'hurt', now: true, when: () => P.hp < P.maxHp * 0.6, text: () => 'You are hurt. Get clear of them for a few seconds and your health comes back by itself.' },
    { id: 'horn', now: true, when: () => game.hornReady() && zombies.filter((z) => awake(z) && d2(z.pos, P.pos) < 7).length > 1, done: () => P.hornT > 0,
      text: () => `Your <b>shell trumpet</b> is charged. ${by('Press <b>Q</b>', 'Tap <b>HORN</b>', `Press ${b('LB')}`)} and everything around you is thrown back and stunned.` },
    { id: 'club', now: true, when: () => G.kills > 0 && zombies.some((z) => awake(z) && d2(z.pos, P.pos) < 2), done: () => P.meleeT > 0 || !zombies.some((z) => awake(z) && d2(z.pos, P.pos) < 3.5),
      text: () => `One is on top of you: ${by('press <b>V</b>', 'tap <b>CLUB</b>', `press ${b('RB')}`)} to swing your club.` },
    { id: 'reload', when: () => slot() && slot().mag <= 2 && slot().res > 0, done: () => P.reloadT > 0,
      text: () => `Nearly empty. ${by('Press <b>R</b>', 'Tap <b>RELOAD</b>', `Press ${b('X')}`)} to reload before they reach you.` },
    { id: 'power', when: () => drops.some((d) => near(d.s.position, 12)), text: () => 'A power-up! Walk through the floating medallion before it fades.' },
    { id: 'room', when: () => G.kills > 0, text: () => 'Every room sets a <b>challenge</b>, shown at the top right. Beat it to unlock the shutters out of the room.' },
    { id: 'shells', when: () => G.kills > 2, text: () => `Guardians pay you <b>shells</b> (${touch.on ? 'top' : 'bottom'} left). They buy weapons, blessings and the way into the next room.` },
    { id: 'shutter', when: () => G.ch?.[G.room]?.done, done: () => game.map().doors.some((d) => d.open),
      text: () => `This room's shutters are unlocked. Walk up to one and ${use()} to pay and open it.` },
    { id: 'plank', when: () => game.map().windows.some((w) => w.n < w.max && near(w.home[0], 4.5) && seenBy(P.pos)),
      text: () => `They tear the planks off the doorways. When it is quiet, stand by one and ${by('hold <b>E</b>', 'hold <b>USE</b>', `hold ${b('X')}`)} to put them back. Each plank pays shells.` },
    { id: 'wall', when: () => game.map().wallbuys.some((w) => near(w.pos, 4) && seenBy(w.pos)), text: () => `The weapon in that lit niche is for sale. Walk up to it and ${use()}. Later you can buy more ammunition there.` },
    { id: 'dive', when: () => G.round > 2 && zombies.filter((z) => awake(z) && d2(z.pos, P.pos) < 6).length > 2,
      text: () => `Being surrounded? You can run in any direction, then jump and ${by('press <b>C</b>', 'tap <b>DUCK</b>', `press ${b('B')}`)} in the air to dive through the gap.` },
    { id: 'shrine', when: () => game.map().shrines.some((s) => near(s.pos, 4) && seenBy(s.pos)), text: () => 'That is a shrine. Its drink gives you a lasting blessing. <b>Second Breath</b> picks you up once when you fall.' },
    { id: 'burner', when: () => G.quest === 0 && game.map().bowls.some((o) => !o.lit && near(o.pos, 6) && seenBy(o.pos)), text: () => 'Break guardians beside this incense burner and their souls light it. Light all three to reach the final fight.' },
    { id: 'box', when: () => game.box() && near(game.box().pos, 6) && seenBy(game.box().pos), text: () => 'The <b>Shell Lord</b> trades 950 shells for a random weapon. It can be a poor one, or the best in the museum.' },
    { id: 'lanzon', when: () => game.map().zoneOpen[game.map().lanzonZone] && near(game.map().lanzonBlade, 6) && seenBy(P.pos), text: () => 'The <b>Lanzón</b> makes the weapon in your hands about three times stronger for 5000 shells. Save up for it before the final fight.' },
    { id: 'ready', when: () => G.quest === 1, text: () => 'All three burners are lit. The final fight locks every room, so fill up on weapons and blessings before you wake the Shaman.' },
  ];

  const card = document.createElement('div'); card.id = 'tip'; card.className = 'hidden';
  card.innerHTML = '<em>Tutorial</em><span></span><button></button>';
  document.body.append(card);
  const txt = card.querySelector('span'), skipB = card.querySelector('button');
  const buttons = [...document.querySelectorAll('.btnTut')];
  const live = () => !off && TIPS.some((q) => !seen.has(q.id));
  const labels = () => { for (const q of buttons) q.textContent = live() ? 'SKIP TUTORIAL' : 'SHOW TUTORIAL'; };
  const close = () => { cur = null; gap = 1.5; done = -1; };

  const T = {
    get showing() { return cur?.id || null; },
    // a new player's very first night waits a little longer for the first guardians
    get first() { return !off && !seen.has('move'); },
    skip() { if (!cur || cur.id === 'bye') return; T.set(false); cur = { id: 'bye', max: 4, text: () => 'Tutorial off. You can switch it back on in the pause menu.' }; t = 0; done = -1; },
    set(on) { off = !on; if (on) { seen.clear(); moved = 0; } close(); save(); labels(); },
    tick(dt, play) {
      if (play) {
        if (was) moved += Math.min(1, d2(was, P.pos)); (was ||= P.pos.clone()).copy(P.pos);
        const quiet = G.quest === 2; // the final fight has its own warnings
        if (cur) {
          t += dt;
          if (done < 0 && cur.done?.()) done = t;
          if (t > (cur.max || (cur.done ? 22 : 9)) || (done >= 0 && t > Math.max(2.5, done + 0.8)) || quiet) close();
        } else if (!off && !quiet) {
          gap -= dt; look -= dt;
          if (look <= 0) {
            look = 0.2; const q = TIPS.find((o) => !seen.has(o.id) && (o.now || (gap <= 0 && !game.banner())) && o.when());
            if (q) {
              seen.add(q.id); save(); labels();
              if (!q.done?.() || q.id === 'move') { cur = q; t = 0; done = -1; } // already doing it: nothing to teach
            }
          }
        }
      }
      const show = play && !!cur; card.classList.toggle('hidden', !show); if (!show) return;
      const h = cur.text() + '|' + by('T', '', pad.label('SELECT')) + (cur.id === 'bye');
      if (h === html) return; html = h;
      txt.innerHTML = cur.text(); skipB.style.display = cur.id === 'bye' ? 'none' : '';
      skipB.innerHTML = by('<kbd>T</kbd> ', '', `<kbd>${pad.label('SELECT')}</kbd> `) + 'Skip tutorial';
    },
  };
  skipB.onclick = () => { skipB.blur(); T.skip(); };
  for (const q of buttons) q.onclick = () => T.set(!live());
  labels();
  return T;
}
