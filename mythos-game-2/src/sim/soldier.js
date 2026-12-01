// Soldier entity + kinematic movement. Players and bots are the same entity
// driven by a command struct, so everyone obeys identical physics.
import { F_SOLID, MATS } from './world.js';
import { OPERATORS, SPEED_FACTOR, ABILITIES, GADGETS } from './operators.js';
import { makeWeaponState } from './weapons.js';

export const B = {
  FIRE: 1, ADS: 2, SPRINT: 4, JUMP: 8, RELOAD: 16, MELEE: 32, USE: 64, GADGET: 128,
  ABILITY: 256, MODE: 512, TOOL: 1024, PING: 2048, WALK: 4096,
};
export const HALF = 0.2;
export const HEIGHTS = [1.8, 1.2, 0.55];
export const EYE_DROP = 0.16;
const BASE_SPEED = [3.5, 1.9, 0.85];
const GRAVITY = 20;
const STEP_UP = 0.5;
const Q = [];

export class Soldier {
  constructor(id, team, opId, name, isBot) {
    this.id = id; this.team = team; this.opId = opId; this.name = name; this.isBot = isBot;
    this.op = OPERATORS[opId];
    this.half = HALF;
    this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0;
    this.stance = 0; this.height = HEIGHTS[0]; this.lean = 0;
    this.onGround = true; this.sprinting = false; this.moving = false; this.speed = 0;
    this.hp = 100; this.alive = true; this.deathT = 0;
    this.cmd = { buttons: 0, fwd: 0, right: 0, yaw: 0, pitch: 0, stance: 0, lean: 0, slot: 0 };
    this.prevButtons = 0;
    this.weapons = []; this.slot = 0; this.slotNext = 0; this.switchT = 0;
    this.ads = 0;
    this.kickV = 0; this.kickH = 0;       // pending recoil for the controller to consume
    this.vault = null; this.stepDist = 0; this.groundMat = 'concrete';
    this.meleeT = 0; this.useT = 0; this.useTarget = null; this.useKind = null; this.useDur = 0;
    this.abilityUses = 0; this.abilityCd = 0; this.gadgetUses = 0; this.gadgetCd = 0;
    this.drones = 0; this.reinforcements = 0;
    this.tool = null;                      // active observation tool (drone / camera)
    this.blind = 0; this.deaf = 0; this.marked = 0; this.flinch = 0;
    this.kills = 0; this.deaths = 0; this.assists = 0; this.score = 0; this.shots = 0; this.hitsLanded = 0; this.dmgDealt = 0; this.headshots = 0;
    this.lastHurtBy = -1; this.lastHurtT = -9;
    this.carrying = false;                 // objective device
    this.invuln = false; this.spawnProt = 0;
    this.brain = null; this.ping = 0;
  }

  setLoadout(primary, secondary, attP, attS) {
    this.weapons = [makeWeaponState(primary, attP), makeWeaponState(secondary, attS)];
    this.slot = 0; this.slotNext = 0; this.switchT = 0;
  }

  resetForRound() {
    const op = this.op;
    this.hp = 100; this.alive = true; this.deathT = 0; this.vx = this.vy = this.vz = 0;
    this.stance = 0; this.height = HEIGHTS[0]; this.lean = 0; this.ads = 0; this.vault = null;
    this.abilityUses = ABILITIES[op.ability].uses; this.abilityCd = 0;
    this.gadgetUses = GADGETS[op.gadget].uses; this.gadgetCd = 0;
    this.drones = op.team === 0 ? 2 : 0; this.reinforcements = op.team === 1 ? 2 : 0;
    this.tool = null; this.blind = 0; this.deaf = 0; this.marked = 0; this.carrying = false;
    this.useT = 0; this.useTarget = null; this.meleeT = 0; this.switchT = 0; this.kickV = this.kickH = 0;
    this.cmd.buttons = 0; this.cmd.fwd = 0; this.cmd.right = 0; this.cmd.stance = 0; this.cmd.lean = 0; this.cmd.slot = 0;
    this.prevButtons = 0;
    for (const w of this.weapons) { w.ammo = w.stats.mag; w.reserve = w.stats.reserve; w.reloading = false; w.cool = 0; w.bloom = 0; w.shotIdx = 0; w.burstLeft = 0; }
    this.slot = 0; this.slotNext = 0;
  }

  get weapon() { return this.weapons[this.slot]; }
  eyeY() { return this.y + this.height - EYE_DROP; }
  // Eye position including lean offset.
  eye(out) {
    const l = this.lean * 0.34;
    out.x = this.x + Math.cos(this.yaw) * l; out.y = this.y + this.height - EYE_DROP - Math.abs(this.lean) * 0.05; out.z = this.z - Math.sin(this.yaw) * l;
    return out;
  }
  dir(out) {
    const cp = Math.cos(this.pitch);
    out.x = -Math.sin(this.yaw) * cp; out.y = Math.sin(this.pitch); out.z = -Math.cos(this.yaw) * cp;
    return out;
  }
  pressed(b) { return (this.cmd.buttons & b) && !(this.prevButtons & b); }
  held(b) { return (this.cmd.buttons & b) !== 0; }
}

export function probe(w, x, y, z, h, half = HALF) { return w.boxBlocked(x - half, y, z - half, x + half, y + h, z + half); }

// Move along one axis, clamping against blockers. Returns true if blocked.
export function moveAxis(w, s, axis, d) {
  if (d === 0) return false;
  const HALF = s.half;
  const h = s.height, x = s.x, y = s.y, z = s.z;
  let nx = x, ny = y, nz = z;
  if (axis === 0) nx += d; else if (axis === 2) nz += d; else ny += d;
  const bx0 = Math.min(x, nx) - HALF, bx1 = Math.max(x, nx) + HALF, by0 = Math.min(y, ny), by1 = Math.max(y, ny) + h, bz0 = Math.min(z, nz) - HALF, bz1 = Math.max(z, nz) + HALF;
  const n = w.queryBox(bx0, by0, bz0, bx1, by1, bz1, F_SOLID, Q);
  let limit = axis === 0 ? nx : axis === 2 ? nz : ny, blocked = false;
  const start = axis === 0 ? x : axis === 2 ? z : y;
  for (let i = 0; i < n; i++) {
    const c = Q[i];
    const sf = c.surface;
    if (sf && !sf.blocksBox(nx - HALF, ny, nz - HALF, nx + HALF, ny + h, nz + HALF)) continue;
    // already overlapping at start: let the soldier slide out
    if (c.x0 < x + HALF && c.x1 > x - HALF && c.y0 < y + h && c.y1 > y && c.z0 < z + HALF && c.z1 > z - HALF) {
      if (!sf || sf.blocksBox(x - HALF, y, z - HALF, x + HALF, y + h, z + HALF)) continue;
      // inside a hole of this surface and the target position hits its rim
      blocked = true; limit = start; continue;
    }
    let l;
    if (axis === 1) l = d > 0 ? c.y0 - h - 1e-3 : c.y1;
    else if (axis === 0) l = d > 0 ? c.x0 - HALF - 1e-3 : c.x1 + HALF + 1e-3;
    else l = d > 0 ? c.z0 - HALF - 1e-3 : c.z1 + HALF + 1e-3;
    if (d > 0) { if (l < start) l = start; if (l < limit) limit = l; }
    else { if (l > start) l = start; if (l > limit) limit = l; }
    blocked = true;
  }
  if (axis === 0) s.x = limit; else if (axis === 2) s.z = limit; else s.y = limit;
  return blocked;
}

export function tryStep(w, s, axis, d, maxUp = STEP_UP) {
  const HALF = s.half;
  const x = s.x + (axis === 0 ? d : 0), z = s.z + (axis === 2 ? d : 0);
  for (let k = 0; k < 3; k++) {
    const up = (k === 0 ? 0.44 : k === 1 ? 0.72 : 1) * maxUp;
    if (probe(w, s.x, s.y + up, s.z, s.height, HALF)) return false; // no headroom
    if (probe(w, x, s.y + up, z, s.height, HALF)) continue;
    const g = w.groundBelow(x, z, HALF, s.y + up + 0.01, up + 0.02);
    if (g >= s.y - 0.001) { s.x = x; s.z = z; s.y = g; return true; }
    return false;
  }
  return false;
}

export function tryVault(sim, s, yaw = s.yaw) {
  const w = sim.world;
  if (!s.onGround || s.stance === 2 || s.vault) return false;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const ahead = probe(w, s.x + fx * 0.45, s.y + 0.12, s.z + fz * 0.45, 0.6) || probe(w, s.x + fx * 0.8, s.y + 0.12, s.z + fz * 0.8, 0.6);
  if (!ahead) return false;
  for (let hh = 0.4; hh <= 1.31; hh += 0.1) {
    let clear = true;
    for (let d = 0; d <= 1.21 && clear; d += 0.3) if (probe(w, s.x + fx * d, s.y + hh, s.z + fz * d, 0.8)) clear = false;
    if (!clear) continue;
    for (const dist of [1.2, 1.5, 0.9]) {
      const lx = s.x + fx * dist, lz = s.z + fz * dist;
      if (dist > 1.21 && probe(w, lx, s.y + hh, lz, 0.8)) continue;
      const g = w.groundBelow(lx, lz, HALF, s.y + hh + 0.01, hh + 3.2);
      if (g === -Infinity) continue;
      if (probe(w, lx, g + 0.01, lz, 1.0)) continue;
      s.vault = { t: 0, dur: 0.42 + hh * 0.22 + Math.max(0, s.y - g) * 0.06, x0: s.x, y0: s.y, z0: s.z, x1: lx, y1: g, z1: lz, top: s.y + hh + 0.06 };
      s.vx = s.vz = s.vy = 0;
      sim.world.emit('vault', { id: s.id });
      sim.noise(s.x, s.y + 1, s.z, 9, s, 'vault');
      return true;
    }
  }
  return false;
}

export function stepMovement(sim, s, dt) {
  const w = sim.world, cmd = s.cmd;
  s.yaw = cmd.yaw; s.pitch = cmd.pitch;
  if (s.vault) {
    const v = s.vault; v.t += dt;
    const k = Math.min(1, v.t / v.dur), e = k * k * (3 - 2 * k);
    s.x = v.x0 + (v.x1 - v.x0) * e; s.z = v.z0 + (v.z1 - v.z0) * e;
    const up = Math.min(1, k / 0.45), dn = Math.max(0, (k - 0.55) / 0.45);
    s.y = v.y0 + (v.top - v.y0) * (1 - (1 - up) * (1 - up)) - (v.top - v.y1) * dn * dn;
    s.moving = true; s.speed = 2; s.sprinting = false; s.lean *= 0.8;
    if (k >= 1) { s.y = v.y1; s.vault = null; s.onGround = true; }
    return;
  }
  // stance
  let want = cmd.stance | 0;
  if (!s.onGround && want === 2) want = s.stance;
  if (HEIGHTS[want] > s.height + 0.01 && probe(w, s.x, s.y + 0.02, s.z, HEIGHTS[want] - 0.02)) want = s.stance === 2 && !probe(w, s.x, s.y + 0.02, s.z, HEIGHTS[1] - 0.02) ? 1 : s.stance;
  s.stance = want;
  const th = HEIGHTS[want];
  if (s.height !== th) {
    const rate = (want === 2 || s.height < 1.0) ? 2.0 : 4.2;
    s.height = s.height < th ? Math.min(th, s.height + rate * dt) : Math.max(th, s.height - rate * dt);
  }
  // input
  let f = cmd.fwd, r = cmd.right;
  const il = Math.hypot(f, r); if (il > 1) { f /= il; r /= il; }
  const w8 = s.weapon;
  const wantSprint = (cmd.buttons & B.SPRINT) && f > 0.5 && Math.abs(r) < 0.6 && s.stance === 0 && s.onGround && !(cmd.buttons & (B.ADS | B.FIRE)) && s.useT <= 0;
  s.sprinting = !!wantSprint;
  let sp = BASE_SPEED[s.stance] * SPEED_FACTOR[s.op.speed] * (w8 ? w8.stats.def.mobility : 1);
  if (s.sprinting) sp *= 1.52;
  else { sp *= 1 - 0.42 * s.ads; if (cmd.buttons & B.WALK) sp *= 0.5; if (f < -0.1) sp *= 0.85; }
  if (s.useT > 0) sp = 0;
  if (s.flinch > 0) { sp *= 0.8; s.flinch -= dt; }
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
  const wx = (-sy * f + cy * r) * sp, wz = (-cy * f - sy * r) * sp;
  const acc = Math.min(1, (s.onGround ? 13 : 2.2) * dt);
  s.vx += (wx - s.vx) * acc; s.vz += (wz - s.vz) * acc;
  // lean
  const lt = (s.sprinting || s.stance === 2) ? 0 : cmd.lean;
  s.lean += (lt - s.lean) * Math.min(1, dt * 11);
  if (Math.abs(s.lean) < 0.002) s.lean = 0;
  // jump / vault
  if (s.pressed(B.JUMP) && s.onGround && s.useT <= 0) {
    if (!tryVault(sim, s) && s.stance === 0) { s.vy = 4.5; s.onGround = false; w.emit('jump', { id: s.id }); }
    if (s.vault) return;
  }
  const wasGround = s.onGround;
  const ox = s.x, oz = s.z;
  // horizontal
  const dx = s.vx * dt, dz = s.vz * dt;
  if (dx !== 0) { const px = s.x; if (moveAxis(w, s, 0, dx)) { if (!(wasGround && tryStep(w, s, 0, s.x === px ? dx : dx - (s.x - px)))) s.vx = 0; } }
  if (dz !== 0) { const pz = s.z; if (moveAxis(w, s, 2, dz)) { if (!(wasGround && tryStep(w, s, 2, s.z === pz ? dz : dz - (s.z - pz)))) s.vz = 0; } }
  // vertical
  s.vy -= GRAVITY * dt;
  if (s.vy > 0) {
    if (moveAxis(w, s, 1, s.vy * dt)) s.vy = 0;
    s.onGround = false;
  } else {
    const drop = -s.vy * dt;
    const snap = wasGround ? 0.3 : 0;
    const g = w.groundBelow(s.x, s.z, HALF, s.y + 0.02, drop + 0.02 + snap);
    if (g > -Infinity && (s.y - drop <= g || wasGround)) {
      if (!wasGround && s.vy < -7) { w.emit('land', { id: s.id, hard: s.vy < -11 }); sim.noise(s.x, s.y, s.z, 10, s, 'land'); }
      s.y = g; s.vy = 0; s.onGround = true;
      if (w.groundCol) s.groundMat = w.groundCol.mat;
    } else { s.y -= drop; s.onGround = false; }
  }
  if (s.y < -30) { s.y = 2; s.vy = 0; } // safety net
  const mdx = s.x - ox, mdz = s.z - oz;
  const moved = Math.hypot(mdx, mdz);
  s.speed = moved / Math.max(dt, 1e-4);
  s.moving = s.speed > 0.25;
  if (s.onGround && s.moving) {
    s.stepDist += moved;
    const stride = s.sprinting ? 1.05 : s.stance === 0 ? 0.8 : 0.62;
    if (s.stepDist >= stride) {
      s.stepDist = 0;
      const quiet = (cmd.buttons & B.WALK) || s.stance === 2;
      const loud = s.sprinting ? 1 : s.stance === 1 ? 0.3 : quiet ? 0.18 : 0.6;
      const step = (MATS[s.groundMat] || MATS.concrete).step;
      w.emit('step', { id: s.id, x: s.x, y: s.y, z: s.z, mat: step, loud });
      sim.noise(s.x, s.y + 0.5, s.z, s.sprinting ? 15 : s.stance === 1 ? 4.5 : quiet ? 3 : 9, s, 'step');
    }
  }
}
