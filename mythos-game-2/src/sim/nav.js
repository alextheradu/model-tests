// Navigation grid. Nodes are flood-filled from spawn points using the real
// collision world (0.5 m cells, multi-level), so stairs, balconies, holes blown
// through walls and floors, opened doors and broken barricades all become
// walkable the moment the collision changes. Edges remember "gates" (doors,
// glass, barricades) so bots know they must open or break something.
import { F_SOLID } from './world.js';

export const CELL = 0.5;
const NH = 0.17;          // nav agent half width
const DX = [1, 0, -1, 0, 1, -1, -1, 1], DZ = [0, 1, 0, -1, 1, 1, -1, -1];
export const E_WALK = 0, E_VAULT = 1, E_DROP = 2, E_CROUCH = 3;

class Heap {
  constructor() { this.a = []; this.f = null; }
  push(i) { const a = this.a, f = this.f; let k = a.length; a.push(i); while (k > 0) { const p = (k - 1) >> 1; if (f[a[p]] <= f[i]) break; a[k] = a[p]; k = p; } a[k] = i; }
  pop() {
    const a = this.a, f = this.f; const top = a[0]; const last = a.pop();
    if (a.length) { let k = 0; const n = a.length; for (; ;) { let c = k * 2 + 1; if (c >= n) break; if (c + 1 < n && f[a[c + 1]] < f[a[c]]) c++; if (f[a[c]] >= f[last]) break; a[k] = a[c]; k = c; } a[k] = last; }
    return top;
  }
}

export class Nav {
  constructor(sim) {
    this.sim = sim; this.w = sim.world;
    this.cap = 1 << 15;
    this.alloc(this.cap);
    this.n = 0; this.cells = new Map(); this.gates = new Map(); this.version = 0;
    this.heap = new Heap(); this.stamp = 0;
    this.build();
  }
  alloc(cap) {
    const g = (T, m) => { const a = new T(cap * m); return a; };
    const copy = (o, a) => { if (o) a.set(o); return a; };
    this.X = copy(this.X, g(Float32Array, 1)); this.Y = copy(this.Y, g(Float32Array, 1)); this.Z = copy(this.Z, g(Float32Array, 1));
    this.NB = copy(this.NB, new Int32Array(cap * 8).fill(-1)); this.ET = copy(this.ET, g(Uint8Array, 8)); this.EC = copy(this.EC, g(Float32Array, 8));
    this.DEAD = copy(this.DEAD, g(Uint8Array, 1)); this.CR = copy(this.CR, g(Uint8Array, 1));
    this.G = g(Float32Array, 1); this.F = g(Float32Array, 1); this.FROM = g(Int32Array, 1); this.ST = g(Int32Array, 1); this.CL = g(Int32Array, 1);
    this.heapF = this.F;
    if (this.heap) this.heap.f = this.F;
    this.cap = cap;
  }
  key(ix, iz) { return (ix + 4096) + (iz + 4096) * 8192; }

  build() {
    this.n = 0; this.cells.clear(); this.gates.clear(); this.NB.fill(-1);
    const q = [];
    for (const s of this.sim.map.navSeeds) { const id = this.ensure(Math.floor(s.x / CELL), Math.floor(s.z / CELL), s.y + 0.3, 1.0); if (id >= 0) q.push(id); }
    this._flood(q);
    this.version++;
  }
  rebuildAll() { this.build(); }

  _flood(q) {
    let head = 0;
    const b = this.sim.map.bounds;
    while (head < q.length) {
      const id = q[head++];
      const before = this.n;
      this.link(id, b);
      for (let i = before; i < this.n; i++) q.push(i);
    }
  }

  // Find or create the node in cell (ix,iz) whose floor lies within [y-down, y+0.51].
  ensure(ix, iz, y, down) {
    const k = this.key(ix, iz); const l = this.cells.get(k);
    if (l) for (let i = 0; i < l.length; i++) { const id = l[i]; if (!this.DEAD[id] && this.Y[id] <= y + 0.52 && this.Y[id] >= y - down - 0.02) return id; }
    const x = (ix + 0.5) * CELL, z = (iz + 0.5) * CELL, w = this.w;
    const g = w.groundBelow(x, z, NH, y + 0.51, down + 0.52);
    if (g === -Infinity) return -1;
    if (l) for (let i = 0; i < l.length; i++) { const id = l[i]; if (!this.DEAD[id] && Math.abs(this.Y[id] - g) < 0.3) return id; }
    // clearance: standing, else crouching
    let cr = 0;
    if (w.boxBlocked(x - NH, g + 0.06, z - NH, x + NH, g + 1.72, z + NH, null, true)) {
      if (w.boxBlocked(x - NH, g + 0.06, z - NH, x + NH, g + 1.15, z + NH, null, true)) return -1;
      cr = 1;
    }
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const id = this.n++;
    this.X[id] = x; this.Y[id] = g; this.Z[id] = z; this.DEAD[id] = 0; this.CR[id] = cr;
    for (let e = 0; e < 8; e++) this.NB[id * 8 + e] = -1;
    if (l) l.push(id); else this.cells.set(k, [id]);
    return id;
  }

  // (Re)compute the outgoing edges of a node.
  link(id, b) {
    const w = this.w, x = this.X[id], y = this.Y[id], z = this.Z[id];
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    b = b || this.sim.map.bounds;
    for (let e = 0; e < 8; e++) {
      const ei = id * 8 + e;
      this.NB[ei] = -1; this.gates.delete(ei);
      const dx = DX[e], dz = DZ[e];
      const tx = x + dx * CELL, tz = z + dz * CELL;
      if (tx < b.x0 || tx > b.x1 || tz < b.z0 || tz > b.z1) continue;
      w.softHit = null;
      let t = this.ensure(ix + dx, iz + dz, y, 0.6);
      let type = E_WALK, cost = e < 4 ? CELL : CELL * 1.4142, gate = null;
      if (t >= 0) {
        const ty = this.Y[t], top = Math.max(y, ty);
        // the body must fit at the midpoint (and for diagonals at both orthogonal midpoints)
        const hgt = (this.CR[id] || this.CR[t]) ? 1.1 : 1.65;
        let blocked = w.boxBlocked((x + tx) / 2 - NH, top + 0.08, (z + tz) / 2 - NH, (x + tx) / 2 + NH, top + hgt, (z + tz) / 2 + NH, null, true);
        if (!blocked && e >= 4) blocked = w.boxBlocked(tx - NH, top + 0.08, z - NH, tx + NH, top + hgt, z + NH, null, true) || w.boxBlocked(x - NH, top + 0.08, tz - NH, x + NH, top + hgt, tz + NH, null, true);
        if (blocked) t = -1;
        else { gate = w.softHit; if (this.CR[id] || this.CR[t]) { type = E_CROUCH; cost *= 1.6; } }
      }
      if (t < 0 && e < 4) {
        // drop: nothing to stand on next door but there is floor further down
        w.softHit = null;
        if (!w.boxBlocked(tx - NH, y + 0.08, tz - NH, tx + NH, y + 1.65, tz + NH, null, true) && !w.boxBlocked((x + tx) / 2 - NH, y + 0.08, (z + tz) / 2 - NH, (x + tx) / 2 + NH, y + 1.65, (z + tz) / 2 + NH, null, true)) {
          const g = w.groundBelow(tx, tz, NH, y - 0.55, 3.3);
          if (g > -Infinity && w.softHit === null) { t = this.ensure(ix + dx, iz + dz, g + 0.2, 0.4); if (t >= 0 && this.Y[t] < y - 0.5) { type = E_DROP; cost = CELL + 3 + (y - this.Y[t]); } else t = -1; }
        }
        // vault: low obstacle with a landing beyond it
        if (t < 0) {
          w.softHit = null;
          const v = this._vault(x, y, z, dx, dz);
          if (v) { t = this.ensure(Math.floor(v.x / CELL), Math.floor(v.z / CELL), v.y + 0.2, 0.5); if (t >= 0 && t !== id) { type = E_VAULT; cost = 1.5 + 2.5 + Math.max(0, y - this.Y[t]) * 0.5; gate = w.softHit; } else t = -1; }
        }
      }
      if (t < 0) continue;
      if (gate) { this.gates.set(ei, gate); cost += gate.kind === 'door' ? 0.8 : gate.kind === 'glass' ? 2.5 : 5; }
      this.NB[ei] = t; this.ET[ei] = type; this.EC[ei] = cost;
    }
  }

  _vault(x, y, z, fx, fz) {
    const w = this.w, H = 0.2;
    const pr = (px, py, pz, h) => w.boxBlocked(px - H, py, pz - H, px + H, py + h, pz + H, null, true);
    const hard = (px, py, pz, h) => w.boxBlocked(px - H, py, pz - H, px + H, py + h, pz + H, null, false);
    if (!hard(x + fx * 0.45, y + 0.12, z + fz * 0.45, 0.6) && !hard(x + fx * 0.8, y + 0.12, z + fz * 0.8, 0.6)) return null;
    for (let hh = 0.4; hh <= 1.31; hh += 0.1) {
      let clear = true;
      for (let d = 0; d <= 1.21 && clear; d += 0.3) if (pr(x + fx * d, y + hh, z + fz * d, 0.8)) clear = false;
      if (!clear) continue;
      for (const dist of [1.2, 1.5]) {
        const lx = x + fx * dist, lz = z + fz * dist;
        if (dist > 1.21 && pr(lx, y + hh, lz, 0.8)) continue;
        const g = w.groundBelow(lx, lz, H, y + hh + 0.01, hh + 3.2);
        if (g === -Infinity || pr(lx, g + 0.01, lz, 1.0)) continue;
        return { x: lx, y: g, z: lz };
      }
    }
    return null;
  }

  // Refresh nodes inside the given boxes (called when collision changed).
  processDirty(boxes) {
    const seen = new Set(), list = [];
    for (const bx of boxes) {
      const a0 = Math.floor(bx.x0 / CELL), a1 = Math.floor(bx.x1 / CELL), b0 = Math.floor(bx.z0 / CELL), b1 = Math.floor(bx.z1 / CELL);
      for (let iz = b0; iz <= b1; iz++) for (let ix = a0; ix <= a1; ix++) {
        const l = this.cells.get(this.key(ix, iz)); if (!l) continue;
        for (const id of l) { if (this.DEAD[id] || seen.has(id)) continue; if (this.Y[id] < bx.y0 - 3.5 || this.Y[id] > bx.y1 + 0.5) continue; seen.add(id); list.push(id); }
      }
    }
    const w = this.w;
    // nodes that lost their floor die
    for (const id of list) {
      const g = w.groundBelow(this.X[id], this.Z[id], NH, this.Y[id] + 0.1, 0.25);
      if (g === -Infinity || w.boxBlocked(this.X[id] - NH, this.Y[id] + 0.06, this.Z[id] - NH, this.X[id] + NH, this.Y[id] + 1.15, this.Z[id] + NH, null, true)) { this.DEAD[id] = 1; for (let e = 0; e < 8; e++) { this.NB[id * 8 + e] = -1; this.gates.delete(id * 8 + e); } }
    }
    const q = [];
    for (const id of list) { if (this.DEAD[id]) continue; const before = this.n; this.link(id); for (let i = before; i < this.n; i++) q.push(i); }
    this._flood(q);
    this.version++;
  }

  nearest(x, y, z, maxR = 3) {
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    let best = -1, bd = Infinity;
    const R = Math.ceil(maxR / CELL);
    for (let r = 0; r <= R; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const l = this.cells.get(this.key(ix + dx, iz + dz)); if (!l) continue;
        for (const id of l) {
          if (this.DEAD[id]) continue;
          const d = (this.X[id] - x) ** 2 + (this.Z[id] - z) ** 2 + ((this.Y[id] - y) * 2.5) ** 2;
          if (d < bd) { bd = d; best = id; }
        }
      }
      if (best >= 0 && r >= 1 && bd < (r * CELL) ** 2) break;
    }
    return best;
  }

  // A* from node a to node b. Returns array of node ids (a excluded) or null.
  // opts.penalty(node) adds per-node cost (danger avoidance / route variety).
  path(a, b, opts = {}) {
    if (a < 0 || b < 0) return null;
    if (a === b) return [];
    const { X, Y, Z, NB, EC, G, F, FROM, ST, CL } = this;
    const stamp = ++this.stamp, heap = this.heap; heap.a.length = 0; heap.f = F;
    const bx = X[b], by = Y[b], bz = Z[b];
    const noGates = opts.noGates, pen = opts.penalty, jitter = opts.jitter || 0, seed = opts.seed || 0, noDrop = opts.noDrop;
    G[a] = 0; F[a] = Math.hypot(X[a] - bx, (Y[a] - by) * 1.5, Z[a] - bz); ST[a] = stamp; CL[a] = 0; FROM[a] = -1;
    heap.push(a);
    let it = 0;
    while (heap.a.length) {
      const c = heap.pop();
      if (c === b) break;
      if (CL[c] === stamp) continue; CL[c] = stamp;
      if (++it > 40000) return null;
      for (let e = 0; e < 8; e++) {
        const ei = c * 8 + e, t = NB[ei];
        if (t < 0 || CL[t] === stamp) continue;
        let cost = EC[ei];
        if (noGates && this.gates.has(ei)) { const gt = this.gates.get(ei); if (gateClosed(gt)) continue; }
        if (noDrop && this.ET[ei] === E_DROP) continue;
        if (pen) cost += pen(t);
        if (jitter) cost *= 1 + jitter * (((Math.imul(t ^ seed, 2654435761) >>> 0) / 4294967296));
        const g = G[c] + cost;
        if (ST[t] !== stamp || g < G[t]) {
          G[t] = g; F[t] = g + Math.hypot(X[t] - bx, (Y[t] - by) * 1.5, Z[t] - bz); FROM[t] = c * 8 + e; ST[t] = stamp;
          heap.push(t);
        }
      }
    }
    if (ST[b] !== stamp || (b !== a && FROM[b] === -1)) return null;
    const out = [];
    let c = b;
    while (c !== a) { const fe = FROM[c]; out.push(fe); c = fe >> 3; }
    out.reverse(); // list of edge indices (from*8+e)
    return out;
  }

  pathPoints(a, b, opts) { const p = this.path(a, b, opts); return p ? p.map(ei => this.NB[ei]) : null; }
  dist(a, b) { const p = this.path(a, b, {}); if (!p) return Infinity; let d = 0; for (const ei of p) d += this.EC[ei]; return d; }

  // Random live node inside a rectangle at a given floor height.
  randomIn(x0, z0, x1, z1, y, rng) {
    for (let k = 0; k < 24; k++) {
      const x = x0 + (x1 - x0) * rng(), z = z0 + (z1 - z0) * rng();
      const l = this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) continue;
      for (const id of l) if (!this.DEAD[id] && Math.abs(this.Y[id] - y) < 0.8) return id;
    }
    return -1;
  }
}

export function gateClosed(c) {
  if (!c || !c.enabled) return false;
  if (c.surface) return c.surface.present;
  return true;
}
void F_SOLID;
