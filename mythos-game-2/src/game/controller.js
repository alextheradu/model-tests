// Local player controller: turns raw input into the sim command struct, owns
// the view angles (mouse look + recoil), drives the camera (lean, step
// smoothing, bob, shake, death / spectator cams) and observation tools.
import * as THREE from 'three';
import { B, EYE_DROP } from '../sim/soldier.js';
import { F_SOLID, makeHit } from '../sim/world.js';

const E = { x: 0, y: 0, z: 0 }, H = makeHit();
const BASE_SENS = 0.0022;

export class PlayerController {
  constructor(engine, input, settings) {
    this.engine = engine; this.input = input; this.settings = settings;
    this.s = null;
    this.yaw = 0; this.pitch = 0; this.toolYaw = 0; this.toolPitch = 0;
    this.stance = 0; this.leanT = 0; this.slot = 0; this.adsToggle = false;
    this.recoilPend = 0; this.recoilPendH = 0; this.recoilAcc = 0; this.lastKickT = 0;
    this.eyeY = 0; this.bobT = 0; this.bob = 0; this.dip = 0; this.punch = 0; this.punchRoll = 0; this.roll = 0;
    this.look = { dyaw: 0, dpitch: 0 };
    this.zoom = 1; this.enabled = true; this.spectate = null; this.specIdx = 0; this.deathT = 0; this.killer = null;
    this.time = 0; this.auto = null; this.freeLook = false;
    this.camPos = new THREE.Vector3();
  }

  attach(s) {
    this.s = s; this.yaw = s.yaw; this.pitch = s.pitch; this.stance = 0; this.slot = 0; this.eyeY = s.y + s.height - EYE_DROP;
    this.recoilPend = this.recoilPendH = this.recoilAcc = 0; this.spectate = null; this.deathT = 0; this.adsToggle = false;
  }
  setAngles(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; }

  // Build the command for this frame.
  updateInput(dt, sim) {
    const s = this.s, inp = this.input, st = this.settings.data, c = st.controls;
    this.time += dt;
    this.look.dyaw = 0; this.look.dpitch = 0;
    if (!s) return;
    const cmd = s.cmd;
    const active = this.enabled && inp.locked;
    if (this.auto) { this.auto(cmd, dt); this.yaw = cmd.yaw; this.pitch = cmd.pitch; return; }
    let btn = 0;
    const inTool = !!s.tool;
    if (active) {
      // look
      const sens = BASE_SENS * c.sens * (s.ads > 0.5 ? c.adsSens / Math.max(1, this.zoom * 0.85) : 1) * (inTool ? 0.8 : 1);
      const dyaw = -inp.dx * sens, dpitch = -inp.dy * sens * (c.invertY ? -1 : 1);
      if (inTool) { this.toolYaw += dyaw; this.toolPitch = Math.max(-1.3, Math.min(1.3, this.toolPitch + dpitch)); }
      else {
        this.yaw += dyaw; this.pitch += dpitch; this.look.dyaw = dyaw; this.look.dpitch = dpitch;
        if (dpitch < 0 && this.recoilAcc > 0) this.recoilAcc = Math.max(0, this.recoilAcc + dpitch); // player is already pulling down
      }
      cmd.fwd = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0);
      cmd.right = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
      if (inp.held('fire')) btn |= B.FIRE;
      if (c.toggleAds) { if (inp.hit('ads')) this.adsToggle = !this.adsToggle; if (this.adsToggle) btn |= B.ADS; if (s.sprinting || s.weapon && s.weapon.reloading) this.adsToggle = false; }
      else if (inp.held('ads')) btn |= B.ADS;
      if (inp.held('sprint')) btn |= B.SPRINT;
      if (inp.held('walk')) btn |= B.WALK;
      if (inp.held('jump')) btn |= B.JUMP;
      if (inp.held('reload')) btn |= B.RELOAD;
      if (inp.held('melee')) btn |= B.MELEE;
      if (inp.held('use')) btn |= B.USE;
      if (inp.held('gadget')) btn |= B.GADGET;
      if (inp.held('ability')) btn |= B.ABILITY;
      if (inp.held('fireMode')) btn |= B.MODE;
      if (inp.held('tool')) btn |= B.TOOL;
      if (inp.held('ping')) btn |= B.PING;
      // stance
      if (inp.hit('crouch')) this.stance = this.stance === 1 ? 0 : 1;
      if (!c.toggleCrouch) { if (inp.held('crouch')) this.stance = 1; else if (this.stance === 1 && inp.up('crouch')) this.stance = 0; }
      if (inp.hit('prone')) this.stance = this.stance === 2 ? 0 : 2;
      if (inp.hit('jump') && this.stance !== 0 && !inTool) { this.stance = this.stance === 2 ? 1 : 0; btn &= ~B.JUMP; }
      if ((btn & B.SPRINT) && cmd.fwd > 0 && this.stance !== 0 && s.onGround) this.stance = 0;
      // lean
      if (c.toggleLean) { if (inp.hit('leanLeft')) this.leanT = this.leanT === -1 ? 0 : -1; if (inp.hit('leanRight')) this.leanT = this.leanT === 1 ? 0 : 1; }
      else this.leanT = (inp.held('leanRight') ? 1 : 0) - (inp.held('leanLeft') ? 1 : 0);
      // weapons
      if (inp.hit('primary')) this.slot = 0; if (inp.hit('secondary')) this.slot = 1;
      if (inp.hit('nextWeapon') || inp.hit('prevWeapon')) this.slot = 1 - this.slot;
    } else { cmd.fwd = 0; cmd.right = 0; }
    // recoil: the sim reports kicks, the view angles absorb them quickly then recover
    if (s.kickV !== 0 || s.kickH !== 0) { this.recoilPend += s.kickV; this.recoilPendH += s.kickH; s.kickV = 0; s.kickH = 0; this.lastKickT = this.time; }
    if (this.recoilPend !== 0 || this.recoilPendH !== 0) {
      const k = Math.min(1, dt * 34), dv = this.recoilPend * k, dh = this.recoilPendH * k;
      this.pitch += dv; this.yaw += dh; this.recoilAcc += dv; this.recoilPend -= dv; this.recoilPendH -= dh;
      if (Math.abs(this.recoilPend) < 1e-5) this.recoilPend = 0; if (Math.abs(this.recoilPendH) < 1e-5) this.recoilPendH = 0;
    }
    if (this.recoilAcc > 0 && this.time - this.lastKickT > 0.11) {
      const w = s.weapon, rate = w ? w.stats.def.recoilRecover : 7;
      const r = Math.min(this.recoilAcc, this.recoilAcc * Math.min(1, dt * rate) + dt * 0.02);
      this.pitch -= r; this.recoilAcc -= r;
    }
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    cmd.buttons = btn; cmd.stance = this.stance; cmd.lean = this.leanT; cmd.slot = this.slot;
    if (inTool) { cmd.yaw = this.toolYaw; cmd.pitch = this.toolPitch; }
    else { cmd.yaw = this.yaw; cmd.pitch = this.pitch; }
  }

  onEvent(ev, sim) {
    const s = this.s; if (!s) return;
    switch (ev.type) {
      case 'tool': if (ev.id === s.id) { if (ev.on && !ev.cycle) { this.toolYaw = ev.kind === 'drone' ? s.yaw : 0; this.toolPitch = 0; const e = sim.entities.find(q => q.eid === ev.eid); if (e && ev.kind === 'cam') { this.toolYaw = e.baseYaw; this.toolPitch = e.basePitch; } } else if (ev.on && ev.cycle) { const e = sim.entities.find(q => q.eid === ev.eid); if (e) { this.toolYaw = e.baseYaw; this.toolPitch = e.basePitch; } } } break;
      case 'hit': if (ev.victim === s.id && ev.dmg > 0) { this.punch = Math.min(0.06, this.punch + ev.dmg * 0.0012); this.punchRoll += (Math.random() - 0.5) * 0.04; } break;
      case 'kill': if (ev.victim === s.id) { this.deathT = this.time; this.killer = sim.soldierById(ev.attacker); this.adsToggle = false; this.stance = 0; } break;
      case 'land': if (ev.id === s.id) this.dip = ev.hard ? 0.16 : 0.08; break;
      case 'teleport': case 'respawn': if (ev.id === s.id) { this.yaw = s.yaw; this.pitch = 0; this.stance = 0; this.slot = 0; this.spectate = null; this.recoilAcc = this.recoilPend = this.recoilPendH = 0; this.eyeY = s.y + s.height - EYE_DROP; this.leanT = 0; } break;
    }
  }

  nextSpectate(sim, dir = 1) {
    const s = this.s; const mates = sim.soldiers.filter(v => v.alive && v !== s && v.team === s.team);
    const list = mates.length ? mates : sim.soldiers.filter(v => v.alive && v !== s);
    if (!list.length) { this.spectate = null; return; }
    this.specIdx = (this.specIdx + dir + list.length) % list.length; this.spectate = list[this.specIdx];
  }

  // Place the world camera. Returns the view mode: 'fp' | 'tool' | 'dead' | 'spectate'.
  updateCamera(dt, sim, shake = 0) {
    const s = this.s, cam = this.engine.camera, g = this.settings.data.graphics;
    if (!s) return 'none';
    let mode = 'fp';
    const baseFov = g.fov;
    if (!s.alive) {
      this.punch = 0; this.punchRoll = 0;
      // brief death cam looking at the killer, then spectate a teammate
      const since = this.time - this.deathT;
      if (since > 2.2 || this.spectate) {
        if (!this.spectate || !this.spectate.alive) this.nextSpectate(sim, 0);
        if (this.input.locked && this.input.hit('fire')) this.nextSpectate(sim, 1);
        if (this.input.locked && this.input.hit('ads')) this.nextSpectate(sim, -1);
      }
      const t = this.spectate;
      if (t && since > 2.2) {
        t.eye(E);
        cam.position.set(E.x, E.y, E.z); cam.rotation.set(t.pitch, t.yaw, -t.lean * 0.16);
        this.setFov(baseFov, 1 + t.ads * 0.25); mode = 'spectate';
      } else {
        const k = this.killer && this.killer !== s ? this.killer : null;
        const cx = s.x, cy = s.y + 1.1 + Math.min(1.2, since * 0.7), cz = s.z;
        let yaw = this.yaw, pitch = -0.5;
        if (k) { yaw = Math.atan2(-(k.x - cx), -(k.z - cz)); const d = Math.hypot(k.x - cx, k.z - cz); pitch = Math.atan2(k.y + 1.3 - cy, d); }
        // pull back a little without leaving the room
        const bx = Math.sin(yaw), bz = Math.cos(yaw); let back = 1.6;
        if (sim.world.raycast(cx, cy, cz, bx, 0, bz, back + 0.3, F_SOLID, H)) back = Math.max(0.1, H.t - 0.3);
        cam.position.set(cx + bx * back, cy, cz + bz * back); cam.rotation.set(pitch, yaw, 0);
        this.setFov(baseFov, 1); mode = 'dead';
      }
      this.camPos.copy(cam.position);
      return mode;
    }
    if (s.tool) {
      const e = s.tool.ref;
      if (s.tool.kind === 'drone') { cam.position.set(e.x, e.y + 0.14, e.z); cam.rotation.set(e.pitch, e.yaw, 0); }
      else { cam.position.set(e.x, e.y, e.z); cam.rotation.set(e.pitch, e.yaw, 0); }
      this.setFov(s.tool.kind === 'drone' ? 95 : 70, 1);
      this.camPos.copy(cam.position);
      return 'tool';
    }
    s.eye(E);
    // smooth vertical steps (stairs) but follow falls / jumps exactly
    const targetY = E.y;
    if (s.onGround && Math.abs(targetY - this.eyeY) < 0.7) this.eyeY += (targetY - this.eyeY) * Math.min(1, dt * 16); else this.eyeY = targetY;
    // bob
    const moving = s.onGround && s.speed > 0.4;
    if (moving && g.bob) { this.bobT += dt * (s.sprinting ? 11.5 : s.stance === 0 ? 8.5 : 6.5) * Math.min(1.3, s.speed / 3.5 + 0.35); }
    const amp = (moving && g.bob ? (s.sprinting ? 0.034 : 0.016) : 0) * (1 - s.ads * 0.8);
    this.bob += (amp - this.bob) * Math.min(1, dt * 8);
    const by = Math.sin(this.bobT * 2) * this.bob, bx = Math.cos(this.bobT) * this.bob * 0.7;
    if (this.dip > 0) this.dip = Math.max(0, this.dip - dt * 0.7 - this.dip * dt * 6);
    if (this.punch > 0) this.punch = Math.max(0, this.punch - dt * 0.35 - this.punch * dt * 7);
    this.punchRoll *= Math.max(0, 1 - dt * 9);
    const sh = shake * 0.02;
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    cam.position.set(E.x + rx * bx + (Math.random() - 0.5) * sh, this.eyeY + by - this.dip + (Math.random() - 0.5) * sh, E.z + rz * bx + (Math.random() - 0.5) * sh);
    this.roll += (-s.lean * 0.17 - this.roll) * Math.min(1, dt * 14);
    cam.rotation.set(this.pitch + this.punch + (Math.random() - 0.5) * sh * 0.6, this.yaw + (Math.random() - 0.5) * sh * 0.6, this.roll + this.punchRoll);
    this.setFov(baseFov, this.zoom);
    this.camPos.copy(cam.position);
    return mode;
  }

  setFov(base, zoom) {
    const cam = this.engine.camera;
    const f = 2 * Math.atan(Math.tan(base * Math.PI / 360) / Math.max(1, zoom)) * 180 / Math.PI;
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
}
