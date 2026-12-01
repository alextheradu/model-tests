// Bot balance probe: plays several headless matches and prints aggregate results.
import { Sim } from '../src/sim/sim.js';
import { Match } from '../src/sim/match.js';
import { MAPS, mapId } from '../src/sim/maps/index.js';
const buildMap = MAPS[mapId(process.env.MAP)].build; // MAP=lodge node tools/...
const diff = process.argv[2] || 'normal', N = +(process.argv[3] || 6);
let atk = 0, def = 0, reasons = {}, time = 0, rounds = 0, shots = 0, hits = 0, plants = 0;
for (let seed = 1; seed <= N; seed++) {
  const sim = new Sim(buildMap, { seed: seed * 31 }); sim.initNav();
  const m = new Match(sim, { pickTime: 0, prepTime: 25, postTime: 1, difficulty: diff, winRounds: 3 });
  m.fillBots(); m.start();
  let rs = 0;
  while (!m.over && sim.time < 2500) {
    sim.step(1 / 30);
    for (const e of sim.world.events) {
      if (e.type === 'phase' && e.phase === 'action') rs = sim.time;
      if (e.type === 'spike' && e.state === 'planted') plants++;
      if (e.type === 'roundEnd') { rounds++; if (e.winRole === 0) atk++; else def++; reasons[e.reason] = (reasons[e.reason] || 0) + 1; time += sim.time - rs; }
    }
    sim.world.events.length = 0;
  }
  for (const s of sim.soldiers) { shots += s.shots; hits += s.hitsLanded; }
}
console.log(diff, 'rounds', rounds, 'ATK', atk, 'DEF', def, 'plants', plants, 'avg action s', (time / rounds).toFixed(0), 'hit%', (100 * hits / shots).toFixed(0), JSON.stringify(reasons));
