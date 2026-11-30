// World: one generated deck. Owns the scene graph for the level, the baked
// lighting, collision queries, raycasts and all interactive objects.

import * as THREE from 'three';
import { RNG } from '../core/rng.js';
import { TILE, T_SOLID, H_CORRIDOR, H_TUNNEL, SUB, LIGHT_SUB } from '../core/config.js';
import { NavGrid } from './nav.js';
import { Batcher } from './geokit.js';
import { SignAtlas, ScreenFeeds } from './textures.js';
import { buildMaterials, gridUniforms, updateLampMaterials } from './materials.js';
import { buildStructure } from './builder.js';
import { populate } from './populate.js';
import { LightGrid } from './lightgrid.js';
import { Door, createInteractable, ReactorCore, AnimatedProp } from './interactables.js';

const T = TILE;

export class World {
  constructor(game, layout) {
    this.game = game; this.layout = layout; this.deck = layout.deck; this.cfg = layout.cfg;
    this.W = layout.W; this.H = layout.H;
    this.group = new THREE.Group(); this.group.name = 'world';
    this.rng = new RNG(layout.rngSeed);
    this.nav = new NavGrid(layout);
    this.tileColliders = Array.from({ length: this.W * this.H }, () => null);
    this.fixtures = []; this.emitters = [];
    this.power = this.cfg.powered ? this.cfg.gridMix : 0; this.gridMix = this.cfg.gridMix; this.gridTarget = this.cfg.gridMix; this.alarm = false;
    this.time = 0;

    const accentCss = '#' + new THREE.Color(this.cfg.palette.accent).getHexString();
    this.signs = new SignAtlas(); this.screens = new ScreenFeeds(accentCss);
    this.M = buildMaterials(game.textures, this.cfg.palette, this.signs, this.screens);

    const batcher = new Batcher();
    const ctx = {
      layout, rng: this.rng, nav: this.nav, batcher, fixtures: this.fixtures, emitters: this.emitters, tunnelRacks: [],
      signs: this.signs, palette: this.cfg.palette, addCollider: (c) => this.addCollider(c),
    };
    buildStructure(ctx);
    this.registerStructure(ctx);
    this.pop = populate(ctx);

    this.meshes = batcher.build(this.M);
    for (const m of this.meshes) this.group.add(m);

    // dynamic objects
    this.doors = layout.doors.map((d, i) => new Door(this, d, i));
    this.nav.doors = this.doors;
    this.interactables = this.pop.interact.map((d) => createInteractable(this, d)).filter(Boolean);
    this.animated = this.pop.animated.map((a) => new AnimatedProp(this, a));
    if (this.pop.reactor) this.reactorCore = new ReactorCore(this, this.pop.reactor);

    // baked lighting
    this.lightGrid = new LightGrid(layout);
    this.bakeLighting();
    gridUniforms.uGridXf.value.set(0, 0, 1 / (this.W * T), 1 / (this.H * T));
  }

  // ---- lighting -----------------------------------------------------------------
  bakeLighting() {
    const A = [], B = [];
    for (const f of this.fixtures) {
      if (f.off) continue;
      if (f.kind === 'emerg') { A.push(f); B.push({ ...f, intensity: f.intensity * 0.22 }); }
      else if (f.kind === 'main' || f.kind === 'wall') B.push(f);
      else { A.push(f); B.push(f); }
    }
    this.gridA = this.lightGrid.bake(A, [0.006, 0.007, 0.01]);
    this.gridB = this.lightGrid.bake(B, [0.016, 0.018, 0.022]);
    this.texA = this.lightGrid.toTexture(this.gridA, this.texA);
    this.texB = this.lightGrid.toTexture(this.gridB, this.texB);
    gridUniforms.uGridA.value = this.texA; gridUniforms.uGridB.value = this.texB;
  }
  luminanceAt(x, z) { return this.lightGrid.luminance(this.gridA, this.gridB, this.gridMix, x, z); }
  setPower(on, instant = false) {
    this.power = on ? 1 : 0; this.gridTarget = on ? 1 : this.cfg.gridMix; if (instant) this.gridMix = this.gridTarget;
    this.game.audio.setAmbience(true, this.power, this.ambienceBase || 55);
  }

  // ---- collision registration -----------------------------------------------------
  addCollider(c) {
    c.active = c.active !== false;
    const i0 = Math.max(0, Math.floor(c.minX / T)), i1 = Math.min(this.W - 1, Math.floor(c.maxX / T));
    const j0 = Math.max(0, Math.floor(c.minZ / T)), j1 = Math.min(this.H - 1, Math.floor(c.maxZ / T));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (this.tileColliders[j * this.W + i] ||= []).push(c);
    return c;
  }
  registerStructure(ctx) {
    const nav = this.nav, L = this.layout;
    for (const d of L.doors) {
      const x0 = d.x * T, z0 = d.y * T, cx = x0 + T / 2, cz = z0 + T / 2, alongZ = d.axis === 'z';
      const arch = d.kind === 'arch', inner = arch ? 1.1 : 0.95, depth = arch ? 0.3 : 0.25;
      for (const s of [-1, 1]) {
        const a0 = s < 0 ? -1.5 : inner, a1 = s < 0 ? -inner : 1.5;
        this.addCollider(alongZ ? { minX: cx + a0, maxX: cx + a1, minZ: cz - depth, maxZ: cz + depth, minY: 0, maxY: H_CORRIDOR, kind: 'frame' }
          : { minZ: cz + a0, maxZ: cz + a1, minX: cx - depth, maxX: cx + depth, minY: 0, maxY: H_CORRIDOR, kind: 'frame' });
      }
      this.addCollider(alongZ ? { minX: cx - 1.5, maxX: cx + 1.5, minZ: cz - depth, maxZ: cz + depth, minY: 2.56, maxY: H_CORRIDOR, kind: 'frame' }
        : { minZ: cz - 1.5, maxZ: cz + 1.5, minX: cx - depth, maxX: cx + depth, minY: 2.56, maxY: H_CORRIDOR, kind: 'frame' });
      const bx = d.x * SUB, bz = d.y * SUB;
      for (let n = 0; n < 3; n++) {
        const k = alongZ ? (bz + n) * nav.w + bx + 1 : (bz + 1) * nav.w + bx + n;
        nav.door[k] = d.id;
      }
      for (const n of [0, 2]) { const k = alongZ ? (bz + 1) * nav.w + bx + n : (bz + n) * nav.w + bx + 1; nav.block[k] = 1; nav.opaque[k] = 1; }
    }
    for (const r of ctx.tunnelRacks) {
      const x0 = r.i * T, z0 = r.j * T;
      for (const s of [0, 1]) {
        const a0 = s ? 2.45 : 0, a1 = s ? 3 : 0.55;
        if (r.axis === 'z') { this.addCollider({ minX: x0 + a0, maxX: x0 + a1, minZ: z0, maxZ: z0 + T, minY: 0, maxY: H_TUNNEL, kind: 'prop' }); nav.blockRect(x0 + (s ? 2 : 0), z0, x0 + (s ? 3 : 1), z0 + T); }
        else { this.addCollider({ minZ: z0 + a0, maxZ: z0 + a1, minX: x0, maxX: x0 + T, minY: 0, maxY: H_TUNNEL, kind: 'prop' }); nav.blockRect(x0, z0 + (s ? 2 : 0), x0 + T, z0 + (s ? 3 : 1)); }
      }
    }
  }

  tileAt(x, z) { const i = Math.floor(x / T), j = Math.floor(z / T); return i < 0 || j < 0 || i >= this.W || j >= this.H ? T_SOLID : this.layout.tiles[j * this.W + i]; }
  heightAt(x, z) { const i = Math.floor(x / T), j = Math.floor(z / T); return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.layout.height[j * this.W + i]; }
  roomAt(x, z) { const i = Math.floor(x / T), j = Math.floor(z / T); if (i < 0 || j < 0 || i >= this.W || j >= this.H) return null; const id = this.layout.roomId[j * this.W + i]; return id >= 0 ? this.layout.rooms[id] : null; }

  // Collect blocking boxes overlapping an AABB (walls, low ceilings, props, shut doors).
  blockers(minX, minY, minZ, maxX, maxY, maxZ, out) {
    out.length = 0;
    const i0 = Math.floor(minX / T), i1 = Math.floor(maxX / T), j0 = Math.floor(minZ / T), j1 = Math.floor(maxZ / T);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const inside = i >= 0 && j >= 0 && i < this.W && j < this.H, k = j * this.W + i;
      if (!inside || this.layout.tiles[k] === T_SOLID) { out.push({ minX: i * T, maxX: i * T + T, minZ: j * T, maxZ: j * T + T, minY: -10, maxY: 100, wall: true }); continue; }
      const h = this.layout.height[k];
      if (maxY > h) out.push({ minX: i * T, maxX: i * T + T, minZ: j * T, maxZ: j * T + T, minY: h, maxY: h + 50, ceil: true });
      const list = this.tileColliders[k];
      if (list) for (const c of list) {
        if (c.active && c.minX < maxX && c.maxX > minX && c.minZ < maxZ && c.maxZ > minZ && c.minY < maxY && c.maxY > minY && !out.includes(c)) out.push(c);
      }
    }
    return out;
  }

  // Ray against walls, floor, ceiling and colliders. dir must be normalised.
  raycast(o, d, maxDist = 100, skip = null) {
    const res = { t: maxDist, kind: null, collider: null, nx: 0, ny: 0, nz: 0 };
    let ti = Math.floor(o.x / T), tj = Math.floor(o.z / T);
    const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
    const tdx = d.x !== 0 ? Math.abs(T / d.x) : Infinity, tdz = d.z !== 0 ? Math.abs(T / d.z) : Infinity;
    let tmx = d.x !== 0 ? ((d.x > 0 ? (ti + 1) * T - o.x : o.x - ti * T) / Math.abs(d.x)) : Infinity;
    let tmz = d.z !== 0 ? ((d.z > 0 ? (tj + 1) * T - o.z : o.z - tj * T) / Math.abs(d.z)) : Infinity;
    let tEnter = 0, lastAxis = -1;
    for (let n = 0; n < 160; n++) {
      if (tEnter >= res.t) break;
      const inside = ti >= 0 && tj >= 0 && ti < this.W && tj < this.H, k = tj * this.W + ti;
      const y = o.y + d.y * tEnter;
      if (!inside || this.layout.tiles[k] === T_SOLID || (n > 0 && y > this.layout.height[k])) {
        res.t = tEnter; res.kind = 'wall';
        if (lastAxis === 0) { res.nx = -sx; res.nz = 0; } else { res.nx = 0; res.nz = -sz; }
        res.ny = 0; res.collider = null; break;
      }
      const h = this.layout.height[k], tExit = Math.min(tmx, tmz);
      if (d.y < 0) { const tf = -o.y / d.y; if (tf >= tEnter && tf <= tExit && tf < res.t) { res.t = tf; res.kind = 'floor'; res.nx = 0; res.ny = 1; res.nz = 0; res.collider = null; } }
      else if (d.y > 0) { const tc = (h - o.y) / d.y; if (tc >= tEnter && tc <= tExit && tc < res.t) { res.t = tc; res.kind = 'ceil'; res.nx = 0; res.ny = -1; res.nz = 0; res.collider = null; } }
      const list = this.tileColliders[k];
      if (list) for (const c of list) {
        if (!c.active || c === skip) continue;
        let t0 = 0, t1 = res.t, ax = -1, sgn = 0, ok = true;
        for (let a = 0; a < 3 && ok; a++) {
          const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
          const mn = a === 0 ? c.minX : a === 1 ? c.minY : c.minZ, mx = a === 0 ? c.maxX : a === 1 ? c.maxY : c.maxZ;
          if (Math.abs(dd) < 1e-8) { if (oo < mn || oo > mx) ok = false; continue; }
          let ta = (mn - oo) / dd, tb = (mx - oo) / dd, s = -1;
          if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; s = 1; }
          if (ta > t0) { t0 = ta; ax = a; sgn = s; }
          if (tb < t1) t1 = tb;
          if (t0 > t1) ok = false;
        }
        if (ok && ax >= 0 && t0 < res.t) { res.t = t0; res.kind = c.kind || 'prop'; res.collider = c; res.nx = ax === 0 ? sgn : 0; res.ny = ax === 1 ? sgn : 0; res.nz = ax === 2 ? sgn : 0; }
      }
      if (res.t <= tExit) break;
      if (tmx < tmz) { ti += sx; tEnter = tmx; tmx += tdx; lastAxis = 0; } else { tj += sz; tEnter = tmz; tmz += tdz; lastAxis = 1; }
    }
    res.x = o.x + d.x * res.t; res.y = o.y + d.y * res.t; res.z = o.z + d.z * res.t;
    return res;
  }

  // 3D visibility between two points (used for explosions and precise AI checks)
  visible(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    _dir.set(dx / len, dy / len, dz / len);
    const hit = this.raycast(a, _dir, len - 0.05);
    return hit.kind === null;
  }

  // ---- per-frame --------------------------------------------------------------------
  update(dt) {
    this.time += dt;
    if (this.gridMix !== this.gridTarget) {
      const s = Math.sign(this.gridTarget - this.gridMix) * dt * 0.55; this.gridMix += s;
      if (Math.abs(this.gridTarget - this.gridMix) < 0.01) this.gridMix = this.gridTarget;
    }
    let mix = this.gridMix;
    if (this.alarm) mix = this.gridMix * (0.55 + 0.25 * Math.sin(this.time * 9));
    if (this.surge > 0) { this.surge -= dt; mix *= 0.35 + 0.65 * Math.abs(Math.sin(this.time * 31)); }
    gridUniforms.uGridMix.value = mix; this.liveMix = mix;
    updateLampMaterials(this.M, this.time, this.power * (this.surge > 0 ? Math.abs(Math.sin(this.time * 31)) : 1), this.alarm);
    this.screens.update(dt);
    for (const d of this.doors) d.update(dt);
    for (const it of this.interactables) it.update(dt);
    for (const a of this.animated) a.update(dt);
    if (this.reactorCore) this.reactorCore.update(dt);
  }

  dispose() {
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in this.M) if (this.M[k] && this.M[k].dispose) this.M[k].dispose();
    this.signs.texture.dispose(); for (const f of this.screens.feeds) f.tex.dispose();
    if (this.texA) this.texA.dispose(); if (this.texB) this.texB.dispose();
  }
}
const _dir = new THREE.Vector3();
export { LIGHT_SUB };
