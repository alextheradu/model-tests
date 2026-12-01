// Headless bot-vs-bot match: validates rules, AI, nav and destruction end to end.
import { Sim } from '../src/sim/sim.js';
import { Match } from '../src/sim/match.js';
import { MAPS, mapId } from '../src/sim/maps/index.js';
const buildMap = MAPS[mapId(process.env.MAP)].build; // MAP=lodge node tools/...
const seed = +(process.argv[2] || 7), diff = process.argv[3] || 'normal';
const sim = new Sim(buildMap, { seed });
sim.initNav();
const m = new Match(sim, { pickTime: 0, prepTime: 25, postTime: 2, difficulty: diff, winRounds: +(process.argv[4] || 3) });
m.fillBots(); m.start();
const dt = 1 / 30; let t0 = performance.now(), steps = 0, ev = {}, shots = 0;
let roundStart = 0;
while (!m.over && sim.time < 3000) {
  sim.step(dt); steps++;
  for (const e of sim.world.events) {
    ev[e.type] = (ev[e.type] || 0) + 1;
    if (e.type === 'roundEnd') { console.log(`R${e.round} ${m.site.name.padEnd(16)} ${e.winRole === 0 ? 'ATK' : 'DEF'} win: ${e.reason.padEnd(22)} t=${(sim.time - roundStart).toFixed(0)}s alive A${m.alive(0)} D${m.alive(1)} score ${e.score}`); }
    if (e.type === 'phase' && e.phase === 'prep') roundStart = sim.time;
  }
  sim.world.events.length = 0;
}
const ms = performance.now() - t0;
console.log('match over winner side', m.winner, 'score', m.score, 'simTime', sim.time.toFixed(0), 'wall ms', ms.toFixed(0), 'ms/step', (ms / steps).toFixed(3));
console.log('events', JSON.stringify(ev));
console.log(sim.soldiers.map(s => `${s.name}(${s.side}) k${s.kills} d${s.deaths} sh${s.shots} h${s.hitsLanded}`).join(' | '));
console.log('surfaces damaged', sim.world.surfaces.filter(s => s.removed > 0 || s.reinforced).length, 'nav nodes', sim.nav.n);
