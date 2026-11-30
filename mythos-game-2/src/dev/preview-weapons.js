// Dev harness for weapon / gadget / arm models and the first-person viewmodel.
//   ?mode=side&w=ar_sentinel&sight=holo&barrel=suppressor&grip=vertical&under=laser&lod=0&view=left|right|top|front|iso|rear
//   ?mode=grid[&lod=1]            all weapons
//   ?mode=gadgets                 all gadget models
//   ?mode=hand                    arm close-up (&pose=grip)
//   ?mode=fp&w=..&w2=..&op=talon  first-person mock driven by the real sim (window.__fp helpers)
import * as THREE from 'three';
import { Engine, PRESETS } from '../view/engine.js';
import { Materials, setBake } from '../view/materials.js';
import { GeoBatch } from '../view/geo.js';
import { buildWeaponModel, weaponModelIds, countTris } from '../view/weaponmodels.js';
import { WEAPONS } from '../sim/weapons.js';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'side';
const info = document.getElementById('info');

async function boot() {
  const engine = new Engine(document.getElementById('game'));
  engine.setQuality({ ...(PRESETS[q.get('q')] || PRESETS.high), dynRes: false });
  const materials = new Materials({ texSet: () => ({ map: null, normalMap: null, bumpMap: null, roughnessMap: null }) });
  const scene = engine.scene;
  scene.background = new THREE.Color(q.get('bg') ? +('0x' + q.get('bg')) : 0x2a3038);
  // neutral studio environment for reflections
  const pm = new THREE.PMREMGenerator(engine.renderer);
  const envScene = new THREE.Scene(); envScene.background = new THREE.Color(0x7a828c);
  const mk = (c, x, y, z, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); envScene.add(m); };
  mk(0xffffff, 6, 8, 4, 7); mk(0xffffff, -9, 6, 3, 6); mk(0xcfe0ff, -8, 3, -6, 6); mk(0xffe0b0, 2, 2, -9, 5); mk(0x30343a, 0, -9, 0, 12);
  const env = pm.fromScene(envScene, 0.03).texture; scene.environment = env; scene.environmentIntensity = 0.9; engine.viewScene.environment = env; engine.viewScene.environmentIntensity = 0.9;
  engine.setSun({ x: 0.5, y: 0.8, z: 0.6 }, 0xfff4e0, 2.6, { x0: -4, z0: -4, x1: 4, z1: 4 });
  const setLight = (root, v = 1.1) => root.traverse(o => { if (o.isMesh && o.material.userData && o.material.userData.uBake) setBake(o.material, v, v, v * 1.02, 0.9); });
  const cam = engine.camera;
  const lookFrom = (view, cx, cy, cz, dist) => {
    const d = { left: [-1, 0.12, 0], right: [1, 0.12, 0], top: [0.001, 1, 0], front: [0, 0.1, -1], rear: [0.25, 0.25, 1], iso: [-0.75, 0.45, 0.6], iso2: [0.8, 0.4, -0.5] }[view] || [-1, 0.12, 0];
    const l = Math.hypot(...d); cam.position.set(cx + d[0] / l * dist, cy + d[1] / l * dist, cz + d[2] / l * dist); cam.up.set(0, 1, 0); cam.lookAt(cx, cy, cz);
  };
  let tick = () => { };
  const att = { sight: q.get('sight') || 'reflex', barrel: q.get('barrel') || 'none', grip: q.get('grip') || 'none', under: q.get('under') || 'none' };
  const lod = +(q.get('lod') || 0);

  if (mode === 'side') {
    const wid = q.get('w') || 'ar_sentinel';
    const m = buildWeaponModel(materials, wid, att, { lod, lightGroup: 'pv' });
    scene.add(m.group); setLight(m.group);
    const mz = -m.anchors.muzzle.position.z, mid = (mz + (mz - m.length)) / 2;
    cam.fov = 30; cam.updateProjectionMatrix();
    const lk = (q.get('look') || '').split(',').map(Number);
    lookFrom(q.get('view') || 'left', 0, lk.length > 1 ? lk[1] : 0.02, lk.length > 1 ? -lk[0] : -mid, Math.max(0.2, m.length * (+(q.get('dist') || 2.1))));
    info.textContent = `${wid} ${JSON.stringify(m.att)} lod${lod} tris ${countTris(m.group)} len ${m.length.toFixed(3)} parts [${Object.keys(m.parts)}] anchors [${Object.keys(m.anchors)}]`;
    window.__m = m;
    if (q.get('spin')) tick = (t) => { m.group.rotation.y = t * 0.6; };
  } else if (mode === 'grid') {
    const ids = weaponModelIds(); let txt = '';
    ids.forEach((wid, i) => {
      const a = q.get('att') === 'max' ? { sight: WEAPONS[wid].sights[WEAPONS[wid].sights.length - 1], barrel: WEAPONS[wid].barrels[1] || 'none', grip: WEAPONS[wid].grips[1] || 'none', under: 'laser' } : att;
      const m = buildWeaponModel(materials, wid, a, { lod, lightGroup: 'pv' });
      const col = i % 3, row = Math.floor(i / 3);
      m.group.rotation.y = q.get('view') === 'right' ? -Math.PI / 2 : Math.PI / 2;
      const mz = -m.anchors.muzzle.position.z, mid = (mz + (mz - m.length)) / 2;
      m.group.position.set((col - 1) * 1.12 + (q.get('view') === 'right' ? -mid : mid), -row * 0.4, 0);
      scene.add(m.group); setLight(m.group);
      txt += `${wid}: ${countTris(m.group)} tris, len ${m.length.toFixed(2)}\n`;
    });
    cam.fov = 30; cam.updateProjectionMatrix(); cam.position.set(0, -0.62, 3.9); cam.lookAt(0, -0.62, 0); scene.background = new THREE.Color(0x59616b);
    info.textContent = txt;
  } else if (mode === 'gadgets') {
    const { buildGadgetModel, GADGET_KINDS } = await import('../view/gadgetmodels.js');
    let txt = '';
    GADGET_KINDS.forEach((k, i) => {
      const g = buildGadgetModel(materials, k, { lightGroup: 'pv' });
      const col = i % 6, row = Math.floor(i / 6);
      const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), s = Math.min(1, 0.36 / Math.max(size.x, size.y, size.z));
      const holder = new THREE.Group(); holder.add(g); holder.scale.setScalar(k === 'shield' ? s : Math.max(s, 0.999) === 1 ? 1 : s);
      holder.position.set((col - 2.5) * 0.5, -row * 0.55, 0); holder.rotation.y = +(q.get('ry') || 0.6);
      scene.add(holder); setLight(holder);
      txt += `${k}: ${countTris(g)} tris ${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}\n`;
    });
    cam.fov = 30; cam.updateProjectionMatrix(); cam.position.set(0, -0.35, 4.2); cam.lookAt(0, -0.55, 0);
    info.textContent = txt;
  } else if (mode === 'hand') {
    const { buildArm, HAND_POSES } = await import('../view/arms.js');
    const pose = q.get('pose') || 'relaxed';
    ['L', 'R'].forEach((sd, i) => {
      const a = buildArm(materials, sd, { lightGroup: 'pv' }); a.setPose(HAND_POSES[pose]);
      a.root.position.set(i ? 0.12 : -0.12, 0, 0); a.forearm.position.copy(a.root.position);
      scene.add(a.root); scene.add(a.forearm); setLight(a.root); setLight(a.forearm);
    });
    cam.fov = 30; cam.updateProjectionMatrix(); lookFrom(q.get('view') || 'iso', 0, 0, 0.02, 0.95);
  } else if (mode === 'fp') {
    const fp = await import('./preview-fp.js');
    tick = await fp.setupFP(engine, materials, q, info);
  }
  let last = performance.now(), t = 0;
  function loop(now) { const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)); last = now; t += dt; tick(t, dt); engine.render(dt); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  window.__g = { engine, materials, THREE };
  window.__ready = true;
}
boot().catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
