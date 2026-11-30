// First-person mock for the viewmodel, driven by the real sim.
//   &w=ar_sentinel&w2=p_guardian&op=talon&sight=holo&barrel=..&grip=..&under=..&dbg=1 (external view of the rig)
// Script API: window.__fp = { s, sim, vm, B, set({fire,ads,sprint,reload,melee,gadget,ability,slot,fwd,yaw,pitch,stance,lean}), run(sec), paused }
import * as THREE from 'three';
import { Sim } from '../sim/sim.js';
import { MapBuilder } from '../sim/mapbuilder.js';
import { B } from '../sim/soldier.js';
import { GeoBatch } from '../view/geo.js';
import { ViewModel } from '../view/viewmodel.js';

function buildRoom(world) {
  const b = new MapBuilder(world, 'fp');
  b.box(-12, -0.5, -14, 12, 0, 6, 'concrete_floor');
  b.box(-12, 0, -14.3, 12, 4, -14, 'paint_grey'); b.box(-12.3, 0, -14, -12, 4, 6, 'paint_warm'); b.box(12, 0, -14, 12.3, 4, 6, 'paint_warm');
  for (let i = 0; i < 5; i++) b.box(-6 + i * 3 - 0.3, 0, -9 - (i % 2) * 2, -6 + i * 3 + 0.3, 1.7, -8.8 - (i % 2) * 2, i % 2 ? 'metal_red' : 'target_paper');
  b.box(-3, 0, -5, -1.5, 0.9, -4.4, 'wood_oak'); b.box(2, 0, -6, 2.8, 0.8, -5.2, 'metal_dark');
  b.spawn(0, 0, 0, 0, 0); b.spawn(1, 0, 0, -10, 0);
  return b.map;
}

export async function setupFP(engine, materials, q, info) {
  const sim = new Sim(buildRoom, { seed: 5 });
  const s = sim.addSoldier(0, q.get('op') || 'talon', 'player', false);
  const att = { sight: q.get('sight') || 'reflex', barrel: q.get('barrel') || 'none', grip: q.get('grip') || 'none', under: q.get('under') || 'none' };
  s.setLoadout(q.get('w') || 'ar_sentinel', q.get('w2') || 'p_guardian', att, { sight: q.get('sight2') || 'iron', barrel: q.get('barrel2') || 'none' });
  s.resetForRound(); sim.placeSoldier(s, { x: 0, y: 0, z: 0, yaw: 0 }); sim.localSoldier = s;
  if (q.get('ammo')) s.weapons[0].ammo = +q.get('ammo');
  const batch = new GeoBatch();
  for (const v of sim.map.visuals) if (v.t === 'box') batch.box(v.mat, 0, v.x0, v.y0, v.z0, v.x1, v.y1, v.z1, {});
  const st = batch.build(materials); engine.scene.add(st);
  st.traverse(o => { if (o.isMesh) { const a = o.geometry.attributes.aBake; for (let i = 0; i < a.count; i++) a.setXYZW(i, 0.9, 0.9, 0.95, 0.5); a.needsUpdate = true; } });
  engine.setSun({ x: 0.3, y: 0.8, z: 0.5 }, 0xfff1dc, 2.2, { x0: -12, z0: -14, x1: 12, z1: 6 });
  engine.scene.background = new THREE.Color(0x6a7684);
  const vm = new ViewModel(engine, materials, null);
  vm.setLoadout(s); vm.setLight(0.9, 0.9, 0.95, 0.6, +(q.get('sun') ?? 0.6));
  const dbg = q.get('dbg');
  if (dbg) { engine.scene.add(vm.rig); vm.rig.position.set(0, 1.6, 0); }
  const cam = engine.camera, look = { dyaw: 0, dpitch: 0 }, eye = { x: 0, y: 0, z: 0 };
  const baseFov = 75;
  const st8 = { paused: false };
  const dc = { a: +(q.get('da') || 0.6), d: +(q.get('dd') || 0.9), h: +(q.get('dh') || 0.25), t: [0.05, -0.12, -0.35] };
  function frame(dt) {
    const py = s.cmd.yaw, pp = s.cmd.pitch;
    sim.step(dt);
    // consume recoil like the real controller would
    s.cmd.pitch += s.kickV; s.cmd.yaw += s.kickH; s.kickV = 0; s.kickH = 0;
    for (const ev of sim.world.events) if (ev.id === s.id || ev.id === undefined) vm.onEvent(ev);
    sim.world.events.length = 0;
    look.dyaw = s.cmd.yaw - py; look.dpitch = s.cmd.pitch - pp;
    vm.update(dt, s, look, { bob: true });
    if (dbg) {
      cam.position.set(dc.t[0] + Math.sin(dc.a) * dc.d, 1.6 + dc.t[1] + dc.h, dc.t[2] + Math.cos(dc.a) * dc.d); cam.lookAt(dc.t[0], 1.6 + dc.t[1], dc.t[2]); cam.fov = 40; cam.updateProjectionMatrix();
    } else {
      s.eye(eye); cam.position.set(eye.x, eye.y, eye.z); cam.rotation.set(s.pitch, s.yaw, -s.lean * 0.14, 'YXZ');
      const f = 2 * Math.atan(Math.tan(baseFov * Math.PI / 360) / vm.zoom) * 180 / Math.PI;
      if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    }
    cam.updateMatrixWorld(true);
    const w = s.weapon;
    info.textContent = `${w.id} ammo ${w.ammo}/${w.reserve} ads ${s.ads.toFixed(2)} reload ${w.reloading ? (1 - w.reloadT / w.reloadDur).toFixed(2) : '-'} zoom ${vm.zoom.toFixed(2)} vfov ${engine.viewCamera.fov.toFixed(1)}`;
  }
  const api = {
    s, sim, vm, B, st: st8,
    set(o) {
      const c = s.cmd; let b = c.buttons;
      const bit = (k, m) => { if (o[k] !== undefined) b = o[k] ? (b | m) : (b & ~m); };
      bit('fire', B.FIRE); bit('ads', B.ADS); bit('sprint', B.SPRINT); bit('reload', B.RELOAD); bit('melee', B.MELEE); bit('gadget', B.GADGET); bit('ability', B.ABILITY); bit('use', B.USE); bit('jump', B.JUMP); bit('mode', B.MODE);
      c.buttons = b;
      for (const k of ['slot', 'fwd', 'right', 'yaw', 'pitch', 'stance', 'lean']) if (o[k] !== undefined) c[k] = o[k];
    },
    run(sec) { st8.paused = true; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) frame(1 / 60); },
    cam(a, d, h, t) { dc.a = a; dc.d = d; dc.h = h; if (t) dc.t = t; frame(1 / 240); },
    muzzle() { const v = new THREE.Vector3(); vm.muzzleWorld(v); return [v.x, v.y, v.z]; },
  };
  window.__fp = api;
  return (t, dt) => { if (!st8.paused) frame(dt); };
}
