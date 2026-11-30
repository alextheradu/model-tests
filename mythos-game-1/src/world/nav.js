// Navigation grid: 1 m cells derived from the tile layout plus prop
// footprints. Provides A* pathfinding with clearance (so large robots keep to
// the middle of corridors), string-pulled path smoothing and grid line of sight.

import { TILE, SUB, CELL, T_SOLID, T_TUNNEL } from '../core/config.js';

const SQ2 = Math.SQRT2;
const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

export class NavGrid {
  constructor(layout) {
    this.w = layout.W * SUB; this.h = layout.H * SUB;
    const n = this.w * this.h;
    this.block = new Uint8Array(n);      // 1 = impassable
    this.opaque = new Uint8Array(n);     // 1 = blocks sight
    this.low = new Uint8Array(n);        // 1 = crawlway (small agents only)
    this.door = new Int16Array(n).fill(-1);
    this.clear = new Uint8Array(n);
    this.room = new Int16Array(n).fill(-1);
    this.doors = [];                     // set by the world; door objects with .locked/.openAmount
    for (let z = 0; z < this.h; z++) for (let x = 0; x < this.w; x++) {
      const tk = Math.floor(z / SUB) * layout.W + Math.floor(x / SUB), t = layout.tiles[tk], k = z * this.w + x;
      if (t === T_SOLID) { this.block[k] = 1; this.opaque[k] = 1; }
      else if (t === T_TUNNEL) this.low[k] = 1;
      this.room[k] = layout.roomId[tk];
    }
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n); this.gen = 0;
    this.heap = [];
  }
  idx(x, z) { return z * this.w + x; }
  inside(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
  cellOf(wx, wz) { return [Math.floor(wx / CELL), Math.floor(wz / CELL)]; }

  // world-space rect -> block cells (cells whose centre lies inside)
  blockRect(x0, z0, x1, z1, opaque = false) {
    const cx0 = Math.max(0, Math.round(x0 / CELL - 0.01)), cz0 = Math.max(0, Math.round(z0 / CELL - 0.01));
    const cx1 = Math.min(this.w, Math.round(x1 / CELL + 0.01)), cz1 = Math.min(this.h, Math.round(z1 / CELL + 0.01));
    for (let z = cz0; z < cz1; z++) for (let x = cx0; x < cx1; x++) { this.block[z * this.w + x] = 1; if (opaque) this.opaque[z * this.w + x] = 1; }
  }

  computeClearance() {
    const { w, h, block, clear } = this;
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const k = z * w + x; if (block[k]) { clear[k] = 0; continue; }
      let c = 2;
      for (let dz = -1; dz <= 1 && c === 2; dz++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, zz = z + dz;
        if (xx < 0 || zz < 0 || xx >= w || zz >= h || block[zz * w + xx]) { c = 1; break; }
      }
      clear[k] = c;
    }
  }

  passable(k, agent) {
    if (this.block[k]) return false;
    if (this.clear[k] < agent.clearance && this.door[k] < 0) return false;
    if (this.low[k] && !agent.crawl) return false;
    const d = this.door[k];
    if (d >= 0) { const door = this.doors[d]; if (door && door.blocksAI()) return false; }
    return true;
  }

  nearestFree(wx, wz, agent, maxR = 6) {
    const [cx, cz] = this.cellOf(wx, wz);
    for (let r = 0; r <= maxR; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = cx + dx, z = cz + dz;
      if (this.inside(x, z) && this.passable(z * this.w + x, agent)) return [x, z];
    }
    return null;
  }

  // A* over cells. Returns smoothed world-space waypoints or null.
  findPath(sx, sz, tx, tz, agent, maxNodes = 9000) {
    const s = this.nearestFree(sx, sz, agent), t = this.nearestFree(tx, tz, agent);
    if (!s || !t) return null;
    const { w, g, from, stamp, closed } = this, gen = ++this.gen;
    const sk = s[1] * w + s[0], tk = t[1] * w + t[0];
    if (sk === tk) return [{ x: tx, z: tz }];
    const heap = this.heap; heap.length = 0;
    const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      return top;
    };
    g[sk] = 0; from[sk] = -1; stamp[sk] = gen; push(sk, 0);
    let found = false, nodes = 0;
    while (heap.length && nodes++ < maxNodes) {
      const k = pop()[1];
      if (closed[k] === gen) continue; closed[k] = gen;
      if (k === tk) { found = true; break; }
      const x = k % w, z = (k / w) | 0;
      for (const [dx, dz, cost] of N8) {
        const nx = x + dx, nz = z + dz; if (!this.inside(nx, nz)) continue;
        const nk = nz * w + nx; if (closed[nk] === gen || !this.passable(nk, agent)) continue;
        if (dx && dz && (!this.passable(z * w + nx, agent) || !this.passable(nz * w + x, agent))) continue;
        // prefer open space slightly so paths do not hug walls
        const ng = g[k] + cost + (this.clear[nk] < 2 ? 0.35 : 0);
        if (stamp[nk] !== gen || ng < g[nk]) {
          g[nk] = ng; from[nk] = k; stamp[nk] = gen;
          const hx = Math.abs(nx - t[0]), hz = Math.abs(nz - t[1]);
          push(nk, ng + (hx + hz + (SQ2 - 2) * Math.min(hx, hz)));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = tk; k !== -1; k = from[k]) cells.push(k);
    cells.reverse();
    // string pulling
    const out = []; let anchor = 0;
    while (anchor < cells.length - 1) {
      let far = anchor + 1;
      for (let j = Math.min(cells.length - 1, anchor + 24); j > anchor + 1; j--) { if (this.walkLine(cells[anchor], cells[j], agent)) { far = j; break; } }
      const k = cells[far]; out.push({ x: (k % w + 0.5) * CELL, z: (((k / w) | 0) + 0.5) * CELL });
      anchor = far;
    }
    if (out.length) { const last = out[out.length - 1]; if (Math.hypot(last.x - tx, last.z - tz) < 1.2 && this.passableAt(tx, tz, agent)) { last.x = tx; last.z = tz; } }
    return out;
  }
  passableAt(wx, wz, agent) { const [x, z] = this.cellOf(wx, wz); return this.inside(x, z) && this.passable(z * this.w + x, agent); }

  // conservative straight-walk test between two cells (supercover)
  walkLine(ka, kb, agent) {
    const w = this.w; let x0 = ka % w, z0 = (ka / w) | 0; const x1 = kb % w, z1 = (kb / w) | 0;
    const dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0), sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
    let err = dx - dz;
    for (let n = dx + dz + 2; n > 0; n--) {
      if (!this.passable(z0 * w + x0, agent)) return false;
      if (x0 === x1 && z0 === z1) return true;
      const e2 = err * 2;
      if (e2 > -dz && e2 < dx) {       // diagonal step: both orthogonals must be free
        if (!this.passable(z0 * w + x0 + sx, agent) || !this.passable((z0 + sz) * w + x0, agent)) return false;
        err += dx - dz; x0 += sx; z0 += sz;
      } else if (e2 > -dz) { err -= dz; x0 += sx; } else { err += dx; z0 += sz; }
    }
    return true;
  }

  // Grid line of sight in world space (walls, tall props, shut doors).
  los(x0, z0, x1, z1) {
    const w = this.w;
    let cx = Math.floor(x0 / CELL), cz = Math.floor(z0 / CELL); const ex = Math.floor(x1 / CELL), ez = Math.floor(z1 / CELL);
    const dx = x1 - x0, dz = z1 - z0, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(CELL / dx) : Infinity, tdz = dz !== 0 ? Math.abs(CELL / dz) : Infinity;
    let tx = dx !== 0 ? ((dx > 0 ? (cx + 1) * CELL - x0 : x0 - cx * CELL) / Math.abs(dx)) : Infinity;
    let tz = dz !== 0 ? ((dz > 0 ? (cz + 1) * CELL - z0 : z0 - cz * CELL) / Math.abs(dz)) : Infinity;
    for (let n = 0; n < 400; n++) {
      if (cx === ex && cz === ez) return true;
      if (tx < tz) { cx += sx; tx += tdx; } else { cz += sz; tz += tdz; }
      if (!this.inside(cx, cz)) return false;
      const k = cz * w + cx;
      if (this.opaque[k]) return false;
      const d = this.door[k];
      if (d >= 0) { const door = this.doors[d]; if (door && door.openAmount < 0.4) return false; }
    }
    return false;
  }

  // Random walkable cell inside a tile rect (room), world coords.
  randomIn(rng, x0, z0, x1, z1, agent, tries = 30) {
    for (let i = 0; i < tries; i++) {
      const x = Math.floor(rng.range(x0, x1) / CELL), z = Math.floor(rng.range(z0, z1) / CELL);
      if (this.inside(x, z) && this.passable(z * this.w + x, agent)) return { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL };
    }
    return null;
  }
}
export { TILE };
