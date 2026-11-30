// First-person arms: gloved hands with articulated fingers + sleeved forearms.
// Hand frame: origin at the wrist, fingers point along -Z, palm faces -Y, thumb on
// +X (left hand). The right hand is the mirror image (scale.x = -1 inside root).
import * as THREE from 'three';
import { GeoBatch, Shape } from './geo.js';

// Finger angles in radians (positive = curl toward the palm).
//   i: index [knuckle, middle, tip]   f: other three fingers   t: thumb [rx, ry, rz, curl1, curl2]
//   sp: finger splay (index vs rest)
export const HAND_POSES = {
  flat: { i: [0.05, 0.08, 0.05], f: [0.05, 0.08, 0.05], t: [0.0, -0.75, 0.0, 0.1, 0.1] },
  relaxed: { i: [0.3, 0.45, 0.3], f: [0.42, 0.55, 0.35], t: [-0.25, -0.5, -0.2, 0.3, 0.25] },
  grip: { i: [0.28, 0.55, 0.35], f: [1.2, 1.45, 0.75], t: [-0.55, -0.15, -0.5, 0.35, 0.35] },      // firing hand, finger outside the guard
  trigger: { i: [0.6, 1.05, 0.5], f: [1.2, 1.45, 0.75], t: [-0.55, -0.15, -0.5, 0.35, 0.35] },   // finger on the trigger
  support: { i: [0.95, 1.0, 0.5], f: [1.0, 1.05, 0.55], t: [-0.35, -0.55, -0.15, 0.25, 0.2] },    // C-shape under a handguard
  vgrip: { i: [1.25, 1.4, 0.7], f: [1.25, 1.45, 0.75], t: [-0.6, -0.1, -0.6, 0.45, 0.4] },        // fist round a vertical grip
  wrap: { i: [1.05, 1.2, 0.6], f: [1.1, 1.25, 0.65], t: [-0.3, -0.35, -0.3, 0.2, 0.15] },         // pistol support hand
  pinch: { i: [0.75, 0.9, 0.45], f: [0.85, 0.95, 0.5], t: [-0.75, -0.2, -0.55, 0.3, 0.3] },       // holding a magazine / shell
  fist: { i: [1.35, 1.5, 0.9], f: [1.35, 1.5, 0.9], t: [-0.7, 0.05, -0.7, 0.55, 0.5] },
  knife: { i: [1.3, 1.45, 0.8], f: [1.3, 1.45, 0.85], t: [-0.65, 0.0, -0.65, 0.5, 0.45] },
  push: { i: [0.1, 0.15, 0.1], f: [0.12, 0.18, 0.1], t: [0.1, -0.9, 0.1, 0.05, 0.05] },
};

function piece(materials, lg, fn) {
  const b = new GeoBatch(); fn(new Shape(b));
  return b.buildDynamic(materials, lg);
}

const FR = 0.0098; // finger radius (gloved)
function finger(sh, mat, x, y, len, r = FR) { sh.capsule(mat, x, y, -len / 2, r, Math.max(0.002, len - r * 1.2), { axis: 'z', seg: 7 }); }

export function buildArm(materials, side, o = {}) {
  const lg = o.lightGroup || 'vm', glove = o.glove || 'glove_black', hard = o.hard || 'glove_hard', palmMat = o.palm || 'glove_pad', sleeve = o.sleeve || 'canvas_olive';
  const root = new THREE.Group(); root.name = 'hand' + side;
  const hand = new THREE.Group(); root.add(hand);
  if (side === 'R') hand.scale.x = -1;
  // palm + back of hand + cuff
  hand.add(piece(materials, lg, (s) => {
    s.rbox(glove, 0, 0.001, -0.052, 0.09, 0.031, 0.1, 0.013, { seg: 2 });
    s.rbox(palmMat, 0, -0.0125, -0.052, 0.078, 0.008, 0.085, 0.004, { seg: 1 });          // palm pad
    s.rbox(hard, 0, 0.0175, -0.089, 0.082, 0.009, 0.026, 0.004, { seg: 1 });               // knuckle guard
    for (let k = 0; k < 4; k++) s.rbox(hard, 0.031 - k * 0.0207, 0.0205, -0.089, 0.014, 0.005, 0.02, 0.0024, { seg: 1 });
    s.rbox(glove, -0.004, 0.0165, -0.046, 0.058, 0.004, 0.04, 0.002, { seg: 1 });          // back padding
    s.rbox(palmMat, 0.036, -0.004, -0.03, 0.03, 0.028, 0.05, 0.012, { seg: 1, ry: -0.35 }); // thumb mount (thenar)
    s.rbox(glove, 0, 0, 0.004, 0.074, 0.046, 0.04, 0.016, { seg: 2 });                      // cuff
    s.rbox(hard, 0, 0.0245, 0.004, 0.04, 0.004, 0.03, 0.0015, { seg: 1 });                  // strap tab
  }));
  // fingers: index is separate (trigger finger), the other three move as a row
  const mk = (parent, x, y, z, fn) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); j.add(piece(materials, lg, fn)); return j; };
  const KZ = -0.1;
  const L0 = 0.041, L1 = 0.027, L2 = 0.023;
  const i0 = mk(hand, 0.031, 0, KZ, s => finger(s, glove, 0, 0, L0));
  const i1 = mk(i0, 0, 0, -L0, s => finger(s, glove, 0, 0, L1, FR * 0.96));
  const i2 = mk(i1, 0, 0, -L1, s => { finger(s, glove, 0, 0, L2, FR * 0.92); s.rbox(palmMat, 0, -0.004, -L2 * 0.55, 0.014, 0.008, L2 * 0.8, 0.003, { seg: 1 }); });
  const xs = [0.0103, -0.0104, -0.031], lens = [1.06, 1.0, 0.8], ys = [0.0005, 0, -0.0015];
  const f0 = mk(hand, 0, 0, KZ, s => { for (let k = 0; k < 3; k++) finger(s, glove, xs[k], ys[k], L0 * lens[k] + (k === 2 ? 0.008 : 0), FR * (k === 2 ? 0.92 : 1)); });
  const f1 = mk(f0, 0, 0, -L0, s => { for (let k = 0; k < 3; k++) finger(s, glove, xs[k], ys[k], L1 * lens[k], FR * 0.95 * (k === 2 ? 0.92 : 1)); });
  const f2 = mk(f1, 0, 0, -L1, s => { for (let k = 0; k < 3; k++) { finger(s, glove, xs[k], ys[k], L2 * lens[k], FR * 0.9 * (k === 2 ? 0.92 : 1)); } });
  // thumb
  const t0 = mk(hand, 0.04, -0.004, -0.036, s => finger(s, glove, 0, 0, 0.04, 0.0118));
  const t1 = mk(t0, 0, 0, -0.04, s => finger(s, glove, 0, 0, 0.031, 0.0108));
  const t2 = mk(t1, 0, 0, -0.031, s => finger(s, glove, 0, 0, 0.026, 0.01));
  t0.rotation.order = 'YXZ';
  // forearm (separate object, parented by the caller): origin at the wrist, extends along +Z
  const forearm = new THREE.Group(); forearm.name = 'forearm' + side;
  forearm.add(piece(materials, lg, (s) => {
    s.lathe(sleeve, 0, 0, 0, [[0.0, -0.005], [0.036, -0.005], [0.04, 0.02], [0.043, 0.12], [0.05, 0.24], [0.056, 0.4], [0.0, 0.4]], { seg: 14, rx: Math.PI / 2, sy: 1, sx: 1.0, sz: 0.86 });
    s.torus(sleeve, 0, 0, 0.022, 0.039, 0.0055, { seg: 14, tseg: 6, sy: 0.86 });            // sleeve cuff
    s.rbox(hard, 0.0, 0.034, 0.075, 0.05, 0.008, 0.06, 0.003, { seg: 1 });                  // forearm pad / pocket
  }));
  const J = { i: [i0, i1, i2], f: [f0, f1, f2], t: [t0, t1, t2] };
  const cur = { i: [0, 0, 0], f: [0, 0, 0], t: [0, 0, 0, 0, 0] };
  const arm = {
    side, root, hand, forearm, joints: J, cur,
    apply() {
      for (let k = 0; k < 3; k++) { J.i[k].rotation.x = -cur.i[k]; J.f[k].rotation.x = -cur.f[k]; }
      t0.rotation.set(cur.t[0], cur.t[1], cur.t[2]); t1.rotation.y = cur.t[3]; t1.rotation.x = -cur.t[3] * 0.4; t2.rotation.y = cur.t[4]; t2.rotation.x = -cur.t[4] * 0.4;
    },
    setPose(p) { for (let k = 0; k < 3; k++) { cur.i[k] = p.i[k]; cur.f[k] = p.f[k]; } for (let k = 0; k < 5; k++) cur.t[k] = p.t[k]; this.apply(); },
    // exponential blend toward pose p (k in 0..1)
    blendPose(p, k) { for (let n = 0; n < 3; n++) { cur.i[n] += (p.i[n] - cur.i[n]) * k; cur.f[n] += (p.f[n] - cur.f[n]) * k; } for (let n = 0; n < 5; n++) cur.t[n] += (p.t[n] - cur.t[n]) * k; this.apply(); },
  };
  arm.setPose(HAND_POSES.relaxed);
  return arm;
}

// Pair of arms sharing one light group.
export function buildArms(materials, o = {}) {
  return { L: buildArm(materials, 'L', o), R: buildArm(materials, 'R', o) };
}

// Sleeve / glove colourways per operator id.
export const ARM_STYLES = {
  talon: { sleeve: 'fabric_navy' },
  ram: { sleeve: 'canvas_tan' },
  cinder: { sleeve: 'fabric_black' },
  bulwark: { sleeve: 'canvas_olive' },
  static: { sleeve: 'nylon_black' },
  argus: { sleeve: 'canvas_tan', glove: 'leather_brown', palm: 'leather_tan' },
};
