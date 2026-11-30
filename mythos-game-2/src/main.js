import * as THREE from 'three';
import { Engine, PRESETS } from './view/engine.js';
import { Assets } from './view/assets.js';
import { Materials } from './view/materials.js';
import { MapView } from './view/mapview.js';
import { Sim } from './sim/sim.js';
import { buildTestMap } from './sim/maps/test.js';
import { buildVilla } from './sim/maps/villa.js';
import * as PV from './view/props.js';

async function boot() {
  const engine = new Engine(document.getElementById('game'));
  const assets = new Assets(); await assets.loadCore(PV.PROP_MODEL_FILES || {});
  const materials = new Materials(assets); { const t = performance.now(); materials.initArrays(1); console.log('[t] tex arrays ms', (performance.now() - t).toFixed(0), materials.arrays.kinds.length); }
  const q = new URLSearchParams(location.search);
  const sim = new Sim(q.get('map') === 'test' ? buildTestMap : buildVilla);
  if (q.get('q')) engine.setQuality({ ...PRESETS[q.get('q')], dynRes: false, renderScale: +(q.get('rs') || PRESETS[q.get('q')].renderScale) });
  const mv = new MapView(engine, sim, materials, assets);
  await mv.build((p, s) => { window.__load = [p, s]; });
  console.log('bake ms', mv.bakeMs, 'rays', mv.baker.rays);
  engine.camera.position.set(-3.5, 1.6, 3); engine.camera.rotation.set(-0.1, -0.9, 0);
  window.__g = { engine, sim, mv, THREE, cam(x, y, z, yaw, pitch, fov) { engine.camera.position.set(x, y, z); engine.camera.rotation.set(pitch || 0, yaw || 0, 0); if (fov) { engine.camera.fov = fov; engine.camera.updateProjectionMatrix(); } } };
  let last = performance.now();
  window.__paused = false;
  function loop(t) { if (window.__paused) { last = t; requestAnimationFrame(loop); return; } const dt = Math.min(0.05, (t - last) / 1000); last = t; sim.step(dt); for (const e of sim.world.events) mv.handleEvent(e); sim.world.events.length = 0; mv.update(dt); engine.render(dt); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  window.__ready = true;
}
boot().catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
