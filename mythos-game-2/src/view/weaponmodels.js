// Procedural weapon models (original fictional designs).
// Weapon frame: barrel along -Z, +Y up, +X right, origin at the firing-hand grip.
// Builders below think in "f" = distance forward of the grip (z = -f).
import * as THREE from 'three';
import { GeoBatch, Shape } from './geo.js';
import { WEAPONS, sanitizeAtt } from '../sim/weapons.js';
import { canvasTexture } from './textures.js';

const PI = Math.PI;
let LOD = 0;

// ------------------------------------------------------------------ primitives
function side(s, mat, pts, width, x = 0, bevel = 0.0025, holes) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  if (holes && !LOD) for (const h of holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const bv = LOD ? 0 : Math.min(bevel, width / 2 - 1e-4);
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bv * 2, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -(width - bv * 2) / 2);
  s.geo(mat, g, { x, ry: PI / 2 }); g.dispose();
}
// cross-section profile [[x,y]..] extruded along the barrel from f0 to f1
function across(s, mat, pts, f0, f1, y = 0, bevel = 0.0015, holes) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  if (holes) for (const h of holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const len = f1 - f0, bv = LOD ? 0 : Math.min(bevel, len / 2 - 1e-4);
  const g = new THREE.ExtrudeGeometry(sh, { depth: len - bv * 2, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 5 });
  g.translate(0, 0, -(len - bv * 2) / 2);
  s.geo(mat, g, { y, z: -(f0 + f1) / 2 }); g.dispose();
}
// box / rounded box: w across, h up, len along barrel, centred at (x, y, f)
function bx(s, mat, x, y, f, w, h, len, o) { s.box(mat, x, y, -f, w, h, len, o); }
function rb(s, mat, x, y, f, w, h, len, r = 0.003, o = {}) { if (LOD) s.box(mat, x, y, -f, w, h, len, o); else s.rbox(mat, x, y, -f, w, h, len, r, { seg: 1, ...o }); }
// cylinders: along barrel (f0..f1), across (axis x), vertical
function cz(s, mat, x, y, f0, f1, r, o = {}) { s.cyl(mat, x, y, -(f0 + f1) / 2, o.rFront ?? r, Math.abs(f1 - f0), { axis: 'z', seg: LOD ? 6 : (o.seg || 12), rTop: o.rRear ?? r, open: o.open }); }
function cxs(s, mat, x, y, f, r, len, o = {}) { s.cyl(mat, x, y, -f, r, len, { axis: 'x', seg: LOD ? 6 : (o.seg || 10) }); }
function cy(s, mat, x, y, f, r, len, o = {}) { s.cyl(mat, x, y, -f, r, len, { seg: LOD ? 6 : (o.seg || 10), rTop: o.rTop, rx: o.rx, rz: o.rz }); }
function pipez(s, mat, x, y, f0, f1, r, ri, seg = 14) { if (LOD) cz(s, mat, x, y, f0, f1, r); else s.pipe(mat, x, y, -(f0 + f1) / 2, r, ri, Math.abs(f1 - f0), { axis: 'z', seg }); }
// rod between two points in the (f, y) plane
function rod(s, mat, f0, y0, f1, y1, r, x = 0, seg = 6) {
  const dz = -(f1 - f0), dy = y1 - y0, L = Math.hypot(dz, dy);
  s.cyl(mat, x, (y0 + y1) / 2, -(f0 + f1) / 2, r, L, { axis: 'z', seg: LOD ? 5 : seg, rx: Math.atan2(-dy, dz) });
}
const D = fn => { if (!LOD) fn(); };   // first-person-only detail

// picatinny rail segment, top surface at y + 0.0075
function rail(s, f0, f1, y, x = 0, rz = 0, mat = 'wpn_metal') {
  s.group({ x, y, rz }, (g) => {
    bx(g, mat, 0, 0.002, (f0 + f1) / 2, 0.0156, 0.004, f1 - f0);
    if (LOD) { bx(g, mat, 0, 0.0055, (f0 + f1) / 2, 0.0205, 0.004, f1 - f0); return; }
    const n = Math.max(1, Math.floor((f1 - f0) / 0.01));
    const pitch = (f1 - f0) / n;
    for (let i = 0; i < n; i++) bx(g, mat, 0, 0.0057, f0 + pitch * (i + 0.5), 0.0208, 0.0036, pitch * 0.54);
    bx(g, mat, 0, 0.0042, (f0 + f1) / 2, 0.012, 0.002, f1 - f0);
  });
}
// row of dark lightening slots on a vertical face at x (pointing +/-x)
function slots(s, f0, f1, y, x, n, h = 0.007, mat = 'wpn_black') {
  if (LOD) return;
  const pitch = (f1 - f0) / n;
  for (let i = 0; i < n; i++) rb(s, mat, x, y, f0 + pitch * (i + 0.5), 0.002, h, pitch * 0.68, 0.0009);
}
function slotsY(s, f0, f1, y, x, n, w = 0.007, mat = 'wpn_black') { // on a horizontal face
  if (LOD) return;
  const pitch = (f1 - f0) / n;
  for (let i = 0; i < n; i++) rb(s, mat, x, y, f0 + pitch * (i + 0.5), w, 0.002, pitch * 0.68, 0.0009);
}
function pin(s, y, f, halfW, r = 0.0032, mat = 'wpn_steel') { if (!LOD) cxs(s, mat, 0, y, f, r, halfW * 2 + 0.0016, { seg: 8 }); }
function ribs(s, mat, x, y, f0, f1, n, w, h) { if (LOD) return; const p = (f1 - f0) / n; for (let i = 0; i < n; i++) bx(s, mat, x, y, f0 + p * (i + 0.5), w, h, p * 0.45); }

class WB {
  constructor() { this.main = new GeoBatch(); this.s = new Shape(this.main); this.parts = {}; this.anchors = {}; this.extras = []; }
  // moving part with its own pivot; returns a Shape in the part's local frame
  part(name, x, y, f, parent) {
    const p = { name, x, y, z: -f, parent: parent || null, batch: null, sh: null };
    if (!LOD) { p.batch = new GeoBatch(); p.sh = new Shape(p.batch); }
    else {
      let ox = p.x, oy = p.y, oz = p.z, q = parent && this.parts[parent];
      while (q) { ox += q.x; oy += q.y; oz += q.z; q = q.parent && this.parts[q.parent]; }
      p.sh = new Shape(this.main, new THREE.Matrix4().makeTranslation(ox, oy, oz));
    }
    this.parts[name] = p; return p.sh;
  }
  anchor(name, x, y, f, parent) { this.anchors[name] = { x, y, z: -f, parent: parent || null }; }
  extra(mesh, parent) { if (!LOD) this.extras.push({ mesh, parent: parent || null }); }
}

// ------------------------------------------------------------------ shared sub-assemblies
function pistolGrip(s, mat, f0 = 0.004, w = 0.027, rake = 0.02, len = 0.108) {
  side(s, mat, [[f0 + 0.002, 0.008], [f0 - rake * 0.6, -len * 0.5], [f0 - rake - 0.004, -len], [f0 - rake - 0.046, -len + 0.008], [f0 - 0.058, -len * 0.45], [f0 - 0.054, 0.008]], w, 0, 0.0045);
  D(() => { for (let i = 0; i < 5; i++) { const y = -0.03 - i * 0.014; bx(s, 'wpn_rubber', 0, y, f0 - 0.03 - (-y) * rake / len, w + 0.0012, 0.006, 0.03); } });
}
function triggerGroup(b, f, y, guardF0, guardF1, guardY, mat = 'wpn_metal') {
  const s = b.s;
  bx(s, mat, 0, guardY, (guardF0 + guardF1) / 2, 0.011, 0.0035, guardF1 - guardF0);
  bx(s, mat, 0, (guardY + y) / 2 + 0.004, guardF1 - 0.002, 0.011, Math.abs(y - guardY) + 0.008, 0.004);
  const t = b.part('trigger', 0, y, f);
  t.box('wpn_steel', 0, -0.012, 0.002, 0.0055, 0.024, 0.0055, { rx: -0.18 });
  t.box('wpn_steel', 0, -0.022, 0.0005, 0.0055, 0.008, 0.007, { rx: 0.3 });
}
// curved / straight box magazine as a moving part. Local origin = top centre in the magwell.
function magazine(b, f, y, o = {}) {
  const s = b.part('mag', 0, y, f);
  const L = o.len || 0.17, d = o.depth || 0.058, w = o.w || 0.024, curve = o.curve ?? 0.03, rake = o.rake ?? 0.012, mat = o.mat || 'wpn_poly', top = o.top ?? 0.035;
  const h = d / 2;
  // profile in (f, y) relative to pivot; front edge leans forward by rake + curve
  const pts = [[-h, top], [h, top], [h + rake * 0.35 + curve * 0.12, -L * 0.3], [h + rake * 0.7 + curve * 0.45, -L * 0.65], [h + rake + curve, -L], [-h + rake + curve + 0.004, -L - 0.008], [-h + rake * 0.7 + curve * 0.42, -L * 0.62], [-h + rake * 0.35 + curve * 0.1, -L * 0.3]];
  side(s, mat, pts, w, 0, 0.002);
  D(() => {
    for (let i = 0; i < (o.ribs ?? 4); i++) {
      const t = 0.18 + i * 0.2, yy = -L * t, ff = rake * t + curve * t * t;
      bx(s, mat, 0, yy, ff, w + 0.0016, 0.012, d * 0.72, { rx: Math.atan2(rake + curve * 2 * t, L) });
    }
    // base plate + top round
    bx(s, o.baseMat || 'wpn_poly', 0, -L - 0.006, rake + curve + 0.002, w + 0.004, 0.006, d + 0.006, { rx: Math.atan2(rake + curve * 2, L) });
    if (!o.noRound) { s.cyl('brass', 0, top + 0.002, -0.004, 0.0048, d * 0.7, { axis: 'z', seg: 8 }); }
  });
  b.anchor('mag', 0, -L * 0.55, (rake + curve) * 0.4, 'mag');
  return s;
}
function stockCollapsible(s, B, f0, o = {}) {
  const mat = o.mat || 'wpn_poly', L = o.len || 0.225, ty = B + 0.01;
  cz(s, 'wpn_metal', 0, ty, f0 - L + 0.03, f0, 0.0125);
  D(() => { cz(s, 'wpn_steel', 0, ty, f0 - 0.012, f0 - 0.002, 0.0165, { seg: 10 }); });
  const r = f0 - L, a = f0 - 0.06;
  side(s, mat, [[a, ty + 0.022], [r + 0.012, ty + 0.022], [r, ty + 0.014], [r, ty - 0.102], [r + 0.014, ty - 0.108], [r + 0.058, ty - 0.05], [a - 0.02, ty - 0.024], [a, ty - 0.02]], 0.036, 0, 0.004,
    [[[r + 0.022, ty - 0.03], [r + 0.022, ty - 0.078], [r + 0.052, ty - 0.036]]]);
  rb(s, 'wpn_rubber', 0, ty - 0.044, r - 0.004, 0.038, 0.128, 0.01, 0.004);
  D(() => { bx(s, 'wpn_steel', 0, ty - 0.03, a - 0.035, 0.012, 0.006, 0.03); });
}
function stockFixed(s, B, f0, o = {}) {
  const mat = o.mat || 'wpn_poly', L = o.len || 0.25, ty = B + (o.rise ?? 0.024), r = f0 - L;
  side(s, mat, [[f0, ty], [r + 0.01, ty + (o.comb ?? 0)], [r, ty - 0.01], [r, ty - 0.118], [r + 0.012, ty - 0.124], [f0 - 0.07, ty - 0.07], [f0, ty - 0.058]], o.w || 0.036, 0, 0.005);
  rb(s, 'wpn_rubber', 0, ty - 0.062, r - 0.004, (o.w || 0.036) + 0.002, 0.126, 0.01, 0.004);
  if (o.cheek) rb(s, o.cheek, 0, ty + 0.004, f0 - L * 0.45, (o.w || 0.036) + 0.004, 0.014, L * 0.45, 0.005);
}
function stockSkeleton(s, B, f0, o = {}) {
  const L = o.len || 0.22, ty = B + 0.012, r = f0 - L, mat = o.mat || 'wpn_metal';
  cz(s, mat, 0, ty, r, f0, 0.011);
  rb(s, 'wpn_rubber', 0, ty - 0.04, r - 0.004, 0.034, 0.12, 0.012, 0.004);
  rod(s, mat, f0 - 0.004, ty - 0.03, r + 0.006, ty - 0.092, 0.006);
  if (o.cheek) rb(s, o.cheek, 0, ty + 0.018, f0 - L * 0.5, 0.034, 0.02, L * 0.42, 0.006);
}
function ejectPort(b, x, y, f0, f1, h, travel, boltMat = 'wpn_steel') {
  const s = b.s, sgn = Math.sign(x) || 1;
  D(() => { rb(s, 'wpn_black', x, y, (f0 + f1) / 2, 0.003, h, f1 - f0, 0.001); });
  const p = b.part('bolt', x - sgn * 0.0005, y, (f0 + f1) / 2);
  p.box(boltMat, 0, 0, 0, 0.004, h * 0.8, (f1 - f0) * 0.9);
  D(() => { p.box('wpn_metal', sgn * 0.0006, 0, -(f1 - f0) * 0.3, 0.004, h * 0.45, 0.006); });
  b.anchor('eject', x + sgn * 0.012, y, (f0 + f1) / 2);
  b.boltTravel = travel;
}

// ------------------------------------------------------------------ weapons
const W = {};

W.ar_sentinel = (b) => {
  const s = b.s, B = 0.046, hw = 0.017;
  side(s, 'wpn_metal', [[-0.078, 0.03], [0.2, 0.03], [0.2, 0.074], [0.192, 0.082], [-0.062, 0.082], [-0.078, 0.068]], 0.034, 0, 0.003);
  side(s, 'wpn_metal', [[-0.078, 0.031], [-0.078, 0.01], [-0.052, -0.003], [0.004, -0.003], [0.022, 0.008], [0.084, 0.008], [0.088, -0.036], [0.156, -0.027], [0.16, 0.031]], 0.031, 0, 0.0025);
  pistolGrip(s, 'wpn_poly');
  triggerGroup(b, 0.036, 0.006, 0.006, 0.088, -0.038);
  magazine(b, 0.123, -0.03, { len: 0.165, curve: 0.034, rake: 0.012 });
  ejectPort(b, hw + 0.0006, 0.058, 0.07, 0.132, 0.016, 0.05);
  const ch = b.part('charge', 0, 0.079, -0.07);
  ch.box('wpn_steel', 0, 0, 0, 0.05, 0.007, 0.014); ch.box('wpn_steel', 0, 0, -0.03, 0.012, 0.006, 0.06);
  rail(s, -0.06, 0.19, 0.082);
  D(() => {
    rb(s, 'wpn_metal', hw + 0.002, 0.05, 0.05, 0.006, 0.016, 0.022, 0.002, { rz: 0.2 });       // brass deflector
    cxs(s, 'wpn_steel', hw + 0.003, 0.045, 0.026, 0.006, 0.008);                               // forward assist
    rb(s, 'wpn_steel', -hw - 0.0015, 0.014, -0.018, 0.004, 0.006, 0.022, 0.001, { rx: 0.5 });  // selector
    cxs(s, 'wpn_steel', -hw - 0.001, 0.014, -0.026, 0.005, 0.004);
    rb(s, 'wpn_steel', -hw - 0.0015, 0.03, 0.07, 0.004, 0.02, 0.012, 0.001);                   // bolt catch
    cxs(s, 'wpn_steel', hw - 0.001, 0.016, 0.085, 0.0045, 0.004);                              // mag release
    pin(s, 0.024, -0.056, 0.0155); pin(s, 0.024, 0.15, 0.0155); pin(s, 0.012, 0.03, 0.0155, 0.002); pin(s, 0.016, 0.052, 0.0155, 0.002);
    rb(s, 'wpn_metal', 0, 0.026, 0.168, 0.036, 0.012, 0.02, 0.003);                              // front lug
  });
  // free-float handguard
  across(s, 'wpn_metal', [[-0.0125, -0.028], [0.0125, -0.028], [0.021, -0.016], [0.021, 0.016], [0.013, 0.028], [-0.013, 0.028], [-0.021, 0.016], [-0.021, -0.016]], 0.2, 0.47, 0.054, 0.002);
  D(() => { cz(s, 'wpn_steel', 0, B, 0.196, 0.206, 0.023, { seg: 14 }); });
  rail(s, 0.2, 0.47, 0.082);
  slots(s, 0.215, 0.455, 0.056, -0.0212, 5, 0.009); slots(s, 0.215, 0.455, 0.056, 0.0212, 5, 0.009);
  slots(s, 0.23, 0.44, 0.068, -0.0178, 4, 0.006); slots(s, 0.23, 0.44, 0.068, 0.0178, 4, 0.006);
  slotsY(s, 0.215, 0.455, 0.0258, 0, 5, 0.008);
  cz(s, 'wpn_steel', 0, B, 0.19, 0.56, 0.0085);
  D(() => { cz(s, 'wpn_metal', 0, B, 0.4, 0.43, 0.012); cz(s, 'wpn_steel', 0, B + 0.016, 0.21, 0.41, 0.004, { seg: 6 }); });
  stockCollapsible(s, B, -0.078);
  D(() => { s.torus('wpn_steel', -0.018, 0.04, 0.082, 0.008, 0.002, { axis: 'x', seg: 10, tseg: 5 }); });
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'rifle', B, muzzleF: 0.56, railY: 0.0895, sightF: 0.07, rearF: -0.04, frontF: 0.455, frontY: 0.0895, gripF: 0.33, gripY: 0.026, handL: [0, 0.03, 0.335], laser: [0.0225, 0.062, 0.43, 1], rear: -0.31, barrelR: 0.0085 };
};

W.ar_harrier = (b) => {
  const s = b.s, B = 0.05, hw = 0.019;
  // tall stamped receiver
  side(s, 'wpn_metal', [[-0.09, 0.0], [0.004, -0.003], [0.02, 0.006], [0.09, 0.006], [0.094, -0.03], [0.168, -0.022], [0.172, 0.01], [0.225, 0.014], [0.225, 0.076], [-0.075, 0.076], [-0.09, 0.062]], 0.038, 0, 0.0035);
  rb(s, 'wpn_steel', 0, 0.08, 0.07, 0.03, 0.012, 0.28, 0.005);                                   // dust cover
  D(() => {
    for (const sx of [-1, 1]) { rb(s, 'wpn_metal', sx * (hw + 0.0008), 0.03, 0.06, 0.003, 0.006, 0.2, 0.001); rb(s, 'wpn_metal', sx * (hw + 0.0008), 0.018, 0.04, 0.003, 0.004, 0.11, 0.001); }
    pin(s, 0.036, -0.05, 0.019, 0.004); pin(s, 0.036, 0.2, 0.019, 0.004); pin(s, 0.016, 0.06, 0.019, 0.0025);
    rb(s, 'wpn_steel', -hw - 0.002, 0.016, -0.012, 0.004, 0.007, 0.03, 0.001, { rx: -0.35 });   // big selector
    rb(s, 'wpn_steel', 0, -0.006, 0.086, 0.01, 0.022, 0.006, 0.001);                             // paddle mag release
  });
  pistolGrip(s, 'wpn_tan', 0.004, 0.03, 0.03, 0.112);
  triggerGroup(b, 0.04, 0.008, 0.006, 0.094, -0.04);
  magazine(b, 0.131, -0.024, { len: 0.175, depth: 0.066, w: 0.028, curve: 0.014, rake: 0.01, mat: 'wpn_steel', baseMat: 'wpn_steel', ribs: 5 });
  // right-side charging handle rides with the bolt
  D(() => { rb(s, 'wpn_black', hw + 0.0006, 0.058, 0.105, 0.003, 0.018, 0.085, 0.001); });
  const bolt = b.part('bolt', hw, 0.058, 0.105);
  bolt.box('wpn_steel', 0, 0, 0, 0.004, 0.0145, 0.078);
  bolt.cyl('wpn_steel', 0.012, 0.004, -0.03, 0.005, 0.022, { axis: 'x', seg: 8 });
  bolt.sphere('wpn_poly', 0.024, 0.004, -0.03, 0.0075, { seg: 8, rings: 6 });
  b.anchor('eject', hw + 0.014, 0.06, 0.1); b.boltTravel = 0.06;
  b.anchor('charge', hw + 0.024, 0.062, 0.135);
  rail(s, -0.03, 0.15, 0.0855);
  // two-piece ventilated handguard
  across(s, 'wpn_tan', [[-0.016, -0.03], [0.016, -0.03], [0.0235, -0.018], [0.0235, 0.012], [0.018, 0.026], [-0.018, 0.026], [-0.0235, 0.012], [-0.0235, -0.018]], 0.228, 0.43, B, 0.003);
  slots(s, 0.245, 0.415, B + 0.004, -0.0238, 6, 0.012, 'wpn_black'); slots(s, 0.245, 0.415, B + 0.004, 0.0238, 6, 0.012, 'wpn_black');
  D(() => { rb(s, 'wpn_steel', 0, B, 0.433, 0.05, 0.062, 0.008, 0.003); rb(s, 'wpn_steel', 0, B, 0.228, 0.05, 0.064, 0.006, 0.003); });
  cz(s, 'wpn_steel', 0, B, 0.2, 0.62, 0.0095);
  cz(s, 'wpn_steel', 0, B + 0.03, 0.225, 0.5, 0.0062, { seg: 8 });                               // gas tube
  // gas block + front sight tower base
  rb(s, 'wpn_metal', 0, B + 0.016, 0.505, 0.026, 0.056, 0.03, 0.004);
  D(() => { cz(s, 'wpn_steel', 0, B, 0.56, 0.575, 0.012); s.torus('wpn_steel', 0.016, B - 0.02, -0.5, 0.007, 0.002, { axis: 'x', seg: 8, tseg: 4 }); });
  stockFixed(s, B, -0.088, { mat: 'wpn_tan', len: 0.255, rise: 0.022, comb: 0.006, w: 0.038, cheek: 'wpn_rubber' });
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'rifle', B, muzzleF: 0.62, railY: 0.093, sightF: 0.06, rearF: -0.015, frontF: 0.505, frontY: B + 0.044, gripF: 0.33, gripY: B - 0.03, handL: [0, B - 0.022, 0.33], laser: [0.025, B + 0.006, 0.41, 1], rear: -0.35, barrelR: 0.0095 };
};

W.ar_lynx = (b) => {
  const s = b.s, B = 0.05, hw = 0.02;
  // one-piece polymer bullpup shell
  side(s, 'wpn_green', [[-0.375, -0.045], [-0.375, 0.088], [0.235, 0.088], [0.272, 0.066], [0.272, 0.024], [0.21, 0.008], [0.195, -0.012], [0.1, -0.012], [0.085, 0.004], [0.0, 0.004], [-0.06, 0.004], [-0.075, -0.02], [-0.105, -0.034], [-0.2, -0.04], [-0.27, -0.058]], 0.04, 0, 0.005);
  // integrated full-hand trigger guard
  side(s, 'wpn_green', [[0.006, -0.002], [0.1, -0.012], [0.086, -0.075], [0.004, -0.104], [-0.014, -0.1], [0.07, -0.066], [0.082, -0.02], [0.004, -0.014]], 0.02, 0, 0.004);
  pistolGrip(s, 'wpn_poly', 0.004, 0.028, 0.022, 0.106);
  const t = b.part('trigger', 0, 0.002, 0.034); t.box('wpn_steel', 0, -0.014, 0.002, 0.0055, 0.026, 0.0055, { rx: -0.2 });
  magazine(b, -0.158, -0.034, { len: 0.16, curve: 0.03, rake: 0.01, mat: 'wpn_poly_grey' });
  rb(s, 'wpn_rubber', 0, 0.02, -0.38, 0.042, 0.14, 0.012, 0.005);                                    // butt pad
  rb(s, 'wpn_rubber', 0, 0.092, -0.25, 0.034, 0.008, 0.11, 0.003);                                   // cheek pad
  ejectPort(b, hw + 0.0006, 0.058, -0.215, -0.15, 0.016, 0.045);
  const ch = b.part('charge', -hw - 0.004, 0.066, 0.12);
  ch.box('wpn_steel', 0, 0, 0, 0.012, 0.01, 0.02); ch.cyl('wpn_steel', -0.008, 0, 0, 0.005, 0.014, { axis: 'x', seg: 8 });
  D(() => {
    rb(s, 'wpn_black', -hw - 0.0005, 0.066, 0.08, 0.002, 0.007, 0.12, 0.001);                 // charging slot
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) rb(s, 'wpn_black', sx * (hw + 0.0003), 0.038, 0.13 + i * 0.03, 0.002, 0.014, 0.012, 0.001, { rx: 0.5 });
    for (const sx of [-1, 1]) { rb(s, 'wpn_poly', sx * (hw + 0.0006), 0.03, -0.3, 0.003, 0.05, 0.1, 0.001); pin(s, 0.03, -0.1, 0.02, 0.004); pin(s, 0.06, 0.22, 0.02, 0.004); }
    rb(s, 'wpn_steel', hw + 0.001, 0.016, -0.11, 0.004, 0.01, 0.02, 0.001);                      // mag release
    rb(s, 'wpn_steel', -hw - 0.001, 0.02, 0.02, 0.004, 0.007, 0.02, 0.001, { rx: 0.4 });         // selector
  });
  // raised full-length rail on risers
  rb(s, 'wpn_metal', 0, 0.094, 0.0, 0.022, 0.012, 0.46, 0.002);
  rail(s, -0.2, 0.225, 0.098);
  cz(s, 'wpn_steel', 0, B, 0.26, 0.43, 0.009);
  D(() => { cz(s, 'wpn_metal', 0, B, 0.268, 0.3, 0.014); });
  rb(s, 'wpn_poly', 0, -0.02, 0.185, 0.03, 0.03, 0.03, 0.006);                                    // hand stop
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'rifle', B, muzzleF: 0.43, railY: 0.1055, sightF: -0.03, rearF: -0.17, frontF: 0.2, frontY: 0.1055, gripF: 0.14, gripY: -0.012, handL: [0, 0.0, 0.145], laser: [0.0215, 0.062, 0.235, 1], rear: -0.386, barrelR: 0.009, bullpup: true };
};

W.smg_wasp = (b) => {
  const s = b.s, B = 0.04, hw = 0.018;
  side(s, 'wpn_poly', [[-0.095, 0.012], [-0.06, 0.0], [0.03, 0.0], [0.05, 0.01], [0.168, 0.014], [0.168, 0.062], [0.158, 0.07], [-0.085, 0.07], [-0.095, 0.06]], 0.036, 0, 0.004);
  rb(s, 'wpn_metal', 0, 0.047, 0.04, 0.038, 0.032, 0.2, 0.004);                                   // steel upper sleeve
  // magazine-in-grip: thick straight grip
  side(s, 'wpn_poly', [[0.026, 0.002], [0.022, -0.06], [0.018, -0.118], [-0.036, -0.118], [-0.04, -0.06], [-0.044, 0.002]], 0.031, 0, 0.006);
  D(() => { for (let i = 0; i < 6; i++) bx(s, 'wpn_rubber', 0, -0.03 - i * 0.014, -0.01, 0.0322, 0.006, 0.05); });
  triggerGroup(b, 0.052, 0.008, 0.026, 0.1, -0.04, 'wpn_poly');
  const m = b.part('mag', 0, -0.06, -0.009);
  m.box('wpn_steel', 0, -0.045, 0, 0.021, 0.27, 0.036);
  D(() => { for (let i = 0; i < 4; i++) m.box('wpn_steel', 0, -0.09 - i * 0.022, 0, 0.0225, 0.008, 0.028); m.cyl('brass', 0, 0.092, 0.004, 0.0046, 0.022, { axis: 'z', seg: 8 }); });
  m.box('wpn_poly', 0, -0.184, -0.002, 0.026, 0.01, 0.044);
  b.anchor('mag', 0, -0.1, 0, 'mag');
  ejectPort(b, hw + 0.0012, 0.052, 0.03, 0.08, 0.014, 0.04);
  const ch = b.part('charge', 0, 0.05, -0.095);
  ch.box('wpn_steel', 0, 0, 0.004, 0.046, 0.012, 0.01); ch.box('wpn_steel', 0, 0, -0.02, 0.01, 0.008, 0.05);
  rail(s, -0.075, 0.155, 0.07);
  // perforated barrel shroud + folded front grip
  pipez(s, 'wpn_metal', 0, B, 0.168, 0.24, 0.0165, 0.011);
  D(() => { for (let i = 0; i < 3; i++) for (const a of [0, 1, 2, 3]) s.cyl('wpn_black', Math.cos(a * PI / 2 + PI / 4) * 0.0155, B + Math.sin(a * PI / 2 + PI / 4) * 0.0155, -(0.185 + i * 0.02), 0.0035, 0.004, { axis: 'x', seg: 6, rz: a * PI / 2 + PI / 4 }); });
  cz(s, 'wpn_steel', 0, B, 0.16, 0.262, 0.0072);
  rb(s, 'wpn_poly', 0, 0.004, 0.125, 0.026, 0.02, 0.07, 0.006);
  rail(s, 0.1, 0.16, 0.007, 0, PI);
  // telescoping wire stock
  for (const sx of [-1, 1]) cz(s, 'wpn_steel', sx * 0.0155, 0.05, -0.3, -0.06, 0.0036, { seg: 6 });
  rb(s, 'wpn_metal', 0, 0.02, -0.305, 0.04, 0.1, 0.012, 0.004); rb(s, 'wpn_rubber', 0, 0.02, -0.312, 0.042, 0.104, 0.006, 0.003);
  D(() => { pin(s, 0.03, -0.07, 0.018, 0.003); pin(s, 0.024, 0.13, 0.018, 0.003); rb(s, 'wpn_steel', -hw - 0.001, 0.018, 0.012, 0.004, 0.007, 0.018, 0.001, { rx: 0.4 }); });
  b.anchor('handR', 0, -0.004, -0.044);
  return { cls: 'smg', B, muzzleF: 0.262, railY: 0.0775, sightF: 0.04, rearF: -0.055, frontF: 0.14, frontY: 0.0775, gripF: 0.13, gripY: -0.0005, handL: [0, 0.0, 0.125], laser: [0.02, 0.045, 0.15, 1], rear: -0.315, barrelR: 0.0072, magInGrip: true };
};

W.smg_thumper = (b) => {
  const s = b.s, B = 0.045, hw = 0.021;
  side(s, 'wpn_metal', [[-0.1, 0.03], [0.245, 0.03], [0.245, 0.078], [0.235, 0.086], [-0.09, 0.086], [-0.1, 0.076]], 0.042, 0, 0.004);
  side(s, 'wpn_poly_grey', [[-0.1, 0.032], [-0.1, 0.012], [-0.055, -0.003], [0.004, -0.003], [0.02, 0.006], [0.062, 0.006], [0.064, -0.05], [0.128, -0.05], [0.132, 0.004], [0.245, 0.012], [0.245, 0.032]], 0.04, 0, 0.004);
  pistolGrip(s, 'wpn_poly_grey', 0.004, 0.03, 0.016, 0.106);
  triggerGroup(b, 0.036, 0.006, 0.006, 0.066, -0.04, 'wpn_poly_grey');
  const m = b.part('mag', 0, -0.045, 0.097);
  m.box('wpn_steel', 0, -0.07, 0, 0.03, 0.24, 0.046, { rx: 0.05 });
  D(() => { for (let i = 0; i < 5; i++) m.box('wpn_steel', 0, -0.03 - i * 0.03, 0.0015 * i + 0.001, 0.0316, 0.01, 0.034, { rx: 0.05 }); m.cyl('brass', 0, 0.052, 0.006, 0.0056, 0.026, { axis: 'z', seg: 8 }); });
  m.box('wpn_poly', 0, -0.194, 0.0105, 0.035, 0.012, 0.054, { rx: 0.05 });
  b.anchor('mag', 0, -0.125, 0.003, 'mag');
  ejectPort(b, hw + 0.0006, 0.058, 0.07, 0.125, 0.018, 0.045);
  const ch = b.part('charge', -hw - 0.003, 0.064, 0.165);
  ch.cyl('wpn_steel', -0.006, 0, 0, 0.0055, 0.018, { axis: 'x', seg: 8 }); ch.sphere('wpn_poly', -0.016, 0, 0, 0.008, { seg: 8, rings: 6 });
  D(() => { rb(s, 'wpn_black', -hw - 0.0006, 0.064, 0.13, 0.002, 0.007, 0.11, 0.001); for (const sx of [-1, 1]) { rb(s, 'wpn_metal', sx * (hw + 0.0006), 0.046, 0.0, 0.003, 0.006, 0.16, 0.001); } pin(s, 0.024, -0.07, 0.02, 0.0035); pin(s, 0.022, 0.2, 0.02, 0.0035); rb(s, 'wpn_steel', -hw - 0.001, 0.016, -0.014, 0.004, 0.007, 0.022, 0.001, { rx: 0.5 }); });
  rail(s, -0.085, 0.235, 0.086);
  pipez(s, 'wpn_metal', 0, B, 0.245, 0.355, 0.0205, 0.013);
  D(() => { for (let i = 0; i < 4; i++) for (let a = 0; a < 6; a++) { const an = a * PI / 3 + (i & 1) * PI / 6; s.cyl('wpn_black', Math.cos(an) * 0.0195, B + Math.sin(an) * 0.0195, -(0.266 + i * 0.024), 0.0042, 0.004, { axis: 'x', seg: 6, rz: an }); } });
  cz(s, 'wpn_steel', 0, B, 0.24, 0.38, 0.0098);
  rb(s, 'wpn_poly_grey', 0, 0.002, 0.2, 0.034, 0.02, 0.07, 0.006);
  rail(s, 0.17, 0.235, 0.0115, 0, PI);
  // folding skeleton stock
  cz(s, 'wpn_steel', 0.012, 0.07, -0.31, -0.1, 0.0055, { seg: 8 });
  rod(s, 'wpn_steel', -0.1, 0.012, -0.31, -0.02, 0.005, 0.012);
  rb(s, 'wpn_metal', 0.012, 0.03, -0.315, 0.03, 0.115, 0.012, 0.004); rb(s, 'wpn_rubber', 0.012, 0.03, -0.322, 0.032, 0.118, 0.006, 0.003);
  D(() => { cy(s, 'wpn_steel', 0.012, 0.055, -0.1, 0.009, 0.05); });
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'smg', B, muzzleF: 0.38, railY: 0.0935, sightF: 0.06, rearF: -0.065, frontF: 0.215, frontY: 0.0935, gripF: 0.2, gripY: 0.004, handL: [0, 0.0, 0.2], laser: [0.0235, 0.058, 0.225, 1], rear: -0.325, barrelR: 0.0098 };
};

W.sg_breacher = (b) => {
  const s = b.s, B = 0.06, T = 0.03, hw = 0.02;
  side(s, 'wpn_metal', [[-0.085, 0.01], [-0.05, -0.003], [0.004, -0.003], [0.03, 0.008], [0.165, 0.012], [0.165, 0.08], [0.0, 0.08], [-0.06, 0.072], [-0.085, 0.05]], 0.04, 0, 0.005);
  pistolGrip(s, 'wpn_poly', 0.004, 0.029, 0.03, 0.11);
  triggerGroup(b, 0.04, 0.008, 0.006, 0.09, -0.036);
  stockFixed(s, B - 0.03, -0.083, { mat: 'wpn_poly', len: 0.27, rise: 0.036, w: 0.036 });
  cz(s, 'wpn_steel', 0, B, 0.16, 0.62, 0.0118);
  cz(s, 'wpn_steel', 0, T, 0.16, 0.565, 0.0125);
  D(() => { cz(s, 'wpn_metal', 0, T, 0.565, 0.58, 0.014, { seg: 10 }); rb(s, 'wpn_metal', 0, (B + T) / 2, 0.52, 0.03, 0.058, 0.014, 0.004); rb(s, 'wpn_black', 0, 0.0115, 0.085, 0.022, 0.002, 0.085, 0.001); });
  // pump forend
  const p = b.part('pump', 0, T, 0.33);
  if (LOD) p.cyl('wpn_poly', 0, 0, 0, 0.022, 0.17, { axis: 'z', seg: 6 });
  else {
    p.pipe('wpn_poly', 0, 0, 0, 0.023, 0.0128, 0.17, { axis: 'z', seg: 12 });
    for (let i = 0; i < 7; i++) p.torus('wpn_poly', 0, 0, -0.066 + i * 0.022, 0.0228, 0.0028, { seg: 12, tseg: 5 });
    for (const sx of [-1, 1]) p.box('wpn_steel', sx * 0.013, 0.004, 0.115, 0.003, 0.008, 0.07);
  }
  b.anchor('handL', 0, -0.022, 0.0, 'pump');
  ejectPort(b, hw + 0.0006, 0.058, 0.05, 0.12, 0.018, 0.055);
  // side saddle with spare shells on the left
  D(() => {
    rb(s, 'wpn_poly', -hw - 0.004, 0.05, 0.075, 0.008, 0.03, 0.1, 0.002);
    for (let i = 0; i < 4; i++) { cy(s, 'plastic_red', -hw - 0.012, 0.052, 0.04 + i * 0.023, 0.0098, 0.046, { seg: 8 }); cy(s, 'brass', -hw - 0.012, 0.027, 0.04 + i * 0.023, 0.0102, 0.012, { seg: 8 }); }
    pin(s, 0.03, 0.03, 0.02, 0.003); pin(s, 0.03, 0.13, 0.02, 0.003);
    rb(s, 'wpn_steel', hw + 0.001, 0.02, 0.06, 0.004, 0.008, 0.014, 0.001);
  });
  rail(s, 0.0, 0.15, 0.08);
  b.anchor('handR', 0, -0.004, -0.05);
  b.anchor('port', 0, 0.0, 0.085);
  return { cls: 'shotgun', B, muzzleF: 0.62, railY: 0.0875, sightF: 0.075, rearF: 0.02, frontF: 0.605, frontY: B + 0.0118, gripF: 0.33, gripY: T - 0.023, handL: null, laser: [0.0, T - 0.0, 0.6, 0], rear: -0.36, barrelR: 0.0118, pump: true, noGrip: false };
};

W.sg_riot = (b) => {
  const s = b.s, B = 0.05, hw = 0.02;
  side(s, 'wpn_metal', [[-0.08, 0.03], [0.21, 0.03], [0.21, 0.078], [0.2, 0.086], [-0.064, 0.086], [-0.08, 0.07]], 0.04, 0, 0.0035);
  side(s, 'wpn_poly', [[-0.08, 0.031], [-0.08, 0.01], [-0.052, -0.003], [0.004, -0.003], [0.022, 0.008], [0.08, 0.008], [0.082, -0.03], [0.172, -0.03], [0.176, 0.031]], 0.038, 0, 0.003);
  pistolGrip(s, 'wpn_poly', 0.004, 0.029);
  triggerGroup(b, 0.036, 0.006, 0.006, 0.084, -0.038, 'wpn_poly');
  const m = b.part('mag', 0, -0.026, 0.127);
  m.box('wpn_poly', 0, -0.06, 0, 0.036, 0.19, 0.074, { rx: 0.06 });
  D(() => { for (let i = 0; i < 3; i++) m.box('wpn_poly', 0, -0.045 - i * 0.04, 0.003 + 0.0024 * i, 0.0375, 0.014, 0.06, { rx: 0.06 }); m.cyl('plastic_red', 0, 0.04, 0.0, 0.0098, 0.05, { axis: 'z', seg: 8 }); });
  m.box('wpn_poly', 0, -0.158, 0.0095, 0.04, 0.01, 0.08, { rx: 0.06 });
  b.anchor('mag', 0, -0.11, 0.003, 'mag');
  D(() => { rb(s, 'wpn_black', hw + 0.0006, 0.06, 0.11, 0.003, 0.02, 0.085, 0.001); });
  const bolt = b.part('bolt', hw, 0.06, 0.11);
  bolt.box('wpn_steel', 0, 0, 0, 0.004, 0.016, 0.078);
  bolt.cyl('wpn_steel', 0.011, 0, -0.03, 0.0055, 0.02, { axis: 'x', seg: 8 });
  b.anchor('eject', hw + 0.014, 0.062, 0.1); b.boltTravel = 0.065; b.anchor('charge', hw + 0.02, 0.06, 0.14);
  rail(s, -0.06, 0.2, 0.086);
  // lower polymer handguard + perforated steel heat shield
  across(s, 'wpn_poly', [[-0.017, -0.034], [0.017, -0.034], [0.025, -0.02], [0.025, 0.004], [-0.025, 0.004]], 0.21, 0.4, B, 0.003);
  across(s, 'wpn_metal', [[0.0255, 0.003], [0.022, 0.022], [0.012, 0.031], [-0.012, 0.031], [-0.022, 0.022], [-0.0255, 0.003], [-0.0225, 0.003], [-0.019, 0.02], [-0.0105, 0.028], [0.0105, 0.028], [0.019, 0.02], [0.0225, 0.003]], 0.21, 0.44, B, 0.001);
  D(() => { for (let i = 0; i < 7; i++) { rb(s, 'wpn_black', 0, B + 0.0315, 0.232 + i * 0.03, 0.01, 0.002, 0.016, 0.0008); for (const sx of [-1, 1]) rb(s, 'wpn_black', sx * 0.0208, B + 0.021, 0.232 + i * 0.03, 0.002, 0.007, 0.016, 0.0008, { rz: sx * 0.65 }); } });
  cz(s, 'wpn_steel', 0, B, 0.2, 0.52, 0.0122);
  D(() => { cz(s, 'wpn_metal', 0, B, 0.455, 0.48, 0.0155); pin(s, 0.024, -0.056, 0.019); pin(s, 0.024, 0.165, 0.019); rb(s, 'wpn_steel', -hw - 0.001, 0.014, -0.018, 0.004, 0.006, 0.022, 0.001, { rx: 0.5 }); });
  stockSkeleton(s, B, -0.08, { len: 0.24, cheek: 'wpn_poly' });
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'shotgun', B, muzzleF: 0.52, railY: 0.0935, sightF: 0.07, rearF: -0.04, frontF: 0.19, frontY: 0.0935, gripF: 0.31, gripY: B - 0.034, handL: [0, B - 0.03, 0.31], laser: [0.0265, B - 0.008, 0.38, 1], rear: -0.33, barrelR: 0.0122 };
};

W.dmr_longbow = (b) => {
  const s = b.s, B = 0.048, hw = 0.018;
  side(s, 'wpn_fde', [[-0.082, 0.03], [0.23, 0.03], [0.23, 0.076], [0.222, 0.084], [-0.066, 0.084], [-0.082, 0.07]], 0.036, 0, 0.003);
  side(s, 'wpn_fde', [[-0.082, 0.031], [-0.082, 0.01], [-0.052, -0.003], [0.004, -0.003], [0.022, 0.008], [0.092, 0.008], [0.096, -0.03], [0.176, -0.024], [0.18, 0.031]], 0.033, 0, 0.0025);
  pistolGrip(s, 'wpn_poly', 0.004, 0.028, 0.014, 0.112);
  triggerGroup(b, 0.036, 0.006, 0.006, 0.096, -0.038);
  magazine(b, 0.137, -0.026, { len: 0.105, depth: 0.066, w: 0.026, curve: 0.006, rake: 0.008, mat: 'wpn_poly', ribs: 3 });
  ejectPort(b, hw + 0.0006, 0.06, 0.07, 0.15, 0.018, 0.06);
  const ch = b.part('charge', 0, 0.081, -0.074);
  ch.box('wpn_steel', 0, 0, 0, 0.054, 0.007, 0.014); ch.box('wpn_steel', 0, 0, -0.03, 0.012, 0.006, 0.06);
  rail(s, -0.062, 0.22, 0.084);
  // long slim round handguard
  pipez(s, 'wpn_fde', 0, B, 0.23, 0.6, 0.0225, 0.0165, 14);
  rb(s, 'wpn_fde', 0, B + 0.027, 0.415, 0.022, 0.014, 0.37, 0.002);
  rail(s, 0.23, 0.6, 0.084);
  D(() => {
    for (let i = 0; i < 6; i++) for (const a of [0, PI, PI * 0.25, PI * 0.75, PI * 1.5]) { if (a === PI * 1.5 && i > 4) continue; s.box('wpn_black', Math.cos(a) * 0.0222, B + Math.sin(a) * 0.0222, -(0.265 + i * 0.058), 0.002, 0.008, 0.038, { rz: a }); }
    cz(s, 'wpn_steel', 0, B, 0.225, 0.236, 0.0245, { seg: 14 });
    pin(s, 0.024, -0.058, 0.0165); pin(s, 0.024, 0.168, 0.0165);
    rb(s, 'wpn_steel', -hw - 0.0015, 0.014, -0.018, 0.004, 0.006, 0.024, 0.001, { rx: 0.5 });
    rb(s, 'wpn_steel', -hw - 0.0015, 0.03, 0.075, 0.004, 0.02, 0.012, 0.001);
    // folded bipod legs
    for (const sx of [-1, 1]) { cz(s, 'wpn_metal', sx * 0.012, B - 0.03, 0.4, 0.58, 0.0045, { seg: 6 }); rb(s, 'wpn_rubber', sx * 0.012, B - 0.03, 0.395, 0.012, 0.012, 0.02, 0.003); }
    rb(s, 'wpn_metal', 0, B - 0.026, 0.575, 0.036, 0.012, 0.02, 0.003);
  });
  // heavy fluted barrel
  cz(s, 'wpn_steel', 0, B, 0.2, 0.72, 0.0105, { seg: 12 });
  D(() => { for (let a = 0; a < 6; a++) s.box('wpn_black', Math.cos(a * PI / 3 + 0.3) * 0.0102, B + Math.sin(a * PI / 3 + 0.3) * 0.0102, -0.655, 0.002, 0.0045, 0.09, { rz: a * PI / 3 + 0.3 }); });
  // precision stock
  cz(s, 'wpn_metal', 0, B + 0.01, -0.3, -0.082, 0.0125);
  side(s, 'wpn_fde', [[-0.15, B + 0.03], [-0.31, B + 0.03], [-0.318, B + 0.02], [-0.318, B - 0.1], [-0.3, B - 0.106], [-0.285, B - 0.06], [-0.23, B - 0.02], [-0.15, B - 0.008]], 0.036, 0, 0.004, [[[-0.24, B + 0.0], [-0.295, B + 0.0], [-0.295, B - 0.05]]]);
  rb(s, 'wpn_rubber', 0, B + 0.04, -0.215, 0.034, 0.018, 0.1, 0.006);                               // adjustable cheek riser
  D(() => { for (const f of [-0.185, -0.245]) cy(s, 'wpn_steel', 0, B + 0.03, f, 0.004, 0.02); });
  rb(s, 'wpn_rubber', 0, B - 0.038, -0.324, 0.038, 0.14, 0.012, 0.004);
  D(() => { cy(s, 'wpn_steel', 0, B - 0.1, -0.3, 0.006, 0.03); });
  b.anchor('handR', 0, -0.004, -0.05);
  return { cls: 'rifle', B, muzzleF: 0.72, railY: 0.0915, sightF: 0.075, rearF: -0.04, frontF: 0.585, frontY: 0.0915, gripF: 0.33, gripY: B - 0.0225, handL: [0, B - 0.02, 0.335], laser: [0.024, B + 0.008, 0.55, 1], rear: -0.33, barrelR: 0.0105 };
};

// ---- pistols: origin at the web of the hand (top of the backstrap)
function pistolFrame(b, o) {
  const s = b.s, mat = o.frame || 'wpn_poly', w = 0.029;
  // grip + frame
  side(s, mat, [[0.002, 0.006], [0.05, 0.002], [0.04, -0.05], [0.026, -0.106], [-0.03, -0.1], [-0.018, -0.045], [-0.012, -0.012], [-0.022, 0.004]], w, 0, 0.006);
  side(s, mat, [[-0.02, 0.0], [o.len, 0.0], [o.len, 0.015], [-0.02, 0.015]], 0.027, 0, 0.002);
  D(() => {
    for (let i = 0; i < 5; i++) bx(s, 'wpn_rubber', 0, -0.03 - i * 0.014, 0.012 - i * 0.0036, w + 0.001, 0.007, 0.04);
    rb(s, 'wpn_steel', -0.0145, 0.01, 0.045, 0.003, 0.005, 0.028, 0.001);                        // slide stop
    cxs(s, 'wpn_steel', -0.0145, -0.006, 0.048, 0.0038, 0.004);                                  // mag release
    rail(s, o.len - 0.045, o.len - 0.004, -0.001, 0, PI, mat);
  });
  // trigger guard
  bx(s, mat, 0, -0.033, 0.078, 0.012, 0.004, 0.052); bx(s, mat, 0, -0.016, 0.105, 0.012, 0.036, 0.004);
  const t = b.part('trigger', 0, -0.002, 0.07);
  t.box('wpn_steel', 0, -0.012, 0.001, 0.0055, 0.022, 0.0055, { rx: -0.2 });
}
function pistolSlide(b, o) {
  const len = o.len, r = -0.032, sl = b.part('slide', 0, 0.015, 0), mat = o.slide || 'wpn_metal', w = 0.0265, h = 0.028;
  side(sl, mat, [[r, 0], [len, 0], [len, h - 0.006], [len - 0.006, h], [r + 0.004, h], [r, h - 0.005]], w, 0, 0.003);
  D(() => {
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) bx(sl, 'wpn_black', sx * (w / 2), h * 0.5, r + 0.008 + i * 0.006, 0.0012, h * 0.7, 0.0024);
    rb(sl, 'wpn_black', 0.006, h - 0.0004, 0.055, 0.016, 0.002, 0.034, 0.001); rb(sl, 'wpn_black', w / 2 - 0.0004, h - 0.008, 0.055, 0.002, 0.012, 0.034, 0.001);  // ejection port
    rb(sl, 'wpn_steel', 0.003, h - 0.004, 0.055, 0.012, 0.004, 0.03, 0.001);                      // barrel hood
    if (o.cuts) for (let i = 0; i < o.cuts; i++) for (const sx of [-1, 1]) rb(sl, 'wpn_black', sx * (w / 2), h * 0.55, len - 0.022 - i * 0.02, 0.0014, 0.012, 0.012, 0.0008, { rx: 0.5 });
    if (o.ports) for (let i = 0; i < o.ports; i++) rb(sl, 'wpn_black', 0, h, len - 0.012 - i * 0.012, 0.01, 0.002, 0.006, 0.0008);
  });
  cz(b.s, 'wpn_steel', 0, 0.03, 0.02, len + 0.004, 0.0062, { seg: 10 });
  D(() => { cz(b.s, 'wpn_black', 0, 0.03, len + 0.0035, len + 0.0045, 0.0042, { seg: 8 }); cz(b.s, 'wpn_steel', 0, 0.02, len - 0.03, len + 0.002, 0.0035, { seg: 6 }); });
  b.anchor('eject', 0.022, 0.045, 0.055); b.boltTravel = 0.034;
  return sl;
}
function pistolMag(b, o = {}) {
  const m = b.part('mag', 0, -0.05, 0.012);
  const L = 0.118 + (o.ext || 0);
  m.box(o.ext ? 'wpn_steel' : 'wpn_steel', 0, 0.045 - L / 2 + 0.01, 0.006, 0.02, L, 0.03, { rx: -0.2 });
  m.box('wpn_poly', 0, 0.045 - L + 0.004, 0.006 - (L - 0.06) * 0.2 * 0 - 0.0115 - (o.ext || 0) * 0.2, 0.027, 0.01, 0.04, { rx: -0.2 });
  D(() => { if (o.ext) for (let i = 0; i < 3; i++) m.box('wpn_steel', 0, -0.03 - i * 0.018, -0.008 - i * 0.0036, 0.0212, 0.006, 0.026, { rx: -0.2 }); });
  b.anchor('mag', 0, -0.045 - (o.ext || 0), 0.006, 'mag');
}

W.p_guardian = (b) => {
  pistolFrame(b, { len: 0.148, frame: 'wpn_poly' });
  pistolSlide(b, { len: 0.152, slide: 'wpn_metal' });
  pistolMag(b);
  b.anchor('handR', 0, 0.0, 0.0);
  return { cls: 'pistol', B: 0.03, muzzleF: 0.158, railY: 0.043, sightF: 0.0, rearF: -0.022, frontF: 0.142, frontY: 0.043, sightParent: 'slide', handL: [-0.004, -0.05, 0.02], laser: [0, -0.018, 0.128, 0], rear: -0.034, barrelR: 0.0062, pistol: true };
};

W.p_stinger = (b) => {
  const s = b.s;
  pistolFrame(b, { len: 0.168, frame: 'wpn_tan' });
  pistolSlide(b, { len: 0.172, slide: 'wpn_metal', cuts: 3, ports: 3 });
  pistolMag(b, { ext: 0.06 });
  D(() => { rb(b.parts.slide.sh, 'wpn_steel', -0.0142, 0.016, -0.014, 0.004, 0.006, 0.016, 0.001, { rx: 0.6 }); });     // fire selector
  rb(s, 'wpn_tan', 0, -0.016, 0.142, 0.022, 0.03, 0.03, 0.006, { rx: 0.25 });                    // frame hand stop
  b.anchor('handR', 0, 0.0, 0.0);
  return { cls: 'pistol', B: 0.03, muzzleF: 0.178, railY: 0.043, sightF: 0.0, rearF: -0.022, frontF: 0.162, frontY: 0.043, sightParent: 'slide', handL: [-0.004, -0.05, 0.02], laser: [0, -0.03, 0.166, 0], rear: -0.034, barrelR: 0.0062, pistol: true };
};

W.p_marshal = (b) => {
  const s = b.s, B = 0.04, CY = 0.0245, CR = 0.0215;
  // frame with top strap and cylinder window
  side(s, 'wpn_steel', [[-0.03, 0.006], [0.01, -0.004], [0.062, -0.004], [0.075, 0.012], [0.075, 0.058], [-0.012, 0.058], [-0.03, 0.04]], 0.018, 0, 0.004,
    [[[0.009, 0.0045], [0.059, 0.0045], [0.059, 0.0475], [0.009, 0.0475]]]);
  side(s, 'wpn_steel', [[-0.03, 0.006], [-0.012, 0.03], [0.008, 0.03], [0.008, -0.004]], 0.02, 0, 0.003);
  // wood grip
  side(s, 'wood_walnut', [[0.006, 0.0], [0.022, -0.022], [0.014, -0.064], [0.006, -0.11], [-0.044, -0.116], [-0.034, -0.052], [-0.026, -0.012], [-0.03, 0.006]], 0.032, 0, 0.009);
  D(() => { cxs(s, 'brass', 0, -0.05, -0.012, 0.005, 0.0335, { seg: 8 }); });
  // barrel with rib and full underlug
  cz(s, 'wpn_steel', 0, B, 0.07, 0.205, 0.0095);
  rb(s, 'wpn_steel', 0, B + 0.012, 0.137, 0.01, 0.01, 0.132, 0.002);
  rb(s, 'wpn_steel', 0, B - 0.017, 0.135, 0.016, 0.02, 0.13, 0.006);
  D(() => { for (let i = 0; i < 5; i++) rb(s, 'wpn_black', 0, B + 0.0172, 0.09 + i * 0.022, 0.006, 0.001, 0.012, 0.0004); cz(s, 'wpn_black', 0, B, 0.2045, 0.2055, 0.0058, { seg: 8 }); });
  // trigger guard
  bx(s, 'wpn_steel', 0, -0.036, 0.04, 0.012, 0.004, 0.05); bx(s, 'wpn_steel', 0, -0.02, 0.064, 0.012, 0.034, 0.004);
  const t = b.part('trigger', 0, -0.004, 0.036); t.box('wpn_steel', 0, -0.012, 0.001, 0.006, 0.022, 0.006, { rx: -0.25 });
  const hm = b.part('hammer', 0, 0.034, -0.014);
  hm.box('wpn_steel', 0, 0.012, 0.006, 0.008, 0.026, 0.008, { rx: -0.5 }); hm.box('wpn_steel', 0, 0.026, 0.016, 0.011, 0.005, 0.012, { rx: -0.3 });
  // crane (swing-out pivot) + cylinder
  b.part('crane', -0.004, 0.0015, 0.034);
  const c = b.part('cylinder', 0.004, CY - 0.0015, 0.0, 'crane');
  c.cyl('wpn_steel', 0, 0, 0, CR, 0.047, { axis: 'z', seg: LOD ? 8 : 18 });
  D(() => {
    for (let a = 0; a < 6; a++) {
      const an = a * PI / 3 + PI / 6, an2 = a * PI / 3 + PI / 2;
      c.cyl('wpn_black', Math.cos(an) * CR, Math.sin(an) * CR, -0.008, 0.0062, 0.03, { axis: 'z', seg: 8 });       // flutes
      c.cyl('brass', Math.cos(an2) * 0.0135, Math.sin(an2) * 0.0135, 0.0238, 0.0056, 0.0012, { axis: 'z', seg: 8 }); // case heads
      c.cyl('wpn_black', Math.cos(an2) * 0.0135, Math.sin(an2) * 0.0135, -0.0238, 0.0052, 0.0012, { axis: 'z', seg: 8 });
    }
    c.cyl('wpn_steel', 0, 0, -0.03, 0.004, 0.02, { axis: 'z', seg: 6 });
  });
  b.anchor('eject', -0.04, 0.03, 0.01); b.boltTravel = 0;
  b.anchor('mag', -0.03, CY, 0.034);
  b.anchor('handR', 0, 0.0, 0.0);
  return { cls: 'pistol', B, muzzleF: 0.205, railY: 0.058, sightF: 0.03, rearF: -0.005, frontF: 0.192, frontY: B + 0.017, sightParent: null, handL: [-0.004, -0.055, 0.016], laser: [0, B - 0.03, 0.17, 0], rear: -0.046, barrelR: 0.0095, pistol: true, revolver: true };
};

// ------------------------------------------------------------------ reticles + optics
const texCache = {};
function reticleTex(kind) {
  if (texCache[kind]) return texCache[kind];
  const t = canvasTexture(256, (x, n) => {
    const c = n / 2;
    x.clearRect(0, 0, n, n);
    if (kind === 'dot') {
      x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
      const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,90,60,1)'); g.addColorStop(0.16, 'rgba(255,40,25,1)'); g.addColorStop(0.3, 'rgba(255,20,10,0.35)'); g.addColorStop(1, 'rgba(255,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
    } else if (kind === 'holo') {
      x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
      x.strokeStyle = 'rgba(255,45,30,1)'; x.lineWidth = 7; x.shadowColor = 'rgba(255,40,20,0.9)'; x.shadowBlur = 10;
      x.beginPath(); x.arc(c, c, n * 0.36, 0, PI * 2); x.stroke();
      x.lineWidth = 6; for (let a = 0; a < 4; a++) { const an = a * PI / 2; x.beginPath(); x.moveTo(c + Math.cos(an) * n * 0.36, c + Math.sin(an) * n * 0.36); x.lineTo(c + Math.cos(an) * n * 0.46, c + Math.sin(an) * n * 0.46); x.stroke(); }
      x.fillStyle = 'rgba(255,60,40,1)'; x.beginPath(); x.arc(c, c, 6, 0, PI * 2); x.fill();
    } else {
      // magnified optics: dark edge vignette + etched reticle (alpha blended)
      const g = x.createRadialGradient(c, c, n * 0.3, c, c, n * 0.5); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.75, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
      x.strokeStyle = 'rgba(8,8,8,0.92)'; x.lineCap = 'butt';
      if (kind === 'chevron') {
        x.lineWidth = 3; x.beginPath(); x.moveTo(c, c + 22); x.lineTo(c, n * 0.9); x.stroke();
        x.beginPath(); x.moveTo(n * 0.1, c); x.lineTo(c - 26, c); x.moveTo(c + 26, c); x.lineTo(n * 0.9, c); x.stroke();
        x.lineWidth = 1.5; for (let i = 1; i <= 3; i++) { x.beginPath(); x.moveTo(c - 6 - i * 2, c + 22 + i * 16); x.lineTo(c + 6 + i * 2, c + 22 + i * 16); x.stroke(); }
        x.strokeStyle = 'rgba(255,40,20,1)'; x.lineWidth = 3.2; x.lineJoin = 'miter'; x.shadowColor = 'rgba(255,40,20,0.8)'; x.shadowBlur = 5;
        x.beginPath(); x.moveTo(c - 11, c + 13); x.lineTo(c, c); x.lineTo(c + 11, c + 13); x.stroke();
      } else {
        x.lineWidth = 1.4; x.beginPath(); x.moveTo(c, n * 0.08); x.lineTo(c, c - 6); x.moveTo(c, c + 6); x.lineTo(c, n * 0.92); x.moveTo(n * 0.08, c); x.lineTo(c - 6, c); x.moveTo(c + 6, c); x.lineTo(n * 0.92, c); x.stroke();
        x.lineWidth = 4; x.beginPath(); x.moveTo(c, n * 0.7); x.lineTo(c, n * 0.92); x.moveTo(n * 0.08, c); x.lineTo(n * 0.3, c); x.moveTo(n * 0.7, c); x.lineTo(n * 0.92, c); x.stroke();
        x.fillStyle = 'rgba(8,8,8,0.92)'; for (let i = 1; i <= 4; i++) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) { x.beginPath(); x.arc(c + dx * i * 13, c + dy * i * 13, 1.6, 0, PI * 2); x.fill(); } }
        x.fillStyle = 'rgba(255,40,20,1)'; x.shadowColor = 'rgba(255,40,20,0.9)'; x.shadowBlur = 4; x.beginPath(); x.arc(c, c, 2.2, 0, PI * 2); x.fill();
      }
    }
  });
  t.anisotropy = 4;
  texCache[kind] = t; return t;
}
const matCache = {};
function fxMat(kind) {
  if (matCache[kind]) return matCache[kind];
  let m;
  if (kind === 'dot' || kind === 'holo') { m = new THREE.MeshBasicMaterial({ map: reticleTex(kind), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }); m.color.setRGB(2.6, 2.2, 2.2); }
  else if (kind === 'chevron' || kind === 'cross') m = new THREE.MeshBasicMaterial({ map: reticleTex(kind), transparent: true, depthWrite: false, toneMapped: false });
  else if (kind === 'lens') m = new THREE.MeshBasicMaterial({ color: 0x4a8a9a, transparent: true, opacity: 0.07, depthWrite: false });
  else if (kind === 'coat') m = new THREE.MeshBasicMaterial({ color: 0x0c1c22, transparent: true, opacity: 0.86, depthWrite: false });
  else if (kind === 'mask') { m = new THREE.MeshBasicMaterial({ colorWrite: false }); }
  matCache[kind] = m; return m;
}
function plane(kind, w, h, x, y, f, front) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fxMat(kind));
  m.position.set(x, y, -f); if (front) m.rotation.y = PI;
  m.renderOrder = kind === 'mask' ? -10 : 6;
  return m;
}
function disc(kind, r, x, y, f, front) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), fxMat(kind));
  m.position.set(x, y, -f); if (front) m.rotation.y = PI;
  m.renderOrder = kind === 'mask' ? -10 : 6;
  return m;
}

// Sights. Returns { y, f } of the eye point (aim anchor) in the parent's frame.
function addSight(b, s, parent, kind, sp) {
  const Y = sp.railY, F = sp.sightF, pistol = !!sp.pistol;
  const ex = (m) => b.extra(m, parent);
  if (kind === 'iron') {
    if (pistol) {
      const y = Y + 0.0052;
      for (const sx of [-1, 1]) { bx(s, 'wpn_black', sx * 0.0055, Y + 0.0026, sp.rearF, 0.005, 0.0052, 0.007); D(() => bx(s, 'emit_green', sx * 0.0055, Y + 0.0032, sp.rearF - 0.0036, 0.002, 0.002, 0.0006)); }
      bx(s, 'wpn_black', 0, Y + 0.001, sp.rearF, 0.016, 0.002, 0.008);
      const fy = sp.frontY;
      bx(s, 'wpn_black', 0, (fy + y) / 2, sp.frontF, 0.0034, y - fy, 0.008);
      D(() => bx(s, sp.revolver ? 'emit_red' : 'emit_green', 0, y - 0.002, sp.frontF - 0.0042, 0.0022, 0.0022, 0.0006));
      return { y, f: sp.rearF - 0.24 };
    }
    const y = Y + 0.028, shotgun = sp.cls === 'shotgun';
    // rear: fold-up aperture
    rb(s, 'wpn_metal', 0, Y + 0.004, sp.rearF, 0.022, 0.008, 0.024, 0.002);
    if (LOD) bx(s, 'wpn_metal', 0, Y + 0.02, sp.rearF, 0.016, 0.026, 0.004);
    else {
      s.pipe('wpn_metal', 0, y, -sp.rearF, shotgun ? 0.0105 : 0.0085, shotgun ? 0.0068 : 0.0046, 0.004, { axis: 'z', seg: 16 });
      for (const sx of [-1, 1]) bx(s, 'wpn_metal', sx * 0.0078, Y + 0.014, sp.rearF, 0.003, 0.016, 0.004);
      bx(s, 'wpn_metal', 0, Y + 0.0125, sp.rearF, 0.016, 0.008, 0.004);
      for (const sx of [-1, 1]) bx(s, 'wpn_metal', sx * 0.0125, Y + 0.02, sp.rearF, 0.003, 0.03, 0.012);
    }
    // front post with protective ears
    const fy = sp.frontY;
    rb(s, 'wpn_metal', 0, fy + 0.004, sp.frontF, 0.02, 0.008, 0.02, 0.002);
    bx(s, 'wpn_metal', 0, (fy + 0.008 + y) / 2, sp.frontF, 0.0028, y - fy - 0.008, 0.003);
    D(() => { for (const sx of [-1, 1]) bx(s, 'wpn_metal', sx * 0.0095, fy + 0.008 + (y - fy) * 0.5, sp.frontF, 0.0028, (y - fy) + 0.004, 0.012, { rz: -sx * 0.22 }); });
    return { y, f: sp.rearF - 0.13 };
  }
  if (kind === 'reflex') {
    if (pistol) {
      const cyy = Y + 0.016, ff = sp.rearF + 0.022;
      rb(s, 'wpn_metal', 0, Y + 0.003, ff - 0.006, 0.024, 0.006, 0.034, 0.0015);
      s.extrude('wpn_metal', 0, Y + 0.005, -(ff + 0.008), [[-0.013, 0], [0.013, 0], [0.013, 0.016], [0.009, 0.022], [-0.009, 0.022], [-0.013, 0.016]], 0.006, { holes: LOD ? null : [[[-0.0105, 0.0025], [0.0105, 0.0025], [0.0105, 0.015], [0.0075, 0.0195], [-0.0075, 0.0195], [-0.0105, 0.015]]] });
      rb(s, 'wpn_metal', 0, Y + 0.008, ff - 0.016, 0.02, 0.008, 0.012, 0.002);
      ex(plane('lens', 0.021, 0.017, 0, cyy, ff + 0.008)); ex(plane('coat', 0.021, 0.017, 0, cyy, ff + 0.0095, true));
      ex(plane('dot', 0.0042, 0.0042, 0, cyy, ff + 0.0085));
      return { y: cyy, f: ff - 0.25 };
    }
    const cyy = Y + 0.027, ff = F + 0.016;
    rb(s, 'wpn_metal', 0, Y + 0.005, F, 0.03, 0.01, 0.052, 0.002);
    D(() => { cxs(s, 'wpn_steel', -0.018, Y + 0.004, F - 0.012, 0.005, 0.008); cxs(s, 'wpn_steel', 0.017, Y + 0.012, F - 0.016, 0.004, 0.006); });
    rb(s, 'wpn_metal', 0, Y + 0.0115, F - 0.017, 0.018, 0.005, 0.014, 0.002);                    // emitter housing
    s.extrude('wpn_metal', 0, Y + 0.009, -ff, [[-0.0172, 0], [0.0172, 0], [0.0172, 0.026], [0.011, 0.036], [-0.011, 0.036], [-0.0172, 0.026]], 0.007,
      { holes: LOD ? null : [[[-0.0142, 0.003], [0.0142, 0.003], [0.0142, 0.0247], [0.0096, 0.0328], [-0.0096, 0.0328], [-0.0142, 0.0247]]] });
    ex(plane('lens', 0.0284, 0.03, 0, cyy, ff)); ex(plane('coat', 0.0284, 0.03, 0, cyy, ff + 0.0015, true));
    ex(plane('dot', 0.0052, 0.0052, 0, cyy, ff + 0.0005));
    return { y: cyy, f: ff - 0.155 };
  }
  if (kind === 'holo') {
    const y0 = Y + 0.013, cyy = y0 + 0.018, ff = F + 0.012;
    rb(s, 'wpn_metal', 0, Y + 0.0065, F - 0.004, 0.036, 0.013, 0.076, 0.003);
    D(() => { cz(s, 'wpn_steel', 0.014, Y + 0.008, F - 0.044, F - 0.03, 0.0065, { seg: 8 }); cxs(s, 'wpn_steel', -0.02, Y + 0.006, F + 0.01, 0.006, 0.006); for (let i = 0; i < 3; i++) rb(s, 'wpn_poly', 0.0185, Y + 0.008, F - 0.016 + i * 0.012, 0.002, 0.006, 0.007, 0.001); });
    s.extrude('wpn_metal', 0, y0, -ff, [[-0.0205, 0], [0.0205, 0], [0.0205, 0.03], [0.016, 0.037], [-0.016, 0.037], [-0.0205, 0.03]], 0.036,
      { bevel: LOD ? 0 : 0.001, holes: LOD ? null : [[[-0.017, 0.0035], [0.017, 0.0035], [0.017, 0.0285], [0.0138, 0.0335], [-0.0138, 0.0335], [-0.017, 0.0285]]] });
    ex(plane('lens', 0.034, 0.03, 0, cyy, ff + 0.012)); ex(plane('coat', 0.034, 0.03, 0, cyy, ff + 0.0172, true));
    ex(plane('holo', 0.013, 0.013, 0, cyy, ff + 0.0125));
    return { y: cyy, f: ff - 0.018 - 0.135 };
  }
  // magnified optics
  const big = kind === 'scope4';
  const cyy = Y + (big ? 0.034 : 0.031);
  const r0 = big ? 0.0152 : 0.0185, eyeR = big ? 0.0225 : 0.0215, eyeRi = big ? 0.0178 : 0.0168;
  const fr = big ? F - 0.085 : F - 0.03, ff = big ? F + 0.1 : F + 0.045;        // tube rear / front
  const er = fr - (big ? 0.045 : 0.03);                                         // eyepiece rear
  cz(s, 'wpn_metal', 0, cyy, fr, ff, r0, { seg: 14 });
  cz(s, 'wpn_metal', 0, cyy, ff, ff + (big ? 0.05 : 0.03), 0, { rFront: big ? 0.026 : 0.0235, rRear: r0, seg: 14 });
  D(() => { cz(s, 'wpn_rubber', 0, cyy, ff + (big ? 0.05 : 0.03), ff + (big ? 0.062 : 0.038), big ? 0.0265 : 0.024, { seg: 14 }); });
  cz(s, 'wpn_metal', 0, cyy, fr - 0.012, fr, 0, { rFront: r0, rRear: eyeR, seg: 14 });
  pipez(s, 'wpn_metal', 0, cyy, er, fr - 0.012, eyeR, eyeRi, 18);
  D(() => { pipez(s, 'wpn_rubber', 0, cyy, er - 0.006, er, eyeR + 0.0012, eyeRi, 18); });
  // mounts + turrets
  if (big) { for (const f of [F - 0.05, F + 0.05]) { rb(s, 'wpn_metal', 0, Y + 0.008, f, 0.03, 0.016, 0.022, 0.002); rb(s, 'wpn_metal', 0, cyy, f, 0.038, 0.04, 0.016, 0.006); } }
  else { rb(s, 'wpn_metal', 0, Y + 0.007, F, 0.032, 0.014, 0.06, 0.003); rb(s, 'wpn_metal', 0, Y + 0.013, F, 0.022, 0.014, 0.04, 0.002); }
  cy(s, 'wpn_metal', 0, cyy + r0 + 0.006, F, 0.0095, 0.014, { seg: 10 });
  D(() => { cy(s, 'wpn_steel', 0, cyy + r0 + 0.0145, F, 0.0105, 0.004, { seg: 10 }); });
  cxs(s, 'wpn_metal', r0 + 0.006, cyy, F, 0.0095, 0.014);
  if (big) cxs(s, 'wpn_metal', -r0 - 0.007, cyy, F - 0.02, 0.011, 0.016);
  // lenses, depth mask (hides the gun inside the eyepiece so only the zoomed world shows), reticle
  ex(disc('mask', eyeRi, 0, cyy, er + 0.004)); ex(disc(big ? 'cross' : 'chevron', eyeRi, 0, cyy, er + 0.0034));
  ex(disc('coat', big ? 0.0245 : 0.022, 0, cyy, ff + (big ? 0.048 : 0.028), true));
  return { y: cyy, f: er - 0.006 - (big ? 0.064 : 0.06), eyeR: eyeRi };
}

function addBarrel(b, kind, sp) {
  const s = b.s, y = sp.B, f = sp.muzzleF, r = sp.barrelR, pistol = sp.pistol;
  let tip = f;
  if (kind === 'suppressor') {
    const L = pistol ? 0.12 : 0.165, R = pistol ? 0.0155 : 0.0185;
    cz(s, 'wpn_metal', 0, y, f - 0.004, f + L, R, { seg: 14 });
    D(() => { for (const k of [0.012, L - 0.014]) cz(s, 'wpn_steel', 0, y, f + k - 0.004, f + k + 0.004, R + 0.0012, { seg: 14 }); for (let i = 0; i < 8; i++) s.box('wpn_black', Math.cos(i * PI / 4) * R, y + Math.sin(i * PI / 4) * R, -(f + 0.03), 0.0016, 0.004, 0.022, { rz: i * PI / 4 }); cz(s, 'wpn_black', 0, y, f + L - 0.0005, f + L + 0.0008, R * 0.4, { seg: 8 }); });
    tip = f + L;
  } else if (kind === 'compensator') {
    const L = pistol ? 0.034 : 0.05, R = r + 0.005;
    rb(s, 'wpn_steel', 0, y, f + L / 2, R * 2, R * 2, L, 0.003);
    D(() => { for (let i = 0; i < 2; i++) { for (const sx of [-1, 1]) rb(s, 'wpn_black', sx * R, y, f + L * (0.32 + i * 0.36), 0.002, R * 1.1, L * 0.2, 0.0008); rb(s, 'wpn_black', 0, y + R, f + L * (0.32 + i * 0.36), R * 1.0, 0.002, L * 0.2, 0.0008); } cz(s, 'wpn_black', 0, y, f + L - 0.0005, f + L + 0.0008, r * 0.6, { seg: 8 }); });
    tip = f + L;
  } else if (kind === 'flash') {
    const L = 0.046, R = r + 0.0035;
    cz(s, 'wpn_steel', 0, y, f, f + L, R, { seg: 12 });
    D(() => { for (let i = 0; i < 4; i++) s.box('wpn_black', Math.cos(i * PI / 2 + PI / 4) * R, y + Math.sin(i * PI / 2 + PI / 4) * R, -(f + L * 0.62), 0.002, 0.0045, L * 0.6, { rz: i * PI / 2 + PI / 4 }); cz(s, 'wpn_steel', 0, y, f, f + 0.006, R + 0.0015, { seg: 12 }); cz(s, 'wpn_black', 0, y, f + L - 0.0005, f + L + 0.0008, r * 0.62, { seg: 8 }); });
    tip = f + L;
  } else if (kind === 'choke') {
    const L = 0.034;
    cz(s, 'wpn_steel', 0, y, f - 0.004, f + L, 0, { rRear: r + 0.0025, rFront: r + 0.0045, seg: 14 });
    D(() => { for (let i = 0; i < 8; i++) s.box('wpn_black', Math.cos(i * PI / 4) * (r + 0.004), y + Math.sin(i * PI / 4) * (r + 0.004), -(f + L - 0.006), 0.002, 0.004, 0.012, { rz: i * PI / 4 }); cz(s, 'wpn_black', 0, y, f + L - 0.0005, f + L + 0.0008, r * 0.78, { seg: 8 }); });
    tip = f + L;
  } else {
    D(() => { if (!sp.revolver && !pistol) { cz(s, 'wpn_steel', 0, y, f - 0.014, f, r + 0.0016, { seg: 12 }); cz(s, 'wpn_black', 0, y, f - 0.0005, f + 0.0008, r * 0.62, { seg: 8 }); } });
  }
  b.anchor('muzzle', 0, y, tip + 0.004);
}

function addGrip(b, kind, sp) {
  let s = b.s, f = sp.gripF, y = sp.gripY, parent = null;
  if (sp.pistol || kind === 'none') { if (sp.handL) b.anchor('handL', sp.handL[0], sp.handL[1], sp.handL[2]); b.gripKind = sp.pistol ? 'pistol' : sp.pump ? 'pump' : 'handguard'; return; }
  if (sp.pump) { s = b.parts.pump.sh; f = 0; y = -0.02; parent = 'pump'; }
  rb(s, 'wpn_metal', 0, y - 0.005, f, 0.024, 0.01, 0.042, 0.002);
  if (kind === 'vertical') {
    cy(s, 'wpn_poly', 0, y - 0.052, f, 0.0145, 0.088, { seg: 10, rTop: 0.0125 });
    D(() => { for (let i = 0; i < 5; i++) s.torus('wpn_rubber', 0, y - 0.03 - i * 0.012, -f, 0.0142, 0.0022, { axis: 'y', seg: 10, tseg: 4 }); cy(s, 'wpn_poly', 0, y - 0.098, f, 0.016, 0.006, { seg: 10 }); });
    b.anchor('handL', 0, y - 0.05, f, parent); b.gripKind = 'vertical';
  } else {
    side(s, 'wpn_poly', [[f - 0.055, y - 0.008], [f + 0.05, y - 0.008], [f + 0.05, y - 0.018], [f + 0.01, y - 0.03], [f - 0.045, y - 0.058], [f - 0.06, y - 0.05]], 0.028, 0, 0.005);
    b.anchor('handL', 0, y - 0.026, f - 0.012, parent); b.gripKind = 'angled';
  }
}

function addLaser(b, kind, sp) {
  if (kind !== 'laser') return;
  const s = b.s, [x, y, f, sx] = sp.laser;
  if (sx) {
    if (!sp.noSideRail) rail(s, f - 0.03, f + 0.03, y, x - sx * 0.002, -sx * PI / 2);
    rb(s, 'wpn_poly', x + sx * 0.016, y, f, 0.02, 0.024, 0.052, 0.003);
    D(() => { cz(s, 'wpn_steel', x + sx * 0.016, y + 0.004, f + 0.026, f + 0.03, 0.006, { seg: 8 }); cz(s, 'emit_red', x + sx * 0.016, y + 0.004, f + 0.0295, f + 0.0308, 0.003, { seg: 8 }); cy(s, 'wpn_rubber', x + sx * 0.016, y + 0.013, f - 0.012, 0.005, 0.003, { seg: 8 }); });
    b.anchor('laser', x + sx * 0.016, y + 0.004, f + 0.031);
  } else {
    rb(s, 'wpn_poly', 0, y - 0.006, f, 0.024, 0.022, 0.044, 0.003);
    D(() => { cz(s, 'emit_red', 0, y - 0.006, f + 0.0215, f + 0.0228, 0.003, { seg: 8 }); cz(s, 'wpn_steel', 0.006, y - 0.004, f + 0.02, f + 0.0225, 0.0045, { seg: 8 }); });
    b.anchor('laser', 0, y - 0.006, f + 0.023);
  }
}

// ------------------------------------------------------------------ public API
export function buildWeaponModel(materials, wid, att, opts = {}) {
  const def = WEAPONS[wid];
  if (!def || !W[wid]) throw new Error('no weapon model ' + wid);
  const a = sanitizeAtt(wid, att);
  LOD = opts.lod ? 1 : 0;
  const b = new WB();
  const sp = W[wid](b);
  // attachments
  const sightParent = sp.sightParent && b.parts[sp.sightParent] ? sp.sightParent : null;
  const aim = addSight(b, sightParent ? b.parts[sightParent].sh : b.s, sightParent, a.sight, sightParent ? { ...sp, railY: sp.railY - b.parts[sightParent].y, frontY: sp.frontY - b.parts[sightParent].y } : sp);
  b.anchor('aim', 0, aim.y + (sightParent ? b.parts[sightParent].y : 0), aim.f);
  addBarrel(b, a.barrel, sp);
  addGrip(b, a.grip, sp);
  addLaser(b, a.under, sp);
  if (!b.anchors.eject) b.anchor('eject', 0.03, sp.B, 0.08);
  if (!b.anchors.laser) b.anchor('laser', 0, sp.B, sp.muzzleF);
  if (!b.anchors.handR) b.anchor('handR', 0, 0, 0);
  // assemble
  const lg = opts.lightGroup || 'weapon';
  const group = b.main.buildDynamic(materials, lg, { own: !!opts.own, shadows: !!opts.shadows });
  group.name = wid;
  const parts = {}, anchors = {};
  for (const p of Object.values(b.parts)) {
    const o = new THREE.Group(); o.name = p.name;
    if (p.batch) { const g = p.batch.buildDynamic(materials, lg, { own: !!opts.own, shadows: !!opts.shadows }); while (g.children.length) o.add(g.children[0]); }
    if (LOD) { let q = p.parent && b.parts[p.parent], ox = p.x, oy = p.y, oz = p.z; while (q) { ox += q.x; oy += q.y; oz += q.z; q = q.parent && b.parts[q.parent]; } o.position.set(ox, oy, oz); } else o.position.set(p.x, p.y, p.z);
    o.userData.rest = o.position.clone();
    parts[p.name] = o;
  }
  for (const p of Object.values(b.parts)) (p.parent && !LOD ? parts[p.parent] : group).add(parts[p.name]);
  for (const [name, an] of Object.entries(b.anchors)) {
    const o = new THREE.Object3D(); o.name = name;
    if (an.parent && LOD) { let q = b.parts[an.parent], ox = an.x, oy = an.y, oz = an.z; while (q) { ox += q.x; oy += q.y; oz += q.z; q = q.parent && b.parts[q.parent]; } o.position.set(ox, oy, oz); group.add(o); }
    else { o.position.set(an.x, an.y, an.z); (an.parent ? parts[an.parent] : group).add(o); }
    anchors[name] = o;
  }
  for (const e of b.extras) (e.parent ? parts[e.parent] : group).add(e.mesh);
  if (!opts.shadows) group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const muzzleF = -anchors.muzzle.position.z;
  return {
    group, anchors, parts, id: wid, att: a, cls: def.cls, kind: sp.cls,
    length: muzzleF - sp.rear, sightKind: a.sight, gripKind: b.gripKind, boltTravel: b.boltTravel || 0,
    pistol: !!sp.pistol, revolver: !!sp.revolver, pump: !!sp.pump, magInGrip: !!sp.magInGrip || !!sp.pistol, bullpup: !!sp.bullpup,
    eyeR: aim.eyeR || 0, bore: sp.B,
  };
}

export function weaponModelIds() { return Object.keys(W); }

export function countTris(obj) {
  let n = 0;
  obj.traverse(o => { if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(n);
}
