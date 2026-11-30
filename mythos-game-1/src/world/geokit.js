// Geometry kit: a tiny modelling DSL used to describe every procedural model
// in the game (walls, props, robots, weapons) as lists of primitive parts, and
// a batcher that merges those parts into a handful of draw calls per chunk.

import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const cache = new Map();
function cached(key, make) { let g = cache.get(key); if (!g) { g = make(); cache.set(key, g); } return g; }

const UNIT_BOX = () => cached('box', () => new THREE.BoxGeometry(1, 1, 1));

// Extruded convex polygon (profile in XY, depth along Z, centred).
export function prismGeometry(pts, depth) {
  const pos = [], nrm = [], uv = [], n = pts.length, z0 = -depth / 2, z1 = depth / 2;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l;
    const quad = [[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [a[0], a[1], z1], [b[0], b[1], z0], [b[0], b[1], z1]];
    const uvs = [[0, z1], [0, z0], [l, z0], [0, z1], [l, z0], [l, z1]];
    for (let k = 0; k < 6; k++) { pos.push(...quad[k]); nrm.push(nx, ny, 0); uv.push(uvs[k][0], uvs[k][1]); }
  }
  for (let i = 1; i < n - 1; i++) {
    for (const [p, q, r, z, nz] of [[pts[0], pts[i], pts[i + 1], z1, 1], [pts[0], pts[i + 1], pts[i], z0, -1]]) {
      for (const v of [p, q, r]) { pos.push(v[0], v[1], z); nrm.push(0, 0, nz); uv.push(v[0], v[1]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function orient(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a < 0 ? pts.slice().reverse() : pts;
}

export class Kit {
  constructor() { this.parts = []; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, s, s));
    this.stack.push(new THREE.Matrix4().multiplyMatrices(this.top, m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  _add(geo, x, y, z, sx, sy, sz, mat, o, extra) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(sx, sy, sz));
    m.premultiply(this.top);
    this.parts.push({ geo, matrix: m, mat, color: o.color ?? 0xffffff, color2: o.color2, ...extra });
    return this;
  }
  // profile given as [z, y] pairs, extruded along local x (rails, skirts, cornices)
  beam(profileZY, length, x, y, z, mat = 'hull', o = {}) {
    return this.prism(orient(profileZY.map(([pz, py]) => [-pz, py])), length, x, y, z, mat, { ...o, axis: 'x' });
  }
  // profile given as [x, z] pairs, extruded upward from y0 (ribs, pillars)
  column(profileXZ, height, x, y0, z, mat = 'hull', o = {}) {
    return this.prism(orient(profileXZ.map(([px, pz]) => [px, -pz])), height, x, y0 + height / 2, z, mat, { ...o, rx: -Math.PI / 2 });
  }
  box(w, h, d, x, y, z, mat = 'hull', o = {}) {
    return this._add(UNIT_BOX(), x, y, z, w, h, d, mat, o, { box: [w, h, d], uvScale: o.uv ?? 0.5 });
  }
  // cylinder along axis ('y' default). r2 is the top radius.
  cyl(r, h, x, y, z, mat = 'hull', o = {}) {
    const seg = o.seg || 12, r2 = o.r2 ?? r, ratio = Math.round((r2 / r) * 100) / 100;
    const geo = cached(`cyl${seg}_${ratio}_${o.open ? 1 : 0}`, () => new THREE.CylinderGeometry(ratio, 1, 1, seg, 1, !!o.open));
    const oo = { ...o };
    if (o.axis === 'x') oo.rz = (o.rz || 0) - Math.PI / 2; else if (o.axis === 'z') oo.rx = (o.rx || 0) + Math.PI / 2;
    return this._add(geo, x, y, z, r, h, r, mat, oo, { uvMul: [Math.max(1, Math.round(r * 6)), Math.max(0.5, h * 0.5)] });
  }
  sph(r, x, y, z, mat = 'hull', o = {}) {
    const seg = o.seg || 12;
    const geo = cached(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))));
    return this._add(geo, x, y, z, r * (o.sx ?? 1), r * (o.sy ?? 1), r * (o.sz ?? 1), mat, o, {});
  }
  tor(R, r, x, y, z, mat = 'hull', o = {}) {
    const seg = o.seg || 20, arc = o.arc ?? Math.PI * 2, tube = Math.round((r / R) * 100) / 100;
    const geo = cached(`tor${seg}_${tube}_${arc.toFixed(2)}`, () => new THREE.TorusGeometry(1, tube, 8, seg, arc));
    const oo = { ...o };
    if (o.axis === 'y') oo.rx = (o.rx || 0) + Math.PI / 2; else if (o.axis === 'x') oo.ry = (o.ry || 0) + Math.PI / 2;
    return this._add(geo, x, y, z, R, R, R, mat, oo, { uvMul: [Math.max(1, Math.round(R * 4)), 1] });
  }
  cone(r, h, x, y, z, mat = 'hull', o = {}) { return this.cyl(r, h, x, y, z, mat, { ...o, r2: 0.001 }); }
  // extruded polygon; default extrusion axis z. axis 'x' rotates the profile so it extrudes along x.
  prism(pts, depth, x, y, z, mat = 'hull', o = {}) {
    const geo = o.key ? cached('prism' + o.key, () => prismGeometry(pts, 1)) : prismGeometry(pts, 1);
    const oo = { ...o };
    if (o.axis === 'x') oo.ry = (o.ry || 0) + Math.PI / 2;
    return this._add(geo, x, y, z, 1, 1, depth, mat, oo, { uvMul: [o.uv ?? 0.5, o.uv ?? 0.5] });
  }
  // flat quad in the XY plane facing +z, uv optionally overridden: [u0,v0,u1,v1]
  quad(w, h, x, y, z, mat, o = {}) {
    const geo = cached('quad', () => new THREE.PlaneGeometry(1, 1));
    return this._add(geo, x, y, z, w, h, 1, mat, o, o.uvRect ? { uvRect: o.uvRect } : { uvMul: [w * (o.uv ?? 1 / 3), h * (o.uv ?? 1 / 3)] });
  }
  geo(geometry, x, y, z, mat, o = {}) { return this._add(geometry, x, y, z, o.s ?? 1, o.s ?? 1, o.s ?? 1, mat, o, {}); }
  // merge another kit under the current transform
  use(kit, x = 0, y = 0, z = 0, ry = 0, s = 1) {
    this.push(x, y, z, 0, ry, 0, s);
    for (const p of kit.parts) this.parts.push({ ...p, matrix: new THREE.Matrix4().multiplyMatrices(this.top, p.matrix) });
    return this.pop();
  }
  toGroup(materials, opts = {}) {
    const b = new Batcher();
    b.addKit(this, null, 0);
    const g = new THREE.Group();
    for (const mesh of b.build(materials, opts)) g.add(mesh);
    return g;
  }
}

class Bucket {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = []; this.count = 0; }
}

export class Batcher {
  constructor() { this.buckets = new Map(); }
  bucket(chunk, mat) {
    const key = chunk + '|' + mat; let b = this.buckets.get(key);
    if (!b) { b = new Bucket(); b.mat = mat; b.chunk = chunk; this.buckets.set(key, b); }
    return b;
  }
  addKit(kit, parent, chunk) { for (const p of kit.parts) this.addPart(p, parent, chunk); }
  addPart(part, parent, chunk = 0) {
    const b = this.bucket(chunk, part.mat), g = part.geo;
    const m = parent ? _m.multiplyMatrices(parent, part.matrix) : part.matrix;
    _n3.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = b.count;
    _c.set(part.color);
    const cr = _c.r, cg = _c.g, cb = _c.b;
    let c2 = null;
    if (part.color2 !== undefined) { _c.set(part.color2); c2 = [_c.r, _c.g, _c.b]; }
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m); b.pos.push(_v.x, _v.y, _v.z);
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      _v.set(nx, ny, nz).applyMatrix3(_n3).normalize(); b.nrm.push(_v.x, _v.y, _v.z);
      let u = U ? U.getX(i) : 0, v = U ? U.getY(i) : 0;
      if (part.box) {
        const [w, h, d] = part.box, s = part.uvScale;
        if (Math.abs(nx) > 0.5) { u *= d * s; v *= h * s; } else if (Math.abs(ny) > 0.5) { u *= w * s; v *= d * s; } else { u *= w * s; v *= h * s; }
      } else if (part.uvRect) {
        const r = part.uvRect; u = r[0] + (r[2] - r[0]) * u; v = r[1] + (r[3] - r[1]) * v;
      } else if (part.uvMul) { u *= part.uvMul[0]; v *= part.uvMul[1]; }
      b.uv.push(u, v);
      if (c2) { const t = P.getY(i) + 0.5; b.col.push(cr + (c2[0] - cr) * t, cg + (c2[1] - cg) * t, cb + (c2[2] - cb) * t); }
      else b.col.push(cr, cg, cb);
    }
    if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i)); }
    else for (let i = 0; i < P.count; i++) b.idx.push(base + i);
    b.count += P.count;
  }
  build(materials, opts = {}) {
    const meshes = [];
    for (const b of this.buckets.values()) {
      if (!b.count) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mat = materials[b.mat] || materials.hull;
      const mesh = new THREE.Mesh(g, mat);
      const info = mat.userData || {};
      mesh.castShadow = opts.castShadow !== false && !info.noShadow;
      mesh.receiveShadow = !info.noShadow;
      if (info.renderOrder) mesh.renderOrder = info.renderOrder;
      mesh.userData.chunk = b.chunk; mesh.userData.matKey = b.mat;
      meshes.push(mesh);
    }
    return meshes;
  }
}
