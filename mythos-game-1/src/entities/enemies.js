// Hostile robots. Each unit runs a perception-driven state machine:
//   patrol -> suspicious -> investigate -> combat -> search -> patrol
// They see (cone + light-aware range + line of sight), hear (noise events with
// per-type sensitivity), remember the player's last known position, call for
// help, open doors, and path with A* on the nav grid.

import * as THREE from 'three';
import { Kit } from '../world/geokit.js';
import { ENEMIES, TILE } from '../core/config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _eye = new THREE.Vector3();
const EYE_IDLE = 0xffb030, EYE_SUS = 0xffe060, EYE_HOSTILE = 0xff2010;

// ---- procedural robot models -------------------------------------------------
function eyeMat() { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(EYE_IDLE).multiplyScalar(2.6) }); m.userData = { noShadow: true }; return m; }

function buildCrawler(M) {
  const root = new THREE.Group(), k = new Kit();
  k.sph(0.36, 0, 0.42, 0, 'dark', { sy: 0.55, sz: 1.25, seg: 12 }); k.sph(0.3, 0, 0.5, -0.05, 'armor', { sy: 0.5, sz: 1.2, seg: 12, color: 0x8a3a2a });
  k.box(0.34, 0.1, 0.3, 0, 0.42, 0.34, 'dark'); k.cone(0.05, 0.22, 0.12, 0.34, 0.52, 'chrome', { seg: 6, rx: 1.9 }); k.cone(0.05, 0.22, -0.12, 0.34, 0.52, 'chrome', { seg: 6, rx: 1.9 });
  k.box(0.14, 0.06, 0.3, 0, 0.62, -0.1, 'armor', { color: 0x5d646d }); k.cyl(0.03, 0.2, 0.1, 0.68, -0.3, 'chrome', { seg: 5 });
  root.add(k.toGroup(M));
  const mat = eyeMat(), eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat); eye.position.set(0, 0.46, 0.47); eye.scale.set(1.5, 0.7, 0.6); root.add(eye);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) - 1, lk = new Kit();
    lk.box(0.36, 0.05, 0.06, side * 0.2, 0.12, 0, 'dark', { rz: side * -0.6 }); lk.box(0.05, 0.5, 0.05, side * 0.4, -0.02, 0, 'chrome', { rz: side * 0.22 }); lk.sph(0.05, side * 0.34, 0.22, 0, 'dark', { seg: 6 });
    const g = lk.toGroup(M); g.position.set(side * 0.24, 0.36, row * 0.28); g.userData = { side, row, base: row * 0.45 * 1 }; g.rotation.y = -side * row * 0.45; root.add(g); legs.push(g);
  }
  return { root, eyeMat: mat, legs };
}

function buildDrone(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(); root.add(body);
  k.sph(0.34, 0, 0, 0, 'armor', { seg: 14, color: 0x7d858f }); k.tor(0.36, 0.035, 0, 0, 0, 'dark', { axis: 'y', seg: 18 }); k.sph(0.2, 0, 0, 0.22, 'dark', { seg: 10 });
  for (const s of [-1, 1]) { k.box(0.16, 0.08, 0.1, s * 0.4, -0.02, 0, 'dark'); k.cyl(0.05, 0.36, s * 0.5, -0.04, 0.1, 'dark', { axis: 'z', seg: 8 }); k.cyl(0.03, 0.12, s * 0.5, -0.04, 0.32, 'chrome', { axis: 'z', seg: 6 }); }
  k.cyl(0.012, 0.3, 0.1, 0.42, -0.1, 'chrome', { seg: 4 }); k.cyl(0.1, 0.1, 0, -0.34, 0, 'dark', { seg: 10 }); k.cyl(0.07, 0.02, 0, -0.4, 0, 'glow', { seg: 10, color: 0x2a8fd0 });
  body.add(k.toGroup(M));
  const mat = eyeMat(), eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat); eye.position.set(0, 0, 0.38); eye.scale.z = 0.5; body.add(eye);
  const rk = new Kit(); rk.cyl(0.05, 0.08, 0, 0, 0, 'dark', { seg: 8 }); for (let i = 0; i < 3; i++) rk.box(0.5, 0.012, 0.07, Math.cos(i * 2.094) * 0.27, 0, Math.sin(i * 2.094) * 0.27, 'chrome', { ry: -i * 2.094 });
  const rotor = rk.toGroup(M); rotor.position.y = 0.36; body.add(rotor);
  return { root, body, eyeMat: mat, rotor };
}

function buildEnforcer(M) {
  const root = new THREE.Group(), tint = 0x6a3030;
  const torso = new THREE.Group(); torso.position.y = 1.05; root.add(torso);
  const k = new Kit();
  k.column([[-0.42, -0.26], [0.42, -0.26], [0.5, 0], [0.38, 0.3], [-0.38, 0.3], [-0.5, 0]], 0.62, 0, 0.18, 0, 'armor', { color: tint });
  k.box(0.5, 0.26, 0.4, 0, 0.06, 0, 'dark'); k.box(0.36, 0.3, 0.16, 0, 0.5, 0.3, 'armor', { color: 0x8a3a30 }); k.box(0.2, 0.1, 0.04, 0, 0.52, 0.385, 'glow', { color: 0xff7a20 });
  k.box(0.5, 0.4, 0.22, 0, 0.5, -0.32, 'dark'); k.cyl(0.06, 0.4, 0.16, 0.86, -0.34, 'chrome', { seg: 6 }); k.cyl(0.06, 0.4, -0.16, 0.86, -0.34, 'chrome', { seg: 6 });
  for (const s of [-1, 1]) k.sph(0.26, s * 0.62, 0.66, 0, 'armor', { seg: 10, sy: 0.9, color: tint });
  k.box(0.26, 0.22, 0.28, 0, 0.94, 0.04, 'dark');
  torso.add(k.toGroup(M));
  const mat = eyeMat(), visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.04), mat); visor.position.set(0, 0.96, 0.19); torso.add(visor);
  const ak = new Kit(); ak.box(0.16, 0.42, 0.18, 0, -0.2, 0, 'dark'); ak.box(0.2, 0.2, 0.5, 0, -0.44, 0.18, 'armor', { color: 0x4a4f58 });
  for (const [x, y] of [[-0.05, -0.4], [0.05, -0.4], [0, -0.49]]) ak.cyl(0.035, 0.34, x, y, 0.56, 'chrome', { axis: 'z', seg: 6 });
  ak.box(0.06, 0.06, 0.02, 0, -0.34, 0.44, 'glow', { color: 0xffb030 });
  const gun = ak.toGroup(M); gun.position.set(0.64, 0.6, 0); torso.add(gun);
  const fk = new Kit(); fk.box(0.16, 0.44, 0.18, 0, -0.2, 0, 'dark'); fk.box(0.22, 0.3, 0.24, 0, -0.52, 0.04, 'armor', { color: tint }); fk.box(0.06, 0.4, 0.5, -0.06, -0.4, 0.1, 'armor', { color: 0x4a4f58 });
  const fist = fk.toGroup(M); fist.position.set(-0.64, 0.6, 0); torso.add(fist);
  const legs = [-1, 1].map((s) => {
    const lk = new Kit(); lk.box(0.22, 0.52, 0.26, 0, -0.26, 0, 'armor', { color: 0x4a4f58 }); lk.sph(0.12, 0, -0.52, 0, 'dark', { seg: 8 }); lk.box(0.18, 0.5, 0.2, 0, -0.78, -0.02, 'dark'); lk.box(0.24, 0.1, 0.4, 0, -1.0, 0.07, 'armor', { color: tint });
    const g = lk.toGroup(M); g.position.set(s * 0.24, 1.05, 0); root.add(g); return g;
  });
  return { root, torso, eyeMat: mat, gun, fist, legs };
}
const BUILD = { crawler: buildCrawler, drone: buildDrone, enforcer: buildEnforcer };
const SPHERES = {
  crawler: [[0, 0.42, 0, 0.52, 1], [0, 0.46, 0.44, 0.2, 2]],
  drone: [[0, 0, 0, 0.5, 1], [0, 0, 0.36, 0.2, 2]],
  enforcer: [[0, 1.5, 0, 0.62, 1], [0, 0.62, 0, 0.48, 1], [0, 2.0, 0.08, 0.25, 2]],
};

// ---------------------------------------------------------------------------
export class Enemy {
  constructor(mgr, type, x, z, opts = {}) {
    this.mgr = mgr; this.game = mgr.game; this.type = type; this.def = ENEMIES[type]; this.id = opts.id ?? -1; this.uid = mgr.uid++;
    const sc = mgr.scale;
    this.maxHp = this.def.hp * sc.hp; this.hp = this.maxHp; this.dmgMul = sc.dmg;
    this.pos = new THREE.Vector3(x, this.def.fly, z); this.vel = new THREE.Vector3(); this.yaw = opts.yaw ?? rnd(0, 6.28); this.lookYaw = this.yaw;
    this.agent = { clearance: this.def.clearance, crawl: type === 'crawler' };
    this.patrol = opts.patrol && opts.patrol.length ? opts.patrol : [{ x, z }]; this.patrolI = 0; this.home = { x, z };
    this.state = 'patrol'; this.awareness = 0; this.lastKnown = new THREE.Vector3(x, 0, z); this.lastSeenT = 99; this.canSee = false; this.stateT = 0;
    this.path = null; this.pi = 0; this.repathT = rnd(0, 0.5); this.senseT = rnd(0, 0.12); this.doorT = 0; this.stuckT = 0; this.idleT = rnd(0, 3);
    this.atkT = rnd(0.5, 1.5); this.burst = 0; this.burstT = 0; this.windup = 0; this.stagger = 0; this.orbitT = 0; this.orbitSide = Math.random() < 0.5 ? 1 : -1;
    this.walk = rnd(0, 6); this.dead = false; this.flash = 0; this.seenByPlayer = 0; this.lodT = 0;
    this.model = BUILD[type](this.game.commonM); this.group = this.model.root; this.group.position.copy(this.pos); this.game.entityGroup.add(this.group);
    this.spheres = SPHERES[type].map((s) => ({ x: 0, y: 0, z: 0, r: s[3], mult: s[4], local: s }));
    this.syncSpheres();
  }
  syncSpheres() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), by = this.type === 'drone' ? this.pos.y : 0;
    for (const sp of this.spheres) { const l = sp.local; sp.x = this.pos.x + l[0] * c + l[2] * s; sp.y = by + l[1]; sp.z = this.pos.z - l[0] * s + l[2] * c; }
  }
  eyePos(out) { return out.set(this.pos.x, this.type === 'enforcer' ? 2.0 : this.type === 'drone' ? this.pos.y : 0.5, this.pos.z); }

  // ---- perception ---------------------------------------------------------------
  sense() {
    const p = this.game.player; if (p.dead || this.game.director.peaceful) return false;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    const combat = this.state === 'combat';
    const range = this.def.sight * (combat ? Math.max(0.85, p.visibility) : p.visibility);
    if (dist > range) return false;
    if (dist > 2.4 && !combat) { const a = Math.abs(angDiff(this.lookYaw, Math.atan2(dx, dz))); if (a > this.def.fov / 2) return false; }
    if (!this.game.world.nav.los(this.pos.x, this.pos.z, p.pos.x, p.pos.z)) return false;
    return this.game.world.visible(this.eyePos(_eye), p.center(_v));
  }
  setState(s) { if (this.state === s) return; this.state = s; this.stateT = 0; this.path = null; this.arrived = false; this.wait = 0; this.updateEye(); }
  updateEye() { const c = this.state === 'combat' ? EYE_HOSTILE : this.state === 'patrol' ? EYE_IDLE : EYE_SUS; this.model.eyeMat.color.set(c).multiplyScalar(this.state === 'combat' ? 3.4 : 2.4); }
  enterCombat(silent) {
    if (this.state === 'combat') return;
    this.setState('combat'); this.awareness = 1; this.atkT = Math.max(this.atkT, rnd(0.35, 0.8));
    if (!silent) { this.game.audio.play('alert', { pos: this.pos, pitch: this.type === 'enforcer' ? 0.6 : this.type === 'crawler' ? 1.3 : 1 }); this.mgr.alertNear(this); this.game.director.onSpotted(this); }
  }
  hear(pos, strength) {
    if (this.state === 'combat' || this.dead) return;
    this.lastKnown.set(pos.x, 0, pos.z); this.awareness = Math.max(this.awareness, strength);
    if (this.state !== 'investigate' || this.stateT > 1) { this.setState('investigate'); this.game.audio.play('search', { pos: this.pos, pitch: this.type === 'enforcer' ? 0.6 : 1, vol: 0.6 }); }
  }

  // ---- locomotion ------------------------------------------------------------------
  goTo(x, z) {
    if (this.mgr.pathBudget <= 0) return false; this.mgr.pathBudget--;
    this.path = this.game.world.nav.findPath(this.pos.x, this.pos.z, x, z, this.agent); this.pi = 0; this.repathT = 0;
    return !!this.path;
  }
  // returns true when the path is finished
  follow(dt, speed, faceYaw = null) {
    const nav = this.game.world.nav;
    if (!this.path || this.pi >= this.path.length) { this.brake(dt); if (faceYaw !== null) this.turn(faceYaw, dt); return true; }
    const wp = this.path[this.pi], dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.45) { this.pi++; return this.pi >= this.path.length; }
    this.steer(dx / d, dz / d, speed, dt, faceYaw);
    return false;
  }
  steer(nx, nz, speed, dt, faceYaw = null) {
    const nav = this.game.world.nav, acc = Math.min(1, dt * 7);
    this.vel.x += (nx * speed - this.vel.x) * acc; this.vel.z += (nz * speed - this.vel.z) * acc;
    const ox = this.pos.x, oz = this.pos.z;
    let x = ox + this.vel.x * dt, z = oz + this.vel.z * dt;
    if (!nav.passableAt(x, oz, this.agent)) { x = ox; this.vel.x = 0; }
    if (!nav.passableAt(x, z, this.agent)) { z = oz; this.vel.z = 0; }
    this.pos.x = x; this.pos.z = z;
    const moved = Math.hypot(x - ox, z - oz);
    this.walk += moved * (this.type === 'enforcer' ? 2.2 : 7);
    if (moved < speed * dt * 0.25) this.stuckT += dt; else this.stuckT = 0;
    this.turn(faceYaw !== null ? faceYaw : Math.atan2(nx, nz), dt);
  }
  brake(dt) { const k = Math.max(0, 1 - dt * 8); this.vel.x *= k; this.vel.z *= k; }
  turn(target, dt) { const d = angDiff(this.yaw, target), m = this.def.turn * dt; this.yaw += clamp(d, -m, m); this.lookYaw = this.yaw; }

  // ---- behaviour ----------------------------------------------------------------------
  update(dt) {
    const game = this.game, p = game.player, def = this.def;
    this.stateT += dt; this.flash = Math.max(0, this.flash - dt * 6);
    if (this.stagger > 0) { this.stagger -= dt; this.brake(dt); this.animate(dt, 0); return; }

    this.senseT -= dt;
    if (this.senseT <= 0) { this.senseT = 0.1 + Math.random() * 0.05; this.canSee = this.sense(); }
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    if (this.canSee) {
      this.lastKnown.copy(p.pos); this.lastSeenT = 0;
      const gain = dist < 4.5 ? 8 : (0.55 + 1.9 * (1 - dist / def.sight)) * (0.5 + p.visibility * 0.7);
      this.awareness = Math.min(1, this.awareness + gain * dt);
      if (this.awareness >= 1) this.enterCombat();
    } else {
      this.lastSeenT += dt;
      if (this.state !== 'combat') this.awareness = Math.max(0, this.awareness - dt * 0.14);
    }

    this.repathT += dt; let speedK = 0;
    switch (this.state) {
      case 'patrol': {
        if (this.awareness > 0.3) { this.setState('suspicious'); game.audio.play('search', { pos: this.pos, vol: 0.5 }); break; }
        if (this.patrol.length < 2) { this.idleT += dt; this.lookYaw = this.yaw + Math.sin(this.idleT * 0.6) * 0.9; this.brake(dt); if (Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > 1.5 && this.repathT > 2) { this.goTo(this.home.x, this.home.z); } if (this.path) { this.follow(dt, def.speed * 0.45); speedK = 0.45; } break; }
        if (!this.path) { if (this.repathT > 0.6) { const t = this.patrol[this.patrolI % this.patrol.length]; this.goTo(t.x, t.z); } this.brake(dt); break; }
        if (this.wait > 0) { this.wait -= dt; this.brake(dt); this.lookYaw = this.yaw + Math.sin(this.stateT * 1.3) * 0.8; if (this.wait <= 0) { this.patrolI++; this.path = null; } break; }
        if (this.follow(dt, def.speed * 0.45)) this.wait = rnd(1.5, 4); speedK = 0.45;
        break;
      }
      case 'suspicious': {
        this.brake(dt); this.turn(Math.atan2(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z), dt);
        if (this.stateT > 2.2) { if (this.awareness > 0.25) this.setState('investigate'); else this.setState('patrol'); }
        break;
      }
      case 'investigate': {
        if (!this.path && this.repathT > 0.3 && !this.arrived) { if (!this.goTo(this.lastKnown.x, this.lastKnown.z)) { if (this.stateT > 3) this.setState('patrol'); } }
        if (this.path && !this.arrived) { if (this.follow(dt, def.speed * 0.72)) { this.arrived = true; this.stateT = 0; } speedK = 0.72; }
        else if (this.arrived) { this.brake(dt); this.lookYaw = this.yaw + Math.sin(this.stateT * 1.6) * 1.2; this.yaw += dt * 0.5; if (this.stateT > 3.5) { this.arrived = false; this.setState('patrol'); } }
        if (this.stateT > 20) { this.arrived = false; this.setState('patrol'); }
        break;
      }
      case 'search': {
        if (this.stateT > 10) { this.setState('patrol'); game.audio.play('search', { pos: this.pos, vol: 0.4, pitch: 0.8 }); break; }
        if (!this.path && this.repathT > 0.8) { const t = game.world.nav.randomIn(game.rng, this.lastKnown.x - 7, this.lastKnown.z - 7, this.lastKnown.x + 7, this.lastKnown.z + 7, this.agent, 8); if (t) this.goTo(t.x, t.z); }
        if (this.path) { if (this.follow(dt, def.speed * 0.6)) this.path = null; speedK = 0.6; } else { this.brake(dt); this.lookYaw = this.yaw + Math.sin(this.stateT * 2) * 1.3; }
        break;
      }
      case 'combat': speedK = this.combat(dt, dist, dx, dz); break;
    }
    // doors open for approaching units
    this.doorT -= dt;
    if (this.doorT <= 0) {
      this.doorT = 0.15; const nav = game.world.nav;
      for (const m of [0, 1.4, 2.6]) { const cx = Math.floor(this.pos.x + Math.sin(this.yaw) * m), cz = Math.floor(this.pos.z + Math.cos(this.yaw) * m); if (nav.inside(cx, cz)) { const d = nav.door[cz * nav.w + cx]; if (d >= 0 && !nav.doors[d].locked) nav.doors[d].request(); } }
    }
    if (this.stuckT > 1.2) { this.stuckT = 0; this.path = null; this.repathT = 1; }
    this.animate(dt, speedK);
  }

  combat(dt, dist, dx, dz) {
    const game = this.game, p = game.player, def = this.def, nav = game.world.nav;
    const toPlayer = Math.atan2(dx, dz), sees = this.canSee;
    if (p.dead) { this.setState('patrol'); return 0; }
    if (this.lastSeenT > 2 && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 1.6) { this.setState('search'); this.awareness = 0.6; return 0; }
    if (this.lastSeenT > 14) { this.setState('search'); this.awareness = 0.5; return 0; }
    this.atkT -= dt;

    // melee (scuttlers always, enforcers when cornered)
    if (def.melee && (this.type === 'crawler' || dist < def.melee.range)) {
      if (this.windup > 0) {
        this.windup -= dt; this.turn(toPlayer, dt * 2);
        if (this.type === 'crawler') this.steer(Math.sin(this.yaw), Math.cos(this.yaw), def.speed * 1.5, dt, this.yaw);
        if (this.windup <= 0) {
          if (dist < def.melee.range * 1.3 && Math.abs(p.pos.y - 0) < 1.6) { p.damage(def.melee.damage * this.dmgMul, this.pos); game.audio.play('melee', { pos: this.pos }); if (this.type === 'enforcer') { p.vel.x += Math.sin(toPlayer) * 7; p.vel.z += Math.cos(toPlayer) * 7; p.vel.y = 3; game.audio.play('stomp', { pos: this.pos }); } }
          this.atkT = def.melee.cooldown;
        }
        return 1;
      }
      if (dist < def.melee.range && this.atkT <= 0 && sees) { this.windup = def.melee.windup; this.lunge = 1; return 0; }
    }
    if (this.type === 'crawler') {
      // rush: steer directly when there is a clear run, otherwise path
      if (sees && dist < 7 && nav.walkLine(nav.idx(Math.floor(this.pos.x), Math.floor(this.pos.z)), nav.idx(Math.floor(p.pos.x), Math.floor(p.pos.z)), this.agent)) {
        if (dist > def.melee.range * 0.7) { const jig = Math.sin(this.walk * 0.25 + this.uid) * 0.35; this.steer(Math.sin(toPlayer + jig), Math.cos(toPlayer + jig), def.speed, dt, toPlayer); } else { this.brake(dt); this.turn(toPlayer, dt); }
        this.path = null; return 1;
      }
      if (!this.path || this.repathT > 0.45) this.goTo(this.lastKnown.x, this.lastKnown.z);
      this.follow(dt, def.speed); return 1;
    }

    // ranged units: hold a preferred distance, strafe, fire in bursts
    const rg = def.ranged; let speedK = 0;
    if (this.burst > 0) {
      this.burstT -= dt; this.turn(toPlayer, dt * 1.6); this.brake(dt);
      if (this.burstT <= 0) { this.shoot(dist); this.burst--; this.burstT = rg.burstGap; if (this.burst === 0) this.atkT = rg.cooldown * rnd(0.8, 1.25); }
      return this.type === 'drone' ? 0.2 : 0;
    }
    if (sees && dist < rg.range) {
      if (this.atkT <= 0 && Math.abs(angDiff(this.yaw, toPlayer)) < 0.3) { this.burst = rg.burst; this.burstT = this.type === 'enforcer' ? 0.35 : 0.12; if (this.type === 'enforcer') game.audio.play('search', { pos: this.pos, pitch: 0.5, vol: 0.7 }); }
      this.orbitT -= dt;
      if (this.orbitT <= 0 || !this.path) {
        this.orbitT = rnd(1.4, 2.8); if (Math.random() < 0.3) this.orbitSide *= -1;
        const want = rg.keep + rnd(-1.5, 2.5), a = Math.atan2(-dx, -dz) + this.orbitSide * rnd(0.5, 1.0);
        const tx = p.pos.x + Math.sin(a) * want, tz = p.pos.z + Math.cos(a) * want;
        if (nav.passableAt(tx, tz, this.agent) && nav.los(tx, tz, p.pos.x, p.pos.z)) this.goTo(tx, tz); else if (dist < rg.keep - 2.5) { const bx = this.pos.x - Math.sin(toPlayer) * 4, bz = this.pos.z - Math.cos(toPlayer) * 4; if (nav.passableAt(bx, bz, this.agent)) this.goTo(bx, bz); }
      }
      if (this.path) { if (this.follow(dt, def.speed * (this.type === 'drone' ? 0.85 : 0.7), toPlayer)) this.path = null; speedK = 0.7; } else { this.brake(dt); this.turn(toPlayer, dt); }
      return speedK;
    }
    // lost sight: push to the last known position
    if (!this.path || this.repathT > 0.6) this.goTo(this.lastKnown.x, this.lastKnown.z);
    this.follow(dt, def.speed); return 1;
  }

  shoot(dist) {
    const game = this.game, p = game.player, rg = this.def.ranged;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), enf = this.type === 'enforcer';
    const side = enf ? 0.64 : (this.burst % 2 ? 0.5 : -0.5);
    _w.set(this.pos.x + s * 0.7 + c * side, enf ? 1.2 : this.pos.y - 0.04, this.pos.z + c * 0.7 - s * side);
    p.center(_v); const t = dist / rg.speed;
    _v.x += p.vel.x * t * 0.55; _v.z += p.vel.z * t * 0.55;
    _v.sub(_w).normalize(); _v.x += rnd(-1, 1) * rg.spread; _v.y += rnd(-1, 1) * rg.spread; _v.z += rnd(-1, 1) * rg.spread; _v.normalize();
    game.projectiles.spawn(_w, _v, rg.speed, rg.damage * this.dmgMul, rg.color, enf ? 0.13 : 0.1);
    game.audio.play(enf ? 'heavyLaser' : 'laser', { pos: this.pos }); game.fx.glow(_w, rg.color, 0.5, 0.08);
    this.recoil = 1;
  }

  takeDamage(dmg, hit) {
    if (this.dead) return false;
    this.hp -= dmg; this.flash = 1;
    this.game.fx.impact(hit, 'robot', hit.weak ? 0xfff0a0 : 0xffa040); this.game.audio.play(hit.weak ? 'weakHit' : 'robotHit', { pos: this.pos });
    if (this.type !== 'enforcer' || dmg > 45) { this.stagger = this.type === 'enforcer' ? 0.35 : 0.12; if (hit.dir) { this.vel.x += hit.dir.x * 2; this.vel.z += hit.dir.z * 2; } }
    if (this.hp <= 0) { this.mgr.kill(this, hit); return true; }
    this.lastKnown.copy(this.game.player.pos); this.lastSeenT = 0; this.enterCombat();
    return false;
  }

  animate(dt, speedK) {
    const m = this.model, g = this.group, t = this.game.time;
    if (this.type === 'crawler') {
      this.pos.y = 0;
      for (let i = 0; i < 6; i++) { const L = m.legs[i], ph = this.walk + (i % 2 ? Math.PI : 0) + Math.floor(i / 2) * 1.1; L.rotation.y = -L.userData.side * L.userData.row * 0.45 + Math.sin(ph) * 0.45 * L.userData.side; L.rotation.z = Math.max(0, Math.cos(ph)) * 0.35 * L.userData.side; }
      const lunge = this.windup > 0 ? 0.25 : 0;
      g.position.set(this.pos.x, Math.abs(Math.sin(this.walk * 2)) * 0.03 + lunge, this.pos.z); g.rotation.set(-lunge * 1.2, this.yaw, 0);
      if (speedK > 0.1 && Math.sin(this.walk) > 0.96) this.game.audio.play('crawlerStep', { pos: this.pos, vol: 0.5 });
    } else if (this.type === 'drone') {
      this.pos.y = this.def.fly + Math.sin(t * 2.1 + this.uid) * 0.12;
      m.rotor.rotation.y += dt * 38; this.recoil = Math.max(0, (this.recoil || 0) - dt * 6);
      const sp = Math.hypot(this.vel.x, this.vel.z) / this.def.speed;
      g.position.copy(this.pos); g.rotation.set(0, this.yaw, 0); m.body.rotation.x = sp * 0.22 - this.recoil * 0.15; m.body.rotation.z = Math.sin(t * 1.3 + this.uid) * 0.05;
    } else {
      this.pos.y = 0; const sw = Math.sin(this.walk) * 0.55 * Math.min(1, speedK * 2 + 0.0);
      m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw;
      m.torso.position.y = 1.05 + Math.abs(Math.cos(this.walk)) * 0.04; m.torso.rotation.y = Math.sin(this.walk) * 0.06; m.torso.rotation.x = this.stagger > 0 ? -0.2 : 0;
      this.recoil = Math.max(0, (this.recoil || 0) - dt * 7);
      const aim = this.state === 'combat' ? -1.35 : -0.2; m.gun.rotation.x += (aim - this.recoil * 0.25 - m.gun.rotation.x) * Math.min(1, dt * 6);
      m.fist.rotation.x = this.windup > 0 ? -2.2 : -sw * 0.6;
      g.position.set(this.pos.x, 0, this.pos.z); g.rotation.set(0, this.yaw, 0);
      const stepPhase = Math.floor(this.walk / Math.PI); if (stepPhase !== this.stepPhase && speedK > 0.1) { this.stepPhase = stepPhase; this.game.audio.play('stomp', { pos: this.pos, vol: 0.45 }); if (Math.hypot(this.pos.x - this.game.player.pos.x, this.pos.z - this.game.player.pos.z) < 7) this.game.player.shake(0.06); }
    }
    this.syncSpheres();
  }
}

// ---------------------------------------------------------------------------
export class EnemyManager {
  constructor(game) { this.game = game; this.list = []; this.extra = []; this.uid = 1; this.scale = { hp: 1, dmg: 1 }; this.pathBudget = 3; this.loopT = 0; this.wrecks = []; this.combatCount = 0; }
  reset() {
    for (const e of this.list) this.game.entityGroup.remove(e.group);
    for (const w of this.wrecks) this.game.entityGroup.remove(w);
    this.list.length = 0; this.extra.length = 0; this.wrecks.length = 0; this.game.audio.stopAllLoops(); this.combatCount = 0;
  }
  populate(spawns, deadIds, deck) {
    this.scale = { hp: 1 + deck * 0.2, dmg: 1 + deck * 0.14 };
    const dead = new Set(deadIds || []);
    for (const s of spawns) if (!dead.has(s.id)) this.spawn(s.type, s.x, s.z, s);
  }
  spawn(type, x, z, opts = {}) { const e = new Enemy(this, type, x, z, opts); this.list.push(e); return e; }
  // drop reinforcements out of the player's sight and send them hunting
  wave(counts) {
    const game = this.game, L = game.world.layout, p = game.player.pos, nav = game.world.nav, T = TILE;
    const rooms = L.rooms.filter((r) => !(r.leaf && r.lock) && !r.tunnelOnly && Math.hypot(r.cx * T - p.x, r.cy * T - p.z) > 20 && r.type !== 'elevator');
    if (!rooms.length) return 0; let n = 0;
    for (const type in counts) for (let i = 0; i < counts[type]; i++) {
      const r = rooms[Math.floor(Math.random() * rooms.length)], def = ENEMIES[type];
      const pos = nav.randomIn(game.rng, r.x * T + 1, r.y * T + 1, (r.x + r.w) * T - 1, (r.y + r.h) * T - 1, { clearance: def.clearance, crawl: false });
      if (!pos) continue; const e = this.spawn(type, pos.x, pos.z, {}); e.lastKnown.copy(p); e.awareness = 0.7; e.setState('investigate'); n++;
    }
    return n;
  }
  update(dt) {
    const game = this.game, p = game.player; this.pathBudget = 3; let combat = 0;
    for (const e of this.list) {
      const far = Math.abs(e.pos.x - p.pos.x) + Math.abs(e.pos.z - p.pos.z) > 55 && e.state !== 'combat';
      if (far) { e.lodT += dt; if (e.lodT < 0.2) continue; e.update(e.lodT); e.lodT = 0; } else e.update(dt);
      if (e.state === 'combat') combat++;
    }
    this.combatCount = combat;
    // soft separation so units do not stack
    const L = this.list;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, min = a.def.radius + b.def.radius, d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (min - d) * 0.5, nx = dx / d, nz = dz / d, nav = game.world.nav;
      if (nav.passableAt(a.pos.x - nx * push, a.pos.z - nz * push, a.agent)) { a.pos.x -= nx * push; a.pos.z -= nz * push; }
      if (nav.passableAt(b.pos.x + nx * push, b.pos.z + nz * push, b.agent)) { b.pos.x += nx * push; b.pos.z += nz * push; }
    }
    // keep bodies out of the player
    for (const e of L) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, min = e.def.radius + 0.3, d = Math.hypot(dx, dz); if (d < min && d > 0.01 && e.type !== 'drone' && game.world.nav.passableAt(e.pos.x + (dx / d) * (min - d), e.pos.z + (dz / d) * (min - d), e.agent)) { e.pos.x += (dx / d) * (min - d); e.pos.z += (dz / d) * (min - d); } }
    // positional hums for the nearest machines
    this.loopT -= dt;
    if (this.loopT <= 0) {
      this.loopT = 0.12; const near = L.filter((e) => e.type !== 'crawler').map((e) => ({ e, d: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) })).filter((o) => o.d < 24).sort((a, b) => a.d - b.d).slice(0, 5);
      const keep = new Set(near.map((o) => 'e' + o.e.uid));
      for (const k of [...game.audio.loops.keys()]) if (k[0] === 'e' && !keep.has(k)) game.audio.stopLoop(k);
      for (const o of near) game.audio.loop('e' + o.e.uid, o.e.pos, o.e.type);
    }
    for (const w of this.wrecks) if (w.userData.smoke > 0) { w.userData.smoke -= dt; if (Math.random() < dt * 6) game.fx.puff({ x: w.position.x, y: 0.4, z: w.position.z }, 1, 0.5, 0.1, 0.9, 2, 0.35); }
  }
  raycast(o, d, maxT, pierce) {
    const hits = [];
    const test = (target) => {
      let best = null;
      for (const s of target.spheres) {
        const ox = o.x - s.x, oy = o.y - s.y, oz = o.z - s.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - s.r * s.r, disc = b * b - c;
        if (disc < 0) continue; const t = -b - Math.sqrt(disc);
        if (t > 0 && t < maxT && (!best || t < best.t - (s.mult > 1 ? -0.05 : 0.05))) best = { target, t, mult: s.mult };
      }
      if (best) hits.push(best);
    };
    for (const e of this.list) if (!e.dead) test(e);
    for (const x of this.extra) if (!x.dead && x.spheres) test(x);
    hits.sort((a, b) => a.t - b.t);
    return pierce ? hits : hits.slice(0, 1);
  }
  noise(pos, radius, loud = false) {
    if (this.game.director.peaceful) return;
    for (const e of this.list) {
      if (e.state === 'combat') continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z), r = radius * e.def.hearing;
      if (d < r) e.hear(pos, loud ? 0.75 : 0.45);
    }
  }
  alertNear(src) {
    for (const e of this.list) {
      if (e === src || e.state === 'combat') continue;
      const d = Math.hypot(e.pos.x - src.pos.x, e.pos.z - src.pos.z);
      if (d < 9 || (d < 18 && this.game.world.nav.los(e.pos.x, e.pos.z, src.pos.x, src.pos.z))) { e.lastKnown.copy(src.lastKnown); e.lastSeenT = 0; e.enterCombat(true); }
    }
  }
  kill(e, hit) {
    const game = this.game; e.dead = true; this.list.splice(this.list.indexOf(e), 1); game.entityGroup.remove(e.group); game.audio.stopLoop('e' + e.uid);
    const c = e.type === 'drone' ? e.pos : _v.set(e.pos.x, e.type === 'enforcer' ? 1.3 : 0.5, e.pos.z);
    game.fx.explosion(c, e.type === 'enforcer' ? 2.6 : 1.5, 0xff9040); game.fx.debris(c, e.type === 'enforcer' ? 26 : 12, 0x9aa2ad);
    game.audio.play('robotDie', { pos: e.pos, pitch: e.type === 'enforcer' ? 0.6 : 1.1 });
    game.player.stats.kills++; if (e.id >= 0) game.run.deckState.dead.push(e.id);
    const d = Math.hypot(e.pos.x - game.player.pos.x, e.pos.z - game.player.pos.z); if (d < 9) game.player.shake(0.3 * (1 - d / 9));
    // wreck + loot
    const k = new Kit(); k.box(0.5, 0.2, 0.6, 0, 0.1, 0, 'dark', { ry: rnd(0, 3), rz: 0.2 }); k.sph(0.2, 0.25, 0.14, 0.2, 'armor', { seg: 6, color: 0x4a3028 }); k.cyl(0.04, 0.6, -0.2, 0.05, 0.1, 'chrome', { axis: 'x', ry: rnd(0, 3), seg: 5 });
    const w = k.toGroup(game.commonM, { castShadow: false }); w.position.set(e.pos.x, 0, e.pos.z); w.scale.setScalar(e.type === 'enforcer' ? 1.8 : 1); w.userData.smoke = 7; game.entityGroup.add(w); this.wrecks.push(w);
    if (this.wrecks.length > 24) game.entityGroup.remove(this.wrecks.shift());
    game.pickups.dropFrom(e);
    game.objectives.onEvent('kill', e); game.director.onKill(e);
  }
}
