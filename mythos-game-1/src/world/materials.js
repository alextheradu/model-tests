// Shared material library. All lit materials are "stationized": their shaders
// are patched to add irradiance from the baked light grid (lightgrid.js).

import * as THREE from 'three';

export const gridUniforms = {
  uGridA: { value: null }, uGridB: { value: null }, uGridMix: { value: 1 },
  uGridXf: { value: new THREE.Vector4(0, 0, 1, 1) }, uGridGain: { value: 1 },
};

export function stationize(mat) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gridUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWPos;\nvarying vec3 vGWNrm;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec4 gwp = vec4( transformed, 1.0 ); vec3 gwn = objectNormal;
        #ifdef USE_INSTANCING
          gwp = instanceMatrix * gwp; gwn = mat3( instanceMatrix ) * gwn;
        #endif
        gwp = modelMatrix * gwp; vGWPos = gwp.xyz; vGWNrm = normalize( mat3( modelMatrix ) * gwn );
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform sampler2D uGridA; uniform sampler2D uGridB; uniform float uGridMix; uniform vec4 uGridXf; uniform float uGridGain;
      varying vec3 vGWPos; varying vec3 vGWNrm;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 gGeo = normalize( vGWNrm ) * ( gl_FrontFacing ? 1.0 : -1.0 );
        vec3 gNrm = inverseTransformDirection( normal, viewMatrix );
        vec2 gUv = ( vGWPos.xz + gGeo.xz * 0.5 - uGridXf.xy ) * uGridXf.zw;
        vec3 gLight = mix( texture2D( uGridA, gUv ).rgb, texture2D( uGridB, gUv ).rgb, uGridMix );
        float gHemi = mix( 0.42, 1.0, gNrm.y * 0.5 + 0.5 );
        // faint wrap term so normal-mapped detail reads under baked light
        float gDetail = 0.82 + 0.18 * dot( gNrm, gGeo );
        totalEmissiveRadiance += diffuseColor.rgb * gLight * gHemi * gDetail * uGridGain;
      }`);
  };
  mat.customProgramCacheKey = () => 'station';
  return mat;
}

const HDR = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export function buildMaterials(tex, palette, signs, screens) {
  const M = {};
  const std = (o) => stationize(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const pbr = (t) => ({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap });

  M.wall = std({ ...pbr(tex.wall), color: palette.wall, metalness: 0.5, roughness: 1.0, normalScale: new THREE.Vector2(1.1, 1.1) });
  M.floor = std({ ...pbr(tex.floor), color: palette.floor, metalness: 0.68, roughness: 0.82, normalScale: new THREE.Vector2(1.2, 1.2) });
  M.ceil = std({ ...pbr(tex.ceil), color: 0x7d838c, metalness: 0.35, roughness: 1.0 });
  M.hull = std({ ...pbr(tex.hull), color: 0xffffff, metalness: 0.45, roughness: 0.9 });
  M.dark = std({ ...pbr(tex.hull), color: 0x3b4048, metalness: 0.72, roughness: 0.75 });
  M.chrome = std({ color: 0xc9ced6, metalness: 1.0, roughness: 0.3, roughnessMap: tex.hull.roughnessMap });
  M.grate = std({ ...pbr(tex.grate), color: 0xa7adb5, metalness: 0.8, roughness: 0.8, normalScale: new THREE.Vector2(1.5, 1.5) });
  M.hazard = std({ ...pbr(tex.hazard), metalness: 0.3, roughness: 0.9 });
  M.matte = std({ color: 0xffffff, metalness: 0.0, roughness: 0.95 });
  M.rubber = std({ color: 0x17191c, metalness: 0.0, roughness: 0.92 });
  M.glass = std({ color: 0x9fc4e8, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 });
  M.glass.userData = { noShadow: true, renderOrder: 5 };
  M.tube = std({ color: 0xffffff, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  M.tube.userData = { noShadow: true, renderOrder: 6 };

  // Emissive fixtures: unlit HDR colours that feed the bloom pass.
  const basic = (o) => { const m = new THREE.MeshBasicMaterial(o); m.userData = { noShadow: true }; return m; };
  M.lampMain = basic({ color: 0xffffff });
  M.lampAccent = basic({ color: 0xffffff });
  M.lampEmerg = basic({ color: 0xffffff });
  M.lampFlick1 = basic({ color: 0xffffff });
  M.lampFlick2 = basic({ color: 0xffffff });
  M.glow = basic({ vertexColors: true, color: HDR(0xffffff, 2.4) });
  M.sign = basic({ map: signs.texture, transparent: true, color: HDR(palette.accent, 1.7), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  M.sign.userData = { noShadow: true, renderOrder: 3 };
  for (let i = 0; i < 4; i++) M['screen' + i] = basic({ map: screens.texture(i), color: HDR(0xffffff, 1.7) });
  M.shaft = basic({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false });
  M.shaft.userData = { noShadow: true, renderOrder: 8 };
  M.holo = basic({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 });
  M.holo.userData = { noShadow: true, renderOrder: 9 };

  M._palette = palette;
  return M;
}

// Flicker waveforms shared by fixture materials and the dynamic light pool so
// a stuttering tube and the light it casts stay perfectly in sync.
export function flicker(channel, t) {
  if (channel === 1) {
    const s = Math.floor(t * 17), h = Math.sin(s * 127.1) * 43758.5453, r = h - Math.floor(h);
    const slow = Math.sin(t * 0.7) * 0.5 + 0.5;
    return r > 0.42 - slow * 0.25 ? 1 : 0.06;
  }
  if (channel === 2) {
    const s = Math.floor(t * 9 + 3.3), h = Math.sin(s * 311.7) * 43758.5453, r = h - Math.floor(h);
    const cyc = (t * 0.23) % 1;
    return cyc < 0.6 ? 0.85 + 0.15 * Math.sin(t * 60) : (r > 0.5 ? 0.9 : 0.02);
  }
  return 1;
}

// Called every frame: animates fixture emissives from the deck power state.
export function updateLampMaterials(M, t, power, alarm) {
  const p = M._palette;
  const main = 3.0 * power + 0.015;
  M.lampMain.color.set(p.lamp).multiplyScalar(main * (alarm ? 0.35 : 1));
  M.lampAccent.color.set(alarm ? p.emerg : p.accent).multiplyScalar(0.5 + 1.8 * power);
  const pulse = 0.55 + 0.45 * Math.sin(t * (alarm ? 9 : 2.6));
  M.lampEmerg.color.set(p.emerg).multiplyScalar(alarm ? 1.2 + 3.2 * pulse : (1 - power) * (1.4 + 1.8 * pulse) + power * 0.5);
  M.lampFlick1.color.set(p.lamp).multiplyScalar(main * flicker(1, t));
  M.lampFlick2.color.set(p.lamp).multiplyScalar(main * flicker(2, t));
  M.shaft.color.setScalar(power * (alarm ? 0.3 : 1));
}

// Deck-independent materials for things that persist across decks
// (weapon viewmodels, robots, pickups, projectiles).
export function buildCommonMaterials(tex) {
  const std = (o) => stationize(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const M = {
    hull: std({ map: tex.hull.map, normalMap: tex.hull.normalMap, roughnessMap: tex.hull.roughnessMap, metalness: 0.55, roughness: 0.85 }),
    dark: std({ map: tex.hull.map, normalMap: tex.hull.normalMap, roughnessMap: tex.hull.roughnessMap, color: 0x353a42, metalness: 0.75, roughness: 0.7 }),
    chrome: std({ color: 0xc9ced6, metalness: 1.0, roughness: 0.28 }),
    rubber: std({ color: 0x17191c, metalness: 0.0, roughness: 0.9 }),
    matte: std({ color: 0xffffff, metalness: 0.0, roughness: 0.95 }),
    armor: std({ map: tex.hull.map, normalMap: tex.hull.normalMap, roughnessMap: tex.hull.roughnessMap, metalness: 0.7, roughness: 0.6 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: HDR(0xffffff, 2.6) }),
    hazard: std({ map: tex.hazard.map, normalMap: tex.hazard.normalMap, metalness: 0.3, roughness: 0.9 }),
    grate: std({ map: tex.grate.map, normalMap: tex.grate.normalMap, metalness: 0.8, roughness: 0.8 }),
  };
  M.glow.userData = { noShadow: true };
  return M;
}
