// Dev harness: lays props out through the real MapBuilder / MapView pipeline so
// geometry, materials, colliders and baked lighting can be inspected.
//   /preview-props.html?kinds=sofa,armchair      explicit list
//   /preview-props.html?set=living|kitchen|rooms|utility|exterior|training|models|all
//   &indoor=1   lamp-lit room instead of the sunlit pad      &cols=6  grid width
import * as THREE from 'three';
import { Engine, PRESETS } from '../view/engine.js';
import { Assets } from '../view/assets.js';
import { Materials } from '../view/materials.js';
import { MapView } from '../view/mapview.js';
import { Sim } from '../sim/sim.js';
import { MapBuilder } from '../sim/mapbuilder.js';
import { PROPS } from '../sim/props.js';
import { PROP_MODEL_FILES, PROP_MODELS } from '../view/props.js';
import { living } from '../view/props/living.js';
import { kitchen } from '../view/props/kitchen.js';
import { rooms } from '../view/props/rooms.js';
import { utility } from '../view/props/utility.js';
import { exterior } from '../view/props/exterior.js';
import { training } from '../view/props/training.js';

const SETS = { living: Object.keys(living), kitchen: Object.keys(kitchen), rooms: Object.keys(rooms), utility: Object.keys(utility), exterior: Object.keys(exterior), training: Object.keys(training), models: Object.keys(PROP_MODELS) };
SETS.all = Object.keys(PROPS);
const q = new URLSearchParams(location.search);
const kinds = (q.get('kinds') ? q.get('kinds').split(',') : SETS[q.get('set') || 'living']).filter(k => PROPS[k]);
const indoor = q.get('indoor') === '1', cols = +(q.get('cols') || 6);
const layout = [];

function buildMap(world) {
  const b = new MapBuilder(world, 'preview');
  const m = b.map;
  m.env = { hdr: 'blouberg_sunrise_2_1k', sunDir: { x: -0.5, y: 0.7, z: 0.55 }, sunIntensity: 3.2, sunBake: 3.2 };
  // grid layout: rows along -Z, each cell sized to the largest prop in its row
  let x = 0, z = 0, rowD = 0, n = 0, maxX = 0;
  for (const k of kinds) {
    const s = PROPS[k].s, cw = Math.max(1.4, s[0] + 0.9), cd = Math.max(1.4, s[2] + 0.9);
    if (n === cols) { x = 0; z -= rowD + 0.3; rowD = 0; n = 0; }
    layout.push({ kind: k, x: x + cw / 2, z: z - cd / 2, s, y: 0 });
    x += cw; rowD = Math.max(rowD, cd); n++; maxX = Math.max(maxX, x);
  }
  const z1 = 3, z0 = z - rowD - 2, x0 = -2, x1 = maxX + 2;
  m.bounds = { x0: x0 - 4, z0: z0 - 4, x1: x1 + 4, z1: z1 + 4 };
  b.box(x0 - 30, -0.5, z0 - 30, x1 + 30, 0, z1 + 30, 'grass', { sim: 'grass' });
  if (indoor) {
    b.room('PREVIEW', x0, z0, x1, z1, 0, 3.2);
    b.slab(x0, z0, x1, z1, 0.02, 0.1, 'wood_floor', 'concrete');
    b.slab(x0 - 0.2, z0 - 0.2, x1 + 0.2, z1 + 0.2, 3.4, 0.2, 'roof', 'ceiling');
    b.wall(2, z0, x0, x1, 0, 3.2, { matA: 'paint_warm', matB: 'stucco', thick: 0.3 });
    b.wall(0, x0, z0, z1, 0, 3.2, { matA: 'paint_warm', matB: 'stucco', thick: 0.3 });
    b.wall(0, x1, z0, z1, 0, 3.2, { matA: 'stucco', matB: 'paint_grey', thick: 0.3, openings: [{ at: (z0 + z1) / 2, w: Math.min(6, z1 - z0 - 2), sill: 0.6, head: 2.6, type: 'window' }] });
    for (let lx = x0 + 2; lx < x1; lx += 3.5) for (let lz = z0 + 2; lz < z1; lz += 3.5) b.light(lx, 3.16, lz, { intensity: 4, range: 7 });
  } else {
    b.outside();
    b.slab(x0, z0, x1, z1, 0.02, 0.1, q.get('floor') || 'concrete_floor', 'concrete');
    b.wall(2, z0, x0, x1, 0, 3, { matA: 'paint_grey', matB: 'stucco', thick: 0.3 });
  }
  let i = 0;
  for (const L of layout) {
    const wall = /^(tv|painting|mirror|whiteboard|kitchen_upper|curtain|wall_clock|towel_rack|range_hood)$/.test(L.kind);
    const y = L.kind === 'kitchen_upper' ? 1.45 : L.kind === 'range_hood' ? 1.6 : L.kind === 'pipes' || L.kind === 'duct' ? 1.2 : wall && L.kind !== 'curtain' ? 1.0 : 0.02;
    let o = {};
    try { o = JSON.parse(q.get('o') || '{}'); } catch (e) { /* ignore */ }
    if (L.kind === 'kitchen_counter' && i % 2 === 0 && o.sink === undefined) o = { ...o, sink: true };
    L.y = y;
    b.prop(L.kind, L.x, y, L.z, +(q.get('rot') || 0), o);
    i++;
  }
  b.spawn(0, 1, 0.02, 2, 0);
  return m;
}

async function boot() {
  const engine = new Engine(document.getElementById('game'));
  engine.setQuality({ ...PRESETS[q.get('q') || 'high'], dynRes: false });
  const assets = new Assets(); await assets.loadCore(PROP_MODEL_FILES);
  const materials = new Materials(assets);
  const sim = new Sim(buildMap);
  const mv = new MapView(engine, sim, materials, assets);
  await mv.build(() => { });
  let tris = 0; mv.root.traverse(o => { if (o.isMesh && o.geometry.index) tris += o.geometry.index.count / 3; });
  console.log('[t] props', kinds.length, 'tris', tris, 'bake ms', Math.round(mv.bakeMs));
  const cam = engine.camera;
  const look = (x, y, z, tx, ty, tz, fov) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); } };
  // Frame prop i (or kind name) from the front-right.
  const focus = (id, az = 0.6, el = 0.35, dist = 0) => {
    const L = typeof id === 'number' ? layout[id] : layout.find(l => l.kind === id); if (!L) return null;
    const r = dist || Math.max(1.3, Math.hypot(L.s[0], L.s[1], L.s[2]) * 1.15), ty = L.y + L.s[1] * 0.5;
    look(L.x + Math.sin(az) * Math.cos(el) * r, ty + Math.sin(el) * r, L.z + Math.cos(az) * Math.cos(el) * r, L.x, ty, L.z, 45);
    return L.kind;
  };
  const cx = layout.reduce((a, l) => a + l.x, 0) / layout.length, cz = layout.reduce((a, l) => a + l.z, 0) / layout.length;
  look(cx, 5, 6, cx, 0.5, cz, 55);
  // triangle count of a single prop kind (built in isolation)
  const trisOf = async (kind) => { const { GeoBatch, Shape } = await import('../view/geo.js'); const { buildProp } = await import('../view/props.js'); const b = new GeoBatch(); const s = PROPS[kind].s; buildProp(new Shape(b), kind, s[0], s[1], s[2], {}, null); let t = 0; for (const bk of b.buckets.values()) t += bk.idx.length / 3; return t; };
  window.__p = { engine, sim, mv, THREE, layout, look, focus, trisOf, kinds };
  let last = performance.now();
  function loop(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; mv.update(dt); engine.render(dt); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  window.__ready = true;
}
boot().catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
