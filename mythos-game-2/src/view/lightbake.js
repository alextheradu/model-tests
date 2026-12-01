// Static light baking. Computes per-vertex irradiance (sky + one sun bounce +
// every lamp, all shadow-tested against the sim world) for static geometry and
// lazily cached probes for dynamic objects. Runs in time slices during loading.
import { F_VISION, makeHit } from '../sim/world.js';

const H = makeHit(), H2 = makeHit();
const N_RAYS = 16;
// cosine-weighted hemisphere directions around +Y (fixed stratified set)
const HEMI = [];
for (let i = 0; i < N_RAYS; i++) {
  const u = (i + 0.5) / N_RAYS, v = ((i * 0.618034) % 1);
  const r = Math.sqrt(u), th = v * Math.PI * 2;
  HEMI.push([r * Math.cos(th), Math.sqrt(1 - u), r * Math.sin(th)]);
}

export class LightBaker {
  constructor(world, map) {
    this.w = world; this.map = map;
    const e = map.env || {};
    this.sunDir = e.sunDir || { x: 0.4, y: 0.7, z: 0.3 };
    const l = Math.hypot(this.sunDir.x, this.sunDir.y, this.sunDir.z); this.sd = [this.sunDir.x / l, this.sunDir.y / l, this.sunDir.z / l];
    this.sunI = e.sunBake ?? 3; this.sunC = e.sunColor || [1, 0.95, 0.85];
    this.skyZ = e.skyZenith || [0.25, 0.4, 0.75]; this.skyH = e.skyHorizon || [0.75, 0.8, 0.9];
    this.skyI = e.skyIntensity ?? 0.42; this.amb = e.ambient ?? 0.012; this.fill = e.fill ?? 0.05; this.albedo = e.albedo ?? 0.55;
    this.dcache = new Map(); this.dv = [0, 0, 0];
    const ls = e.lampScale ?? 1;
    this.lights = map.lights.map(L => ({ x: L.x, y: L.y, z: L.z, r: ((L.color >> 16) & 255) / 255, g: ((L.color >> 8) & 255) / 255, b: (L.color & 255) / 255, i: L.intensity * ls, range: L.range, dir: L.dir }));
    // spatial hash of lights
    this.lcell = 4; this.lgrid = new Map();
    for (const L of this.lights) {
      const r = L.range, c = this.lcell;
      for (let cz = Math.floor((L.z - r) / c); cz <= Math.floor((L.z + r) / c); cz++) for (let cx = Math.floor((L.x - r) / c); cx <= Math.floor((L.x + r) / c); cx++) {
        const k = cx + cz * 1000; let a = this.lgrid.get(k); if (!a) { a = []; this.lgrid.set(k, a); } a.push(L);
      }
    }
    this.probes = new Map();
    this.out = [0, 0, 0, 0];
    this.rays = 0;
  }

  // Irradiance arriving at point p with normal n. Result in this.out = [r,g,b,skyVisibility].
  sample(px, py, pz, nx, ny, nz) {
    const w = this.w, sd = this.sd, o = this.out;
    const ox = px + nx * 0.06, oy = py + ny * 0.06, oz = pz + nz * 0.06;
    // tangent frame
    let tx, ty, tz;
    if (Math.abs(ny) < 0.9) { const il = 1 / Math.hypot(nz, nx); tx = nz * il; ty = 0; tz = -nx * il; } else { tx = 1; ty = 0; tz = 0; }
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    let r = 0, g = 0, b = 0, sky = 0, occ = 0;
    const sI = this.sunI, sc = this.sunC;
    for (let k = 0; k < N_RAYS; k++) {
      const h = HEMI[k];
      const dx = tx * h[0] + nx * h[1] + bx * h[2], dy = ty * h[0] + ny * h[1] + by * h[2], dz = tz * h[0] + nz * h[1] + bz * h[2];
      this.rays++;
      if (!w.raycast(ox, oy, oz, dx, dy, dz, 70, F_VISION, H)) {
        if (dy > -0.05) {
          const t = Math.sqrt(Math.max(0, dy));
          r += (this.skyH[0] + (this.skyZ[0] - this.skyH[0]) * t) * this.skyI; g += (this.skyH[1] + (this.skyZ[1] - this.skyH[1]) * t) * this.skyI; b += (this.skyH[2] + (this.skyZ[2] - this.skyH[2]) * t) * this.skyI;
          sky++;
        } else { r += 0.05; g += 0.05; b += 0.045; }
      } else {
        if (H.t < 0.35) occ += 1 - H.t / 0.35;
        // one bounce: direct light (sun + lamps) arriving at the hit point, cached
        const dv = this.direct(ox + dx * H.t, oy + dy * H.t, oz + dz * H.t, H.nx, H.ny, H.nz);
        const al = this.albedo / Math.PI;
        r += dv[0] * al; g += dv[1] * al; b += dv[2] * al;
      }
    }
    const k = Math.PI / N_RAYS;
    r *= k; g *= k; b *= k;
    // lamps
    const cell = this.lgrid.get(Math.floor(px / this.lcell) + Math.floor(pz / this.lcell) * 1000);
    if (cell) {
      for (let i = 0; i < cell.length; i++) {
        const L = cell[i];
        let dx = L.x - ox, dy = L.y - oy, dz = L.z - oz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > L.range * L.range) continue;
        const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d;
        const ndl = nx * dx + ny * dy + nz * dz;
        this.rays++;
        if (d > 0.12 && w.raycast(ox, oy, oz, dx, dy, dz, d - 0.1, F_VISION, H)) continue;
        const dr = d / L.range, win = 1 - dr * dr * dr * dr; const fall = win * win / (d2 + 0.25);
        let spot = 1;
        if (L.dir) { const c = -(dx * L.dir[0] + dy * L.dir[1] + dz * L.dir[2]); spot = Math.max(0, Math.min(1, (c - 0.2) / 0.5)); }
        const e = L.i * fall * spot * (Math.max(0, ndl) + this.fill);
        r += e * L.r; g += e * L.g; b += e * L.b;
      }
    }
    const ao = 1 - Math.min(0.55, occ / N_RAYS * 1.6);
    o[0] = (r + this.amb) * ao; o[1] = (g + this.amb) * ao; o[2] = (b + this.amb) * ao; o[3] = sky / N_RAYS;
    return o;
  }

  // Direct irradiance (sun + lamps, shadow tested) on a surface point; cached on a 0.6 m grid per face.
  direct(x, y, z, nx, ny, nz) {
    const face = Math.abs(nx) > 0.5 ? (nx > 0 ? 0 : 1) : Math.abs(ny) > 0.5 ? (ny > 0 ? 2 : 3) : (nz > 0 ? 4 : 5);
    const key = ((Math.floor(x / 0.6) + 512) + (Math.floor(z / 0.6) + 512) * 1024 + (Math.floor(y / 0.6) + 64) * 1048576) * 6 + face;
    let c = this.dcache.get(key);
    if (c) return c;
    c = [0, 0, 0]; this.dcache.set(key, c);
    const w = this.w, sd = this.sd;
    const ox = x + nx * 0.05, oy = y + ny * 0.05, oz = z + nz * 0.05;
    const ndl = nx * sd[0] + ny * sd[1] + nz * sd[2];
    if (ndl > 0.02) {
      this.rays++;
      if (!w.raycast(ox, oy, oz, sd[0], sd[1], sd[2], 90, F_VISION, H2)) { const e = this.sunI * ndl; c[0] += e * this.sunC[0]; c[1] += e * this.sunC[1]; c[2] += e * this.sunC[2]; }
    }
    const cell = this.lgrid.get(Math.floor(x / this.lcell) + Math.floor(z / this.lcell) * 1000);
    if (cell) for (let i = 0; i < cell.length; i++) {
      const L = cell[i];
      let dx = L.x - ox, dy = L.y - oy, dz = L.z - oz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > L.range * L.range) continue;
      const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d;
      const nl = nx * dx + ny * dy + nz * dz; if (nl <= 0) continue;
      this.rays++;
      if (d > 0.12 && w.raycast(ox, oy, oz, dx, dy, dz, d - 0.1, F_VISION, H2)) continue;
      const dr = d / L.range, win = 1 - dr * dr * dr * dr; const e = L.i * win * win / (d2 + 0.25) * nl;
      c[0] += e * L.r; c[1] += e * L.g; c[2] += e * L.b;
    }
    return c;
  }

  // Omnidirectional probe: average of six axis samples -> rgb + sky visibility.
  probe(x, y, z, out) {
    let r = 0, g = 0, b = 0, s = 0;
    const cube = out.cube || null;
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, sg = f & 1 ? -1 : 1;
      const o = this.sample(x, y, z, ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0);
      if (cube) { cube[f * 4] = o[0]; cube[f * 4 + 1] = o[1]; cube[f * 4 + 2] = o[2]; cube[f * 4 + 3] = o[3]; }
      r += o[0]; g += o[1]; b += o[2]; s += o[3];
    }
    out.r = r / 6; out.g = g / 6; out.b = b / 6; out.sky = s / 6;
    return out;
  }

  // Cached probe for dynamic objects (1 m cells). Also reports direct sun visibility.
  lightAt(x, y, z) {
    const kx = Math.floor(x), ky = Math.floor(y / 1.2), kz = Math.floor(z);
    const k = kx + kz * 4096 + ky * 16777216;
    let p = this.probes.get(k);
    if (!p) {
      p = { r: 0, g: 0, b: 0, sky: 0, sun: 0 };
      this.probe(kx + 0.5, ky * 1.2 + 0.9, kz + 0.5, p);
      p.sun = this.w.raycast(kx + 0.5, ky * 1.2 + 0.9, kz + 0.5, this.sd[0], this.sd[1], this.sd[2], 90, F_VISION, H) ? 0 : 1;
      if (this.probes.size > 6000) this.probes.clear();
      this.probes.set(k, p);
    }
    return p;
  }
  invalidateProbes() { this.probes.clear(); this.dcache.clear(); }

  // Generator that bakes a list of static meshes; yields progress 0..1.
  *bakeMeshes(meshes, unitsByMesh) {
    let total = 0; for (const m of meshes) total += m.geometry.attributes.position.count;
    let done = 0, last = performance.now();
    const cube = new Float32Array(24), pr = { cube, r: 0, g: 0, b: 0, sky: 0 };
    for (const m of meshes) {
      const P = m.geometry.attributes.position.array, N = m.geometry.attributes.normal.array, B = m.geometry.attributes.aBake.array;
      const units = m.userData.units, ulist = unitsByMesh.get(m) || null;
      const n = P.length / 3;
      const ucache = new Map();
      const MP = m.geometry.attributes.aMatP ? m.geometry.attributes.aMatP.array : null;
      for (let i = 0; i < n; i++) {
        const u = units ? units[i] : 0;
        if (MP && MP[i * 4 + 3] > 0) { B[i * 4] = 0.3; B[i * 4 + 1] = 0.3; B[i * 4 + 2] = 0.3; B[i * 4 + 3] = 0.3; }
        else if (u && ulist) {
          let c = ucache.get(u);
          if (!c) { const un = ulist[u]; this.probe(un.x, un.y, un.z, pr); c = new Float32Array(cube); ucache.set(u, c); }
          const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
          const wx = nx * nx, wy = ny * ny, wz = nz * nz;
          const fx = nx >= 0 ? 0 : 4, fy = ny >= 0 ? 8 : 12, fz = nz >= 0 ? 16 : 20;
          // local contact shadowing: undersides and low parts get a little darker
          B[i * 4] = c[fx] * wx + c[fy] * wy + c[fz] * wz; B[i * 4 + 1] = c[fx + 1] * wx + c[fy + 1] * wy + c[fz + 1] * wz;
          B[i * 4 + 2] = c[fx + 2] * wx + c[fy + 2] * wy + c[fz + 2] * wz; B[i * 4 + 3] = 0.15 + 0.85 * (c[fx + 3] * wx + c[fy + 3] * wy + c[fz + 3] * wz);
        } else {
          const o = this.sample(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
          B[i * 4] = o[0]; B[i * 4 + 1] = o[1]; B[i * 4 + 2] = o[2]; B[i * 4 + 3] = 0.15 + 0.85 * o[3];
        }
        done++;
        if ((done & 255) === 0 && performance.now() - last > 14) { yield done / total; last = performance.now(); }
      }
      m.geometry.attributes.aBake.needsUpdate = true;
    }
    yield 1;
  }
}
