// Drone and map-opening check: the drone must hop, climb every staircase and get through
// every door and doorway of a map (closed doors are pushed open). A doorway that fails here
// usually has a prop standing in it, which blocks soldiers too.
//   node tools/drone-test.mjs            (MAP=lodge node tools/drone-test.mjs for another map)
import { Sim } from '../src/sim/sim.js';
import { Match } from '../src/sim/match.js';
import { B } from '../src/sim/soldier.js';
import { damageSoldier } from '../src/sim/combat.js';
import { MAPS, mapId } from '../src/sim/maps/index.js';
const id = mapId(process.env.MAP);
const sim = new Sim(MAPS[id].build, { seed: 5 }); sim.initNav();
const m = new Match(sim, { pickTime: 0, prepTime: 6000, postTime: 2, difficulty: 'normal', winRounds: 3 });
const me = m.addPlayer('ME', 0); m.start(); // no bots: defenders would shoot the drone
const dt = 1 / 60; const step = (n) => { for (let i = 0; i < n; i++) sim.step(dt); };
let fails = 0; const bad = (...a) => { fails++; console.log('FAIL', ...a); };
step(5);
console.log('map', sim.map.name, '| phase', m.phase);
// nobody can be hurt during the preparation phase
if (damageSoldier(sim, me, 80, null, 1, 'test') !== 0 || me.hp !== 100) bad('damage was dealt during the preparation phase');
// deploy the drone and hop
me.cmd.buttons = B.TOOL; step(1); me.cmd.buttons = 0; step(20);
const d = sim.entities.find(e => e.type === 'drone' && e.owner === me);
if (!d) { bad('no drone'); process.exit(1); }
const y0 = d.y; let top = y0; me.cmd.buttons = B.JUMP; step(1); me.cmd.buttons = 0; for (let i = 0; i < 40; i++) { step(1); top = Math.max(top, d.y); }
console.log('drone hop height', (top - y0).toFixed(2), 'm'); if (top - y0 < 0.3) bad('drone cannot jump');
// stairs
for (const st of sim.map.stairs || []) {
  const { x0, z0, x1, z1, yBottom: yb, yTop: yt, dir } = st, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, off = -0.35;
  const sx = dir === 0 ? x0 + off : dir === 1 ? x1 - off : cx, sz = dir === 2 ? z0 + off : dir === 3 ? z1 - off : cz;
  d.x = sx; d.z = sz; d.y = yb + 0.02; d.vx = d.vz = d.vy = 0; d.onGround = false;
  me.cmd.yaw = dir === 0 ? -Math.PI / 2 : dir === 1 ? Math.PI / 2 : dir === 2 ? Math.PI : 0; me.cmd.fwd = 1;
  let ok = false; for (let i = 0; i < 600 && d.alive; i++) { step(1); if (d.y >= yt - 0.01) { ok = true; break; } }
  me.cmd.fwd = 0; step(5);
  if (!ok) bad(`stairs ${yb} -> ${yt} at x ${cx.toFixed(1)} z ${cz.toFixed(1)}: drone stuck at y ${d.y.toFixed(2)} (x ${d.x.toFixed(2)} z ${d.z.toFixed(2)})`);
}
console.log('staircases tested', (sim.map.stairs || []).length);
// doors and doorways, from both sides
const openings = [];
for (const dr of sim.map.doors) openings.push({ kind: 'door #' + dr.id, axis: dr.axis, n: dr.n, c: (dr.a + dr.b) / 2, y: dr.y0, ref: dr });
for (const s of sim.map.slots) if (s.kind === 'door') openings.push({ kind: 'doorway #' + s.id + (s.surface.present ? ' (barricaded)' : ''), axis: s.axis, n: s.n, c: s.axis === 0 ? s.z : s.x, y: s.y0 });
let n = 0;
for (const o of openings) {
  for (const side of [-1, 1]) {
    const sx = o.axis === 0 ? o.n + side * 0.7 : o.c, sz = o.axis === 0 ? o.c : o.n + side * 0.7;
    const g = sim.world.groundBelow(sx, sz, 0.13, o.y + 0.6, 1.4);
    if (g === -Infinity || Math.abs(g - o.y) > 0.3) { if (g !== -Infinity) bad(o.kind, 'has something', (g - o.y).toFixed(2), 'm tall standing right at it, at x', sx.toFixed(1), 'z', sz.toFixed(1)); continue; }
    if (sim.world.boxBlocked(sx - 0.13, g + 0.03, sz - 0.13, sx + 0.13, g + 0.2, sz + 0.13)) { bad(o.kind, 'is blocked right at the opening, at x', sx.toFixed(1), 'z', sz.toFixed(1)); continue; }
    d.x = sx; d.z = sz; d.y = g + 0.01; d.vx = d.vz = d.vy = 0; d.onGround = false;
    me.cmd.yaw = o.axis === 0 ? (side < 0 ? -Math.PI / 2 : Math.PI / 2) : (side < 0 ? Math.PI : 0); me.cmd.fwd = 1;
    let ok = false; for (let i = 0; i < 150; i++) { step(1); const p = o.axis === 0 ? d.x : d.z; if ((p - o.n) * side < -0.45) { ok = true; break; } }
    me.cmd.fwd = 0; step(3); n++;
    if (!ok) bad(o.kind, 'axis', o.axis, 'from side', side, ': drone stopped at', d.x.toFixed(2), d.y.toFixed(2), d.z.toFixed(2));
    if (o.ref && o.ref.open) sim.toggleDoor(o.ref);
  }
}
console.log('door and doorway passes tested', n, '| doors', sim.map.doors.length, '| failures', fails);
process.exit(fails ? 1 : 0);
