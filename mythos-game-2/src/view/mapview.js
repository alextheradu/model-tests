// Turns a sim map into renderable meshes: merged static batches, destructible
// surfaces, glass panes, doors, light fixtures and placed glTF models, then
// bakes vertex lighting for all of it.
import * as THREE from 'three';
import { GeoBatch, Shape } from './geo.js';
import { SurfaceView } from './surfaceview.js';
import { LightBaker } from './lightbake.js';
import { buildProp, PROP_MODELS } from './props.js';
import { patchBake, setBake } from './materials.js';

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4();

export class MapView {
  constructor(engine, sim, materials, assets) {
    this.engine = engine; this.sim = sim; this.map = sim.map; this.materials = materials; this.assets = assets;
    this.root = new THREE.Group(); this.root.name = 'map';
    this.glass = []; this.doors = []; this.panels = new Map(); this.models = []; this.dynamicLit = [];
    this.baker = new LightBaker(sim.world, sim.map);
    this.zoneMeshes = [];
  }

  async build(onProgress = () => { }) {
    const { map, materials } = this;
    const batch = this.batch = new GeoBatch();
    onProgress(0.02, 'GEOMETRY');
    for (const v of map.visuals) {
      if (v.t === 'box') batch.box(v.mat, v.zone, v.x0, v.y0, v.z0, v.x1, v.y1, v.z1, { fm: v.fm, skip: v.skip });
      else if (v.t === 'prop') this._prop(batch, v);
      else if (v.t === 'glass') this._glass(batch, v);
      else if (v.t === 'door') this._door(v);
      else if (v.t === 'panel') this._panel(v);
    }
    for (const L of map.lights) this._fixture(batch, L);
    await new Promise(r => setTimeout(r, 0));
    this.staticGroup = batch.build(materials);
    this.root.add(this.staticGroup);
    onProgress(0.2, 'SURFACES');
    this.surfaces = new SurfaceView(this.sim.world, materials, this.engine.renderer);
    this.root.add(this.surfaces.group); this.root.add(this.surfaces.proxies);
    this.engine.scene.add(this.root);
    // environment
    const env = map.env || {};
    this.engine.setSun(env.sunDir || { x: 0.4, y: 0.7, z: 0.3 }, env.sunColorHex ?? 0xfff1dc, env.sunIntensity ?? 3.2, map.bounds);
    if (env.hdr) { const hdr = await this.assets.loadHDR(env.hdr); this.engine.setEnvironment(hdr, env.bgIntensity ?? 1, env.envIntensity ?? 0.7); if (hdr && env.skyRot !== undefined) { this.engine.scene.backgroundRotation.y = env.skyRot; this.engine.scene.environmentRotation.y = env.skyRot; } }
    else this.engine.setEnvironment(null);
    if (env.fog) this.engine.scene.fog = new THREE.FogExp2(env.fog.color, env.fog.density); else this.engine.scene.fog = null;
    // bake
    onProgress(0.25, 'LIGHTING');
    const meshes = [...this.staticGroup.children.filter(m => !m.userData.noBake), ...this.surfaces.group.children];
    const units = new Map(); for (const m of this.staticGroup.children) units.set(m, batch.units);
    const t0 = performance.now();
    // baked light is cached per map for the session: reloading the same map is much faster
    const cache = this.bakeCache && this.bakeCache[map.id || map.name];
    if (cache && cache.length === meshes.length && cache.every((a, i) => a.length === meshes[i].geometry.attributes.aBake.array.length)) {
      meshes.forEach((m, i) => { m.geometry.attributes.aBake.array.set(cache[i]); m.geometry.attributes.aBake.needsUpdate = true; });
    } else {
      const gen = this.baker.bakeMeshes(meshes, units);
      for (; ;) {
        const r = gen.next(); if (r.done) break;
        onProgress(0.25 + 0.72 * r.value, 'LIGHTING');
        await new Promise(res => setTimeout(res, 0));
      }
      if (this.bakeCache) this.bakeCache[map.id || map.name] = meshes.map(m => m.geometry.attributes.aBake.array.slice());
    }
    this.bakeMs = performance.now() - t0;
    for (const o of this.dynamicLit) this._lightObject(o);
    this.engine.shadowDirty = true;
    onProgress(1, 'READY');
  }

  _lightObject(o) {
    const p = this.baker.lightAt(o.x, o.y, o.z);
    for (const m of o.mats) setBake(m, p.r, p.g, p.b, 0.15 + 0.85 * p.sky);
  }

  _prop(batch, v) {
    const def = PROP_MODELS[v.kind];
    _m.makeTranslation(v.x, v.y, v.z); _r.makeRotationY(v.rot * Math.PI / 2); _m.multiply(_r);
    if (def) { this._model(def, v, _m.clone()); return; }
    batch.beginUnit(v.x, v.y + Math.min(1.6, v.h * 0.6 + 0.15), v.z);
    const sh = new Shape(batch, _m, v.zone);
    buildProp(sh, v.kind, v.w, v.h, v.d, v.o || {}, this);
    batch.endUnit();
  }

  // Place a glTF model as individually-lit static meshes.
  _model(def, v, matrix) {
    const g = this.assets.models[def.model];
    if (!g) return;
    const s = (v.o && v.o.scale) || def.scale || 1;
    const local = new THREE.Matrix4().compose(new THREE.Vector3(def.ox || 0, def.oy || 0, def.oz || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(def.rx || 0, def.ry || 0, 0)), new THREE.Vector3(s, s, s));
    matrix.multiply(local);
    const mats = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      let mat = o.material.userData.__baked;
      const mm = o.material.clone();
      if (mm.transmission) { mm.transmission = 0; mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
      if (mm.thickness) mm.thickness = 0;
      mat = patchBake(mm, true);
      const mesh = new THREE.Mesh(o.geometry, mat);
      mesh.matrixAutoUpdate = false; mesh.matrix.multiplyMatrices(matrix, o.matrixWorld); mesh.matrixWorld.copy(mesh.matrix);
      mesh.castShadow = !mm.transparent; mesh.receiveShadow = true; mesh.userData.zone = v.zone;
      this.root.add(mesh); mats.push(mat);
    });
    const o = { x: v.x, y: v.y + 0.8, z: v.z, mats };
    this.dynamicLit.push(o); this.models.push(o);
  }

  _glass(batch, v) {
    const g = this.map.glass[v.gid];
    const w = g.b - g.a, h = g.y1 - g.y0;
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, this.materials.get('glass'));
    if (g.axis === 0) { mesh.rotation.y = Math.PI / 2; mesh.position.set(g.n, (g.y0 + g.y1) / 2, (g.a + g.b) / 2); }
    else mesh.position.set((g.a + g.b) / 2, (g.y0 + g.y1) / 2, g.n);
    mesh.renderOrder = 5; mesh.userData.zone = v.zone;
    this.root.add(mesh);
    this.glass[v.gid] = mesh;
    // frame + mullions
    const f = 0.045, d = 0.05, fm = v.frame;
    const B = (u0, v0, u1, v1) => g.axis === 0 ? batch.box(fm, v.zone, g.n - d / 2, v0, u0, g.n + d / 2, v1, u1, { tess: 0 }) : batch.box(fm, v.zone, u0, v0, g.n - d / 2, u1, v1, g.n + d / 2, { tess: 0 });
    B(g.a, g.y0, g.b, g.y0 + f); B(g.a, g.y1 - f, g.b, g.y1); B(g.a, g.y0, g.a + f, g.y1); B(g.b - f, g.y0, g.b, g.y1);
    const n = v.mull || 1;
    for (let i = 1; i < n; i++) { const u = g.a + w * i / n; B(u - f / 2, g.y0, u + f / 2, g.y1); }
  }

  _door(v) {
    const d = this.map.doors[v.did];
    const w = d.b - d.a, h = d.y1 - d.y0;
    const b = new GeoBatch(), sh = new Shape(b);
    // leaf modelled with the hinge on local x=0, extending along +x
    sh.rbox(d.mat, w / 2, h / 2, 0, w, h, 0.045, 0.006);
    const panelMat = d.mat;
    for (const [py, ph] of [[h * 0.28, h * 0.38], [h * 0.72, h * 0.34]]) { sh.rbox(panelMat, w / 2, py, 0.024, w * 0.72, ph, 0.012, 0.005); sh.rbox(panelMat, w / 2, py, -0.024, w * 0.72, ph, 0.012, 0.005); }
    for (const s of [1, -1]) { sh.cyl('metal_brushed', w - 0.08, 1.0, s * 0.045, 0.012, 0.05, { axis: 'z' }); sh.rbox('metal_brushed', w - 0.13, 1.0, s * 0.07, 0.12, 0.022, 0.016, 0.006); }
    const leaf = b.buildDynamic(this.materials, 'door' + d.id, { own: true });
    const pivot = new THREE.Group();
    const hingeAtA = d.hinge === 0;
    if (d.axis === 0) { pivot.position.set(d.n, d.y0, hingeAtA ? d.a : d.b); pivot.rotation.y = hingeAtA ? -Math.PI / 2 : Math.PI / 2; }
    else { pivot.position.set(hingeAtA ? d.a : d.b, d.y0, d.n); pivot.rotation.y = hingeAtA ? 0 : Math.PI; }
    const swing = new THREE.Group(); swing.add(leaf); pivot.add(swing);
    this.root.add(pivot);
    const mats = []; leaf.traverse(o => { if (o.isMesh) mats.push(o.material); });
    const o = { d, pivot, swing, mats, x: d.x, y: d.y, z: d.z, hingeAtA, shown: -1 };
    this.doors[v.did] = o; this.dynamicLit.push(o);
  }

  _panel(v) {
    const p = this.map.panels.find(q => q.id === v.pid);
    const w = p.o.w || 0.5, h = p.o.h || 0.34;
    const b = new GeoBatch(), sh = new Shape(b);
    sh.rbox('metal_dark', 0, 0, 0, w + 0.06, h + 0.06, 0.07, 0.012);
    sh.box('screen', 0, 0, 0.036, w, h, 0.004);
    const grp = b.buildDynamic(this.materials, 'panel' + p.id, { own: true });
    // label canvas
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.94), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.z = 0.0395; grp.add(face);
    grp.position.set(p.x, p.y, p.z);
    if (p.axis === 0) { grp.rotation.y = p.sgn > 0 ? Math.PI / 2 : -Math.PI / 2; grp.position.x += p.sgn * 0.05; }
    else { grp.rotation.y = p.sgn > 0 ? 0 : Math.PI; grp.position.z += p.sgn * 0.05; }
    this.root.add(grp);
    const mats = []; grp.traverse(o => { if (o.isMesh && o.material.userData.uBake) mats.push(o.material); });
    const o = { p, grp, canvas: c, tex, mats, x: p.x, y: p.y, z: p.z, text: null };
    this.panels.set(p.id, o); this.dynamicLit.push(o);
    this.setPanelText(p.id, p.label, p.o.sub || '');
  }

  setPanelText(id, title, sub = '', color = '#7fe0ff') {
    const o = this.panels.get(id); if (!o) return;
    const key = title + '|' + sub + '|' + color; if (o.text === key) return; o.text = key;
    const c = o.canvas, x = c.getContext('2d');
    x.fillStyle = '#060b10'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = color; x.globalAlpha = 0.5; x.lineWidth = 4; x.strokeRect(10, 10, c.width - 20, c.height - 20); x.globalAlpha = 1;
    x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 ' + Math.round(c.height * 0.2) + 'px "Rajdhani", "Arial Narrow", sans-serif';
    x.fillText(title, c.width / 2, c.height * (sub ? 0.38 : 0.5));
    if (sub) { x.fillStyle = '#e8f2f6'; x.font = '600 ' + Math.round(c.height * 0.15) + 'px "Rajdhani", "Arial Narrow", sans-serif'; x.fillText(sub, c.width / 2, c.height * 0.68); }
    o.tex.needsUpdate = true;
  }

  _fixture(batch, L) {
    const warm = ((L.color >> 16) & 255) >= (L.color & 255) + 12;
    const em = L.fixture === 'red' ? 'emit_red' : warm ? 'emit_warm' : 'emit_cool';
    const sh = new Shape(batch, _m.makeTranslation(L.x, L.y, L.z), L.zone);
    switch (L.fixture) {
      case 'ceiling': // recessed downlight, L.y is just below the ceiling
        sh.cyl('trim_white', 0, 0.035, 0, 0.1, 0.03, { seg: 18 }); sh.cyl(em, 0, 0.024, 0, 0.078, 0.012, { seg: 18 }); break;
      case 'panel':
        sh.box('metal_white', 0, 0.03, 0, 0.64, 0.03, 0.64); sh.box(em, 0, 0.012, 0, 0.58, 0.012, 0.58); break;
      case 'strip': {
        const len = L.len, r = L.rot ? Math.PI / 2 : 0;
        sh.box('metal_white', 0, 0.045, 0, len + 0.08, 0.04, 0.14, { ry: r });
        sh.cyl(em, 0, 0.012, 0.035, 0.016, len, { axis: 'x', ry: r, seg: 8 }); sh.cyl(em, 0, 0.012, -0.035, 0.016, len, { axis: 'x', ry: r, seg: 8 }); break;
      }
      case 'pendant':
        sh.cyl('metal_black', 0, 0.45, 0, 0.004, 0.7, { seg: 5 });
        sh.lathe('metal_black', 0, 0, 0, [[0.03, 0.1], [0.06, 0.09], [0.2, -0.06], [0.205, -0.07]], { seg: 20 });
        sh.sphere(em, 0, -0.01, 0, 0.05, { seg: 10, rings: 8 }); break;
      case 'wall': {
        const d = L.dir || [0, 0, 1];
        sh.rbox('metal_black', -d[0] * 0.06, 0, -d[2] * 0.06, 0.1 + Math.abs(d[2]) * 0.06, 0.22, 0.1 + Math.abs(d[0]) * 0.06, 0.01);
        sh.rbox(em, 0, 0, 0, 0.07, 0.16, 0.07, 0.02); break;
      }
      case 'flood':
        sh.rbox('metal_black', 0, 0, 0, 0.26, 0.18, 0.08, 0.01); sh.box(em, 0, -0.02, 0.03, 0.22, 0.13, 0.03); break;
      case 'bulkhead':
        sh.rbox('metal_dark', 0, 0.02, 0, 0.26, 0.05, 0.14, 0.01); sh.rbox(em, 0, -0.02, 0, 0.22, 0.05, 0.1, 0.02); break;
      default: break;
    }
  }

  // --- runtime ---------------------------------------------------------------
  handleEvent(ev) {
    switch (ev.type) {
      case 'glass': { const m = this.glass[ev.gid]; if (m) m.visible = false; break; }
      case 'doorBreak': { const o = this.doors[ev.did]; if (o) o.pivot.visible = false; this.engine.shadowDirty = true; break; }
      case 'envReset':
        for (let i = 0; i < this.glass.length; i++) if (this.glass[i]) this.glass[i].visible = true;
        for (const o of this.doors) if (o) o.pivot.visible = true;
        this.surfaces.update(true); this.engine.shadowDirty = true; break;
    }
  }

  update(dt) {
    if (this.surfaces.update(false)) this.engine.shadowDirty = true;
    for (const o of this.doors) {
      if (!o || o.shown === o.d.t) continue;
      o.shown = o.d.t;
      const e = o.d.t * o.d.t * (3 - 2 * o.d.t);
      // swing away from whoever opened it
      const dirSign = (o.d.axis === 0 ? 1 : -1) * (o.hingeAtA ? 1 : -1) * (o.d.swing || 1);
      o.swing.rotation.y = e * 1.75 * dirSign;
      this.engine.shadowDirty = true;
    }
  }

  lightAt(x, y, z) { return this.baker.lightAt(x, y, z); }

  dispose() {
    this.engine.scene.remove(this.root);
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.surfaces.dispose();
    for (const o of this.panels.values()) o.tex.dispose();
  }
}
