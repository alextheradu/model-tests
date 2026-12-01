// Gadgets, abilities, throwables, drones, deployables and contextual interactions.
import { F_BULLET, F_SOLID, F_VISION, F_ALL, makeHit } from './world.js';
import { B, HALF, moveAxis, tryStep, probe } from './soldier.js';
import { explode, flashbang, damageSoldier } from './combat.js';

const H = makeHit();
const E = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 };
let _eid = 1;

export function jammedAt(sim, x, y, z) {
  for (const e of sim.entities) if (e.type === 'jammer' && e.alive) { const dx = e.x - x, dy = e.y - y, dz = e.z - z; if (dx * dx + dy * dy + dz * dz < e.radius * e.radius) return e; }
  return null;
}

function removeEntity(sim, e) {
  e.alive = false;
  if (e.col) { sim.world.removeCollider(e.col); e.col = null; }
  sim.world.emit('entGone', { eid: e.eid, kind: e.type });
}

function destroyEntity(sim, e, by) {
  if (!e.alive) return;
  sim.world.emit('entBreak', { eid: e.eid, kind: e.type, x: e.x, y: e.y, z: e.z });
  if (e.type === 'drone') for (const s of sim.soldiers) if (s.tool && s.tool.ref === e) exitTool(sim, s);
  if (e.type === 'cam') { const i = sim.cameras.indexOf(e); if (i >= 0) sim.cameras.splice(i, 1); for (const s of sim.soldiers) if (s.tool && s.tool.ref === e) exitTool(sim, s); }
  if (by && by.team !== e.team) by.score += 10;
  removeEntity(sim, e);
}

function addEntity(sim, e) { e.eid = _eid++; e.alive = true; sim.entities.push(e); sim.world.emit('entAdd', { eid: e.eid, ent: e }); return e; }

// ---------------------------------------------------------------- throwables
export function throwProjectile(sim, s, kind, speed, fuse) {
  s.eye(E); s.dir(D);
  const p = addEntity(sim, {
    type: 'proj', kind, owner: s, team: s.team, x: E.x + D.x * 0.35, y: E.y + D.y * 0.35 - 0.08, z: E.z + D.z * 0.35,
    vx: D.x * speed + s.vx * 0.5, vy: D.y * speed + 1.6, vz: D.z * speed + s.vz * 0.5, fuse, t: 0, stuck: false, nx: 0, ny: 1, nz: 0, bounces: 0,
  });
  s.throwT = 0.45;
  sim.world.emit('throw', { id: s.id, kind });
  return p;
}

function projExplode(sim, p) {
  const o = p.owner;
  switch (p.kind) {
    case 'frag': explode(sim, p.x, p.y + 0.1, p.z, { radius: 5.5, dmg: 150, carveR: 0.95, frameR: 0.5, owner: o, kind: 'frag' }); break;
    case 'impact': explode(sim, p.x, p.y, p.z, { radius: 2.6, dmg: 45, carveR: 0.8, frameR: 0.72, owner: o, kind: 'impact' }); break;
    case 'ram': explode(sim, p.x, p.y, p.z, { radius: 2.8, dmg: 40, carveR: 0.95, frameR: 0.9, owner: o, kind: 'ram' }); break;
    case 'satchel': explode(sim, p.x, p.y + 0.1, p.z, { radius: 5.2, dmg: 170, carveR: 1.2, frameR: 1.0, owner: o, kind: 'satchel' }); break;
    case 'stun': flashbang(sim, p.x, p.y + 0.15, p.z, o); break;
  }
  removeEntity(sim, p);
}

function stepProjectile(sim, p, dt) {
  const w = sim.world;
  p.t += dt;
  if (p.fuse > 0 && p.t >= p.fuse) { projExplode(sim, p); return; }
  if (p.stuck) return;
  const g = p.kind === 'ram' ? 5 : 15;
  p.vy -= g * dt;
  let rem = dt;
  for (let it = 0; it < 3 && rem > 1e-5; it++) {
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp < 0.05) { p.vx = p.vy = p.vz = 0; break; }
    const dx = p.vx / sp, dy = p.vy / sp, dz = p.vz / sp, dist = sp * rem;
    if (!w.raycast(p.x, p.y, p.z, dx, dy, dz, dist + 0.06, F_BULLET | F_SOLID, H)) { p.x += dx * dist; p.y += dy * dist; p.z += dz * dist; break; }
    const c = H.col;
    if (c.kind === 'glass') { sim.breakGlass(c.ref, p.x, p.y, p.z, dx, dy, dz); p.vx *= 0.7; p.vy *= 0.7; p.vz *= 0.7; continue; }
    const tt = Math.max(0, H.t - 0.05);
    p.x += dx * tt; p.y += dy * tt; p.z += dz * tt;
    rem -= tt / sp;
    if (p.kind === 'impact' || p.kind === 'ram') { projExplode(sim, p); return; }
    if (p.kind === 'cam' || p.kind === 'satchel') {
      p.stuck = true; p.nx = H.nx; p.ny = H.ny; p.nz = H.nz; p.vx = p.vy = p.vz = 0;
      w.emit('stick', { eid: p.eid, x: p.x, y: p.y, z: p.z });
      if (p.kind === 'cam') becomeCamera(sim, p);
      return;
    }
    // bounce
    const dot = p.vx * H.nx + p.vy * H.ny + p.vz * H.nz;
    p.vx = (p.vx - 2 * dot * H.nx) * 0.42; p.vy = (p.vy - 2 * dot * H.ny) * 0.42; p.vz = (p.vz - 2 * dot * H.nz) * 0.42;
    if (H.ny > 0.5) { p.vx *= 0.75; p.vz *= 0.75; if (Math.abs(p.vy) < 0.9) p.vy = 0; }
    if (Math.abs(dot) > 1.2 && p.bounces++ < 6) { w.emit('bounce', { x: p.x, y: p.y, z: p.z, kind: p.kind }); sim.noise(p.x, p.y, p.z, 10, p.owner, 'bounce'); }
  }
  // soldiers stop impact rounds
  if (p.kind === 'impact' || p.kind === 'ram') {
    for (const v of sim.soldiers) if (v.alive && v !== p.owner && Math.abs(v.x - p.x) < 0.3 && Math.abs(v.z - p.z) < 0.3 && p.y > v.y && p.y < v.y + v.height) { projExplode(sim, p); return; }
  }
  if (p.y < -20) removeEntity(sim, p);
}

// ---------------------------------------------------------------- cameras
function gadgetCollider(sim, e, half, h, mat = 'electronics', flags = F_BULLET) {
  const c = sim.world.addBox(e.x - half, e.y - (h < 0 ? -h : 0), e.z - half, e.x + half, e.y + Math.abs(h), e.z + half, mat, flags, { kind: 'gadget', ref: e });
  e.col = c; return c;
}

function becomeCamera(sim, p) {
  p.type = 'cam'; p.hp = 1;
  p.yaw = Math.atan2(-p.nx, -p.nz); p.pitch = p.ny > 0.5 ? 0.9 : p.ny < -0.5 ? -0.9 : 0;
  if (Math.abs(p.ny) > 0.5) p.yaw = p.owner.yaw;
  p.baseYaw = p.yaw; p.basePitch = p.pitch; p.deployed = true;
  p.x += p.nx * 0.06; p.y += p.ny * 0.06; p.z += p.nz * 0.06;
  const c = sim.world.addBox(p.x - 0.09, p.y - 0.09, p.z - 0.09, p.x + 0.09, p.y + 0.09, p.z + 0.09, 'electronics', F_BULLET, { kind: 'gadget', ref: p });
  p.col = c;
  p.onShot = (sm, dmg, by) => { destroyEntity(sm, p, by); return true; };
  sim.cameras.push(p);
  sim.world.emit('camDeployed', { eid: p.eid });
}

export function addMapCamera(sim, cam) {
  const e = addEntity(sim, { type: 'cam', team: 1, owner: null, x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, baseYaw: cam.yaw, basePitch: cam.pitch, fixed: true, label: cam.label, hp: 1 });
  e.col = sim.world.addBox(e.x - 0.12, e.y - 0.12, e.z - 0.12, e.x + 0.12, e.y + 0.12, e.z + 0.12, 'electronics', F_BULLET, { kind: 'gadget', ref: e });
  e.onShot = (sm, dmg, by) => { destroyEntity(sm, e, by); return true; };
  sim.cameras.push(e);
  return e;
}

// ---------------------------------------------------------------- drones
function spawnDrone(sim, s) {
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  let x = s.x + fx * 0.6, z = s.z + fz * 0.6;
  if (probe(sim.world, x, s.y + 0.05, z, 0.2, 0.13)) { x = s.x; z = s.z; }
  const d = addEntity(sim, { type: 'drone', owner: s, team: s.team, x, y: s.y + 0.3, z, vx: fx * 2, vy: 1, vz: fz * 2, yaw: s.yaw, pitch: 0, half: 0.13, height: 0.17, onGround: false, hp: 1, jammed: false, pingCd: 0, stepDist: 0 });
  d.col = sim.world.addBox(d.x - 0.14, d.y, d.z - 0.14, d.x + 0.14, d.y + 0.18, d.z + 0.14, 'electronics', F_BULLET, { kind: 'gadget', ref: d });
  d.onShot = (sm, dmg, by) => { destroyEntity(sm, d, by); return true; };
  return d;
}

// stair risers are up to about 0.23 m tall, so the drone climbs anything up to this height
const DRONE_STEP = 0.26;
// A drone driven into a closed door pushes it open (it swings away from the drone and makes the usual door noise).
const DQ = [];
function nudgeDoor(sim, d, axis, dir) {
  const r = d.half + 0.06, ax = axis === 0 ? dir * r : 0, az = axis === 2 ? dir * r : 0;
  const n = sim.world.queryBox(Math.min(d.x, d.x + ax) - d.half, d.y + 0.02, Math.min(d.z, d.z + az) - d.half, Math.max(d.x, d.x + ax) + d.half, d.y + d.height, Math.max(d.z, d.z + az) + d.half, F_SOLID, DQ);
  for (let i = 0; i < n; i++) { const c = DQ[i]; if (c.kind === 'door' && c.ref && !c.ref.open && !c.ref.broken) { sim.toggleDoor(c.ref, d); return true; } }
  return false;
}

function stepDrone(sim, d, dt) {
  const w = sim.world, o = d.owner;
  const ctl = o && o.alive && o.tool && o.tool.ref === d;
  d.jammed = !!jammedAt(sim, d.x, d.y, d.z);
  let f = 0, r = 0;
  if (ctl && !d.jammed) {
    const cmd = o.cmd; f = cmd.fwd; r = cmd.right; d.yaw = cmd.yaw; d.pitch = Math.max(-0.9, Math.min(0.9, cmd.pitch));
    // button presses are latched by Sim.stepSoldier (the operator steps before the drone, and on a
    // server several input packets can arrive between two world ticks)
    const press = d.press | 0;
    if ((press & B.JUMP) && d.onGround) { d.vy = 4.4; d.onGround = false; w.emit('droneJump', { eid: d.eid }); }
    if ((press & (B.FIRE | B.PING)) && d.pingCd <= 0) { d.pingCd = 0.6; markFrom(sim, o, d.x, d.y + 0.14, d.z, d.yaw, d.pitch); }
  }
  d.press = 0;
  if (d.pingCd > 0) d.pingCd -= dt;
  const sp = 4.4, sy = Math.sin(d.yaw), cy = Math.cos(d.yaw);
  const wx = (-sy * f + cy * r) * sp, wz = (-cy * f - sy * r) * sp;
  const acc = Math.min(1, (d.onGround ? 9 : 1.5) * dt);
  d.vx += (wx - d.vx) * acc; d.vz += (wz - d.vz) * acc;
  const ox = d.x, oz = d.z;
  if (d.vx !== 0 && moveAxis(w, d, 0, d.vx * dt)) { if (!(d.onGround && tryStep(w, d, 0, d.vx * dt, DRONE_STEP))) { if (ctl) nudgeDoor(sim, d, 0, Math.sign(d.vx)); d.vx = 0; } }
  if (d.vz !== 0 && moveAxis(w, d, 2, d.vz * dt)) { if (!(d.onGround && tryStep(w, d, 2, d.vz * dt, DRONE_STEP))) { if (ctl) nudgeDoor(sim, d, 2, Math.sign(d.vz)); d.vz = 0; } }
  d.vy -= 18 * dt;
  if (d.vy > 0) { if (moveAxis(w, d, 1, d.vy * dt)) d.vy = 0; d.onGround = false; }
  else {
    const drop = -d.vy * dt, g = w.groundBelow(d.x, d.z, d.half, d.y + 0.02, drop + 0.04 + (d.onGround ? 0.12 : 0));
    if (g > -Infinity) { d.y = g; d.vy = 0; d.onGround = true; } else { d.y -= drop; d.onGround = false; }
  }
  if (d.y < -20) { destroyEntity(sim, d); return; }
  const moved = Math.hypot(d.x - ox, d.z - oz);
  d.speed = moved / Math.max(dt, 1e-4);
  if (moved > 0) { d.stepDist += moved; if (d.stepDist > 1.2) { d.stepDist = 0; sim.noise(d.x, d.y, d.z, 5, o, 'drone'); } }
  if (d.col) w.moveCollider(d.col, d.x - 0.14, d.y, d.z - 0.14, d.x + 0.14, d.y + 0.18, d.z + 0.14);
}

// Mark enemies near the centre of a view cone.
export function markFrom(sim, s, x, y, z, yaw, pitch) {
  const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
  let any = false;
  for (const v of sim.soldiers) {
    if (!v.alive || v.team === s.team) continue;
    const tx = v.x - x, ty = v.y + v.height * 0.6 - y, tz = v.z - z, d = Math.hypot(tx, ty, tz);
    if (d > 30 || d < 0.01) continue;
    if ((tx * dx + ty * dy + tz * dz) / d < 0.93) continue;
    if (!sim.world.los(x, y, z, v.x, v.y + v.height * 0.6, v.z, F_VISION)) continue;
    v.marked = Math.max(v.marked, 3.5); any = true;
    sim.report(s.team, v, 0.5);
  }
  sim.world.emit('ping', { id: s.id, x: x + dx * 3, y: y + dy * 3, z: z + dz * 3, hit: any });
  if (any) s.score += 10;
  return any;
}

export function exitTool(sim, s) {
  if (!s.tool) return;
  s.tool = null; s.cmd.yaw = s.yaw; s.cmd.pitch = s.pitch;
  sim.world.emit('tool', { id: s.id, on: false });
}

function enterTool(sim, s, kind, ref) {
  s.tool = { kind, ref };
  s.bodyYaw = s.yaw; s.bodyPitch = s.pitch;
  sim.world.emit('tool', { id: s.id, on: true, kind, eid: ref.eid });
}

export function ownDrone(sim, s) { for (const e of sim.entities) if (e.type === 'drone' && e.alive && e.owner === s) return e; return null; }

function stepTool(sim, s) {
  if (s.pressed(B.TOOL)) {
    if (s.tool) { exitTool(sim, s); return; }
    if (s.vault || s.useT > 0) return;
    if (s.team === 0) {
      let d = ownDrone(sim, s);
      if (!d && s.drones > 0) { d = spawnDrone(sim, s); s.drones--; }
      if (d) enterTool(sim, s, 'drone', d);
    } else {
      const cams = sim.cameras.filter(c => c.alive);
      if (cams.length) enterTool(sim, s, 'cam', cams[0]);
      else sim.world.emit('notice', { id: s.id, text: 'NO CAMERAS ONLINE' });
    }
    return;
  }
  if (!s.tool) return;
  if (s.pressed(B.MELEE) || s.pressed(B.USE)) { exitTool(sim, s); return; }
  if (!s.tool.ref.alive) { exitTool(sim, s); return; }
  if (s.tool.kind === 'cam') {
    const cams = sim.cameras.filter(c => c.alive);
    const dir = (s.cmd.lean > 0 && !(s.prevLean > 0) ? 1 : 0) - (s.cmd.lean < 0 && !(s.prevLean < 0) ? 1 : 0);
    if (dir !== 0 && cams.length) {
      const i = cams.indexOf(s.tool.ref);
      const n = cams[(i + dir + cams.length) % cams.length];
      s.tool.ref = n; sim.world.emit('tool', { id: s.id, on: true, kind: 'cam', eid: n.eid, cycle: true });
    }
    const c = s.tool.ref;
    // camera pans within limits around its mounting direction
    let dy = s.cmd.yaw - c.baseYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw = c.baseYaw + Math.max(-1.2, Math.min(1.2, dy));
    c.pitch = Math.max(c.basePitch - 0.9, Math.min(c.basePitch + 0.9, s.cmd.pitch));
    if (s.pressed(B.FIRE) || s.pressed(B.PING)) markFrom(sim, s, c.x, c.y, c.z, c.yaw, c.pitch);
  }
}

// ---------------------------------------------------------------- charges
function placeCharge(sim, s, kind) {
  const w = sim.world;
  s.eye(E); s.dir(D);
  if (!w.raycast(E.x, E.y, E.z, D.x, D.y, D.z, 2.4, F_BULLET | F_SOLID, H)) { w.emit('notice', { id: s.id, text: 'NO SURFACE IN REACH' }); return null; }
  const c = H.col, sf = c.surface;
  if (!sf || !sf.present) { w.emit('notice', { id: s.id, text: 'CANNOT BREACH THIS SURFACE' }); return null; }
  if (kind === 'breach' && sf.reinforced) { w.emit('notice', { id: s.id, text: 'SURFACE IS REINFORCED' }); return null; }
  const px = E.x + D.x * H.t, py = E.y + D.y * H.t, pz = E.z + D.z * H.t;
  const e = addEntity(sim, { type: kind, owner: s, team: s.team, surface: sf, x: px + H.nx * 0.04, y: py + H.ny * 0.04, z: pz + H.nz * 0.04, nx: H.nx, ny: H.ny, nz: H.nz, u: sf.uOf(px, py, pz), v: sf.vOf(px, py, pz), fuse: kind === 'thermal' ? 3.6 : 0, t: 0, hp: 1 });
  e.col = w.addBox(e.x - 0.14, e.y - 0.14, e.z - 0.14, e.x + 0.14, e.y + 0.14, e.z + 0.14, 'electronics', F_BULLET, { kind: 'gadget', ref: e });
  e.onShot = (sm, dmg, by) => { destroyEntity(sm, e, by); return true; };
  s.throwT = 0.7;
  w.emit('place', { id: s.id, kind, eid: e.eid });
  sim.noise(px, py, pz, 8, s, 'place');
  return e;
}

function detonateCharge(sim, e) {
  const w = sim.world, sf = e.surface, o = e.owner;
  const force = e.type === 'thermal';
  const x = e.x, y = e.y, z = e.z;
  removeEntity(sim, e);
  if (sf.present && (!sf.reinforced || force)) {
    if (sf.style === 'barricade') sim.breakBarricade(sf, -e.nx, -e.ny, -e.nz);
    else if (sf.style === 'hatch') { w.destroySurface(sf); w.emit('surfaceFx', { sid: sf.id, x, y, z, nx: e.nx, ny: e.ny, nz: e.nz, amount: 4000, style: 'floor', big: true, blast: true }); }
    else if (sf.axis === 1) { const n = w.carveRect(sf, e.u - 0.75, e.v - 0.75, e.u + 0.75, e.v + 0.75, true, force, 0.35, (sim.rng() * 1e5) | 0); w.emit('surfaceFx', { sid: sf.id, x, y, z, nx: e.nx, ny: e.ny, nz: e.nz, amount: n, style: sf.style, big: true, blast: true }); }
    else {
      const base = sf.v0 + 0.03;
      const n = w.carveRect(sf, e.u - 0.68, base, e.u + 0.68, base + 2.08, true, force, 0.35, (sim.rng() * 1e5) | 0);
      w.emit('surfaceFx', { sid: sf.id, x, y: base + 1.0, z, nx: e.nx, ny: e.ny, nz: e.nz, amount: n, style: sf.style, big: true, blast: true });
    }
  }
  // blast is directed away from the placing side
  const bx = x - e.nx * 0.5, by = y - e.ny * 0.5, bz = z - e.nz * 0.5;
  explode(sim, bx, by, bz, { radius: 3.2, dmg: force ? 30 : 70, carveR: 0.25, frameR: 0, owner: o, kind: e.type });
}

// ---------------------------------------------------------------- deployables
function placeShield(sim, s) {
  const w = sim.world;
  const ax = Math.abs(Math.sin(s.yaw)) > Math.abs(Math.cos(s.yaw)) ? 0 : 2; // facing axis
  const sgn = ax === 0 ? (-Math.sin(s.yaw) > 0 ? 1 : -1) : (-Math.cos(s.yaw) > 0 ? 1 : -1);
  const cx = s.x + (ax === 0 ? sgn * 0.75 : 0), cz = s.z + (ax === 2 ? sgn * 0.75 : 0);
  const hw = 0.62, ht = 0.07;
  const x0 = cx - (ax === 0 ? ht : hw), x1 = cx + (ax === 0 ? ht : hw), z0 = cz - (ax === 2 ? ht : hw), z1 = cz + (ax === 2 ? ht : hw);
  const g = w.groundBelow(cx, cz, 0.1, s.y + 0.3, 0.8);
  if (g === -Infinity || Math.abs(g - s.y) > 0.3 || w.boxBlocked(x0 + 0.05, g + 0.06, z0 + 0.05, x1 - 0.05, g + 1.0, z1 - 0.05)) { w.emit('notice', { id: s.id, text: 'NOT ENOUGH SPACE' }); return false; }
  for (const v of sim.soldiers) if (v.alive && v !== s && v.x > x0 - 0.25 && v.x < x1 + 0.25 && v.z > z0 - 0.25 && v.z < z1 + 0.25 && Math.abs(v.y - g) < 1.5) { w.emit('notice', { id: s.id, text: 'BLOCKED' }); return false; }
  const e = addEntity(sim, { type: 'shield', owner: s, team: s.team, x: cx, y: g, z: cz, axis: ax, sgn, hp: 100 });
  e.col = w.addBox(x0, g, z0, x1, g + 1.02, z1, 'shield', F_ALL, { kind: 'gadget', ref: e });
  e.onShot = () => true;
  w.markNavDirty(e.col);
  s.throwT = 0.8; w.emit('place', { id: s.id, kind: 'shield', eid: e.eid });
  sim.noise(cx, g, cz, 10, s, 'place');
  return true;
}

function placeJammer(sim, s) {
  const w = sim.world;
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  let x = s.x + fx * 0.7, z = s.z + fz * 0.7;
  if (probe(w, x, s.y + 0.05, z, 0.3, 0.14)) { x = s.x + fx * 0.3; z = s.z + fz * 0.3; }
  const g = w.groundBelow(x, z, 0.1, s.y + 0.3, 1.0);
  if (g === -Infinity) { w.emit('notice', { id: s.id, text: 'NOT ENOUGH SPACE' }); return false; }
  const e = addEntity(sim, { type: 'jammer', owner: s, team: s.team, x, y: g, z, radius: 5, hp: 25 });
  e.col = w.addBox(x - 0.14, g, z - 0.14, x + 0.14, g + 0.3, z + 0.14, 'electronics', F_BULLET, { kind: 'gadget', ref: e });
  e.onShot = (sm, dmg, by) => { e.hp -= dmg; if (e.hp <= 0) destroyEntity(sm, e, by); return true; };
  s.throwT = 0.7; w.emit('place', { id: s.id, kind: 'jammer', eid: e.eid });
  return true;
}

// ---------------------------------------------------------------- ability + gadget buttons
function stepAbility(sim, s, dt) {
  if (s.abilityCd > 0) s.abilityCd -= dt;
  if (s.gadgetCd > 0) s.gadgetCd -= dt;
  if (s.throwT > 0) s.throwT -= dt;
  const busy = s.vault || s.useT > 0 || s.tool || s.throwT > 0 || s.meleeT > 0;
  const w = sim.world, inf = sim.rules.infiniteGadgets;
  if (s.pressed(B.ABILITY) && !busy) {
    const ab = s.op.ability;
    if (s.abilityCd > 0) { /* cooling down */ }
    else if (s.abilityUses <= 0 && !inf) w.emit('notice', { id: s.id, text: 'NO CHARGES LEFT' });
    else {
      let used = false;
      if (ab === 'scanner') {
        used = true; s.abilityCd = 12; s.throwT = 0.5;
        if (jammedAt(sim, s.x, s.y + 1, s.z)) w.emit('scan', { id: s.id, x: s.x, y: s.y + 1, z: s.z, r: 14, jammed: true });
        else {
          let found = 0;
          for (const v of sim.soldiers) {
            if (!v.alive || v.team === s.team) continue;
            if (Math.hypot(v.x - s.x, v.y - s.y, v.z - s.z) > 14) continue;
            if (jammedAt(sim, v.x, v.y + 1, v.z)) continue;
            v.marked = Math.max(v.marked, 3.2); found++; sim.report(s.team, v, 1);
          }
          w.emit('scan', { id: s.id, x: s.x, y: s.y + 1, z: s.z, r: 14, found });
          s.score += found * 10;
        }
        sim.noise(s.x, s.y + 1, s.z, 12, s, 'gadget');
      } else if (ab === 'launcher') { used = true; s.abilityCd = 1.2; throwProjectile(sim, s, 'ram', 34, 0); w.emit('launch', { id: s.id }); sim.noise(s.x, s.y + 1, s.z, 30, s, 'shot'); }
      else if (ab === 'thermal') { used = !!placeCharge(sim, s, 'thermal'); s.abilityCd = 0.6; }
      else if (ab === 'shield') { used = placeShield(sim, s); s.abilityCd = 0.6; }
      else if (ab === 'jammer') { used = placeJammer(sim, s); s.abilityCd = 0.6; }
      else if (ab === 'camera') { used = true; s.abilityCd = 0.8; throwProjectile(sim, s, 'cam', 15, 0); }
      if (used && !inf) s.abilityUses--;
    }
  }
  if (s.pressed(B.GADGET) && !busy && s.gadgetCd <= 0) {
    const g = s.op.gadget;
    // remote detonation takes priority
    if (g === 'breach' || g === 'satchel') {
      const live = sim.entities.find(e => e.alive && e.owner === s && ((g === 'breach' && e.type === 'breach') || (g === 'satchel' && e.type === 'proj' && e.kind === 'satchel' && e.stuck)));
      if (live) {
        if (jammedAt(sim, live.x, live.y, live.z)) { w.emit('notice', { id: s.id, text: 'CHARGE JAMMED' }); }
        else if (g === 'breach') detonateCharge(sim, live); else projExplode(sim, live);
        s.gadgetCd = 0.4; return;
      }
    }
    if (s.gadgetUses <= 0 && !inf) { w.emit('notice', { id: s.id, text: 'NO GADGETS LEFT' }); return; }
    let used = true;
    if (g === 'frag') throwProjectile(sim, s, 'frag', 15, 2.6);
    else if (g === 'stun') throwProjectile(sim, s, 'stun', 15, 1.5);
    else if (g === 'impact') throwProjectile(sim, s, 'impact', 17, 0);
    else if (g === 'satchel') throwProjectile(sim, s, 'satchel', 11, 0);
    else if (g === 'breach') used = !!placeCharge(sim, s, 'breach');
    if (used) { if (!inf) s.gadgetUses--; s.gadgetCd = 0.6; }
  }
}

// ---------------------------------------------------------------- interactions (hold USE)
const I = { kind: null, target: null, dur: 0, label: '' };
export function findInteraction(sim, s) {
  I.kind = null; I.target = null; I.dur = 0; I.label = '';
  if (!s.alive || s.tool || s.vault) return I;
  const w = sim.world;
  if (sim.mode && sim.mode.interaction) { const r = sim.mode.interaction(sim, s, I); if (r) return I; }
  s.eye(E); s.dir(D);
  if (w.raycast(E.x, E.y, E.z, D.x, D.y, D.z, 2.3, F_BULLET | F_SOLID, H)) {
    const c = H.col, sf = c.surface;
    if (c.kind === 'door' && !c.ref.broken) { I.kind = 'door'; I.target = c.ref; I.label = c.ref.open ? 'CLOSE DOOR' : 'OPEN DOOR'; return I; }
    if (c.kind === 'gadget' && c.ref.owner === s && (c.ref.type === 'shield' || c.ref.type === 'jammer' || c.ref.type === 'cam' || c.ref.type === 'breach')) { I.kind = 'pickup'; I.target = c.ref; I.dur = 0.8; I.label = 'RETRIEVE GADGET'; return I; }
    if (c.kind === 'panel' && c.ref) { I.kind = 'panel'; I.target = c.ref; I.label = c.ref.label || 'USE'; return I; }
    if (sf && sf.present) {
      if (sf.style === 'barricade') { if (s.team === 1 || sim.rules.anyBarricade) { I.kind = 'unbarricade'; I.target = sf; I.dur = 1.0; I.label = 'REMOVE BARRICADE'; return I; } }
      else if (sf.reinforceable && !sf.reinforced && (s.team === 1 || sim.rules.anyBarricade) && (s.reinforcements > 0 || sim.rules.infiniteGadgets) && sf.removedFraction < 0.25) { I.kind = 'reinforce'; I.target = sf; I.dur = 2.6; I.label = 'REINFORCE WALL'; return I; }
    }
  }
  // empty barricade slots near the crosshair
  if (s.team === 1 || sim.rules.anyBarricade) {
    let best = null, bd = 2.2;
    for (const sl of sim.map.slots) {
      if (sl.surface.present) continue;
      const dx = sl.x - E.x, dy = sl.y - E.y, dz = sl.z - E.z, d = Math.hypot(dx, dy, dz);
      if (d > bd || d < 0.25) continue;
      if ((dx * D.x + dy * D.y + dz * D.z) / d < 0.6) continue;
      best = sl; bd = d;
    }
    if (best) { I.kind = 'barricade'; I.target = best; I.dur = 1.5; I.label = best.kind === 'window' ? 'BARRICADE WINDOW' : 'BARRICADE DOORWAY'; return I; }
  }
  return I;
}

function completeInteraction(sim, s, kind, t) {
  const w = sim.world;
  switch (kind) {
    case 'reinforce': if (t.present && !t.reinforced) { w.reinforceSurface(t); if (!sim.rules.infiniteGadgets) s.reinforcements--; w.emit('reinforced', { sid: t.id, id: s.id }); sim.noise(s.x, s.y + 1, s.z, 16, s, 'reinforce'); s.score += 10; } break;
    case 'barricade': {
      const sf = t.surface, c = sf.collider;
      for (const v of sim.soldiers) if (v.alive && v.x + v.half > c.x0 && v.x - v.half < c.x1 && v.z + v.half > c.z0 && v.z - v.half < c.z1 && v.y < c.y1 && v.y + v.height > c.y0) { w.emit('notice', { id: s.id, text: 'DOORWAY BLOCKED' }); return; }
      w.setSurfacePresent(sf, true); w.emit('barricade', { sid: sf.id, id: s.id }); sim.noise(t.x, t.y, t.z, 12, s, 'barricade'); break;
    }
    case 'unbarricade': if (t.present) { w.setSurfacePresent(t, false); w.emit('barricadeGone', { sid: t.id }); } break;
    case 'pickup':
      if (t.alive) {
        if (t.type === 'breach') s.gadgetUses++; else s.abilityUses++;
        if (t.type === 'cam') { const i = sim.cameras.indexOf(t); if (i >= 0) sim.cameras.splice(i, 1); }
        if (t.type === 'shield') w.markNavDirty(t.col);
        removeEntity(sim, t); w.emit('pickup', { id: s.id });
      } break;
    default: if (sim.mode && sim.mode.completeInteraction) sim.mode.completeInteraction(sim, s, kind, t);
  }
}

function stepUse(sim, s, dt) {
  if (s.tool) { s.useT = 0; return; }
  if (s.useT > 0 || s.useKind) {
    // continue holding
    const it = findInteraction(sim, s);
    if (!s.held(B.USE) || it.kind !== s.useKind || it.target !== s.useTarget) { s.useT = 0; s.useKind = null; s.useTarget = null; sim.world.emit('useCancel', { id: s.id }); return; }
    s.useT += dt;
    if (s.useT >= s.useDur) { const k = s.useKind, t = s.useTarget; s.useT = 0; s.useKind = null; s.useTarget = null; completeInteraction(sim, s, k, t); sim.world.emit('useDone', { id: s.id, kind: k }); }
    return;
  }
  if (s.pressed(B.USE) && !s.vault && s.meleeT <= 0) {
    const it = findInteraction(sim, s);
    if (!it.kind) return;
    if (it.kind === 'door') { sim.toggleDoor(it.target, s); return; }
    if (it.kind === 'panel') { sim.world.emit('panel', { id: s.id, panel: it.target.id }); if (it.target.onUse) it.target.onUse(sim, s); return; }
    s.useKind = it.kind; s.useTarget = it.target; s.useDur = it.dur * (sim.rules.fastUse ? 0.35 : 1); s.useT = 1e-4;
    const wst = s.weapon; if (wst) { wst.reloading = false; wst.shellStarted = false; }
    sim.world.emit('useStart', { id: s.id, kind: it.kind, dur: s.useDur });
  }
}

export function stepGadgets(sim, s, dt) {
  stepTool(sim, s);
  stepAbility(sim, s, dt);
  stepUse(sim, s, dt);
  s.prevLean = s.cmd.lean;
}

export function stepEntities(sim, dt) {
  const es = sim.entities;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (!e.alive) continue;
    if (e.type === 'proj') stepProjectile(sim, e, dt);
    else if (e.type === 'drone') stepDrone(sim, e, dt);
    else if (e.type === 'thermal') {
      e.t += dt;
      if (jammedAt(sim, e.x, e.y, e.z)) { if (!e.jam) { e.jam = true; sim.world.emit('notice', { id: e.owner.id, text: 'THERMAL LANCE JAMMED' }); } }
      else { e.jam = false; if (e.t >= e.fuse) detonateCharge(sim, e); else if (((e.t * 4) | 0) !== (((e.t - dt) * 4) | 0)) sim.noise(e.x, e.y, e.z, 18, e.owner, 'thermal'); }
    }
  }
  // compact
  if (es.length > 64 || (sim.tick & 63) === 0) { let j = 0; for (let i = 0; i < es.length; i++) if (es[i].alive) es[j++] = es[i]; es.length = j; }
}

// Explosions destroy fragile gadgets and glass in range.
export function blastEntities(sim, x, y, z, r, o) {
  for (const e of sim.entities) {
    if (!e.alive || e.type === 'proj' && !e.stuck) continue;
    const d = Math.hypot(e.x - x, e.y - y, e.z - z);
    if (d > r + (e.type === 'shield' ? 0.4 : 0)) continue;
    if (e.type === 'shield' && (o.kind === 'stun' || d > r * 0.9)) continue;
    if (e.type === 'proj' && e.kind === 'satchel') { e.fuse = e.t + 0.05; continue; }
    if (e.type === 'shield') sim.world.markNavDirty(e.col);
    destroyEntity(sim, e, o.owner);
  }
}

export { destroyEntity, removeEntity, addEntity, damageSoldier };
