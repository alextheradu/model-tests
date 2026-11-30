// First-person player controller: swept AABB movement against the world,
// sprint / crouch / jump, camera feel (bob, sway, recoil, trauma shake),
// vitals (health, regenerating shield, stamina) and inventory.

import * as THREE from 'three';
import { PLAYER, AMMO_MAX, WEAPONS } from '../core/config.js';
import { WeaponSystem } from './weapons.js';

const EPS = 0.001, STEP_UP = 0.46;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Player {
  constructor(game) {
    this.game = game; this.camera = game.camera;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.forward = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.height = PLAYER.standH; this.crouching = false; this.onGround = true; this.sprinting = false;
    this.maxHp = PLAYER.maxHp; this.hp = this.maxHp; this.maxShield = PLAYER.maxShield; this.shield = this.maxShield; this.stamina = PLAYER.staminaMax;
    this.sinceHit = 99; this.exhausted = false; this.dead = false; this.frozen = false;
    this.inv = {
      weapons: { pistol: true }, ammo: { cells: 36, shells: 0, rounds: 0, slugs: 0 }, mags: { pistol: 12, shotgun: 6, rifle: 36, railgun: 3 },
      medkits: 1, scrap: 0, cells: 0, keys: {}, notes: {}, upgrades: { damage: 0, armor: 0, shield: 0, stamina: 0 },
    };
    this.stats = { shots: 0, hits: 0, kills: 0, damageTaken: 0, time: 0, scrap: 0, secrets: 0 };
    this.bob = 0; this.bobAmt = 0; this.stepDist = 0; this.landDip = 0; this.recoilPitch = 0; this.recoilYaw = 0; this.trauma = 0; this.roll = 0; this.fovKick = 0;
    this.visibility = 1; this.flashOn = false; this.regenT = 0;
    this.blk = [];
    // flashlight rides on the camera
    // placed just ahead of the viewmodel so the beam never washes out the weapon
    this.flash = new THREE.SpotLight(0xdcebff, 0, 36, 0.52, 0.6, 1.05);
    this.flash.position.set(0.04, -0.07, -0.29); this.flash.target.position.set(0.02, -0.07, -1.3);
    this.flash.shadow.mapSize.set(1024, 1024); this.flash.shadow.bias = -0.0012; this.flash.shadow.normalBias = 0.035; this.flash.shadow.camera.near = 0.25; this.flash.shadow.camera.far = 30;
    this.camera.add(this.flash, this.flash.target);
    this.weapons = new WeaponSystem(game, this);
  }

  spawn(x, z, yaw) { this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.height = PLAYER.standH; this.crouching = false; this.onGround = true; this.syncCamera(0); }

  overlaps(b, r, h) {
    const p = this.pos;
    return p.x + r > b.minX + EPS && p.x - r < b.maxX - EPS && p.z + r > b.minZ + EPS && p.z - r < b.maxZ - EPS && p.y + h > b.minY + EPS && p.y < b.maxY - EPS;
  }
  blocked(r, h) {
    const p = this.pos; this.game.world.blockers(p.x - r, p.y, p.z - r, p.x + r, p.y + h, p.z + r, this.blk);
    for (const b of this.blk) if (this.overlaps(b, r, h)) return true;
    return false;
  }
  moveAxis(axis, delta) {
    if (delta === 0) return;
    const p = this.pos, r = PLAYER.radius, h = this.height, world = this.game.world;
    p[axis] += delta;
    world.blockers(p.x - r, p.y, p.z - r, p.x + r, p.y + h, p.z + r, this.blk);
    for (const b of this.blk) {
      if (!this.overlaps(b, r, h)) continue;
      if (axis === 'y') {
        if (delta < 0) { p.y = b.maxY; this.onGround = true; } else p.y = b.minY - h - EPS;
        this.vel.y = 0;
      } else {
        // small ledges are climbed automatically
        if (this.wasGround && !b.wall && !b.ceil && b.maxY - p.y <= STEP_UP && b.maxY > p.y) {
          const oy = p.y; p.y = b.maxY + EPS;
          if (!this.blocked(r, h)) { this.landDip = Math.max(this.landDip, 0.05); return; }   // lifted clear of everything
          p.y = oy; world.blockers(p.x - r, p.y, p.z - r, p.x + r, p.y + h, p.z + r, this.blk);
        }
        if (b.ceil && !this.crouching) this.game.hint('crouch', 'Low clearance: hold C to crouch through crawlways');
        if (axis === 'x') p.x = delta > 0 ? b.minX - r - EPS : b.maxX + r + EPS; else p.z = delta > 0 ? b.minZ - r - EPS : b.maxZ + r + EPS;
        this.vel[axis] = 0;
      }
    }
  }

  update(dt, input) {
    const game = this.game, S = game.settings.data, world = game.world;
    this.stats.time += dt; this.sinceHit += dt;
    if (this.dead) { this.syncCamera(dt); return; }
    const ctl = !this.frozen;

    // --- look ---------------------------------------------------------------
    if (ctl) {
      const sens = 0.0022 * S.sensitivity;
      this.yaw -= input.mouse.dx * sens; this.pitch -= input.mouse.dy * sens * (S.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.5, 1.5);
    }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);

    // --- crouch ---------------------------------------------------------------
    const wantCrouch = ctl && input.key('KeyC');      // Ctrl is avoided on purpose: Ctrl+W would close the tab
    if (wantCrouch) this.crouching = true;
    else if (this.crouching) { const h = this.height; this.height = PLAYER.standH; if (!this.blocked(PLAYER.radius, PLAYER.standH)) this.crouching = false; this.height = h; }
    const targetH = this.crouching ? PLAYER.crouchH : PLAYER.standH;
    if (this.height !== targetH) {
      const nh = this.height + clamp(targetH - this.height, -dt * 5, dt * 5), old = this.height; this.height = nh;
      if (nh > old && this.blocked(PLAYER.radius, nh)) this.height = old;
    }

    // --- wish direction -------------------------------------------------------
    let fx = 0, fz = 0;
    if (ctl) { if (input.key('KeyW')) fz -= 1; if (input.key('KeyS')) fz += 1; if (input.key('KeyA')) fx -= 1; if (input.key('KeyD')) fx += 1; }
    const moving = fx !== 0 || fz !== 0; const il = moving ? 1 / Math.hypot(fx, fz) : 0; fx *= il; fz *= il;
    const wx = fx * cy + fz * sy, wz = -fx * sy + fz * cy;
    const wantSprint = ctl && input.key('ShiftLeft') && moving && fz < 0 && !this.crouching && !this.exhausted;
    this.sprinting = wantSprint && this.onGround;
    const staMax = PLAYER.staminaMax + this.inv.upgrades.stamina * 30;
    if (this.sprinting) { this.stamina -= PLAYER.staminaDrain * dt; this.regenT = 0.7; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.regenT -= dt; if (this.regenT <= 0) this.stamina = Math.min(staMax, this.stamina + PLAYER.staminaRegen * dt); if (this.stamina > 28) this.exhausted = false; }
    const speed = this.crouching ? PLAYER.crouch : this.sprinting || (wantSprint && !this.onGround) ? PLAYER.sprint : PLAYER.walk;

    // --- acceleration ----------------------------------------------------------
    const v = this.vel;
    if (this.onGround) {
      const dvx = wx * speed - v.x, dvz = wz * speed - v.z, dl = Math.hypot(dvx, dvz), max = (moving ? PLAYER.accelGround : PLAYER.accelGround * 0.75) * dt;
      if (dl <= max) { v.x += dvx; v.z += dvz; } else { v.x += (dvx / dl) * max; v.z += (dvz / dl) * max; }
    } else if (moving) {
      const dvx = wx * speed - v.x, dvz = wz * speed - v.z, dl = Math.hypot(dvx, dvz), max = PLAYER.accelAir * dt;
      if (dl <= max) { v.x += dvx; v.z += dvz; } else { v.x += (dvx / dl) * max; v.z += (dvz / dl) * max; }
    }
    if (ctl && input.hit('Space') && this.onGround && !this.crouching) {
      v.y = PLAYER.jump; this.onGround = false; game.audio.play('jump'); game.enemies.noise(this.pos, 5);
    }
    v.y -= PLAYER.gravity * dt;

    // --- integrate with collision ------------------------------------------------
    const wasGround = this.onGround, fallV = v.y;
    this.wasGround = wasGround; this.onGround = false;
    this.moveAxis('x', v.x * dt); this.moveAxis('z', v.z * dt); this.moveAxis('y', v.y * dt);
    if (this.pos.y <= 0) { this.pos.y = 0; v.y = 0; this.onGround = true; }
    if (this.onGround && !wasGround && fallV < -4) {
      this.landDip = Math.min(0.28, -fallV * 0.022); game.audio.play('land', { vol: clamp(-fallV / 9, 0.3, 1) }); game.enemies.noise(this.pos, 9);
      if (fallV < -13) this.damage((-fallV - 13) * 6, null);
    }

    // --- footsteps / head bob -----------------------------------------------------
    const hs = Math.hypot(v.x, v.z);
    if (this.onGround && hs > 0.6) {
      this.bob += dt * hs * 1.75; this.bobAmt += (Math.min(1, hs / PLAYER.walk) - this.bobAmt) * Math.min(1, dt * 8);
      this.stepDist += hs * dt;
      const stride = this.sprinting ? 2.5 : this.crouching ? 1.6 : 2.1;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        game.audio.play('step', { vol: this.crouching ? 0.22 : this.sprinting ? 0.95 : 0.6, pitch: this.sprinting ? 1.1 : 0.95 });
        if (!this.crouching) game.enemies.noise(this.pos, this.sprinting ? 13 : 6.5);
      }
    } else this.bobAmt += (0 - this.bobAmt) * Math.min(1, dt * 8);
    this.roll += ((-fx * 0.02 * Math.min(1, hs / 3)) - this.roll) * Math.min(1, dt * 7);

    // --- vitals ---------------------------------------------------------------------
    const shieldMax = this.maxShield + this.inv.upgrades.shield * 25;
    if (this.sinceHit > PLAYER.shieldDelay && this.shield < shieldMax) {
      if (this.shield === 0) game.audio.play('shieldUp', { vol: 0.5 });
      this.shield = Math.min(shieldMax, this.shield + PLAYER.shieldRate * dt);
    }
    if (ctl && input.hit('KeyQ')) this.useMedkit();
    if (ctl && input.hit('KeyF')) { this.flashOn = !this.flashOn; game.audio.play('tick', { pitch: this.flashOn ? 1.2 : 0.8 }); }
    this.flash.intensity += ((this.flashOn ? 36 * (0.97 + 0.03 * Math.sin(this.stats.time * 47)) : 0) - this.flash.intensity) * Math.min(1, dt * 18);
    // stealth: how visible the player is to robot optics
    const lum = world ? world.luminanceAt(this.pos.x, this.pos.z) : 1;
    this.visibility = clamp(0.3 + lum * 1.1, 0.3, 1) * (this.crouching ? 0.62 : 1) + (this.flashOn ? 0.22 : 0) + (this.sprinting ? 0.1 : 0);

    this.weapons.update(dt, input, ctl);
    this.syncCamera(dt);
  }

  syncCamera(dt) {
    const S = this.game.settings.data, cam = this.camera;
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 9); this.recoilYaw += (0 - this.recoilYaw) * Math.min(1, dt * 9);
    this.landDip += (0 - this.landDip) * Math.min(1, dt * 7); this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const bobOn = S.headBob ? this.bobAmt : 0, t = this.stats.time, sh = this.trauma * this.trauma;
    const bx = Math.cos(this.bob) * 0.022 * bobOn, by = Math.sin(this.bob * 2) * 0.03 * bobOn;
    const deadDrop = this.dead ? Math.min(1, this.deadT || 0) : 0;
    this.eye.set(this.pos.x, this.pos.y + this.height - PLAYER.eyeDrop - this.landDip + by - deadDrop * (this.height - 0.35), this.pos.z);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    cam.position.set(this.eye.x + bx * cy, this.eye.y, this.eye.z - bx * sy);
    cam.rotation.order = 'YXZ';
    cam.rotation.y = this.yaw + this.recoilYaw + (Math.sin(t * 61) + Math.sin(t * 37.3)) * 0.012 * sh;
    cam.rotation.x = clamp(this.pitch + this.recoilPitch + (Math.sin(t * 53) + Math.sin(t * 41.7)) * 0.012 * sh, -1.55, 1.55);
    cam.rotation.z = this.roll + Math.sin(t * 47) * 0.02 * sh + deadDrop * 0.9;
    const fovT = S.fov + (this.sprinting ? 7 : 0) + this.fovKick; this.fovKick += (0 - this.fovKick) * Math.min(1, dt * 8);
    if (Math.abs(cam.fov - fovT) > 0.05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
    cam.getWorldDirection(this.forward);
    if (this.dead) this.deadT = (this.deadT || 0) + dt * 1.4;
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  center(out) { return out.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }

  damage(amount, from) {
    if (this.dead) return;
    amount *= 1 - this.inv.upgrades.armor * 0.12;
    if (this.game.invulnerable) { this.stats.damageTaken += amount; return; }
    this.sinceHit = 0; this.stats.damageTaken += amount;
    const game = this.game;
    if (this.shield > 0) {
      const a = Math.min(this.shield, amount); this.shield -= a; amount -= a; game.postfx.state.shield = 1;
      if (this.shield <= 0) game.audio.play('shieldBreak'); else game.audio.play('shieldHit', { vol: 0.7 });
    }
    if (amount > 0) { this.hp -= amount; game.postfx.state.damage = Math.min(1, game.postfx.state.damage + 0.35 + amount / 40); game.audio.play('hurt', { vol: 0.8 }); }
    this.shake(0.25 + amount / 60);
    if (from) game.hud.damageFrom(Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - (this.yaw + Math.PI));
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deadT = 0; game.onPlayerDeath(); }
    else if (this.hp < 30 && Math.random() < 0.25) game.director.taunt('lowhp');
  }
  useMedkit() {
    if (this.inv.medkits <= 0 || this.hp >= this.maxHp) { this.game.audio.play('deny', { vol: 0.5 }); return; }
    this.inv.medkits--; this.hp = Math.min(this.maxHp, this.hp + 55); this.game.audio.play('heal'); this.game.hud.notify('Medkit applied  +55', 'good');
    this.game.postfx.state.shield = 0.6;
  }
  addAmmo(type, n) { const before = this.inv.ammo[type]; this.inv.ammo[type] = Math.min(AMMO_MAX[type], before + n); return this.inv.ammo[type] - before; }

  serialize() {
    return { hp: this.hp, maxHp: this.maxHp, shield: this.shield, inv: JSON.parse(JSON.stringify(this.inv)), stats: { ...this.stats }, weapon: this.weapons.current, flash: this.flashOn, pos: [this.pos.x, this.pos.z, this.yaw] };
  }
  restore(s) {
    this.hp = s.hp; this.maxHp = s.maxHp; this.shield = s.shield; this.inv = JSON.parse(JSON.stringify(s.inv)); Object.assign(this.stats, s.stats);
    this.flashOn = !!s.flash; this.weapons.equip(s.weapon && this.inv.weapons[s.weapon] ? s.weapon : 'pistol', true);
  }
}
export { WEAPONS };
