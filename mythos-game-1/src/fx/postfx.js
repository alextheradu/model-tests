// Post-processing chain: scene -> (GTAO) -> bloom -> lens/feedback pass -> tone map.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uDamage: { value: 0 }, uChroma: { value: 0.0018 }, uGrain: { value: 0.035 },
    uGlitch: { value: 0 }, uDesat: { value: 0 }, uFade: { value: 0 }, uFadeColor: { value: new THREE.Color(0, 0, 0) },
    uVignette: { value: 0.85 }, uTint: { value: new THREE.Color(1, 1, 1) }, uShield: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uDamage, uChroma, uGrain, uGlitch, uDesat, uFade, uVignette, uShield;
    uniform vec3 uFadeColor, uTint; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      if (uGlitch > 0.001) {
        float band = floor(uv.y * 26.0 + uTime * 27.0), r = fract(sin(band * 91.7 + floor(uTime * 19.0)) * 43758.5453);
        if (r < uGlitch * 0.55) uv.x += (r - 0.25) * 0.09 * uGlitch;
      }
      vec2 c = uv - 0.5; float d = dot(c, c);
      float ca = uChroma * (0.25 + d * 5.0) + uGlitch * 0.012 + uDamage * 0.006;
      vec3 col = vec3(texture2D(tDiffuse, uv + c * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - c * ca).b);
      col *= uTint;
      col *= mix(1.0, smoothstep(0.62, 0.08, d), uVignette);
      float edge = smoothstep(0.1, 0.46, d);
      col = mix(col, vec3(0.42, 0.0, 0.0), edge * min(1.0, uDamage) * 0.85);
      col += vec3(0.1, 0.5, 0.9) * edge * uShield * 0.5;
      float l = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(col, vec3(l) * vec3(1.06, 0.94, 0.94), uDesat);
      float n = fract(sin(dot(uv * vec2(1733.0, 977.0) + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain * (0.25 + l);
      col = mix(col, uFadeColor, uFade);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class PostFX {
  constructor(renderer, settings) {
    this.renderer = renderer; this.settings = settings; this.scene = null; this.camera = null;
    this.lens = null; this.composer = null; this.w = 1; this.h = 1;
    // effect state driven by gameplay, smoothed here
    this.state = { damage: 0, glitch: 0, desat: 0, fade: 0, shield: 0 };
    this.fadeColor = new THREE.Color(0, 0, 0); this.tint = new THREE.Color(1, 1, 1);
  }
  setScene(scene, camera) { this.scene = scene; this.camera = camera; this.rebuild(); }
  rebuild() {
    if (!this.scene) return;
    const q = this.settings.quality(), r = this.renderer, size = r.getDrawingBufferSize(new THREE.Vector2());
    if (this.composer) { this.composer.dispose(); for (const p of this.composer.passes) if (p.dispose) p.dispose(); }
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.aa ? 4 : 0 });
    const c = new EffectComposer(r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    if (q.ao) {
      const ao = new GTAOPass(this.scene, this.camera, size.x, size.y);
      ao.blendIntensity = 0.9; ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.2, thickness: 1.4, scale: 1.1, samples: 12, screenSpaceRadius: false });
      ao.overrideVisibility = function () {
        const cache = this._visibilityCache;
        this.scene.traverse((o) => {
          cache.set(o, o.visible);
          const m = o.material;
          if (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.fog === false))) o.visible = false;
        });
      };
      c.addPass(ao); this.ao = ao;
    }
    if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.62, 0.72, 0.92); c.addPass(this.bloom); }
    this.lens = new ShaderPass(LensShader); c.addPass(this.lens);
    c.addPass(new OutputPass());
    this.composer = c;
  }
  setSize(w, h) { this.w = w; this.h = h; if (this.composer) this.rebuild(); }
  render(dt, time) {
    if (!this.composer) return;
    const u = this.lens.uniforms, s = this.state;
    u.uTime.value = time; u.uDamage.value = s.damage; u.uGlitch.value = s.glitch; u.uDesat.value = s.desat; u.uFade.value = s.fade; u.uShield.value = s.shield;
    u.uFadeColor.value.copy(this.fadeColor); u.uTint.value.copy(this.tint);
    s.damage = Math.max(0, s.damage - dt * 1.6); s.glitch = Math.max(0, s.glitch - dt * 2.2); s.shield = Math.max(0, s.shield - dt * 2.5);
    this.composer.render(dt);
  }
}
