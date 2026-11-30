// Weapons: four procedurally modelled firearms with distinct firing models
// (semi-auto, pellet spread, full-auto with bloom, charged piercing beam),
// spring-driven recoil, sway, and keyframed reload animations.

import * as THREE from 'three';
import { Kit } from '../world/geokit.js';
import { WEAPONS, WEAPON_ORDER } from '../core/config.js';
import { stationize } from '../world/materials.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3(), _e = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _h = new THREE.Vector3();
const SUIT = 0xc66a2a;

function hand(k, x, y, z, left) {
  k.box(0.075, 0.085, 0.1, x, y, z, 'rubber'); k.box(0.082, 0.03, 0.07, x, y + 0.035, z - 0.015, 'dark');
  if (left) { k.box(0.07, 0.05, 0.07, x - 0.01, y - 0.06, z + 0.03, 'dark'); return; }     // support hand: glove and cuff only
  // sleeve runs back and down toward the elbow, off the bottom of the screen
  k.push(x + 0.012, y - 0.035, z + 0.05, -0.34, 0.2, 0);
  k.cyl(0.046, 0.46, 0, 0, 0.25, 'matte', { axis: 'z', seg: 8, r2: 0.066, color: 0x2c3138 });
  k.cyl(0.054, 0.045, 0, 0, 0.035, 'dark', { axis: 'z', seg: 8 }); k.cyl(0.062, 0.03, 0, 0, 0.2, 'dark', { axis: 'z', seg: 8 });
  k.box(0.022, 0.012, 0.22, 0, 0.056, 0.2, 'matte', { color: SUIT }); k.box(0.03, 0.02, 0.05, 0, 0.06, 0.1, 'glow', { color: 0x1c8fb0 });
  k.pop();
}

// Each builder returns { root, parts: named sub-groups, muzzle: Vector3 }.
const BUILD = {
  pistol(M) {
    const root = new THREE.Group(), k = new Kit();
    k.box(0.042, 0.05, 0.2, 0, 0.012, -0.02, 'hull', { color: 0x4a5059 }); k.box(0.036, 0.11, 0.055, 0, -0.06, 0.05, 'rubber', { rx: 0.2 });
    k.box(0.03, 0.02, 0.07, 0, -0.022, -0.02, 'dark'); k.box(0.008, 0.03, 0.05, 0, -0.03, 0.0, 'chrome');
    k.box(0.046, 0.012, 0.12, 0, -0.012, -0.05, 'glow', { color: 0x1c8fb0 }); k.box(0.02, 0.02, 0.04, 0, -0.008, -0.13, 'dark');
    hand(k, 0, -0.07, 0.055, false);
    root.add(k.toGroup(M, { castShadow: false }));
    const s = new Kit(); s.box(0.046, 0.034, 0.21, 0, 0, 0, 'hull', { color: 0xa9b0b9 }); s.box(0.01, 0.012, 0.012, 0, 0.022, 0.09, 'dark'); s.box(0.008, 0.012, 0.01, 0, 0.022, -0.095, 'glow', { color: 0x30ff80 });
    for (let i = 0; i < 5; i++) s.box(0.048, 0.022, 0.006, 0, 0, 0.05 + i * 0.012, 'dark');
    s.cyl(0.011, 0.02, 0, -0.004, -0.11, 'chrome', { axis: 'z', seg: 8 });
    const slide = s.toGroup(M, { castShadow: false }); slide.position.set(0, 0.05, -0.02); root.add(slide);
    const mg = new Kit(); mg.box(0.026, 0.1, 0.04, 0, 0, 0, 'dark'); mg.box(0.028, 0.02, 0.042, 0, -0.05, 0, 'glow', { color: 0x1c8fb0 });
    const mag = mg.toGroup(M, { castShadow: false }); mag.position.set(0, -0.07, 0.055); mag.rotation.x = 0.2; root.add(mag);
    return { root, parts: { slide, mag }, muzzle: new THREE.Vector3(0, 0.046, -0.16), hip: [0.3, -0.27, -0.8] };
  },
  shotgun(M) {
    const root = new THREE.Group(), k = new Kit();
    k.box(0.052, 0.075, 0.3, 0, 0, 0.02, 'dark'); k.cyl(0.02, 0.56, 0, 0.022, -0.4, 'hull', { axis: 'z', seg: 10, color: 0x4a5058 }); k.cyl(0.018, 0.4, 0, -0.022, -0.32, 'dark', { axis: 'z', seg: 8 });
    k.box(0.044, 0.09, 0.26, 0, -0.03, 0.27, 'hull', { color: 0x6b4a2c, rx: -0.14 }); k.box(0.046, 0.11, 0.03, 0, -0.045, 0.4, 'rubber', { rx: -0.14 });
    k.box(0.036, 0.1, 0.05, 0, -0.07, 0.1, 'rubber', { rx: 0.25 }); k.box(0.012, 0.014, 0.02, 0, 0.05, -0.65, 'glow', { color: 0xffa030 });
    k.box(0.056, 0.03, 0.12, 0, 0.03, 0.02, 'hull', { color: 0x5d646d }); for (let i = 0; i < 4; i++) k.cyl(0.011, 0.05, 0.034, 0.0, -0.04 + i * 0.03, 'hull', { seg: 6, color: 0xb03a2a });
    hand(k, 0, -0.08, 0.1, false);
    root.add(k.toGroup(M, { castShadow: false }));
    const p = new Kit(); p.box(0.052, 0.05, 0.17, 0, 0, 0, 'rubber'); for (let i = 0; i < 6; i++) p.box(0.056, 0.04, 0.008, 0, 0, -0.07 + i * 0.027, 'dark');
    hand(p, 0, -0.04, 0.0, true);
    const pump = p.toGroup(M, { castShadow: false }); pump.position.set(0, -0.022, -0.3); root.add(pump);
    return { root, parts: { pump }, muzzle: new THREE.Vector3(0, 0.022, -0.7), hip: [0.3, -0.26, -0.62] };
  },
  rifle(M) {
    const root = new THREE.Group(), k = new Kit();
    k.box(0.05, 0.085, 0.34, 0, 0, 0.02, 'hull', { color: 0x4f565f }); k.box(0.046, 0.055, 0.3, 0, 0.008, -0.3, 'dark');
    for (let i = 0; i < 6; i++) k.box(0.05, 0.016, 0.022, 0, 0.012, -0.42 + i * 0.045, 'hull', { color: 0x2c3036 });
    k.cyl(0.013, 0.14, 0, 0.008, -0.52, 'chrome', { axis: 'z', seg: 8 }); k.cyl(0.02, 0.06, 0, 0.008, -0.58, 'dark', { axis: 'z', seg: 8 });
    k.box(0.02, 0.05, 0.3, 0, -0.01, 0.32, 'dark'); k.box(0.046, 0.1, 0.05, 0, -0.03, 0.47, 'rubber'); k.box(0.02, 0.03, 0.2, 0, -0.06, 0.34, 'dark', { rx: 0.2 });
    k.box(0.036, 0.1, 0.05, 0, -0.085, 0.12, 'rubber', { rx: 0.28 });
    k.box(0.03, 0.03, 0.14, 0, 0.075, 0.0, 'dark'); k.box(0.036, 0.045, 0.03, 0, 0.082, 0.06, 'dark'); k.box(0.036, 0.045, 0.03, 0, 0.082, -0.06, 'dark');
    k.box(0.024, 0.024, 0.004, 0, 0.084, 0.076, 'glow', { color: 0xff3020 }); k.box(0.004, 0.03, 0.08, 0.027, 0.01, 0.06, 'glow', { color: 0xd8a020 });
    k.box(0.03, 0.05, 0.05, 0, -0.045, -0.3, 'rubber');
    hand(k, 0, -0.09, 0.125, false); hand(k, 0, -0.07, -0.3, true);
    root.add(k.toGroup(M, { castShadow: false }));
    const mg = new Kit(); mg.box(0.03, 0.17, 0.06, 0, -0.06, 0, 'dark', { rx: -0.16 }); mg.box(0.032, 0.02, 0.064, 0, -0.14, 0.012, 'hull', { color: 0x70777f });
    const mag = mg.toGroup(M, { castShadow: false }); mag.position.set(0, -0.04, -0.06); root.add(mag);
    return { root, parts: { mag }, muzzle: new THREE.Vector3(0, 0.008, -0.63), hip: [0.29, -0.27, -0.6] };
  },
  railgun(M) {
    const root = new THREE.Group(), k = new Kit();
    k.box(0.07, 0.1, 0.4, 0, 0, 0.08, 'hull', { color: 0x565c6a }); k.box(0.022, 0.03, 0.74, 0.03, 0.02, -0.46, 'dark'); k.box(0.022, 0.03, 0.74, -0.03, 0.02, -0.46, 'dark');
    k.box(0.074, 0.02, 0.5, 0, -0.03, -0.34, 'hull', { color: 0x3c4150 }); k.box(0.05, 0.12, 0.06, 0, -0.03, 0.42, 'rubber'); k.box(0.03, 0.05, 0.2, 0, 0.0, 0.32, 'dark');
    k.box(0.036, 0.1, 0.05, 0, -0.095, 0.16, 'rubber', { rx: 0.28 }); k.box(0.03, 0.035, 0.18, 0, 0.085, 0.06, 'dark'); k.cyl(0.02, 0.012, 0, 0.085, 0.152, 'glow', { axis: 'z', seg: 10, color: 0x8050ff });
    k.box(0.04, 0.05, 0.08, 0, -0.07, -0.34, 'rubber');
    hand(k, 0, -0.1, 0.165, false); hand(k, 0, -0.09, -0.34, true);
    root.add(k.toGroup(M, { castShadow: false }));
    const coilMat = new THREE.MeshBasicMaterial({ color: 0x402880 }); coilMat.userData = { noShadow: true };
    const coils = new THREE.Group();
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14), coilMat); c.position.set(0, 0.02, -0.14 - i * 0.12); coils.add(c); }
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), coilMat); core.rotation.x = Math.PI / 2; core.position.set(0, 0.02, -0.46); coils.add(core);
    root.add(coils);
    const mg = new Kit(); mg.box(0.05, 0.08, 0.12, 0, 0, 0, 'dark'); mg.box(0.054, 0.02, 0.1, 0, 0.0, 0, 'glow', { color: 0x8050ff });
    const mag = mg.toGroup(M, { castShadow: false }); mag.position.set(0, -0.08, 0.02); root.add(mag);
    return { root, parts: { mag, coils }, coilMat, muzzle: new THREE.Vector3(0, 0.02, -0.84), hip: [0.3, -0.28, -0.52] };
  },
};

export class WeaponSystem {
  constructor(game, player) {
    this.game = game; this.player = player; this.current = 'pistol'; this.models = {};
    this.vm = new THREE.Group(); this.vm.scale.setScalar(0.22); player.camera.add(this.vm);
    this.pivot = new THREE.Group(); this.vm.add(this.pivot);
    // viewmodel materials: copies with a touch of emissive so the weapon stays readable in the dark
    const VM = {};
    for (const k in game.commonM) { const src = game.commonM[k]; if (src.isMeshStandardMaterial) { const c = src.clone(); c.emissive = new THREE.Color(0x10141a); c.envMapIntensity = 0.6; VM[k] = stationize(c); } else VM[k] = src; }
    for (const key of WEAPON_ORDER) { const m = BUILD[key](VM); m.root.visible = false; m.root.traverse((o) => { o.frustumCulled = false; }); this.pivot.add(m.root); this.models[key] = m; }
    this.models.pistol.root.visible = true;
    this.cooldown = 0; this.bloom = 0; this.reload = null; this.switching = null; this.charge = 0; this.charging = false; this.regen = 0;
    this.kick = 0; this.kickV = 0; this.kickRot = 0; this.swayX = 0; this.swayY = 0; this.pumpT = -1; this.slideT = -1; this.lowered = 0; this.muzzleWorld = new THREE.Vector3(); this.idleT = 0;
    this.spreadNow = 0;
  }
  get def() { return WEAPONS[this.current]; }
  get mag() { return this.player.inv.mags[this.current]; }
  set mag(v) { this.player.inv.mags[this.current] = v; }
  get reserve() { return this.player.inv.ammo[this.def.ammo]; }

  equip(key, instant = false) {
    if (!this.player.inv.weapons[key]) return;
    if (key === this.current && !instant) return;
    this.reload = null; this.charging = false; this.charge = 0;
    if (instant) { for (const k in this.models) this.models[k].root.visible = k === key; this.current = key; this.switching = null; return; }
    this.switching = { to: key, t: 0, swapped: false }; this.game.audio.play('swap');
  }
  cycle(dir) {
    const owned = WEAPON_ORDER.filter((k) => this.player.inv.weapons[k]); if (owned.length < 2) return;
    const i = owned.indexOf(this.switching ? this.switching.to : this.current); this.equip(owned[(i + dir + owned.length) % owned.length]);
  }
  startReload() {
    const d = this.def;
    if (this.reload || this.switching || this.mag >= d.mag || this.reserve <= 0) return;
    this.charging = false; this.charge = 0;
    this.reload = { t: 0, dur: d.shellReload ? d.reload : d.reload, stage: 0, shells: d.shellReload };
    if (!d.shellReload) this.game.audio.play('reloadOut');
  }

  update(dt, input, ctl) {
    const game = this.game, p = this.player, d = this.def, model = this.models[this.current];
    this.cooldown -= dt; this.idleT += dt;
    this.bloom = Math.max(0, this.bloom - dt * (d.bloomMax ? d.bloomMax * 2.2 : 4));
    const moveSpread = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 7) * 0.9 + (p.onGround ? 0 : 1.2) - (p.crouching ? 0.15 : 0);
    this.spreadNow = d.spread + this.bloom + Math.max(0, moveSpread) * (d.pellets > 1 ? 0.4 : 1);

    // emergency sidearm fabrication so the player can never be fully disarmed
    if (p.inv.ammo.cells === 0 && p.inv.mags.pistol === 0) { this.regen += dt; if (this.regen > 2.2) { this.regen = 0; p.inv.ammo.cells = 1; } } else this.regen = 0;

    if (ctl) {
      for (let i = 0; i < WEAPON_ORDER.length; i++) if (input.hit('Digit' + (i + 1))) this.equip(WEAPON_ORDER[i]);
      if (input.mouse.wheel) this.cycle(Math.sign(input.mouse.wheel));
      if (input.hit('KeyR')) this.startReload();
    }

    // --- switching ---------------------------------------------------------------
    if (this.switching) {
      const s = this.switching; s.t += dt / 0.2;
      if (!s.swapped && s.t >= 1) { for (const k in this.models) this.models[k].root.visible = k === s.to; this.current = s.to; s.swapped = true; }
      this.lowered = s.swapped ? Math.max(0, 2 - s.t) : Math.min(1, s.t);
      if (s.t >= 2) { this.switching = null; this.lowered = 0; }
    }

    // --- reloading ----------------------------------------------------------------
    if (this.reload) {
      const r = this.reload; r.t += dt;
      if (r.shells) {
        if (r.t >= d.reload) {
          r.t = 0;
          if (this.mag < d.mag && this.reserve > 0) { this.mag++; p.inv.ammo[d.ammo]--; game.audio.play('shell'); }
          if (this.mag >= d.mag || this.reserve <= 0) { this.reload = null; this.pumpT = 0; game.audio.play('pump'); }
        }
      } else {
        const k = r.t / r.dur;
        if (r.stage === 0 && k > 0.55) { r.stage = 1; game.audio.play('reloadIn'); }
        if (r.stage === 1 && k > 0.85) { r.stage = 2; game.audio.play('slide'); this.slideT = 0; }
        if (k >= 1) { const need = d.mag - this.mag, take = Math.min(need, this.reserve); this.mag += take; p.inv.ammo[d.ammo] -= take; this.reload = null; }
      }
    }

    // --- firing ---------------------------------------------------------------------
    const trigger = ctl && (d.auto ? input.mouse.left : input.mouse.leftPressed), held = ctl && input.mouse.left;
    const busy = this.switching || (this.reload && !this.reload.shells);
    if (d.charge) {
      if (held && !busy && this.cooldown <= 0 && this.mag > 0) {
        if (!this.charging) { this.charging = true; this.charge = 0; game.audio.play('railCharge'); }
        this.charge += dt / d.charge;
        if (this.charge >= 1) { this.fire(); this.charging = false; this.charge = 0; }
      } else {
        if (this.charging) { this.charging = false; }
        this.charge = Math.max(0, this.charge - dt * 3);
        if (ctl && input.mouse.leftPressed && this.mag <= 0 && !busy) this.dry();
      }
    } else if (trigger && !busy && this.cooldown <= 0) {
      if (this.mag > 0) { if (this.reload) this.reload = null; this.fire(); } else this.dry();
    }
    if (this.mag <= 0 && !this.reload && !this.switching && this.reserve > 0 && this.cooldown <= -0.25) this.startReload();

    this.animate(dt, input, model);
  }

  dry() { this.game.audio.play('empty'); this.cooldown = 0.25; if (this.reserve > 0) this.startReload(); else this.game.hud.notify('Out of ammo', 'warn'); }

  fire() {
    const game = this.game, p = this.player, d = this.def, cam = p.camera;
    this.mag--; this.cooldown = d.cooldown; p.stats.shots++;
    cam.getWorldPosition(_o); _d.copy(p.forward);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const dmgMul = 1 + p.inv.upgrades.damage * 0.15;
    this.models[this.current].root.updateWorldMatrix(true, false);
    this.muzzleWorld.copy(this.models[this.current].muzzle).applyMatrix4(this.models[this.current].root.matrixWorld);
    let anyHit = false, weak = false, kill = false;
    for (let i = 0; i < d.pellets; i++) {
      const sp = (this.spreadNow * Math.PI) / 180, a = Math.random() * 6.2832, rr = Math.sqrt(Math.random()) * sp;
      _e.copy(_d).addScaledVector(_r, Math.cos(a) * rr).addScaledVector(_u, Math.sin(a) * rr).normalize();
      const wh = game.world.raycast(_o, _e, d.range);
      const hits = game.enemies.raycast(_o, _e, wh.t, d.pierce);
      for (const h of hits) {
        const fall = 1 - 0.6 * smooth(d.falloff[0], d.falloff[1], h.t);
        const dmg = d.damage * dmgMul * fall * (h.mult > 1 ? d.headMult : 1);
        _h.copy(_o).addScaledVector(_e, h.t);
        const dead = h.target.takeDamage(dmg, { x: _h.x, y: _h.y, z: _h.z, nx: -_e.x, ny: -_e.y, nz: -_e.z, weak: h.mult > 1, dir: _e });
        anyHit = true; weak = weak || h.mult > 1; kill = kill || dead;
      }
      const stopT = !d.pierce && hits.length ? hits[0].t : wh.t;
      _h.copy(_o).addScaledVector(_e, stopT);
      if (!hits.length || d.pierce) {
        if (wh.kind) {
          game.fx.impact(wh, 'metal', d.tracer);
          if (wh.collider && wh.collider.ref && wh.collider.ref.onShot) wh.collider.ref.onShot(d.damage * dmgMul, wh);
        }
      }
      if (d.pierce) { game.fx.tracer(this.muzzleWorld, _h, d.tracer, 0.05, 0.45, true); game.fx.tracer(this.muzzleWorld, _h, 0xffffff, 0.018, 0.3, true); for (let s = 0; s < 14; s++) { _m.lerpVectors(this.muzzleWorld, _h, Math.random()); game.fx.glow(_m, d.tracer, 0.18, 0.5, 0.6); } }
      else if (i % 2 === 0 || d.pellets === 1) game.fx.tracer(this.muzzleWorld, _h, d.tracer, d.pellets > 1 ? 0.008 : 0.012);
    }
    if (anyHit) { p.stats.hits++; game.hud.hitmarker(weak, kill); }
    game.fx.muzzle(this.muzzleWorld, _d, d.tracer);
    game.audio.play(d.key === 'railgun' ? 'railFire' : d.key);
    game.enemies.noise(p.pos, d.noise, true);
    // recoil: camera kick + viewmodel springs
    const rc = (d.recoil * Math.PI) / 180;
    p.recoilPitch += rc * (p.crouching ? 0.75 : 1); p.recoilYaw += (Math.random() - 0.5) * rc * 0.6; p.pitch += rc * 0.22; p.shake(d.recoil * 0.035); p.fovKick += d.recoil * 0.25;
    this.kickV += 0.9 + d.recoil * 0.42; this.kickRot += 0.05 + d.recoil * 0.028;
    this.bloom = Math.min(d.bloomMax, this.bloom + d.bloom);
    if (d.key === 'shotgun') this.pumpT = -0.22; else if (d.key === 'pistol') this.slideT = 0;
    if (d.key === 'shotgun' && this.mag > 0) setTimeout(() => game.audio.play('pump', { vol: 0.8 }), 240);
    game.objectives.onEvent('shot');
  }

  animate(dt, input, model) {
    const p = this.player, d = this.def;
    // springs
    this.kickV += (-this.kick * 190 - this.kickV * 22) * dt; this.kick += this.kickV * dt;
    this.kickRot += (0 - this.kickRot) * Math.min(1, dt * 11);
    const sens = 0.0009; this.swayX += (clamp(-input.mouse.dx * sens, -0.05, 0.05) - this.swayX) * Math.min(1, dt * 9); this.swayY += (clamp(input.mouse.dy * sens, -0.05, 0.05) - this.swayY) * Math.min(1, dt * 9);
    const bob = p.bobAmt, sprint = p.sprinting ? 1 : 0;
    this.sprintK = (this.sprintK || 0) + (sprint - (this.sprintK || 0)) * Math.min(1, dt * 8);
    const [hx, hy, hz] = model.hip, sk = this.sprintK;
    let x = hx + Math.cos(p.bob) * 0.012 * bob + this.swayX, y = hy + Math.abs(Math.sin(p.bob)) * 0.014 * bob - this.swayY + Math.sin(this.idleT * 1.4) * 0.003 - p.landDip * 0.3;
    let z = hz + this.kick * 0.1, rx = this.kickRot + this.swayY * 0.8, ry = this.swayX * 1.4, rz = this.swayX * -1.2 + p.roll * 1.5;
    x += sk * -0.06; y += sk * -0.06; ry += sk * 0.6; rx += sk * -0.25 + Math.sin(p.bob) * 0.03 * sk;
    // vertical velocity lag
    y += clamp(-p.vel.y * 0.004, -0.03, 0.03);
    // lower for switch
    y -= this.lowered * 0.34; rx -= this.lowered * 0.9;
    // reload choreography
    const parts = model.parts;
    if (parts.mag) parts.mag.position.y = parts.mag.userData.y0 ?? (parts.mag.userData.y0 = parts.mag.position.y);
    if (this.reload && !this.reload.shells) {
      const k = this.reload.t / this.reload.dur, tilt = smooth(0, 0.18, k) * (1 - smooth(0.8, 1, k));
      rz += tilt * 0.55; rx += tilt * 0.32; y -= tilt * 0.05; x -= tilt * 0.04;
      if (parts.mag) { const out = smooth(0.12, 0.3, k) * (1 - smooth(0.42, 0.6, k)); parts.mag.position.y = parts.mag.userData.y0 - out * 0.4; parts.mag.visible = !(k > 0.3 && k < 0.42); }
    } else if (this.reload && this.reload.shells) {
      const k = this.reload.t / d.reload, dip = Math.sin(k * Math.PI);
      rz += 0.35; rx += 0.18 + dip * 0.08; y -= 0.03 + dip * 0.02;
      if (parts.pump) parts.pump.position.z = -0.3 + dip * 0.02;
    } else if (parts.mag) parts.mag.visible = true;
    if (parts.pump && this.pumpT > -1) {
      this.pumpT += dt; const k = this.pumpT / 0.32;
      if (k >= 0) parts.pump.position.z = -0.3 + Math.sin(clamp(k, 0, 1) * Math.PI) * 0.1;
      if (k >= 1) { this.pumpT = -1; parts.pump.position.z = -0.3; }
    }
    if (parts.slide && this.slideT > -1) {
      this.slideT += dt; const k = this.slideT / 0.12; parts.slide.position.z = -0.02 + Math.sin(clamp(k, 0, 1) * Math.PI) * 0.045; if (k >= 1) { this.slideT = -1; parts.slide.position.z = -0.02; }
    }
    if (model.coilMat) {
      const c = this.charge; model.coilMat.color.setRGB(0.25 + c * 3.5, 0.16 + c * 2.0, 0.5 + c * 5.5);
      x += (Math.random() - 0.5) * 0.006 * c; y += (Math.random() - 0.5) * 0.006 * c;
      parts.coils.children.forEach((m, i) => { if (i < 6) m.scale.setScalar(1 + c * 0.25 * Math.sin(this.idleT * 30 + i)); });
    }
    this.pivot.position.set(x, y, z); this.pivot.rotation.set(rx, ry, rz);
  }
}
