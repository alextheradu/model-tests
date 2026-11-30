// Geometry batching. Everything static is merged into one mesh per
// (material, zone), which keeps draw calls low and lets the light baker write a
// per-vertex irradiance attribute. `Shape` is the modelling API used by props,
// weapons and gadgets: primitives in a local frame with a transform stack.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MATDEFS } from './materials.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

class Bucket {
  constructor(mat, zone) { this.mat = mat; this.zone = zone; this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.unit = []; this.count = 0; }
}

export class GeoBatch {
  constructor() { this.buckets = new Map(); this.units = [null]; this.curUnit = 0; }

  bucket(mat, zone = 0) {
    const k = mat + '|' + zone; let b = this.buckets.get(k);
    if (!b) { b = new Bucket(mat, zone); this.buckets.set(k, b); }
    return b;
  }

  // A "unit" is a group of vertices lit from a single probe (small props).
  beginUnit(x, y, z) { this.units.push({ x, y, z }); this.curUnit = this.units.length - 1; }
  endUnit() { this.curUnit = 0; }

  // Axis-aligned box with world-space UVs, faces tessellated for vertex lighting.
  // fm: optional per-face material {0:+x,1:-x,2:+y,3:-y,4:+z,5:-z}; skip: bitmask of faces to omit.
  box(mat, zone, x0, y0, z0, x1, y1, z1, o = {}) {
    const tess = o.tess ?? 0.9, fm = o.fm, skip = o.skip || 0;
    for (let f = 0; f < 6; f++) {
      if (skip & (1 << f)) continue;
      const m = (fm && fm[f]) || mat;
      const b = this.bucket(m, zone), sc = 1 / (MATDEFS[m] ? MATDEFS[m].s : 1);
      const ax = f >> 1, pos = !(f & 1);
      // u,v axes for this face
      let ua, va; if (ax === 0) { ua = 2; va = 1; } else if (ax === 1) { ua = 0; va = 2; } else { ua = 0; va = 1; }
      const lo = [x0, y0, z0], hi = [x1, y1, z1];
      const c = pos ? hi[ax] : lo[ax];
      const ul = hi[ua] - lo[ua], vl = hi[va] - lo[va];
      if (ul <= 0 || vl <= 0) continue;
      const nu = tess > 0 ? Math.max(1, Math.min(24, Math.ceil(ul / tess))) : 1, nv = tess > 0 ? Math.max(1, Math.min(24, Math.ceil(vl / tess))) : 1;
      const base = b.count;
      const p = [0, 0, 0];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        p[ax] = c; p[ua] = lo[ua] + ul * i / nu; p[va] = lo[va] + vl * j / nv;
        b.pos.push(p[0], p[1], p[2]);
        b.nor.push(ax === 0 ? (pos ? 1 : -1) : 0, ax === 1 ? (pos ? 1 : -1) : 0, ax === 2 ? (pos ? 1 : -1) : 0);
        b.uv.push(p[ua] * sc, p[va] * sc);
        b.unit.push(this.curUnit);
      }
      b.count += (nu + 1) * (nv + 1);
      // winding: (ua x va) direction vs normal
      const flip = (ax === 0 ? pos : ax === 1 ? pos : !pos);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, bb = a + 1, cc = a + nu + 1, d = cc + 1;
        if (flip) b.idx.push(a, cc, bb, bb, cc, d); else b.idx.push(a, bb, cc, bb, d, cc);
      }
    }
  }

  // Arbitrary three.js geometry, transformed by `matrix`. uvMode: 'box' (planar
  // by dominant normal, in metres) or 'keep'.
  add(mat, zone, geo, matrix, o = {}) {
    const b = this.bucket(mat, zone), sc = 1 / (MATDEFS[mat] ? MATDEFS[mat].s : 1);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, I = geo.index;
    const base = b.count, keep = o.uvMode === 'keep' && U;
    _m3.getNormalMatrix(matrix);
    const su = o.su || 1, off = o.uvOff || 0;
    for (let i = 0; i < P.count; i++) {
      const lx = P.getX(i), ly = P.getY(i), lz = P.getZ(i);
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      _v.set(lx, ly, lz).applyMatrix4(matrix); _n.set(nx, ny, nz).applyMatrix3(_m3).normalize();
      b.pos.push(_v.x, _v.y, _v.z); b.nor.push(_n.x, _n.y, _n.z);
      if (keep) b.uv.push(U.getX(i), U.getY(i));
      else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        if (ax >= ay && ax >= az) b.uv.push((lz * su + off) * sc, (ly * su + off) * sc);
        else if (ay >= az) b.uv.push((lx * su + off) * sc, (lz * su + off) * sc);
        else b.uv.push((lx * su + off) * sc, (ly * su + off) * sc);
      }
      b.unit.push(this.curUnit);
    }
    b.count += P.count;
    const det = matrix.determinant() < 0;
    if (I) { for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), c = I.getX(i + 1), d = I.getX(i + 2); if (det) b.idx.push(base + a, base + d, base + c); else b.idx.push(base + a, base + c, base + d); } }
    else { for (let i = 0; i < P.count; i += 3) { if (det) b.idx.push(base + i, base + i + 2, base + i + 1); else b.idx.push(base + i, base + i + 1, base + i + 2); } }
  }

  _geometry(b, withBake) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2));
    if (withBake) { const bk = new Float32Array(b.count * 4); for (let i = 0; i < b.count; i++) { bk[i * 4] = bk[i * 4 + 1] = bk[i * 4 + 2] = 0.6; bk[i * 4 + 3] = 1; } g.setAttribute('aBake', new THREE.BufferAttribute(bk, 4)); }
    g.setIndex(b.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.idx), 1) : new THREE.BufferAttribute(new Uint16Array(b.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  // Merge a list of buckets into one geometry carrying per-vertex material params.
  _merged(list, materials, withBake) {
    let n = 0, ni = 0; for (const b of list) { n += b.count; ni += b.idx.length; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const tint = new Uint8Array(n * 4), matp = new Uint8Array(n * 4), unit = new Uint32Array(n);
    const idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let o = 0, oi = 0;
    for (const b of list) {
      const p = materials.params(b.mat);
      pos.set(b.pos, o * 3); nor.set(b.nor, o * 3); uv.set(b.uv, o * 2); unit.set(b.unit, o);
      for (let i = 0; i < b.count; i++) { const k = (o + i) * 4; tint[k] = p.tint[0]; tint[k + 1] = p.tint[1]; tint[k + 2] = p.tint[2]; tint[k + 3] = p.tint[3]; matp[k] = p.matp[0]; matp[k + 1] = p.matp[1]; matp[k + 2] = p.matp[2]; matp[k + 3] = p.matp[3]; }
      const bi = b.idx; for (let i = 0; i < bi.length; i++) idx[oi + i] = bi[i] + o;
      o += b.count; oi += bi.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true));
    g.setAttribute('aMatP', new THREE.BufferAttribute(matp, 4, true));
    if (withBake) { const bk = new Float32Array(n * 4); for (let i = 0; i < n; i++) { bk[i * 4] = bk[i * 4 + 1] = bk[i * 4 + 2] = 0.6; bk[i * 4 + 3] = 1; } g.setAttribute('aBake', new THREE.BufferAttribute(bk, 4)); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.units = unit;
    return g;
  }

  // Static, vertex-baked meshes: one draw call per zone (plus one per glass material).
  build(materials, o = {}) {
    const group = new THREE.Group();
    const zones = new Map();
    for (const b of this.buckets.values()) {
      if (!b.count) continue;
      const def = MATDEFS[b.mat] || {};
      if (def.glass) {
        const mesh = new THREE.Mesh(this._geometry(b, true), materials.get(b.mat));
        mesh.userData.zone = b.zone; mesh.userData.units = new Uint32Array(b.unit); mesh.userData.matKey = b.mat; mesh.userData.noBake = true;
        mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 5; mesh.matrixAutoUpdate = false;
        group.add(mesh);
        continue;
      }
      let l = zones.get(b.zone); if (!l) { l = []; zones.set(b.zone, l); } l.push(b);
    }
    for (const [zone, list] of zones) {
      const g = this._merged(list, materials, true);
      const mesh = new THREE.Mesh(g, materials.world);
      mesh.userData.zone = zone; mesh.userData.units = g.userData.units;
      mesh.castShadow = o.shadows !== false; mesh.receiveShadow = true;
      mesh.layers.enable(1); // depth pre-pass
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    group.userData.units = this.units;
    return group;
  }

  // Dynamic object lit by a uniform probe (`lightGroup`). All opaque parts merge
  // into a single mesh; glass parts stay separate.
  buildDynamic(materials, lightGroup = 'default', o = {}) {
    const group = new THREE.Group();
    const list = [];
    for (const b of this.buckets.values()) {
      if (!b.count) continue;
      const def = MATDEFS[b.mat] || {};
      if (def.glass) {
        const mat = o.own ? materials.makeDynamic(b.mat) : materials.getDynamic(b.mat, lightGroup);
        const mesh = new THREE.Mesh(this._geometry(b, false), mat); mesh.renderOrder = 5; group.add(mesh);
      } else list.push(b);
    }
    if (list.length) {
      const mesh = new THREE.Mesh(this._merged(list, materials, false), o.own ? materials.makeWorldDyn() : materials.worldDyn(lightGroup));
      mesh.castShadow = o.shadows !== false; mesh.receiveShadow = o.shadows !== false;
      group.add(mesh);
    }
    return group;
  }
}

const _mat = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function trs(o, x, y, z) {
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e);
  _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1); _p.set(x, y, z);
  return _mat.compose(_p, _q, _s);
}

// Local-space modelling helper. All dimensions in metres; (cx,cy,cz) is the centre.
export class Shape {
  constructor(batch, matrix = new THREE.Matrix4(), zone = 0) { this.batch = batch; this.m = matrix.clone(); this.zone = zone; this.stack = []; this._k = 0; }

  _emit(mat, geo, local, o) {
    const m = new THREE.Matrix4().multiplyMatrices(this.m, local);
    this.batch.add(mat, this.zone, geo, m, { uvMode: o && o.uv, su: 1, uvOff: (this._k++ * 0.173) % 1 });
    geo.dispose();
    return this;
  }
  // Nested transform: o = {x,y,z,rx,ry,rz,s,sx,sy,sz}
  group(o, fn) {
    this.stack.push(this.m.clone());
    this.m.multiply(trs(o, o.x || 0, o.y || 0, o.z || 0));
    fn(this);
    this.m = this.stack.pop();
    return this;
  }
  box(mat, cx, cy, cz, w, h, d, o = {}) { return this._emit(mat, new THREE.BoxGeometry(w, h, d), trs(o, cx, cy, cz), o); }
  // rounded box; r = edge radius
  rbox(mat, cx, cy, cz, w, h, d, r = 0.02, o = {}) {
    const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    if (rr <= 0.001) return this.box(mat, cx, cy, cz, w, h, d, o);
    return this._emit(mat, new RoundedBoxGeometry(w, h, d, o.seg || 2, rr), trs(o, cx, cy, cz), o);
  }
  // cylinder / cone / tube section. o: {axis:'x'|'y'|'z', seg, rTop, open, arc}
  cyl(mat, cx, cy, cz, r, h, o = {}) {
    const g = new THREE.CylinderGeometry(o.rTop ?? r, r, h, o.seg || 14, 1, !!o.open, 0, o.arc || Math.PI * 2);
    if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this._emit(mat, g, trs(o, cx, cy, cz), o);
  }
  // hollow pipe (outer radius r, inner radius ri)
  pipe(mat, cx, cy, cz, r, ri, h, o = {}) {
    const sh = new THREE.Shape(); sh.absarc(0, 0, r, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, ri, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: o.seg || 12 });
    g.translate(0, 0, -h / 2);
    if (o.axis === 'x') g.rotateY(Math.PI / 2); else if (o.axis !== 'z') g.rotateX(-Math.PI / 2);
    return this._emit(mat, g, trs(o, cx, cy, cz), o);
  }
  sphere(mat, cx, cy, cz, r, o = {}) { return this._emit(mat, new THREE.SphereGeometry(r, o.seg || 14, o.rings || 10, 0, Math.PI * 2, o.t0 || 0, o.t1 || Math.PI), trs(o, cx, cy, cz), o); }
  capsule(mat, cx, cy, cz, r, len, o = {}) {
    const g = new THREE.CapsuleGeometry(r, len, 4, o.seg || 10);
    if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this._emit(mat, g, trs(o, cx, cy, cz), o);
  }
  torus(mat, cx, cy, cz, r, tube, o = {}) {
    const g = new THREE.TorusGeometry(r, tube, o.tseg || 8, o.seg || 18, o.arc || Math.PI * 2);
    if (o.axis === 'y') g.rotateX(Math.PI / 2); else if (o.axis === 'x') g.rotateY(Math.PI / 2);
    return this._emit(mat, g, trs(o, cx, cy, cz), o);
  }
  // surface of revolution about Y; pts = [[radius, y], ...]
  lathe(mat, cx, cy, cz, pts, o = {}) { return this._emit(mat, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 16), trs(o, cx, cy, cz), o); }
  // 2D outline [[x,y],...] extruded along local Z by `depth`, centred on Z. o: {bevel, holes:[[...]]}
  extrude(mat, cx, cy, cz, pts, depth, o = {}) {
    const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    if (o.holes) for (const h of o.holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
    const bv = o.bevel || 0;
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bv * 2, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelSegments: 1, curveSegments: o.curve || 6 });
    g.translate(0, 0, -(depth - bv * 2) / 2);
    return this._emit(mat, g, trs(o, cx, cy, cz), o);
  }
  // tube along a 3D polyline / curve: pts = [[x,y,z],...]
  tube(mat, pts, r, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', o.tension ?? 0.3);
    return this._emit(mat, new THREE.TubeGeometry(curve, o.seg || pts.length * 5, r, o.rseg || 7, false), trs(o, 0, 0, 0), o);
  }
  // any three geometry
  geo(mat, geometry, o = {}) { return this._emit(mat, geometry.clone(), trs(o, o.x || 0, o.y || 0, o.z || 0), o); }
}
