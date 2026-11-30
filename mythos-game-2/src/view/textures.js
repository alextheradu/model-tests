// Procedural PBR texture generation (albedo + normal + roughness), all tileable.
// Everything is generated on the CPU into canvases once and cached.
import * as THREE from 'three';

function lattice(seed) {
  const a = new Float32Array(256 * 256); let s = seed | 0;
  for (let i = 0; i < a.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9E3779B9 | 0; a[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296; }
  return a;
}
const LAT = [lattice(11), lattice(57), lattice(133), lattice(977)];

// Periodic value noise; x,y in lattice units, period p (integer).
function vnoise(L, x, y, p) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = L[y0 * 256 + x0], b = L[y0 * 256 + x1], c = L[y1 * 256 + x0], d = L[y1 * 256 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// fbm with tile period = base cells across the texture
export function fbm(L, u, v, base, oct, gain = 0.5) {
  let s = 0, a = 1, n = 0, f = base;
  for (let i = 0; i < oct; i++) { s += a * vnoise(L, u * f, v * f, Math.min(256, f)); n += a; a *= gain; f *= 2; }
  return s / n;
}

class Tex {
  constructor(size) {
    this.n = size; const m = size * size;
    this.h = new Float32Array(m); // height 0..1
    this.r = new Float32Array(m); this.g = new Float32Array(m); this.b = new Float32Array(m);
    this.ro = new Float32Array(m).fill(0.8);
    this.me = null;
  }
  each(fn) { const n = this.n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) fn(x / n, y / n, y * n + x, x, y); }
  fill(r, g, b) { this.r.fill(r); this.g.fill(g); this.b.fill(b); return this; }
}

function hex(c) { return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]; }
function mix(a, b, t) { return a + (b - a) * t; }
function sstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function toCanvas(n, fill) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const ctx = c.getContext('2d'); const im = ctx.createImageData(n, n); fill(im.data); ctx.putImageData(im, 0, 0);
  return c;
}

function finish(t, o = {}) {
  const n = t.n, strength = o.normal ?? 1.5;
  const lin2s = v => Math.round(255 * Math.max(0, Math.min(1, v)));
  const map = new THREE.CanvasTexture(toCanvas(n, d => { for (let i = 0; i < n * n; i++) { d[i * 4] = lin2s(t.r[i]); d[i * 4 + 1] = lin2s(t.g[i]); d[i * 4 + 2] = lin2s(t.b[i]); d[i * 4 + 3] = 255; } }));
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(toCanvas(n, d => {
    const h = t.h;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const xm = (x + n - 1) % n, xp = (x + 1) % n, ym = (y + n - 1) % n, yp = (y + 1) % n;
      const dx = (h[y * n + xp] - h[y * n + xm]) * strength * n / 256, dy = (h[yp * n + x] - h[ym * n + x]) * strength * n / 256;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * n + x) * 4;
      d[i] = (-dx * il * 0.5 + 0.5) * 255; d[i + 1] = (dy * il * 0.5 + 0.5) * 255; d[i + 2] = (il * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }));
  // roughness in G, metalness in B (three.js convention)
  const roughnessMap = new THREE.CanvasTexture(toCanvas(n, d => { for (let i = 0; i < n * n; i++) { d[i * 4] = 255; d[i * 4 + 1] = lin2s(t.ro[i]); d[i * 4 + 2] = t.me ? lin2s(t.me[i]) : 0; d[i * 4 + 3] = 255; } }));
  for (const x of [map, normalMap, roughnessMap]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; }
  return { map, normalMap, roughnessMap, metal: !!t.me };
}

// ------------------------------------------------------------------ generators
const G = {};

G.plaster = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const big = fbm(LAT[0], u, v, 4, 4), fine = fbm(LAT[1], u, v, 48, 3), tr = fbm(LAT[2], u * 1, v * 3, 8, 3);
    t.h[i] = big * 0.35 + fine * 0.5 + tr * 0.15;
    const c = 0.9 + (big - 0.5) * 0.09 + (fine - 0.5) * 0.05;
    t.r[i] = c; t.g[i] = c; t.b[i] = c; t.ro[i] = 0.86 + (fine - 0.5) * 0.14;
  });
  return finish(t, { normal: 1.1 });
};

G.paint = (n) => { // smooth roller-painted drywall: orange peel
  const t = new Tex(n);
  t.each((u, v, i) => {
    const peel = fbm(LAT[1], u, v, 96, 2), big = fbm(LAT[0], u, v, 3, 3);
    t.h[i] = peel * 0.6 + big * 0.4;
    const c = 0.93 + (big - 0.5) * 0.06 + (peel - 0.5) * 0.025;
    t.r[i] = c; t.g[i] = c; t.b[i] = c; t.ro[i] = 0.72 + (peel - 0.5) * 0.1 + (big - 0.5) * 0.08;
  });
  return finish(t, { normal: 0.7 });
};

G.stucco = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 32, 4, 0.6), b = fbm(LAT[2], u, v, 5, 3);
    const hh = Math.pow(a, 1.4);
    t.h[i] = hh;
    const c = 0.86 + (hh - 0.4) * 0.22 + (b - 0.5) * 0.1;
    t.r[i] = c; t.g[i] = c; t.b[i] = c; t.ro[i] = 0.92;
  });
  return finish(t, { normal: 2.6 });
};

G.concrete = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const big = fbm(LAT[0], u, v, 3, 5, 0.55), mid = fbm(LAT[1], u, v, 16, 4), fine = fbm(LAT[2], u, v, 96, 2);
    // pits
    const pit = Math.max(0, fbm(LAT[3], u, v, 64, 2) - 0.68) * 3.2;
    // faint formwork seams
    const seam = Math.min(Math.abs(((u * 2) % 1) - 0.5), Math.abs(((v * 2) % 1) - 0.5));
    const sm = 1 - sstep(0.0, 0.006, seam);
    t.h[i] = 0.5 + (mid - 0.5) * 0.3 + (fine - 0.5) * 0.25 - pit * 0.6 - sm * 0.25;
    const c = 0.62 + (big - 0.5) * 0.3 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.06 - pit * 0.25 - sm * 0.08;
    t.r[i] = c; t.g[i] = c * 0.995; t.b[i] = c * 0.98; t.ro[i] = 0.82 + (big - 0.5) * 0.25 - pit * 0.1;
  });
  return finish(t, { normal: 1.8 });
};

G.asphalt = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 128, 2), b = fbm(LAT[1], u, v, 6, 4), sp = fbm(LAT[3], u, v, 200, 1);
    t.h[i] = a * 0.7 + sp * 0.3;
    const c = 0.2 + (a - 0.5) * 0.14 + (b - 0.5) * 0.1 + (sp > 0.8 ? 0.12 : 0);
    t.r[i] = c; t.g[i] = c; t.b[i] = c * 1.03; t.ro[i] = 0.88;
  });
  return finish(t, { normal: 2.2 });
};

G.gravel = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 40, 3, 0.6), b = fbm(LAT[1], u, v, 80, 2), big = fbm(LAT[2], u, v, 4, 3);
    const s = Math.pow(Math.abs(a - 0.5) * 2, 0.6);
    t.h[i] = s * 0.7 + b * 0.3;
    const c = 0.48 + s * 0.22 + (b - 0.5) * 0.2 + (big - 0.5) * 0.12;
    t.r[i] = c * 1.02; t.g[i] = c; t.b[i] = c * 0.94; t.ro[i] = 0.95;
  });
  return finish(t, { normal: 3 });
};

function tileGen(n, cols, rows, grout, o) {
  const t = new Tex(n);
  t.each((u, v, i) => {
    let tu = u * cols, tv = v * rows;
    const row = Math.floor(tv);
    if (o.offset && (row & 1)) tu += 0.5;
    const cu = Math.floor(tu), fu = tu - cu, fv = tv - row;
    const e = Math.min(fu, 1 - fu) * (1 / cols), e2 = Math.min(fv, 1 - fv) * (1 / rows);
    const edge = Math.min(e, e2);
    const g = sstep(grout * 0.5, grout * 1.6, edge); // 0 in grout, 1 on tile
    const id = LAT[0][((row * 17 + cu * 7) & 255) * 256 + ((cu * 13 + row * 5) & 255)];
    const tone = 1 + (id - 0.5) * (o.vary ?? 0.08);
    const fine = fbm(LAT[1], u, v, o.fineBase || 64, 3), big = fbm(LAT[2], u + id, v + id * 3, 6, 4);
    let c = hex(o.color), gc = hex(o.grout);
    const vein = o.vein ? Math.pow(1 - Math.abs(fbm(LAT[3], u + id * 2, v + id, 5, 5) - 0.5) * 2, 9) * o.vein : 0;
    const k = tone * (1 + (fine - 0.5) * (o.grain ?? 0.06) + (big - 0.5) * (o.cloud ?? 0.08)) - vein;
    t.r[i] = mix(gc[0], c[0] * k, g); t.g[i] = mix(gc[1], c[1] * k, g); t.b[i] = mix(gc[2], c[2] * k, g);
    t.h[i] = g * (0.75 + (fine - 0.5) * (o.bump ?? 0.05)) + (1 - g) * 0.35;
    t.ro[i] = mix(0.92, (o.rough ?? 0.25) + (fine - 0.5) * 0.08 + (big - 0.5) * 0.1, g);
  });
  return finish(t, { normal: o.normal ?? 1.6 });
}
G.tile_white = n => tileGen(n, 4, 4, 0.004, { color: 0xe9e7e2, grout: 0x8f8d88, rough: 0.2, vary: 0.04 });
G.tile_dark = n => tileGen(n, 2, 4, 0.004, { color: 0x3a3d40, grout: 0x1c1d1e, rough: 0.35, vary: 0.12, offset: true, cloud: 0.2 });
G.tile_subway = n => tileGen(n, 4, 8, 0.004, { color: 0xf1efea, grout: 0xa8a6a0, rough: 0.12, vary: 0.03, offset: true });
G.marble = n => tileGen(n, 2, 2, 0.0025, { color: 0xe8e4dc, grout: 0xbab6ae, rough: 0.12, vary: 0.03, vein: 0.3, cloud: 0.12, bump: 0.01, normal: 0.8 });
G.marble_dark = n => tileGen(n, 2, 2, 0.0025, { color: 0x2a2b2e, grout: 0x151516, rough: 0.14, vary: 0.05, vein: -0.6, cloud: 0.25, bump: 0.01, normal: 0.8 });
G.pavers = n => tileGen(n, 4, 8, 0.006, { color: 0x8a8782, grout: 0x4d4b47, rough: 0.9, vary: 0.2, offset: true, grain: 0.25, bump: 0.3, fineBase: 96, normal: 2.2 });
G.stone = n => tileGen(n, 3, 6, 0.006, { color: 0x9a948a, grout: 0x5b564e, rough: 0.85, vary: 0.25, offset: true, grain: 0.3, bump: 0.45, cloud: 0.25, fineBase: 48, normal: 3 });
G.terracotta = n => tileGen(n, 4, 4, 0.006, { color: 0xa2603f, grout: 0x6b5a4c, rough: 0.8, vary: 0.2, grain: 0.2, bump: 0.2, normal: 2 });

function woodGen(n, o) {
  const t = new Tex(n);
  const planks = o.planks || 0, c0 = hex(o.dark), c1 = hex(o.light);
  t.each((u, v, i) => {
    let pu = u, id = 0, gap = 1;
    if (planks) {
      const p = u * planks, pi = Math.floor(p), f = p - pi; id = LAT[0][(pi * 31 + 7) & 0xffff];
      const stag = v + id * 3.7; const seam = Math.abs(((stag * (o.lengths || 2)) % 1) - 0.5);
      gap = sstep(0.0, 0.035, Math.min(f, 1 - f)) * (1 - (1 - sstep(0.494, 0.4985, seam)) * 0);
      const butt = 1 - sstep(0.0, 0.004, Math.abs(((stag * (o.lengths || 2)) % 1)));
      gap = Math.min(gap, 1 - butt);
      pu = f / planks + id * 5.3;
    }
    // grain: stretched noise along v
    const warp = fbm(LAT[1], pu * 3 + id, v * 0.5, 4, 3) * 0.6;
    const rings = Math.sin((pu * (o.ring || 60) + warp * 9 + fbm(LAT[2], pu * 2, v, 4, 2) * 3) * Math.PI);
    const fine = fbm(LAT[3], pu * 8, v * 0.25, 64, 3);
    const g = 0.5 + rings * 0.22 + (fine - 0.5) * 0.6 + (id - 0.5) * (o.vary ?? 0.25);
    const k = Math.max(0, Math.min(1, g));
    const d = gap < 1 ? mix(0.25, 1, gap) : 1;
    t.r[i] = mix(c0[0], c1[0], k) * d; t.g[i] = mix(c0[1], c1[1], k) * d; t.b[i] = mix(c0[2], c1[2], k) * d;
    t.h[i] = (0.6 + (fine - 0.5) * 0.25 + rings * 0.04) * (planks ? mix(0.2, 1, gap) : 1);
    t.ro[i] = (o.rough ?? 0.5) + (fine - 0.5) * 0.2 + (1 - gap) * 0.3;
  });
  return finish(t, { normal: o.normal ?? 1.2 });
}
G.wood_oak = n => woodGen(n, { dark: 0x8a6238, light: 0xc69a62, ring: 26, rough: 0.5 });
G.wood_walnut = n => woodGen(n, { dark: 0x2e1c12, light: 0x6a4428, ring: 30, rough: 0.42 });
G.wood_pale = n => woodGen(n, { dark: 0xb8a078, light: 0xe2cfa6, ring: 22, rough: 0.55 });
G.wood_black = n => woodGen(n, { dark: 0x121110, light: 0x2a2623, ring: 30, rough: 0.38 });
G.wood_planks = n => woodGen(n, { dark: 0x5a4028, light: 0xa07a4a, ring: 9, planks: 6, lengths: 1, rough: 0.48, vary: 0.4 });
G.wood_deck = n => woodGen(n, { dark: 0x5c4a3a, light: 0x8f7a62, ring: 8, planks: 8, lengths: 1, rough: 0.8, vary: 0.3, normal: 2 });
G.barricade = n => woodGen(n, { dark: 0x6e5232, light: 0xb89462, ring: 7, planks: 5, lengths: 0, rough: 0.82, vary: 0.5, normal: 2.2 });
G.wood_rough = n => woodGen(n, { dark: 0x4a3a28, light: 0x8a704c, ring: 14, rough: 0.85, normal: 2.4 });

function fabricGen(n, o) {
  const t = new Tex(n); const c = hex(o.color);
  const th = o.threads || 96;
  t.each((u, v, i) => {
    const wu = Math.sin(u * th * Math.PI * 2), wv = Math.sin(v * th * Math.PI * 2);
    const weave = o.pile ? fbm(LAT[0], u, v, 128, 2) : (wu * wv * 0.5 + 0.5) * 0.6 + ((Math.floor(u * th) + Math.floor(v * th)) & 1) * 0.4;
    const big = fbm(LAT[1], u, v, 6, 4), fz = fbm(LAT[2], u, v, 200, 1);
    t.h[i] = weave * 0.8 + fz * 0.2;
    const k = 0.82 + weave * 0.22 + (big - 0.5) * (o.cloud ?? 0.12) + (fz - 0.5) * 0.1;
    t.r[i] = c[0] * k; t.g[i] = c[1] * k; t.b[i] = c[2] * k; t.ro[i] = o.rough ?? 0.95;
  });
  return finish(t, { normal: o.normal ?? 1.4 });
}
G.fabric = n => fabricGen(n, { color: 0xd8d8d8, threads: 80 });
G.carpet = n => fabricGen(n, { color: 0xd0d0d0, pile: true, normal: 2.4, cloud: 0.18 });
G.canvas = n => fabricGen(n, { color: 0xd8d8d8, threads: 48, normal: 2.0 });
G.nylon = n => fabricGen(n, { color: 0xd8d8d8, threads: 128, normal: 1.0, rough: 0.7 });

G.leather = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 48, 3, 0.6), cr = Math.pow(1 - Math.abs(fbm(LAT[1], u, v, 24, 3) - 0.5) * 2, 6), big = fbm(LAT[2], u, v, 4, 3);
    t.h[i] = a * 0.6 - cr * 0.5 + 0.4;
    const k = 0.85 + (a - 0.5) * 0.18 + (big - 0.5) * 0.14 - cr * 0.12;
    t.r[i] = k; t.g[i] = k; t.b[i] = k; t.ro[i] = 0.45 + cr * 0.3 + (big - 0.5) * 0.2;
  });
  return finish(t, { normal: 1.6 });
};

function metalGen(n, o) {
  const t = new Tex(n); t.me = new Float32Array(n * n).fill(1);
  t.each((u, v, i) => {
    const streak = o.brushed ? fbm(LAT[0], u * 0.04, v, 128, 3) : fbm(LAT[0], u, v, 64, 3);
    const big = fbm(LAT[1], u, v, 4, 4), sc = Math.pow(Math.max(0, fbm(LAT[2], u * 3, v * 0.3, 32, 3) - 0.6) * 2.5, 2);
    const wear = sstep(0.55, 0.75, fbm(LAT[3], u, v, 8, 4, 0.6)) * (o.wear ?? 0);
    t.h[i] = 0.5 + (streak - 0.5) * (o.bump ?? 0.3) - sc * 0.2;
    const k = (o.val ?? 0.7) + (streak - 0.5) * 0.12 + (big - 0.5) * 0.08 + sc * 0.2 + wear * 0.25;
    t.r[i] = k; t.g[i] = k; t.b[i] = k;
    t.ro[i] = (o.rough ?? 0.4) + (streak - 0.5) * 0.25 + (big - 0.5) * 0.15 - wear * 0.15;
  });
  return finish(t, { normal: o.normal ?? 0.8 });
}
G.metal_brushed = n => metalGen(n, { brushed: true, val: 0.82, rough: 0.34 });
G.metal_raw = n => metalGen(n, { val: 0.7, rough: 0.5, wear: 0.5, normal: 1.2 });
G.gunmetal = n => metalGen(n, { val: 0.75, rough: 0.46, wear: 1, bump: 0.2, normal: 0.9 });
G.wpn_finish = n => metalGen(n, { val: 0.8, rough: 0.5, wear: 0.28, bump: 0.16, normal: 0.7 });

G.polymer = (n) => { // stippled moulded plastic
  const t = new Tex(n);
  t.each((u, v, i) => {
    const st = fbm(LAT[0], u, v, 160, 2), big = fbm(LAT[1], u, v, 5, 3);
    t.h[i] = st; const k = 0.9 + (st - 0.5) * 0.12 + (big - 0.5) * 0.08;
    t.r[i] = k; t.g[i] = k; t.b[i] = k; t.ro[i] = 0.62 + (st - 0.5) * 0.2 + (big - 0.5) * 0.1;
  });
  return finish(t, { normal: 1.3 });
};

G.rubber = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const d = (Math.sin(u * 40 * Math.PI) * Math.sin(v * 40 * Math.PI)) * 0.5 + 0.5, f = fbm(LAT[0], u, v, 100, 2);
    t.h[i] = d * 0.7 + f * 0.3; const k = 0.9 + (f - 0.5) * 0.1;
    t.r[i] = k; t.g[i] = k; t.b[i] = k; t.ro[i] = 0.85;
  });
  return finish(t, { normal: 1.6 });
};

G.shutter = (n) => { // horizontal ribbed steel
  const t = new Tex(n); t.me = new Float32Array(n * n).fill(0.6);
  t.each((u, v, i) => {
    const rib = Math.abs(Math.sin(v * 8 * Math.PI)), f = fbm(LAT[0], u, v, 32, 3), big = fbm(LAT[1], u, v, 3, 3);
    t.h[i] = Math.pow(rib, 0.5); const k = 0.8 + (f - 0.5) * 0.1 + (big - 0.5) * 0.14 - (1 - sstep(0, 0.08, rib)) * 0.4;
    t.r[i] = k; t.g[i] = k; t.b[i] = k; t.ro[i] = 0.5 + (f - 0.5) * 0.2;
  });
  return finish(t, { normal: 3 });
};

G.roof = (n) => { // bitumen membrane with seams
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 128, 2), big = fbm(LAT[1], u, v, 4, 4);
    const seam = 1 - sstep(0, 0.006, Math.abs(((u * 2) % 1) - 0.5));
    t.h[i] = a * 0.6 + seam * 0.4; const k = 0.3 + (a - 0.5) * 0.1 + (big - 0.5) * 0.12 - seam * 0.06;
    t.r[i] = k; t.g[i] = k; t.b[i] = k * 1.02; t.ro[i] = 0.9;
  });
  return finish(t, { normal: 1.6 });
};

G.dirt = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 24, 5, 0.6), b = fbm(LAT[1], u, v, 96, 2), big = fbm(LAT[2], u, v, 3, 3);
    t.h[i] = a * 0.6 + b * 0.4; const k = 0.5 + (a - 0.5) * 0.4 + (b - 0.5) * 0.2 + (big - 0.5) * 0.2;
    t.r[i] = 0.36 * k * 2; t.g[i] = 0.27 * k * 2; t.b[i] = 0.18 * k * 2; t.ro[i] = 0.96;
  });
  return finish(t, { normal: 2.4 });
};

G.hedge = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u, v, 40, 4, 0.65), b = fbm(LAT[1], u, v, 90, 2), big = fbm(LAT[2], u, v, 5, 3);
    const leaf = Math.pow(a, 1.6);
    t.h[i] = leaf * 0.8 + b * 0.2; const k = 0.35 + leaf * 0.9 + (big - 0.5) * 0.3;
    t.r[i] = 0.12 * k + b * 0.05; t.g[i] = 0.3 * k + b * 0.08; t.b[i] = 0.08 * k; t.ro[i] = 0.8;
  });
  return finish(t, { normal: 3.5 });
};

G.bark = (n) => {
  const t = new Tex(n);
  t.each((u, v, i) => {
    const a = fbm(LAT[0], u * 4, v * 0.6, 16, 5, 0.6), cr = Math.pow(1 - Math.abs(fbm(LAT[1], u * 3, v * 0.5, 12, 4) - 0.5) * 2, 4);
    t.h[i] = a * 0.7 - cr * 0.4 + 0.3; const k = 0.45 + (a - 0.5) * 0.6 - cr * 0.25;
    t.r[i] = 0.42 * k * 1.6; t.g[i] = 0.32 * k * 1.6; t.b[i] = 0.24 * k * 1.6; t.ro[i] = 0.95;
  });
  return finish(t, { normal: 3.5 });
};

G.grid_panel = (n) => { // acoustic / perforated panel
  const t = new Tex(n);
  t.each((u, v, i) => {
    const pu = (u * 32) % 1 - 0.5, pv = (v * 32) % 1 - 0.5, d = Math.sqrt(pu * pu + pv * pv);
    const hole = 1 - sstep(0.16, 0.24, d), f = fbm(LAT[0], u, v, 64, 2);
    const seam = Math.min(Math.abs(((u * 2) % 1) - 0.5), Math.abs(((v * 2) % 1) - 0.5)); const sm = 1 - sstep(0, 0.008, seam);
    t.h[i] = 0.7 - hole * 0.6 - sm * 0.5; const k = 0.85 + (f - 0.5) * 0.08 - hole * 0.6 - sm * 0.3;
    t.r[i] = k; t.g[i] = k; t.b[i] = k; t.ro[i] = 0.9;
  });
  return finish(t, { normal: 2 });
};

G.flat = (n) => { const t = new Tex(16); t.fill(1, 1, 1); t.h.fill(0.5); t.ro.fill(1); return finish(t, { normal: 0 }); };

const cache = new Map();
let QUALITY = 1; // 0.5 low, 1 medium/high, 2 ultra
export function setTextureQuality(q) { QUALITY = q; }
export function getTexture(kind) {
  let t = cache.get(kind);
  if (!t) {
    const gen = G[kind]; if (!gen) throw new Error('no texture generator ' + kind);
    const base = /wood|tile|marble|concrete|pavers|stone|stucco|gravel|barricade|carpet|terracotta/.test(kind) ? 512 : 256;
    t = gen(Math.max(64, Math.min(1024, base * QUALITY)));
    cache.set(kind, t);
  }
  return t;
}
export function textureKinds() { return Object.keys(G); }
export function disposeTextures() { for (const t of cache.values()) { t.map.dispose(); t.normalMap.dispose(); t.roughnessMap.dispose(); } cache.clear(); }

// Soft radial sprite / utility canvases for particles and decals.
export function canvasTexture(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
