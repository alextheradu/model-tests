// Room furnishing and gameplay placement.
//
// Works on the 1 m nav grid. Every solid prop is placed tentatively and only
// kept if all of the room's anchors (entrances, interactables, set pieces)
// are still mutually reachable, so dressing can never wall off a path.

import * as THREE from 'three';
import { PROPS, propKit } from './props.js';
import { chunkOf, SIDE_RY } from './builder.js';
import { TILE, SUB, ENEMIES, LORE } from '../core/config.js';

// footprints for interactive objects (models are built by interactables.js)
export const IDEFS = {
  terminal: { w: 1, d: 1, h: 1.9, solid: true },
  fabricator: { w: 2, d: 1, h: 2.2, solid: true, tall: true },
  container: { w: 1, d: 1, h: 0.85, solid: true },
  generator: { w: 3, d: 2, h: 2.4, solid: true, tall: true },
  pump: { w: 2, d: 2, h: 2.2, solid: true, tall: true },
  reactorCore: { w: 6, d: 6, h: 9, solid: true, tall: true },
  liftpad: { w: 3, d: 3, h: 0.1, solid: false },
  pod: { w: 3, d: 3, h: 3, solid: true, tall: true },
  barrel: { w: 1, d: 1, h: 1.15, solid: true },
  node: { w: 1, d: 1, h: 2.6, solid: true },
};

export function populate(ctx) {
  const { layout: L, rng, nav, batcher, fixtures } = ctx;
  const deck = L.deck, T = TILE;
  const out = { items: [], enemies: [], interact: [], barrels: [], animated: [], codes: {}, nodes: [], start: null };
  const keep = new Uint8Array(nav.w * nav.h);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const INWARD = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] };

  // ---- reservations ---------------------------------------------------------
  for (const r of L.rooms) {
    r.anchors = []; r.bx0 = r.x * SUB; r.bz0 = r.y * SUB; r.bx1 = (r.x + r.w) * SUB - 1; r.bz1 = (r.y + r.h) * SUB - 1;
    for (const e of [...r.doors, ...r.vents]) {
      const [dx, dz] = INWARD[e.side], tx = e.x + dx, tz = e.y + dz;
      for (let z = 0; z < SUB; z++) for (let x = 0; x < SUB; x++) keep[(tz * SUB + z) * nav.w + tx * SUB + x] = 1;
      r.anchors.push([tx * SUB + 1, tz * SUB + 1]);
    }
  }

  const connected = (r) => {
    if (r.anchors.length < 2) return true;
    const w = r.bx1 - r.bx0 + 1, h = r.bz1 - r.bz0 + 1, seen = new Uint8Array(w * h);
    const [sx, sz] = r.anchors[0], queue = [(sz - r.bz0) * w + (sx - r.bx0)]; seen[queue[0]] = 1;
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i], x = k % w, z = (k / w) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const nk = nz * w + nx; if (seen[nk] || nav.block[(nz + r.bz0) * nav.w + nx + r.bx0]) continue;
        seen[nk] = 1; queue.push(nk);
      }
    }
    for (const [ax, az] of r.anchors) if (!seen[(az - r.bz0) * w + (ax - r.bx0)]) return false;
    return true;
  };

  // Core placement primitive. Rect in cells; centre in world metres.
  function commit(r, def, key, variant, cx0, cz0, cw, cd, wx, wz, ry, o = {}) {
    if (cx0 < r.bx0 || cz0 < r.bz0 || cx0 + cw - 1 > r.bx1 || cz0 + cd - 1 > r.bz1) return null;
    for (let z = cz0; z < cz0 + cd; z++) for (let x = cx0; x < cx0 + cw; x++) {
      const k = z * nav.w + x; if (nav.block[k] || (keep[k] && !o.ignoreKeep)) return null;
    }
    const anchor = o.anchor ? [Math.floor(wx + Math.sin(ry) * (def.d / 2 + 0.6)), Math.floor(wz + Math.cos(ry) * (def.d / 2 + 0.6))] : null;
    if (anchor) {
      if (anchor[0] < r.bx0 || anchor[1] < r.bz0 || anchor[0] > r.bx1 || anchor[1] > r.bz1 || nav.block[anchor[1] * nav.w + anchor[0]]) return null;
    }
    if (def.solid) {
      for (let z = cz0; z < cz0 + cd; z++) for (let x = cx0; x < cx0 + cw; x++) nav.block[z * nav.w + x] = 1;
      if (anchor) r.anchors.push(anchor);
      if (!connected(r)) {
        for (let z = cz0; z < cz0 + cd; z++) for (let x = cx0; x < cx0 + cw; x++) nav.block[z * nav.w + x] = 0;
        if (anchor) r.anchors.pop();
        return null;
      }
      if (def.tall) for (let z = cz0; z < cz0 + cd; z++) for (let x = cx0; x < cx0 + cw; x++) nav.opaque[z * nav.w + x] = 1;
      if (anchor) keep[anchor[1] * nav.w + anchor[0]] = 1;
      const odd = Math.abs(Math.sin(ry)) > 0.5, hw = (odd ? def.d : def.w) / 2, hd = (odd ? def.w : def.d) / 2;
      const h = def.stretch ? r.height : def.h;
      if (!o.noCollider) ctx.addCollider({ minX: wx - hw, maxX: wx + hw, minZ: wz - hd, maxZ: wz + hd, minY: 0, maxY: h, kind: 'prop' });
    } else if (anchor) { r.anchors.push(anchor); keep[anchor[1] * nav.w + anchor[0]] = 1; }
    if (o.reserve) for (let z = cz0; z < cz0 + cd; z++) for (let x = cx0; x < cx0 + cw; x++) keep[z * nav.w + x] = 1;
    const p = { key, variant, x: wx, z: wz, ry, room: r.id, anchor };
    if (PROPS[key]) {
      batcher.addKit(propKit(key, variant, r.height), m4.compose(new THREE.Vector3(wx, 0, wz), q.setFromAxisAngle(up, ry), one), chunkOf(Math.floor(wx / T), Math.floor(wz / T)));
      if (def.light) fixtures.push({ kind: 'always', x: wx + Math.sin(ry) * 0.5, y: def.light.y, z: wz + Math.cos(ry) * 0.5, color: new THREE.Color(o.lightColor ?? def.light.color), intensity: def.light.intensity, radius: def.light.radius, dyn: def.light.intensity > 0.45 });
    }
    return p;
  }
  const defOf = (key) => PROPS[key] || IDEFS[key];

  function placeWall(r, key, o = {}) {
    const def = defOf(key), W = Math.ceil(def.w), D = Math.ceil(def.d), variant = o.variant ?? rng.int(0, 7);
    const sides = ['N', 'S', 'W', 'E'].filter((s) => o.allowWindow === 'only' ? r.windowSides.includes(s) : (o.allowWindow || !r.windowSides.includes(s)));
    if (!sides.length) return null;
    for (let t = 0; t < (o.tries || 24); t++) {
      const side = rng.pick(sides), ry = SIDE_RY[side], gap = 0.16;
      let p = null;
      if (side === 'N' || side === 'S') {
        const cx0 = rng.int(r.bx0, r.bx1 - W + 1), cz0 = side === 'N' ? r.bz0 : r.bz1 - D + 1;
        p = commit(r, def, key, variant, cx0, cz0, W, D, cx0 + W / 2, side === 'N' ? r.bz0 + def.d / 2 + gap : r.bz1 + 1 - def.d / 2 - gap, ry, o);
      } else {
        const cz0 = rng.int(r.bz0, r.bz1 - W + 1), cx0 = side === 'W' ? r.bx0 : r.bx1 - D + 1;
        p = commit(r, def, key, variant, cx0, cz0, D, W, side === 'W' ? r.bx0 + def.d / 2 + gap : r.bx1 + 1 - def.d / 2 - gap, cz0 + W / 2, ry, o);
      }
      if (p) return p;
    }
    return null;
  }
  function placeFloor(r, key, o = {}) {
    const def = defOf(key), variant = o.variant ?? rng.int(0, 7), margin = o.margin ?? 1;
    for (let t = 0; t < (o.tries || 24); t++) {
      const ry = o.ry ?? rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]), odd = Math.abs(Math.sin(ry)) > 0.5;
      const cw = Math.ceil(odd ? def.d : def.w), cd = Math.ceil(odd ? def.w : def.d);
      if (r.bx1 - margin - cw + 1 < r.bx0 + margin || r.bz1 - margin - cd + 1 < r.bz0 + margin) return null;
      const cx0 = rng.int(r.bx0 + margin, r.bx1 - margin - cw + 1), cz0 = rng.int(r.bz0 + margin, r.bz1 - margin - cd + 1);
      const p = commit(r, def, key, variant, cx0, cz0, cw, cd, cx0 + cw / 2, cz0 + cd / 2, ry, o);
      if (p) return p;
    }
    return null;
  }
  function placeCenter(r, key, o = {}) {
    const def = defOf(key), cw = Math.ceil(def.w), cd = Math.ceil(def.d);
    const cx0 = Math.round(r.cx * SUB - cw / 2) + (o.dx || 0), cz0 = Math.round(r.cy * SUB - cd / 2) + (o.dz || 0);
    return commit(r, def, key, o.variant ?? 0, cx0, cz0, cw, cd, cx0 + cw / 2, cz0 + cd / 2, o.ry || 0, { ...o, ignoreKeep: true });
  }
  // Guaranteed placement for objective-critical objects.
  function mustPlace(r, key, o = {}) {
    let p = (o.center && placeCenter(r, key, o)) || (!o.floor && placeWall(r, key, { ...o, tries: 80 })) || placeFloor(r, key, { ...o, tries: 120, margin: 0 });
    if (!p) {
      const def = defOf(key), cw = Math.ceil(def.w), cd = Math.ceil(def.d);
      for (let z = r.bz0; z <= r.bz1 && !p; z++) for (let x = r.bx0; x <= r.bx1 && !p; x++) p = commit(r, def, key, 0, x, z, cw, cd, x + cw / 2, z + cd / 2, 0, { ...o, ignoreKeep: true });
    }
    if (!p) throw new Error('populate: cannot place ' + key);
    return p;
  }
  const many = (r, fn, key, n, o) => { for (let i = 0; i < n; i++) fn(r, key, o); };
  const n = (a, b) => rng.int(a, b);

  function interact(r, kind, key, o = {}, data = {}) {
    const p = mustPlace(r, key, { ...o, anchor: o.anchor !== false });
    const it = { id: out.interact.length, kind, x: p.x, z: p.z, ry: p.ry, room: r.id, ...data };
    out.interact.push(it); return it;
  }
  function freeCell(r, o = {}) {
    for (let t = 0; t < 60; t++) {
      const x = rng.int(r.bx0 + (o.margin || 0), r.bx1 - (o.margin || 0)), z = rng.int(r.bz0 + (o.margin || 0), r.bz1 - (o.margin || 0)), k = z * nav.w + x;
      if (nav.block[k] || (o.used && o.used.has(k))) continue;
      // must be reachable from the room's first anchor
      r.anchors.push([x, z]); const ok = connected(r); r.anchors.pop();
      if (ok) return [x, z];
    }
    return null;
  }
  const usedCells = new Set();
  function item(r, kind, amount = 0) {
    const c = freeCell(r, { used: usedCells }); if (!c) return null;
    usedCells.add(c[1] * nav.w + c[0]);
    const it = { id: out.items.length, kind, amount, x: c[0] + 0.5, z: c[1] + 0.5, room: r.id };
    out.items.push(it); return it;
  }
  function barrel(r) {
    const p = placeFloor(r, 'barrel', { margin: 1, noCollider: true }); if (!p) return;
    out.barrels.push({ id: out.barrels.length, x: p.x, z: p.z });
  }
  function container(r) { const p = placeWall(r, 'container', { anchor: true }); if (p) out.interact.push({ id: out.interact.length, kind: 'container', x: p.x, z: p.z, ry: p.ry, room: r.id }); }
  function logTerminal(r, lore, extra = {}) { return interact(r, 'log', 'terminal', {}, { lore, ...extra }); }
  let screenN = 0;

  // ---- room recipes ----------------------------------------------------------
  const rooms = (type) => L.rooms.filter((r) => r.type === type);
  const R = {
    cryo(r) {
      placeWall(r, 'cryopod', { variant: 1 });
      many(r, placeWall, 'cryopod', n(3, 5), { variant: 0 });
      placeWall(r, 'console'); many(r, placeWall, 'locker', 2);
      logTerminal(r, 0);
      placeFloor(r, 'debris');
    },
    quarters(r) { many(r, placeWall, 'bunk', n(2, 3)); many(r, placeWall, 'locker', n(1, 3)); placeFloor(r, 'table', { variant: 0 }); placeFloor(r, 'stool'); placeFloor(r, 'crate'); container(r); placeFloor(r, 'debris'); },
    storage(r) { many(r, placeWall, 'shelf', n(2, 4)); many(r, placeFloor, 'crate', n(3, 6)); many(r, placeFloor, 'crateTall', n(1, 3)); many(r, placeFloor, 'crateLong', n(1, 2)); container(r); container(r); barrel(r); if (rng.chance(0.6)) barrel(r); },
    generator(r) {
      out.generator = interact(r, 'generator', 'generator', { center: true, anchor: true });
      out.breaker = interact(r, 'breaker', 'terminal');
      many(r, placeWall, 'tank', 2); many(r, placeWall, 'pipes', n(2, 4)); placeWall(r, 'console'); placeFloor(r, 'crate'); barrel(r);
    },
    mess(r) { many(r, placeFloor, 'table', n(2, 4), { variant: 0, margin: 2 }); many(r, placeFloor, 'stool', n(3, 6)); placeWall(r, 'workbench'); many(r, placeWall, 'locker', 2, { variant: 2 }); container(r); placeFloor(r, 'debris'); placeFloor(r, 'husk'); },
    workshop(r) { many(r, placeWall, 'workbench', n(2, 3)); placeWall(r, 'shelf'); many(r, placeFloor, 'machine', n(1, 2)); many(r, placeFloor, 'crate', n(1, 3)); barrel(r); container(r); placeFloor(r, 'husk'); },
    hydro(r) { many(r, placeFloor, 'planter', n(3, 5), { margin: 1 }); placeWall(r, 'tank', { variant: 2 }); placeWall(r, 'console'); placeWall(r, 'pipes'); container(r); },
    security(r) { many(r, placeWall, 'locker', n(2, 3), { variant: 1 }); placeWall(r, 'console'); placeWall(r, 'shelf'); },
    cache(r) { many(r, placeWall, 'shelf', 1); many(r, placeFloor, 'crate', n(2, 3)); placeFloor(r, 'crateTall'); placeWall(r, 'pipes'); container(r); },
    lobby(r) {
      placeCenter(r, 'liftpad', { reserve: true }); out.interact.push({ id: out.interact.length, kind: 'liftpad', x: r.cx * T, z: r.cy * T, ry: 0, room: r.id });
      interact(r, 'fabricator', 'fabricator'); placeWall(r, 'console'); placeWall(r, 'locker'); placeFloor(r, 'crate', { margin: 0 });
    },
    elevator(r) {
      placeCenter(r, 'liftpad', { reserve: true });
      out.elevator = { id: out.interact.length, kind: 'elevator', x: r.cx * T, z: r.cy * T, ry: 0, room: r.id }; out.interact.push(out.elevator);
    },
    lab(r) { many(r, placeFloor, 'table', n(2, 3), { variant: 1, margin: 2 }); many(r, placeWall, 'specimen', n(1, 2)); many(r, placeWall, 'console', n(1, 2)); placeWall(r, 'shelf'); placeWall(r, 'locker', { variant: 2 }); placeFloor(r, 'stool'); container(r); },
    specimen(r) { many(r, placeWall, 'specimen', n(4, 6)); many(r, placeFloor, 'specimen', n(2, 3), { margin: 3 }); placeWall(r, 'console'); placeWall(r, 'tank', { variant: 2 }); placeFloor(r, 'debris'); placeFloor(r, 'husk'); },
    observation(r) { placeCenter(r, 'holotable'); out.animated.push({ kind: 'holo', x: r.cx * T, y: 1.1, z: r.cy * T, variant: 0 }); many(r, placeWall, 'console', 2); many(r, placeFloor, 'stool', 3); placeFloor(r, 'table', { variant: 2 }); container(r); },
    server(r) { many(r, placeFloor, 'rack', n(5, 9), { margin: 1, ry: 0 }); many(r, placeWall, 'rack', n(2, 4)); placeWall(r, 'console'); },
    medbay(r) { many(r, placeWall, 'medbed', n(2, 3)); many(r, placeWall, 'locker', 2, { variant: 2 }); placeWall(r, 'console'); item(r, 'medkit'); item(r, 'medkit'); container(r); },
    seccontrol(r) { out.secterm = interact(r, 'secterm', 'terminal'); many(r, placeWall, 'console', n(2, 3)); many(r, placeWall, 'locker', 2, { variant: 1 }); placeWall(r, 'rack'); },
    armory(r) { many(r, placeWall, 'shelf', 2); many(r, placeWall, 'locker', 2, { variant: 1 }); placeFloor(r, 'crateLong'); },
    reactor(r) {
      const p = mustPlace(r, 'reactorCore', { center: true, noCollider: true });
      out.reactor = { x: p.x, z: p.z, height: r.height, room: r.id };
      out.reactorTerm = interact(r, 'reactorterm', 'terminal', { floor: true, margin: 3 });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = Math.round(r.cx * SUB + sx * 7.5 - 0.5), cz = Math.round(r.cy * SUB + sz * 7.5 - 0.5);
        commit(r, PROPS.pillar, 'pillar', 0, cx, cz, 1, 1, cx + 0.5, cz + 0.5, 0);
      }
      many(r, placeWall, 'tank', n(3, 4)); many(r, placeWall, 'console', 3); many(r, placeWall, 'pipes', 4); many(r, placeFloor, 'machine', 2, { margin: 1 });
      many(r, placeFloor, 'barrier', 3, { margin: 2 }); many(r, placeFloor, 'crate', 3); barrel(r); barrel(r);
    },
    pump(r) {
      (out.pumps ||= []).push(interact(r, 'pump', 'pump', { center: true }, { index: (out.pumps || []).length }));
      many(r, placeWall, 'tank', 2, { variant: 1 }); many(r, placeWall, 'pipes', n(2, 4)); placeFloor(r, 'machine'); many(r, placeFloor, 'crate', 2); barrel(r); if (rng.chance(0.5)) container(r);
    },
    bridge(r) {
      placeCenter(r, 'holotable'); out.animated.push({ kind: 'holo', x: r.cx * T, y: 1.1, z: r.cy * T, variant: 1 });
      interact(r, 'fabricator', 'fabricator'); logTerminal(r, 6);
      many(r, placeWall, 'console', n(3, 4)); many(r, placeFloor, 'stool', 3); container(r); container(r);
    },
    arena(r) {
      out.arena = { x: r.cx * T, z: r.cy * T, room: r.id, half: (r.w * T) / 2 };
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = Math.round(r.cx * SUB + sx * 6.5 - 0.5), cz = Math.round(r.cy * SUB + sz * 6.5 - 0.5);
        commit(r, PROPS.pillar, 'pillar', 0, cx, cz, 1, 1, cx + 0.5, cz + 0.5, 0);
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5, cx = Math.round(r.cx * SUB + Math.cos(a) * 10.5 - 0.5), cz = Math.round(r.cy * SUB + Math.sin(a) * 10.5 - 0.5);
        if (commit(r, IDEFS.node, 'node', 0, cx, cz, 1, 1, cx + 0.5, cz + 0.5, 0, { noCollider: true })) out.nodes.push({ id: i, x: cx + 0.5, z: cz + 0.5 });
      }
      many(r, placeFloor, 'barrier', 5, { margin: 3 });
    },
    podbay(r) {
      const pods = []; for (let i = 0; i < 3; i++) { const p = placeWall(r, 'pod', { allowWindow: 'only', anchor: true, noCollider: false }); if (p) pods.push(p); }
      if (!pods.length) pods.push(mustPlace(r, 'pod', { anchor: true, allowWindow: true }));
      pods.forEach((p, i) => out.interact.push({ id: out.interact.length, kind: 'pod', x: p.x, z: p.z, ry: p.ry, room: r.id, active: i === 0 }));
      out.pod = out.interact.find((it) => it.kind === 'pod' && it.active);
      placeWall(r, 'console'); many(r, placeWall, 'locker', 2);
    },
  };

  // set pieces first while rooms are empty, in a stable order
  const order = L.rooms.slice().sort((a, b) => a.order - b.order);
  for (const r of order) if (R[r.type]) R[r.type](r);

  // ---- per-deck objectives and key items -------------------------------------
  const trunk = L.rooms.filter((r) => !r.leaf && r.role !== 'start');
  const pickTrunk = (pred = () => true) => { const c = trunk.filter(pred); return c.length ? rng.pick(c) : rng.pick(trunk); };
  if (deck === 0) {
    const cache = rooms('cache')[0], sec = rooms('security')[0], q0 = rooms('quarters');
    item(cache && cache.tunnelOnly ? cache : pickTrunk((r) => r.type === 'storage'), 'cell');
    item(pickTrunk((r) => r.type === 'workshop' || r.type === 'hydro'), 'cell');
    item(q0[0], 'key_red');
    item(sec, 'weapon_shotgun'); item(sec, 'ammo_shells', 8); item(sec, 'ammo_shells', 8); item(sec, 'shield');
    logTerminal(q0[1] || q0[0], 1); logTerminal(rooms('mess')[0], 2);
    interact(rooms('workshop')[0], 'fabricator', 'fabricator');
    if (cache) { item(cache, 'medkit'); item(cache, 'scrap', 12); }
  } else if (deck === 1) {
    const labs = rooms('lab'), arm = rooms('armory')[0], cache = rooms('cache')[0];
    const code = String(rng.int(1000, 9999)); out.codes.armory = code;
    logTerminal(labs[0], 3, { append: `\n\nARMORY KEYPAD, FIRST HALF: ${code.slice(0, 2)} _ _` });
    logTerminal(labs[1], 4, { append: `\n\nARMORY KEYPAD, SECOND HALF: _ _ ${code.slice(2)}` });
    item(rooms('specimen')[0], 'key_blue');
    item(arm, 'weapon_rifle'); item(arm, 'ammo_rounds', 36); item(arm, 'ammo_rounds', 36); item(arm, 'ammo_shells', 8); item(arm, 'shield');
    if (cache) { item(cache, 'medkit'); item(cache, 'scrap', 15); item(cache, 'ammo_cells', 24); item(cache, 'shield'); }
  } else if (deck === 2) {
    const cache = rooms('cache')[0];
    logTerminal(rooms('server')[0], 5); interact(rooms('workshop')[0], 'fabricator', 'fabricator');
    if (cache) { item(cache, 'weapon_railgun'); item(cache, 'ammo_slugs', 6); item(cache, 'medkit'); }
    else item(rooms('storage')[0], 'weapon_railgun');
  } else {
    const arm = rooms('storage')[0], ar = rooms('arena')[0];
    for (const k of ['ammo_cells', 'ammo_shells', 'ammo_rounds', 'ammo_slugs', 'medkit', 'medkit', 'shield', 'ammo_rounds', 'ammo_shells']) item(arm, k, 0);
    logTerminal(arm, 7);
    for (let i = 0; i < 8; i++) item(ar, ['ammo_cells', 'ammo_shells', 'ammo_rounds', 'medkit', 'ammo_slugs', 'shield', 'ammo_rounds', 'medkit'][i], 0);
  }

  // ---- generic dressing --------------------------------------------------------
  for (const r of order) {
    if (r.type === 'arena' || r.type === 'elevator' || r.type === 'podbay') continue;
    const area = r.w * r.h;
    many(r, placeWall, rng.pick(['pipes', 'locker', 'crate']), Math.round(area / 9), { tries: 6 });
    if (rng.chance(0.5)) placeFloor(r, 'debris', { tries: 4 });
    if (r.height < 6 && rng.chance(0.45)) out.animated.push({ kind: 'fan', x: (r.x + rng.range(0.8, r.w - 0.8)) * T, y: r.height, z: (r.y + rng.range(0.8, r.h - 0.8)) * T });
  }
  nav.computeClearance();

  // ---- loot ---------------------------------------------------------------------
  const lootTable = [
    { ammo_cells: 6, medkit: 3, scrap: 9, shield: 1, ammo_shells: 2 },
    { ammo_cells: 5, ammo_shells: 5, ammo_rounds: 4, medkit: 4, scrap: 11, shield: 2 },
    { ammo_cells: 4, ammo_shells: 6, ammo_rounds: 6, ammo_slugs: 3, medkit: 5, scrap: 13, shield: 2 },
    { ammo_cells: 2, ammo_shells: 2, ammo_rounds: 2, medkit: 2, scrap: 4 },
  ][deck];
  const lootRooms = L.rooms.filter((r) => r.type !== 'arena' && r.type !== 'elevator' && r.type !== 'podbay' && !(r.leaf && r.lock));
  for (const kind in lootTable) for (let i = 0; i < lootTable[kind]; i++) item(rng.pick(lootRooms), kind, 0);

  // ---- hostiles -----------------------------------------------------------------
  const cfg = L.cfg.enemies, hostRooms = L.rooms.filter((r) => r.role !== 'start' && r.type !== 'elevator' && r.type !== 'podbay' && r.type !== 'arena' && r.type !== 'security' && r.type !== 'armory');
  const adj = new Map(L.rooms.map((r) => [r.id, []]));
  for (const [a, b] of L.edges) { adj.get(a).push(b); adj.get(b).push(a); }
  const weights = hostRooms.map((r) => r.w * r.h * (0.35 + r.depthN) * (r.type === 'cache' ? 0.3 : 1));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let budget = cfg.budget, guard = 0;
  while (budget > 0 && guard++ < 400) {
    let pick = rng.next() * totalW, ri = 0;
    while (ri < weights.length - 1 && (pick -= weights[ri]) > 0) ri++;
    const r = hostRooms[ri];
    let type = rng.weighted(cfg.mix);
    if (r.depthN < 0.3 && type === 'enforcer') type = 'crawler';
    if (r.type === 'cache') type = 'crawler';
    const def = ENEMIES[type], agent = { clearance: def.clearance, crawl: type === 'crawler' };
    const pos = nav.randomIn(rng, r.bx0 + 1, r.bz0 + 1, r.bx1, r.bz1, agent);
    if (!pos) continue;
    const patrol = [{ x: pos.x, z: pos.z }];
    if (rng.chance(0.65)) {
      const nb = adj.get(r.id).map((id) => L.rooms[id]).filter((o) => !(o.leaf && o.lock) && o.role !== 'start' && !o.tunnelOnly);
      const stops = rng.shuffle(nb.slice()).slice(0, rng.int(1, 2));
      for (const o of stops) { const p = nav.randomIn(rng, o.bx0 + 1, o.bz0 + 1, o.bx1, o.bz1, agent); if (p) patrol.push(p); }
      const p2 = nav.randomIn(rng, r.bx0 + 1, r.bz0 + 1, r.bx1, r.bz1, agent); if (p2 && patrol.length === 1) patrol.push(p2);
    }
    out.enemies.push({ id: out.enemies.length, type, x: pos.x, z: pos.z, yaw: rng.range(0, 6.28), patrol, room: r.id });
    budget -= def.threat;
  }

  // ---- ambient emitters -----------------------------------------------------------
  for (const r of L.rooms) {
    if (rng.chance(0.4) && r.type !== 'arena') ctx.emitters.push({ kind: 'steam', x: (r.x + rng.range(0.3, r.w - 0.3)) * T, y: r.height - 0.3, z: (r.y + rng.range(0.3, r.h - 0.3)) * T, rate: 1 });
  }

  // ---- player start -----------------------------------------------------------------
  const s = L.start, sc = nav.nearestFree(s.cx * T, s.cy * T + (s.type === 'lobby' ? 0 : 0), { clearance: 1, crawl: false }) || [Math.floor(s.cx * T), Math.floor(s.cy * T)];
  const d0 = s.doors[0];
  out.start = { x: sc[0] + 0.5, z: sc[1] + 0.5, yaw: d0 ? Math.atan2(-((d0.x + 0.5) * T - (sc[0] + 0.5)), -((d0.y + 0.5) * T - (sc[1] + 0.5))) : 0 };
  return out;
}
