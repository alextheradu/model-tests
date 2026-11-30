import { boot, page, sleep, shot, done } from './run.mjs';
await boot('x=1');            // no debug flag: exercise the real pointer-lock + audio paths
await page.click('#btn-settings'); await sleep(200); await page.click('#s-preset button[data-v="low"]'); await page.click('#btn-sback');
await page.click('#btn-new');
await page.waitForFunction(() => window.__game.state === 'playing' || window.__game.state === 'paused', null, { timeout: 200000 });
await sleep(1500);
let r = await page.evaluate(() => { const g = window.__game; return { state: g.state, locked: g.input.locked, audio: g.audio.ctx && g.audio.ctx.state, hint: !document.querySelector('#clicktolock').classList.contains('hidden') }; });
console.log('after new game', JSON.stringify(r));
if (!r.locked) { await page.mouse.click(640, 300); await sleep(900); r = await page.evaluate(() => { const g = window.__game; return { state: g.state, locked: g.input.locked }; }); console.log('after canvas click', JSON.stringify(r)); }
// every sound effect, loops and all music modes
page.on('console', (m) => { if (m.text().startsWith('T:')) console.log(m.text()); });
const res = await page.evaluate(async () => {
  const g = window.__game, a = g.audio, errs = []; const names = [];
  const src = await (await fetch('src/audio/audio.js')).text(); for (const m of src.matchAll(/^  (\w+)\(a, d/gm)) names.push(m[1]);
  console.log('T: names ' + names.length);
  for (const n of names) { try { a.last = {}; a.play(n, { pos: { x: g.player.pos.x + 2, y: 1, z: g.player.pos.z } }); a.last = {}; a.play(n); } catch (e) { errs.push(n + ': ' + e.message); } }
  console.log('T: loops');
  for (const k of ['drone', 'enforcer', 'boss', 'reactor', 'x']) { try { a.loop('t' + k, g.player.pos, k); } catch (e) { errs.push('loop ' + k + ': ' + e.message); } }
  for (const m of ['explore', 'boss', 'menu', 'none', 'explore']) { console.log('T: music ' + m); try { a.setMusic(m); a.setIntensity(1); for (let i = 0; i < 12; i++) { a.update(0.05); await new Promise((r) => setTimeout(r, 5)); } } catch (e) { errs.push('music ' + m + ': ' + e.message); } }
  a.stopAllLoops();
  return { n: names.length, errs, state: a.ctx.state };
});
console.log('audio', JSON.stringify(res));
// movement through the real input events
await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
const mv = await page.evaluate(() => { const g = window.__game; return { pos: g.player.pos.toArray().map((v) => +v.toFixed(2)), start: [g.world.pop.start.x, g.world.pop.start.z], state: g.state }; });
console.log('moved', JSON.stringify(mv));
await page.keyboard.press('Escape'); await sleep(500);
console.log('after esc', await page.evaluate(() => window.__game.state));
await done();
