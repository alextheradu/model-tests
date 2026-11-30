// Asset loading: photo textures, HDR skies and glTF models. Everything is served
// from /assets so the game works offline after the first install.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL + 'assets/';

const TEX_SETS = {
  hardwood: { map: 'hardwood2_diffuse.jpg', bumpMap: 'hardwood2_bump.jpg', roughnessMap: 'hardwood2_roughness.jpg' },
  brick: { map: 'brick_diffuse.jpg', bumpMap: 'brick_bump.jpg', roughnessMap: 'brick_roughness.jpg' },
  grass: { map: 'grass.jpg' },
};

export const MODELS = {
  soldier: 'soldier.glb',
};

export class Assets {
  constructor() {
    this.tex = {}; this.models = {}; this.hdr = {}; this.sprites = {};
    this.tl = new THREE.TextureLoader(); this.gl = new GLTFLoader(); this.gl.setMeshoptDecoder(MeshoptDecoder); this.rgbe = new RGBELoader();
    this.progress = 0; this.onProgress = null;
  }

  _tex(file, srgb) {
    return new Promise((res) => {
      this.tl.load(BASE + 'textures/' + file, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        res(t);
      }, undefined, () => { console.warn('texture missing', file); res(null); });
    });
  }

  async loadCore(extraModels = {}) {
    const jobs = [];
    let done = 0; const tick = () => { done++; this.progress = done / jobs.length; if (this.onProgress) this.onProgress(this.progress); };
    for (const [name, set] of Object.entries(TEX_SETS)) {
      this.tex[name] = {};
      for (const [slot, file] of Object.entries(set)) jobs.push(this._tex(file, slot === 'map').then(t => { this.tex[name][slot] = t; tick(); }));
    }
    for (const s of ['smoke1.png', 'spark1.png']) jobs.push(this._tex(s, true).then(t => { this.sprites[s.split('.')[0]] = t; tick(); }));
    const models = { ...MODELS, ...extraModels };
    for (const [name, file] of Object.entries(models)) jobs.push(this.loadModel(name, file).then(tick));
    await Promise.all(jobs);
  }

  loadModel(name, file) {
    if (this.models[name]) return Promise.resolve(this.models[name]);
    return new Promise((res) => {
      this.gl.load(BASE + 'models/' + file, (g) => { this.models[name] = g; res(g); }, undefined, (e) => { console.warn('model missing', file, e); res(null); });
    });
  }

  loadHDR(name) {
    if (this.hdr[name]) return Promise.resolve(this.hdr[name]);
    return new Promise((res) => {
      this.rgbe.load(BASE + 'hdr/' + name + '.hdr', (t) => { t.mapping = THREE.EquirectangularReflectionMapping; this.hdr[name] = t; res(t); }, undefined, () => res(null));
    });
  }

  texSet(name) {
    const s = this.tex[name] || {};
    return { map: s.map || null, normalMap: s.normalMap || null, bumpMap: s.bumpMap || null, roughnessMap: s.roughnessMap || null, metal: false };
  }
}
