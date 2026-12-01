// Shared helpers for prop builders. All builders receive a Shape (`sh`) whose
// local frame has its origin at the footprint centre on the floor, +Y up and
// the prop's front facing +Z.
import * as THREE from 'three';

export const PI = Math.PI;
export const pick = (o, k, d) => (o && o[k] !== undefined ? o[k] : d);

// Small deterministic RNG so every instance of a prop is stable but varied.
export function rng(seed) {
  let a = (seed | 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Seed from explicit option or from where the prop sits in the world.
export function seedOf(sh, o) {
  if (o && o.seed !== undefined) return (o.seed | 0) + 1;
  const e = sh.m.elements;
  return (Math.abs(Math.round(e[12] * 73.1 + e[14] * 137.7 + e[13] * 31.3)) % 99991) + 1;
}

// Board with the wood grain running along X (textures run along local Z on top faces).
export function plank(sh, mat, cx, cy, cz, w, h, d, r = 0.008, o = {}) {
  return sh.rbox(mat, cx, cy, cz, d, h, w, r, { ry: PI / 2, seg: o.seg || 1 });
}

// Four square legs under a rectangle.
export function legs4(sh, mat, w, d, h, inset = 0.05, t = 0.045, y0 = 0, round = false) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    if (round) sh.cyl(mat, x, y0 + h / 2, z, t / 2, h, { seg: 8 }); else sh.box(mat, x, y0 + h / 2, z, t, h, t);
  }
}

// Row of cabinet doors on the +Z face between x0..x1, y0..y1. Returns nothing.
// o: { gap, t (panel thickness), handle: 'bar'|'knob'|'edge'|'none', hmat, n }
export function doors(sh, mat, x0, x1, y0, y1, z, n, o = {}) {
  const gap = o.gap ?? 0.006, t = o.t ?? 0.018, hm = o.hmat || 'metal_brushed', hd = o.handle || 'bar';
  const cw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + cw * (i + 0.5), w = cw - gap, h = y1 - y0 - gap;
    sh.rbox(mat, cx, (y0 + y1) / 2, z + t / 2, w, h, t, 0.004, { seg: 1 });
    // handles sit on the meeting edge of door pairs
    const side = n === 1 ? 1 : (i % 2 === 0 ? 1 : -1);
    const hx = cx + side * (w / 2 - 0.045);
    if (hd === 'bar') { const hl = Math.min(0.28, h * 0.4), hy = o.handleY ?? (y0 + y1) / 2; sh.cyl(hm, hx, hy, z + t + 0.028, 0.006, hl, { seg: 6 }); sh.box(hm, hx, hy + hl / 2 - 0.02, z + t + 0.014, 0.008, 0.008, 0.028); sh.box(hm, hx, hy - hl / 2 + 0.02, z + t + 0.014, 0.008, 0.008, 0.028); }
    else if (hd === 'knob') sh.sphere(hm, hx, o.handleY ?? (y0 + y1) / 2, z + t + 0.014, 0.014, { seg: 8, rings: 6 });
    else if (hd === 'edge') sh.box(hm, cx, y1 - gap / 2 - 0.012, z + t + 0.006, w * 0.5, 0.012, 0.012);
  }
}

// Stack of drawer fronts on the +Z face. rows: array of relative heights.
export function drawers(sh, mat, x0, x1, y0, y1, z, rows, o = {}) {
  const gap = o.gap ?? 0.006, t = o.t ?? 0.018, hm = o.hmat || 'metal_brushed', hd = o.handle || 'bar';
  const tot = rows.reduce((a, b) => a + b, 0); let y = y1;
  const w = x1 - x0 - gap, cx = (x0 + x1) / 2;
  for (const r of rows) {
    const h = (y1 - y0) * r / tot; const cy = y - h / 2; y -= h;
    sh.rbox(mat, cx, cy, z + t / 2, w, h - gap, t, 0.004, { seg: 1 });
    if (hd === 'bar') { const hl = Math.min(0.3, w * 0.45); sh.cyl(hm, cx, cy + (o.handleUp ? h * 0.22 : 0), z + t + 0.026, 0.006, hl, { axis: 'x', seg: 6 }); for (const s of [-1, 1]) sh.box(hm, cx + s * (hl / 2 - 0.02), cy + (o.handleUp ? h * 0.22 : 0), z + t + 0.013, 0.008, 0.008, 0.026); }
    else if (hd === 'knob') sh.sphere(hm, cx, cy, z + t + 0.014, 0.014, { seg: 8, rings: 6 });
    else if (hd === 'strip') sh.box(hm, cx, cy + h / 2 - gap - 0.012, z + t + 0.008, w * 0.92, 0.016, 0.016);
    else if (hd === 'cup') sh.rbox(hm, cx, cy, z + t + 0.008, Math.min(0.12, w * 0.4), 0.03, 0.02, 0.008, { seg: 1 });
  }
}

// Organic blob (displaced icosphere) used for foliage and soft shapes.
const _blobs = new Map();
export function blobGeo(variant = 0, detail = 2) {
  const k = variant + '|' + detail; let g = _blobs.get(k);
  if (g) return g;
  g = new THREE.IcosahedronGeometry(1, detail);
  const P = g.attributes.position, s = variant * 1.7 + 0.3;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const n = Math.sin(x * 3.1 + s) * Math.sin(y * 2.7 + s * 1.3) * Math.sin(z * 3.3 + s * 0.7) + 0.5 * Math.sin(x * 6.3 + y * 5.1 + z * 4.7 + s * 2);
    const r = 1 + 0.2 * n;
    P.setXYZ(i, x * r, y * r, z * r);
  }
  _blobs.set(k, g);
  return g;
}
export function blob(sh, mat, x, y, z, rx, ry, rz, variant = 0, detail = 2, rot = 0) {
  return sh.geo(mat, blobGeo(variant, detail), { x, y, z, sx: rx, sy: ry, sz: rz, ry: rot });
}

// A book standing on a shelf (spine toward +Z).
const BOOK_MATS = ['leather_brown', 'fabric_navy', 'fabric_red', 'fabric_green', 'paint_cream', 'leather_black', 'fabric_mustard', 'paint_terra', 'paint_blue', 'paper', 'fabric_grey', 'leather_tan'];
export function bookRow(sh, R, x0, x1, y, z, depth, maxH) {
  let x = x0;
  while (x < x1 - 0.02) {
    const r = R();
    if (r < 0.08) { x += 0.04 + R() * 0.1; continue; }           // gap
    const t = 0.018 + R() * 0.035, h = maxH * (0.62 + R() * 0.36), dd = depth * (0.7 + R() * 0.28);
    if (x + t > x1) break;
    const m = BOOK_MATS[(R() * BOOK_MATS.length) | 0];
    const lean = R() < 0.07 ? 0.18 : 0;
    sh.box(m, x + t / 2 + (lean ? 0.03 : 0), y + h / 2 - (lean ? 0.004 : 0), z - (depth - dd) / 2, t, h, dd, lean ? { rz: -lean } : {});
    x += t + 0.002 + (lean ? 0.05 : 0);
  }
}
// A few books lying flat.
export function bookStack(sh, R, x, y, z, n = 3, rot = 0) {
  let yy = y;
  for (let i = 0; i < n; i++) {
    const t = 0.022 + R() * 0.03, w = 0.15 + R() * 0.06, d = 0.2 + R() * 0.06;
    sh.box(BOOK_MATS[(R() * BOOK_MATS.length) | 0], x, yy + t / 2, z, w, t, d, { ry: rot + (R() - 0.5) * 0.5 });
    yy += t;
  }
  return yy;
}
export { BOOK_MATS };

// Rectangular frustum (tapered box): bottom w0 x d0, top scaled by `taper`, height h, centred at cy.
export function frustum(sh, mat, cx, cy, cz, w0, d0, taper, h, o = {}) {
  return sh.group({ x: cx, y: cy, z: cz, sx: w0, sz: d0, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0 }, (g) => g.cyl(mat, 0, 0, 0, 0.7071, h, { seg: 4, rTop: 0.7071 * taper, ry: Math.PI / 4, open: !!o.open }));
}
