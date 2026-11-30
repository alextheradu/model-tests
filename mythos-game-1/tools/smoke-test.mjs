// End-to-end smoke test: boots the game headless and lets the autopilot play
// every deck through to the extraction cinematic. Usage: npm test [-- seed]
import fs from 'node:fs';
import { boot, shot, sleep, page, errors, done } from './run.mjs';
const seed = Number(process.argv[2] || 4242), shots = process.argv.includes('--shots');
await boot();
await page.addScriptTag({ content: fs.readFileSync(new URL('./bot.js', import.meta.url), 'utf8') });
await page.evaluate((seed) => { const g = window.__game; g.settings.applyPreset('low'); g.invulnerable = true; return g.newGame(seed); }, seed);
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 180000 });
const arm = () => page.evaluate(() => { const p = window.__game.player; p.inv.weapons = { pistol: true, shotgun: true, rifle: true, railgun: true }; p.inv.ammo = { cells: 96, shells: 36, rounds: 216, slugs: 15 }; p.weapons.equip('rifle', true); });
await arm();
let deck = 0, ok = true, ticks = 0; const t0 = Date.now();
while (ticks++ < 400) {
  const r = await page.evaluate(() => { const g = window.__game; const s = window.bot.tick(); const log = window.bot.log.splice(0); return { s, log, state: g.state, deck: g.run ? g.run.deck : -1, steps: window.bot.steps, kills: g.player.stats.kills, dmg: Math.round(g.player.stats.damageTaken), enemies: g.enemies ? g.enemies.list.length : 0 }; });
  for (const l of r.log) console.log(`  [deck ${r.deck}] ${l}`);
  if (r.s === 'fail') { ok = false; if (shots) await shot('fail'); break; }
  if (r.state === 'transition' || r.state === 'cinematic') {
    if (r.state === 'cinematic') { console.log(`  extraction launched after ${r.steps} sim steps, ${r.kills} kills`); await page.waitForFunction(() => window.__game.state === 'victory', null, { timeout: 120000 }); if (shots) await shot('victory'); break; }
    await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 400000 });
    deck++; console.log(`deck ${deck} reached (${r.steps} sim steps, ${r.kills} kills, ${r.dmg} potential damage)`); await arm(); await page.evaluate(() => { window.bot.stuck = 0; });
    if (shots) { await sleep(800); await shot('deck' + deck); }
  }
  if (r.s === 'boss' && ticks % 5 === 0) { const b = await page.evaluate(() => { const b = window.__game.boss; return b ? { hp: Math.round(b.hp), phase: b.phase, nodes: b.nodesAlive } : null; }); console.log('  boss', JSON.stringify(b)); await arm(); }
}
const final = await page.evaluate(() => { const g = window.__game; return { state: g.state, stats: g.player.stats, save: !!localStorage.getItem('echo-protocol/save/v1') }; });
const bad = errors.filter((e) => !/GL Driver|GPU stall/.test(e));
console.log(JSON.stringify(final), `${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log(ok && final.state === 'victory' && !bad.length ? 'SMOKE TEST PASSED' : `SMOKE TEST FAILED (${bad.length} console errors)`);
await done();
process.exit(ok && final.state === 'victory' && !bad.length ? 0 : 1);
