// Bot AI. A bot only knows what it has seen (view cone + line of sight after a
// reaction delay), heard (noise events attenuated by walls) or been told (team
// intel from pings, cameras, scans and callouts). It drives the same command
// struct as a human player.
import { F_VISION } from './world.js';
import { B } from './soldier.js';
import { E_VAULT, E_CROUCH, gateClosed } from './nav.js';

export const DIFFICULTY = {
  beginner: { label: 'BEGINNER', react: 1.1, aimErr: 13, turn: 3.6, fov: 0.55, hear: 0.6, memory: 5, burst: 0.55, head: 0.02, gadget: 0.15, think: 0.7, push: 0.4, spread: 2.4 },
  normal: { label: 'NORMAL', react: 0.6, aimErr: 7.0, turn: 6.0, fov: 0.42, hear: 0.85, memory: 8, burst: 0.75, head: 0.08, gadget: 0.4, think: 0.45, push: 0.6, spread: 1.2 },
  advanced: { label: 'ADVANCED', react: 0.36, aimErr: 3.6, turn: 9.0, fov: 0.3, hear: 1.0, memory: 11, burst: 0.9, head: 0.18, gadget: 0.65, think: 0.3, push: 0.75, spread: 0.6 },
  expert: { label: 'EXPERT', react: 0.22, aimErr: 1.9, turn: 13.0, fov: 0.2, hear: 1.15, memory: 14, burst: 1.0, head: 0.3, gadget: 0.85, think: 0.2, push: 0.9, spread: 0.25 },
};

// Bots that fight alongside a human are a notch sharper than the selected difficulty,
// so the player's squad pulls its weight instead of being carried.
export const ALLY = {};
for (const k in DIFFICULTY) { const d = DIFFICULTY[k]; ALLY[k] = { ...d, react: d.react * 0.9, aimErr: d.aimErr * 0.88, turn: d.turn * 1.1, hear: Math.max(d.hear, 0.95), memory: d.memory + 3, burst: Math.min(1, d.burst + 0.05), head: d.head + 0.02, gadget: Math.min(1, d.gadget + 0.2), think: d.think * 0.8, spread: d.spread * 0.9 }; }

const E = { x: 0, y: 0, z: 0 };
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function yawTo(dx, dz) { return Math.atan2(-dx, -dz); }

export class Brain {
  constructor(sim, s, diff = 'normal') {
    this.s = s; this.sim = sim; this.ally = false; this.setDifficulty(diff);
    this.seed = (s.id * 7919 + 13) | 0;
    this.reset();
  }
  setDifficulty(d) { this.diffKey = DIFFICULTY[d] ? d : 'normal'; this.d = (this.ally ? ALLY : DIFFICULTY)[this.diffKey]; }
  // is there a human on this bot's team? (re-checked every round and whenever the brain is reset)
  refreshAlly() { const s = this.s, sim = this.sim; this.ally = !!(sim && sim.soldiers.some(v => v !== s && !v.isBot && v.team === s.team)); this.d = (this.ally ? ALLY : DIFFICULTY)[this.diffKey]; }

  reset() {
    const s = this.s;
    this.refreshAlly(); this.leader = null; this.escT = 0; this.escMoving = false; this.calloutT = 0;
    this.target = null; this.seen = new Map(); this.lkp = null; this.lastSeenT = -99; this.acqT = 0;
    this.heard = null; this.alert = 0;
    this.goal = null; this.path = null; this.pi = 0; this.repathT = 0; this.navVer = -1; this.destNode = -1;
    this.aimYaw = s.yaw; this.aimPitch = 0; this.lookYaw = s.yaw; this.lookPitch = 0;
    this.percT = (s.id % 5) * 0.03; this.thinkT = 0.2 + (s.id % 7) * 0.05;
    this.stuckT = 0; this.lastX = s.x; this.lastZ = s.z; this.jitterT = 0; this.jitterDir = 1;
    this.burstN = 0; this.burstPause = 0; this.fire = false; this.aimSpread = this.d.spread;
    this.tasks = []; this.task = null; this.role = 'entry'; this.hold = null; this.gateT = 0; this.useHold = false;
    this.stance = 0; this.lean = 0; this.btn = 0; this.tapUse = 0; this.tapJump = 0; this.tapMelee = 0; this.tapAbility = 0; this.tapGadget = 0; this.tapReload = 0;
    this.nadeT = 4 + (s.id % 5); this.scanT = 0; this.patrolT = 0; this.coverT = 0; this.errPhase = (s.id * 1.7) % 6.28; this.peekT = 0; this.waitT = 0;
    this.planted = false; this.stackDone = false; this.stackT = 0; this.chargePlaced = 0; this.strafeT = 0; this.strafeDir = 1; this.squad = 0; this.wantSlot = 0;
  }

  onDamaged(sim, attacker, x, y, z) {
    this.alert = Math.max(this.alert, 6);
    if (attacker && attacker.team !== this.s.team && attacker.alive) {
      // being shot tells you roughly where from
      if (!this.target) { this.heard = { x: attacker.x, y: attacker.y, z: attacker.z, t: sim.time, kind: 'hit', pri: 3 }; this.seen.set(attacker.id, (this.seen.get(attacker.id) || 0) + this.d.react * 0.6); }
    }
  }

  // ------------------------------------------------------------ perception
  perceive(sim, s) {
    const d = this.d, now = sim.time;
    s.eye(E);
    const blind = s.blind > 0.4;
    const fx = -Math.sin(this.aimYaw) * Math.cos(this.aimPitch), fy = Math.sin(this.aimPitch), fz = -Math.cos(this.aimYaw) * Math.cos(this.aimPitch);
    const fovCos = this.alert > 0 ? d.fov - 0.25 : d.fov;
    let best = null, bd = Infinity;
    for (const v of sim.soldiers) {
      if (v.team === s.team || !v.alive) { if (!v.alive) this.seen.delete(v.id); continue; }
      const dx = v.x - E.x, dy = v.y + v.height * 0.6 - E.y, dz = v.z - E.z, dist = Math.hypot(dx, dy, dz);
      let vis = false;
      if (!blind && dist < 75) {
        const dot = (dx * fx + dy * fy + dz * fz) / (dist || 1);
        if (dot > fovCos || dist < 2.2) vis = sim.canSee(s, v);
      }
      let acc = this.seen.get(v.id) || 0;
      if (vis) {
        // closer / already alerted / target moving in the open = noticed faster
        const rate = (dist < 6 ? 2.2 : dist < 15 ? 1.4 : dist > 32 ? 0.35 : dist > 20 ? 0.6 : 1) * (this.alert > 0 ? 1.4 : 1) * (v.stance === 2 ? 0.6 : 1) * (v.spawnProt > 0 ? 0 : 1);
        acc = Math.min(d.react + 1.5, acc + 0.12 * rate);
        if (acc >= d.react) {
          sim.report(s.team, v, 1);
          if (dist < bd || v === this.target) { if (v === this.target) { best = v; bd = -1; } else if (bd >= 0) { best = v; bd = dist; } }
        }
      } else acc = Math.max(0, acc - 0.05);
      this.seen.set(v.id, acc);
    }
    if (best) {
      if (this.target !== best) {
        this.acqT = now; this.burstN = 0;
        // call the contact out for human team mates (a ping at the enemy's position)
        if (this.ally && now > this.calloutT) { this.calloutT = now + 5; sim.world.emit('ping', { id: s.id, x: best.x, y: best.y + best.height * 0.7, z: best.z, hit: false, callout: true }); }
      }
      this.target = best; this.lastSeenT = now; this.alert = Math.max(this.alert, 8);
      this.lkp = this.lkp || { x: 0, y: 0, z: 0, t: 0 }; this.lkp.x = best.x; this.lkp.y = best.y; this.lkp.z = best.z; this.lkp.t = now; this.lkp.id = best.id;
    } else if (this.target) {
      if (!this.target.alive) { this.target = null; this.lkp = null; }
      else if (now - this.lastSeenT > 0.35) this.target = null; // lost sight, keep lkp
    }
    if (this.lkp && now - this.lkp.t > d.memory) this.lkp = null;
    // drones / gadgets are fair game for defenders
    this.droneTarget = null;
    if (!this.target && s.team === 1 && !blind) {
      for (const e of sim.entities) {
        if (!e.alive || e.type !== 'drone') continue;
        const dx = e.x - E.x, dy = e.y - E.y, dz = e.z - E.z, dist = Math.hypot(dx, dy, dz);
        if (dist > 14 || (dx * fx + dy * fy + dz * fz) / dist < d.fov) continue;
        if (sim.world.los(E.x, E.y, E.z, e.x, e.y + 0.1, e.z, F_VISION)) { this.droneTarget = e; break; }
      }
    }
    // hearing
    const noises = sim.noises;
    for (let i = 0; i < noises.length; i++) {
      const n = noises[i];
      if (n.team === s.team || n.src === s) continue;
      const dx = n.x - E.x, dy = n.y - E.y, dz = n.z - E.z, dist = Math.hypot(dx, dy * 1.6, dz);
      let r = n.r * d.hear * (s.deaf > 0 ? 0.25 : 1);
      if (dist > r) continue;
      if (dist > r * 0.55 && !sim.world.los(E.x, E.y, E.z, n.x, n.y, n.z, F_VISION)) continue; // walls muffle
      const pri = n.kind === 'shot' || n.kind === 'explosion' || n.kind === 'breach' || n.kind === 'spike' ? 2 : n.kind === 'glass' || n.kind === 'melee' || n.kind === 'thermal' ? 1.5 : 1;
      if (!this.heard || pri >= this.heard.pri || now - this.heard.t > 2) {
        const err = Math.min(3, dist * 0.12) * (1.4 - d.hear * 0.5);
        this.heard = { x: n.x + (sim.rng() - 0.5) * err, y: n.y, z: n.z + (sim.rng() - 0.5) * err, t: now, kind: n.kind, pri };
        this.alert = Math.max(this.alert, pri >= 2 ? 6 : 3);
      }
    }
    if (this.heard && now - this.heard.t > 7) this.heard = null;
  }

  // Best known enemy position from team intel (pings, cameras, callouts).
  intelNear(sim, s, maxAge = 6) {
    let best = null, bd = Infinity;
    for (const e of sim.intel[s.team].values()) {
      if (sim.time - e.t > maxAge) continue;
      const v = sim.soldierById(e.id); if (!v || !v.alive) continue;
      const dd = Math.hypot(e.x - s.x, e.z - s.z) + Math.abs(e.y - s.y) * 3;
      if (dd < bd) { bd = dd; best = e; }
    }
    return best;
  }

  // ------------------------------------------------------------ navigation
  goTo(sim, s, x, y, z, opts) {
    const nav = sim.nav; if (!nav) return false;
    const a = nav.nearest(s.x, s.y, s.z), b = nav.nearest(x, y, z, 4);
    if (a < 0 || b < 0) return false;
    if (b === this.destNode && this.path && this.navVer === nav.version && this.pi < this.path.length) return true;
    const p = nav.path(a, b, { jitter: opts && opts.jitter !== undefined ? opts.jitter : 0.25, seed: this.seed + this.squad * 977, noDrop: opts && opts.noDrop });
    this.destNode = b; this.navVer = nav.version;
    if (!p) { this.path = null; return false; }
    this.path = p; this.pi = 0; this.gateT = 0;
    return true;
  }
  stop() { this.path = null; this.destNode = -1; }

  pathRemaining(sim) { if (!this.path) return 0; let d = 0; const nav = sim.nav; for (let i = this.pi; i < this.path.length; i++) d += nav.EC[this.path[i]]; return d; }

  // Steer along the current path. Returns true while still travelling.
  follow(sim, s, dt, cmd) {
    const nav = sim.nav;
    if (!this.path || this.pi >= this.path.length) return false;
    if (this.navVer !== nav.version) { // the world changed (breach, barricade...): replan from here
      const dn = this.destNode; this.destNode = -1;
      if (!this.goTo(sim, s, nav.X[dn], nav.Y[dn], nav.Z[dn])) return false;
      if (!this.path || !this.path.length) return false;
    }
    const ei = this.path[this.pi], from = ei >> 3, to = nav.NB[ei];
    if (to < 0) { this.destNode = -1; this.path = null; return false; }
    const tx = nav.X[to], tz = nav.Z[to], ty = nav.Y[to];
    const dx = tx - s.x, dz = tz - s.z, dist = Math.hypot(dx, dz);
    const type = nav.ET[ei];
    const gate = nav.gates.get(ei);
    this.moveYaw = yawTo(dx, dz);
    if (gate && gateClosed(gate)) {
      const gx = (gate.x0 + gate.x1) / 2, gz = (gate.z0 + gate.z1) / 2, gy = Math.min(gate.y1 - 0.3, Math.max(gate.y0 + 0.3, s.y + 1.2));
      const gd = Math.hypot(gx - s.x, gz - s.z);
      if (gd < 1.75) {
        // deal with it: open doors, break glass and barricades
        this.gateLook = { x: gx, y: gy, z: gz };
        this.gateT += dt;
        const aimed = Math.abs(angDiff(this.aimYaw, yawTo(gx - s.x, gz - s.z))) < 0.3;
        if (gate.kind === 'door') { if (aimed && this.gateT > 0.25) { this.tapUse = 1; this.gateT = -0.5; } }
        else if (aimed && this.gateT > 0.3) {
          if (gate.surface && s.team === 1) { this.useHold = true; }           // defenders take their own barricade down quietly
          else if (gate.surface && s.op.gadget === 'breach' && s.gadgetUses > 0 && this.chargePlaced === 0 && this.d.gadget > 0.3) { this.tapGadget = 1; this.chargePlaced = sim.time; this.gateT = -0.4; }
          else { this.tapMelee = 1; this.gateT = -0.35; }
        }
        if (this.chargePlaced && sim.time - this.chargePlaced > 0.9) { // step back, then blow it
          cmd.fwd = -1; if (sim.time - this.chargePlaced > 1.7) { this.tapGadget = 1; this.chargePlaced = 0; }
          return true;
        }
        if (gd < 1.0) return true; // wait in front of it
      } else this.gateT = 0;
    } else { this.gateLook = null; this.chargePlaced = 0; }
    if (type === E_VAULT) {
      const fx = nav.X[from], fz = nav.Z[from];
      const fd = Math.hypot(fx - s.x, fz - s.z);
      if (s.vault) return true;
      if (Math.hypot(tx - s.x, tz - s.z) < 0.45 && Math.abs(s.y - ty) < 0.5) { this.pi++; return true; }
      if (fd > 0.3 && Math.abs(s.y - nav.Y[from]) < 0.6) { this.moveYaw = yawTo(fx - s.x, fz - s.z); cmd.fwd = 0.7; this.vaultYaw = undefined; return true; }
      const vy = yawTo(tx - fx, tz - fz); this.vaultYaw = vy;
      if (Math.abs(angDiff(this.aimYaw, vy)) < 0.12) { this.tapJump = 1; cmd.fwd = 1; }
      return true;
    }
    this.vaultYaw = undefined;
    if (type === E_CROUCH || nav.CR[to]) this.stance = Math.max(this.stance, 1);
    const reach = this.pi === this.path.length - 1 ? 0.22 : 0.38;
    if (dist < reach && Math.abs(s.y - ty) < 0.9) { this.pi++; if (this.pi >= this.path.length) return false; return true; }
    // overshoot / fell off the path: replan
    if (dist > 2.6 || Math.abs(s.y - ty) > 2.2) { this.destNode = -1; this.path = null; return false; }
    cmd.fwd = 1;
    return true;
  }

  // ------------------------------------------------------------ decisions
  think(sim, s) {
    const m = sim.mode, now = sim.time;
    if (!m || !m.site) { this.thinkIdle(sim, s); return; }
    const site = m.site, sp = m.spike, phase = m.phase;
    if (phase !== 'prep' && phase !== 'action') { this.goal = { type: 'idle' }; return; }
    if (s.team === 1) {
      // ---- defenders
      if (sp.planted) {
        // everyone converges; the closest free defender disables
        let closest = null, cd = Infinity;
        for (const v of sim.soldiers) if (v.team === 1 && v.alive) { const dd = Math.hypot(v.x - sp.x, v.z - sp.z) + Math.abs(v.y - sp.y) * 4; if (dd < cd) { cd = dd; closest = v; } }
        this.goal = { type: closest === s ? 'defuse' : 'retake', x: sp.x, y: sp.y, z: sp.z };
        return;
      }
      if (this.task) return;
      if (this.tasks.length) { this.task = this.tasks.shift(); this.task.t = 0; this.goal = { type: 'task' }; return; }
      if (phase === 'prep' || this.role === 'anchor') { this.goal = { type: 'hold' }; return; }
      // roamers: investigate noises / intel, otherwise patrol around the objective
      const it = this.intelNear(sim, s, 5);
      if (this.heard && now - this.heard.t < 5 && this.heard.pri >= 1) { this.goal = { type: 'investigate', x: this.heard.x, y: this.heard.y, z: this.heard.z }; return; }
      if (it && Math.hypot(it.x - site.x, it.z - site.z) < 16) { this.goal = { type: 'investigate', x: it.x, y: it.y, z: it.z }; return; }
      if (!this.goal || this.goal.type !== 'patrol' || now > this.patrolT) {
        const rooms = sim.map.rooms.filter(r => !r.ext && Math.abs(r.level - site.level) <= 1 && Math.hypot(r.cx - site.x, r.cz - site.z) < 17);
        const r = rooms[(sim.rng() * rooms.length) | 0] || site.room;
        const n = sim.nav.randomIn(r.x0 + 0.6, r.z0 + 0.6, r.x1 - 0.6, r.z1 - 0.6, r.y, sim.rng);
        if (n >= 0) { this.goal = { type: 'patrol', x: sim.nav.X[n], y: sim.nav.Y[n], z: sim.nav.Z[n] }; this.patrolT = now + 9 + sim.rng() * 8; }
      }
      return;
    }
    // ---- attackers
    if (phase === 'prep') { this.goal = { type: 'idle' }; return; }
    if (sp.planted) { this.goal = { type: 'guard', x: sp.x, y: sp.y, z: sp.z }; return; }
    const inSite = m.inSite(s.x, s.y, s.z);
    // wingmen move with their human leader until the clock forces the issue
    const L = this.leader;
    if (L && L.alive && !L.isBot && !inSite && (m.cfg.respawn || m.timer > 70)) { this.goal = { type: 'escort', leader: L }; return; }
    if (!m.cfg.respawn && m.cfg.roundTime - m.timer < 2 + this.squad * 5 + (s.id % 3)) { this.goal = { type: 'idle' }; return; }
    if (inSite) {
      // plant when the room looks clear (or time is short), otherwise cover
      let planter = null; for (const v of sim.soldiers) if (v.team === 0 && v.alive && v.useKind === 'plant') planter = v;
      const hostile = this.target || (this.lkp && now - this.lkp.t < 2.5);
      if (!planter && !hostile) { this.goal = { type: 'plant' }; return; }
      if (planter && planter !== s) { this.goal = { type: 'cover' }; return; }
      if (planter === s) { this.goal = { type: 'plant' }; return; }
    }
    this.goal = { type: 'assault', x: site.x, y: site.y, z: site.z };
  }

  thinkIdle(sim, s) {
    // free-roam behaviour for training / quick skirmish without an objective
    const now = sim.time;
    if (this.holdStill) { this.goal = { type: 'idle' }; return; }
    if (this.hunt && this.hunt.alive) { this.goal = { type: 'investigate', x: this.hunt.x, y: this.hunt.y, z: this.hunt.z }; return; }
    const it = this.intelNear(sim, s, 8);
    if (this.heard && now - this.heard.t < 6) { this.goal = { type: 'investigate', x: this.heard.x, y: this.heard.y, z: this.heard.z }; return; }
    if (it) { this.goal = { type: 'investigate', x: it.x, y: it.y, z: it.z }; return; }
    if (!this.goal || this.goal.type !== 'patrol' || now > this.patrolT) {
      const rooms = sim.map.rooms;
      const r = this.area || rooms[(sim.rng() * rooms.length) | 0];
      if (!r || !sim.nav) return;
      const n = sim.nav.randomIn(r.x0 + 0.6, r.z0 + 0.6, r.x1 - 0.6, r.z1 - 0.6, r.y, sim.rng);
      if (n >= 0) { this.goal = { type: 'patrol', x: sim.nav.X[n], y: sim.nav.Y[n], z: sim.nav.Z[n] }; this.patrolT = now + 10 + sim.rng() * 10; }
    }
  }

  // ------------------------------------------------------------ per-tick
  update(sim, s, dt) {
    const cmd = s.cmd, d = this.d, now = sim.time, m = sim.mode;
    cmd.fwd = 0; cmd.right = 0; this.btn = 0; this.stance = 0; this.lean = 0; this.useHold = false; this.gateLook = null;
    if (this.alert > 0) this.alert -= dt;
    this.percT -= dt; if (this.percT <= 0) { this.percT = 0.12; this.perceive(sim, s); }
    this.thinkT -= dt; if (this.thinkT <= 0) { this.thinkT = d.think; this.think(sim, s); }
    const g = this.goal || { type: 'idle' };
    let lookX = null, lookY = 0, lookZ = 0, careful = false, hurry = false;
    // soldiers cannot be hurt during the preparation phase, so bots hold fire on them (drones are still fair game)
    const tgt = m && m.phase === 'prep' ? null : this.target;
    const engaging = !!tgt;

    // ---- movement by goal
    let moving = false;
    if (g.type === 'task' && this.task) moving = this.doTask(sim, s, dt, cmd);
    else if (g.type === 'hold' && this.hold) {
      const h = this.hold, dd = Math.hypot(h.x - s.x, h.z - s.z);
      if (dd > 0.6) { this.goTo(sim, s, h.x, h.y, h.z, { noDrop: true }); moving = this.follow(sim, s, dt, cmd); }
      else {
        this.stop(); this.stance = h.crouch ? 1 : 0;
        // watch the hold angle, glance toward noises
        if (this.heard && now - this.heard.t < 3.5) { lookX = this.heard.x; lookY = this.heard.y + 1; lookZ = this.heard.z; }
        else { lookX = s.x - Math.sin(h.yaw) * 5; lookY = s.y + 1.4; lookZ = s.z - Math.cos(h.yaw) * 5; }
        if (!this.deployed && m && (m.phase === 'prep' || m.phase === 'action')) this.deployGadget(sim, s);
      }
    } else if (g.type === 'assault' || g.type === 'investigate' || g.type === 'patrol' || g.type === 'retake' || g.type === 'guard' || g.type === 'defuse') {
      let stopDist = g.type === 'guard' ? 4.5 : g.type === 'investigate' ? 2.5 : g.type === 'defuse' ? 1.3 : g.type === 'retake' ? 5 : 0.8;
      const dd = Math.hypot(g.x - s.x, g.z - s.z) + Math.abs(g.y - s.y) * 2;
      if (g.type === 'defuse' && dd < 1.6) {
        this.stop(); lookX = g.x; lookY = g.y + 0.3; lookZ = g.z;
        if (!engaging || s.useKind === 'defuse') this.useHold = true;
      } else if (dd > stopDist) {
        if (!engaging || g.type === 'defuse' || (g.type === 'assault' && this.pushing(sim, s))) {
          this.goTo(sim, s, g.x, g.y, g.z);
          if (g.type === 'assault' && this.stackUp(sim, s, dt)) { this.stance = 1; this.alert = Math.max(this.alert, 2); }
          else moving = this.follow(sim, s, dt, cmd);
        }
      } else {
        this.stop();
        if (g.type === 'investigate') { this.heard = null; this.goal = null; this.thinkT = 0; }
        if (g.type === 'patrol') { if (now > this.patrolT - 4) this.patrolT = now; }
        if (g.type === 'guard' || g.type === 'retake') { lookX = g.x; lookY = g.y + 1; lookZ = g.z; this.stance = 1; }
      }
      const rem = this.pathRemaining(sim);
      careful = this.alert > 0 || (g.type === 'assault' && rem < 14) || g.type === 'investigate' || g.type === 'retake';
      hurry = (g.type === 'assault' && rem > 34 && this.alert <= 0) || g.type === 'defuse' || (g.type === 'retake' && rem > 12) || (m && m.phase === 'action' && m.timer < 40 && g.type === 'assault');
    } else if (g.type === 'escort') {
      // stay within a few metres of the leader, cover a different angle than they do
      const L = g.leader, dd = Math.hypot(L.x - s.x, L.z - s.z) + Math.abs(L.y - s.y) * 2;
      if (!L.alive) { this.goal = null; this.thinkT = 0; }
      else if (dd > (this.escMoving ? 2.8 : 4.6)) {
        this.escMoving = true;
        if (!engaging || dd > 16) {
          this.escT -= dt;
          if (this.escT <= 0 || !this.path) { this.escT = 0.4; this.goTo(sim, s, L.x, L.y, L.z, { jitter: 0.1 }); }
          moving = this.follow(sim, s, dt, cmd);
        }
        hurry = dd > 9 && this.alert <= 0; careful = !hurry && (this.alert > 0 || L.stance > 0);
      } else {
        this.escMoving = false; this.stop();
        this.stance = L.stance > 0 || this.alert > 0 ? 1 : 0;
        if (this.heard && now - this.heard.t < 3.5) { lookX = this.heard.x; lookY = this.heard.y + 1; lookZ = this.heard.z; }
        else { const yw = L.yaw + (s.id % 2 ? 1 : -1) * (this.squadIdx ? 2.4 : 0.9); lookX = s.x - Math.sin(yw) * 6; lookY = s.y + 1.4; lookZ = s.z - Math.cos(yw) * 6; }
      }
    } else if (g.type === 'plant') {
      this.stop(); this.stance = 1;
      if (!engaging) this.useHold = true;
      lookX = s.x - Math.sin(this.aimYaw) * 3; lookY = s.y + 0.6; lookZ = s.z - Math.cos(this.aimYaw) * 3;
    } else if (g.type === 'cover') {
      this.stop(); this.stance = 1;
      if (this.heard && now - this.heard.t < 3) { lookX = this.heard.x; lookY = this.heard.y + 1; lookZ = this.heard.z; }
    }

    // ---- attackers: situational gadgets
    if (s.team === 0 && m && m.phase === 'action' && !engaging) this.attackerGadgets(sim, s, g);

    // ---- look direction
    if (engaging) {
      // aim at the target with a wandering error that shrinks as the bot settles
      const settle = Math.min(1, (now - this.acqT) / (0.5 + d.react));
      const dist = Math.hypot(tgt.x - s.x, tgt.z - s.z);
      const moveErr = (s.speed > 1 ? 1.5 : 1) * (tgt.speed > 2.5 ? 1.35 : 1);
      const err = d.aimErr * (1.6 - settle * 0.8) * moveErr * (s.blind > 0 ? 3 : 1) * Math.PI / 180;
      const ph = now * 2.3 + this.errPhase;
      const ex = (Math.sin(ph) * 0.6 + Math.sin(ph * 2.7 + 1.3) * 0.4) * err, ey = (Math.cos(ph * 1.3) * 0.6 + Math.sin(ph * 3.1) * 0.4) * err * 0.7;
      const head = ((tgt.id * 31 + s.id * 17) % 100) / 100 < d.head;
      s.eye(E);
      const ax = tgt.x + tgt.vx * 0.05, az = tgt.z + tgt.vz * 0.05, ay = tgt.y + (head ? tgt.height - 0.14 : tgt.height * 0.66);
      const dx = ax - E.x, dy = ay - E.y, dz = az - E.z, hd = Math.hypot(dx, dz);
      this.lookYaw = yawTo(dx, dz) + ex; this.lookPitch = Math.atan2(dy, hd) + ey;
      // fire control
      const off = Math.abs(angDiff(this.aimYaw, this.lookYaw - ex)) + Math.abs(this.aimPitch - (this.lookPitch - ey));
      const ready = now - this.acqT > d.react * 0.5;
      const w = s.weapon, auto = w.stats.def.modes[w.modeIdx] === 'auto';
      const tol = Math.max(0.035, Math.min(0.3, 0.55 / Math.max(1, dist)));
      this.fire = false;
      if (ready && off < tol + err && !w.reloading && s.switchT <= 0) {
        if (this.burstPause > 0) this.burstPause -= dt;
        else {
          if (auto) {
            this.fire = true; this.burstT = (this.burstT || 0) + dt;
            const len = (dist < 7 ? 0.9 : dist < 18 ? 0.45 : 0.22) * (0.6 + d.burst * 0.6);
            if (this.burstT > len) { this.burstT = 0; this.burstPause = (dist < 7 ? 0.12 : 0.3) * (1.6 - d.burst * 0.8) + sim.rng() * 0.15; }
          } else {
            // semi / pump: click with a human cadence
            this.clickT = (this.clickT || 0) - dt;
            if (this.clickT <= 0) { this.fire = true; this.clickT = Math.max(w.stats.interval * 1.15, (0.34 - d.burst * 0.17)) + sim.rng() * 0.08; }
          }
        }
      }
      if (this.fire) this.btn |= B.FIRE;
      if (dist > 9) this.btn |= B.ADS;
      // combat movement: strafe at close range, hold still when far (more accurate)
      if (!moving) {
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafeT = 0.5 + sim.rng() * 0.9; this.strafeDir = sim.rng() < 0.5 ? -1 : sim.rng() < 0.5 ? 0 : 1; }
        if (dist < 12 && this.role !== 'anchor') cmd.right = this.strafeDir * 0.8;
        if (dist > 16 || this.role === 'anchor') this.stance = 1;
      }
      // empty magazine: swap to the sidearm up close, otherwise reload behind whatever we have
      if (w.ammo === 0 && s.slot === 0 && dist < 9 && s.weapons[1].ammo > 0) this.wantSlot = 1;
      this.aimSpread = d.spread * (1.5 - settle * 0.6);
    } else {
      this.fire = false; this.burstT = 0;
      if (this.droneTarget && this.droneTarget.alive) { const e = this.droneTarget; lookX = e.x; lookY = e.y + 0.08; lookZ = e.z; s.eye(E); if (Math.abs(angDiff(this.aimYaw, yawTo(e.x - E.x, e.z - E.z))) < 0.05) this.btn |= B.FIRE; }
      if (this.gateLook) { lookX = this.gateLook.x; lookY = this.gateLook.y; lookZ = this.gateLook.z; }
      else if (this.vaultYaw !== undefined) { lookX = s.x - Math.sin(this.vaultYaw) * 4; lookY = s.y + 1.4; lookZ = s.z - Math.cos(this.vaultYaw) * 4; }
      else if (lookX === null) {
        if (this.lkp && now - this.lkp.t < 4) { lookX = this.lkp.x; lookY = this.lkp.y + 1.2; lookZ = this.lkp.z; }
        else if (this.heard && now - this.heard.t < 2.5 && careful) { lookX = this.heard.x; lookY = this.heard.y + 1; lookZ = this.heard.z; }
        else if (moving && this.path) {
          // look where we are going, a few nodes ahead
          const nav = sim.nav, k = Math.min(this.path.length - 1, this.pi + 5), n = nav.NB[this.path[k]];
          if (n >= 0) { lookX = nav.X[n]; lookY = nav.Y[n] + 1.45; lookZ = nav.Z[n]; }
        }
      }
      if (lookX !== null) {
        s.eye(E); const dx = lookX - E.x, dz = lookZ - E.z, hd = Math.hypot(dx, dz);
        if (hd > 0.3) { this.lookYaw = yawTo(dx, dz); this.lookPitch = Math.max(-1.2, Math.min(1.2, Math.atan2(lookY - E.y, hd))); }
      } else if (!moving) {
        // idle scanning
        this.peekT -= dt; if (this.peekT <= 0) { this.peekT = 1.5 + sim.rng() * 2.5; this.scanOff = (sim.rng() - 0.5) * 1.2; }
        this.lookPitch *= 0.9;
      }
      // reload when safe
      const w = s.weapon;
      if (!w.reloading && (w.ammo === 0 || (w.ammo < w.stats.mag * 0.45 && this.alert <= 1))) this.tapReload = 1;
      if (s.slot === 1 && s.weapons[0].ammo + s.weapons[0].reserve > 0 && this.alert <= 2) this.wantSlot = 0;
      this.aimSpread = d.spread * 1.5;
    }

    // ---- turn toward the desired look direction at a limited rate
    const maxT = d.turn * dt * (engaging ? 1 : 0.8);
    const dy = angDiff(this.lookYaw, this.aimYaw), dp = this.lookPitch - this.aimPitch;
    this.aimYaw += Math.max(-maxT, Math.min(maxT, dy * Math.min(1, dt * 14)));
    this.aimPitch += Math.max(-maxT, Math.min(maxT, dp * Math.min(1, dt * 14)));
    if (s.blind > 0.5) { this.aimYaw += Math.sin(now * 3 + this.errPhase) * dt * 1.2; }

    // ---- convert travel direction to local move axes
    if (moving && cmd.fwd !== 0 && this.moveYaw !== undefined) {
      const rel = angDiff(this.moveYaw, this.aimYaw), f = cmd.fwd;
      cmd.fwd = Math.cos(rel) * f; cmd.right = -Math.sin(rel) * f;
      if (hurry && !careful && !engaging && Math.abs(rel) < 0.5 && this.stance === 0) this.btn |= B.SPRINT;
      else if (careful && !hurry && !engaging) { if (this.alert > 2 || (this.goal && this.goal.type === 'assault' && this.pathRemaining(sim) < 13)) this.btn |= B.WALK; }
      if (engaging && !(this.goal && this.goal.type === 'defuse')) { cmd.fwd *= 0.75; cmd.right *= 0.75; }
    }
    // stuck handling
    if (moving && !s.vault) {
      this.stuckT += dt;
      if (this.stuckT > 0.8) {
        const mv = Math.hypot(s.x - this.lastX, s.z - this.lastZ);
        this.lastX = s.x; this.lastZ = s.z; this.stuckT = 0;
        if (mv < 0.12 && !this.gateLook && s.useT <= 0) { this.jitterT = 0.45; this.jitterDir = sim.rng() < 0.5 ? -1 : 1; this.stuckN = (this.stuckN || 0) + 1; if (this.stuckN > 2) { this.destNode = -1; this.path = null; this.stuckN = 0; this.tapJump = 1; } }
        else this.stuckN = 0;
      }
    } else { this.stuckT = 0; this.lastX = s.x; this.lastZ = s.z; }
    if (this.jitterT > 0) { this.jitterT -= dt; cmd.right = this.jitterDir; cmd.fwd *= 0.4; }
    if (m && m.frozen && m.frozen(s)) { cmd.fwd = 0; cmd.right = 0; }

    // ---- buttons
    if (this.passive) this.btn &= ~(B.FIRE | B.ADS);
    if (this.useHold) this.btn |= B.USE;
    if (this.tapUse > 0) { if (this.tapUse === 1) this.btn |= B.USE; this.tapUse = this.tapUse === 1 ? 2 : 0; }
    if (this.tapJump > 0) { if (this.tapJump === 1) this.btn |= B.JUMP; this.tapJump = this.tapJump === 1 ? 2 : 0; }
    if (this.tapMelee > 0) { if (this.tapMelee === 1) this.btn |= B.MELEE; this.tapMelee = this.tapMelee === 1 ? 2 : 0; }
    if (this.tapAbility > 0) { if (this.tapAbility === 1) this.btn |= B.ABILITY; this.tapAbility = this.tapAbility === 1 ? 2 : 0; }
    if (this.tapGadget > 0) { if (this.tapGadget === 1) this.btn |= B.GADGET; this.tapGadget = this.tapGadget === 1 ? 2 : 0; }
    if (this.tapReload > 0) { if (this.tapReload === 1) this.btn |= B.RELOAD; this.tapReload = this.tapReload === 1 ? 2 : 0; }
    cmd.buttons = this.btn; cmd.yaw = this.aimYaw; cmd.pitch = this.aimPitch; cmd.stance = this.stance; cmd.lean = this.lean; cmd.slot = this.wantSlot;
  }

  // Entry discipline: pause outside the objective until squad mates have caught up
  // so the team goes in together instead of one at a time.
  stackUp(sim, s, dt) {
    const rem = this.pathRemaining(sim);
    if (rem > 15 || rem < 6 || this.stackDone) { if (rem < 6) this.stackDone = true; return false; }
    this.alert = Math.max(this.alert, 3);
    let near = 0, total = 0;
    for (const v of sim.soldiers) { if (v === s || v.team !== s.team || !v.alive) continue; total++; if (Math.hypot(v.x - s.x, v.z - s.z) < 8 && Math.abs(v.y - s.y) < 2.5) near++; }
    this.stackT = (this.stackT || 0) + dt;
    if (near >= Math.min(2, total) || this.stackT > 9 || (sim.mode && sim.mode.timer < 60)) { this.stackDone = true; return false; }
    return true;
  }

  // Attackers keep pushing through contact only some of the time.
  pushing(sim, s) { return ((s.id * 13 + ((sim.time / 4) | 0)) % 10) / 10 < this.d.push * 0.5; }

  attackerGadgets(sim, s, g) {
    const d = this.d, now = sim.time, m = sim.mode;
    if (s.throwT > 0 || s.useT > 0) return;
    const site = m.site;
    const ds = Math.hypot(site.x - s.x, site.z - s.z) + Math.abs(site.y - s.y) * 2;
    // scanner pulse before entering
    if (s.op.ability === 'scanner' && s.abilityUses > 0 && s.abilityCd <= 0 && ds < 13 && now > this.scanT && ((s.id + (now | 0)) % 3 === 0)) { this.tapAbility = 1; this.scanT = now + 14; return; }
    // grenade toward a recently known enemy position we cannot see
    this.nadeT -= d.think;
    const k = this.lkp && now - this.lkp.t < 5 ? this.lkp : this.intelNear(sim, s, 4);
    if (k && this.nadeT <= 0 && s.gadgetUses > 0 && (s.op.gadget === 'frag' || s.op.gadget === 'stun')) {
      const dist = Math.hypot(k.x - s.x, k.z - s.z);
      if (dist > 5 && dist < 15 && Math.abs(k.y - s.y) < 1.5 && sim.rng() < d.gadget) {
        s.eye(E);
        // need a clear arc at least most of the way
        const dx = k.x - E.x, dz = k.z - E.z;
        if (sim.world.los(E.x, E.y, E.z, E.x + dx * 0.75, E.y + 0.4, E.z + dz * 0.75, F_VISION)) {
          this.lookYaw = yawTo(dx, dz); this.lookPitch = 0.12 + dist * 0.012;
          if (Math.abs(angDiff(this.aimYaw, this.lookYaw)) < 0.12) { this.tapGadget = 1; this.nadeT = 10; }
          else this.nadeT = 0.01;
          return;
        }
      }
      this.nadeT = 2;
    }
    // launcher: open a barricade from range
    if (s.op.ability === 'launcher' && s.abilityUses > 0 && s.abilityCd <= 0 && this.path && sim.rng() < d.gadget * 0.5) {
      const nav = sim.nav;
      for (let i = this.pi; i < Math.min(this.path.length, this.pi + 14); i++) {
        const gt = nav.gates.get(this.path[i]);
        if (gt && gt.surface && gateClosed(gt)) {
          const gx = (gt.x0 + gt.x1) / 2, gy = (gt.y0 + gt.y1) / 2, gz = (gt.z0 + gt.z1) / 2; s.eye(E);
          const dist = Math.hypot(gx - E.x, gz - E.z);
          if (dist > 3.5 && sim.world.los(E.x, E.y, E.z, gx + (E.x - gx) * 0.08, gy, gz + (E.z - gz) * 0.08, F_VISION)) {
            this.lookYaw = yawTo(gx - E.x, gz - E.z); this.lookPitch = Math.atan2(gy - E.y, dist) + 0.02;
            if (Math.abs(angDiff(this.aimYaw, this.lookYaw)) < 0.05) this.tapAbility = 1;
            this.gateLook = { x: gx, y: gy, z: gz };
          }
          break;
        }
      }
    }
    // thermal lance: burn through a reinforced wall of the objective room when standing next to one
    if (s.op.ability === 'thermal' && s.abilityUses > 0 && s.abilityCd <= 0 && ds < 9 && !m.inSite(s.x, s.y, s.z) && ((s.id + (now * 2 | 0)) % 4 === 0)) {
      for (const sf of sim.world.surfaces) {
        if (!sf.reinforced || sf.axis === 1) continue;
        const c = sf.collider, cx = Math.max(c.x0, Math.min(c.x1, s.x)), cz = Math.max(c.z0, Math.min(c.z1, s.z));
        if (Math.hypot(cx - s.x, cz - s.z) < 1.6 && s.y > c.y0 - 0.3 && s.y < c.y1 - 1) {
          this.lookYaw = yawTo(cx - s.x, cz - s.z); this.lookPitch = -0.1; this.gateLook = { x: cx, y: s.y + 1.2, z: cz };
          if (Math.abs(angDiff(this.aimYaw, this.lookYaw)) < 0.15) { this.tapAbility = 1; this.waitT = now + 4.5; }
          break;
        }
      }
    }
  }

  deployGadget(sim, s) {
    const ab = s.op.ability;
    if (s.abilityUses <= 0 || s.abilityCd > 0 || s.throwT > 0) { if (s.abilityUses <= 0) this.deployed = true; return; }
    const h = this.hold;
    if (Math.abs(angDiff(this.aimYaw, h.yaw)) > 0.25) return;
    if (ab === 'shield' || ab === 'jammer') { this.tapAbility = 1; this.deployed = true; }
    else if (ab === 'camera') { this.lookPitch = 0.5; if (this.aimPitch > 0.4) { this.tapAbility = 1; this.deployed = true; } }
    else this.deployed = true;
  }

  // Defender preparation tasks: reinforce walls, barricade doorways.
  doTask(sim, s, dt, cmd) {
    const t = this.task, nav = sim.nav;
    t.t += dt;
    const done = () => { this.task = null; this.thinkT = 0; };
    if (t.t > 16) { done(); return false; }
    if (t.type === 'reinforce' && (t.sf.reinforced || s.reinforcements <= 0 || !t.sf.present)) { done(); return false; }
    if (t.type === 'barricade' && t.slot.surface.present) { done(); return false; }
    const dd = Math.hypot(t.x - s.x, t.z - s.z);
    if (dd > 0.45) { this.goTo(sim, s, t.x, t.y, t.z, { noDrop: true, jitter: 0 }); const mv = this.follow(sim, s, dt, cmd); if (!mv && dd > 1.2) { t.fail = (t.fail || 0) + dt; if (t.fail > 1.5) done(); } if (dd > 1.0) return mv; }
    this.stop();
    s.eye(E);
    this.lookYaw = yawTo(t.lx - E.x, t.lz - E.z); this.lookPitch = Math.atan2(t.ly - E.y, Math.hypot(t.lx - E.x, t.lz - E.z));
    this.gateLook = { x: t.lx, y: t.ly, z: t.lz };
    if (Math.abs(angDiff(this.aimYaw, this.lookYaw)) < 0.2) this.useHold = true;
    return false;
  }
}

// Hand out defender roles, hold positions and preparation tasks for a site.
export function assignDefenderRoles(sim, site) {
  const defs = sim.soldiers.filter(s => s.team === 1 && s.brain);
  const nav = sim.nav; if (!nav) return;
  const r = site.room;
  // reinforceable walls of the objective room, most exposed first (outer walls / long ones)
  const walls = sim.world.surfaces.filter(sf => sf.reinforceable && sf.style === 'drywall' && sf.present && (() => {
    const c = sf.collider, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    return c.y0 < site.y + 1 && c.y1 > site.y + 1 && cx > r.x0 - 0.3 && cx < r.x1 + 0.3 && cz > r.z0 - 0.3 && cz < r.z1 + 0.3;
  })()).sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0));
  const hatches = sim.world.surfaces.filter(sf => sf.style === 'hatch' && (() => { const c = sf.collider, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; return Math.abs(c.y1 - (site.y + 3.2)) < 0.5 && cx > r.x0 && cx < r.x1 && cz > r.z0 && cz < r.z1; })());
  void hatches;
  const slots = sim.map.slots.filter(sl => !sl.surface.present && sl.y > site.y && sl.y < site.y + 2.9 && sl.x > r.x0 - 0.5 && sl.x < r.x1 + 0.5 && sl.z > r.z0 - 0.5 && sl.z < r.z1 + 0.5);
  const tasks = [];
  for (const sf of walls) {
    const c = sf.collider, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    // stand on the room side of the wall
    const sx = sf.axis === 0 ? (site.x > cx ? cx + 0.85 : cx - 0.85) : cx, sz = sf.axis === 2 ? (site.z > cz ? cz + 0.85 : cz - 0.85) : cz;
    const n = nav.nearest(sx, site.y, sz, 1.6); if (n < 0) continue;
    tasks.push({ type: 'reinforce', sf, x: nav.X[n], y: nav.Y[n], z: nav.Z[n], lx: sf.axis === 0 ? cx : nav.X[n], ly: site.y + 1.3, lz: sf.axis === 2 ? cz : nav.Z[n] });
  }
  for (const sl of slots) {
    const sx = sl.axis === 0 ? (site.x > sl.x ? sl.x + 0.9 : sl.x - 0.9) : sl.x, sz = sl.axis === 2 ? (site.z > sl.z ? sl.z + 0.9 : sl.z - 0.9) : sl.z;
    const n = nav.nearest(sx, site.y, sz, 1.6); if (n < 0) continue;
    tasks.push({ type: 'barricade', slot: sl, x: nav.X[n], y: nav.Y[n], z: nav.Z[n], lx: sl.x, ly: sl.y, lz: sl.z });
  }
  defs.forEach((s, i) => {
    const b = s.brain; b.reset();
    b.role = i < 3 ? 'anchor' : 'roamer';
    const h = site.hold[i % site.hold.length];
    const n = nav.nearest(h[0], site.y, h[1], 3);
    b.hold = n >= 0 ? { x: nav.X[n], y: nav.Y[n], z: nav.Z[n], yaw: h[2], crouch: i % 2 === 1 } : { x: s.x, y: s.y, z: s.z, yaw: h[2] };
    if (b.role === 'roamer') b.hold.y = b.hold.y;
  });
  // deal tasks round-robin: reinforcements are limited to two per defender
  const rcount = new Map();
  let k = 0;
  for (const t of tasks) {
    for (let tries = 0; tries < defs.length; tries++) {
      const s = defs[(k++) % defs.length];
      if (t.type === 'reinforce') { const c = rcount.get(s.id) || 0; if (c >= 2) continue; rcount.set(s.id, c + 1); }
      if (s.brain.tasks.length >= 4) continue;
      s.brain.tasks.push(t); break;
    }
  }
}

export function assignAttackerPlan(sim, site, group) {
  const atk = sim.soldiers.filter(s => s.team === 0 && s.brain);
  atk.forEach((s, i) => { s.brain.reset(); s.brain.role = 'entry'; s.brain.squad = i < Math.ceil(atk.length / 2) ? 0 : 1; });
  // with humans on the team, the first squad escorts them (two wingmen per human at most) and the second works on its own
  const humans = sim.soldiers.filter(v => v.team === 0 && !v.isBot && !v.brain);
  if (humans.length) {
    const n = new Map();
    for (const s of atk) { if (s.brain.squad !== 0) continue; const L = humans.reduce((a, b) => ((n.get(a) || 0) <= (n.get(b) || 0) ? a : b)); const k = n.get(L) || 0; if (k >= 2) continue; s.brain.leader = L; s.brain.squadIdx = k; n.set(L, k + 1); }
  }
  void site; void group;
}
