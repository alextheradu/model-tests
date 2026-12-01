// Simulation container: world + soldiers + entities + rules. Runs identically in
// the browser (single player / prediction) and under Node (multiplayer server).
import { World, F_VISION } from './world.js';
import { Soldier, stepMovement, B } from './soldier.js';
import { stepWeapon, stepMelee } from './combat.js';
import { stepGadgets, stepEntities, blastEntities, addMapCamera, exitTool } from './gadgets.js';
import { Nav } from './nav.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const NEUTRAL = { buttons: 0, fwd: 0, right: 0, yaw: 0, pitch: 0, stance: 0, lean: 0, slot: 0 };

export class Sim {
  constructor(mapBuildFn, opts = {}) {
    this.world = new World();
    this.rng = mulberry32(opts.seed ?? ((Math.random() * 1e9) | 0));
    this.time = 0; this.tick = 0;
    this.soldiers = []; this.entities = []; this.cameras = [];
    this.noises = []; this._noisesNext = [];
    this.intel = [new Map(), new Map()]; // per team: enemy id -> {x,y,z,t,conf}
    this.rules = { friendlyFire: false, infiniteAmmo: false, infiniteHealth: false, noReload: false, infiniteGadgets: false, anyBarricade: false, fastUse: false };
    this.mode = null; this.nav = null; this.localSoldier = null; this.onKill = null;
    this.map = mapBuildFn(this.world, opts.mapOpts || {});
    for (const c of this.map.cameras) addMapCamera(this, c);
    this._sid = 0;
  }

  initNav() { this.nav = new Nav(this); return this.nav; }

  addSoldier(team, opId, name, isBot) {
    const s = new Soldier(this._sid++, team, opId, name, isBot);
    this.soldiers.push(s);
    return s;
  }
  removeSoldier(s) { const i = this.soldiers.indexOf(s); if (i >= 0) this.soldiers.splice(i, 1); }
  soldierById(id) { for (const s of this.soldiers) if (s.id === id) return s; return null; }

  placeSoldier(s, sp) {
    s.x = sp.x; s.y = sp.y; s.z = sp.z; s.yaw = sp.yaw || 0; s.pitch = 0; s.cmd.yaw = s.yaw; s.cmd.pitch = 0; s.vx = s.vy = s.vz = 0; s.onGround = true;
    this.world.emit('teleport', { id: s.id });
  }

  // Sound heard by bots. radius = distance at which it is clearly audible in the open.
  noise(x, y, z, radius, source, kind) {
    this._noisesNext.push({ x, y, z, r: radius, src: source || null, team: source ? source.team : -1, kind, t: this.time });
  }

  // Shared team intel about an enemy position.
  report(team, enemy, conf = 1) {
    const m = this.intel[team]; let e = m.get(enemy.id);
    if (!e) { e = { x: 0, y: 0, z: 0, t: 0, conf: 0, id: enemy.id }; m.set(enemy.id, e); }
    e.x = enemy.x; e.y = enemy.y; e.z = enemy.z; e.t = this.time; e.conf = conf;
  }

  // --- map objects ---------------------------------------------------------
  breakGlass(g, x, y, z, dx, dy, dz) {
    if (!g || g.broken) return;
    g.broken = true; g.col.enabled = false;
    this.world.emit('glass', { gid: g.id, x, y, z, dx, dy, dz });
    this.noise(g.x, g.y, g.z, 28, null, 'glass');
    this.world.markNavDirty(g.col);
  }
  breakBarricade(sf, dx, dy, dz) {
    if (!sf.present) return;
    const c = sf.collider;
    this.world.setSurfacePresent(sf, false);
    this.world.emit('barricadeBreak', { sid: sf.id, x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2, dx, dy, dz });
    this.noise((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2, 30, null, 'breach');
  }
  toggleDoor(d, by) {
    if (d.broken) return;
    if (d.open) {
      // refuse to close on someone
      const c = d.col;
      for (const v of this.soldiers) if (v.alive && v.x + v.half > c.x0 && v.x - v.half < c.x1 && v.z + v.half > c.z0 && v.z - v.half < c.z1 && v.y < c.y1 && v.y + v.height > c.y0) return;
    }
    d.open = !d.open; d.col.enabled = !d.open;
    if (by) d.swing = (d.axis === 0 ? (by.x < d.x ? 1 : -1) : (by.z < d.z ? 1 : -1));
    this.world.emit('door', { did: d.id, open: d.open, swing: d.swing });
    this.noise(d.x, d.y, d.z, 9, by, 'door');
    this.world.markNavDirty(d.col);
  }
  damageDoor(d, dmg, dx, dz) {
    if (d.broken) return;
    d.hp -= dmg;
    if (d.hp <= 0) {
      d.broken = true; d.col.enabled = false;
      this.world.emit('doorBreak', { did: d.id, x: d.x, y: d.y, z: d.z, dx, dz });
      this.noise(d.x, d.y, d.z, 30, null, 'breach');
      this.world.markNavDirty(d.col);
    }
  }
  blastObjects(x, y, z, r, o) {
    for (const g of this.map.glass) if (!g.broken && Math.hypot(g.x - x, g.y - y, g.z - z) < r * 1.5 + 0.8) this.breakGlass(g, g.x, g.y, g.z, g.x - x, 0, g.z - z);
    for (const d of this.map.doors) if (!d.broken && !d.open && Math.hypot(d.x - x, d.y - y, d.z - z) < r + 0.3) this.damageDoor(d, 300, d.x - x, d.z - z);
    blastEntities(this, x, y, z, r, o);
  }

  // Restore every destructible / interactive object to its initial state.
  resetEnvironment() {
    const w = this.world;
    for (const sf of w.surfaces) { sf.present = sf.style === 'barricade' ? !!sf.initialPresent : true; sf.reset(false); if (sf.initialReinforced) sf.reinforce(); }
    for (const g of this.map.glass) { g.broken = false; g.col.enabled = true; }
    for (const d of this.map.doors) { d.broken = false; d.open = false; d.hp = d.maxHp; d.col.enabled = true; }
    for (const e of this.entities) { if (e.alive && !(e.type === 'cam' && e.fixed)) { e.alive = false; if (e.col) w.removeCollider(e.col); e.col = null; } }
    this.entities = this.entities.filter(e => e.alive);
    this.cameras = this.cameras.filter(c => c.alive);
    for (const c of this.map.cameras) if (!this.cameras.some(e => e.fixed && e.x === c.x && e.y === c.y && e.z === c.z)) addMapCamera(this, c);
    for (const s of this.soldiers) if (s.tool) exitTool(this, s);
    w.surfaceOps.length = 0;
    w.emit('envReset', {});
    if (this.nav) this.nav.rebuildAll();
    w.navDirty.length = 0;
  }

  // --- stepping --------------------------------------------------------------
  stepSoldier(s, dt) {
    if (!s.alive) { s.prevButtons = s.cmd.buttons; return; }
    if (s.blind > 0) s.blind -= dt;
    if (s.deaf > 0) s.deaf -= dt;
    if (s.marked > 0) s.marked -= dt;
    if (s.spawnProt > 0) s.spawnProt -= dt;
    if (s.tool) {
      const real = s.cmd;
      NEUTRAL.yaw = s.bodyYaw; NEUTRAL.pitch = s.bodyPitch; NEUTRAL.stance = s.stance; NEUTRAL.slot = s.slot; NEUTRAL.buttons = 0;
      s.cmd = NEUTRAL; const pb = s.prevButtons; s.prevButtons = 0;
      stepMovement(this, s, dt);
      s.cmd = real; s.prevButtons = pb;
      s.ads = Math.max(0, s.ads - dt * 5);
      // latch fresh button presses for the drone / camera being operated (it steps later, with the world)
      const ref = s.tool.ref; if (ref) ref.press = (ref.press | 0) | (real.buttons & ~pb);
    } else {
      // held in place (attackers during the preparation phase, everyone while picking)
      if (this.mode && this.mode.frozen && this.mode.frozen(s)) { s.cmd.fwd = 0; s.cmd.right = 0; s.cmd.buttons &= B.TOOL; }
      stepMovement(this, s, dt);
      stepMelee(this, s, dt);
      stepWeapon(this, s, dt);
    }
    stepGadgets(this, s, dt);
    s.prevButtons = s.cmd.buttons;
  }

  stepWorld(dt) {
    this.time += dt; this.world.time = this.time; this.tick++;
    stepEntities(this, dt);
    for (const d of this.map.doors) { const t = d.open ? 1 : 0; if (d.t !== t) d.t += Math.sign(t - d.t) * Math.min(Math.abs(t - d.t), dt * 3.2); }
    if (this.world.navDirty.length) { if (this.nav) this.nav.processDirty(this.world.navDirty); this.world.navDirty.length = 0; }
    if (this.mode && this.mode.step) this.mode.step(this, dt);
  }

  step(dt) {
    // noises raised last tick are what bots hear this tick
    const t = this.noises; this.noises = this._noisesNext; this._noisesNext = t; t.length = 0;
    const sol = this.soldiers;
    for (let i = 0; i < sol.length; i++) { const s = sol[i]; if (s.brain && s.alive) s.brain.update(this, s, dt); }
    for (let i = 0; i < sol.length; i++) if (!sol[i].remote) this.stepSoldier(sol[i], dt); // remote = stepped by its owner's input packets (server)
    this.stepWorld(dt);
  }

  canSee(a, b) {
    const ex = a.x, ey = a.y + a.height - 0.16, ez = a.z;
    return this.world.los(ex, ey, ez, b.x, b.y + b.height - 0.2, b.z, F_VISION) || this.world.los(ex, ey, ez, b.x, b.y + b.height * 0.5, b.z, F_VISION);
  }
}

export { B };
