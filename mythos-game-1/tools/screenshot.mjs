// Dev tool: capture a room on a given deck.
//   node tools/screenshot.mjs <deck 0-3> <seed> <roomType> [yaw] [power 0|1] [preset]
import { boot, shot, sleep, page, done } from './run.mjs';
const [deck = 0, seed = 4242, type = '', yaw = 0.5, power = 1, preset = 'high'] = process.argv.slice(2);
await boot();
await page.evaluate(async ([deck, seed, preset]) => {
  const g = window.__game; g.settings.applyPreset(preset); g.director.peaceful = true; g.invulnerable = true;
  g.run = { seed, deck, deckState: g.freshDeckState() }; g.player = g.resetPlayer(); await g.loadDeck(deck, null, false);
}, [Number(deck), Number(seed), preset]);
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 180000 });
const types = await page.evaluate(([type, yaw, power]) => {
  const g = window.__game, p = g.player, L = g.world.layout, r = L.rooms.find((q) => q.type === type) || L.start;
  const c = g.world.nav.nearestFree(r.cx * 3 + Math.sin(yaw) * r.w, r.cy * 3 + Math.cos(yaw) * r.h, { clearance: 1, crawl: false });
  p.pos.set(c[0] + 0.5, 0, c[1] + 0.5); p.yaw = yaw; p.pitch = -0.04; g.world.setPower(!!power, true);
  return L.rooms.map((q) => q.type).join(' ');
}, [type, Number(yaw), Number(power)]);
console.log('rooms:', types);
await sleep(2000); await shot(`deck${deck}-${type || 'start'}`);
console.log(`saved tools/shots/deck${deck}-${type || 'start'}.png`);
await done();
