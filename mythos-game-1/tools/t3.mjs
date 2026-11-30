import { boot, shot, sleep, page, done } from './run.mjs';
const deck = Number(process.argv[2] || 0), seed = Number(process.argv[3] || 4242);
await boot();
await page.evaluate(async ([deck, seed]) => {
  const g = window.__game; g.settings.applyPreset('high'); g.director.peaceful = true; g.invulnerable = true;
  g.run = { seed, deck, deckState: g.freshDeckState() }; g.player = g.resetPlayer(); g.player.inv.weapons = { pistol: true, shotgun: true, rifle: true, railgun: true }; g.player.inv.ammo = { cells: 90, shells: 30, rounds: 200, slugs: 12 };
  await g.loadDeck(deck, null, false);
}, [deck, seed]);
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
// line up one of each robot in front of the player in the biggest room
await page.evaluate(() => {
  const g = window.__game, p = g.player, L = g.world.layout; g.world.setPower(true, true);
  const r = L.rooms.find((r) => ['mess', 'observation', 'lab', 'storage', 'bridge'].includes(r.type)) || L.rooms[0];
  const c = g.world.nav.nearestFree(r.cx * 3, r.cy * 3 + 4, { clearance: 2, crawl: false }); p.pos.set(c[0] + 0.5, 0, c[1] + 0.5); p.yaw = 0; p.pitch = -0.08;
  for (const e of [...g.enemies.list]) { g.entityGroup.remove(e.group); } g.enemies.list.length = 0;
  let i = 0; for (const t of ['crawler', 'drone', 'enforcer']) { const q = g.world.nav.nearestFree(p.pos.x + (i - 1) * 2.4, p.pos.z - 5.5, { clearance: 2, crawl: false }); const e = g.enemies.spawn(t, q[0] + 0.5, q[1] + 0.5, { yaw: 0 }); e.yaw = 0; i++; }
});
await sleep(1500); await shot(`d${deck}-robots`);
for (const w of ['shotgun', 'rifle', 'railgun']) { await page.evaluate((w) => window.__game.player.weapons.equip(w, true), w); await sleep(500); await shot(`d${deck}-weapon-${w}`); }
// let them fight
await page.evaluate(() => { const g = window.__game; g.director.peaceful = false; g.player.weapons.equip('rifle', true); });
await page.mouse.move(640, 360); await sleep(300); await page.evaluate(() => { const p = window.__game.player; p.yaw = 0; p.pitch = -0.05; }); await page.mouse.down(); await sleep(900); await shot(`d${deck}-combat1`); await sleep(1200); await shot(`d${deck}-combat2`); await page.mouse.up();
const st = await page.evaluate(() => { const g = window.__game; return { enemies: g.enemies.list.map((e) => [e.type, e.state, Math.round(e.hp)]), shots: g.player.stats.shots, hits: g.player.stats.hits, proj: g.projectiles.list.length, hp: g.player.hp }; });
console.log(JSON.stringify(st));
await done();
