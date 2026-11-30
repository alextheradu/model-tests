import { boot, shot, sleep, page, done } from './run.mjs';
await boot();
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(async () => { const g = window.__game; g.settings.applyPreset('high'); g.director.peaceful = true; g.invulnerable = true; await g.newGame(4242); });
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
const view = async (name, type, yaw, pitch, back, opts = {}) => {
  await ev(([type, yaw, pitch, back, opts]) => { const g = window.__game, p = g.player, r = g.world.layout.rooms.find((q) => q.type === type); const c = g.world.nav.nearestFree(r.cx * 3 + Math.sin(yaw) * back, r.cy * 3 + Math.cos(yaw) * back, { clearance: 1, crawl: false }); p.pos.set(c[0] + 0.5, 0, c[1] + 0.5); p.yaw = yaw; p.pitch = pitch; p.flashOn = !!opts.flash; if (opts.power != null) g.world.setPower(opts.power, true); }, [type, yaw, pitch, back, opts]);
  await sleep(opts.wait || 1800); await shot(name);
};
await view('v-mess-sun', 'mess', Math.PI, -0.3, 5, { power: true });
await view('v-mess-sun-dark', 'mess', Math.PI * 0.75, -0.2, 5, { power: false });
await view('v-hydro', 'hydro', Math.PI / 2 + 0.5, -0.1, 5, { power: true });
// pickups close-up
await ev(() => { const g = window.__game, p = g.player; const r = g.world.layout.rooms.find((q) => q.type === 'mess'); let i = 0; for (const k of ['ammo_cells', 'ammo_shells', 'medkit', 'shield', 'scrap', 'key_red', 'cell', 'weapon_shotgun', 'weapon_rifle']) { g.pickups.add(k, p.pos.x - 2.4 + i * 0.6, p.pos.z + 2.2 + (i % 2) * 0.5, 3); i++; } p.yaw = Math.PI; p.pitch = -0.25; });
await sleep(1500); await shot('v-pickups');
await ev(() => { const g = window.__game; g.startEnding(); });
await sleep(5200); await shot('v-ending1'); await sleep(4000); await shot('v-ending2'); await sleep(4000); await shot('v-ending3');
await done();
