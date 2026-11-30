// Autopilot injected into the page by the smoke test. It drives the real
// input layer (keys, look angles, trigger) and steps the simulation directly,
// so collision, doors, crawlways, AI, combat and objective scripting are all
// exercised without depending on the headless renderer's frame rate.
(() => {
  const g = window.__game, DT = 1 / 60;
  const bot = { queue: [], log: [], steps: 0, stuck: 0, lastPos: null, fightT: 0 };
  const say = (m) => { bot.log.push(m); };
  const agent = { clearance: 1, crawl: true };
  const step = (keys = [], fire = false) => {
    const inp = g.input; inp.down.clear(); for (const k of keys) inp.down.add(k);
    inp.mouse.left = fire; inp.mouse.leftPressed = fire && bot.steps % 4 === 0;
    g.update(DT); inp.endFrame(); bot.steps++;
  };
  const aim = (x, y, z) => { const p = g.player, dx = x - p.eye.x, dy = y - p.eye.y, dz = z - p.eye.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
  const hostileInView = () => {
    const p = g.player; let best = null, bd = 18;
    for (const e of g.enemies.list) { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < bd && g.world.visible(p.eye, { x: e.spheres[0].x, y: e.spheres[0].y, z: e.spheres[0].z })) { bd = d; best = e; } }
    return best;
  };
  const shootAt = (s) => { aim(s.x, s.y, s.z); const w = g.player.weapons; if (w.mag === 0 && w.reserve === 0) { const o = ['rifle', 'shotgun', 'pistol', 'railgun'].find((k) => g.player.inv.weapons[k] && (g.player.inv.mags[k] > 0 || g.player.inv.ammo[{ rifle: 'rounds', shotgun: 'shells', pistol: 'cells', railgun: 'slugs' }[k]] > 0)); if (o && o !== w.current) w.equip(o, true); } step([], true); };

  // walk a nav path with real movement keys; returns false if it cannot arrive
  function walkTo(x, z, tol = 0.6, maxSteps = 6000) {
    const nav = g.world.nav, p = g.player; let path = nav.findPath(p.pos.x, p.pos.z, x, z, agent, 60000);
    if (!path) return false;
    let i = 0, n = 0, still = 0, lx = p.pos.x, lz = p.pos.z;
    while (i < path.length && n++ < maxSteps && g.state === 'playing') {
      const e = bot.fight !== false && hostileInView();
      if (e && bot.fightT < 900) { bot.fightT++; shootAt(e.spheres[e.spheres.length - 1]); continue; }
      bot.fightT = Math.max(0, bot.fightT - 2);
      const wp = path[i], dx = wp.x - p.pos.x, dz = wp.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < (i === path.length - 1 ? tol : 0.4)) { i++; continue; }
      p.yaw = Math.atan2(-dx, -dz); p.pitch = 0;
      const cx = Math.floor(p.pos.x), cz = Math.floor(p.pos.z), ax = Math.floor(p.pos.x + (dx / d) * 1.1), az = Math.floor(p.pos.z + (dz / d) * 1.1);
      const low = nav.low[cz * nav.w + cx] || nav.low[az * nav.w + ax];
      step(low ? ['KeyW', 'KeyC'] : ['KeyW', 'ShiftLeft']);
      if (Math.hypot(p.pos.x - lx, p.pos.z - lz) < 0.01) { if (++still > 150) { path = nav.findPath(p.pos.x, p.pos.z, x, z, agent, 60000); i = 0; still = 0; bot.stuck++; if (!path || bot.stuck > 40) return false; } } else still = 0;
      lx = p.pos.x; lz = p.pos.z;
    }
    return i >= path.length;
  }
  function useThing(t, label) {
    const p = g.player, nav = g.world.nav;
    // stand on a reachable cell close to the thing
    let best = null, bd = 1e9;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.floor(t.pos.x) + dx, z = Math.floor(t.pos.z) + dz; if (!nav.inside(x, z) || !nav.passable(z * nav.w + x, agent)) continue;
      const d = Math.hypot(x + 0.5 - t.pos.x, z + 0.5 - t.pos.z); if (d > (t.range || 3) - 0.9 || d < 0.45) continue;
      if (!g.world.visible({ x: x + 0.5, y: 1.6, z: z + 0.5 }, { x: t.pos.x, y: Math.max(1.3, t.pos.y), z: t.pos.z }) && d > 2.0) continue;
      const pd = Math.hypot(x + 0.5 - p.pos.x, z + 0.5 - p.pos.z) * 0.05 + d; if (pd < bd && nav.findPath(p.pos.x, p.pos.z, x + 0.5, z + 0.5, agent, 60000)) { bd = pd; best = [x + 0.5, z + 0.5]; }
    }
    if (!best) { say(`FAIL no approach to ${label}`); return false; }
    if (!walkTo(best[0], best[1], 0.35)) { say(`FAIL cannot walk to ${label}`); return false; }
    for (let n = 0; n < 30; n++) { aim(t.pos.x, t.pos.y, t.pos.z); step(); }
    aim(t.pos.x, t.pos.y, t.pos.z); g.input.pressed.add('KeyE'); g.interact(g.input); g.input.endFrame();
    say(`used ${label}`); return true;
  }
  const solve = () => { const c = document.querySelector('#term-card'); if (g.state === 'overlay' && c && c._solve) { c._solve(); return true; } if (g.state === 'overlay') g.ui.closeTerminal(); return false; };
  const idle = (n, keys) => { for (let i = 0; i < n && g.state === 'playing'; i++) { const e = hostileInView(); if (e) shootAt(e.spheres[0]); else step(keys || []); } };

  // one planning step toward finishing the current deck; returns a status string
  bot.tick = () => {
    if (g.state !== 'playing') { if (g.state === 'overlay') solve(); return g.state; }
    const o = g.objectives, f = o.flags, p = g.player, W = g.world, I = (k) => W.interactables.find((i) => i.kind === k);
    const deck = W.deck;
    if (deck === 0) {
      if (f.cells + p.inv.cells < 2) { const c = g.pickups.list.find((q) => q.kind === 'cell'); if (!c) { say('FAIL no cell pickup'); return 'fail'; } if (!walkTo(c.x, c.z, 0.5)) { say(`FAIL cell unreachable at ${c.x},${c.z}`); return 'fail'; } idle(20); return 'cell'; }
      if (f.cells < 2) { return useThing(I('generator'), 'generator') ? 'gen' : 'fail'; }
      if (!f.power) { if (!useThing(I('breaker'), 'breaker')) return 'fail'; return solve() ? 'power' : 'fail'; }
      return useThing(I('elevator'), 'elevator') ? 'lift' : 'fail';
    }
    if (deck === 1) {
      if (!p.inv.keys.blue) { const c = g.pickups.list.find((q) => q.kind === 'key_blue'); if (!c || !walkTo(c.x, c.z, 0.5)) { say('FAIL blue key'); return 'fail'; } idle(20); return 'key'; }
      if (!f.lockdown) { const d = W.doors.find((q) => q.lock === 'blue' && q.locked); if (d) return useThing(d, 'blue door') ? 'door' : 'fail'; if (!useThing(I('secterm'), 'secterm')) return 'fail'; return solve() ? 'lockdown' : 'fail'; }
      return useThing(I('elevator'), 'elevator') ? 'lift' : 'fail';
    }
    if (deck === 2) {
      const pump = W.interactables.find((i) => i.kind === 'pump' && !i.primed);
      if (pump) { if (!useThing(pump, 'pump')) return 'fail'; idle(140); return 'pump'; }
      if (!f.ignited) { if (!useThing(I('reactorterm'), 'reactorterm')) return 'fail'; return solve() ? 'ignite' : 'fail'; }
      return useThing(I('elevator'), 'elevator') ? 'lift' : 'fail';
    }
    // command deck
    if (g.boss && !g.boss.dead) {
      const b = g.boss, A = W.pop.arena;
      if (!b.active) { if (!walkTo(A.x + 7, A.z + 7, 1.5)) { say('FAIL arena unreachable'); return 'fail'; } idle(30); return 'arena'; }
      const node = b.nodes.find((n) => !n.dead);
      for (let n = 0; n < 240 && g.state === 'playing'; n++) {
        const e = hostileInView(); const t = node && !node.dead ? node.spheres[0] : b.spheres[1];
        if (e && n % 3 === 0) shootAt(e.spheres[0]); else if (g.world.visible(p.eye, t)) shootAt(t); else { const tx = node && !node.dead ? node.pos.x : A.x + 6, tz = node && !node.dead ? node.pos.z + 3 : A.z + 6; if (!walkTo(tx, tz, 2.5, 300)) step(['KeyA']); }
      }
      return 'boss';
    }
    if (f.bossDead) { const pod = W.interactables.find((i) => i.kind === 'pod' && i.active); return useThing(pod, 'pod') ? 'pod' : 'fail'; }
    idle(30); return 'wait';
  };
  window.bot = bot;
})();
