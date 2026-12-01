import { Sim } from '../src/sim/sim.js';
import { Nav, gateClosed, E_VAULT, E_DROP } from '../src/sim/nav.js';
import { MAPS, mapId } from '../src/sim/maps/index.js';
const buildMap = MAPS[mapId(process.env.MAP)].build; // MAP=lodge node tools/...
const sim = new Sim(buildMap, { seed: 1 });
let t = performance.now();
const nav = sim.nav = new Nav(sim);
console.log('nav build ms', (performance.now() - t).toFixed(0), 'nodes', nav.n, 'gates', nav.gates.size);
const lv = {}; for (let i = 0; i < nav.n; i++) { const k = Math.round(nav.Y[i] / 3.2); lv[k] = (lv[k] || 0) + 1; } console.log('by level', lv);
for (const site of sim.map.sites) {
  const b = nav.nearest(site.x + 0.8, site.y, site.z + 0.8);
  const res = [];
  for (let g = 0; g < 4; g++) {
    const sp = sim.map.spawns[0].filter(s => s.group === g)[0];
    const a = nav.nearest(sp.x, sp.y, sp.z);
    t = performance.now(); const p = nav.path(a, b, {}); const ms = performance.now() - t;
    if (!p) { res.push('NOPATH'); continue; }
    let d = 0, v = 0, dr = 0, gt = 0; for (const e of p) { d += nav.EC[e]; if (nav.ET[e] === E_VAULT) v++; if (nav.ET[e] === E_DROP) dr++; if (nav.gates.has(e) && gateClosed(nav.gates.get(e))) gt++; }
    res.push(`${d.toFixed(0)}m v${v} d${dr} g${gt} ${ms.toFixed(1)}ms`);
  }
  console.log(site.name.padEnd(16), res.join(' | '));
}
// rooms reachability
const miss = [];
for (const r of sim.map.rooms) { const id = nav.randomIn(r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, r.y, sim.rng); if (id < 0) miss.push(r.name); }
console.log('rooms without nodes:', miss.join(', ') || 'none');
