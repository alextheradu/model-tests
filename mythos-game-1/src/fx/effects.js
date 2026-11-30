// Particle systems and transient combat effects (sparks, smoke, tracers,
// impact decals, shockwaves) plus the dynamic light pool that layers real
// lights and shadows on top of the baked light grid.

import * as THREE from 'three';
import { makeSpriteTexture } from '../world/textures.js';
import { flicker } from '../world/materials.js';

class Particles {
  constructor(max, texture, blending) {
    this.max = max; this.n = 0; this.cursor = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.a0 = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { uTex: { value: texture }, uScale: { value: 600 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending,
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(256.0, size*uScale/max(0.1,-mv.z)); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D uTex; varying vec4 vC; void main(){ vec4 t=texture2D(uTex, gl_PointCoord); gl_FragColor=vec4(vC.rgb*t.rgb, vC.a*t.a); if(gl_FragColor.a<0.004) discard; }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 20;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -1000;
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag; this.a0[i] = a;
    this.base[i * 3] = r; this.base[i * 3 + 1] = g; this.base[i * 3 + 2] = b;
  }
  update(dt) {
    const { pos, vel, life, maxLife, col, size, s0, s1, grav, drag, a0, base } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { pos[i * 3 + 1] = -1000; col[i * 4 + 3] = 0; size[i] = 0; continue; }
      const k = 1 - life[i] / maxLife[i], dr = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= dr; vel[i * 3 + 1] = vel[i * 3 + 1] * dr - grav[i] * dt; vel[i * 3 + 2] *= dr;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (grav[i] > 4 && pos[i * 3 + 1] < 0.03) { pos[i * 3 + 1] = 0.03; vel[i * 3 + 1] *= -0.35; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
      size[i] = s0[i] + (s1[i] - s0[i]) * k;
      const fade = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      col[i * 4] = base[i * 3]; col[i * 4 + 1] = base[i * 3 + 1]; col[i * 4 + 2] = base[i * 3 + 2]; col[i * 4 + 3] = a0[i] * fade;
    }
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color(), _q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const rnd = (a, b) => a + Math.random() * (b - a);

export class Effects {
  constructor(game) {
    this.game = game; this.group = new THREE.Group(); this.group.name = 'fx'; this.density = 1;
    this.add = new Particles(3200, makeSpriteTexture('spark'), THREE.AdditiveBlending);
    this.smoke = new Particles(900, makeSpriteTexture('smoke'), THREE.NormalBlending);
    this.group.add(this.smoke.points, this.add.points);
    // tracers
    this.tracers = [];
    const tg = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); tg.rotateX(Math.PI / 2);
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 21; this.group.add(m); this.tracers.push({ mesh: m, life: 0 });
    }
    // impact decals
    this.decals = []; this.decalCursor = 0;
    const dg = new THREE.PlaneGeometry(1, 1), soft = makeSpriteTexture('soft');
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: soft, color: 0x050505, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      const h = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: soft, color: 0xff7a20, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      h.scale.setScalar(0.6); m.add(h); m.visible = false; m.renderOrder = 4; this.group.add(m); this.decals.push({ mesh: m, heat: h, t: 99 });
    }
    // shockwave rings
    this.rings = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = Math.PI / 2; m.visible = false; this.group.add(m); this.rings.push({ mesh: m, life: 0 });
    }
    this.dustT = 0;
  }

  sparks(p, n = 10, color = 0xffc060, speed = 5, dir = null, spread = 1) {
    _c.set(color); n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      let vx = rnd(-1, 1), vy = rnd(-0.6, 1), vz = rnd(-1, 1);
      if (dir) { vx = dir.x + vx * spread; vy = dir.y + vy * spread; vz = dir.z + vz * spread; }
      const s = speed * rnd(0.3, 1.1);
      this.add.spawn(p.x, p.y, p.z, vx * s, vy * s, vz * s, rnd(0.25, 0.8), rnd(0.035, 0.08), 0.01, _c.r * 3, _c.g * 3, _c.b * 3, 1, 12, 0.6);
    }
  }
  glow(p, color, size, life, a = 1) { _c.set(color); this.add.spawn(p.x, p.y, p.z, 0, 0, 0, life, size, size * 1.6, _c.r * 2, _c.g * 2, _c.b * 2, a); }
  puff(p, n = 4, size = 0.6, shade = 0.25, up = 0.6, life = 1.6, alpha = 0.3) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) this.smoke.spawn(p.x + rnd(-0.15, 0.15), p.y + rnd(-0.1, 0.1), p.z + rnd(-0.15, 0.15), rnd(-0.4, 0.4), up * rnd(0.5, 1.2), rnd(-0.4, 0.4), life * rnd(0.7, 1.3), size * 0.5, size * rnd(1.6, 2.6), shade, shade, shade * 1.05, alpha, -0.1, 0.8);
  }
  steam(p, dir) { this.smoke.spawn(p.x, p.y, p.z, dir.x * rnd(1, 2), dir.y * rnd(1, 2), dir.z * rnd(1, 2), rnd(0.9, 1.6), 0.15, rnd(0.9, 1.5), 0.55, 0.58, 0.62, 0.14, -0.2, 1.2); }
  muzzle(p, dir, color) {
    // spawned a few centimetres from the camera, so sizes are tiny in world units
    _c.set(color);
    this.add.spawn(p.x + dir.x * 0.03, p.y + dir.y * 0.03, p.z + dir.z * 0.03, dir.x * 1.5, dir.y * 1.5, dir.z * 1.5, 0.05, 0.11, 0.05, _c.r * 3, _c.g * 3, _c.b * 3, 0.95);
    this.add.spawn(p.x + dir.x * 0.08, p.y + dir.y * 0.08, p.z + dir.z * 0.08, dir.x * 3, dir.y * 3, dir.z * 3, 0.04, 0.06, 0.02, 3, 2.6, 2, 0.9);
    for (let i = 0; i < 3; i++) this.add.spawn(p.x, p.y, p.z, dir.x * rnd(5, 12) + rnd(-1, 1), dir.y * rnd(5, 12) + rnd(-1, 1), dir.z * rnd(5, 12) + rnd(-1, 1), rnd(0.04, 0.09), 0.012, 0.004, _c.r * 3, _c.g * 3, _c.b * 3, 1);
    this.game.lights.flash({ x: p.x + dir.x * 0.6, y: p.y + dir.y * 0.6, z: p.z + dir.z * 0.6 }, color, 22, 0.07);
  }
  impact(hit, kind = 'metal', color = 0xffc878) {
    const p = _a.set(hit.x + hit.nx * 0.03, hit.y + hit.ny * 0.03, hit.z + hit.nz * 0.03), n = _b.set(hit.nx, hit.ny, hit.nz);
    this.sparks(p, kind === 'robot' ? 9 : 6, color, kind === 'robot' ? 6 : 4, n, 0.8);
    this.puff(p, 1, 0.22, 0.3, 0.3, 0.7, 0.22);
    if (kind === 'metal') this.decal(p, n, rnd(0.09, 0.15));
  }
  decal(p, n, size) {
    const d = this.decals[this.decalCursor]; this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    d.mesh.position.copy(p); d.mesh.quaternion.setFromUnitVectors(Z, n); d.mesh.scale.setScalar(size * 2); d.mesh.visible = true; d.t = 0; d.heat.material.opacity = 1; d.heat.visible = true;
  }
  tracer(a, b, color, width = 0.012, life = 0.07, beam = false) {
    let t = this.tracers.find((x) => x.life <= 0); if (!t) return;
    const len = a.distanceTo(b); if (len < 0.3) return;
    t.a = a.clone(); t.b = b.clone(); t.len = len; t.life = t.max = beam ? life : Math.min(0.16, len / 260) + 0.03; t.beam = beam; t.width = width;
    t.mesh.material.color.set(color).multiplyScalar(beam ? 3 : 2.2); t.mesh.visible = true; t.mesh.quaternion.setFromUnitVectors(Z, _b.subVectors(b, a).normalize());
    this.updateTracer(t, 0);
  }
  updateTracer(t, dt) {
    t.life -= dt; if (t.life <= 0) { t.mesh.visible = false; return; }
    const k = 1 - t.life / t.max;
    if (t.beam) {
      t.mesh.position.lerpVectors(t.a, t.b, 0.5); t.mesh.scale.set(t.width * (1 - k * 0.7), t.width * (1 - k * 0.7), t.len); t.mesh.material.opacity = 1 - k * k;
    } else {
      const seg = Math.min(t.len, 7), head = Math.min(t.len, seg + k * (t.len + seg)), tail = Math.max(0, head - seg);
      t.mesh.position.lerpVectors(t.a, t.b, (head + tail) / 2 / t.len); t.mesh.scale.set(t.width, t.width, Math.max(0.05, head - tail)); t.mesh.material.opacity = 0.9;
      if (tail >= t.len - 0.01) { t.life = 0; t.mesh.visible = false; }
    }
  }
  ring(p, color, radius, life = 0.5) {
    const r = this.rings.find((x) => x.life <= 0); if (!r) return;
    r.life = r.max = life; r.radius = radius; r.mesh.position.copy(p); r.mesh.material.color.set(color).multiplyScalar(2.5); r.mesh.visible = true; r.mesh.scale.setScalar(0.1);
  }
  explosion(p, radius = 4, color = 0xff8a30) {
    _c.set(color);
    this.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.22, radius * 0.6, radius * 2.4, _c.r * 4, _c.g * 4, _c.b * 4, 1);
    const n = Math.ceil(26 * this.density);
    for (let i = 0; i < n; i++) {
      const vx = rnd(-1, 1), vy = rnd(-0.3, 1), vz = rnd(-1, 1), s = radius * rnd(0.8, 2.6);
      this.add.spawn(p.x, p.y, p.z, vx * s, vy * s, vz * s, rnd(0.25, 0.6), radius * rnd(0.2, 0.45), radius * 0.1, _c.r * 2.5, _c.g * 1.6, _c.b, 0.9, 0, 2.5);
    }
    this.sparks(p, 34, 0xffd080, radius * 2.6); this.puff(p, 9, radius * 0.5, 0.12, 1.2, 2.6, 0.5);
    this.ring(p, color, radius * 1.5, 0.45);
    this.game.lights.flash(p, color, 120, 0.4);
  }
  debris(p, n, color) {      // robot fragments: heavy sparks that bounce
    _c.set(color); n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) this.add.spawn(p.x, p.y, p.z, rnd(-4, 4), rnd(1, 6), rnd(-4, 4), rnd(0.8, 1.6), rnd(0.05, 0.11), 0.03, _c.r * 1.5, _c.g * 1.5, _c.b * 1.5, 1, 14, 0.3);
  }

  update(dt, camera, world) {
    this.add.uniforms.uScale.value = this.smoke.uniforms.uScale.value = this.game.renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    // ambient dust motes drifting through the light near the camera
    this.dustT += dt * 26 * this.density;
    while (this.dustT > 1) {
      this.dustT -= 1;
      const x = camera.position.x + rnd(-7, 7), y = camera.position.y + rnd(-1.6, 2.2), z = camera.position.z + rnd(-7, 7);
      if (y < 0.05 || !world || world.tileAt(x, z) === 0 || y > world.heightAt(x, z)) continue;
      const lum = Math.min(1, world.luminanceAt(x, z) * 0.9 + 0.08);
      this.add.spawn(x, y, z, rnd(-0.06, 0.06), rnd(-0.05, 0.03), rnd(-0.06, 0.06), rnd(3, 6), 0.018, 0.018, lum, lum, lum * 1.1, 0.5);
    }
    // world emitters within earshot
    if (world) for (const e of world.emitters) {
      const dx = e.x - camera.position.x, dz = e.z - camera.position.z, d2 = dx * dx + dz * dz;
      if (d2 > 900) continue;
      e.t = (e.t ?? Math.random() * 3) - dt;
      if (e.kind === 'sparks') {
        if (e.burst > 0) { e.burst -= dt; if (Math.random() < dt * 40) this.sparks(e, 3, 0xbfe0ff, 3.5, { x: 0, y: -0.5, z: 0 }, 1); }
        if (e.t <= 0) { e.t = rnd(1.2, 6) / e.rate * 0.4; e.burst = rnd(0.1, 0.35); this.game.lights.flash(e, 0xa0d0ff, 16, 0.12); this.game.audio.play('spark', { pos: e, vol: 0.5 }); }
      } else if (e.kind === 'steam') {
        if (e.t <= 0) { e.t = rnd(4, 11); e.burst = rnd(1.2, 2.6); if (d2 < 400) this.game.audio.play('steam', { pos: e, vol: 0.5 }); }
        if (e.burst > 0) { e.burst -= dt; if (Math.random() < dt * 22) this.steam(e, { x: rnd(-0.3, 0.3), y: -1, z: rnd(-0.3, 0.3) }); }
      } else if (e.kind === 'fire') {
        if (Math.random() < dt * 30) { this.add.spawn(e.x + rnd(-0.3, 0.3), e.y, e.z + rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(1, 2.6), rnd(-0.3, 0.3), rnd(0.3, 0.7), rnd(0.3, 0.6), 0.05, 3, 1.2, 0.3, 0.8, -1, 0.5); }
        if (Math.random() < dt * 5) this.puff(e, 1, 0.7, 0.08, 1.4, 2.2, 0.35);
      }
    }
    this.add.update(dt); this.smoke.update(dt);
    for (const t of this.tracers) if (t.life > 0) this.updateTracer(t, dt);
    for (const d of this.decals) if (d.mesh.visible) { d.t += dt; d.heat.material.opacity = Math.max(0, 1 - d.t / 1.4); if (d.t > 1.4) d.heat.visible = false; if (d.t > 40) d.mesh.visible = false; }
    for (const r of this.rings) if (r.life > 0) { r.life -= dt; const k = 1 - r.life / r.max; r.mesh.scale.setScalar(0.2 + r.radius * (1 - Math.pow(1 - k, 2))); r.mesh.material.opacity = 1 - k; if (r.life <= 0) r.mesh.visible = false; }
  }
  clear() { for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; } for (const d of this.decals) d.mesh.visible = false; for (const s of [this.add, this.smoke]) { s.life.fill(0); for (let i = 0; i < s.max; i++) { s.pos[i * 3 + 1] = -1000; s.size[i] = 0; } } }
}

// ---------------------------------------------------------------------------
// Dynamic light pool. A fixed set of lights (so shaders never recompile) is
// reassigned every few frames to the most relevant fixtures near the player.
export class LightPool {
  constructor(game, scene) {
    this.game = game; this.slots = []; this.flashes = []; this.t = 0; this.acc = 1;
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffffff, 0, 14, 1.7); scene.add(l); this.slots.push({ light: l, fx: null, k: 0 }); }
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffffff, 0, 12, 1.8); scene.add(l); this.flashes.push({ light: l, life: 0, max: 1, peak: 0 }); }
    this.hero = new THREE.SpotLight(0xffffff, 0, 16, 1.15, 0.7, 1.4);
    this.hero.castShadow = true; this.hero.shadow.mapSize.set(1024, 1024); this.hero.shadow.bias = -0.0008; this.hero.shadow.normalBias = 0.03; this.hero.shadow.camera.near = 0.3; this.hero.shadow.camera.far = 16;
    scene.add(this.hero, this.hero.target); this.heroFx = null; this.heroK = 0;
  }
  flash(p, color, intensity, life) {
    let f = this.flashes.find((x) => x.life <= 0) || this.flashes[0];
    f.light.position.set(p.x, p.y, p.z); f.light.color.set(color); f.life = f.max = life; f.peak = intensity; f.light.intensity = intensity;
  }
  applyQuality(q) { this.hero.castShadow = q.shadows >= 2; this.heroEnabled = q.shadows >= 1; }
  update(dt, world, cam) {
    this.t += dt; this.acc += dt;
    for (const f of this.flashes) if (f.life > 0) { f.life -= dt; f.light.intensity = f.life > 0 ? f.peak * (f.life / f.max) : 0; }
    if (!world) { for (const s of this.slots) s.light.intensity = 0; this.hero.intensity = 0; return; }
    const powered = world.power > 0 && !world.alarm;
    if (this.acc > 0.25) {
      this.acc = 0; const cand = [];
      for (const f of world.fixtures) {
        if (f.off) continue;
        let w = 0;
        if (f.kind === 'main') { if (!powered) continue; w = f.status === 'flicker' ? 1.7 : f.big ? 1 : 0.6; }
        else if (f.kind === 'emerg') { if (powered) continue; w = 1.5; }
        else if (f.kind === 'always') { if (!f.dyn) continue; w = 1.2; }
        else continue;
        const dx = f.x - cam.x, dz = f.z - cam.z, d = Math.hypot(dx, dz);
        if (d > 26) continue;
        let score = w / (1 + d * 0.22);
        if (d > 3 && !world.nav.los(cam.x, cam.z, f.x, f.z)) score *= 0.3;
        cand.push({ f, score, d });
      }
      cand.sort((a, b) => b.score - a.score);
      // hero shadow light: closest healthy ceiling fixture
      let hero = null;
      if (this.heroEnabled && powered) for (const c of cand) { if (c.f.kind === 'main' && c.f.status === 'ok' && c.f.big && c.d < 13) { hero = c.f; break; } }
      this.heroWant = hero;
      const want = cand.filter((c) => c.f !== hero).slice(0, this.slots.length).map((c) => c.f);
      for (const s of this.slots) { if (s.fx && !want.includes(s.fx)) s.drop = true; else s.drop = false; }
      for (const f of want) {
        if (this.slots.some((s) => s.fx === f)) continue;
        const free = this.slots.find((s) => !s.fx); if (free) { free.fx = f; free.k = 0; free.drop = false; free.light.position.set(f.x, Math.max(0.6, f.y - 0.25), f.z); free.light.color.copy(f.color); free.light.distance = f.radius * 1.7; }
      }
    }
    for (const s of this.slots) {
      if (!s.fx) { s.light.intensity = 0; continue; }
      s.k = s.drop ? Math.max(0, s.k - dt * 3) : Math.min(1, s.k + dt * 2.5);
      if (s.drop && s.k <= 0) { s.fx = null; s.light.intensity = 0; continue; }
      const f = s.fx; let base = f.kind === 'emerg' ? 5 * (0.6 + 0.4 * Math.sin(this.t * 2.6)) : f.kind === 'always' ? 9 * f.intensity : 13 * (f.status === 'flicker' ? flicker(f.ch, world.time) * 4.2 : 1) * f.intensity * world.power;
      s.light.intensity = base * s.k;
    }
    // hero light crossfade
    if (this.heroWant !== this.heroFx) { this.heroK = Math.max(0, this.heroK - dt * 3); if (this.heroK <= 0) { this.heroFx = this.heroWant; if (this.heroFx) { const f = this.heroFx; this.hero.position.set(f.x, f.y - 0.1, f.z); this.hero.target.position.set(f.x, 0, f.z); this.hero.color.copy(f.color); this.hero.distance = Math.max(10, f.y * 2.6); this.hero.shadow.camera.far = this.hero.distance; this.hero.shadow.camera.updateProjectionMatrix(); } } }
    else if (this.heroFx) this.heroK = Math.min(1, this.heroK + dt * 2.5);
    this.hero.intensity = this.heroFx ? 55 * this.heroK * world.power : 0;
  }
}
