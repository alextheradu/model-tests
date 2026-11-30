// ECHO: the station intelligence. A three-phase encounter.
//   Phase 1  Core is shielded by three relay nodes; destroy them under fire.
//   Phase 2  Core exposed: aimed volleys plus a sweeping cutting beam that
//            must be dodged by breaking line of sight or circling in close.
//   Phase 3  Below half integrity: floor shockwaves (jump them), homing
//            salvos, faster beams and heavier reinforcements.

import * as THREE from 'three';
import { Kit } from '../world/geokit.js';
import { BOSS } from '../core/config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const RED = 0xff2a44;

class RelayNode {
  constructor(boss, d) {
    this.boss = boss; this.game = boss.game; this.d = d; this.hp = BOSS.nodeHp; this.dead = false; this.blastable = true;
    this.pos = new THREE.Vector3(d.x, 2.0, d.z);
    const k = new Kit();
    k.cyl(0.5, 0.3, 0, 0.15, 0, 'dark', { seg: 12 }); k.cyl(0.34, 1.5, 0, 1.0, 0, 'armor', { seg: 8, r2: 0.2, color: 0x5a3038 }); k.tor(0.36, 0.04, 0, 0.5, 0, 'hazard', { axis: 'y', seg: 14 });
    for (let i = 0; i < 3; i++) k.box(0.06, 0.7, 0.3, Math.cos(i * 2.094) * 0.34, 1.7, Math.sin(i * 2.094) * 0.34, 'chrome', { ry: -i * 2.094, rz: 0.25 });
    this.group = k.toGroup(this.game.commonM); this.group.position.set(d.x, 0, d.z); this.game.entityGroup.add(this.group);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(3) }); this.mat.userData = { noShadow: true };
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), this.mat); this.crystal.position.y = 2.15; this.group.add(this.crystal);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(2.2), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.beam.geometry.rotateX(Math.PI / 2); this.beam.frustumCulled = false; this.game.entityGroup.add(this.beam);
    this.spheres = [{ x: d.x, y: 2.15, z: d.z, r: 0.5, mult: 1 }, { x: d.x, y: 1.1, z: d.z, r: 0.42, mult: 1 }];
    this.collider = this.game.world.addCollider({ minX: d.x - 0.4, maxX: d.x + 0.4, minZ: d.z - 0.4, maxZ: d.z + 0.4, minY: 0, maxY: 1.8, kind: 'prop' });
  }
  takeDamage(dmg, hit) {
    if (this.dead || !this.boss.active) return false;
    this.hp -= dmg; this.game.fx.impact(hit, 'robot', 0xff6080); this.game.audio.play('weakHit', { pos: this.pos });
    if (this.hp <= 0) {
      this.dead = true; this.crystal.visible = false; this.beam.visible = false;
      this.game.fx.explosion(this.pos, 2.6, RED); this.game.audio.play('explosion', { pos: this.pos, vol: 0.8 }); this.game.player.shake(0.35);
      this.game.world.emitters.push({ kind: 'sparks', x: this.d.x, y: 1.9, z: this.d.z, rate: 1 });
      this.boss.onNodeDown(); return true;
    }
    return false;
  }
  update(dt, t) {
    if (this.dead) return;
    this.crystal.rotation.y += dt * 2; this.crystal.position.y = 2.15 + Math.sin(t * 2 + this.d.id) * 0.08;
    const k = this.hp / BOSS.nodeHp; this.mat.color.set(RED).multiplyScalar((1.6 + 1.8 * k) * (this.boss.active ? 1 : 0.3));
    this.beam.visible = this.boss.active && this.boss.phase === 1;
    if (this.beam.visible) { _a.set(this.d.x, 2.15, this.d.z); _b.copy(this.boss.pos); this.beam.position.lerpVectors(_a, _b, 0.5); this.beam.lookAt(_b); this.beam.scale.set(1 + Math.sin(t * 20) * 0.3, 1 + Math.sin(t * 20) * 0.3, _a.distanceTo(_b)); }
  }
  remove() { this.game.entityGroup.remove(this.group, this.beam); this.collider.active = false; }
}

export class Boss {
  constructor(game, arena, nodes) {
    this.game = game; this.arena = arena; this.maxHp = BOSS.hp; this.hp = this.maxHp; this.phase = 1; this.active = false; this.dead = false; this.dying = 0; this.blastable = false;
    this.pos = new THREE.Vector3(arena.x, 4.7, arena.z); this.yaw = 0; this.t = 0;
    this.group = new THREE.Group(); this.group.position.copy(this.pos); game.entityGroup.add(this.group);
    const M = game.commonM, k = new Kit();
    k.sph(1.25, 0, 0, 0, 'armor', { seg: 22, color: 0x3a2a30 }); k.tor(0.62, 0.1, 0, 0, 1.08, 'chrome', { seg: 24 }); k.tor(0.9, 0.06, 0, 0, 0.86, 'dark', { seg: 24 });
    for (let i = 0; i < 8; i++) { const a = i * 0.7854; k.box(0.5, 1.5, 0.16, Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3, 'armor', { ry: -a + 1.5708, color: 0x6a2c34 }); k.box(0.1, 1.1, 0.2, Math.cos(a + 0.39) * 1.28, 0, Math.sin(a + 0.39) * 1.28, 'dark', { ry: -a - 0.39 + 1.5708 }); }
    k.cyl(0.6, 0.5, 0, 1.3, 0, 'dark', { seg: 12, r2: 0.3 }); k.cyl(0.7, 0.6, 0, -1.3, 0, 'dark', { seg: 12 });
    this.core = k.toGroup(M); this.group.add(this.core);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(0.6) }); this.eyeMat.userData = { noShadow: true };
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 14), this.eyeMat); eye.position.z = 0.9; eye.scale.z = 0.6; this.core.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshBasicMaterial({ color: 0x050002 })); pupil.position.z = 1.2; pupil.scale.z = 0.3; this.core.add(pupil);
    this.rings = [2.0, 2.45, 2.9].map((R, i) => {
      const r = new Kit(); r.tor(R, 0.07, 0, 0, 0, 'chrome', { axis: 'y', seg: 44 });
      for (let j = 0; j < 6; j++) { const a = j * 1.047; r.box(0.34, 0.2, 0.2, Math.cos(a) * R, 0, Math.sin(a) * R, 'dark', { ry: -a }); r.box(0.2, 0.06, 0.22, Math.cos(a) * R, 0, Math.sin(a) * R, 'glow', { ry: -a, color: RED }); }
      const g = r.toGroup(M); g.rotation.set(i * 1.1, 0, i * 0.7); this.group.add(g); return g;
    });
    // umbilical to the floor
    const tk = new Kit(); tk.cyl(2.0, 0.3, 0, 0.15, 0, 'dark', { seg: 24 }); tk.tor(2.0, 0.07, 0, 0.3, 0, 'hazard', { axis: 'y', seg: 30 });
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; tk.cyl(0.09, 3.6, Math.cos(a) * 0.5, 1.9, Math.sin(a) * 0.5, i % 2 ? 'rubber' : 'dark', { seg: 6, rz: Math.cos(a) * 0.12, rx: -Math.sin(a) * 0.12 }); }
    tk.cyl(0.14, 3.4, 0, 1.9, 0, 'glow', { seg: 8, color: 0x5a0a18 });
    this.tether = tk.toGroup(M); this.tether.position.set(arena.x, 0, arena.z); game.entityGroup.add(this.tether);
    game.world.addCollider({ minX: arena.x - 1.7, maxX: arena.x + 1.7, minZ: arena.z - 1.7, maxZ: arena.z + 1.7, minY: 0, maxY: 0.3, kind: 'prop' });
    // shield bubble
    this.shieldU = { uTime: { value: 0 }, uHit: { value: 0 }, uOn: { value: 1 } };
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(3.4, 40, 28), new THREE.ShaderMaterial({
      uniforms: this.shieldU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform float uTime, uHit, uOn; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.2);
          vec2 g=vec2(atan(vP.z,vP.x)*5.0, vP.y*2.2+uTime*0.6); float hex=smoothstep(0.42,0.5,abs(fract(g.x)-0.5))+smoothstep(0.42,0.5,abs(fract(g.y)-0.5));
          float a=(f*0.9+hex*0.16+uHit*0.6)*uOn; gl_FragColor=vec4(vec3(1.0,0.16,0.3)*a*1.6, a); }`,
    }));
    this.group.add(this.shield);
    // cutting beam
    this.beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), this.beamMat); this.beamMesh.geometry.rotateX(Math.PI / 2); this.beamMesh.visible = false; this.beamMesh.frustumCulled = false; game.entityGroup.add(this.beamMesh);
    this.waveMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a30).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.waveMesh.rotation.x = Math.PI / 2; this.waveMesh.visible = false; game.entityGroup.add(this.waveMesh);

    this.nodes = nodes.map((n) => new RelayNode(this, n));
    this.spheres = [{ x: 0, y: 0, z: 0, r: 1.4, mult: 1 }, { x: 0, y: 0, z: 0, r: 0.58, mult: 2 }];
    game.enemies.extra.push(this, ...this.nodes);
    this.volleyT = 2.5; this.summonT = 9; this.beam = null; this.beamCD = 6; this.wave = null; this.waveCD = 5; this.hintT = 0; this.light = { x: 0, y: 0, z: 0 };
  }
  get nodesAlive() { return this.nodes.filter((n) => !n.dead).length; }

  activate() {
    if (this.active) return; this.active = true; const g = this.game;
    g.audio.play('bossRoar'); g.audio.setMusic('boss'); g.audio.setIntensity(1); g.player.shake(0.6); g.postfx.state.glitch = 1;
    g.director.taunt('boss'); g.hud.banner('ECHO', 'CORE INTELLIGENCE  //  DESTROY THE RELAY NODES'); g.world.surge = 1.2;
  }
  onNodeDown() {
    const n = this.nodesAlive, g = this.game;
    if (n > 0) { g.hud.notify(`Relay node destroyed  (${n} remaining)`, 'good'); this.shieldU.uHit.value = 1; return; }
    this.phase = 2; g.audio.play('shieldBreak'); g.audio.play('bossRoar', { pitch: 1.3 }); g.postfx.state.glitch = 1; g.player.shake(0.6);
    g.hud.banner('SHIELD DOWN', 'TARGET THE EYE'); g.director.taunt('bossPhase', 0); this.beamCD = 3.5; g.world.surge = 1;
  }
  takeDamage(dmg, hit) {
    if (this.dead || this.dying > 0 || !this.active) return false; const g = this.game;
    if (this.phase === 1) {
      this.shieldU.uHit.value = 1; g.fx.sparks(hit, 5, RED, 4, { x: hit.nx, y: hit.ny, z: hit.nz }, 0.8); g.audio.play('shieldHit', { pos: this.pos, vol: 0.6 });
      if (this.hintT <= 0) { this.hintT = 6; g.hud.notify('Core shielded: destroy the three relay nodes', 'warn'); }
      return false;
    }
    this.hp -= dmg; g.fx.impact(hit, 'robot', hit.weak ? 0xfff0a0 : 0xff6080); g.audio.play(hit.weak ? 'weakHit' : 'robotHit', { pos: this.pos }); this.flash = 1;
    if (this.phase === 2 && this.hp < this.maxHp * 0.5) {
      this.phase = 3; g.audio.play('bossRoar', { pitch: 0.8 }); g.postfx.state.glitch = 1; g.player.shake(0.8); g.hud.banner('CRITICAL DAMAGE', 'ECHO IS DESTABILISING'); g.director.taunt('bossPhase', 1); this.waveCD = 2; g.world.surge = 1.5;
    }
    if (this.hp <= 0) { this.hp = 0; this.dying = 0.001; this.beam = null; this.beamMesh.visible = false; this.wave = null; this.waveMesh.visible = false; g.audio.play('bossRoar', { pitch: 0.6 }); g.director.taunt('bossDead'); g.audio.setMusic('none'); return true; }
    return false;
  }

  update(dt) {
    const g = this.game, p = g.player, A = this.arena; this.t += dt; const t = this.t;
    this.hintT -= dt; this.flash = Math.max(0, (this.flash || 0) - dt * 5);
    for (const n of this.nodes) n.update(dt, t);
    this.shieldU.uTime.value = t; this.shieldU.uHit.value = Math.max(0, this.shieldU.uHit.value - dt * 3);
    this.shieldU.uOn.value += ((this.phase === 1 ? (this.active ? 1 : 0.35) : 0) - this.shieldU.uOn.value) * Math.min(1, dt * 3); this.shield.visible = this.shieldU.uOn.value > 0.01;
    const speed = this.active ? (this.phase === 3 ? 1.7 : 1) : 0.2;
    this.rings.forEach((r, i) => { r.rotation.x += dt * (0.5 + i * 0.3) * speed; r.rotation.y += dt * (0.8 - i * 0.2) * speed; });

    if (this.dying > 0) {
      this.dying += dt; const k = this.dying / 3.6;
      this.group.position.set(this.pos.x + rnd(-0.1, 0.1) * k * 3, this.pos.y - k * k * 2.2, this.pos.z + rnd(-0.1, 0.1) * k * 3);
      this.eyeMat.color.set(RED).multiplyScalar(Math.random() * 5);
      if (Math.random() < dt * 9) { _a.set(this.pos.x + rnd(-2.4, 2.4), this.group.position.y + rnd(-1.5, 1.5), this.pos.z + rnd(-2.4, 2.4)); g.fx.explosion(_a, 1.6, Math.random() < 0.5 ? RED : 0xff9040); g.audio.play('explosion', { pos: _a, vol: 0.5 }); p.shake(0.25); }
      g.postfx.state.glitch = Math.max(g.postfx.state.glitch, k * 0.8);
      if (this.dying >= 3.6) this.finish();
      return;
    }
    if (!this.active) {
      this.eyeMat.color.set(RED).multiplyScalar(0.5 + 0.2 * Math.sin(t * 1.4));
      const room = g.world.roomAt(p.pos.x, p.pos.z); if (room && room.id === A.room && Math.hypot(p.pos.x - A.x, p.pos.z - A.z) < A.half - 3) this.activate();
      return;
    }
    // hover drift and tracking
    const drift = this.phase === 3 ? 2.6 : 1.4;
    this.pos.set(A.x + Math.sin(t * 0.31) * drift, 4.7 + Math.sin(t * 0.9) * 0.3 - (this.wave && this.wave.windup > 0 ? (1 - this.wave.windup / 0.8) * 1.2 : 0), A.z + Math.sin(t * 0.47 + 1) * drift);
    this.group.position.copy(this.pos);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz);
    this.yaw += clamp(angDiff(this.yaw, want), -1.5 * dt, 1.5 * dt);
    const pitch = Math.atan2(this.pos.y - (p.pos.y + 1.2), dist);
    this.core.rotation.set(pitch * 0.9, this.yaw, 0, 'YXZ');
    const fx = Math.sin(this.yaw) * Math.cos(pitch), fy = -Math.sin(pitch), fz = Math.cos(this.yaw) * Math.cos(pitch);
    const s0 = this.spheres[0], s1 = this.spheres[1]; s0.x = this.pos.x; s0.y = this.pos.y; s0.z = this.pos.z; s1.x = this.pos.x + fx * 1.0; s1.y = this.pos.y + fy * 1.0; s1.z = this.pos.z + fz * 1.0;
    const pulse = this.beam ? 5 : 2.2 + Math.sin(t * 5) * 0.5 + this.flash * 4;
    this.eyeMat.color.set(this.phase === 3 ? 0xff5a20 : RED).multiplyScalar(pulse);
    g.audio.loop('boss', this.pos, 'boss'); g.lights.flash(_a.set(this.pos.x + fx * 1.6, this.pos.y + fy * 1.6, this.pos.z + fz * 1.6), RED, 30 + pulse * 6, 0.1);
    if (p.dead) return;

    // --- volleys ---------------------------------------------------------------
    this.volleyT -= dt;
    if (this.volleyT <= 0 && !this.beam) {
      const n = this.phase === 1 ? 3 : this.phase === 2 ? 5 : 7; this.volleyT = this.phase === 1 ? 2.6 : this.phase === 2 ? 2.2 : 1.7;
      _a.set(s1.x + fx * 0.5, s1.y + fy * 0.5, s1.z + fz * 0.5); p.center(_b).sub(_a).normalize();
      _c.crossVectors(_b, Y).normalize();
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.11, dir = new THREE.Vector3().copy(_b).addScaledVector(_c, off).addScaledVector(Y, rnd(-0.03, 0.03)).normalize();
        g.projectiles.spawn(_a, dir, this.phase === 3 ? 19 : 16, 13, this.phase === 3 ? 0xff7a30 : RED, 0.2, { homing: this.phase === 3 && i % 2 === 0 ? 0.8 : 0, life: 4 });
      }
      g.audio.play('heavyLaser', { pos: this.pos, pitch: 0.7 });
    }
    // --- reinforcements ----------------------------------------------------------
    this.summonT -= dt;
    if (this.summonT <= 0) {
      this.summonT = this.phase === 1 ? 13 : this.phase === 2 ? 17 : 15;
      if (g.enemies.list.length < 4) {
        const types = this.phase === 1 ? ['crawler', 'crawler'] : this.phase === 2 ? ['drone', 'crawler'] : ['enforcer', 'drone'];
        for (const type of types) {
          const a = rnd(0, 6.28), r = A.half - 3, pos = g.world.nav.nearestFree(A.x + Math.cos(a) * r, A.z + Math.sin(a) * r, { clearance: type === 'enforcer' ? 2 : 1, crawl: false });
          if (!pos) continue; const e = g.enemies.spawn(type, pos[0] + 0.5, pos[1] + 0.5, {}); e.lastKnown.copy(p.pos); e.enterCombat(true);
          g.fx.explosion(_a.set(pos[0] + 0.5, 1, pos[1] + 0.5), 1.4, 0x8050ff); g.audio.play('shieldUp', { pos: _a });
        }
      }
    }
    // --- cutting beam -------------------------------------------------------------
    if (this.phase >= 2) {
      if (!this.beam) {
        this.beamCD -= dt;
        if (this.beamCD <= 0) { const dir = Math.random() < 0.5 ? 1 : -1; this.beam = { charge: 1.3, angle: Math.atan2(p.pos.x - A.x, p.pos.z - A.z) - dir * 1.3, dir, left: this.phase === 3 ? 5.2 : 4.2, radius: Math.max(4, Math.hypot(p.pos.x - A.x, p.pos.z - A.z)), hitT: 0 }; g.audio.play('bossCharge', { pos: this.pos }); }
      } else {
        const b = this.beam, pr = Math.max(3.2, Math.hypot(p.pos.x - A.x, p.pos.z - A.z)); b.radius += clamp(pr - b.radius, -6 * dt, 6 * dt); b.hitT -= dt;
        _a.set(s1.x, s1.y, s1.z); _b.set(A.x + Math.sin(b.angle) * b.radius * 1.5, 0.05, A.z + Math.cos(b.angle) * b.radius * 1.5);
        _c.subVectors(_b, _a); const len = _c.length(); _c.multiplyScalar(1 / len);
        const hit = g.world.raycast(_a, _c, len); _b.copy(_a).addScaledVector(_c, hit.t);
        this.beamMesh.visible = true; this.beamMesh.position.lerpVectors(_a, _b, 0.5); this.beamMesh.lookAt(_b);
        if (b.charge > 0) {
          b.charge -= dt; const w = 0.02 + 0.02 * Math.sin(t * 40); this.beamMesh.scale.set(w, w, hit.t); this.beamMat.color.set(RED).multiplyScalar(1.2);
          if (b.charge <= 0) g.audio.play('bossBeam', { pos: this.pos });
        } else {
          b.left -= dt; b.angle += b.dir * (this.phase === 3 ? 1.25 : 1.0) * dt;
          const w = 0.2 + 0.05 * Math.sin(t * 50); this.beamMesh.scale.set(w, w, hit.t); this.beamMat.color.set(0xff5a50).multiplyScalar(5);
          g.fx.sparks(_b, 3, 0xff8060, 5, { x: hit.nx, y: hit.ny, z: hit.nz }, 1); if (Math.random() < dt * 20) g.fx.puff(_b, 1, 0.5, 0.15, 1, 1.2, 0.3); g.lights.flash(_b, 0xff4030, 40, 0.12);
          if (Math.random() < dt * 3) g.audio.play('bossBeam', { pos: _b, vol: 0.5 });
          // distance from the player to the beam segment
          p.center(_c); const ab = new THREE.Vector3().subVectors(_b, _a), tt = clamp(new THREE.Vector3().subVectors(_c, _a).dot(ab) / ab.lengthSq(), 0, 1), near = _a.clone().addScaledVector(ab, tt);
          if (near.distanceTo(_c) < 0.95 && b.hitT <= 0) { b.hitT = 0.45; p.damage(26, this.pos); }
          if (b.left <= 0) { this.beam = null; this.beamMesh.visible = false; this.beamCD = this.phase === 3 ? rnd(4, 6) : rnd(6, 8.5); }
        }
      }
    }
    // --- shockwave ------------------------------------------------------------------
    if (this.phase === 3) {
      if (!this.wave) { this.waveCD -= dt; if (this.waveCD <= 0 && !this.beam) { this.wave = { windup: 0.8, r: 0, hit: false }; g.audio.play('bossCharge', { pos: this.pos, pitch: 1.6 }); } }
      else {
        const w = this.wave;
        if (w.windup > 0) { w.windup -= dt; if (w.windup <= 0) { g.audio.play('shock', { pos: this.pos }); p.shake(0.45); g.fx.ring({ x: A.x, y: 0.2, z: A.z }, 0xff9040, 6, 0.4); } }
        else {
          w.r += dt * 11; this.waveMesh.visible = true; this.waveMesh.position.set(A.x, 0.22, A.z); this.waveMesh.scale.set(w.r, w.r, 1 + Math.sin(t * 30) * 0.2);
          const pr = Math.hypot(p.pos.x - A.x, p.pos.z - A.z);
          if (!w.hit && Math.abs(pr - w.r) < 0.6 && p.pos.y < 0.5) { w.hit = true; p.damage(24, { x: A.x, z: A.z }); p.vel.y = 4; }
          if (Math.random() < dt * 40) { const a = rnd(0, 6.28); g.fx.sparks({ x: A.x + Math.cos(a) * w.r, y: 0.2, z: A.z + Math.sin(a) * w.r }, 2, 0xff9040, 3); }
          if (w.r > A.half * 1.45) { this.wave = null; this.waveMesh.visible = false; this.waveCD = rnd(5, 7.5); }
        }
      }
    }
    g.hud.setBoss(BOSS.name, this.hp / this.maxHp, this.phase === 1 ? this.nodesAlive : 0);
  }

  finish() {
    const g = this.game; this.dead = true; this.dying = 0;
    g.fx.explosion(this.group.position, 8, RED); g.fx.explosion(this.group.position, 5, 0xffffff); g.audio.play('explosion'); g.audio.stopLoop('boss'); g.player.shake(1); g.postfx.state.glitch = 1;
    g.entityGroup.remove(this.group, this.beamMesh, this.waveMesh);
    g.world.emitters.push({ kind: 'fire', x: this.arena.x, y: 0.4, z: this.arena.z }, { kind: 'sparks', x: this.arena.x, y: 3.4, z: this.arena.z, rate: 1 });
    for (const e of [...g.enemies.list]) e.takeDamage(9999, { x: e.pos.x, y: 1, z: e.pos.z, nx: 0, ny: 1, nz: 0 });
    g.hud.setBoss(null); g.objectives.onEvent('bossDead');
  }
  remove() {
    const g = this.game; g.entityGroup.remove(this.group, this.beamMesh, this.waveMesh, this.tether); for (const n of this.nodes) n.remove(); g.audio.stopLoop('boss'); g.hud.setBoss(null);
  }
}
