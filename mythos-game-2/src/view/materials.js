// Material library. Every world material is a MeshStandardMaterial patched to
// take baked irradiance (per-vertex attribute for static geometry, uniform for
// dynamic objects) instead of image-based diffuse light, so interiors are dark
// where they should be and lamps / sky / bounced sun light them for free.
import * as THREE from 'three';
import { getTexture } from './textures.js';
import { TexArrays, patchWorld, vertexParams } from './worldmat.js';

// tex: procedural generator key or 'file:<name>' (photo textures loaded by Assets)
// s: metres per texture repeat
export const MATDEFS = {
  // --- wall finishes
  paint_white: { tex: 'paint', color: 0xe9e6df, s: 2.2, ns: 0.16 },
  paint_warm: { tex: 'paint', color: 0xdcd0bb, s: 2.2, ns: 0.16 },
  paint_grey: { tex: 'paint', color: 0x9da1a3, s: 2.2, ns: 0.16 },
  paint_charcoal: { tex: 'paint', color: 0x3c4044, s: 2.2, ns: 0.16 },
  paint_blue: { tex: 'paint', color: 0x5d7890, s: 2.2, ns: 0.16 },
  paint_navy: { tex: 'paint', color: 0x2b3a4d, s: 2.2, ns: 0.16 },
  paint_sage: { tex: 'paint', color: 0x8d9c84, s: 2.2, ns: 0.16 },
  paint_terra: { tex: 'paint', color: 0xb0745a, s: 2.2, ns: 0.16 },
  paint_cream: { tex: 'paint', color: 0xefe6d2, s: 2.2, ns: 0.16 },
  paint_range: { tex: 'paint', color: 0x7d868e, s: 2.2, ns: 0.16 },
  plaster: { tex: 'plaster', color: 0xe6e2da, s: 2.5, ns: 0.8 },
  ceiling: { tex: 'plaster', color: 0xf0eee9, s: 3, ns: 0.4 },
  ceiling_dark: { tex: 'plaster', color: 0x4a4c50, s: 3, ns: 0.4 },
  stucco: { tex: 'stucco', color: 0xe4ddd0, s: 2.4, ns: 1 },
  stucco_dark: { tex: 'stucco', color: 0x54585c, s: 2.4, ns: 1 },
  brick: { tex: 'file:brick', color: 0xb8a696, s: 2.4, ns: 1, bump: true },
  stone: { tex: 'stone', color: 0xffffff, s: 2.4, ns: 1 },
  wood_clad: { tex: 'wood_deck', color: 0xa8825c, s: 1.6, ns: 1 },
  acoustic: { tex: 'grid_panel', color: 0xa4a8ac, s: 1.2, ns: 1 },
  // --- concrete & ground
  concrete: { tex: 'concrete', color: 0xb9b6b0, s: 3.2, ns: 1 },
  concrete_dark: { tex: 'concrete', color: 0x6c6c6c, s: 3.2, ns: 1 },
  concrete_floor: { tex: 'concrete', color: 0x9a9894, s: 4, ns: 0.7, rough: 0.75 },
  epoxy: { tex: 'concrete', color: 0x73787c, s: 5, ns: 0.25, rough: 0.42 },
  asphalt: { tex: 'asphalt', color: 0xffffff, s: 3, ns: 1 },
  pavers: { tex: 'pavers', color: 0xffffff, s: 2.4, ns: 1 },
  gravel: { tex: 'gravel', color: 0xffffff, s: 2.0, ns: 1 },
  grass: { tex: 'file:grass', color: 0x8fa070, s: 5, ns: 0, rough: 1 },
  dirt: { tex: 'dirt', color: 0xffffff, s: 2.5, ns: 1 },
  roof: { tex: 'roof', color: 0xffffff, s: 3, ns: 1 },
  // --- floors
  wood_floor: { tex: 'file:hardwood', color: 0xc8a888, s: 1.5, ns: 0.6, bump: true },
  wood_floor_dark: { tex: 'file:hardwood', color: 0x6a5545, s: 1.5, ns: 0.6, bump: true },
  wood_planks: { tex: 'wood_planks', color: 0xffffff, s: 2.2, ns: 1 },
  wood_deck: { tex: 'wood_deck', color: 0xffffff, s: 2.0, ns: 1 },
  tile_white: { tex: 'tile_white', color: 0xffffff, s: 2.4, ns: 1 },
  tile_dark: { tex: 'tile_dark', color: 0xffffff, s: 2.4, ns: 1 },
  tile_subway: { tex: 'tile_subway', color: 0xffffff, s: 0.62, ns: 1 },
  tile_terracotta: { tex: 'terracotta', color: 0xffffff, s: 1.6, ns: 1 },
  marble: { tex: 'marble', color: 0xffffff, s: 2.4, ns: 0.6 },
  marble_dark: { tex: 'marble_dark', color: 0xffffff, s: 2.4, ns: 0.6 },
  carpet_grey: { tex: 'carpet', color: 0x7b7f86, s: 1.2, ns: 1 },
  carpet_beige: { tex: 'carpet', color: 0xb9a78c, s: 1.2, ns: 1 },
  carpet_navy: { tex: 'carpet', color: 0x2f3b55, s: 1.2, ns: 1 },
  carpet_red: { tex: 'carpet', color: 0x7a2f2a, s: 1.2, ns: 1 },
  rubber_floor: { tex: 'rubber', color: 0x2b2d30, s: 1.0, ns: 1 },
  // --- wood & furniture
  wood_oak: { tex: 'wood_oak', color: 0xffffff, s: 1.2, ns: 0.8 },
  wood_walnut: { tex: 'wood_walnut', color: 0xffffff, s: 1.2, ns: 0.8 },
  wood_pale: { tex: 'wood_pale', color: 0xffffff, s: 1.2, ns: 0.8 },
  wood_black: { tex: 'wood_black', color: 0xffffff, s: 1.2, ns: 0.8 },
  wood_rough: { tex: 'wood_rough', color: 0xffffff, s: 1.2, ns: 1 },
  wood_white: { tex: 'wood_pale', color: 0xf2efe8, s: 1.2, ns: 0.4, rough: 0.5, wash: 0.85 },
  trim_white: { tex: 'paint', color: 0xf3f1ec, s: 1.5, ns: 0.2, rough: 0.5 },
  trim_dark: { tex: 'paint', color: 0x2a2b2d, s: 1.5, ns: 0.2, rough: 0.5 },
  door_wood: { tex: 'wood_walnut', color: 0xffffff, s: 1.4, ns: 0.8 },
  door_white: { tex: 'paint', color: 0xeeebe4, s: 1.5, ns: 0.3, rough: 0.45 },
  barricade: { tex: 'barricade', color: 0xffffff, s: 1.25, ns: 1 },
  hatch: { tex: 'wood_planks', color: 0x9a8468, s: 1.5, ns: 1 },
  laminate_white: { tex: 'flat', color: 0xf1f0ed, s: 1, ns: 0, rough: 0.35 },
  laminate_black: { tex: 'flat', color: 0x1b1c1e, s: 1, ns: 0, rough: 0.3 },
  laminate_grey: { tex: 'flat', color: 0x8b8e92, s: 1, ns: 0, rough: 0.4 },
  // --- fabric / soft
  fabric_grey: { tex: 'fabric', color: 0x74777c, s: 0.5, ns: 1 },
  fabric_beige: { tex: 'fabric', color: 0xc2b299, s: 0.5, ns: 1 },
  fabric_navy: { tex: 'fabric', color: 0x2a3550, s: 0.5, ns: 1 },
  fabric_green: { tex: 'fabric', color: 0x47583f, s: 0.5, ns: 1 },
  fabric_red: { tex: 'fabric', color: 0x8a2f2b, s: 0.5, ns: 1 },
  fabric_white: { tex: 'fabric', color: 0xe9e6e0, s: 0.5, ns: 1 },
  fabric_black: { tex: 'fabric', color: 0x1e1f22, s: 0.5, ns: 1 },
  fabric_mustard: { tex: 'fabric', color: 0xb98b2f, s: 0.5, ns: 1 },
  canvas_tan: { tex: 'canvas', color: 0x9a8a68, s: 0.4, ns: 1 },
  canvas_olive: { tex: 'canvas', color: 0x4c5238, s: 0.4, ns: 1 },
  nylon_black: { tex: 'nylon', color: 0x1c1d20, s: 0.3, ns: 1 },
  leather_brown: { tex: 'leather', color: 0x5a3a26, s: 0.6, ns: 1 },
  leather_black: { tex: 'leather', color: 0x1c1b1b, s: 0.6, ns: 1 },
  leather_tan: { tex: 'leather', color: 0xa07850, s: 0.6, ns: 1 },
  // --- metals
  metal_brushed: { tex: 'metal_brushed', color: 0xd0d2d4, s: 1, ns: 0.6, metal: 1 },
  steel: { tex: 'metal_brushed', color: 0xaeb2b6, s: 1, ns: 0.6, metal: 1 },
  metal_dark: { tex: 'metal_raw', color: 0x4a4d52, s: 1, ns: 0.8, metal: 1 },
  metal_black: { tex: 'metal_raw', color: 0x1d1e21, s: 1, ns: 0.6, metal: 0.9 },
  metal_white: { tex: 'paint', color: 0xe6e6e4, s: 1, ns: 0.2, rough: 0.4 },
  metal_red: { tex: 'paint', color: 0xa02a22, s: 1, ns: 0.2, rough: 0.4 },
  metal_yellow: { tex: 'paint', color: 0xc9a227, s: 1, ns: 0.2, rough: 0.45 },
  metal_blue: { tex: 'paint', color: 0x2c4a78, s: 1, ns: 0.2, rough: 0.4 },
  metal_green: { tex: 'paint', color: 0x3c5a40, s: 1, ns: 0.2, rough: 0.45 },
  chrome: { tex: 'flat', color: 0xe8eaec, s: 1, ns: 0, rough: 0.08, metal: 1, flatMetal: true },
  brass: { tex: 'metal_brushed', color: 0xc9a25a, s: 1, ns: 0.5, metal: 1 },
  copper: { tex: 'metal_brushed', color: 0xb8704a, s: 1, ns: 0.5, metal: 1 },
  gunmetal: { tex: 'gunmetal', color: 0x34363a, s: 0.35, ns: 0.6, metal: 0.92 },
  gun_steel: { tex: 'gunmetal', color: 0x55585e, s: 0.3, ns: 0.6, metal: 1 },
  gun_tan: { tex: 'polymer', color: 0x8d7b5c, s: 0.12, ns: 0.8 },
  gun_green: { tex: 'polymer', color: 0x444b38, s: 0.12, ns: 0.8 },
  gun_fde: { tex: 'gunmetal', color: 0x9a8662, s: 0.3, ns: 0.6, metal: 0.55 },
  gun_odg: { tex: 'gunmetal', color: 0x5a6148, s: 0.3, ns: 0.6, metal: 0.55 },
  // weapon / gadget / glove finishes (tuned to stay readable in dark interiors)
  wpn_metal: { tex: 'wpn_finish', color: 0x7c8087, s: 0.3, ns: 0.6, metal: 0.7 },
  wpn_steel: { tex: 'wpn_finish', color: 0xb9bcc2, s: 0.3, ns: 0.5, metal: 1 },
  wpn_poly: { tex: 'polymer', color: 0x4b4d52, s: 0.12, ns: 0.9 },
  wpn_poly_grey: { tex: 'polymer', color: 0x7b7e84, s: 0.12, ns: 0.9 },
  wpn_tan: { tex: 'polymer', color: 0xb59c72, s: 0.12, ns: 0.8 },
  wpn_green: { tex: 'polymer', color: 0x6c7458, s: 0.12, ns: 0.8 },
  wpn_fde: { tex: 'wpn_finish', color: 0xcdb68c, s: 0.3, ns: 0.6, metal: 0.4 },
  wpn_rubber: { tex: 'rubber', color: 0x3b3c3f, s: 0.1, ns: 1 },
  wpn_black: { tex: 'flat', color: 0x0b0b0c, s: 1, ns: 0, rough: 0.6 },
  glove_black: { tex: 'nylon', color: 0x44464b, s: 0.3, ns: 1 },
  glove_pad: { tex: 'leather', color: 0x3a3b3f, s: 0.6, ns: 1 },
  glove_hard: { tex: 'rubber', color: 0x303135, s: 0.1, ns: 1 },
  polymer: { tex: 'polymer', color: 0x1d1e20, s: 0.12, ns: 0.9 },
  polymer_grey: { tex: 'polymer', color: 0x4b4e53, s: 0.12, ns: 0.9 },
  rubber: { tex: 'rubber', color: 0x161718, s: 0.1, ns: 1 },
  shutter: { tex: 'shutter', color: 0xb9bcc0, s: 2, ns: 1, metal: 0.6 },
  shutter_dark: { tex: 'shutter', color: 0x4f5357, s: 2, ns: 1, metal: 0.6 },
  // --- plastics / misc
  plastic_white: { tex: 'flat', color: 0xecebe8, s: 1, ns: 0, rough: 0.4 },
  plastic_black: { tex: 'flat', color: 0x151618, s: 1, ns: 0, rough: 0.45 },
  plastic_grey: { tex: 'flat', color: 0x6d7074, s: 1, ns: 0, rough: 0.5 },
  plastic_red: { tex: 'flat', color: 0xb8322a, s: 1, ns: 0, rough: 0.45 },
  plastic_blue: { tex: 'flat', color: 0x2a5aa0, s: 1, ns: 0, rough: 0.45 },
  plastic_green: { tex: 'flat', color: 0x2f7a46, s: 1, ns: 0, rough: 0.45 },
  plastic_yellow: { tex: 'flat', color: 0xd9b526, s: 1, ns: 0, rough: 0.45 },
  plastic_orange: { tex: 'flat', color: 0xd96a1f, s: 1, ns: 0, rough: 0.45 },
  ceramic: { tex: 'flat', color: 0xf4f3f0, s: 1, ns: 0, rough: 0.12 },
  screen: { tex: 'flat', color: 0x050608, s: 1, ns: 0, rough: 0.08 },
  mirror: { tex: 'flat', color: 0xdfe6ea, s: 1, ns: 0, rough: 0.03, metal: 1, flatMetal: true },
  hedge: { tex: 'hedge', color: 0xffffff, s: 1.2, ns: 1 },
  leaves: { tex: 'hedge', color: 0xcfe0b0, s: 0.8, ns: 1 },
  bark: { tex: 'bark', color: 0xffffff, s: 1, ns: 1 },
  soil: { tex: 'dirt', color: 0x8a7a68, s: 1, ns: 1 },
  paper: { tex: 'flat', color: 0xe8e2d2, s: 1, ns: 0, rough: 0.9 },
  cardboard: { tex: 'canvas', color: 0xa98a5e, s: 0.6, ns: 0.5 },
  target_paper: { tex: 'flat', color: 0xe6e0d0, s: 1, ns: 0, rough: 0.95 },
  hazard: { tex: 'flat', color: 0xd9a514, s: 1, ns: 0, rough: 0.5 },
  water: { tex: 'flat', color: 0x1f4a5c, s: 1, ns: 0, rough: 0.05, metal: 0.2 },
  // --- emissive
  emit_warm: { tex: 'flat', color: 0x111111, s: 1, ns: 0, emissive: 0xffd9a0, ei: 3.2 },
  emit_cool: { tex: 'flat', color: 0x111111, s: 1, ns: 0, emissive: 0xdfeaff, ei: 3.2 },
  emit_white: { tex: 'flat', color: 0x111111, s: 1, ns: 0, emissive: 0xffffff, ei: 2.6 },
  emit_red: { tex: 'flat', color: 0x110000, s: 1, ns: 0, emissive: 0xff2a1a, ei: 3 },
  emit_green: { tex: 'flat', color: 0x001100, s: 1, ns: 0, emissive: 0x38ff6a, ei: 3 },
  emit_blue: { tex: 'flat', color: 0x000511, s: 1, ns: 0, emissive: 0x3aa0ff, ei: 3 },
  emit_amber: { tex: 'flat', color: 0x110800, s: 1, ns: 0, emissive: 0xffa028, ei: 3 },
  emit_screen: { tex: 'flat', color: 0x020304, s: 1, ns: 0, emissive: 0x4a7fb8, ei: 1.1, rough: 0.2 },
  // --- glass
  glass: { tex: 'flat', color: 0xbfd8dc, s: 1, ns: 0, rough: 0.04, glass: 0.16 },
  glass_dark: { tex: 'flat', color: 0x20282c, s: 1, ns: 0, rough: 0.04, glass: 0.55 },
  glass_frost: { tex: 'flat', color: 0xe6eef0, s: 1, ns: 0, rough: 0.5, glass: 0.5 },
  // --- props (appended by the prop library)
  solar_cell: { tex: 'flat', color: 0x0d1630, s: 1, ns: 0, rough: 0.16, metal: 0.35 },
};

// Vertex / uniform baked light injection.
export function patchBake(mat, dynamic) {
  if (dynamic) mat.userData.uBake = { value: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    if (dynamic) {
      sh.uniforms.uBake = mat.userData.uBake;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBake;\n#define vBake uBake');
    } else {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBake;\nvarying vec4 vBake;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = aBake;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBake;');
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n iblIrradiance = vBake.rgb;\n radiance *= vBake.a;\n#endif');
  };
  const key = (mat.customProgramCacheKey ? mat.customProgramCacheKey() : '') + (dynamic ? '|bakeU' : '|bakeA');
  mat.customProgramCacheKey = () => key;
  return mat;
}

export class Materials {
  constructor(assets) {
    this.assets = assets;
    this.cache = new Map();
    this.dyn = new Map();
    this.maxAniso = 8;
    this.arrays = null; this._world = null; this._worldDyn = new Map();
  }

  // --- single-material world rendering (see worldmat.js) ---------------------
  initArrays(quality = 1) { if (this.arrays) this.arrays.dispose(); this.arrays = new TexArrays(this.assets, quality); this._world = null; this._worldDyn.clear(); return this.arrays; }
  _worldBase() { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = 'world'; return m; }
  // static geometry: vertex-baked light
  get world() { if (!this._world) { if (!this.arrays) this.initArrays(); this._world = patchBake(patchWorld(this._worldBase(), this.arrays), false); } return this._world; }
  // dynamic objects: uniform probe light, shared per light group
  worldDyn(group = 'default') { let m = this._worldDyn.get(group); if (!m) { m = this.makeWorldDyn(); this._worldDyn.set(group, m); } return m; }
  makeWorldDyn() { if (!this.arrays) this.initArrays(); return patchBake(patchWorld(this._worldBase(), this.arrays), true); }
  params(key) { if (!this.arrays) this.initArrays(); return vertexParams(key, this.arrays); }

  _maps(def) {
    if (def.tex.startsWith('file:')) return this.assets.texSet(def.tex.slice(5));
    return getTexture(def.tex);
  }

  _make(key) {
    const def = MATDEFS[key];
    if (!def) { console.warn('unknown material', key); return this._make('plaster'); }
    const t = this._maps(def);
    const m = new THREE.MeshStandardMaterial({ color: def.color, roughness: 1, metalness: 0 });
    m.name = key;
    if (def.tex !== 'flat') {
      m.map = t.map; m.roughnessMap = t.roughnessMap;
      if (def.ns > 0 && t.normalMap) { m.normalMap = t.normalMap; m.normalScale = new THREE.Vector2(def.ns, def.ns); }
      else if (def.bump && t.bumpMap) { m.bumpMap = t.bumpMap; m.bumpScale = 1.2; }
      if (def.rough !== undefined) m.roughness = def.rough / 0.8;
      if (def.metal) { m.metalness = def.metal; if (t.metal) m.metalnessMap = t.roughnessMap; }
    } else {
      m.roughness = def.rough ?? 0.8; m.metalness = def.metal || 0;
    }
    if (def.emissive !== undefined) { m.emissive = new THREE.Color(def.emissive); m.emissiveIntensity = def.ei || 1; }
    if (def.glass) { m.transparent = true; m.opacity = def.glass; m.depthWrite = false; m.side = THREE.DoubleSide; m.envMapIntensity = 1.4; }
    return m;
  }

  // Static (vertex-baked) material.
  get(key) {
    let m = this.cache.get(key);
    if (!m) { m = patchBake(this._make(key), false); this.cache.set(key, m); }
    return m;
  }

  // Dynamic material: lit by a per-material uniform probe colour. `group` lets
  // several materials share one probe (e.g. all parts of a character).
  getDynamic(key, group = 'default') {
    const k = key + '|' + group;
    let m = this.dyn.get(k);
    if (!m) { m = patchBake(this._make(key), true); this.dyn.set(k, m); }
    return m;
  }

  // Fresh, unshared dynamic material (caller owns it).
  makeDynamic(key) { return patchBake(this._make(key), true); }

  scale(key) { const d = MATDEFS[key]; return d ? d.s : 1; }
}

export function setBake(mat, r, g, b, a) { const u = mat.userData.uBake; if (u) u.value.set(r, g, b, a); }
