// Headless collision world: axis-aligned box colliders in a uniform XZ grid,
// plus destructible Surfaces. No rendering dependencies, so the exact same
// world runs in the browser, in tests and on the multiplayer server.
import { Surface } from './surface.js';

export const F_SOLID = 1;   // blocks movement
export const F_BULLET = 2;  // interacts with bullets
export const F_VISION = 4;  // blocks line of sight
export const F_ALL = 7;

// pen: how much bullet "power" (0..1) the material eats per metre-ish hit. >=1 stops everything.
export const MATS = {
  concrete: { pen: 9, step: 'concrete', fx: 'dust' },
  brick: { pen: 9, step: 'concrete', fx: 'dust' },
  stone: { pen: 9, step: 'concrete', fx: 'dust' },
  plaster: { pen: 9, step: 'concrete', fx: 'dust' },
  drywall: { pen: 0.12, step: 'concrete', fx: 'drywall' },
  wood: { pen: 0.3, step: 'wood', fx: 'wood' },
  metal: { pen: 9, step: 'metal', fx: 'spark' },
  thinmetal: { pen: 0.6, step: 'metal', fx: 'spark' },
  glass: { pen: 0.02, step: 'tile', fx: 'glass' },
  fabric: { pen: 0.2, step: 'carpet', fx: 'fabric' },
  tile: { pen: 9, step: 'tile', fx: 'dust' },
  carpet: { pen: 9, step: 'carpet', fx: 'fabric' },
  grass: { pen: 9, step: 'grass', fx: 'dirt' },
  dirt: { pen: 9, step: 'grass', fx: 'dirt' },
  gravel: { pen: 9, step: 'gravel', fx: 'dirt' },
  electronics: { pen: 0.5, step: 'metal', fx: 'spark' },
  flesh: { pen: 0.35, step: 'carpet', fx: 'blood' },
  shield: { pen: 9, step: 'metal', fx: 'spark' },
};

let _colId = 1;

export class World {
  constructor() {
    this.cellSize = 2;
    this.cells = new Map();
    this.colliders = [];
    this.surfaces = [];
    this.stamp = 1;
    this.events = [];
    this.time = 0;
    this._q = [];
    this.navDirty = []; // AABBs whose surroundings need nav refresh
    this.surfaceOps = []; // replay log (multiplayer late join / sync)
    this.softHit = null;
    this.logOps = false;
  }

  emit(type, data) { data.type = type; this.events.push(data); return data; }

  _key(cx, cz) { return (cx + 2048) + (cz + 2048) * 4096; }

  addBox(x0, y0, z0, x1, y1, z1, mat = 'concrete', flags = F_ALL, extra) {
    const c = { id: _colId++, x0, y0, z0, x1, y1, z1, mat, flags, enabled: true, surface: null, kind: 'static', ref: null, _s: 0 };
    if (extra) Object.assign(c, extra);
    this.colliders.push(c);
    this._insert(c);
    return c;
  }

  _insert(c) {
    const cs = this.cellSize;
    const a0 = Math.floor(c.x0 / cs), a1 = Math.floor(c.x1 / cs), b0 = Math.floor(c.z0 / cs), b1 = Math.floor(c.z1 / cs);
    for (let cz = b0; cz <= b1; cz++) for (let cx = a0; cx <= a1; cx++) {
      const k = this._key(cx, cz); let l = this.cells.get(k);
      if (!l) { l = []; this.cells.set(k, l); }
      l.push(c);
    }
  }

  _remove(c) {
    const cs = this.cellSize;
    const a0 = Math.floor(c.x0 / cs), a1 = Math.floor(c.x1 / cs), b0 = Math.floor(c.z0 / cs), b1 = Math.floor(c.z1 / cs);
    for (let cz = b0; cz <= b1; cz++) for (let cx = a0; cx <= a1; cx++) {
      const l = this.cells.get(this._key(cx, cz)); if (!l) continue;
      const i = l.indexOf(c); if (i >= 0) l.splice(i, 1);
    }
  }

  removeCollider(c) {
    this._remove(c);
    const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1);
  }

  moveCollider(c, x0, y0, z0, x1, y1, z1) {
    this._remove(c);
    c.x0 = x0; c.y0 = y0; c.z0 = z0; c.x1 = x1; c.y1 = y1; c.z1 = z1;
    this._insert(c);
  }

  addSurface(o) {
    const s = new Surface(this.surfaces.length, o);
    this.surfaces.push(s);
    const h = s.thick / 2;
    let c;
    const flags = o.flags ?? F_ALL;
    if (s.axis === 0) c = this.addBox(s.n - h, s.v0, s.u0, s.n + h, s.v1, s.u1, s.simMat, flags);
    else if (s.axis === 2) c = this.addBox(s.u0, s.v0, s.n - h, s.u1, s.v1, s.n + h, s.simMat, flags);
    else c = this.addBox(s.u0, s.n - h, s.v0, s.u1, s.n + h, s.v1, s.simMat, flags);
    c.surface = s; c.kind = 'surface'; s.collider = c;
    return s;
  }

  markNavDirty(c, pad = 0.8) {
    this.navDirty.push({ x0: c.x0 - pad, y0: c.y0 - 1, z0: c.z0 - pad, x1: c.x1 + pad, y1: c.y1 + 1, z1: c.z1 + pad });
  }

  // --- surface damage (logged for network replay) ---------------------------
  carve(s, u, v, r, panelDmg, frameDmg, seed, force, scorch) {
    const hadOpen = s.anyOpen;
    const n = s.carve(u, v, r, panelDmg, frameDmg, seed, force, scorch);
    if (this.logOps) this.surfaceOps.push([0, s.id, +u.toFixed(3), +v.toFixed(3), r, panelDmg, frameDmg, seed, force ? 1 : 0, scorch || 0]);
    if (s.anyOpen && (n > 0 || frameDmg > 0)) { if (r > 0.15 || !hadOpen) this.markNavDirty(s.collider); }
    return n;
  }
  carveRect(s, ua, va, ub, vb, frame, force, scorch, seed) {
    const n = s.carveRect(ua, va, ub, vb, frame, force, scorch, seed);
    if (this.logOps) this.surfaceOps.push([1, s.id, ua, va, ub, vb, frame ? 1 : 0, force ? 1 : 0, scorch, seed]);
    this.markNavDirty(s.collider);
    return n;
  }
  destroySurface(s) { s.destroyAll(); if (this.logOps) this.surfaceOps.push([2, s.id]); this.markNavDirty(s.collider); }
  reinforceSurface(s) { s.reinforce(); if (this.logOps) this.surfaceOps.push([3, s.id]); this.markNavDirty(s.collider); }
  setSurfacePresent(s, p) { s.setPresent(p); if (this.logOps) this.surfaceOps.push([4, s.id, p ? 1 : 0]); this.markNavDirty(s.collider); }
  applyOp(op) {
    const s = this.surfaces[op[1]]; if (!s) return;
    switch (op[0]) {
      case 0: s.carve(op[2], op[3], op[4], op[5], op[6], op[7], !!op[8], op[9]); break;
      case 1: s.carveRect(op[2], op[3], op[4], op[5], !!op[6], !!op[7], op[8], op[9]); break;
      case 2: s.destroyAll(); break;
      case 3: s.reinforce(); break;
      case 4: s.setPresent(!!op[2]); break;
    }
    this.markNavDirty(s.collider);
  }

  // --- queries --------------------------------------------------------------
  // Collect colliders overlapping the box that match flags. Returns count; results in out[].
  queryBox(x0, y0, z0, x1, y1, z1, flags, out) {
    const cs = this.cellSize, stamp = ++this.stamp;
    const a0 = Math.floor(x0 / cs), a1 = Math.floor(x1 / cs), b0 = Math.floor(z0 / cs), b1 = Math.floor(z1 / cs);
    let n = 0;
    for (let cz = b0; cz <= b1; cz++) for (let cx = a0; cx <= a1; cx++) {
      const l = this.cells.get(this._key(cx, cz)); if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const c = l[i];
        if (c._s === stamp) continue; c._s = stamp;
        if (!c.enabled || !(c.flags & flags)) continue;
        if (c.x0 >= x1 || c.x1 <= x0 || c.y0 >= y1 || c.y1 <= y0 || c.z0 >= z1 || c.z1 <= z0) continue;
        out[n++] = c;
      }
    }
    return n;
  }

  // First collider that blocks movement of the given box (surface holes respected), or null.
  // With soft=true, things that can be opened or broken (doors, glass, barricades)
  // do not block; the last one touched is reported in this.softHit instead.
  boxBlocked(x0, y0, z0, x1, y1, z1, ignore, soft) {
    const q = this._q; const n = this.queryBox(x0, y0, z0, x1, y1, z1, F_SOLID, q);
    for (let i = 0; i < n; i++) {
      const c = q[i];
      if (c === ignore) continue;
      if (c.surface && !c.surface.blocksBox(x0, y0, z0, x1, y1, z1)) continue;
      if (soft && (c.kind === 'glass' || c.kind === 'door' || (c.surface && c.surface.style === 'barricade'))) { this.softHit = c; continue; }
      return c;
    }
    return null;
  }

  // Highest walkable top under a square footprint, searching from yTop down to yTop-maxDrop.
  // Returns -Infinity if nothing. Sets this.groundCol.
  groundBelow(x, z, half, yTop, maxDrop) {
    const q = this._q; const n = this.queryBox(x - half, yTop - maxDrop, z - half, x + half, yTop + 0.001, z + half, F_SOLID, q);
    let best = -Infinity; this.groundCol = null;
    for (let i = 0; i < n; i++) {
      const c = q[i];
      if (c.y1 > yTop + 0.001 || c.y1 <= best || c.kind === 'glass' || c.kind === 'door') continue;
      if (c.surface && !c.surface.blocksBox(x - half, c.y0, z - half, x + half, c.y1, z + half)) continue;
      best = c.y1; this.groundCol = c;
    }
    return best;
  }

  // Nearest ray hit. dir must be normalised. hit: {t,tOut,col,nx,ny,nz}. Colliders
  // containing the origin are ignored. Surface holes let the ray through.
  raycast(ox, oy, oz, dx, dy, dz, maxT, flags, hit, skip) {
    const cs = this.cellSize, stamp = ++this.stamp;
    let cx = Math.floor(ox / cs), cz = Math.floor(oz / cs);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const idx = dx !== 0 ? 1 / dx : 1e30, idy = dy !== 0 ? 1 / dy : 1e30, idz = dz !== 0 ? 1 / dz : 1e30;
    const tdx = dx !== 0 ? Math.abs(cs * idx) : Infinity, tdz = dz !== 0 ? Math.abs(cs * idz) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? (cx + 1) * cs - ox : ox - cx * cs) * Math.abs(idx) : Infinity;
    let tmz = dz !== 0 ? (dz > 0 ? (cz + 1) * cs - oz : oz - cz * cs) * Math.abs(idz) : Infinity;
    let best = maxT, found = false;
    for (let guard = 0; guard < 400; guard++) {
      const l = this.cells.get(this._key(cx, cz));
      if (l) {
        for (let i = 0; i < l.length; i++) {
          const c = l[i];
          if (c._s === stamp) continue; c._s = stamp;
          if (!c.enabled || !(c.flags & flags) || c === skip) continue;
          // slab test
          let t0 = (c.x0 - ox) * idx, t1 = (c.x1 - ox) * idx, ax = 0;
          if (dx === 0) { if (ox < c.x0 || ox > c.x1) continue; t0 = -Infinity; t1 = Infinity; }
          else if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
          let u0 = (c.y0 - oy) * idy, u1 = (c.y1 - oy) * idy;
          if (dy === 0) { if (oy < c.y0 || oy > c.y1) continue; u0 = -Infinity; u1 = Infinity; }
          else if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
          if (u0 > t0) { t0 = u0; ax = 1; }
          if (u1 < t1) t1 = u1;
          if (t0 > t1) continue;
          let v0 = (c.z0 - oz) * idz, v1 = (c.z1 - oz) * idz;
          if (dz === 0) { if (oz < c.z0 || oz > c.z1) continue; v0 = -Infinity; v1 = Infinity; }
          else if (v0 > v1) { const t = v0; v0 = v1; v1 = t; }
          if (v0 > t0) { t0 = v0; ax = 2; }
          if (v1 < t1) t1 = v1;
          if (t0 > t1 || t0 < 0 || t0 >= best) continue;
          if (c.surface && c.surface.rayPasses(ox, oy, oz, dx, dy, dz)) continue;
          best = t0; found = true;
          hit.t = t0; hit.tOut = t1; hit.col = c;
          hit.nx = ax === 0 ? -sx : 0; hit.ny = ax === 1 ? (dy > 0 ? -1 : 1) : 0; hit.nz = ax === 2 ? -sz : 0;
        }
      }
      const tn = tmx < tmz ? tmx : tmz;
      if (best <= tn || tn > maxT) break;
      if (tmx < tmz) { cx += sx; tmx += tdx; } else { cz += sz; tmz += tdz; }
    }
    return found;
  }

  // Line-of-sight test between two points.
  los(ax, ay, az, bx, by, bz, flags = F_VISION) {
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-4) return true;
    dx /= d; dy /= d; dz /= d;
    return !this.raycast(ax, ay, az, dx, dy, dz, d, flags, _hit);
  }
}

const _hit = { t: 0, tOut: 0, col: null, nx: 0, ny: 0, nz: 0 };
export function makeHit() { return { t: 0, tOut: 0, col: null, nx: 0, ny: 0, nz: 0 }; }
