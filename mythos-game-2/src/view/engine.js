// Renderer + post-processing pipeline with quality presets and dynamic
// resolution. World and first-person viewmodel are separate scenes so the
// weapon never clips into geometry and keeps its own field of view.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, ClearPass, Pass, BloomEffect, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect, FXAAEffect, Effect, BlendFunction } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

export const PRESETS = {
  competitive: { label: 'COMPETITIVE', maxDpr: 1, renderScale: 0.85, shadows: 1024, shadowEvery: 3, ao: 0, bloom: false, aa: 'fxaa', texture: 0.5, particles: 0.35, post: false, dynRes: true, decals: 120, debris: 60, charShadows: false },
  low: { label: 'LOW', maxDpr: 1, renderScale: 0.75, shadows: 1024, shadowEvery: 2, ao: 0, bloom: false, aa: 'fxaa', texture: 0.5, particles: 0.5, post: true, dynRes: true, decals: 150, debris: 80, charShadows: true },
  medium: { label: 'MEDIUM', maxDpr: 1, renderScale: 1, shadows: 2048, shadowEvery: 1, ao: 1, bloom: true, aa: 'smaa', texture: 1, particles: 0.8, post: true, dynRes: true, decals: 250, debris: 160, charShadows: true },
  high: { label: 'HIGH', maxDpr: 1.25, renderScale: 1, shadows: 2048, shadowEvery: 1, ao: 2, bloom: true, aa: 'smaa', texture: 1, particles: 1, post: true, dynRes: true, decals: 400, debris: 240, charShadows: true },
  ultra: { label: 'ULTRA', maxDpr: 2, renderScale: 1, shadows: 4096, shadowEvery: 1, ao: 3, bloom: true, aa: 'smaa', texture: 2, particles: 1.3, post: true, dynRes: false, decals: 600, debris: 320, charShadows: true },
};

export const LAYER_PRE = 1;      // opaque static geometry: depth pre-pass with a shared depth-only material
export const LAYER_PRE_OWN = 2;  // depth pre-pass proxies that carry their own (mask aware) material

// Depth pre-pass: lays down depth for static geometry first so the expensive
// PBR fragment shader runs once per pixel instead of once per overdrawn layer.
class DepthPrePass extends Pass {
  constructor(scene, camera) {
    super('DepthPrePass', scene, camera);
    this.needsSwap = false;
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false });
  }
  render(renderer, inputBuffer) {
    const scene = this.scene, cam = this.camera;
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.clear(true, true, false);
    const bg = scene.background, mask = cam.layers.mask;
    scene.background = null;
    cam.layers.set(LAYER_PRE); scene.overrideMaterial = this.mat;
    renderer.render(scene, cam);
    scene.overrideMaterial = null; cam.layers.set(LAYER_PRE_OWN);
    renderer.render(scene, cam);
    cam.layers.mask = mask; scene.background = bg;
  }
}

// Final grade: slight contrast + cool shadows / warm highlights, optional flash & damage tint.
class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', /* glsl */`
      uniform float uFlash; uniform vec3 uTint; uniform float uTintAmt; uniform float uDesat; uniform float uGrain; uniform float uTime;
      float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, vec3(l), uDesat);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
        c *= mix(vec3(0.97, 0.99, 1.03), vec3(1.03, 1.0, 0.96), smoothstep(0.0, 0.7, l));
        vec2 d = uv - 0.5;
        c = mix(c, uTint, uTintAmt * smoothstep(0.15, 0.75, length(d) * 1.25));
        c += (h12(uv * 1000.0 + uTime) - 0.5) * uGrain;
        c = mix(c, vec3(1.0), uFlash);
        outputColor = vec4(c, inputColor.a);
      }`, { blendFunction: BlendFunction.SET, uniforms: new Map([['uFlash', new THREE.Uniform(0)], ['uTint', new THREE.Uniform(new THREE.Color(0.6, 0, 0))], ['uTintAmt', new THREE.Uniform(0)], ['uDesat', new THREE.Uniform(0)], ['uGrain', new THREE.Uniform(0.012)], ['uTime', new THREE.Uniform(0)]]) });
  }
}

// Scene exposure applied before tone mapping (driven by the auto-exposure in the game loop).
class ExposureEffect extends Effect {
  constructor() { super('ExposureEffect', 'uniform float uExposure; void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb * uExposure, inputColor.a); }', { blendFunction: BlendFunction.SET, uniforms: new Map([['uExposure', new THREE.Uniform(1)]]) }); }
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    r.setClearColor(0x05070a, 1);
    this.gl = r.getContext();
    this.isWebGL2 = r.capabilities.isWebGL2;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.06, 400);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(58, 16 / 9, 0.01, 10);
    this.viewScene.add(this.viewCamera);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.viewSun = new THREE.DirectionalLight(0xffffff, 3);
    this.viewScene.add(this.viewSun); this.viewScene.add(this.viewSun.target);
    this.quality = { ...PRESETS.medium };
    this.dynScale = 1; this.frameAvg = 16.6; this._dynT = 0; this.targetFps = 60;
    this.frame = 0; this.time = 0; this.uiScale = 1;
    this.shadowDirty = true;
    this.stats = { calls: 0, tris: 0, geoms: 0, textures: 0, scale: 1, w: 0, h: 0 };
    this._buildComposer();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  _buildComposer() {
    if (this.composer) this.composer.dispose();
    const q = this.quality;
    const c = this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0, depthBuffer: true, stencilBuffer: false });
    this.worldPass = new RenderPass(this.scene, this.camera);
    if (q.prepass !== false) { c.addPass(new DepthPrePass(this.scene, this.camera)); this.worldPass.clear = false; }
    c.addPass(this.worldPass);
    this.aoPass = null;
    if (q.ao > 0) {
      const ao = this.aoPass = new N8AOPostPass(this.scene, this.camera, 4, 4);
      ao.configuration.aoRadius = 1.1; ao.configuration.distanceFalloff = 0.9; ao.configuration.intensity = 2.4;
      ao.configuration.halfRes = q.ao < 3; ao.configuration.depthAwareUpsampling = true; ao.configuration.gammaCorrection = false;
      ao.configuration.color = new THREE.Color(0, 0, 0); ao.configuration.screenSpaceRadius = false;
      ao.setQualityMode(q.ao === 1 ? 'Performance' : q.ao === 2 ? 'Low' : 'Medium');
      c.addPass(ao);
    }
    c.addPass(new ClearPass(false, true, false));
    this.viewPass = new RenderPass(this.viewScene, this.viewCamera);
    this.viewPass.clear = false; this.viewPass.ignoreBackground = true;
    c.addPass(this.viewPass);
    const fx = [];
    if (q.bloom) { this.bloom = new BloomEffect({ intensity: 0.42, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.72 }); fx.push(this.bloom); }
    this.exposureFx = new ExposureEffect(); this.exposureFx.uniforms.get('uExposure').value = this.exposure || 1; fx.push(this.exposureFx);
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    fx.push(this.tone);
    this.grade = new GradeEffect();
    if (q.post) { this.vignette = new VignetteEffect({ offset: 0.32, darkness: 0.5 }); fx.push(this.vignette); }
    fx.push(this.grade);
    c.addPass(new EffectPass(this.camera, ...fx));
    if (q.aa === 'smaa') c.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: q.ao >= 3 ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
    else if (q.aa === 'fxaa') c.addPass(new EffectPass(this.camera, new FXAAEffect()));
  }

  setQuality(q) {
    const prev = this.quality;
    this.quality = { ...q };
    const sm = this.sun.shadow;
    if (q.shadows > 0) {
      this.renderer.shadowMap.enabled = true; this.sun.castShadow = true;
      if (sm.mapSize.x !== q.shadows) { sm.mapSize.set(q.shadows, q.shadows); if (sm.map) { sm.map.dispose(); sm.map = null; } }
    } else { this.sun.castShadow = false; }
    if (!prev || prev.ao !== q.ao || prev.bloom !== q.bloom || prev.aa !== q.aa || prev.post !== q.post || prev.prepass !== q.prepass) this._buildComposer();
    this.dynScale = 1; this.shadowDirty = true;
    this.resize();
  }

  // Configure sun + shadow frustum to cover the map.
  setSun(dir, color, intensity, bounds) {
    const d = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
    const cx = (bounds.x0 + bounds.x1) / 2, cz = (bounds.z0 + bounds.z1) / 2;
    const rad = Math.hypot(bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) / 2 + 4;
    this.sun.position.set(cx + d.x * 90, d.y * 90, cz + d.z * 90); this.sun.target.position.set(cx, 0, cz);
    this.sun.color.set(color); this.sun.intensity = intensity;
    const cam = this.sun.shadow.camera; cam.left = -rad; cam.right = rad; cam.top = rad; cam.bottom = -rad; cam.near = 10; cam.far = 220; cam.updateProjectionMatrix();
    this.sunDir = d; this.viewSun.color.set(color); this.viewSun.intensity = intensity;
    this.shadowDirty = true;
  }

  setEnvironment(hdr, bgIntensity = 1, envIntensity = 1) {
    if (this._pmrem) this._pmrem.dispose();
    if (!hdr) { this.scene.background = new THREE.Color(0x0a0d12); this.scene.environment = null; return; }
    const pm = new THREE.PMREMGenerator(this.renderer);
    this._pmrem = pm.fromEquirectangular(hdr); pm.dispose();
    this.scene.background = hdr; this.scene.backgroundIntensity = bgIntensity;
    this.scene.environment = this._pmrem.texture; this.scene.environmentIntensity = envIntensity;
    this.viewScene.environment = this._pmrem.texture; this.viewScene.environmentIntensity = envIntensity;
  }

  resize() {
    const w = Math.max(320, this.canvas.clientWidth || window.innerWidth), h = Math.max(200, this.canvas.clientHeight || window.innerHeight);
    const q = this.quality;
    const dpr = Math.min(window.devicePixelRatio || 1, q.maxDpr) * q.renderScale * this.dynScale;
    const rw = Math.max(320, Math.round(w * dpr)), rh = Math.max(180, Math.round(h * dpr));
    this.renderer.setPixelRatio(1);
    this.composer.setSize(rw, rh, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = w / h; this.viewCamera.updateProjectionMatrix();
    this.stats.scale = dpr; this.stats.w = rw; this.stats.h = rh; this.cssW = w; this.cssH = h;
  }

  // Frame-time driven resolution scaling (keeps the target frame rate).
  _dynRes(dtMs) {
    if (dtMs > 250) return; // loading hitches and tab switches are not performance data
    this.frameAvg += (dtMs - this.frameAvg) * 0.08;
    if (!this.quality.dynRes) return;
    this._dynT += dtMs;
    if (this._dynT < 600) return;
    this._dynT = 0;
    const target = 1000 / this.targetFps;
    let s = this.dynScale;
    if (this.frameAvg > target * 1.12) { s = Math.max(0.55, s - (this.frameAvg > target * 1.4 ? 0.1 : 0.05)); this._dynOk = 0; }
    else if (this.frameAvg < target * 0.85) s = Math.min(1, s + 0.05);
    // with vsync the frame time never drops below the refresh interval, so after a few
    // steady seconds on target try a step back up (it falls again if the GPU cannot hold it)
    else if (this.frameAvg < target * 1.05 && s < 1) { this._dynOk = (this._dynOk || 0) + 1; if (this._dynOk >= 6) { this._dynOk = 0; s = Math.min(1, s + 0.05); } }
    if (s !== this.dynScale) { this.dynScale = s; this.resize(); }
  }

  // Compile every shader used by the current scenes up front (avoids hitches on first use).
  prewarm() { try { this.renderer.compile(this.scene, this.camera); this.renderer.compile(this.viewScene, this.viewCamera); } catch (e) { /* non fatal */ } this.frameAvg = 1000 / this.targetFps; this._dynT = 0; this.dynScale = 1; this.resize(); }

  render(dt, rawMs) {
    this.frame++; this.time += dt;
    this._dynRes(rawMs ?? dt * 1000);
    const q = this.quality;
    if (q.shadows > 0 && (this.shadowDirty || this.frame % q.shadowEvery === 0)) { this.sun.shadow.needsUpdate = true; this.shadowDirty = false; }
    this.grade.uniforms.get('uTime').value = this.time % 100;
    this.renderer.info.reset();
    this.composer.render(dt);
    const i = this.renderer.info;
    this.stats.calls = i.render.calls; this.stats.tris = i.render.triangles; this.stats.geoms = i.memory.geometries; this.stats.textures = i.memory.textures;
  }

  setExposure(v) { this.exposure = v; if (this.exposureFx) this.exposureFx.uniforms.get('uExposure').value = v; }
  setFlash(v) { this.grade.uniforms.get('uFlash').value = v; }
  setTint(r, g, b, amt) { this.grade.uniforms.get('uTint').value.setRGB(r, g, b); this.grade.uniforms.get('uTintAmt').value = amt; }
  setDesat(v) { this.grade.uniforms.get('uDesat').value = v; }
}
