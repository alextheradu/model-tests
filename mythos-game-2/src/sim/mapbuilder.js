// Map construction DSL. Produces sim objects (colliders, surfaces, doors, glass,
// barricade slots) in the World plus a plain-data list of visuals that the
// client turns into meshes. The server simply ignores the visuals.
import { F_SOLID, F_BULLET, F_VISION, F_ALL } from './world.js';
import { PROPS } from './props.js';

export class MapBuilder {
  constructor(world, name) {
    this.w = world;
    this.map = {
      name, visuals: [], lights: [], rooms: [], sites: [], slots: [], glass: [], doors: [], cameras: [], panels: [],
      spawns: [[], []], navSeeds: [], zones: [{ name: 'world', interior: false }], bounds: { x0: -40, z0: -40, x1: 40, z1: 40 },
      env: {}, targets: [], markers: {},
      roomAt(x, y, z) { for (const r of this.rooms) if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1 && y >= r.y - 0.6 && y < r.y + r.h) return r; return null; },
    };
    this.zoneId = 0;
    this.interior = false;
  }

  zone(name, interior = true) { this.map.zones.push({ name, interior }); this.zoneId = this.map.zones.length - 1; this.interior = interior; return this.zoneId; }
  outside() { this.zoneId = 0; this.interior = false; }
  enter(name) { const i = this.map.zones.findIndex(z => z.name === name); if (i >= 0) { this.zoneId = i; this.interior = this.map.zones[i].interior; } else throw new Error('no zone ' + name); return this; }

  room(name, x0, z0, x1, z1, y, h = 2.9, o = {}) {
    const r = { id: this.map.rooms.length, name, x0, z0, x1, z1, y, h, level: o.level ?? 0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, site: !!o.site, ext: !!o.ext };
    this.map.rooms.push(r);
    if (!o.keepZone) this.zone(name, !o.ext);
    return r;
  }

  // Generic box: visual + collider. vis = material key or null (invisible).
  box(x0, y0, z0, x1, y1, z1, vis, o = {}) {
    let col = null;
    if (o.collide !== false) col = this.w.addBox(x0, y0, z0, x1, y1, z1, o.sim || 'concrete', o.flags ?? F_ALL);
    if (vis) this.map.visuals.push({ t: 'box', x0, y0, z0, x1, y1, z1, mat: vis, fm: o.fm || null, zone: this.zoneId, skip: o.skip || 0, uv: o.uv || 0, int: o.int ?? this.interior });
    return col;
  }
  vis(x0, y0, z0, x1, y1, z1, mat, o = {}) { o.collide = false; return this.box(x0, y0, z0, x1, y1, z1, mat, o); }

  // ---------------------------------------------------------------- walls
  // axis: normal axis (0 => wall runs along Z at x=n, 2 => runs along X at z=n)
  wall(axis, n, a, b, y0, y1, o = {}) {
    const soft = !!o.soft;
    const thick = o.thick ?? (soft ? 0.12 : 0.24);
    const ops = (o.openings || []).slice().sort((p, q) => p.at - q.at);
    let cur = a;
    for (const op of ops) {
      const oa = op.at - op.w / 2, ob = op.at + op.w / 2;
      if (oa > cur + 0.01) this._seg(axis, n, cur, oa, y0, y1, soft, thick, o);
      const sill = y0 + (op.sill || 0), head = Math.min(y1, y0 + (op.head ?? 2.1));
      if (sill > y0 + 0.01) this._hard(axis, n, oa, ob, y0, sill, thick, o);
      if (head < y1 - 0.01) this._hard(axis, n, oa, ob, head, y1, thick, o);
      this._opening(axis, n, oa, ob, sill, head, thick, op, o);
      cur = ob;
    }
    if (b > cur + 0.01) this._seg(axis, n, cur, b, y0, y1, soft, thick, o);
  }

  _seg(axis, n, a, b, y0, y1, soft, thick, o) {
    if (!soft) return this._hard(axis, n, a, b, y0, y1, thick, o);
    const parts = Math.max(1, Math.ceil((b - a) / 7.9));
    for (let i = 0; i < parts; i++) {
      const u0 = a + (b - a) * i / parts, u1 = a + (b - a) * (i + 1) / parts;
      const s = this.w.addSurface({ axis, n, thick, u0, u1, v0: y0, v1: y1, style: 'drywall', matA: o.matA || 'paint_white', matB: o.matB || o.matA || 'paint_white', zone: this.zoneId });
      s.reinforceable = true;
    }
  }

  _hard(axis, n, a, b, y0, y1, thick, o) {
    const c0 = o.c0 ?? n - thick / 2, c1 = o.c1 ?? n + thick / 2;
    const mA = o.matA || 'paint_white', mB = o.matB || mA;
    if (axis === 0) this.box(c0, y0, a, c1, y1, b, o.matEdge || mA, { sim: o.sim || 'concrete', fm: { 0: mA, 1: mB } });
    else this.box(a, y0, c0, b, y1, c1, o.matEdge || mA, { sim: o.sim || 'concrete', fm: { 4: mA, 5: mB } });
  }

  _opening(axis, n, a, b, y0, y1, thick, op, o) {
    const type = op.type || 'doorway';
    const c0 = o.c0 ?? n - thick / 2, c1 = o.c1 ?? n + thick / 2;
    const trim = op.trim || o.trim || 'trim_white';
    const t = 0.035, ex = 0.03;
    const P = (u0, v0, u1, v1, d0, d1, mat, extra) => axis === 0 ? this.vis(d0, v0, u0, d1, v1, u1, mat, extra) : this.vis(u0, v0, d0, u1, v1, d1, mat, extra);
    const cx = (a + b) / 2, cy = (y0 + y1) / 2;
    const pos = axis === 0 ? { x: n, y: cy, z: cx } : { x: cx, y: cy, z: n };
    if (type === 'none') return;
    if (type !== 'shutter') {
      // casing: jambs + head (+ sill board for windows)
      P(a, y0, a + t, y1, c0 - ex, c1 + ex, trim); P(b - t, y0, b, y1, c0 - ex, c1 + ex, trim);
      P(a, y1 - t, b, y1, c0 - ex, c1 + ex, trim);
      if (type === 'window') P(a - 0.04, y0 - 0.03, b + 0.04, y0 + 0.02, c0 - 0.07, c1 + 0.07, op.sillMat || trim);
    }
    const ext = o.ext || 0; // +1 / -1: which side along the normal is outdoors
    if (type === 'window') {
      const gp = ext ? n + ext * Math.min(0.07, thick * 0.3) : n;
      const g = { id: this.map.glass.length, axis, n: gp, a: a + t, b: b - t, y0: y0 + 0.02, y1: y1 - t, x: pos.x, y: pos.y, z: pos.z, broken: false, col: null };
      g.col = axis === 0 ? this.w.addBox(gp - 0.012, g.y0, g.a, gp + 0.012, g.y1, g.b, 'glass', F_SOLID | F_BULLET, { kind: 'glass', ref: g })
        : this.w.addBox(g.a, g.y0, gp - 0.012, g.b, g.y1, gp + 0.012, 'glass', F_SOLID | F_BULLET, { kind: 'glass', ref: g });
      this.map.glass.push(g);
      this.map.visuals.push({ t: 'glass', gid: g.id, zone: this.zoneId, frame: op.frame || 'metal_black', mull: op.mull ?? (b - a > 1.6 ? Math.round((b - a) / 1.1) : 1) });
    }
    if (type === 'window' || type === 'doorway') {
      if (op.barricade !== false) {
        const bp = ext ? n - ext * Math.min(0.06, thick * 0.25) : n;
        const v0 = type === 'doorway' ? y0 + 0.22 : y0 + 0.03;
        const s = this.w.addSurface({ axis, n: bp, thick: 0.05, u0: a + t, u1: b - t, v0, v1: y1 - t, style: 'barricade', matA: 'barricade', matB: 'barricade', zone: this.zoneId, present: op.barricade === 'on', res: 32 });
        s.initialPresent = op.barricade === 'on';
        const slot = { id: this.map.slots.length, kind: type === 'window' ? 'window' : 'door', surface: s, axis, x: pos.x, y: pos.y, z: pos.z, w: b - a, y0, y1, ext, n };
        s.slot = slot; this.map.slots.push(slot);
      }
    } else if (type === 'door') {
      const d = { id: this.map.doors.length, axis, n, a: a + t, b: b - t, y0, y1: y1 - t, x: pos.x, y: pos.y, z: pos.z, open: false, t: 0, swing: op.swing || 1, hinge: op.hinge || 0, hp: 110, maxHp: 110, broken: false, mat: op.mat || 'door_wood', col: null };
      d.col = axis === 0 ? this.w.addBox(n - 0.025, y0, d.a, n + 0.025, d.y1, d.b, 'wood', F_ALL, { kind: 'door', ref: d })
        : this.w.addBox(d.a, y0, n - 0.025, d.b, d.y1, n + 0.025, 'wood', F_ALL, { kind: 'door', ref: d });
      this.map.doors.push(d);
      this.map.visuals.push({ t: 'door', did: d.id, zone: this.zoneId });
    } else if (type === 'shutter') {
      if (axis === 0) this.box(n - 0.05, y0, a, n + 0.05, y1, b, op.mat || 'shutter', { sim: 'metal' });
      else this.box(a, y0, n - 0.05, b, y1, n + 0.05, op.mat || 'shutter', { sim: 'metal' });
    }
  }

  // Horizontal slab with optional rectangular cut-outs: holes = [[x0,z0,x1,z1], ...]
  slab(x0, z0, x1, z1, yTop, thick, matTop, matBottom, o = {}) {
    const holes = (o.holes || []).filter(h => h[2] > x0 && h[0] < x1 && h[3] > z0 && h[1] < z1);
    // split the rectangle into strips around the holes along X
    const xs = [x0, x1];
    for (const h of holes) { xs.push(Math.max(x0, h[0]), Math.min(x1, h[2])); }
    const ux = [...new Set(xs)].sort((p, q) => p - q);
    for (let i = 0; i < ux.length - 1; i++) {
      const sx0 = ux[i], sx1 = ux[i + 1]; if (sx1 - sx0 < 1e-4) continue;
      const mid = (sx0 + sx1) / 2;
      const cut = holes.filter(h => mid > h[0] && mid < h[2]).map(h => [Math.max(z0, h[1]), Math.min(z1, h[3])]).sort((p, q) => p[0] - q[0]);
      let cz = z0;
      for (const c of cut) { if (c[0] > cz + 1e-4) this._slabPiece(sx0, cz, sx1, c[0], yTop, thick, matTop, matBottom, o); cz = Math.max(cz, c[1]); }
      if (z1 > cz + 1e-4) this._slabPiece(sx0, cz, sx1, z1, yTop, thick, matTop, matBottom, o);
    }
  }
  _slabPiece(x0, z0, x1, z1, yTop, thick, mt, mb, o) {
    this.box(x0, yTop - thick, z0, x1, yTop, z1, o.matEdge || mb || mt, { sim: o.sim || 'concrete', fm: { 2: mt, 3: mb || mt } });
  }

  // Destructible floor panel (also the ceiling of the room below).
  softFloor(x0, z0, x1, z1, yTop, thick, matTop, matBottom) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 7.9)), nz = Math.max(1, Math.ceil((z1 - z0) / 3.95));
    const out = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const u0 = x0 + (x1 - x0) * i / nx, u1 = x0 + (x1 - x0) * (i + 1) / nx, v0 = z0 + (z1 - z0) * j / nz, v1 = z0 + (z1 - z0) * (j + 1) / nz;
      out.push(this.w.addSurface({ axis: 1, n: yTop - thick / 2, thick, u0, u1, v0, v1, style: 'floor', matA: matTop, matB: matBottom, zone: this.zoneId, simMat: 'wood' }));
    }
    return out;
  }

  hatch(x, z, yTop, thick, size = 1.5) {
    const h = size / 2;
    const s = this.w.addSurface({ axis: 1, n: yTop - thick / 2, thick, u0: x - h, u1: x + h, v0: z - h, v1: z + h, style: 'hatch', matA: 'hatch', matB: 'hatch', zone: this.zoneId, simMat: 'wood' });
    s.reinforceable = true;
    // steel rim
    const r = 0.06;
    this.vis(x - h - r, yTop - thick - 0.01, z - h - r, x + h + r, yTop + 0.012, z - h, 'metal_dark');
    this.vis(x - h - r, yTop - thick - 0.01, z + h, x + h + r, yTop + 0.012, z + h + r, 'metal_dark');
    this.vis(x - h - r, yTop - thick - 0.01, z - h, x - h, yTop + 0.012, z + h, 'metal_dark');
    this.vis(x + h, yTop - thick - 0.01, z - h, x + h + r, yTop + 0.012, z + h, 'metal_dark');
    return s;
  }

  // Straight stair flight filling the rectangle. dir: 0 climbs toward +x, 1 -x, 2 +z, 3 -z.
  stairs(x0, z0, x1, z1, yBottom, yTop, dir, mat = 'concrete', o = {}) {
    const run = dir < 2 ? x1 - x0 : z1 - z0;
    (this.map.stairs || (this.map.stairs = [])).push({ x0, z0, x1, z1, yBottom, yTop, dir, open: !!o.open }); // kept for tools/drone-test.mjs
    const n = Math.max(2, Math.round((yTop - yBottom) / 0.18));
    const rise = (yTop - yBottom) / n, tread = run / n;
    for (let i = 0; i < n; i++) {
      const yb = yBottom + rise * (i + 1), ya = o.open ? yb - 0.07 : yBottom;
      const s0 = (dir === 0 || dir === 2) ? i * tread : run - (i + 1) * tread, s1 = s0 + tread;
      const ex = { sim: o.sim || 'concrete', fm: o.treadMat ? { 2: o.treadMat } : null };
      if (dir < 2) this.box(x0 + s0, ya, z0, x0 + s1, yb, z1, mat, ex);
      else this.box(x0, ya, z0 + s0, x1, yb, z0 + s1, mat, ex);
    }
  }

  // ---------------------------------------------------------------- props
  // rot: quarter turns about Y (0..3). (x,z) is the footprint centre, y the base.
  prop(kind, x, y, z, rot = 0, o = {}) {
    const def = PROPS[kind];
    if (!def) throw new Error('unknown prop ' + kind);
    const w = o.w ?? def.s[0], h = o.h ?? def.s[1], d = o.d ?? def.s[2];
    const item = { t: 'prop', kind, x, y, z, rot: rot & 3, w, h, d, o, zone: this.zoneId, int: this.interior };
    this.map.visuals.push(item);
    if (def.nc || o.nc) return item;
    const boxes = def.c ? def.c(w, h, d, o) : [[-w / 2, 0, -d / 2, w / 2, h, d / 2]];
    for (const bx of boxes) {
      let [x0, y0, z0, x1, y1, z1] = bx;
      for (let r = 0; r < (rot & 3); r++) { const a0 = z0, a1 = z1; z0 = -x1; z1 = -x0; x0 = a0; x1 = a1; }
      let fl = bx[6] ?? def.f;
      if (fl === undefined) fl = (y1 > 1.25 ? F_ALL : (F_SOLID | F_BULLET));
      this.w.addBox(x + x0, y + y0, z + z0, x + x1, y + y1, z + z1, bx[7] || def.m || 'wood', fl, { kind: 'prop' });
    }
    return item;
  }

  light(x, y, z, o = {}) {
    const l = { x, y, z, color: o.color ?? 0xffe2b8, intensity: o.intensity ?? 1, range: o.range ?? 7, fixture: o.fixture || 'ceiling', zone: this.zoneId, dir: o.dir || null, rot: o.rot || 0, len: o.len || 1.2 };
    this.map.lights.push(l);
    return l;
  }

  spawn(team, x, y, z, yaw = 0, group = 0) { this.map.spawns[team].push({ x, y, z, yaw, group }); this.map.navSeeds.push({ x, y, z }); }
  seed(x, y, z) { this.map.navSeeds.push({ x, y, z }); }
  camera(x, y, z, yaw, pitch, label) { this.map.cameras.push({ x, y, z, yaw, pitch, label }); }
  site(name, room, x, y, z, o = {}) { const s = { id: this.map.sites.length, name, room, x, y, z, hold: o.hold || [], spawn: o.spawn || [], level: room.level }; this.map.sites.push(s); return s; }
  panel(id, x, y, z, axis, sgn, label, o = {}) {
    const p = { id, x, y, z, axis, sgn, label, o };
    const hw = (o.w || 0.5) / 2, hh = (o.h || 0.34) / 2, d = 0.05;
    p.col = axis === 0 ? this.w.addBox(x - d, y - hh, z - hw, x + d, y + hh, z + hw, 'electronics', F_SOLID | F_BULLET, { kind: 'panel', ref: p })
      : this.w.addBox(x - hw, y - hh, z - d, x + hw, y + hh, z + d, 'electronics', F_SOLID | F_BULLET, { kind: 'panel', ref: p });
    this.map.panels.push(p);
    this.map.visuals.push({ t: 'panel', pid: id, zone: this.zoneId });
    return p;
  }
}
