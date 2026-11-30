// Visual effects: pooled billboard particles, physics debris, shell casings,
// impact decals, tracers and flash lights. Everything is instanced and
// preallocated; nothing here allocates per frame and all pools are bounded.
import * as THREE from 'three';
import { canvasTexture } from './textures.js';
import { patchBake, setBake } from './materials.js';

function rnd(a, b) { return a + Math.random() * (b - a); }

// ------------------------------------------------------------------ atlases
function puff(x, s, seed) {
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.75)'); g.addColorStop(0.7, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  // break up the edge with soft blobs
  x.globalCompositeOperation = 'destination-out';
  let r = seed * 9301 + 49297;
  for (let i = 0; i < 26; i++) { r = (r * 9301 + 49297) % 233280; const a = r / 233280 * 6.283; r = (r * 9301 + 49297) % 233280; const d = s * (0.3 + 0.22 * r / 233280); r = (r * 9301 + 49297) % 233280; const rad = s * (0.05 + 0.1 * r / 233280);
    const gg = x.createRadialGradient(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 0, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, rad);
    gg.addColorStop(0, 'rgba(0,0,0,0.5)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(0, 0, s, s); }
  x.globalCompositeOperation = 'source-over';
}
function particleAtlas() {
  // 4x2 cells: 0-2 soft puffs, 3 hard dot, 4 spark flare, 5 streak, 6 muzzle star, 7 ring
  return canvasTexture(512, (x) => {
    const c = 128;
    for (let i = 0; i < 3; i++) { x.save(); x.translate(i * c, 0); puff(x, c, i + 1); x.restore(); }
    x.save(); x.translate(3 * c, 0); let g = x.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, c, c); x.restore();
    x.save(); x.translate(0, c); g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,240,200,0.9)'); g.addColorStop(0.5, 'rgba(255,160,60,0.25)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(0, 0, c, c); x.restore();
    x.save(); x.translate(c, c); g = x.createLinearGradient(0, 0, c, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 56, c, 16); x.restore();
    x.save(); x.translate(2 * c + 64, c + 64); for (let i = 0; i < 7; i++) { x.rotate(6.283 / 7 + 0.2); g = x.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.5, 'rgba(255,190,90,0.5)'); g.addColorStop(1, 'rgba(255,140,40,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -9); x.lineTo(60 * (0.6 + 0.4 * ((i * 37) % 10) / 10), 0); x.lineTo(0, 9); x.fill(); }
    g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); x.restore();
    x.save(); x.translate(3 * c + 64, c + 64); x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 54, 0, 6.283); x.stroke(); x.restore();
  }, false);
}
function decalAtlas() {
  // 4x2 cells: 0 concrete crater, 1 metal dent, 2 wood hole, 3 generic hole, 4 blood, 5 blood2, 6 scorch, 7 glass crack
  return canvasTexture(512, (x) => {
    const c = 128; let r = 7;
    const R = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const hole = (cx, cy, core, ring, ringCol, chips) => {
      let g = x.createRadialGradient(cx, cy, 0, cx, cy, ring); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(core / ring, 'rgba(8,8,8,0.95)'); g.addColorStop(Math.min(0.99, core / ring + 0.12), ringCol); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, ring, 0, 6.283); x.fill();
      for (let i = 0; i < chips; i++) { const a = R() * 6.283, d = core + R() * (ring - core) * 0.9; x.fillStyle = `rgba(${200 + R() * 40 | 0},${195 + R() * 40 | 0},${185 + R() * 40 | 0},${0.25 + R() * 0.4})`; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + R() * 4, 0, 6.283); x.fill(); }
    };
    hole(64, 64, 11, 44, 'rgba(60,58,54,0.55)', 26);
    hole(c + 64, 64, 9, 26, 'rgba(190,195,200,0.7)', 6);
    hole(2 * c + 64, 64, 9, 30, 'rgba(120,90,50,0.55)', 0); x.strokeStyle = 'rgba(215,180,120,0.7)'; x.lineWidth = 2; for (let i = 0; i < 12; i++) { const a = R() * 6.283; x.beginPath(); x.moveTo(2 * c + 64 + Math.cos(a) * 9, 64 + Math.sin(a) * 9); x.lineTo(2 * c + 64 + Math.cos(a) * (18 + R() * 22), 64 + Math.sin(a) * (16 + R() * 8)); x.stroke(); }
    hole(3 * c + 64, 64, 10, 30, 'rgba(30,30,30,0.5)', 8);
    for (let k = 0; k < 2; k++) { const ox = k * c + 64, oy = c + 64; for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = Math.pow(R(), 1.6) * 56, rad = (1 - d / 60) * (3 + R() * 13); x.fillStyle = `rgba(${90 + R() * 50 | 0},${4 + R() * 8 | 0},${4 + R() * 8 | 0},${0.55 + R() * 0.4})`; x.beginPath(); x.ellipse(ox + Math.cos(a) * d, oy + Math.sin(a) * d, rad, rad * (0.5 + R() * 0.5), a, 0, 6.283); x.fill(); } }
    { const ox = 2 * c + 64, oy = c + 64; const g = x.createRadialGradient(ox, oy, 0, ox, oy, 62); g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.4, 'rgba(10,8,6,0.7)'); g.addColorStop(0.75, 'rgba(20,16,12,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(2 * c, c, c, c);
      x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 40; i++) { const a = R() * 6.283, d = 34 + R() * 28; const gg = x.createRadialGradient(ox + Math.cos(a) * d, oy + Math.sin(a) * d, 0, ox + Math.cos(a) * d, oy + Math.sin(a) * d, 5 + R() * 10); gg.addColorStop(0, 'rgba(0,0,0,0.7)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(2 * c, c, c, c); } x.globalCompositeOperation = 'source-over'; }
    { const ox = 3 * c + 64, oy = c + 64; x.strokeStyle = 'rgba(235,245,250,0.85)'; x.lineWidth = 1.4; for (let i = 0; i < 13; i++) { let a = R() * 6.283, px = ox, py = oy; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 5; s++) { a += (R() - 0.5) * 0.7; px += Math.cos(a) * (6 + R() * 8); py += Math.sin(a) * (6 + R() * 8); x.lineTo(px, py); } x.stroke(); } x.fillStyle = 'rgba(10,12,14,0.9)'; x.beginPath(); x.arc(ox, oy, 5, 0, 6.283); x.fill(); }
  }, true);
}

// ------------------------------------------------------------------ billboard particles
const PVERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iPar; // iPar: size, rotation, cell, stretch
varying vec2 vUv; varying vec4 vCol;
uniform vec3 uCamRight; uniform vec3 uCamUp;
void main() {
  float c = cos(iPar.y), s = sin(iPar.y);
  vec2 q = position.xy; q.x *= 1.0 + iPar.w;
  vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iPar.x;
  vec3 wp = iPos + uCamRight * r.x + uCamUp * r.y;
  float cell = iPar.z; vUv = (vec2(mod(cell, 4.0), floor(cell / 4.0)) + uv) * vec2(0.25, 0.25);
  vUv.y = 1.0 - vUv.y;
  vCol = iCol;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const PFRAG = /* glsl */`
uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol;
void main() { vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.004) discard; }`;

class Particles {
  constructor(max, tex, additive) {
    this.max = max; this.n = 0;
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.col = f(4); this.par = f(4);
    this.life = f(1); this.maxLife = f(1); this.s0 = f(1); this.s1 = f(1); this.grav = f(1); this.drag = f(1); this.vrot = f(1); this.a0 = f(1); this.fadeIn = f(1);
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aPar = new THREE.InstancedBufferAttribute(this.par, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iPar', this.aPar);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: tex }, uCamRight: { value: new THREE.Vector3() }, uCamUp: { value: new THREE.Vector3() } },
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 9 : 8;
    g.instanceCount = 0;
  }
  // returns index or -1
  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, cell, grav = 0, drag = 0, vrot = 0, stretch = 0, fadeIn = 0.08) {
    let i = this.n;
    if (i >= this.max) { i = (Math.random() * this.max) | 0; } else this.n++;
    const p = this.p, v = this.v;
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
    this.life[i] = 0; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag; this.vrot[i] = vrot; this.a0[i] = a; this.fadeIn[i] = fadeIn;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = 0;
    this.par[i * 4] = s0; this.par[i * 4 + 1] = Math.random() * 6.283; this.par[i * 4 + 2] = cell; this.par[i * 4 + 3] = stretch;
    return i;
  }
  update(dt, cam) {
    const { p, v, col, par, life, maxLife, s0, s1, grav, drag, vrot, a0, fadeIn } = this;
    let n = this.n;
    for (let i = 0; i < n; i++) {
      life[i] += dt;
      if (life[i] >= maxLife[i]) {
        n--; if (i !== n) {
          p[i * 3] = p[n * 3]; p[i * 3 + 1] = p[n * 3 + 1]; p[i * 3 + 2] = p[n * 3 + 2]; v[i * 3] = v[n * 3]; v[i * 3 + 1] = v[n * 3 + 1]; v[i * 3 + 2] = v[n * 3 + 2];
          col[i * 4] = col[n * 4]; col[i * 4 + 1] = col[n * 4 + 1]; col[i * 4 + 2] = col[n * 4 + 2]; col[i * 4 + 3] = col[n * 4 + 3];
          par[i * 4] = par[n * 4]; par[i * 4 + 1] = par[n * 4 + 1]; par[i * 4 + 2] = par[n * 4 + 2]; par[i * 4 + 3] = par[n * 4 + 3];
          life[i] = life[n]; maxLife[i] = maxLife[n]; s0[i] = s0[n]; s1[i] = s1[n]; grav[i] = grav[n]; drag[i] = drag[n]; vrot[i] = vrot[n]; a0[i] = a0[n]; fadeIn[i] = fadeIn[n];
        }
        i--; continue;
      }
      const k = life[i] / maxLife[i];
      const dr = Math.max(0, 1 - drag[i] * dt);
      v[i * 3] *= dr; v[i * 3 + 1] = v[i * 3 + 1] * dr - grav[i] * dt; v[i * 3 + 2] *= dr;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      par[i * 4] = s0[i] + (s1[i] - s0[i]) * (1 - (1 - k) * (1 - k));
      par[i * 4 + 1] += vrot[i] * dt;
      const fi = fadeIn[i] > 0 ? Math.min(1, life[i] / fadeIn[i]) : 1;
      col[i * 4 + 3] = a0[i] * fi * (1 - k) * (1 - k * k * 0.5);
    }
    this.n = n;
    this.mesh.geometry.instanceCount = n;
    if (n > 0) {
      this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aPar.needsUpdate = true;
      this.aPos.clearUpdateRanges(); this.aPos.addUpdateRange(0, n * 3); this.aCol.clearUpdateRanges(); this.aCol.addUpdateRange(0, n * 4); this.aPar.clearUpdateRanges(); this.aPar.addUpdateRange(0, n * 4);
      const e = cam.matrixWorld.elements;
      this.mat.uniforms.uCamRight.value.set(e[0], e[1], e[2]); this.mat.uniforms.uCamUp.value.set(e[4], e[5], e[6]);
    }
  }
}

// ------------------------------------------------------------------ rigid debris (instanced boxes)
const _mtx = new THREE.Matrix4(), _q = new THREE.Quaternion(), _eu = new THREE.Euler(), _v3 = new THREE.Vector3(), _sc = new THREE.Vector3(), _c = new THREE.Color();
class Debris {
  constructor(max, geo, mat, world) {
    this.max = max; this.n = 0; this.world = world;
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.r = f(3); this.w = f(3); this.s = f(3); this.life = f(1); this.floor = f(1); this.rest = new Uint8Array(max);
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.cursor = 0; this.onBounce = null;
  }
  spawn(x, y, z, vx, vy, vz, sx, sy, sz, r, g, b, life = 5) {
    let i;
    if (this.n < this.max) i = this.n++; else { i = this.cursor; this.cursor = (this.cursor + 1) % this.max; }
    const p = this.p, v = this.v;
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
    this.r[i * 3] = Math.random() * 6; this.r[i * 3 + 1] = Math.random() * 6; this.r[i * 3 + 2] = Math.random() * 6;
    this.w[i * 3] = rnd(-12, 12); this.w[i * 3 + 1] = rnd(-12, 12); this.w[i * 3 + 2] = rnd(-12, 12);
    this.s[i * 3] = sx; this.s[i * 3 + 1] = sy; this.s[i * 3 + 2] = sz; this.life[i] = life; this.rest[i] = 0;
    const g0 = this.world.groundBelow(x, z, 0.04, y + 0.05, 8);
    this.floor[i] = g0 === -Infinity ? y - 8 : g0;
    this.mesh.instanceColor.setXYZ(i, r, g, b); this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const { p, v, r, w, s, life, floor, rest } = this; const n = this.n;
    if (!n) { this.mesh.count = 0; return; }
    const m = this.mesh;
    for (let i = 0; i < n; i++) {
      life[i] -= dt;
      const k = life[i] <= 0 ? 0 : life[i] < 0.6 ? life[i] / 0.6 : 1;
      if (!rest[i] && k > 0) {
        v[i * 3 + 1] -= 13 * dt;
        p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
        r[i * 3] += w[i * 3] * dt; r[i * 3 + 1] += w[i * 3 + 1] * dt; r[i * 3 + 2] += w[i * 3 + 2] * dt;
        const fl = floor[i] + s[i * 3 + 1] * 0.5 + 0.004;
        if (p[i * 3 + 1] < fl) {
          p[i * 3 + 1] = fl;
          if (Math.abs(v[i * 3 + 1]) > 1.2) { if (this.onBounce) this.onBounce(p[i * 3], fl, p[i * 3 + 2], -v[i * 3 + 1]); v[i * 3 + 1] *= -0.32; v[i * 3] *= 0.6; v[i * 3 + 2] *= 0.6; w[i * 3] *= 0.5; w[i * 3 + 1] *= 0.5; w[i * 3 + 2] *= 0.5; }
          else { rest[i] = 1; r[i * 3] = 0; r[i * 3 + 2] = 0; }
        }
      }
      _eu.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]); _q.setFromEuler(_eu);
      _v3.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); _sc.set(s[i * 3] * k, s[i * 3 + 1] * k, s[i * 3 + 2] * k);
      _mtx.compose(_v3, _q, _sc); m.setMatrixAt(i, _mtx);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; this.life.fill(0); }
}

// ------------------------------------------------------------------ decals
const DVERT = /* glsl */`
attribute vec4 iUv; attribute vec4 iTint;
varying vec2 vUv; varying vec4 vTint;
void main() { vUv = iUv.xy + uv * iUv.zw; vUv.y = 1.0 - vUv.y; vTint = iTint; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const DFRAG = /* glsl */`
uniform sampler2D uTex; varying vec2 vUv; varying vec4 vTint;
void main() { vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(t.rgb * vTint.rgb, t.a * vTint.a); if (gl_FragColor.a < 0.01) discard; }`;
class Decals {
  constructor(max, tex) {
    this.max = max; this.cursor = 0; this.count = 0;
    const g = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('iUv', this.uv); g.setAttribute('iTint', this.tint);
    const mat = new THREE.ShaderMaterial({ vertexShader: DVERT, fragmentShader: DFRAG, uniforms: { uTex: { value: tex } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  add(x, y, z, nx, ny, nz, size, cell, r = 1, g = 1, b = 1, a = 1) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max; if (this.count < this.max) this.count++;
    _v3.set(nx, ny, nz); _q.setFromUnitVectors(Z_AXIS, _v3);
    _qr.setFromAxisAngle(Z_AXIS, Math.random() * 6.283); _q.multiply(_qr);
    _mtx.compose(_p3.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012), _q, _sc.set(size, size, 1));
    this.mesh.setMatrixAt(i, _mtx); this.mesh.instanceMatrix.needsUpdate = true;
    this.uv.setXYZW(i, (cell % 4) * 0.25, Math.floor(cell / 4) * 0.25, 0.25, 0.25); this.uv.needsUpdate = true;
    this.tint.setXYZW(i, r, g, b, a); this.tint.needsUpdate = true;
    this.mesh.count = this.count;
  }
  clear() { this.count = 0; this.cursor = 0; this.mesh.count = 0; }
}
const Z_AXIS = new THREE.Vector3(0, 0, 1), _qr = new THREE.Quaternion(), _p3 = new THREE.Vector3();

// ------------------------------------------------------------------ FX facade
export class FX {
  constructor(engine, materials, sim, quality, lightAt) {
    this.engine = engine; this.sim = sim; this.lightAt = lightAt || (() => ({ r: 0.5, g: 0.5, b: 0.5 }));
    const q = quality || engine.quality;
    this.pq = q.particles || 1;
    this.group = new THREE.Group(); this.group.name = 'fx';
    const patlas = this.patlas = particleAtlas(), datlas = this.datlas = decalAtlas();
    this.soft = new Particles(Math.round(700 * this.pq), patlas, false);
    this.add = new Particles(Math.round(500 * this.pq), patlas, true);
    this.group.add(this.soft.mesh, this.add.mesh);
    // debris pools share one lit material
    this.dmat = patchBake(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), true);
    this.gmat = patchBake(new THREE.MeshStandardMaterial({ color: 0xcfe6ea, roughness: 0.08, transparent: true, opacity: 0.55 }), true);
    this.smat = patchBake(new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 1 }), true);
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.chips = new Debris(q.debris || 160, box, this.dmat, sim.world);
    this.glass = new Debris(Math.round((q.debris || 160) * 0.6), box, this.gmat, sim.world);
    const shellGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 7); shellGeo.rotateZ(Math.PI / 2);
    this.shells = new Debris(40, shellGeo, this.smat, sim.world);
    this.group.add(this.chips.mesh, this.glass.mesh, this.shells.mesh);
    this.decals = new Decals(q.decals || 250, datlas);
    this.group.add(this.decals.mesh);
    // tracers
    this.trMax = 40; this.tr = []; this.trMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), this.trMax);
    this.trMesh.count = 0; this.trMesh.frustumCulled = false; this.trMesh.renderOrder = 9; this.group.add(this.trMesh);
    for (let i = 0; i < this.trMax; i++) this.tr.push({ on: false, x0: 0, y0: 0, z0: 0, dx: 0, dy: 0, dz: 0, len: 0, t: 0, dur: 0 });
    // pooled flash lights (always present so shader programs never recompile)
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffc880, 0, 12, 2); l.userData = { t: 0, dur: 0.05, peak: 0 }; this.group.add(l); this.lights.push(l); }
    // rings (scanner pulse / explosions shock)
    this.rings = [];
    const rg = new THREE.SphereGeometry(1, 28, 14);
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x55ccff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, wireframe: false })); m.visible = false; m.userData = { t: 0, dur: 1, r: 1 }; this.group.add(m); this.rings.push(m); }
    engine.scene.add(this.group);
    this.shake = 0; this.onShellBounce = null;
    this.shells.onBounce = (x, y, z, v) => { if (this.onShellBounce) this.onShellBounce(x, y, z, v); };
    this._tmp = new THREE.Vector3(); this._tmp2 = new THREE.Vector3();
  }

  amb(x, y, z) { return this.lightAt(x, y, z); }

  light(x, y, z, color, peak, dur, range = 10) {
    let l = this.lights[0]; for (const c of this.lights) if (c.userData.t >= c.userData.dur) { l = c; break; }
    l.position.set(x, y, z); l.color.set(color); l.distance = range; l.userData.t = 0; l.userData.dur = dur; l.userData.peak = peak; l.intensity = peak;
  }

  tracer(x0, y0, z0, x1, y1, z1) {
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; const len = Math.hypot(dx, dy, dz); if (len < 2.5) return;
    for (const t of this.tr) if (!t.on) { t.on = true; t.x0 = x0; t.y0 = y0; t.z0 = z0; t.dx = dx / len; t.dy = dy / len; t.dz = dz / len; t.len = len; t.t = 0; t.dur = Math.min(0.22, len / 420); return; }
  }

  muzzle(x, y, z, dx, dy, dz, dim) {
    if (!dim) this.light(x + dx * 0.3, y + dy * 0.3, z + dz * 0.3, 0xffc070, 26, 0.05, 9);
    const a = this.amb(x, y, z), k = 0.5 + (a.r + a.g + a.b) * 0.3;
    for (let i = 0; i < Math.ceil(2 * this.pq); i++) this.soft.spawn(x + dx * 0.1, y + dy * 0.1, z + dz * 0.1, dx * rnd(0.6, 1.6) + rnd(-0.2, 0.2), dy * rnd(0.6, 1.6) + rnd(0.1, 0.4), dz * rnd(0.6, 1.6) + rnd(-0.2, 0.2), rnd(0.5, 0.9), 0.05, rnd(0.22, 0.4), k, k, k, dim ? 0.1 : 0.16, (Math.random() * 3) | 0, -0.3, 2.5, rnd(-1, 1));
  }

  shell(x, y, z, rx, ry, rz, big) {
    const s = big ? 0.02 : 0.011, l = big ? 0.06 : 0.028;
    this.shells.spawn(x, y, z, rx * rnd(1.6, 2.6) + rnd(-0.3, 0.3), 1.2 + rnd(0, 1.2), rz * rnd(1.6, 2.6) + rnd(-0.3, 0.3), l, s, s, big ? 0.75 : 1, big ? 0.15 : 0.82, big ? 0.12 : 0.4, 4);
  }

  // Bullet hits something.
  impact(e) {
    const { x, y, z, nx, ny, nz } = e, fx = e.fx, pq = this.pq;
    const a = this.amb(x + nx * 0.2, y + ny * 0.2, z + nz * 0.2); const k = Math.min(1.2, 0.25 + (a.r + a.g + a.b) * 0.45);
    const S = this.soft, A = this.add;
    if (fx === 'blood') {
      for (let i = 0; i < 3 * pq; i++) S.spawn(x, y, z, nx * rnd(0.3, 1.5) + rnd(-0.6, 0.6), ny * rnd(0.3, 1.5) + rnd(-0.2, 0.8), nz * rnd(0.3, 1.5) + rnd(-0.6, 0.6), rnd(0.25, 0.5), 0.05, rnd(0.2, 0.4), 0.45 * k, 0.02, 0.02, 0.7, (Math.random() * 3) | 0, 3, 2);
      // splatter on the wall behind
      const h = this._hit || (this._hit = { t: 0, tOut: 0, col: null, nx: 0, ny: 0, nz: 0 });
      if (Math.random() < 0.6 && this.sim.world.raycast(x, y, z, -nx, -ny - 0.1, -nz, 2.2, 2, h) && !h.col.surface) this.decals.add(x - nx * h.t, y - (ny + 0.1) * h.t, z - nz * h.t, h.nx, h.ny, h.nz, rnd(0.3, 0.6), 4 + ((Math.random() * 2) | 0), 1, 1, 1, 0.85);
      return;
    }
    if (e.decal && fx !== 'glass') {
      const cell = fx === 'spark' ? 1 : fx === 'wood' ? 2 : fx === 'dust' ? 0 : 3;
      this.decals.add(x, y, z, nx, ny, nz, fx === 'dust' ? rnd(0.11, 0.16) : rnd(0.06, 0.09), cell);
    }
    if (fx === 'spark') {
      this.light(x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, 0xffb060, 4, 0.05, 4);
      for (let i = 0; i < 5 * pq; i++) A.spawn(x, y, z, nx * rnd(2, 7) + rnd(-3, 3), ny * rnd(2, 7) + rnd(-1, 4), nz * rnd(2, 7) + rnd(-3, 3), rnd(0.12, 0.35), 0.035, 0.012, 1, 0.75, 0.35, 1, 3, 9, 1, 0, 0, 0);
      A.spawn(x, y, z, 0, 0, 0, 0.06, 0.25, 0.12, 1, 0.8, 0.5, 0.9, 4, 0, 0, 0, 0, 0);
      S.spawn(x, y, z, nx * 0.5, ny * 0.5 + 0.2, nz * 0.5, 0.5, 0.05, 0.25, 0.5 * k, 0.5 * k, 0.5 * k, 0.2, 0, -0.2, 2);
      return;
    }
    let r = 0.75, g = 0.73, b = 0.7, chips = 2, cr = 0.6, cg = 0.59, cb = 0.57;
    if (fx === 'drywall') { r = 0.92; g = 0.91; b = 0.88; cr = 0.9; cg = 0.89; cb = 0.86; }
    else if (fx === 'wood') { r = 0.6; g = 0.48; b = 0.33; cr = 0.62; cg = 0.46; cb = 0.28; }
    else if (fx === 'dirt') { r = 0.38; g = 0.3; b = 0.2; cr = 0.3; cg = 0.24; cb = 0.16; }
    else if (fx === 'fabric') { r = 0.7; g = 0.7; b = 0.7; chips = 0; }
    else if (fx === 'glass') { r = 0.85; g = 0.92; b = 0.95; chips = 0; }
    for (let i = 0; i < 2 * pq; i++) S.spawn(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx * rnd(0.4, 1.6) + rnd(-0.4, 0.4), ny * rnd(0.4, 1.6) + rnd(0, 0.5), nz * rnd(0.4, 1.6) + rnd(-0.4, 0.4), rnd(0.5, 1.0), 0.06, rnd(0.3, 0.55), r * k, g * k, b * k, 0.35, (Math.random() * 3) | 0, 0.2, 2.2, rnd(-1, 1));
    for (let i = 0; i < chips * pq; i++) { const s = rnd(0.012, 0.035); this.chips.spawn(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx * rnd(1, 3.5) + rnd(-1.2, 1.2), ny * rnd(1, 3.5) + rnd(0.2, 2), nz * rnd(1, 3.5) + rnd(-1.2, 1.2), s * rnd(1, 2.4), s * 0.6, s, cr, cg, cb, rnd(2.5, 5)); }
    if (fx === 'glass') for (let i = 0; i < 3 * pq; i++) A.spawn(x, y, z, nx * rnd(1, 3) + rnd(-1.5, 1.5), ny * rnd(1, 3) + rnd(0, 2), nz * rnd(1, 3) + rnd(-1.5, 1.5), rnd(0.2, 0.4), 0.02, 0.008, 0.8, 0.9, 1, 0.8, 3, 9, 0.5);
  }

  // A destructible surface lost material.
  surface(e) {
    const { x, y, z, nx, ny, nz } = e, pq = this.pq;
    const wood = e.style !== 'drywall';
    const a = this.amb(x + nx * 0.3, y + ny * 0.3 + 0.1, z + nz * 0.3); const k = Math.min(1.2, 0.25 + (a.r + a.g + a.b) * 0.45);
    const r = wood ? 0.62 : 0.93, g = wood ? 0.5 : 0.92, b = wood ? 0.34 : 0.89;
    const cr = wood ? 0.6 : 0.9, cg = wood ? 0.44 : 0.89, cb = wood ? 0.26 : 0.85;
    const amount = e.amount || 1, big = e.big, blast = e.blast;
    const np = Math.min(blast ? 26 : big ? 9 : 3, 1 + Math.sqrt(amount) * 0.5) * pq;
    const spread = blast ? 0.7 : big ? 0.22 : 0.03;
    const S = this.soft;
    // dust on both sides of the panel
    for (let side = -1; side <= 1; side += 2) {
      const cnt = side < 0 ? np * 0.7 : np * 0.5;
      for (let i = 0; i < cnt; i++) {
        const ox = rnd(-spread, spread), oy = rnd(-spread, spread), oz = rnd(-spread, spread);
        S.spawn(x + ox * (1 - Math.abs(nx)) - nx * side * 0.08, y + oy * (1 - Math.abs(ny)) - ny * side * 0.08, z + oz * (1 - Math.abs(nz)) - nz * side * 0.08,
          -nx * side * rnd(0.3, blast ? 4 : 1.8) + rnd(-0.5, 0.5), -ny * side * rnd(0.3, 1.8) + rnd(-0.1, 0.5), -nz * side * rnd(0.3, blast ? 4 : 1.8) + rnd(-0.5, 0.5),
          rnd(0.8, blast ? 2.6 : 1.5), rnd(0.08, 0.2), rnd(0.4, blast ? 1.6 : 0.8), r * k, g * k, b * k, blast ? 0.5 : 0.32, (Math.random() * 3) | 0, 0.25, 1.8, rnd(-0.8, 0.8));
      }
    }
    // chunks: fly out the far side (bullets) or both ways (blasts)
    const nc = Math.min(blast ? 40 : big ? 12 : 3, 1 + amount * 0.04) * pq;
    for (let i = 0; i < nc; i++) {
      const dir = blast ? (Math.random() < 0.5 ? 1 : -1) : -1;
      const s = wood ? rnd(0.02, 0.06) : rnd(0.015, big ? 0.07 : 0.04);
      const ox = rnd(-spread, spread), oy = rnd(-spread, spread), oz = rnd(-spread, spread);
      this.chips.spawn(x + ox * (1 - Math.abs(nx)) + nx * dir * 0.1, y + oy * (1 - Math.abs(ny)) + ny * dir * 0.1, z + oz * (1 - Math.abs(nz)) + nz * dir * 0.1,
        nx * dir * rnd(0.8, blast ? 7 : 3.5) + rnd(-1, 1), ny * dir * rnd(0.8, 3) + rnd(0, blast ? 3 : 1.6), nz * dir * rnd(0.8, blast ? 7 : 3.5) + rnd(-1, 1),
        wood ? s * rnd(2, 6) : s * rnd(1, 2.5), wood ? s * 0.5 : 0.012, s, cr * rnd(0.85, 1), cg * rnd(0.85, 1), cb * rnd(0.85, 1), rnd(3, 7));
    }
  }

  glassBreak(g, e) {
    const w = g.b - g.a, h = g.y1 - g.y0, pq = this.pq;
    const n = Math.min(46, Math.round(w * h * 14)) * pq;
    let dx = e.dx || 0, dz = e.dz || 0; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    for (let i = 0; i < n; i++) {
      const u = g.a + Math.random() * w, v = g.y0 + Math.random() * h, s = rnd(0.03, 0.11);
      const px = g.axis === 0 ? g.n : u, pz = g.axis === 0 ? u : g.n;
      this.glass.spawn(px, v, pz, dx * rnd(0.3, 2.4) + rnd(-0.5, 0.5), rnd(-0.5, 1.2), dz * rnd(0.3, 2.4) + rnd(-0.5, 0.5), s, 0.006, s * rnd(0.5, 1.4), 0.8, 0.9, 0.92, rnd(4, 8));
    }
    for (let i = 0; i < 10 * pq; i++) { const u = g.a + Math.random() * w, v = g.y0 + Math.random() * h; this.add.spawn(g.axis === 0 ? g.n : u, v, g.axis === 0 ? u : g.n, dx * rnd(0, 2) + rnd(-1, 1), rnd(-1, 1), dz * rnd(0, 2) + rnd(-1, 1), rnd(0.2, 0.5), 0.03, 0.01, 0.8, 0.9, 1, 0.7, 3, 6, 0.5); }
  }

  planks(sf, e) {
    const c = sf.collider, pq = this.pq;
    const n = 14 * pq;
    for (let i = 0; i < n; i++) {
      const x = rnd(c.x0, c.x1), y = rnd(c.y0, c.y1), z = rnd(c.z0, c.z1);
      const lng = rnd(0.25, 0.8);
      this.chips.spawn(x, y, z, (e.dx || 0) * rnd(1, 4) + rnd(-1, 1), rnd(0, 2.5), (e.dz || 0) * rnd(1, 4) + rnd(-1, 1), sf.axis === 0 ? 0.03 : lng, 0.14, sf.axis === 0 ? lng : 0.03, 0.62 * rnd(0.8, 1), 0.47 * rnd(0.8, 1), 0.3, rnd(5, 9));
    }
    this.surface({ x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2, nx: sf.axis === 0 ? 1 : 0, ny: 0, nz: sf.axis === 2 ? 1 : 0, amount: 600, style: 'barricade', big: true, blast: true });
  }

  explosion(e) {
    const { x, y, z } = e, pq = this.pq, big = e.big;
    const flash = e.kind === 'stun';
    this.light(x, y + 0.3, z, flash ? 0xffffff : 0xffa850, flash ? 220 : big ? 150 : 80, flash ? 0.12 : 0.22, big ? 22 : 15);
    const A = this.add, S = this.soft;
    const a = this.amb(x, y + 0.5, z), k = Math.min(1.1, 0.3 + (a.r + a.g + a.b) * 0.4);
    if (!flash) {
      for (let i = 0; i < 7 * pq; i++) A.spawn(x + rnd(-0.3, 0.3), y + rnd(0, 0.4), z + rnd(-0.3, 0.3), rnd(-2, 2), rnd(0, 3), rnd(-2, 2), rnd(0.18, 0.4), rnd(0.4, 0.8), rnd(1.2, big ? 2.6 : 1.8), 1, 0.62, 0.25, 0.9, 4, 0, 3, 0, 0, 0.02);
      for (let i = 0; i < 18 * pq; i++) A.spawn(x, y + 0.1, z, rnd(-11, 11), rnd(1, 11), rnd(-11, 11), rnd(0.3, 0.8), 0.05, 0.015, 1, 0.75, 0.4, 1, 3, 12, 0.6);
      for (let i = 0; i < 16 * pq; i++) S.spawn(x + rnd(-0.5, 0.5), y + rnd(0, 0.6), z + rnd(-0.5, 0.5), rnd(-2.5, 2.5), rnd(0.3, 3), rnd(-2.5, 2.5), rnd(1.8, 4), rnd(0.4, 0.8), rnd(1.6, big ? 3.4 : 2.4), 0.3 * k, 0.29 * k, 0.28 * k, 0.6, (Math.random() * 3) | 0, -0.25, 1.3, rnd(-0.5, 0.5), 0, 0.15);
      for (let i = 0; i < 12 * pq; i++) { const an = Math.random() * 6.283; S.spawn(x, y + 0.1, z, Math.cos(an) * rnd(3, 7), rnd(0.1, 0.6), Math.sin(an) * rnd(3, 7), rnd(0.8, 1.6), 0.3, rnd(1, 1.8), 0.6 * k, 0.58 * k, 0.54 * k, 0.3, (Math.random() * 3) | 0, 0, 3); }
      for (let i = 0; i < 14 * pq; i++) { const s = rnd(0.02, 0.06); this.chips.spawn(x, y + 0.15, z, rnd(-6, 6), rnd(2, 8), rnd(-6, 6), s * rnd(1, 2), s * 0.6, s, 0.25, 0.24, 0.23, rnd(3, 6)); }
      const h = this._hit || (this._hit = { t: 0, tOut: 0, col: null, nx: 0, ny: 0, nz: 0 });
      if (this.sim.world.raycast(x, y + 0.1, z, 0, -1, 0, 1.6, 2, h) && !h.col.surface) this.decals.add(x, y + 0.1 - h.t, z, 0, 1, 0, big ? 3.2 : 2.2, 6, 1, 1, 1, 0.9);
      this.ring(x, y + 0.3, z, big ? 5 : 3.5, 0.25, 0xffd9a0, 0.35);
    } else {
      for (let i = 0; i < 10 * pq; i++) A.spawn(x, y, z, rnd(-6, 6), rnd(-2, 6), rnd(-6, 6), rnd(0.2, 0.5), 0.05, 0.015, 1, 1, 1, 1, 3, 6, 0.6);
      A.spawn(x, y, z, 0, 0, 0, 0.12, 1.5, 3.5, 1, 1, 1, 1, 4, 0, 0, 0, 0, 0);
      for (let i = 0; i < 5 * pq; i++) S.spawn(x, y, z, rnd(-1, 1), rnd(0.2, 1.5), rnd(-1, 1), rnd(1, 2), 0.3, rnd(0.8, 1.4), 0.75 * k, 0.75 * k, 0.75 * k, 0.35, (Math.random() * 3) | 0, -0.2, 1.5);
    }
    this.shake = Math.max(this.shake, big ? 1 : 0.6);
  }

  ring(x, y, z, radius, dur, color, alpha = 0.3) {
    for (const m of this.rings) if (!m.visible) { m.visible = true; m.position.set(x, y, z); m.userData.t = 0; m.userData.dur = dur; m.userData.r = radius; m.userData.a = alpha; m.material.color.set(color); return; }
  }

  sparks(x, y, z, n = 3, col = 0xffb060) {
    _c.set(col);
    for (let i = 0; i < n * this.pq; i++) this.add.spawn(x, y, z, rnd(-2.5, 2.5), rnd(-0.5, 3.5), rnd(-2.5, 2.5), rnd(0.2, 0.55), 0.03, 0.01, _c.r, _c.g, _c.b, 1, 3, 9, 0.8);
  }
  smoke(x, y, z, n = 1, size = 0.5, alpha = 0.3) {
    const a = this.amb(x, y, z), k = Math.min(1.1, 0.3 + (a.r + a.g + a.b) * 0.4);
    for (let i = 0; i < n; i++) this.soft.spawn(x + rnd(-0.1, 0.1), y, z + rnd(-0.1, 0.1), rnd(-0.2, 0.2), rnd(0.3, 0.8), rnd(-0.2, 0.2), rnd(1.2, 2.2), size * 0.4, size * rnd(1, 1.8), 0.5 * k, 0.5 * k, 0.5 * k, alpha, (Math.random() * 3) | 0, -0.15, 1);
  }

  update(dt, cam) {
    this.soft.update(dt, cam); this.add.update(dt, cam);
    this.chips.update(dt); this.glass.update(dt); this.shells.update(dt);
    // debris lighting follows the camera's surroundings
    const a = this.amb(cam.position.x, cam.position.y - 0.5, cam.position.z);
    setBake(this.dmat, a.r, a.g, a.b, 0.5); setBake(this.gmat, a.r, a.g, a.b, 0.6); setBake(this.smat, a.r, a.g, a.b, 0.6);
    for (const l of this.lights) { const u = l.userData; if (u.t < u.dur) { u.t += dt; const k = Math.max(0, 1 - u.t / u.dur); l.intensity = u.peak * k * k; } else l.intensity = 0; }
    for (const m of this.rings) { if (!m.visible) continue; const u = m.userData; u.t += dt; const k = u.t / u.dur; if (k >= 1) { m.visible = false; continue; } const s = u.r * (0.15 + 0.85 * (1 - (1 - k) * (1 - k))); m.scale.set(s, s, s); m.material.opacity = u.a * (1 - k); }
    // tracers
    let n = 0; const cp = cam.position;
    for (const t of this.tr) {
      if (!t.on) continue;
      t.t += dt; if (t.t >= t.dur) { t.on = false; continue; }
      const head = (t.t / t.dur) * t.len, tail = Math.max(0, head - Math.min(14, t.len * 0.4));
      const mx = t.x0 + t.dx * (head + tail) / 2, my = t.y0 + t.dy * (head + tail) / 2, mz = t.z0 + t.dz * (head + tail) / 2;
      // quad basis: X along the tracer, Y perpendicular facing the camera
      const vx = cp.x - mx, vy = cp.y - my, vz = cp.z - mz;
      let ux = t.dy * vz - t.dz * vy, uy = t.dz * vx - t.dx * vz, uz = t.dx * vy - t.dy * vx; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const nx = t.dy * uz - t.dz * uy, ny = t.dz * ux - t.dx * uz, nz = t.dx * uy - t.dy * ux;
      const L = head - tail, Wd = 0.012 + Math.hypot(vx, vy, vz) * 0.0012;
      _mtx.set(t.dx * L, ux * Wd, nx, mx, t.dy * L, uy * Wd, ny, my, t.dz * L, uz * Wd, nz, mz, 0, 0, 0, 1);
      this.trMesh.setMatrixAt(n++, _mtx);
    }
    this.trMesh.count = n; if (n) this.trMesh.instanceMatrix.needsUpdate = true;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  get activeParticles() { return this.soft.n + this.add.n + this.chips.n + this.glass.n + this.shells.n; }
  clear() { this.soft.n = 0; this.add.n = 0; this.chips.clear(); this.glass.clear(); this.shells.clear(); this.decals.clear(); for (const t of this.tr) t.on = false; }
  dispose() { this.engine.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.patlas.dispose(); this.datlas.dispose(); }
}
