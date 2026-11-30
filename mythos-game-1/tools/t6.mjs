import { boot, page, done } from './run.mjs';
await boot();
const seeds = process.argv.slice(2).map(Number);
const res = await page.evaluate(async (seeds) => {
  const g = window.__game, out = [];
  g.settings.applyPreset('low'); g.invulnerable = true; g.director.peaceful = true;
  for (const seed of seeds) for (let deck = 0; deck < 4; deck++) {
    try {
      g.run = { seed, deck, deckState: g.freshDeckState() }; g.player = g.resetPlayer();
      const t = performance.now(); await g.loadDeck(deck, null, false);
      out.push(`seed ${seed} deck ${deck}: ok ${Math.round(performance.now() - t)}ms enemies=${g.enemies.list.length} items=${g.pickups.list.length} interact=${g.world.interactables.length}`);
    } catch (e) { out.push(`seed ${seed} deck ${deck}: ERROR ${e.message}\n${(e.stack || '').split('\n').slice(0, 5).join('\n')}`); g.state = 'menu'; }
  }
  return out;
}, seeds);
console.log(res.join('\n'));
await done();
