import { boot, shot, sleep, page, done } from './run.mjs';
const deck = Number(process.argv[2] || 0), seed = Number(process.argv[3] || 4242);
await boot();
await page.evaluate(async ([deck, seed]) => {
  const g = window.__game; g.settings.applyPreset('high'); g.director.peaceful = true; g.invulnerable = true;
  g.run = { seed, deck, deckState: g.freshDeckState() }; g.player = g.resetPlayer(); g.player.inv.weapons = { pistol: true, shotgun: true, rifle: true, railgun: true }; g.player.inv.ammo = { cells: 90, shells: 30, rounds: 200, slugs: 12 };
  await g.loadDeck(deck, null, false);
}, [deck, seed]);
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
const rooms = await page.evaluate(() => window.__game.world.layout.rooms.map((r) => ({ id: r.id, type: r.type, cx: r.cx * 3, cz: r.cy * 3, w: r.w, h: r.h, win: r.windowSides })));
console.log(rooms.map((r) => `${r.id}:${r.type}${r.win.length ? '[' + r.win.join('') + ']' : ''}`).join(' '));
const view = async (name, x, z, yaw, pitch = 0, opts = {}) => {
  await page.evaluate(([x, z, yaw, pitch, opts]) => { const g = window.__game, p = g.player; const c = g.world.nav.nearestFree(x, z, { clearance: 1, crawl: false }); p.pos.set(c[0] + 0.5, 0, c[1] + 0.5); p.yaw = yaw; p.pitch = pitch; p.vel.set(0, 0, 0); if (opts.flash != null) p.flashOn = opts.flash; if (opts.power != null) g.world.setPower(opts.power, true); if (opts.weapon) p.weapons.equip(opts.weapon, true); }, [x, z, yaw, pitch, opts]);
  await sleep(opts.wait || 1500); await shot(name);
};
const want = (process.argv[4] || '').split(',').filter(Boolean);
let n = 0;
for (const r of rooms) {
  if (want.length && !want.includes(r.type)) continue;
  const off = Math.min(r.w, r.h) * 3 * 0.3;
  const yaw = { W: Math.PI / 2, E: -Math.PI / 2, N: 0, S: Math.PI }[r.win[0]] ?? 0.6;
  await view(`d${deck}-${r.type}-${r.id}-a`, r.cx - Math.sin(yaw) * -off, r.cz - Math.cos(yaw) * -off, yaw, 0, { power: deck === 0 ? n % 2 === 0 : null, flash: false });
  if (process.argv[5]) await view(`d${deck}-${r.type}-${r.id}-b`, r.cx + off, r.cz + off, yaw + 2.4, -0.05, { flash: true });
  n++;
}
const info = await page.evaluate(() => { const g = window.__game; return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, enemies: g.enemies.list.length }; });
console.log(JSON.stringify(info));
await done();
