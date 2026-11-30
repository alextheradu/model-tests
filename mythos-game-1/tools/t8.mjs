import { boot, shot, sleep, page, done } from './run.mjs';
await boot();
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(async () => { const g = window.__game; g.settings.applyPreset('high'); g.director.peaceful = true; g.invulnerable = true; await g.newGame(4242); });
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
// ---- save / resume ---------------------------------------------------------
const before = await ev(() => {
  const g = window.__game, p = g.player;
  for (let i = 0; i < 3; i++) { const e = g.enemies.list[0]; e.takeDamage(9999, { x: e.pos.x, y: 1, z: e.pos.z, nx: 0, ny: 1, nz: 0 }); }
  const it = g.pickups.list.find((q) => q.kind === 'cell'); p.pos.set(it.x, 0, it.z); g.pickups.update(0.5); g.pickups.update(0.5);
  const key = g.pickups.list.find((q) => q.kind === 'key_red'); p.pos.set(key.x, 0, key.z); g.pickups.update(0.5);
  const d = g.world.doors.find((q) => q.lock === 'red'); d.use(g);
  const c = g.world.interactables.find((q) => q.kind === 'container'); c.use(g);
  const gen = g.world.interactables.find((q) => q.kind === 'generator'); gen.use(g);
  p.inv.scrap = 33; p.hp = 71; p.pos.set(gen.pos.x, 0, gen.pos.z); g.hud.map.reveal(p.pos.x, p.pos.z);
  const ok = g.saveNow();
  return { ok, enemies: g.enemies.list.length, items: g.pickups.list.filter((q) => q.id >= 0).length, cells: p.inv.cells, genCells: gen.cells, pos: [p.pos.x, p.pos.z], flags: g.objectives.flags, redOpen: d.unlocked, cOpen: c.open, seen: g.hud.map.seen.reduce((a, b) => a + b, 0) };
});
await ev(() => window.__game.quitToMenu()); await sleep(800);
const cont = await ev(() => !document.querySelector('#btn-continue').classList.contains('hidden') && document.querySelector('#btn-continue small').textContent);
await ev(() => window.__game.continueGame());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
const after = await ev(() => { const g = window.__game, p = g.player; const gen = g.world.interactables.find((q) => q.kind === 'generator'), d = g.world.doors.find((q) => q.lock === 'red'), c = g.world.interactables.find((q) => q.kind === 'container'); return { ok: true, enemies: g.enemies.list.length, items: g.pickups.list.filter((q) => q.id >= 0).length, cells: p.inv.cells, genCells: gen.cells, pos: [p.pos.x, p.pos.z], flags: g.objectives.flags, redOpen: d.unlocked, cOpen: c.open, seen: g.hud.map.seen.reduce((a, b) => a + b, 0), hp: p.hp, scrap: p.inv.scrap, red: !!p.inv.keys.red }; });
console.log('continue label:', cont); console.log('before', JSON.stringify(before)); console.log('after ', JSON.stringify(after));
const same = ['enemies', 'items', 'cells', 'genCells', 'redOpen', 'cOpen', 'seen'].every((k) => JSON.stringify(before[k]) === JSON.stringify(after[k])) && after.hp === 71 && after.scrap === 33 && after.red;
console.log(same ? 'SAVE/RESUME OK' : 'SAVE/RESUME MISMATCH');
// ---- views -------------------------------------------------------------------
const view = async (name, type, yaw, pitch, back, opts = {}) => {
  await ev(([type, yaw, pitch, back, opts]) => { const g = window.__game, p = g.player, r = g.world.layout.rooms.find((q) => q.type === type); const c = g.world.nav.nearestFree(r.cx * 3 + Math.sin(yaw) * back, r.cy * 3 + Math.cos(yaw) * back, { clearance: 1, crawl: false }); p.pos.set(c[0] + 0.5, 0, c[1] + 0.5); p.yaw = yaw; p.pitch = pitch; p.flashOn = !!opts.flash; if (opts.power != null) g.world.setPower(opts.power, true); if (opts.preset) g.settings.applyPreset(opts.preset); }, [type, yaw, pitch, back, opts]);
  await sleep(opts.wait || 1800); await shot(name);
};
await view('v-hydro-planet', 'hydro', Math.PI / 2, 0.05, 3, { power: true });
await view('v-mess-sun', 'mess', Math.PI, -0.25, 4, { power: true });
await view('v-mess-sun-dark', 'mess', Math.PI * 0.8, -0.15, 4, { power: false });
await view('v-flash', 'storage', 0.4, -0.05, 2, { power: false, flash: true });
await view('v-ultra', 'generator', 0.6, -0.05, 5, { power: true, preset: 'ultra', wait: 4000 });
await ev(() => { const g = window.__game; g.settings.applyPreset('high'); g.startEnding(); });
await sleep(4500); await shot('v-ending1'); await sleep(7000); await shot('v-ending2');
await page.waitForFunction(() => window.__game.state === 'victory', null, { timeout: 240000 }); await sleep(1500); await shot('v-victory');
await done();
