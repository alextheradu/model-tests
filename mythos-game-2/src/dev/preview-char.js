// Character system test harness: a row of soldiers in different states.
import * as THREE from 'three';
import { Engine, PRESETS } from '../view/engine.js';
import { Assets } from '../view/assets.js';
import { Materials } from '../view/materials.js';
import { GeoBatch, Shape } from '../view/geo.js';
import { CharacterView } from '../view/character.js';

const params = new URLSearchParams(location.search);

function standInRifle(materials, i, pistol) {
  const b = new GeoBatch(), sh = new Shape(b);
  if (pistol) {
    sh.rbox('gunmetal', 0, 0.035, -0.06, 0.03, 0.035, 0.2, 0.004); sh.box('polymer', 0, -0.045, 0.012, 0.03, 0.11, 0.045, { rx: 0.25 });
  } else {
    sh.rbox('gunmetal', 0, 0.035, -0.08, 0.045, 0.07, 0.36, 0.006);       // receiver
    sh.cyl('gun_steel', 0, 0.04, -0.47, 0.011, 0.42, { axis: 'z', seg: 8 }); // barrel
    sh.rbox('polymer', 0, 0.035, -0.36, 0.05, 0.055, 0.26, 0.008);         // handguard
    sh.rbox('polymer', 0, 0.02, 0.2, 0.04, 0.09, 0.24, 0.008);             // stock
    sh.box('polymer', 0, -0.055, 0.012, 0.032, 0.11, 0.045, { rx: 0.3 });   // grip
    sh.box('gunmetal', 0, -0.08, -0.11, 0.028, 0.16, 0.055, { rx: -0.12 }); // mag
    sh.box('gunmetal', 0, 0.095, -0.1, 0.03, 0.04, 0.07);                   // optic
  }
  const group = b.buildDynamic(materials, 'weap' + i, { own: true });
  const handL = new THREE.Object3D(); handL.position.set(0, pistol ? -0.03 : 0.0, pistol ? 0.0 : -0.33); group.add(handL);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.04, pistol ? -0.17 : -0.68); group.add(muzzle);
  return { group, anchors: { handL, muzzle } };
}

function mk(o) {
  return Object.assign({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, height: 1.8, stance: 0, lean: 0, vx: 0, vz: 0, speed: 0, moving: false, sprinting: false, onGround: true, ads: 0, alive: true, vault: null, meleeT: 0, throwT: 0, useT: 0, tool: null, weapon: { reloading: false } }, o);
}
const vel = (s, f, r, sp) => { const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw); s.vx = (-sy * f + cy * r) * sp; s.vz = (-cy * f - sy * r) * sp; s.speed = Math.hypot(f, r) * sp; s.moving = s.speed > 0.2; };

async function boot() {
  const engine = new Engine(document.getElementById('game'));
  engine.setQuality(PRESETS[params.get('q') || 'low']);
  const assets = new Assets(); await assets.loadCore();
  const materials = new Materials(assets);
  let build = null;
  try { const m = await import(/* @vite-ignore */ '../view/weaponmodels.js'); build = m.buildWeaponModel || null; } catch (e) { build = null; }
  if (params.get('standin')) build = null;
  const scene = engine.scene;
  scene.background = new THREE.Color(0x8a97a6);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x6a6258, 0.9));
  engine.setSun({ x: 0.45, y: 0.8, z: 0.6 }, 0xfff1dc, 2.6, { x0: -12, z0: -12, x1: 12, z1: 12 });
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7d7f80'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#5c5e60'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); g.strokeStyle = '#6d6f70'; g.lineWidth = 1; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(40, 40); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const OPS = ['talon', 'ram', 'cinder', 'bulwark', 'static', 'argus'];
  const WEAPS = { talon: 'smg_wasp', ram: 'ar_harrier', cinder: 'ar_sentinel', bulwark: 'sg_breacher', static: 'smg_wasp', argus: 'smg_thumper' };
  // name, op, initial fields, per-tick driver
  const defs = [
    ['idle', 'talon', {}, null],
    ['walk', 'ram', {}, (s) => vel(s, 1, 0, 3.5)],
    ['sprint', 'cinder', { sprinting: true }, (s) => vel(s, 1, 0, 5.4)],
    ['strafeR', 'bulwark', {}, (s) => vel(s, 0, 1, 3.3)],
    ['back', 'static', {}, (s) => vel(s, -1, 0, 3.0)],
    ['crouch', 'argus', { height: 1.2, stance: 1 }, null],
    ['crouchwalk', 'talon', { height: 1.2, stance: 1 }, (s) => vel(s, 1, 0, 1.9)],
    ['prone', 'ram', { height: 0.55, stance: 2 }, null],
    ['leanL', 'cinder', { lean: -1, ads: 1 }, null],
    ['leanR', 'bulwark', { lean: 1, ads: 1 }, null],
    ['aimup', 'static', { pitch: 0.7, ads: 1 }, null],
    ['aimdown', 'argus', { pitch: -0.7, ads: 1 }, null],
    ['firing', 'talon', { ads: 1 }, (s, ch, t, dt, st) => { st.acc = (st.acc || 0) + dt; if (st.acc > 0.09) { st.acc = 0; ch.onEvent({ type: 'shot', pellets: 1 }); } }],
    ['pistol', 'ram', { ads: 1 }, null],
    ['dead', 'cinder', {}, (s, ch, t, dt, st) => { if (!st.done && t > 0.3) { st.done = true; ch.onEvent({ type: 'hit', x: s.x, y: 1.3, z: s.z - 1 }); ch.onEvent({ type: 'kill' }); } }],
    ['deadfront', 'bulwark', {}, (s, ch, t, dt, st) => { if (!st.done && t > 0.3) { st.done = true; ch.onEvent({ type: 'hit', x: s.x + 0.3, y: 1.3, z: s.z + 1 }); ch.onEvent({ type: 'kill' }); } }],
    ['reload', 'static', {}, (s, ch, t, dt, st) => { s.weapon.reloading = true; if (!st.done) { st.done = true; ch.onEvent({ type: 'reload', dur: 2.4 }); } if (ch.reloadT < 0) ch.onEvent({ type: 'reload', dur: 2.4 }); }],
    ['use', 'argus', { useT: 1 }, null],
    ['vault', 'talon', { vault: { t: 0 } }, null],
    ['pronecrawl', 'cinder', { height: 0.55, stance: 2 }, (s) => vel(s, 1, 0, 0.85)],
    ['h15', 'static', { height: 1.5, stance: 1 }, null],
    ['h10', 'argus', { height: 1.0, stance: 2 }, null],
    ['h08', 'bulwark', { height: 0.8, stance: 2 }, null],
    ['marked', 'talon', {}, (s, ch) => ch.setOutline(true, 0xff3b30)],
    ['aim', 'bulwark', { ads: 1 }, null],
    ['aimA', 'ram', { ads: 1 }, null],
    ['aimS', 'static', { ads: 1 }, null],
    ['aimG', 'argus', { ads: 1 }, null],
    ['aimT', 'talon', { ads: 1 }, null],
    ['aimC', 'cinder', { ads: 1 }, null],
  ];
  const chars = [];
  defs.forEach((d, i) => {
    const s = mk(d[2]);
    const team = ['talon', 'ram', 'cinder'].includes(d[1]) ? 0 : 1;
    const ch = new CharacterView(assets, materials, { team, opId: d[1], name: d[0] });
    const col = i % 10, row = (i / 10) | 0;
    s.x = (col - 4.5) * 1.7; s.z = row * 4; s.yaw = Math.PI; // face the camera at -Z... (yaw PI => forward +Z)
    const pistol = d[0] === 'pistol';
    let wm = null;
    if (build) { try { wm = build(materials, pistol ? 'p_guardian' : WEAPS[d[1]], undefined, { lod: 1, lightGroup: 'char' + i, shadows: true }); } catch (e) { console.warn('buildWeaponModel failed', e); } }
    if (!wm) wm = standInRifle(materials, i, pistol);
    ch.setWeapon(wm);
    ch.setLight(1.0, 1.0, 1.08, 0.8); scene.add(ch.root);
    chars.push({ name: d[0], s, ch, drive: d[3], st: {} });
  });
  let T = 0;
  function advance(sec, step = 1 / 60) {
    for (let t = 0; t < sec - 1e-6; t += step) {
      T += step;
      for (const c of chars) { if (c.drive) c.drive(c.s, c.ch, T, step, c.st); c.ch.update(step, c.s); }
    }
  }
  advance(1.2);
  const cam = engine.camera; cam.fov = 40; cam.updateProjectionMatrix();
  const look = new THREE.Vector3();
  function setCam(px, py, pz, tx, ty, tz, fov) { cam.position.set(px, py, pz); look.set(tx, ty, tz); cam.lookAt(look); if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); } }
  function focus(name, dist = 3.2, ang = 0, hgt = 1.2, ty = 0.95, solo = true) {
    const c = chars.find(q => q.name === name); const s = c.s; const a = ang * Math.PI / 180;
    for (const q of chars) q.ch.root.visible = (q === c) || !solo;
    // ang 0 = from the front of the character
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    const ca = Math.cos(a), sa = Math.sin(a);
    const dx = fx * ca + fz * sa, dz = -fx * sa + fz * ca;
    setCam(s.x + dx * dist, hgt, s.z + dz * dist, s.x, ty, s.z);
  }
  setCam(0, 1.6, 9, 0, 0.9, 0, 40);
  window.__p = { engine, chars, advance, setCam, focus, THREE, materials, usingReal: !!build };
  let last = performance.now(); const auto = params.get('auto');
  function loop(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (auto) advance(dt, dt); engine.render(dt); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  window.__ready = true;
}
boot().catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
