// Single-material world rendering. Every PBR texture set is packed into two
// array textures (albedo+roughness, normal+metalness) and per-material values
// (tint, layer, normal scale, roughness, metalness, emission) travel as vertex
// attributes. All static geometry in a zone therefore renders in ONE draw call
// regardless of how many surface finishes it uses.
import * as THREE from 'three';
import { getTexture } from './textures.js';
import { MATDEFS } from './materials.js';

export const TEX_SIZE = { 0.5: 256, 1: 512, 2: 512 };

function pixelsOf(img, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, size, size);
  return x.getImageData(0, 0, size, size).data;
}

export class TexArrays {
  constructor(assets, quality = 1) {
    this.size = TEX_SIZE[quality] || 512;
    this.assets = assets;
    this.layers = new Map();
    const kinds = [];
    for (const k in MATDEFS) { const t = MATDEFS[k].tex; if (!this.layers.has(t)) { this.layers.set(t, kinds.length); kinds.push(t); } }
    this.kinds = kinds;
    const n = kinds.length, s = this.size, px = s * s * 4;
    this.alb = new Uint8Array(px * n); this.nrm = new Uint8Array(px * n);
    for (let i = 0; i < n; i++) this._fill(i, kinds[i]);
    const mk = (data, srgb) => {
      const t = new THREE.DataArrayTexture(data, s, s, n);
      t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    };
    this.albedo = mk(this.alb, true); this.normal = mk(this.nrm, false);
    // CPU copies are no longer needed once uploaded
    this.albedo.onUpdate = () => { this.alb = null; }; this.normal.onUpdate = () => { this.nrm = null; };
  }

  _fill(layer, kind) {
    const s = this.size, off = layer * s * s * 4, A = this.alb, N = this.nrm;
    let set;
    if (kind.startsWith('file:')) set = this.assets.texSet(kind.slice(5)); else set = getTexture(kind);
    const m = set.map && set.map.image ? pixelsOf(set.map.image, s) : null;
    const r = set.roughnessMap && set.roughnessMap.image ? pixelsOf(set.roughnessMap.image, s) : null;
    const nm = set.normalMap && set.normalMap.image ? pixelsOf(set.normalMap.image, s) : null;
    const bm = !nm && set.bumpMap && set.bumpMap.image ? pixelsOf(set.bumpMap.image, s) : null;
    for (let i = 0; i < s * s; i++) {
      const o = off + i * 4, j = i * 4;
      if (m) { A[o] = m[j]; A[o + 1] = m[j + 1]; A[o + 2] = m[j + 2]; } else { A[o] = A[o + 1] = A[o + 2] = 255; }
      A[o + 3] = r ? r[j + 1] : 215;
      if (nm) { N[o] = nm[j]; N[o + 1] = nm[j + 1]; }
      else if (bm) {
        const x = i % s, y = (i / s) | 0, xm = (x + s - 1) % s, xp = (x + 1) % s, ym = (y + s - 1) % s, yp = (y + 1) % s;
        const dx = (bm[(y * s + xp) * 4] - bm[(y * s + xm) * 4]) / 255 * 2.2, dy = (bm[(yp * s + x) * 4] - bm[(ym * s + x) * 4]) / 255 * 2.2;
        const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        N[o] = (-dx * il * 0.5 + 0.5) * 255; N[o + 1] = (dy * il * 0.5 + 0.5) * 255;
      } else { N[o] = 128; N[o + 1] = 128; }
      N[o + 2] = set.metal && r ? r[j + 2] : 255; N[o + 3] = 255;
    }
  }

  layerOf(tex) { const l = this.layers.get(tex); return l === undefined ? 0 : l; }
  dispose() { this.albedo.dispose(); this.normal.dispose(); }
}

// Per-vertex material parameters as two RGBA8 tuples. Cached per material key.
const VP = new Map();
export function vertexParams(key, arrays) {
  let p = VP.get(key);
  if (p) return p;
  const d = MATDEFS[key] || MATDEFS.plaster;
  const c = new THREE.Color(d.emissive !== undefined ? d.emissive : d.color); // stored as sRGB bytes, linearised in the shader
  const flat = d.tex === 'flat';
  const rough = flat ? (d.rough ?? 0.8) : (d.rough !== undefined ? d.rough / 0.8 : 1);
  const hex = d.emissive !== undefined ? d.emissive : d.color;
  p = {
    tint: [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.round(255 * Math.min(1, d.metal || 0))],
    matp: [arrays.layerOf(d.tex), Math.round(255 * Math.min(1, (d.ns || 0) / 2)), Math.round(255 * Math.min(1, rough / 2)), Math.round(255 * Math.min(1, (d.emissive !== undefined ? (d.ei || 1) : 0) / 8))],
    s: d.s || 1, glass: !!d.glass, emissive: d.emissive !== undefined,
  };
  void c;
  VP.set(key, p);
  return p;
}
export function clearVertexParams() { VP.clear(); }

// Patch a MeshStandardMaterial to read all PBR inputs from the arrays + vertex attributes.
export function patchWorld(mat, arrays) {
  const U = { uAlb: { value: arrays.albedo }, uNrm: { value: arrays.normal } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aTint; attribute vec4 aMatP;
varying vec4 vTint; varying vec4 vMatP; varying vec2 vWUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vTint = aTint; vMatP = aMatP; vWUv = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uAlb; uniform sampler2DArray uNrm;
varying vec4 vTint; varying vec4 vMatP; varying vec2 vWUv;
vec3 wSrgb(vec3 c){ return pow(c, vec3(2.2)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float wLayer = floor(vMatP.x * 255.0 + 0.5);
  vec4 wA = texture(uAlb, vec3(vWUv, wLayer));
  vec4 wN = texture(uNrm, vec3(vWUv, wLayer));
  float wEmis = vMatP.w * 8.0;
  vec3 wTint = wSrgb(vTint.rgb);
  diffuseColor.rgb *= wEmis > 0.0 ? vec3(0.03) : wA.rgb * wTint;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(wA.a * vMatP.z * 2.0, 0.045, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor = vTint.a * wN.b;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float wNs = vMatP.y * 2.0;
    if (wNs > 0.001) {
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
      vec2 st0 = dFdx(vWUv), st1 = dFdy(vWUv);
      vec3 Nn = normal;
      vec3 q1p = cross(q1, Nn), q0p = cross(Nn, q0);
      vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
      float det = max(dot(T, T), dot(B, B));
      float sc = det == 0.0 ? 0.0 : inversesqrt(det);
      vec2 mxy = (wN.xy * 2.0 - 1.0) * wNs;
      normal = normalize(T * (mxy.x * sc) + B * (mxy.y * sc) + Nn * sqrt(max(0.0, 1.0 - min(1.0, dot(mxy, mxy) * 0.25))));
    }
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += wTint * wEmis;`);
  };
  const k = (mat.customProgramCacheKey ? mat.customProgramCacheKey() : '') + '|world';
  mat.customProgramCacheKey = () => k;
  return mat;
}
