// Third-person soldier: skinned base mesh (Idle/Walk/Run clips) with a fully
// procedural layer on top: speed-matched locomotion, hip twist for strafing,
// crouch / prone / lean / vault, two-bone IK for both arms (always on the
// weapon) and legs (feet stay planted), aim pitch, recoil, gestures, death
// collapse, per-operator gear and a see-through "marked" outline.
//
// Usage:
//   const ch = new CharacterView(assets, materials, { team, opId, name });
//   scene.add(ch.root);
//   ch.setWeapon(buildWeaponModel(materials, wid, att, { lod: 1, lightGroup: 'char' + id }));
//   each frame: ch.update(dt, soldier);  per sim event of that soldier: ch.onEvent(ev);
//   const p = mapView.lightAt(s.x, s.y + 1, s.z); ch.setLight(p.r, p.g, p.b, p.sky);
//   round reset / respawn: ch.revive().  Far away: ch.cheap = true (half-rate updates).
// The root is expected to sit directly in an unrotated scene (world space).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GeoBatch, Shape } from './geo.js';
import { patchBake, setBake } from './materials.js';
import { OPERATORS } from '../sim/operators.js';

const MODEL_H = 1.832;                 // bind-pose head top of the source model (m)
export const CHAR_SCALE = 1.875 / MODEL_H;  // idle pose head top lands at ~1.77 m, matching the sim head hit volume
const WALK_SPEED = 1.6, RUN_SPEED = 4.25; // natural ground speed of the clips (m/s)
const PFX = 'mixamorig';
const DEG = Math.PI / 180;

const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

// ----------------------------------------------------------------- temps
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _qS = new THREE.Quaternion();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _qP = new THREE.Quaternion(), _qW = new THREE.Quaternion(), _qYaw = new THREE.Quaternion();
const _to = new THREE.Vector3(), _n = new THREE.Vector3(), _pp = new THREE.Vector3(), _el = new THREE.Vector3(), _cur = new THREE.Vector3(), _b = new THREE.Vector3(), _tg = new THREE.Vector3();
const _x1 = new THREE.Vector3(), _x2 = new THREE.Vector3(), _cr = new THREE.Vector3();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3();
const _m1 = new THREE.Matrix4(), _e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

const sat = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (t) => { t = sat(t); return t * t * (3 - 2 * t); };
const damp = (cur, target, rate, dt) => cur + (target - cur) * Math.min(1, rate * dt);
function worldQ(o, out) { return out.setFromRotationMatrix(_m1.extractRotation(o.matrixWorld)); }
function wpos(o, out) { return out.setFromMatrixPosition(o.matrixWorld); }

// Analytic two-bone IK in world space. A/B/C = upper / lower / end bone, PA =
// world rotation of A's parent, a = world position of A, T = target for C,
// pole = hint direction for the middle joint, ws = metres per local unit.
function solve2(A, B, C, PA, a, T, pole, ws, endQ, twist) {
  const WA = _qa.copy(PA).multiply(A.quaternion);
  const lab = B.position.length() * ws, lbc = C.position.length() * ws;
  _to.subVectors(T, a); let d = _to.length(); if (d < 1e-5) { _to.set(0, -1, 0); d = 1; }
  _n.copy(_to).divideScalar(d);
  d = Math.min(Math.max(d, Math.abs(lab - lbc) + 0.02), lab + lbc - 0.004);
  const cosA = (lab * lab + d * d - lbc * lbc) / (2 * lab * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _pp.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (_pp.lengthSq() < 1e-6) _pp.set(0, 1, 0).addScaledVector(_n, -_n.y);
  _pp.normalize();
  _el.copy(_n).multiplyScalar(cosA).addScaledVector(_pp, sinA);
  _cur.copy(B.position).normalize().applyQuaternion(WA);
  _qd.setFromUnitVectors(_cur, _el); WA.premultiply(_qd);
  _b.copy(a).addScaledVector(_el, lab);
  const WB = _qb.copy(WA).multiply(B.quaternion);
  _cur.copy(C.position).normalize().applyQuaternion(WB);
  _tg.copy(a).addScaledVector(_n, d).sub(_b).normalize();
  _qd.setFromUnitVectors(_cur, _tg); WB.premultiply(_qd);
  if (endQ && twist > 0) { // roll the lower bone toward the end effector to avoid a candy-wrapper wrist
    _x1.set(1, 0, 0).applyQuaternion(WB); _x2.set(1, 0, 0).applyQuaternion(endQ);
    _x1.addScaledVector(_tg, -_x1.dot(_tg)); _x2.addScaledVector(_tg, -_x2.dot(_tg));
    if (_x1.lengthSq() > 1e-5 && _x2.lengthSq() > 1e-5) {
      _x1.normalize(); _x2.normalize();
      const ang = Math.atan2(_cr.crossVectors(_x1, _x2).dot(_tg), _x1.dot(_x2));
      _qd.setFromAxisAngle(_tg, ang * twist); WB.premultiply(_qd);
    }
  }
  A.quaternion.copy(_qi.copy(PA).invert()).multiply(WA);
  B.quaternion.copy(_qi.copy(WA).invert()).multiply(WB);
  if (endQ) C.quaternion.copy(_qi.copy(WB).invert()).multiply(endQ);
}

// ----------------------------------------------------------------- shared (per source model)
const SHARED = new WeakMap();
function getShared(gltf) {
  let sh = SHARED.get(gltf);
  if (sh) return sh;
  const scene = SkeletonUtils.clone(gltf.scene);
  scene.updateMatrixWorld(true);
  const bone = (n) => scene.getObjectByName(PFX + n);
  const hips = bone('Hips');
  sh = { clips: {}, rest: {}, restPos: {}, bindInv: {}, bindPos: {}, gear: new Map() };
  // strip finger / scale / non-root translation tracks: fewer interpolants per character
  for (const clip of gltf.animations) {
    const tracks = clip.tracks.filter(t => {
      if (/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(t.name)) return false;
      if (t.name.endsWith('.scale')) return false;
      if (t.name.endsWith('.position') && !t.name.startsWith(PFX + 'Hips')) return false;
      return true;
    });
    sh.clips[clip.name] = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }
  scene.traverse(o => {
    if (!o.name.startsWith(PFX)) return;
    const k = o.name.slice(PFX.length);
    sh.rest[k] = o.quaternion.clone(); sh.restPos[k] = o.position.clone();
    sh.bindInv[k] = o.matrixWorld.clone().invert();
    sh.bindPos[k] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  });
  // model-space rotation / inverse matrix of the hips' parent ("Character": -90deg X, 0.01 scale)
  sh.qChar = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(hips.parent.matrixWorld));
  sh.charInv = hips.parent.matrixWorld.clone().invert();
  sh.unit = new THREE.Vector3().setFromMatrixScale(hips.parent.matrixWorld).x;
  // big static bounds so posed (prone / dead) bodies are never frustum-culled
  sh.bounds = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0).applyMatrix4(sh.charInv), 2.4 / sh.unit);
  SHARED.set(gltf, sh);
  return sh;
}

// Base-mesh material: desaturate the source texture and re-tint it per team.
function tintMaterial(src, tint, sat_, gain) {
  const m = src.clone();
  m.userData = {};
  const U = { uTint: { value: new THREE.Color(tint) }, uSat: { value: sat_ }, uGain: { value: gain } };
  m.userData.tintU = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uSat; uniform float uGain;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ float tl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(tl), diffuseColor.rgb, uSat) * uTint * uGain; }');
  };
  m.customProgramCacheKey = () => 'chartint';
  return patchBake(m, true);
}

const OUTLINE_VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal); vV = normalize(-mvPosition.xyz);
}`;
const OUTLINE_FS = /* glsl */`
uniform vec3 uColor; uniform float uAlpha; varying vec3 vN; varying vec3 vV;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
  gl_FragColor = vec4(uColor * (0.55 + 1.6 * f), uAlpha * (0.28 + 0.72 * f));
}`;

// Hand orientation relative to the weapon (weapon frame: barrel -Z, +Y up, +X right).
// Mixamo hand bones: +Y along the fingers, -X out of the palm, thumb +Z (right) / -Z (left).
const Q_HAND_R = new THREE.Quaternion();
const Q_HAND_L = new THREE.Quaternion();
(function () {
  const fix = (q, xa, ya) => { const x = xa.clone().normalize(), y = ya.clone().normalize(); const z = new THREE.Vector3().crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize(); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
  fix(Q_HAND_R, new THREE.Vector3(0.94, -0.3, 0.1), new THREE.Vector3(0.0, 0.3, -0.95));
  fix(Q_HAND_L, new THREE.Vector3(-0.25, -0.95, 0.15), new THREE.Vector3(0.72, 0.2, -0.66)); // palm up under the handguard
})();
const WRIST_R = new THREE.Vector3(0.012, -0.052, 0.062);   // wrist relative to the grip origin (weapon space)
const WRIST_L = new THREE.Vector3(-0.062, -0.045, 0.05);   // wrist relative to the support-hand anchor

// ----------------------------------------------------------------- gear
// Authored in bind-pose model space (metres, character faces -Z, left is -X).
const KIT = [
  { kitA: 0x1f242c, kitB: 0x2c3440, dark: 0x0e0f12, metal: 0x3b3e44, strap: 0x15181d },   // attackers: navy / black
  { kitA: 0x5f6146, kitB: 0x8a7b5a, dark: 0x262722, metal: 0x4d5054, strap: 0x3c3d30 },   // defenders: olive / tan
];
function gearGeometry(sh, opId, skeleton) {
  if (sh.gear.has(opId)) return sh.gear.get(opId);
  const op = OPERATORS[opId] || OPERATORS.talon;
  const batch = new GeoBatch();
  const boneIdx = [];
  const S = (k) => { let i = boneIdx.indexOf(k); if (i < 0) { boneIdx.push(k); i = boneIdx.length - 1; } return new Shape(batch, sh.charInv, i); };
  const shL = S('LeftShoulder'), shR = S('RightShoulder');
  const head = S('Head'), ch = S('Spine2'), belly = S('Spine1'), waist = S('Spine'), hips = S('Hips');
  const armL = S('LeftArm'), armR = S('RightArm'), foreL = S('LeftForeArm'), legL = S('LeftLeg'), legR = S('RightLeg'), thighR = S('RightUpLeg'), thighL = S('LeftUpLeg');
  // --- shared kit
  ch.rbox('kitA', 0, 1.365, -0.172, 0.27, 0.2, 0.04, 0.012, { seg: 1 });                  // front plate
  ch.box('strap', -0.1, 1.5, -0.03, 0.05, 0.03, 0.3); ch.box('strap', 0.1, 1.5, -0.03, 0.05, 0.03, 0.3); // shoulder straps
  ch.rbox('kitA', 0, 1.37, 0.215, 0.27, 0.27, 0.04, 0.012, { seg: 1 });                   // back plate
  for (const x of [-0.088, 0, 0.088]) { belly.box('kitB', x, 1.2, -0.172, 0.075, 0.125, 0.05); belly.box('dark', x, 1.255, -0.174, 0.079, 0.03, 0.056); }
  ch.box('accent', -0.085, 1.42, -0.195, 0.07, 0.03, 0.006);                              // chest flash
  armL.box('accent', -0.315, 1.546, 0.057, 0.075, 0.012, 0.085); armR.box('accent', 0.315, 1.546, 0.057, 0.075, 0.012, 0.085); // shoulder patches
  armL.box('dark', -0.315, 1.544, 0.057, 0.09, 0.008, 0.1); armR.box('dark', 0.315, 1.544, 0.057, 0.09, 0.008, 0.1);
  legL.rbox('dark', -0.099, 0.565, -0.078, 0.115, 0.14, 0.05, 0.02, { seg: 1 }); legR.rbox('dark', 0.099, 0.565, -0.078, 0.115, 0.14, 0.05, 0.02, { seg: 1 }); // knee pads
  thighR.box('dark', 0.195, 0.83, 0.0, 0.05, 0.2, 0.115); thighR.box('metal', 0.205, 0.945, 0.03, 0.03, 0.075, 0.05, { rx: -0.25 }); // holster + pistol butt
  thighR.box('strap', 0.1, 0.86, 0.0, 0.2, 0.035, 0.19); thighR.box('strap', 0.1, 0.76, 0.0, 0.19, 0.03, 0.18);
  hips.box('kitB', -0.205, 0.985, 0.06, 0.075, 0.16, 0.15);                               // dump pouch
  ch.box('dark', -0.1, 1.43, 0.25, 0.075, 0.15, 0.045); ch.cyl('dark', -0.125, 1.62, 0.255, 0.005, 0.26, { seg: 5 }); // radio + antenna
  // --- operator specific silhouettes
  switch (opId) {
    case 'talon':
      for (const sx of [-1, 1]) head.cyl('dark', sx * 0.128, 1.685, 0.035, 0.048, 0.035, { axis: 'x', seg: 10 });
      head.box('dark', 0, 1.815, 0.035, 0.26, 0.022, 0.03); head.box('dark', -0.12, 1.63, -0.07, 0.012, 0.012, 0.13, { rx: 0.35 });
      head.box('metal', 0.135, 1.76, 0.07, 0.03, 0.06, 0.07); head.cyl('dark', 0.135, 1.89, 0.09, 0.004, 0.2, { seg: 5 });
      foreL.box('dark', -0.56, 1.541, 0.057, 0.1, 0.014, 0.075); foreL.box('accent', -0.56, 1.55, 0.057, 0.08, 0.004, 0.055);
      belly.rbox('kitB', 0, 1.27, 0.255, 0.22, 0.24, 0.085, 0.02, { seg: 1 }); belly.box('accent', 0, 1.33, 0.3, 0.12, 0.02, 0.006);
      break;
    case 'ram':
      ch.rbox('kitA', 0, 1.35, 0.3, 0.32, 0.38, 0.15, 0.03, { seg: 1 });
      for (const x of [-0.09, 0, 0.09]) { ch.cyl('metal', x, 1.5, 0.4, 0.032, 0.3, { seg: 8 }); ch.cyl('accent', x, 1.655, 0.4, 0.034, 0.02, { seg: 8 }); }
      ch.box('strap', 0, 1.42, 0.4, 0.3, 0.03, 0.08);
      shL.rbox('dark', -0.2, 1.575, 0.055, 0.15, 0.03, 0.17, 0.012, { seg: 1, rz: 0.2 }); shR.rbox('dark', 0.2, 1.575, 0.055, 0.15, 0.03, 0.17, 0.012, { seg: 1, rz: -0.2 });
      head.box('dark', 0, 1.612, -0.118, 0.15, 0.055, 0.05); head.box('dark', -0.085, 1.64, -0.07, 0.03, 0.09, 0.1); head.box('dark', 0.085, 1.64, -0.07, 0.03, 0.09, 0.1);
      head.box('metal', 0, 1.822, 0.03, 0.05, 0.025, 0.2);
      ch.rbox('kitB', 0, 1.33, -0.2, 0.2, 0.11, 0.03, 0.01, { seg: 1 });
      break;
    case 'cinder':
      for (const x of [-0.075, 0.075]) { ch.cyl('accent', x, 1.34, 0.29, 0.055, 0.34, { seg: 10 }); ch.sphere('accent', x, 1.51, 0.29, 0.055, { seg: 10, rings: 5 }); ch.cyl('metal', x, 1.58, 0.29, 0.016, 0.05, { seg: 6 }); }
      ch.box('dark', 0, 1.3, 0.29, 0.22, 0.04, 0.13); ch.box('dark', 0, 1.44, 0.29, 0.22, 0.03, 0.13);
      ch.tube('dark', [[0.075, 1.6, 0.29], [0.16, 1.62, 0.2], [0.2, 1.5, 0.02], [0.15, 1.3, -0.12]], 0.012, { seg: 10, rseg: 5 });
      for (const x of [-0.045, 0.045]) { head.cyl('dark', x, 1.765, -0.118, 0.034, 0.035, { axis: 'z', seg: 10 }); head.cyl('accent', x, 1.765, -0.138, 0.024, 0.006, { axis: 'z', seg: 10 }); }
      head.box('strap', 0, 1.765, 0.03, 0.262, 0.03, 0.27);
      belly.rbox('kitB', -0.19, 1.2, 0.02, 0.06, 0.16, 0.12, 0.012, { seg: 1 });
      break;
    case 'bulwark':
      ch.rbox('dark', 0, 1.3, 0.275, 0.4, 0.56, 0.05, 0.015, { seg: 1 }); ch.box('accent', 0, 1.5, 0.302, 0.4, 0.035, 0.006);
      ch.box('metal', 0, 1.3, 0.305, 0.05, 0.3, 0.012); ch.box('strap', 0, 1.2, 0.24, 0.36, 0.04, 0.03);
      ch.rbox('kitA', 0, 1.535, -0.1, 0.22, 0.08, 0.05, 0.015, { seg: 1 }); ch.rbox('kitA', 0, 1.54, 0.15, 0.22, 0.09, 0.05, 0.015, { seg: 1 });
      head.box('dark', 0, 1.822, 0.035, 0.07, 0.03, 0.22); head.box('dark', 0, 1.775, -0.118, 0.2, 0.045, 0.03, { rx: 0.35 });
      for (const sx of [-1, 1]) head.box('dark', sx * 0.128, 1.7, 0.04, 0.025, 0.11, 0.13);
      armL.rbox('kitA', -0.3, 1.5, -0.01, 0.15, 0.1, 0.03, 0.01, { seg: 1 }); armR.rbox('kitA', 0.3, 1.5, -0.01, 0.15, 0.1, 0.03, 0.01, { seg: 1 });
      thighL.rbox('kitA', -0.13, 0.8, -0.085, 0.13, 0.22, 0.03, 0.01, { seg: 1 });
      break;
    case 'static':
      ch.rbox('dark', 0, 1.36, 0.285, 0.28, 0.32, 0.12, 0.02, { seg: 1 });
      ch.cyl('metal', 0.105, 1.83, 0.31, 0.005, 0.62, { seg: 5 }); ch.cyl('metal', -0.105, 1.66, 0.31, 0.007, 0.28, { seg: 5 }); ch.cyl('dark', 0.105, 1.54, 0.31, 0.014, 0.05, { seg: 6 });
      for (let i = 0; i < 3; i++) ch.box('accent', -0.07 + i * 0.07, 1.46, 0.347, 0.04, 0.014, 0.006);
      ch.box('metal', 0, 1.3, 0.347, 0.2, 0.12, 0.008);
      for (const sx of [-1, 1]) head.cyl('dark', sx * 0.128, 1.685, 0.035, 0.048, 0.035, { axis: 'x', seg: 10 });
      head.box('dark', 0, 1.815, 0.035, 0.26, 0.022, 0.03);
      foreL.box('dark', -0.56, 1.541, 0.057, 0.1, 0.014, 0.075); foreL.box('accent', -0.53, 1.55, 0.057, 0.02, 0.004, 0.05);
      break;
    case 'argus':
      head.box('dark', 0, 1.8, -0.09, 0.06, 0.04, 0.06); head.box('dark', 0.03, 1.845, -0.1, 0.04, 0.05, 0.03);
      head.cyl('dark', 0.03, 1.875, -0.115, 0.026, 0.1, { axis: 'z', seg: 10, rx: -0.5 }); head.cyl('accent', 0.03, 1.902, -0.16, 0.02, 0.006, { axis: 'z', seg: 10, rx: -0.5 });
      head.box('kitB', 0, 1.755, -0.165, 0.16, 0.014, 0.09, { rx: 0.15 });
      waist.rbox('kitB', 0.04, 1.12, 0.215, 0.24, 0.14, 0.1, 0.02, { seg: 1 }); waist.box('strap', -0.02, 1.3, 0.2, 0.05, 0.3, 0.02, { rz: 0.5 });
      for (const x of [0.11, 0.17]) { hips.cyl('dark', x, 1.02, -0.165, 0.026, 0.045, { axis: 'z', seg: 8 }); hips.cyl('accent', x, 1.02, -0.19, 0.016, 0.006, { axis: 'z', seg: 8 }); }
      foreL.box('dark', -0.56, 1.541, 0.057, 0.09, 0.014, 0.07); foreL.box('accent', -0.56, 1.55, 0.057, 0.07, 0.004, 0.05);
      break;
  }
  // --- merge all buckets into one rigidly-skinned geometry with vertex colours
  const pal = KIT[op.team], accent = new THREE.Color(op.color), col = new THREE.Color();
  let nv = 0, ni = 0;
  for (const b of batch.buckets.values()) { nv += b.count; ni += b.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), color = new Float32Array(nv * 3);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const b of batch.buckets.values()) {
    if (b.mat === 'accent') col.copy(accent); else col.set(pal[b.mat] ?? 0x808080);
    const bi = skeleton.bones.findIndex(o => o.name === PFX + boneIdx[b.zone]);
    pos.set(b.pos, vo * 3); nor.set(b.nor, vo * 3);
    for (let i = 0; i < b.uv.length; i++) uv[vo * 2 + i] = b.uv[i] * 3.5;
    for (let i = 0; i < b.count; i++) { const k = vo + i; color[k * 3] = col.r; color[k * 3 + 1] = col.g; color[k * 3 + 2] = col.b; si[k * 4] = bi; sw[k * 4] = 1; }
    for (let i = 0; i < b.idx.length; i++) idx[io + i] = b.idx[i] + vo;
    vo += b.count; io += b.idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData.tris = ni / 3;
  sh.gear.set(opId, g);
  return g;
}

let _cid = 0;

export class CharacterView {
  constructor(assets, materials, { team = 0, opId = 'talon', name = '' } = {}) {
    this.assets = assets; this.materials = materials; this.team = team; this.opId = opId; this.name = name;
    this.op = OPERATORS[opId] || OPERATORS.talon;
    this.id = _cid++;
    const gltf = assets.models.soldier;
    const sh = this.sh = getShared(gltf);
    this.root = new THREE.Group(); this.root.name = 'char:' + name;
    this.rig = new THREE.Group(); this.rig.scale.setScalar(CHAR_SCALE); this.root.add(this.rig);
    this.model = SkeletonUtils.clone(gltf.scene); this.rig.add(this.model);
    this.ws = sh.unit * CHAR_SCALE;
    const b = this.b = {};
    for (const k of BONES) b[k] = this.model.getObjectByName(PFX + k);
    this.fing = { L: [], R: [] };
    for (const side of ['Left', 'Right']) for (const f of FINGERS) for (let i = 1; i <= 3; i++) { const o = this.model.getObjectByName(PFX + side + 'Hand' + f + i); if (o) this.fing[side[0]].push({ o, f, i, rest: o.quaternion.clone() }); }
    // materials
    this.mats = []; this.meshes = [];
    const accent = new THREE.Color(this.op.color);
    this.model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      this.meshes.push(o);
      o.boundingSphere = sh.bounds; o.frustumCulled = true;
      o.castShadow = true; o.receiveShadow = true;
      if (o.name.includes('visor')) {
        const m = tintMaterial(o.material, accent.clone().lerp(new THREE.Color(0xffffff), 0.15), 0.0, 1.5);
        m.roughness = 0.18; m.metalness = 0.6; m.roughnessMap = null; m.metalnessMap = null; m.emissive = accent.clone().multiplyScalar(0.25);
        o.material = m; this.visorMat = m;
      } else {
        const tint = team === 0 ? new THREE.Color(0.23, 0.275, 0.4) : new THREE.Color(0.86, 0.8, 0.6);
        o.material = tintMaterial(o.material, tint, team === 0 ? 0.25 : 0.55, team === 0 ? 1.0 : 1.12);
        this.bodyMesh = o;
      }
      this.mats.push(o.material);
    });
    // animation
    this.mixer = new THREE.AnimationMixer(this.model);
    this.aIdle = this.mixer.clipAction(sh.clips.Idle); this.aWalk = this.mixer.clipAction(sh.clips.Walk); this.aRun = this.mixer.clipAction(sh.clips.Run);
    for (const a of [this.aIdle, this.aWalk, this.aRun]) { a.play(); a.timeScale = 0; a.weight = 0; }
    this.aIdle.weight = 1; this.aIdle.time = (this.id * 0.37) % sh.clips.Idle.duration;
    this.phase = (this.id * 0.23) % 1;
    // state
    this.spd = 0; this.hipYaw = 0; this.back = false; this.aimW = 0; this.sprintW = 0; this.useW = 0; this.vaultW = 0; this.airW = 0;
    this.recoil = 0; this.flinch = 0; this.flinchSide = 0; this.lastShot = -9; this.time = 0;
    this.reloadT = -1; this.reloadDur = 1; this.meleeK = 0; this.throwK = 0;
    this.dead = false; this.deathT = 0; this.frozen = false; this.cheap = false; this._acc = 0; this._frame = 0; this.visible = true;
    this.hitDx = 0; this.hitDz = 0; this.hasHit = false;
    this.footL = new THREE.Vector3(); this.footR = new THREE.Vector3(); this.footQL = new THREE.Quaternion(); this.footQR = new THREE.Quaternion(); this.hipsA = new THREE.Vector3();
    this.weapon = null; this.weaponGroup = new THREE.Group(); this.root.add(this.weaponGroup);
    this.pistol = false; this.handLDefault = new THREE.Vector3(0, -0.015, -0.3);
    this.wPos = new THREE.Vector3(); this.wQuat = new THREE.Quaternion();
    this.snap = null;
    this.outline = null;
    this._curlFingers();
    this._buildGear();
    this.setLight(0.55, 0.55, 0.6, 0.6);
  }

  // ------------------------------------------------------------- setup helpers
  _curlFingers() {
    for (const side of ['L', 'R']) for (const f of this.fing[side]) {
      let a;
      if (f.f === 'Thumb') { a = side === 'R' ? [0.25, 0.3, 0.35][f.i - 1] : [0.2, 0.25, 0.3][f.i - 1]; _q1.setFromAxisAngle(X, -a * 0.6); _q2.setFromAxisAngle(Z, a * 0.5); f.o.quaternion.copy(f.rest).multiply(_q1).multiply(_q2); continue; }
      if (side === 'R') a = f.f === 'Index' ? [0.5, 0.75, 0.5][f.i - 1] : [1.15, 1.3, 0.9][f.i - 1];
      else a = [1.0, 1.15, 0.8][f.i - 1];
      _q1.setFromAxisAngle(Z, a);
      f.o.quaternion.copy(f.rest).multiply(_q1);
    }
  }

  // Operator gear: one extra skinned mesh (rigid per-bone weights, vertex colours)
  // sharing the body skeleton, so it costs a single draw call per character.
  _buildGear() {
    const geo = gearGeometry(this.sh, this.opId, this.bodyMesh.skeleton);
    if (!geo) return;
    const mat = this.materials.makeDynamic(this.team === 0 ? 'nylon_black' : 'canvas_tan');
    mat.color.set(0xffffff); mat.vertexColors = true; mat.roughness = 1; mat.metalness = 0;
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(this.bodyMesh.skeleton, this.bodyMesh.bindMatrix);
    m.boundingSphere = this.sh.bounds; m.castShadow = true; m.receiveShadow = true; m.name = 'gear';
    this.bodyMesh.parent.add(m);
    this.gearMesh = m; this.mats.push(mat); this.meshes.push(m);
  }

  setWeapon(model, opts) {
    while (this.weaponGroup.children.length) this.weaponGroup.remove(this.weaponGroup.children[0]);
    this.weapon = model || null;
    this.anchorL = null; this.anchorMuzzle = null; this.pistol = false;
    if (!model) return;
    this.weaponGroup.add(model.group);
    const an = model.anchors || {};
    this.anchorL = an.handL || null; this.anchorMuzzle = an.muzzle || null;
    if (opts && opts.pistol !== undefined) this.pistol = !!opts.pistol;
    else if (model.pistol !== undefined) this.pistol = !!model.pistol;
    else if (this.anchorL) { this.weaponGroup.updateMatrixWorld(true); model.group.updateMatrixWorld(true); _v1.setFromMatrixPosition(this.anchorL.matrixWorld); this.weaponGroup.worldToLocal(_v1); this.pistol = _v1.length() < 0.13; }
    this.wmats = []; model.group.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.uBake && !this.wmats.includes(o.material)) this.wmats.push(o.material); });
    if (this._light) this.setLight(this._light[0], this._light[1], this._light[2], this._light[3]);
  }

  setLight(r, g, b, sky = 0.5) {
    this._light = [r, g, b, sky];
    const a = 0.15 + 0.85 * sky;
    for (const m of this.mats) setBake(m, r, g, b, a);
    if (this.wmats) for (const m of this.wmats) setBake(m, r, g, b, a);
  }

  setOutline(on, color = 0xff3b30) {
    if (on && !this.outline) {
      const mat = new THREE.ShaderMaterial({ vertexShader: OUTLINE_VS, fragmentShader: OUTLINE_FS, uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 0.9 } }, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
      const src = this.bodyMesh;
      const o = new THREE.SkinnedMesh(src.geometry, mat);
      o.bind(src.skeleton, src.bindMatrix); o.boundingSphere = this.sh.bounds; o.renderOrder = 999; o.castShadow = false;
      src.parent.add(o); this.outline = o;
    }
    if (this.outline) { this.outline.visible = !!on && this.visible; this._outlineOn = !!on; if (on) this.outline.material.uniforms.uColor.value.set(color); }
  }

  setVisible(v) { this.visible = v; this.root.visible = v; if (this.outline) this.outline.visible = v && !!this._outlineOn; }
  setCastShadow(v) { for (const m of this.meshes) m.castShadow = v; }

  headWorld(out) { return out.setFromMatrixPosition(this.b.Head.matrixWorld).addScaledVector(Y, 0.09); }
  muzzleWorld(out) {
    if (this.anchorMuzzle) return out.setFromMatrixPosition(this.anchorMuzzle.matrixWorld);
    return out.set(0, 0.03, -0.55).applyMatrix4(this.weaponGroup.matrixWorld);
  }

  onEvent(ev) {
    switch (ev.type) {
      case 'shot': this.recoil = Math.min(1.6, this.recoil + (ev.pellets > 1 ? 1.4 : 0.8)); this.lastShot = this.time; break;
      case 'hit': if (ev.x !== undefined) { this.hitDx = this.root.position.x - ev.x; this.hitDz = this.root.position.z - ev.z; this.hasHit = true; } this.flinch = 1; this.flinchSide = (this.id * 7 + ((this.time * 10) | 0)) % 2 ? 1 : -1; break;
      case 'kill': this._startDeath(ev); break;
      case 'reload': this.reloadT = 0; this.reloadDur = ev.dur || 2; break;
      case 'reloadDone': this.reloadT = -1; break;
      case 'melee': this.meleeK = 1; break;
      case 'throw': case 'place': this.throwK = 1; break;
      case 'teleport': this.spd = 0; this.hipYaw = 0; break;
      case 'respawn': this.revive(); break;
    }
  }

  // Bring a corpse back (round reset / respawn).
  revive() {
    this.dead = false; this.frozen = false; this.deathT = 0; this.snap = null; this.hasHit = false; this.recoil = 0; this.flinch = 0;
    this.b.Hips.position.copy(this.sh.restPos.Hips);
  }

  dispose() {
    if (this.root.parent) this.root.parent.remove(this.root);
    this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model);
    for (const m of this.mats) m.dispose();
    if (this.outline) this.outline.material.dispose();
  }

  // ------------------------------------------------------------- per-frame
  // Apply a rig-space rotation on top of a bone's animated orientation. P holds
  // the parent's rig-space rotation on entry and this bone's on exit.
  _delta(bone, P, D) {
    _qW.copy(P).multiply(bone.quaternion).premultiply(D);
    bone.quaternion.copy(_qi.copy(P).invert()).multiply(_qW);
    P.copy(_qW);
  }

  update(dt, s) {
    this.time += dt;
    if (this.dead) { this._updateDeath(dt); return; }
    if (!this.visible) return;
    if (this.cheap) { this._acc += dt; if (this._frame++ & 1) return; dt = this._acc; this._acc = 0; }
    const b = this.b, sh = this.sh, root = this.root;
    const yaw = s.yaw, pitch = s.pitch || 0;
    root.position.set(s.x, s.y, s.z); root.rotation.set(0, yaw, 0);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    _qYaw.setFromAxisAngle(Y, yaw);
    const h = s.height;
    const crouchF = sat((1.8 - Math.max(h, 1.2)) / 0.6), proneF = sstep((1.2 - h) / 0.62);
    // ---- locomotion
    const vf = -(s.vx * sy + s.vz * cy), vr = s.vx * cy - s.vz * sy;
    const want = Math.hypot(vf, vr);
    const sp = s.vault ? 0 : (s.speed !== undefined ? Math.min(s.speed, want + 0.5) : want);
    this.spd = damp(this.spd, sp, 10, dt);
    let tw = 0;
    if (want > 0.35 && sp > 0.2) {
      const ang = Math.atan2(vr, vf), aa = Math.abs(ang);
      if (this.back) { if (aa < 1.2) this.back = false; } else if (aa > 2.0) this.back = true;
      tw = this.back ? (ang > 0 ? ang - Math.PI : ang + Math.PI) : ang;
      tw = Math.max(-1.2, Math.min(1.2, tw));
    }
    this.hipYaw = damp(this.hipYaw, -tw * (1 - proneF), 9, dt);
    const v = this.spd;
    const wIdle = 1 - sat(v / 0.55);
    let wRun = sat((v - 1.9) / (RUN_SPEED - 1.9)) * (1 - crouchF);
    wRun *= (1 - wIdle);
    const wWalk = Math.max(0, 1 - wIdle - wRun);
    const mix = wRun / Math.max(1e-4, wRun + wWalk);
    const stride = lerp(WALK_SPEED * sh.clips.Walk.duration, RUN_SPEED * sh.clips.Run.duration, mix);
    if (s.onGround !== false || s.vault) this.phase += (this.back ? -1 : 1) * (v / stride) * dt * (proneF > 0.5 ? 0.6 : 1);
    this.phase -= Math.floor(this.phase);
    this.aIdle.weight = wIdle; this.aWalk.weight = wWalk; this.aRun.weight = wRun;
    this.aIdle.time = (this.aIdle.time + dt) % sh.clips.Idle.duration;
    this.aWalk.time = this.phase * sh.clips.Walk.duration; this.aRun.time = this.phase * sh.clips.Run.duration;
    this.mixer.update(0);
    // ---- smoothed state
    const firing = this.time - this.lastShot < 0.9;
    this.sprintW = damp(this.sprintW, s.sprinting ? 1 : 0, 8, dt);
    this.aimW = damp(this.aimW, (s.ads > 0.25 || firing) ? 1 : 0, 10, dt);
    this.useW = damp(this.useW, (s.useT > 0 || s.tool) ? 1 : 0, 8, dt);
    this.vaultW = damp(this.vaultW, s.vault ? 1 : 0, 14, dt);
    this.airW = damp(this.airW, (s.onGround === false && !s.vault) ? 1 : 0, 10, dt);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * (4 + this.recoil * 14));
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 5);
    if (this.meleeK > 0) this.meleeK = Math.max(0, this.meleeK - dt / 0.5);
    if (this.throwK > 0) this.throwK = Math.max(0, this.throwK - dt / 0.5);
    if (this.reloadT >= 0) { this.reloadT += dt; if (this.reloadT > this.reloadDur + 0.2 || (s.weapon && !s.weapon.reloading && this.reloadT > 0.25)) this.reloadT = -1; }
    const lean = s.lean || 0;
    const legIK = crouchF > 0.01 || Math.abs(lean) > 0.02 || this.vaultW > 0.02;
    // ---- pass A: base pose world matrices (only needed to keep feet planted)
    if (legIK) {
      root.updateMatrixWorld(true);
      wpos(b.LeftFoot, this.footL); wpos(b.RightFoot, this.footR); worldQ(b.LeftFoot, this.footQL); worldQ(b.RightFoot, this.footQR); wpos(b.Hips, this.hipsA);
    }
    // ---- spine chain (rig space)
    const P = _qP.copy(sh.qChar);
    const fl = this.flinch;
    const sprintLean = this.sprintW * 0.16 + this.vaultW * 0.3;
    const crouchLean = crouchF * 0.3 * (1 - proneF);
    const aimP = pitch * (1 - 0.35 * this.sprintW);
    _e.set(-(crouchF * 0.12 + sprintLean * 0.5), this.hipYaw, 0, 'YXZ'); _qd.setFromEuler(_e);
    this._delta(b.Hips, P, _qd);
    const roll = -lean * 0.44;                 // about +Z (lean right = negative roll about +Z)
    // long guns are fired from a bladed stance: support shoulder forward
    const blade = this.pistol ? -0.08 : -0.42 * (1 - 0.7 * this.sprintW) * (1 - proneF) * (1 - this.useW);
    this.blade = blade;
    const sp3 = (aimP * 0.5 - crouchLean - sprintLean * 0.5 - fl * 0.1) / 3;
    _e.set(sp3, (blade - this.hipYaw) / 3, roll / 3 + fl * this.flinchSide * 0.03, 'YXZ'); _qd.setFromEuler(_e);
    this._delta(b.Spine, P, _qd); this._delta(b.Spine1, P, _qd); this._delta(b.Spine2, P, _qd);
    // clavicles: support shoulder reaches forward, firing shoulder lifts into the stock
    b.LeftShoulder.quaternion.copy(sh.rest.LeftShoulder); b.RightShoulder.quaternion.copy(sh.rest.RightShoulder);
    const prot = (this.pistol ? 0.2 : 0.34) * (1 - this.sprintW * 0.5);
    _e.set(0, -prot, -0.08, 'YXZ'); _qd.setFromEuler(_e); this._delta(b.LeftShoulder, _qS.copy(P), _qd);
    _e.set(0, this.pistol ? prot : 0.06, 0.1 * this.aimW, 'YXZ'); _qd.setFromEuler(_e); this._delta(b.RightShoulder, _qS.copy(P), _qd);
    _e.set(aimP * 0.18 + crouchLean * 0.45 + sprintLean * 0.25, -blade * 0.45, -roll * 0.25, 'YXZ'); _qd.setFromEuler(_e); this._delta(b.Neck, P, _qd);
    _e.set(aimP * 0.3 + crouchLean * 0.55 + sprintLean * 0.25 + this.useW * (s.tool ? -0.35 : -0.1), -blade * 0.55, -roll * 0.35 + this.aimW * (this.pistol ? 0 : 0.1) * (1 - this.sprintW), 'YXZ'); _qd.setFromEuler(_e); this._delta(b.Head, P, _qd);
    // arms start from the bind pose every frame so IK is deterministic
    b.LeftArm.quaternion.copy(sh.rest.LeftArm); b.RightArm.quaternion.copy(sh.rest.RightArm);
    b.LeftForeArm.quaternion.copy(sh.rest.LeftForeArm); b.RightForeArm.quaternion.copy(sh.rest.RightForeArm);
    // hips offset: lateral lean shift (feet stay planted)
    if (lean !== 0) {
      _v1.set(lean * 0.21 * (1 - proneF), 0, 0).divideScalar(CHAR_SCALE).applyMatrix4(sh.charInv);
      b.Hips.position.add(_v1);
    }
    // ---- pass B
    if (legIK) b.Hips.updateMatrixWorld(true); else root.updateMatrixWorld(true);
    // ---- crouch: drop the hips until the head top matches the collision height
    if (crouchF > 0.001) {
      const top = wpos(b.HeadTop_End, _v1).y;
      const target = s.y + Math.max(h, 1.2) - 0.035;
      const drop = Math.min(0.75, Math.max(0, top - target));
      if (drop > 1e-4) {
        _v1.set(0, -drop / CHAR_SCALE, 0).applyMatrix4(sh.charInv);
        b.Hips.position.add(_v1);
        b.Hips.updateMatrixWorld(true);
      }
    }
    // ---- legs
    if (legIK && proneF < 0.999) {
      const PA = worldQ(b.Hips, _q1);
      const hy = this.hipYaw, ch = Math.cos(hy), shh = Math.sin(hy);
      _q2.setFromAxisAngle(Y, hy);
      for (let side = 0; side < 2; side++) {
        const L = side === 0;
        const A = L ? b.LeftUpLeg : b.RightUpLeg, B = L ? b.LeftLeg : b.RightLeg, C = L ? b.LeftFoot : b.RightFoot;
        const f = L ? this.footL : this.footR, fq = L ? this.footQL : this.footQR;
        const a = wpos(A, _v1);
        // base foot position, carried around the pelvis by the hip twist
        const dx = f.x - this.hipsA.x, dz = f.z - this.hipsA.z;
        _v2.set(this.hipsA.x + dx * ch + dz * shh, f.y, this.hipsA.z - dx * shh + dz * ch);
        if (this.vaultW > 0.02) { // tuck the legs while vaulting
          _v3.set((L ? -0.1 : 0.1), -0.5, L ? -0.22 : 0.08).applyQuaternion(_qYaw).add(a);
          _v2.lerp(_v3, this.vaultW);
        }
        _v4.set(L ? -0.22 : 0.22, 0.12, -1).applyQuaternion(_q2).applyQuaternion(_qYaw);
        _q3.copy(_q2).multiply(fq);
        solve2(A, B, C, PA, a, _v2, _v4, this.ws, _q3, 0);
      }
    }
    // ---- prone: blend the whole lower body toward a lying pose
    if (proneF > 0.001) {
      this._prone(proneF, pitch);
      b.Hips.updateMatrixWorld(true);
      if (proneF < 0.999) this._floorLegs(s.y);   // going down / getting up: keep shins and feet above the floor
    }
    // ---- weapon + arms
    this._arms(s, pitch, proneF, lean, sy, cy);
  }

  _prone(k, pitch) {
    const b = this.b, sh = this.sh;
    const ph = this.phase * Math.PI * 2, crawl = sat(this.spd / 0.5);
    const cs = Math.sin(ph) * crawl;
    // hips: face down, head toward the aim direction, slight roll while crawling
    _e.set(-86 * DEG, 0, cs * 0.06, 'YXZ'); _q1.setFromEuler(_e).multiply(sh.qChar).multiply(sh.rest.Hips);
    _q2.copy(sh.qChar).invert().multiply(_q1);
    b.Hips.quaternion.slerp(_q2, k);
    _v1.set(0, 0.125, 0.22).divideScalar(CHAR_SCALE).applyMatrix4(sh.charInv);
    b.Hips.position.lerp(_v1, k);
    // spine arches up so the chest and head clear the ground (local -X = pitch up)
    const up = pitch * 0.2;
    _q1.setFromAxisAngle(X, -(0.1 + up)); b.Spine.quaternion.slerp(_q1, k);
    _q1.setFromAxisAngle(X, -(0.14 + up)); b.Spine1.quaternion.slerp(_q1, k);
    _q1.setFromAxisAngle(X, -(0.16 + up)); b.Spine2.quaternion.slerp(_q1, k);
    _q1.setFromAxisAngle(X, -0.42); b.Neck.quaternion.slerp(_q1, k);
    _q1.setFromAxisAngle(X, -0.5 - pitch * 0.3); b.Head.quaternion.slerp(_q1, k);
    // legs: straight back, slightly apart, alternating knee drive when crawling
    for (let side = 0; side < 2; side++) {
      const L = side === 0, sg = L ? 1 : -1;
      const drive = Math.max(0, L ? cs : -cs);
      _e.set(-drive * 0.5, 0, sg * (-0.1 - drive * 0.45), 'XYZ'); _q1.setFromEuler(_e);
      _q2.copy(sh.rest[L ? 'LeftUpLeg' : 'RightUpLeg']).multiply(_q1);
      (L ? b.LeftUpLeg : b.RightUpLeg).quaternion.slerp(_q2, k);
      _e.set(drive * 0.9 + 0.06, 0, 0, 'XYZ'); _q1.setFromEuler(_e);
      _q2.copy(sh.rest[L ? 'LeftLeg' : 'RightLeg']).multiply(_q1);
      (L ? b.LeftLeg : b.RightLeg).quaternion.slerp(_q2, k);
      _e.set(0.75, 0, sg * 0.25, 'XYZ'); _q1.setFromEuler(_e);
      _q2.copy(sh.rest[L ? 'LeftFoot' : 'RightFoot']).multiply(_q1);
      (L ? b.LeftFoot : b.RightFoot).quaternion.slerp(_q2, k);
    }
  }

  // Lift any foot that the stand<->prone blend pushed through the floor (leg IK, knee forward).
  _floorLegs(groundY) {
    const b = this.b;
    const PA = worldQ(b.Hips, _q1);
    for (let side = 0; side < 2; side++) {
      const L = side === 0;
      const A = L ? b.LeftUpLeg : b.RightUpLeg, B = L ? b.LeftLeg : b.RightLeg, C = L ? b.LeftFoot : b.RightFoot, T = L ? b.LeftToeBase : b.RightToeBase;
      const foot = wpos(C, _v2), toeY = wpos(T, _v3).y;
      const pen = Math.max(groundY + 0.115 - foot.y, groundY + 0.03 - toeY);
      if (pen < 0.004) continue;
      foot.y += pen;
      _v4.set(L ? -0.2 : 0.2, 0.4, -1).applyQuaternion(_qYaw);
      solve2(A, B, C, PA, wpos(A, _v1), foot, _v4, this.ws, null, 0);
    }
  }

  _arms(s, pitch, proneF, lean, sy, cy) {
    const b = this.b, root = this.root, wg = this.weaponGroup;
    // reference point: base of the neck, in root-local space
    const c = wpos(b.Neck, _v1);
    const dx = c.x - root.position.x, dz = c.z - root.position.z;
    const cx = dx * cy - dz * sy, cz = dx * sy + dz * cy, cyy = c.y - root.position.y;
    const aim = this.aimW, spr = this.sprintW * (1 - proneF), use = this.useW;
    const pistol = this.pistol;
    // pose table: offset from the neck (x right, y up, z back) + extra rotation (pitch, yaw, roll)
    let ox, oy, oz, rp, ry, rr;
    if (pistol) { ox = lerp(0.05, 0.0, aim); oy = lerp(-0.2, 0.06, aim); oz = lerp(-0.33, -0.43, aim); rp = lerp(-0.45, 0, aim); ry = 0; rr = 0; }
    else { ox = lerp(0.125, 0.105, aim); oy = lerp(-0.16, -0.085, aim); oz = lerp(-0.2, -0.235, aim); rp = lerp(-0.22, 0, aim); ry = lerp(0.12, 0, aim); rr = lerp(-0.12, 0, aim); }
    // sprint: port arms across the chest
    ox = lerp(ox, pistol ? 0.16 : 0.07, spr); oy = lerp(oy, pistol ? -0.3 : -0.2, spr); oz = lerp(oz, pistol ? -0.2 : -0.2, spr);
    rp = lerp(rp, pistol ? -0.2 : 0.5, spr); ry = lerp(ry, pistol ? 0.1 : 0.85, spr); rr = lerp(rr, pistol ? 0 : -0.25, spr);
    // interacting / on a device: weapon hangs low at the right side
    ox = lerp(ox, 0.2, use); oy = lerp(oy, -0.36, use); oz = lerp(oz, -0.14, use); rp = lerp(rp, -1.0, use); ry = lerp(ry, 0.25, use); rr = lerp(rr, 0, use);
    // prone: weapon rests just above the ground in front of the face
    if (proneF > 0) { ox = lerp(ox, 0.085, proneF); oy = lerp(oy, pistol ? 0.02 : -0.06, proneF); oz = lerp(oz, pistol ? -0.34 : -0.2, proneF); rp = lerp(rp, 0, proneF); ry = lerp(ry, 0, proneF); rr = lerp(rr, 0, proneF); }
    // gestures
    const rl = this.reloadT >= 0 ? Math.sin(Math.PI * sat(this.reloadT / this.reloadDur)) : 0;
    if (rl > 0) { rp += rl * 0.3; rr += rl * 0.45; oy -= rl * 0.05; oz += rl * 0.03; }
    const mk = this.meleeK > 0 ? Math.sin(Math.PI * (1 - this.meleeK)) : 0;
    if (mk > 0) { oz -= mk * 0.3; rp -= mk * 0.25; ry += mk * 0.5; oy += mk * 0.05; }
    const tk = this.throwK > 0 ? Math.sin(Math.PI * (1 - this.throwK)) : 0;
    if (tk > 0) { oy -= tk * 0.12; rp -= tk * 0.4; ox += tk * 0.05; }
    const rc = this.recoil;
    if (rc > 0) { oz += rc * 0.028; rp += rc * 0.05; oy += rc * 0.006; }
    // locomotion bob keeps the weapon alive without drifting off the hands
    const bob = Math.sin(this.phase * Math.PI * 4) * 0.012 * sat(this.spd / 3) * (1 - aim * 0.7);
    oy += bob;
    const pEff = pitch * (1 - 0.55 * spr - 0.8 * use);
    _q1.setFromAxisAngle(X, pEff);
    _v2.set(ox, oy, oz).applyQuaternion(_q1);
    wg.position.set(cx + _v2.x, cyy + _v2.y, cz + _v2.z);
    _e.set(rp, ry, rr - lean * 0.3, 'YXZ'); _q2.setFromEuler(_e);
    wg.quaternion.copy(_q1).multiply(_q2);
    wg.updateMatrixWorld(true);
    const WQ = _q3.copy(_qYaw).multiply(wg.quaternion);   // weapon world rotation
    // ---- right hand on the grip
    const wr = _v3.copy(WRIST_R); if (pistol) wr.set(0.012, -0.045, 0.058);
    wr.applyMatrix4(wg.matrixWorld);
    _q4.copy(WQ).multiply(Q_HAND_R);
    if (proneF > 0) _v4.set(0.9, -0.35, 0.3); else _v4.set(0.62, -0.75, 0.22 + spr * 0.2);
    _v4.applyQuaternion(_qYaw);
    solve2(b.RightArm, b.RightForeArm, b.RightHand, worldQ(b.RightShoulder, _q1), wpos(b.RightArm, _v5), wr, _v4, this.ws, _q4, 0.6);
    // ---- left hand on the handguard (or busy with a gesture)
    const wl = _v3;
    if (this.anchorL) wl.setFromMatrixPosition(this.anchorL.matrixWorld); else wl.copy(this.handLDefault).applyMatrix4(wg.matrixWorld);
    if (pistol) { _v2.set(-0.046, 0.012, 0.062).applyQuaternion(WQ); wl.add(_v2); _q4.copy(WQ).multiply(Q_HAND_L_PISTOL); }
    else { _v2.copy(WRIST_L).applyQuaternion(WQ); wl.add(_v2); _q4.copy(WQ).multiply(Q_HAND_L); }
    let free = 0;
    if (rl > 0) { // hand drops to the magazine well and back
      _v2.set(-0.01, -0.2 - 0.14 * Math.sin(Math.PI * sat(this.reloadT / this.reloadDur * 2 - 0.5)), -0.07).applyMatrix4(wg.matrixWorld);
      wl.lerp(_v2, sat(rl * 1.6));
    }
    if (tk > 0 || use > 0.01) {
      const k = this.throwK > 0 ? 1 - this.throwK : 0;
      if (tk > 0) _v2.set(-0.24 + 0.1 * k, 0.12 + 0.22 * Math.sin(k * Math.PI), 0.12 - 0.75 * k * k);
      else _v2.set(-0.14, s.tool ? -0.3 : -0.2, s.tool ? -0.34 : -0.5);
      _v2.x += cx; _v2.y += cyy; _v2.z += cz;
      _v2.applyMatrix4(root.matrixWorld);
      free = Math.max(sat(tk * 2), use);
      wl.lerp(_v2, free);
      if (free > 0) { _e.set(0.3, 0, 0, 'YXZ'); _q2.setFromEuler(_e); _q1.copy(_qYaw).multiply(_q2).multiply(Q_HAND_L_FREE); _q4.slerp(_q1, free); }
    }
    // out of reach: slide the support hand back along the barrel (magwell hold)
    const la = wpos(b.LeftArm, _v5);
    if (free < 0.5) {
      const R = (b.LeftForeArm.position.length() + b.LeftHand.position.length()) * this.ws * 0.985;
      _v2.subVectors(wl, la);
      const c2 = _v2.lengthSq() - R * R;
      if (c2 > 0) {
        _v6.set(0, 0, 1).applyQuaternion(WQ);
        const pz = _v2.dot(_v6), disc = pz * pz - c2;
        const t = Math.max(0, Math.min(0.24, disc > 0 ? -pz - Math.sqrt(disc) : -pz));
        wl.addScaledVector(_v6, t);
      }
    }
    if (proneF > 0) _v4.set(-0.9, -0.35, 0.25); else _v4.set(-0.5, -0.82, 0.12);
    _v4.applyQuaternion(_qYaw);
    solve2(b.LeftArm, b.LeftForeArm, b.LeftHand, worldQ(b.LeftShoulder, _q1), la, wl, _v4, this.ws, _q4, 0.6);
  }

  // ------------------------------------------------------------- death
  _startDeath(ev) {
    if (this.dead) return;
    this.dead = true; this.deathT = 0; this.frozen = false;
    const b = this.b;
    // snapshot the current pose
    const snap = this.snap = { q: [], bones: [], hipsPos: b.Hips.position.clone(), wPos: this.weaponGroup.position.clone(), wQuat: this.weaponGroup.quaternion.clone() };
    this.model.traverse(o => { if (o.isBone) { snap.bones.push(o); snap.q.push(o.quaternion.clone()); } });
    // fall direction: away from the last hit (root-local), default backward
    let dx = this.hitDx, dz = this.hitDz;
    if (ev && ev.dx !== undefined) { dx = ev.dx; dz = ev.dz; }
    const yaw = this.root.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw);
    let lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    const l = Math.hypot(lx, lz);
    if (!this.hasHit || l < 1e-3) { lx = 0; lz = 1; } else { lx /= l; lz /= l; }
    this.fallBack = lz >= -0.2;                      // pushed toward +Z (backward) => land on the back
    const ang = this.fallBack ? Math.atan2(lx, lz) : Math.atan2(-lx, -lz);
    this.fallYaw = Math.max(-0.9, Math.min(0.9, ang));
    this.deathSeed = ((this.id * 9301 + 49297) % 233280) / 233280;
    this._buildDeadPose();
    if (this.outline) this.outline.visible = false;
  }

  _buildDeadPose() {
    const sh = this.sh, sd = this.deathSeed, back = this.fallBack;
    const pose = this.deadPose = new Map();
    const set = (k, ex, ey, ez) => { _e.set(ex, ey, ez, 'XYZ'); pose.set(this.b[k], new THREE.Quaternion().copy(sh.rest[k]).multiply(_q1.setFromEuler(_e))); };
    // hips orientation in rig space: lying on the back (face up) or on the front
    _e.set(back ? 84 * DEG : -86 * DEG, this.fallYaw, (sd - 0.5) * 0.3, 'YXZ');
    this.deadHipsQ = new THREE.Quaternion().copy(sh.qChar).invert().multiply(_q1.setFromEuler(_e)).multiply(sh.qChar).multiply(sh.rest.Hips);
    const dist = back ? 0.62 : -0.7;
    this.deadHipsPos = new THREE.Vector3(Math.sin(this.fallYaw) * dist, 0.115, Math.cos(this.fallYaw) * dist).divideScalar(CHAR_SCALE).applyMatrix4(sh.charInv);
    const s1 = sd > 0.5 ? 1 : -1;
    set('Spine', back ? 0.05 : -0.04, 0.06 * s1, 0.05 * s1); set('Spine1', back ? 0.06 : -0.04, 0.05 * s1, 0.04 * s1); set('Spine2', back ? 0.05 : -0.03, 0.04 * s1, 0);
    set('Neck', back ? 0.1 : -0.1, 0.35 * s1, 0); set('Head', back ? 0.12 : -0.05, 0.5 * s1, 0.1 * s1);
    set('LeftShoulder', 0, 0, 0); set('RightShoulder', 0, 0, 0);
    // arms sprawled: brought down toward the body, elbows bent
    set('LeftArm', back ? 0.12 : -0.1, 0, 0.55 + sd * 0.5); set('LeftForeArm', 0, 0, 0.5 + sd * 0.6); set('LeftHand', 0, 0, 0.2);
    set('RightArm', back ? 0.12 : -0.1, 0, 0.9 - sd * 0.5); set('RightForeArm', 0, 0, 0.3 + (1 - sd) * 0.8); set('RightHand', 0, 0, 0.2);
    // legs: one straight, one with the knee fallen outward
    const bend = 0.5 + sd * 0.5;
    if (back) {
      set('LeftUpLeg', -0.1, 0, -0.16); set('LeftLeg', 0.12, 0, 0); set('LeftFoot', 0.5, 0, 0.3);
      set('RightUpLeg', -0.35 - bend * 0.3, 0, 0.5); set('RightLeg', 0.9 + bend * 0.55, 0, 0); set('RightFoot', 0.5, 0, -0.2);
    } else {
      set('LeftUpLeg', 0.05, 0, -0.14); set('LeftLeg', 0.1, 0, 0); set('LeftFoot', 0.8, 0, 0.3);
      set('RightUpLeg', 0.0, 0.3, 0.4 + bend * 0.15); set('RightLeg', 0.08, 0, 0); set('RightFoot', 0.8, 0, -0.3);
    }
  }

  _updateDeath(dt) {
    if (this.frozen) return;
    this.deathT += dt;
    const T = 0.72, t = sat(this.deathT / T);
    const snap = this.snap, b = this.b;
    // knees give way first, then the body tips over and settles
    const fall = t * t * (3 - 2 * t), tip = sstep((t - 0.12) / 0.88), limp = sstep(t / 0.5);
    for (let i = 0; i < snap.bones.length; i++) {
      const o = snap.bones[i];
      if (o === b.Hips) continue;
      const tq = this.deadPose.get(o);
      if (tq) o.quaternion.copy(snap.q[i]).slerp(tq, (o === b.LeftArm || o === b.RightArm || o === b.LeftForeArm || o === b.RightForeArm || o === b.LeftHand || o === b.RightHand) ? limp : tip);
    }
    const hi = snap.bones.indexOf(b.Hips);
    b.Hips.quaternion.copy(snap.q[hi]).slerp(this.deadHipsQ, tip);
    b.Hips.position.copy(snap.hipsPos).lerp(this.deadHipsPos, fall);
    // settle bounce
    const bounce = t > 0.8 ? Math.sin((t - 0.8) / 0.2 * Math.PI) * 0.012 : 0;
    b.Hips.position.addScaledVector(_v3.set(0, bounce / CHAR_SCALE, 0).applyMatrix4(this.sh.charInv), 1);
    // weapon drops beside the body
    const wg = this.weaponGroup;
    if (this.weapon) {
      const k = sat(this.deathT / 0.55), kk = k * k;
      const side = this.deathSeed > 0.5 ? 0.45 : -0.35;
      _v1.set(snap.wPos.x * 0.6 + side * 0.5, 0.035, snap.wPos.z * 0.6 + (this.fallBack ? 0.25 : -0.35));
      wg.position.set(lerp(snap.wPos.x, _v1.x, k), lerp(snap.wPos.y, _v1.y, kk), lerp(snap.wPos.z, _v1.z, k));
      _e.set(0, 0.6 + this.deathSeed * 2, Math.PI / 2, 'YXZ'); _q1.setFromEuler(_e);
      wg.quaternion.copy(snap.wQuat).slerp(_q1, k);
    }
    if (this.deathT > T + 0.05) this.frozen = true;
  }
}

const Q_HAND_L_PISTOL = new THREE.Quaternion();
const Q_HAND_L_FREE = new THREE.Quaternion();
(function () {
  const fix = (q, xa, ya) => { const x = xa.clone().normalize(), y = ya.clone().normalize(); const z = new THREE.Vector3().crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize(); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
  fix(Q_HAND_L_PISTOL, new THREE.Vector3(-1, 0.1, 0.05), new THREE.Vector3(0.42, -0.2, -0.88)); // wraps the firing hand from the left
  fix(Q_HAND_L_FREE, new THREE.Vector3(-0.3, 0.9, 0.2), new THREE.Vector3(0.2, 0.2, -0.95));       // open hand reaching forward, palm down
})();
