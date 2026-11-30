// Destructible surface: a thin axis-aligned slab whose integrity is stored in a
// texel mask. The same mask drives rendering (GPU array texture layer), bullet /
// vision raycasts and movement collision, so what you see is what you can shoot
// and walk through.
//
// Mask channels (RGBA8 per texel):
//   R  panel integrity   (>=128 intact)   - drywall sheet / planks / floor boards
//   G  frame integrity   (>=128 intact)   - studs / joists inside the slab
//   B  reinforcement     (>=128 armoured) - metal reinforcement sheet
//   A  scorch amount     (0..255)         - soot from explosives / burns

export const COARSE = 0.25; // metres per passability cell
export const MAX_W = 256;
export const MAX_H = 128;

function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Surface {
  constructor(id, o) {
    this.id = id;
    this.axis = o.axis;            // normal axis: 0=x, 1=y, 2=z
    this.n = o.n;                  // centre coordinate along the normal axis
    this.thick = o.thick ?? 0.12;
    this.u0 = o.u0; this.u1 = o.u1; this.v0 = o.v0; this.v1 = o.v1;
    this.style = o.style || 'drywall'; // drywall | floor | barricade | hatch
    this.matA = o.matA || 'plaster_white'; // visual material on +normal side
    this.matB = o.matB || this.matA;       // visual material on -normal side
    this.simMat = o.simMat || (this.style === 'barricade' ? 'wood' : this.style === 'drywall' ? 'drywall' : 'wood');
    this.zone = o.zone || 0;
    this.slot = o.slot || null;    // owning opening (barricade slots)
    const ul = this.u1 - this.u0, vl = this.v1 - this.v0;
    const res = Math.min(o.res || 32, (MAX_W - 0.01) / ul, (MAX_H - 0.01) / vl);
    this.res = res;
    this.w = Math.max(2, Math.ceil(ul * res));
    this.h = Math.max(2, Math.ceil(vl * res));
    this.mask = new Uint8Array(this.w * this.h * 4);
    this.cw = Math.max(1, Math.ceil(ul / COARSE - 1e-6));
    this.ch = Math.max(1, Math.ceil(vl / COARSE - 1e-6));
    this.open = new Uint8Array(this.cw * this.ch);
    this.reinforced = false;
    this.present = o.present !== false; // barricades can be absent
    this.total = this.w * this.h;
    this.removed = 0;
    this.hits = 0;                 // melee hit counter for barricades
    this.version = 0;
    this.dx0 = 0; this.dy0 = 0; this.dx1 = this.w; this.dy1 = this.h; // dirty rect for GPU upload
    this.collider = null;
    this.anyOpen = false;
    this.reset(true);
  }

  // World-space point for (u,v) on the centre plane.
  point(u, v, out) {
    if (this.axis === 0) { out.x = this.n; out.y = v; out.z = u; }
    else if (this.axis === 2) { out.x = u; out.y = v; out.z = this.n; }
    else { out.x = u; out.y = this.n; out.z = v; }
    return out;
  }
  uOf(x, y, z) { return this.axis === 0 ? z : x; }
  vOf(x, y, z) { return this.axis === 1 ? z : y; }
  nOf(x, y, z) { return this.axis === 0 ? x : this.axis === 1 ? y : z; }

  reset(initial) {
    const { w, h, mask, res, style } = this;
    const present = this.present;
    for (let i = 0; i < w * h; i++) { mask[i * 4] = present ? 255 : 0; mask[i * 4 + 1] = 0; mask[i * 4 + 2] = 0; mask[i * 4 + 3] = 0; }
    if (present && (style === 'drywall' || style === 'floor')) {
      // studs (walls) / joists (floors): lines along v every 0.4 m of u, plus plates.
      const sw = Math.max(1, Math.round(0.05 * res));
      const span = this.u1 - this.u0;
      const count = Math.max(1, Math.round(span / 0.4));
      for (let k = 0; k <= count; k++) {
        const uc = Math.min(w - 1, Math.max(0, Math.round((k / count) * (w - sw))));
        for (let y = 0; y < h; y++) for (let x = uc; x < Math.min(w, uc + sw); x++) mask[(y * w + x) * 4 + 1] = 255;
      }
      if (style === 'drywall') {
        const mid = Math.round(h * 0.5);
        for (let x = 0; x < w; x++) {
          for (let k = 0; k < sw; k++) {
            mask[(k * w + x) * 4 + 1] = 255;
            mask[((h - 1 - k) * w + x) * 4 + 1] = 255;
            if (h > 40) mask[((mid + k) * w + x) * 4 + 1] = 255;
          }
        }
      } else {
        // floors: cross blocking every ~1.6 m
        const vl = this.v1 - this.v0, rows = Math.max(1, Math.round(vl / 1.6));
        for (let k = 0; k <= rows; k++) {
          const vc = Math.min(h - sw, Math.round((k / rows) * (h - sw)));
          for (let x = 0; x < w; x++) for (let j = 0; j < sw; j++) mask[((vc + j) * w + x) * 4 + 1] = 255;
        }
      }
    }
    this.open.fill(present ? 0 : 1);
    this.anyOpen = !present;
    this.reinforced = false;
    this.removed = present ? 0 : this.total;
    this.hits = 0;
    this.dx0 = 0; this.dy0 = 0; this.dx1 = w; this.dy1 = h;
    if (!initial) this.version++;
  }

  setPresent(p) { this.present = p; this.reset(false); }

  reinforce() {
    const { w, h, mask } = this;
    for (let i = 0; i < w * h; i++) { mask[i * 4] = 255; mask[i * 4 + 2] = 255; mask[i * 4 + 3] = 0; }
    this.reinforced = true; this.open.fill(0); this.anyOpen = false; this.removed = 0;
    this.dx0 = 0; this.dy0 = 0; this.dx1 = w; this.dy1 = h; this.version++;
  }

  _dirty(x0, y0, x1, y1) {
    if (this.dx1 <= this.dx0) { this.dx0 = x0; this.dy0 = y0; this.dx1 = x1; this.dy1 = y1; }
    else {
      if (x0 < this.dx0) this.dx0 = x0; if (y0 < this.dy0) this.dy0 = y0;
      if (x1 > this.dx1) this.dx1 = x1; if (y1 > this.dy1) this.dy1 = y1;
    }
    this.version++;
  }

  // Carve a ragged circular hole. panelDmg/frameDmg are subtracted from the R/G
  // channels, so weak tools need several hits to clear studs. Returns texels of
  // panel removed (used to scale debris). `force` bypasses reinforcement.
  carve(u, v, radius, panelDmg = 255, frameDmg = 0, seed = 0, force = false, scorch = 0) {
    if (!this.present) return 0;
    if (this.reinforced && !force) return 0;
    const { w, h, mask, res } = this;
    const cx = (u - this.u0) * res, cy = (v - this.v0) * res, rr = radius * res;
    const pad = rr * 1.3 + 1 + scorch * res;
    const x0 = Math.max(0, Math.floor(cx - pad)), x1 = Math.min(w, Math.ceil(cx + pad));
    const y0 = Math.max(0, Math.floor(cy - pad)), y1 = Math.min(h, Math.ceil(cy + pad));
    if (x1 <= x0 || y1 <= y0) return 0;
    let removed = 0;
    const sr = (radius + scorch) * res;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const i = (y * w + x) * 4;
        const jr = rr * (0.82 + 0.36 * hash2(x >> 1, y >> 1, seed));
        if (d <= jr || (rr < 1.2 && d <= 0.75)) {
          if (mask[i] >= 128) {
            const nv = mask[i] - panelDmg;
            if (nv < 128) { removed++; mask[i] = 0; } else mask[i] = nv;
          }
          if (frameDmg > 0 && mask[i + 1] > 0) { const g = mask[i + 1] - frameDmg; mask[i + 1] = g < 128 ? 0 : g; }
          if (force) mask[i + 2] = 0;
        }
        if (scorch > 0 && d < sr) {
          const s = Math.min(255, mask[i + 3] + 255 * (1 - d / sr) * 1.4);
          mask[i + 3] = s;
        }
      }
    }
    this.removed += removed;
    this._dirty(x0, y0, x1, y1);
    this._recomputeOpen(x0, y0, x1, y1);
    return removed;
  }

  carveRect(ua, va, ub, vb, frame = true, force = false, scorch = 0.25, seed = 1) {
    if (!this.present) return 0;
    if (this.reinforced && !force) return 0;
    const { w, h, mask, res } = this;
    const fx0 = (ua - this.u0) * res, fx1 = (ub - this.u0) * res, fy0 = (va - this.v0) * res, fy1 = (vb - this.v0) * res;
    const sp = scorch * res;
    const x0 = Math.max(0, Math.floor(fx0 - sp - 2)), x1 = Math.min(w, Math.ceil(fx1 + sp + 2));
    const y0 = Math.max(0, Math.floor(fy0 - sp - 2)), y1 = Math.min(h, Math.ceil(fy1 + sp + 2));
    if (x1 <= x0 || y1 <= y0) return 0;
    let removed = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        const j = (hash2(x >> 1, y >> 1, seed) - 0.5) * 2.2;
        const ddx = Math.max(fx0 - x - 0.5, x + 0.5 - fx1), ddy = Math.max(fy0 - y - 0.5, y + 0.5 - fy1);
        const d = Math.max(ddx, ddy); // signed distance outside rect (texels)
        if (d + j <= 0) {
          if (mask[i] >= 128) removed++;
          mask[i] = 0; if (frame) mask[i + 1] = 0; if (force) mask[i + 2] = 0;
        }
        if (sp > 0 && d < sp) { const s = Math.min(255, mask[i + 3] + 255 * (1 - Math.max(0, d) / sp)); mask[i + 3] = s; }
      }
    }
    this.removed += removed;
    this._dirty(x0, y0, x1, y1);
    this._recomputeOpen(x0, y0, x1, y1);
    return removed;
  }

  destroyAll() {
    if (!this.present) return;
    const { w, h, mask } = this;
    for (let i = 0; i < w * h; i++) { mask[i * 4] = 0; mask[i * 4 + 1] = 0; mask[i * 4 + 2] = 0; }
    this.removed = this.total; this.open.fill(1); this.anyOpen = true; this.reinforced = false;
    this.dx0 = 0; this.dy0 = 0; this.dx1 = w; this.dy1 = h; this.version++;
  }

  get removedFraction() { return this.removed / this.total; }

  _recomputeOpen(x0, y0, x1, y1) {
    const { w, h, mask, res, cw, ch, open } = this;
    const c0x = Math.max(0, Math.floor(x0 / res / COARSE)), c1x = Math.min(cw, Math.ceil(x1 / res / COARSE));
    const c0y = Math.max(0, Math.floor(y0 / res / COARSE)), c1y = Math.min(ch, Math.ceil(y1 / res / COARSE));
    const cs = COARSE * res;
    for (let cy = c0y; cy < c1y; cy++) {
      for (let cx = c0x; cx < c1x; cx++) {
        const tx0 = Math.floor(cx * cs), tx1 = Math.min(w, Math.ceil((cx + 1) * cs));
        const ty0 = Math.floor(cy * cs), ty1 = Math.min(h, Math.ceil((cy + 1) * cs));
        let gone = 0, tot = 0;
        for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
          const i = (y * w + x) * 4; tot++;
          if (mask[i] < 128 && mask[i + 1] < 128) gone++;
        }
        const o = tot > 0 && gone >= tot * 0.8 ? 1 : 0;
        open[cy * cw + cx] = o;
        if (o) this.anyOpen = true;
      }
    }
  }

  // Is the panel gone at (u,v)? Used by bullet / vision rays.
  holeAt(u, v) {
    if (!this.present) return true;
    if (u < this.u0 || u >= this.u1 || v < this.v0 || v >= this.v1) return false;
    const x = Math.min(this.w - 1, ((u - this.u0) * this.res) | 0), y = Math.min(this.h - 1, ((v - this.v0) * this.res) | 0);
    return this.mask[(y * this.w + x) * 4] < 128;
  }

  // Does this surface block an AABB (movement)? True if any coarse cell
  // overlapped by the box footprint on the slab is still closed.
  blocksBox(x0, y0, z0, x1, y1, z1) {
    if (!this.present) return false;
    if (!this.anyOpen) return true;
    let ua, ub, va, vb;
    if (this.axis === 0) { ua = z0; ub = z1; va = y0; vb = y1; }
    else if (this.axis === 2) { ua = x0; ub = x1; va = y0; vb = y1; }
    else { ua = x0; ub = x1; va = z0; vb = z1; }
    const e = 0.02;
    const c0x = Math.max(0, Math.floor((ua + e - this.u0) / COARSE)), c1x = Math.min(this.cw - 1, Math.floor((ub - e - this.u0) / COARSE));
    const c0y = Math.max(0, Math.floor((va + e - this.v0) / COARSE)), c1y = Math.min(this.ch - 1, Math.floor((vb - e - this.v0) / COARSE));
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) if (!this.open[cy * this.cw + cx]) return true;
    return false;
  }

  // Ray passes if the panel is gone where the ray crosses the centre plane.
  rayPasses(ox, oy, oz, dx, dy, dz) {
    if (!this.present) return true;
    if (this.removed === 0) return false;
    const a = this.axis;
    const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz;
    if (d === 0) return false;
    const t = (this.n - o) / d;
    const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
    return this.holeAt(this.uOf(px, py, pz), this.vOf(px, py, pz));
  }

  // Largest clear opening near a point, in metres (used by AI to judge holes).
  openFraction() { let c = 0; for (let i = 0; i < this.open.length; i++) c += this.open[i]; return c / this.open.length; }
}
