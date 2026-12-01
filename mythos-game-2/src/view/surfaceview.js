// GPU side of destructible surfaces. Every Surface owns one layer of a shared
// RGBA8 array texture; the fragment shader discards destroyed texels and draws
// the wall cavity (studs / inner face of the far sheet) with a cheap parallax
// lookup, so holes have visible depth without any geometry rebuilds.
import * as THREE from 'three';
import { MAX_W, MAX_H } from '../sim/surface.js';
import { MATDEFS, patchBake } from './materials.js';
import { patchWorld } from './worldmat.js';

const STYLE = {
  drywall: { stud: 0x9a7a52, back: 0x6e6a60, edge: 0xdedbd2, studRough: 0.8 },
  floor: { stud: 0x7a5c3a, back: 0x4a4038, edge: 0xb89a6a, studRough: 0.85 },
  hatch: { stud: 0x6a5238, back: 0x3a3028, edge: 0xb89a6a, studRough: 0.85 },
  barricade: { stud: 0x7a5c3a, back: 0x3c2c1c, edge: 0xd2b07a, studRough: 0.9 },
};

function patchSurface(mat, maskTex, style) {
  const st = STYLE[style] || STYLE.drywall;
  const U = { uMask: { value: maskTex }, uStud: { value: new THREE.Color(st.stud) }, uBack: { value: new THREE.Color(st.back) }, uEdge: { value: new THREE.Color(st.edge) } };
  mat.userData.surfU = U;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aMask; attribute vec4 aSurf;
varying vec3 vMask; varying vec4 vSurf; varying vec3 vWPos; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vMask = aMask; vSurf = aSurf; vWPos = position; vWN = normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uMask; uniform vec3 uStud; uniform vec3 uBack; uniform vec3 uEdge;
varying vec3 vMask; varying vec4 vSurf; varying vec3 vWPos; varying vec3 vWN;
float sfHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sfNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(sfHash(i), sfHash(i+vec2(1,0)), f.x), mix(sfHash(i+vec2(0,1)), sfHash(i+vec2(1,1)), f.x), f.y); }
vec4 sfTex(vec2 uv){ vec2 tx = vec2(1.0/${MAX_W}.0, 1.0/${MAX_H}.0); return texture(uMask, vec3(clamp(uv, tx*0.5, vSurf.zw - tx*0.5), vMask.z)); }`)
      .replace('void main() {', `void main() {
  vec4 sfM = sfTex(vMask.xy);
  float sfIn = 0.0;
  vec2 sfPx = vMask.xy * vec2(${MAX_W}.0, ${MAX_H}.0);
  float sfJ = (sfNoise(sfPx * 2.7) - 0.5) * 0.34 + (sfNoise(sfPx * 0.9) - 0.5) * 0.22;
  float sfSolid = sfM.r + sfJ * step(0.02, sfM.r) * step(sfM.r, 0.98);
  if (sfSolid < 0.5) {
    vec3 vd = normalize(vWPos - cameraPosition);
    float dn = max(0.12, abs(dot(vd, vWN)));
    vec3 aU = abs(vWN.x) > 0.5 ? vec3(0.,0.,1.) : vec3(1.,0.,0.);
    vec3 aV = abs(vWN.y) > 0.5 ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
    vec2 dm = vec2(dot(vd, aU), dot(vd, aV)) / dn * vSurf.y * vSurf.x * vec2(1.0/${MAX_W}.0, 1.0/${MAX_H}.0);
    vec4 m1 = sfTex(vMask.xy + dm * 0.5);
    if (m1.g > 0.5) sfIn = 1.0;
    else { vec4 m2 = sfTex(vMask.xy + dm); if (m2.r > 0.5) sfIn = 2.0; else { vec4 m3 = sfTex(vMask.xy + dm * 0.25); if (m3.g > 0.5) sfIn = 1.0; else discard; } }
  }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  if (sfIn > 1.5) { diffuseColor.rgb = uBack * (0.5 + 0.2 * sfNoise(sfPx * 0.6)); }
  else if (sfIn > 0.5) { diffuseColor.rgb = uStud * (0.55 + 0.35 * sfNoise(vec2(sfPx.x * 3.0, sfPx.y * 0.25))); }
  else {
    float e = smoothstep(0.5, 0.97, sfSolid);
    diffuseColor.rgb = mix(uEdge * (0.75 + 0.3 * sfNoise(sfPx * 4.0)), diffuseColor.rgb, e);
    if (sfM.b > 0.5) {
      vec2 mp = sfPx / vSurf.x; // metres on the surface
      vec2 pc = fract(mp / vec2(0.9, 1.45)); vec2 pe = min(pc, 1.0 - pc) * vec2(0.9, 1.45);
      float seam = smoothstep(0.0, 0.012, min(pe.x, pe.y));
      vec2 rv = fract(mp / 0.225) - 0.5; float riv = smoothstep(0.09, 0.06, length(rv)) * step(min(pe.x, pe.y), 0.09);
      float streak = sfNoise(vec2(mp.x * 3.0, mp.y * 40.0)) * 0.6 + sfNoise(mp * 9.0) * 0.4;
      diffuseColor.rgb = vec3(0.27, 0.29, 0.31) * (0.82 + 0.3 * streak) * mix(0.35, 1.0, seam) + riv * 0.16;
      // hazard stripe along the top edge
      float hz = step(vSurf.w * float(${MAX_H}) / vSurf.x - 0.16, mp.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.75, 0.55, 0.08), vec3(0.06), step(0.5, fract((mp.x + mp.y) * 3.5))), hz * 0.9);
    }
    diffuseColor.rgb *= mix(1.0, 0.08, clamp(sfM.a * 1.15, 0.0, 1.0));
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (sfIn > 0.5) roughnessFactor = 0.9; else if (sfM.b > 0.5) roughnessFactor = 0.62;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  if (sfIn < 0.5 && sfM.b > 0.5) metalnessFactor = 0.25;`)
      .replace('#include <normal_fragment_maps>', `if (sfIn < 0.5 && sfM.b < 0.5) {
#include <normal_fragment_maps>
  }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  if (sfIn > 0.5) { iblIrradiance *= 0.45; radiance *= 0.2; }`);
  };
  const k = (mat.customProgramCacheKey ? mat.customProgramCacheKey() : '') + '|surf';
  mat.customProgramCacheKey = () => k;
  return mat;
}

function depthMaterial(maskTex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMask = { value: maskTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMask; attribute vec4 aSurf; varying vec3 vMask; varying vec4 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vSurf = aSurf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uMask; varying vec3 vMask; varying vec4 vSurf;`)
      .replace('void main() {', `void main() {
  vec2 tx = vec2(1.0/${MAX_W}.0, 1.0/${MAX_H}.0);
  vec4 sfM = texture(uMask, vec3(clamp(vMask.xy, tx*0.5, vSurf.zw - tx*0.5), vMask.z));
  if (sfM.r < 0.5 && sfM.g < 0.5) discard;`);
  };
  return m;
}

// Depth-only proxy for the depth pre-pass. Discards a superset of what the colour
// shader discards so holes never get filled in.
function prepassMaterial(maskTex) {
  return new THREE.ShaderMaterial({
    uniforms: { uMask: { value: maskTex } }, colorWrite: false, glslVersion: THREE.GLSL3,
    vertexShader: `in vec3 aMask; in vec4 aSurf; out vec3 vMask; out vec4 vSurf;
      void main(){ vMask = aMask; vSurf = aSurf; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: `precision highp float; precision highp sampler2DArray; uniform sampler2DArray uMask; in vec3 vMask; in vec4 vSurf; out vec4 o;
      void main(){ vec2 tx = vec2(1.0/${MAX_W}.0, 1.0/${MAX_H}.0);
        if (texture(uMask, vec3(clamp(vMask.xy, tx*0.5, vSurf.zw - tx*0.5), vMask.z)).r < 0.8) discard; o = vec4(0.0); }`,
  });
}

export class SurfaceView {
  constructor(world, materials, renderer) {
    this.world = world; this.materials = materials;
    const n = Math.max(1, world.surfaces.length);
    this.layers = n;
    this.data = new Uint8Array(MAX_W * MAX_H * 4 * n);
    const tex = this.tex = new THREE.DataArrayTexture(this.data, MAX_W, MAX_H, n);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.colorSpace = THREE.NoColorSpace;
    this.versions = new Int32Array(n).fill(-1);
    this.mats = new Map();
    this.group = new THREE.Group(); this.proxies = new THREE.Group();
    this.depthMat = depthMaterial(tex);
    this.preMat = prepassMaterial(tex);
    this.first = true;
    this._build();
    this.update(true);
  }

  _material(style) {
    let m = this.mats.get(style);
    if (!m) {
      m = this.materials._worldBase();
      patchSurface(m, this.tex, style); patchWorld(m, this.materials.arrays || this.materials.initArrays()); patchBake(m, false);
      this.mats.set(style, m);
    }
    return m;
  }

  _build() {
    // accumulate quads per (material, style, zone)
    const B = new Map();
    const get = (mat, style, zone) => { const k = style + '|' + zone; let b = B.get(k); if (!b) { b = { style, zone, pos: [], nor: [], uv: [], mask: [], surf: [], tint: [], matp: [], idx: [], count: 0 }; B.set(k, b); } return b; };
    for (const s of this.world.surfaces) {
      const ext = [s.w / MAX_W, s.h / MAX_H];
      for (let side = 0; side < 2; side++) {
        const mat = side === 0 ? s.matA : s.matB;
        const b = get(mat, s.style, s.zone);
        const sc = 1 / (MATDEFS[mat] ? MATDEFS[mat].s : 1);
        const vp = this.materials.params(mat);
        const sgn = side === 0 ? 1 : -1;
        const c = s.n + sgn * s.thick / 2;
        const ul = s.u1 - s.u0, vl = s.v1 - s.v0;
        const nu = Math.max(1, Math.ceil(ul / 0.8)), nv = Math.max(1, Math.ceil(vl / 0.8));
        const base = b.count;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const u = s.u0 + ul * i / nu, v = s.v0 + vl * j / nv;
          if (s.axis === 0) { b.pos.push(c, v, u); b.nor.push(sgn, 0, 0); }
          else if (s.axis === 2) { b.pos.push(u, v, c); b.nor.push(0, 0, sgn); }
          else { b.pos.push(u, c, v); b.nor.push(0, sgn, 0); }
          b.uv.push(u * sc, v * sc);
          b.mask.push((u - s.u0) * s.res / MAX_W, (v - s.v0) * s.res / MAX_H, s.id);
          b.surf.push(s.res, s.thick, ext[0], ext[1]);
          b.tint.push(vp.tint[0], vp.tint[1], vp.tint[2], vp.tint[3]); b.matp.push(vp.matp[0], vp.matp[1], vp.matp[2], vp.matp[3]);
        }
        b.count += (nu + 1) * (nv + 1);
        // winding so the face points along sgn * axis
        let flip; if (s.axis === 0) flip = sgn > 0; else if (s.axis === 2) flip = sgn < 0; else flip = sgn > 0;
        // axis 0: u=z, v=y  (z x y = -x)  -> flip for +x
        // axis 2: u=x, v=y  (x x y = +z)  -> flip for -z
        // axis 1: u=x, v=z  (x x z = -y)  -> flip for +y
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
          const a = base + j * (nu + 1) + i, bb = a + 1, cc = a + nu + 1, d = cc + 1;
          if (flip) b.idx.push(a, cc, bb, bb, cc, d); else b.idx.push(a, bb, cc, bb, d, cc);
        }
      }
    }
    for (const b of B.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.nor), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2));
      g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(b.mask), 3));
      g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(b.surf), 4));
      g.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(b.tint), 4, true));
      g.setAttribute('aMatP', new THREE.BufferAttribute(new Uint8Array(b.matp), 4, true));
      const bk = new Float32Array(b.count * 4); for (let i = 0; i < b.count; i++) { bk[i * 4] = bk[i * 4 + 1] = bk[i * 4 + 2] = 0.6; bk[i * 4 + 3] = 1; }
      g.setAttribute('aBake', new THREE.BufferAttribute(bk, 4));
      g.setIndex(b.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.idx), 1) : new THREE.BufferAttribute(new Uint16Array(b.idx), 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, this._material(b.style));
      mesh.castShadow = b.style !== 'barricade'; mesh.receiveShadow = true; mesh.customDepthMaterial = this.depthMat;
      mesh.matrixAutoUpdate = false; mesh.userData.zone = b.zone; mesh.userData.surface = true;
      this.group.add(mesh);
      const pre = new THREE.Mesh(g, this.preMat); pre.matrixAutoUpdate = false; pre.layers.set(2); pre.userData.proxy = true; pre.userData.zone = b.zone;
      mesh.userData.proxyMesh = pre; this.proxies.add(pre);
    }
  }

  // Copy changed mask rows into the array texture and flag layers for upload.
  // Returns true when something changed (callers refresh the shadow map).
  update(force) {
    const sfs = this.world.surfaces; let any = false, n = 0;
    for (let i = 0; i < sfs.length; i++) {
      const s = sfs[i];
      if (!force && this.versions[i] === s.version) continue;
      if (!force && n >= 12) break; // spread big bursts over frames
      this.versions[i] = s.version; n++;
      const y0 = force ? 0 : s.dy0, y1 = force ? s.h : s.dy1, x0 = force ? 0 : s.dx0, x1 = force ? s.w : s.dx1;
      const lo = i * MAX_W * MAX_H * 4;
      for (let y = y0; y < y1; y++) {
        const src = (y * s.w + x0) * 4, dst = lo + (y * MAX_W + x0) * 4;
        this.data.set(s.mask.subarray(src, src + (x1 - x0) * 4), dst);
      }
      s.dx0 = s.dy0 = 0; s.dx1 = s.dy1 = 0;
      if (!force) this.tex.addLayerUpdate(i);
      any = true;
    }
    if (any) this.tex.needsUpdate = true;
    return any;
  }

  dispose() {
    this.tex.dispose(); this.depthMat.dispose(); this.preMat.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
}
