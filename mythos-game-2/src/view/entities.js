// Views for sim entities: thrown gadgets, charges, drones, cameras, jammers,
// shields and the objective spike. Purely presentational.
import * as THREE from 'three';
import { buildGadgetModel } from './gadgetmodels.js';
import { setBake } from './materials.js';

const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _q = new THREE.Quaternion();
const MODEL = { proj: null, cam: 'cam', drone: 'drone', jammer: 'jammer', shield: 'shield', breach: 'breach', thermal: 'thermal' };

export class EntityViews {
  constructor(engine, materials, sim, fx, lightAt, audio) {
    this.engine = engine; this.materials = materials; this.sim = sim; this.fx = fx; this.lightAt = lightAt; this.audio = audio;
    this.views = new Map(); this.group = new THREE.Group(); engine.scene.add(this.group);
    this.spike = null; this.t = 0;
  }

  _light(v) {
    const p = this.lightAt(v.obj.position.x, v.obj.position.y + 0.2, v.obj.position.z);
    for (const m of v.mats) setBake(m, p.r, p.g, p.b, 0.15 + 0.85 * p.sky);
  }

  add(e) {
    if (this.views.has(e.eid)) return;
    const kind = e.type === 'proj' ? e.kind : (e.type === 'cam' && e.fixed ? 'mapcam' : MODEL[e.type] || e.type);
    const obj = buildGadgetModel(this.materials, kind, { own: true });
    const mats = []; obj.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material.userData.uBake) mats.push(o.material); } });
    obj.position.set(e.x, e.y, e.z);
    const v = { e, obj, mats, kind, spin: Math.random() * 6, loop: null, lt: 0, wheels: [] };
    obj.traverse(o => { if (o.name === 'wheelL' || o.name === 'wheelR') v.wheels.push(o); });
    this._orient(v);
    this.group.add(obj); this.views.set(e.eid, v); this._light(v);
    if (this.audio) {
      if (e.type === 'drone') v.loop = this.audio.loop('drone', { x: e.x, y: e.y, z: e.z, vol: 0.5 });
      else if (e.type === 'thermal') { v.loop = this.audio.loop('thermal', { x: e.x, y: e.y, z: e.z, vol: 0.9 }); this.audio.play('thermal_ignite', { x: e.x, y: e.y, z: e.z }); }
      else if (e.type === 'jammer') v.loop = this.audio.loop('jammer', { x: e.x, y: e.y, z: e.z, vol: 0.35 });
    }
  }

  _orient(v) {
    const e = v.e, o = v.obj;
    if (e.type === 'drone') { o.rotation.set(0, e.yaw, 0); return; }
    if (e.type === 'shield') { o.rotation.y = e.axis === 0 ? Math.PI / 2 * (e.sgn > 0 ? -1 : 1) : (e.sgn > 0 ? Math.PI : 0); return; }
    if (e.type === 'cam' && e.fixed) { o.rotation.set(0, e.baseYaw, 0); return; }
    if (e.type === 'breach' || e.type === 'thermal' || (e.type === 'cam') || (e.type === 'proj' && e.stuck)) {
      _n.set(e.nx || 0, e.ny || 0, e.nz || 1); if (_n.lengthSq() < 0.01) _n.set(0, 1, 0);
      _q.setFromUnitVectors(Z, _n.normalize()); o.quaternion.copy(_q);
      return;
    }
    if (e.type === 'jammer') o.rotation.y = v.spin;
  }

  remove(eid, burst) {
    const v = this.views.get(eid); if (!v) return;
    if (burst) { this.fx.sparks(v.obj.position.x, v.obj.position.y + 0.05, v.obj.position.z, 6, 0x9fd0ff); this.fx.smoke(v.obj.position.x, v.obj.position.y + 0.1, v.obj.position.z, 2, 0.3, 0.3); }
    if (v.loop) v.loop.stop();
    this.group.remove(v.obj);
    v.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isMesh && o.material && o.material.dispose) o.material.dispose(); });
    this.views.delete(eid);
  }

  handleEvent(ev) {
    switch (ev.type) {
      case 'entAdd': this.add(ev.ent); break;
      case 'entGone': this.remove(ev.eid, false); break;
      case 'entBreak': this.remove(ev.eid, true); break;
      case 'stick': case 'camDeployed': { const v = this.views.get(ev.eid); if (v) { v.obj.position.set(v.e.x, v.e.y, v.e.z); this._orient(v); this._light(v); } break; }
      case 'envReset': for (const id of [...this.views.keys()]) { const v = this.views.get(id); if (!v.e.alive) this.remove(id, false); } break;
    }
  }

  // Objective spike (match mode).
  setSpike(sp) {
    if (sp && sp.planted && !this.spike) {
      const obj = buildGadgetModel(this.materials, 'spike', { own: true });
      obj.position.set(sp.x, sp.y, sp.z); this.group.add(obj);
      const mats = []; obj.traverse(o => { if (o.isMesh && o.material.userData.uBake) mats.push(o.material); });
      this.spike = { obj, mats, loop: this.audio ? this.audio.loop('alarm', { x: sp.x, y: sp.y + 0.3, z: sp.z, vol: 0.5 }) : null, light: null };
      const p = this.lightAt(sp.x, sp.y + 0.3, sp.z); for (const m of mats) setBake(m, p.r, p.g, p.b, 0.5);
    } else if ((!sp || !sp.planted) && this.spike) {
      this.group.remove(this.spike.obj); if (this.spike.loop) this.spike.loop.stop(); this.spike = null;
    }
    if (this.spike && sp && sp.done && this.spike.loop) { this.spike.loop.stop(); this.spike.loop = null; }
  }

  update(dt) {
    this.t += dt;
    for (const v of this.views.values()) {
      const e = v.e, o = v.obj;
      if (e.type === 'proj' && !e.stuck) {
        o.position.set(e.x, e.y, e.z); v.spin += dt * 9; o.rotation.set(v.spin, v.spin * 0.7, 0);
      } else if (e.type === 'drone') {
        o.position.set(e.x, e.y, e.z); o.rotation.y = e.yaw;
        const sp = e.speed || 0; for (const w of v.wheels) w.rotation.x -= sp * dt / 0.04;
        if (v.loop) v.loop.set({ x: e.x, y: e.y, z: e.z, pitch: 0.8 + Math.min(1, sp / 4.4) * 0.7, vol: 0.25 + Math.min(1, sp / 4.4) * 0.5 });
        v.lt -= dt; if (v.lt <= 0) { v.lt = 0.35; this._light(v); }
        if (e.jammed && Math.random() < dt * 8) this.fx.sparks(e.x, e.y + 0.1, e.z, 1, 0x9fd0ff);
      } else if (e.type === 'thermal') {
        // burning fuse: sparks crawl around the frame
        if (!e.jam && Math.random() < dt * 40) { const a = this.t * 7 + Math.random(); this.fx.sparks(e.x + Math.cos(a) * 0.5 * (1 - Math.abs(e.nx)), e.y + Math.sin(a) * 0.5, e.z + Math.cos(a) * 0.5 * (1 - Math.abs(e.nz)), 1, 0xffd080); }
        if (Math.random() < dt * 6) this.fx.smoke(e.x, e.y + 0.3, e.z, 1, 0.35, 0.25);
        if (!e.jam && Math.random() < dt * 20) this.fx.light(e.x + e.nx * 0.2, e.y, e.z + e.nz * 0.2, 0xffb060, 5 + Math.random() * 4, 0.08, 5);
      } else if (e.type === 'cam' && !e.fixed) {
        // nothing to animate
      }
    }
    if (this.spike) { const s = this.spike.obj; s.rotation.y = 0; }
  }

  dispose() { for (const id of [...this.views.keys()]) this.remove(id, false); this.setSpike(null); this.engine.scene.remove(this.group); }
}
void Y;
