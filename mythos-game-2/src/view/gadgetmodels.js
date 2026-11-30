// Procedural gadget / equipment models. All dynamic-lit (uniform probe).
// Hand-held / thrown items point along -Z; placed items sit on y = 0 or have
// their mounting face on the local XY plane with the device facing +Z.
import * as THREE from 'three';
import { GeoBatch, Shape } from './geo.js';

const PI = Math.PI;

const G = {
  frag(s) {
    s.lathe('wpn_green', 0, 0, 0, [[0, -0.034], [0.018, -0.032], [0.029, -0.016], [0.031, 0.0], [0.028, 0.018], [0.018, 0.03], [0.0125, 0.034], [0, 0.034]], { seg: 12 });
    for (const y of [-0.016, 0, 0.016]) s.torus('wpn_green', 0, y, 0, 0.0298 - Math.abs(y) * 0.12, 0.0022, { axis: 'y', seg: 12, tseg: 4 });
    s.cyl('wpn_steel', 0, 0.042, 0, 0.011, 0.018, { seg: 8 }); s.cyl('wpn_steel', 0, 0.054, 0, 0.007, 0.008, { seg: 8 });
    s.rbox('wpn_steel', 0.012, 0.03, 0, 0.004, 0.06, 0.016, 0.0015, { seg: 1, rz: -0.38 });   // spoon
    s.torus('chrome', -0.02, 0.052, 0, 0.011, 0.0013, { axis: 'z', seg: 12, tseg: 4 });         // pin ring
  },
  stun(s) {
    s.cyl('wpn_metal', 0, 0, 0, 0.021, 0.085, { seg: 12 });
    for (const y of [-0.047, 0.047]) s.cyl('wpn_steel', 0, y, 0, 0.0245, 0.012, { seg: 6 });
    s.cyl('plastic_blue', 0, 0.022, 0, 0.0216, 0.012, { seg: 12 });
    for (let i = 0; i < 6; i++) for (const y of [-0.022, -0.002]) s.cyl('wpn_black', Math.cos(i * PI / 3) * 0.0205, y, Math.sin(i * PI / 3) * 0.0205, 0.0042, 0.003, { axis: 'x', seg: 6, ry: -i * PI / 3 });
    s.cyl('wpn_steel', 0, 0.062, 0, 0.009, 0.02, { seg: 8 });
    s.rbox('wpn_steel', 0.014, 0.036, 0, 0.004, 0.066, 0.014, 0.0015, { seg: 1, rz: -0.2 });
    s.torus('chrome', -0.018, 0.066, 0, 0.01, 0.0013, { axis: 'z', seg: 12, tseg: 4 });
  },
  impact(s) {
    s.cyl('wpn_metal', 0, 0, 0, 0.026, 0.05, { seg: 12 });
    s.cyl('plastic_orange', 0, 0.012, 0, 0.0266, 0.012, { seg: 12 });
    s.lathe('wpn_steel', 0, 0.025, 0, [[0.026, 0], [0.022, 0.014], [0.012, 0.022], [0, 0.024]], { seg: 12 });
    s.cyl('wpn_rubber', 0, -0.031, 0, 0.0245, 0.012, { seg: 12 });
    for (let i = 0; i < 4; i++) s.box('wpn_steel', Math.cos(i * PI / 2) * 0.026, -0.008, Math.sin(i * PI / 2) * 0.026, 0.003, 0.02, 0.008, { ry: -i * PI / 2 });
  },
  ram(s) { // launcher round, nose toward -Z
    s.cyl('wpn_steel', 0, 0, 0.012, 0.02, 0.06, { axis: 'z', seg: 12 });
    s.cyl('plastic_yellow', 0, 0, -0.012, 0.0204, 0.012, { axis: 'z', seg: 12 });
    s.lathe('wpn_metal', 0, 0, -0.018, [[0.02, 0], [0.017, 0.02], [0.009, 0.034], [0, 0.038]], { seg: 12, rx: -PI / 2 });
    s.cyl('brass', 0, 0, 0.046, 0.021, 0.008, { axis: 'z', seg: 12 });
  },
  satchel(s) {
    s.rbox('canvas_olive', 0, 0.07, 0, 0.21, 0.14, 0.075, 0.02, { seg: 2 });
    s.rbox('canvas_olive', 0, 0.11, 0.036, 0.2, 0.07, 0.012, 0.005, { seg: 1 });                 // flap
    for (const x of [-0.06, 0.06]) { s.box('nylon_black', x, 0.07, 0.04, 0.022, 0.145, 0.004); s.rbox('wpn_steel', x, 0.075, 0.044, 0.026, 0.016, 0.005, 0.002, { seg: 1 }); }
    s.rbox('wpn_poly', 0.07, 0.15, 0, 0.05, 0.03, 0.04, 0.005, { seg: 1 });
    s.cyl('wpn_black', 0.082, 0.2, 0, 0.0025, 0.08, { seg: 5 }); s.sphere('emit_red', 0.058, 0.168, 0.012, 0.005, { seg: 6, rings: 5 });
    s.torus('nylon_black', 0, 0.15, 0, 0.05, 0.006, { axis: 'z', seg: 10, tseg: 4, arc: PI });
  },
  breach(s) { // back face on z=0, facing +Z
    s.rbox('wpn_poly', 0, 0, 0.012, 0.32, 0.44, 0.02, 0.006, { seg: 1 });
    for (const x of [-0.085, 0.085]) for (const y of [-0.12, 0.0, 0.12]) s.rbox('canvas_tan', x, y, 0.028, 0.11, 0.09, 0.02, 0.006, { seg: 1 });
    s.box('nylon_black', 0, 0.06, 0.037, 0.32, 0.016, 0.004); s.box('nylon_black', 0, -0.06, 0.037, 0.32, 0.016, 0.004);
    s.rbox('wpn_metal', 0, 0, 0.036, 0.07, 0.1, 0.03, 0.005, { seg: 1 });
    s.box('emit_red', 0, 0.03, 0.052, 0.012, 0.008, 0.002); s.box('screen', 0, -0.004, 0.052, 0.04, 0.024, 0.002);
    s.tube('wpn_rubber', [[0.03, -0.04, 0.045], [0.09, -0.07, 0.05], [0.12, -0.16, 0.04], [0.06, -0.21, 0.03]], 0.004, { seg: 10, rseg: 5 });
    for (const x of [-0.15, 0.15]) for (const y of [-0.2, 0.2]) s.cyl('wpn_steel', x, y, 0.024, 0.008, 0.006, { axis: 'z', seg: 8 });
  },
  thermal(s) { // rectangular lance frame, back on z=0
    const w = 0.36, h = 0.5;
    for (const x of [-w / 2, w / 2]) s.cyl('copper', x, 0, 0.02, 0.012, h, { seg: 8 });
    for (const y of [-h / 2, h / 2]) s.cyl('copper', 0, y, 0.02, 0.012, w, { axis: 'x', seg: 8 });
    for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) s.rbox('wpn_metal', x, y, 0.02, 0.045, 0.045, 0.04, 0.006, { seg: 1 });
    for (let i = 0; i < 5; i++) { s.box('metal_yellow', -w / 2, -0.18 + i * 0.09, 0.033, 0.012, 0.03, 0.003); s.box('metal_yellow', w / 2, -0.18 + i * 0.09, 0.033, 0.012, 0.03, 0.003); }
    s.rbox('wpn_metal', 0, -h / 2 - 0.0, 0.03, 0.12, 0.07, 0.05, 0.008, { seg: 1 });
    s.box('emit_amber', 0.03, -h / 2, 0.056, 0.014, 0.01, 0.002); s.box('screen', -0.02, -h / 2, 0.056, 0.05, 0.03, 0.002);
    s.cyl('metal_red', -0.03, -h / 2 + 0.05, 0.04, 0.012, 0.03, { seg: 8 });
    s.tube('wpn_rubber', [[0.05, -h / 2, 0.04], [0.14, -h / 2 - 0.02, 0.045], [w / 2 - 0.01, -h / 2 + 0.06, 0.035]], 0.004, { seg: 8, rseg: 5 });
    s.box('nylon_black', 0, 0, 0.012, w, 0.02, 0.004); s.box('nylon_black', 0, 0.14, 0.012, w, 0.02, 0.004);
  },
  cam(s) { // adhesive camera: mounting face on z=0, lens facing +Z
    s.cyl('wpn_rubber', 0, 0, 0.004, 0.05, 0.008, { axis: 'z', seg: 14 });
    s.cyl('wpn_metal', 0, 0, 0.02, 0.043, 0.026, { axis: 'z', seg: 14, rTop: 0.036 });
    s.sphere('screen', 0, 0, 0.03, 0.026, { seg: 12, rings: 8, sz: 0.7 });
    s.cyl('chrome', 0, 0, 0.047, 0.009, 0.003, { axis: 'z', seg: 10 });
    s.sphere('emit_green', 0.028, 0.02, 0.031, 0.004, { seg: 6, rings: 5 });
    s.cyl('wpn_black', -0.03, 0.03, 0.05, 0.002, 0.05, { axis: 'z', seg: 5 });
  },
  mapcam(s) { // ceiling / wall security camera: mount at origin, looks along -Z
    s.cyl('metal_white', 0, 0.0, 0, 0.05, 0.012, { seg: 12 });
    s.cyl('metal_white', 0, -0.05, 0, 0.012, 0.1, { seg: 8 });
    s.sphere('metal_white', 0, -0.1, 0, 0.022, { seg: 10, rings: 8 });
    s.group({ y: -0.115, rx: 0.3 }, (g) => {
      g.rbox('metal_white', 0, 0, -0.05, 0.08, 0.075, 0.2, 0.014, { seg: 1 });
      g.rbox('metal_white', 0, 0.042, -0.07, 0.092, 0.008, 0.25, 0.003, { seg: 1 });             // sun shield
      g.cyl('wpn_black', 0, 0, -0.152, 0.03, 0.01, { axis: 'z', seg: 12 });
      g.cyl('screen', 0, 0, -0.158, 0.022, 0.004, { axis: 'z', seg: 12 });
      g.sphere('emit_red', 0.026, -0.024, -0.152, 0.004, { seg: 6, rings: 5 });
      g.tube('wpn_rubber', [[0, -0.02, 0.05], [0, -0.05, 0.08], [0, 0.0, 0.1], [0, 0.1, 0.03]], 0.005, { seg: 10, rseg: 5 });
    });
  },
  jammer(s) {
    s.rbox('wpn_metal', 0, 0.085, 0, 0.2, 0.12, 0.14, 0.012, { seg: 1 });
    for (const x of [-0.08, 0.08]) for (const z of [-0.05, 0.05]) s.cyl('wpn_rubber', x, 0.012, z, 0.012, 0.026, { seg: 8 });
    for (let i = 0; i < 6; i++) s.box('wpn_steel', -0.075 + i * 0.03, 0.09, -0.072, 0.012, 0.09, 0.006);     // heat fins
    s.box('screen', 0, 0.09, 0.0715, 0.15, 0.06, 0.003); s.box('emit_blue', 0, 0.112, 0.0735, 0.12, 0.008, 0.002);
    for (let i = 0; i < 3; i++) s.box('emit_blue', -0.04 + i * 0.04, 0.078, 0.0735, 0.02, 0.02, 0.002);
    for (const [x, h] of [[-0.07, 0.2], [0.0, 0.14], [0.07, 0.26]]) { s.cyl('wpn_black', x, 0.145 + h / 2, -0.02, 0.005, h, { seg: 6, rTop: 0.003 }); s.cyl('wpn_steel', x, 0.15, -0.02, 0.009, 0.014, { seg: 8 }); }
    s.torus('nylon_black', 0, 0.145, 0.03, 0.04, 0.006, { axis: 'z', seg: 10, tseg: 4, arc: PI });
    s.sphere('emit_blue', 0.07, 0.41, -0.02, 0.006, { seg: 6, rings: 5 });
  },
  shield(s) { // deployable barrier, 1.24 x 1.02, origin at base centre, front faces +Z
    const w = 1.24, h = 1.02;
    s.rbox('wpn_metal', 0, h / 2, 0, w, h, 0.045, 0.012, { seg: 1 });
    s.rbox('metal_dark', 0, h / 2 - 0.08, 0.026, w - 0.12, h - 0.34, 0.012, 0.006, { seg: 1 });
    s.rbox('wpn_poly', 0, h - 0.13, 0.024, 0.5, 0.11, 0.016, 0.006, { seg: 1 });                   // window frame
    s.box('glass_dark', 0, h - 0.13, 0.0, 0.42, 0.065, 0.06);
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) s.rbox('wpn_poly', x, h / 2, 0, 0.06, h, 0.06, 0.012, { seg: 1 });
    s.rbox('wpn_poly', 0, h - 0.02, 0, w, 0.045, 0.06, 0.012, { seg: 1 }); s.rbox('wpn_rubber', 0, 0.02, 0, w, 0.04, 0.07, 0.012, { seg: 1 });
    for (let i = 0; i < 7; i++) s.box('hazard', -0.42 + i * 0.14, 0.09, 0.0245, 0.07, 0.035, 0.003, { rz: 0.6 });
    for (const x of [-0.5, -0.25, 0.25, 0.5]) for (const y of [0.2, 0.62]) s.cyl('wpn_steel', x, y, 0.033, 0.012, 0.006, { axis: 'z', seg: 8 });
    // rear legs + handle
    for (const x of [-0.42, 0.42]) { s.box('wpn_steel', x, 0.3, -0.19, 0.03, 0.72, 0.02, { rx: 0.55 }); s.rbox('wpn_rubber', x, 0.012, -0.38, 0.05, 0.024, 0.1, 0.006, { seg: 1 }); }
    s.cyl('wpn_steel', 0, 0.5, -0.115, 0.01, 0.84, { axis: 'x', seg: 6 });
    s.torus('nylon_black', 0, 0.72, -0.03, 0.06, 0.008, { axis: 'x', seg: 10, tseg: 4, arc: PI });
  },
  scanner(s) { // handheld, screen faces +Z (toward the holder), antenna up
    s.rbox('wpn_poly', 0, 0, 0, 0.075, 0.135, 0.028, 0.008, { seg: 1 });
    s.box('emit_screen', 0, 0.018, 0.0145, 0.06, 0.075, 0.002);
    for (let i = 0; i < 3; i++) s.rbox('wpn_poly_grey', -0.02 + i * 0.02, -0.042, 0.015, 0.014, 0.012, 0.004, 0.002, { seg: 1 });
    s.rbox('wpn_metal', 0, 0.074, -0.004, 0.066, 0.02, 0.04, 0.005, { seg: 1 });                    // sensor head
    s.cyl('screen', 0, 0.074, -0.026, 0.014, 0.006, { axis: 'z', seg: 10 });
    s.cyl('wpn_black', 0.028, 0.11, 0, 0.004, 0.06, { seg: 6 }); s.sphere('emit_blue', 0.028, 0.142, 0, 0.005, { seg: 6, rings: 5 });
    s.rbox('wpn_rubber', -0.04, -0.01, 0, 0.008, 0.09, 0.03, 0.003, { seg: 1 }); s.rbox('wpn_rubber', 0.04, -0.01, 0, 0.008, 0.09, 0.03, 0.003, { seg: 1 });
  },
  launcher(s) { // single-shot break-action launcher, barrel along -Z, origin at the grip
    s.pipe('wpn_metal', 0, 0.045, -0.14, 0.027, 0.021, 0.24, { axis: 'z', seg: 12 });
    s.rbox('wpn_metal', 0, 0.035, 0.02, 0.05, 0.075, 0.1, 0.008, { seg: 1 });
    s.rbox('wpn_poly', 0, -0.045, 0.03, 0.03, 0.11, 0.045, 0.01, { seg: 1, rx: -0.25 });
    s.box('wpn_metal', 0, -0.012, -0.02, 0.01, 0.004, 0.06); s.box('wpn_steel', 0, 0.0, -0.012, 0.006, 0.022, 0.006, { rx: -0.2 });
    s.rbox('wpn_poly', 0, 0.01, -0.15, 0.04, 0.03, 0.12, 0.008, { seg: 1 });
    for (let i = 0; i < 4; i++) s.torus('wpn_steel', 0, 0.045, -0.06 - i * 0.055, 0.0275, 0.002, { seg: 12, tseg: 4 });
    s.box('wpn_metal', 0, 0.085, -0.02, 0.008, 0.02, 0.006); s.box('wpn_metal', 0, 0.082, -0.24, 0.006, 0.016, 0.006);
    s.rbox('wpn_steel', 0.028, 0.05, 0.03, 0.006, 0.014, 0.03, 0.002, { seg: 1 });
  },
  knife(s) { // blade toward -Z, origin in the middle of the handle
    const sh = new THREE.Shape([[0.055, -0.014], [0.2, -0.012], [0.236, 0.006], [0.2, 0.014], [0.14, 0.014], [0.125, 0.018], [0.055, 0.018]].map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0006, bevelEnabled: true, bevelThickness: 0.0017, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 });
    g.translate(0, 0, -0.0003); s.geo('wpn_steel', g, { ry: PI / 2 }); g.dispose();
    s.rbox('wpn_metal', 0, 0.002, -0.052, 0.012, 0.052, 0.008, 0.002, { seg: 1 });                  // guard
    s.rbox('wpn_rubber', 0, 0, 0.004, 0.02, 0.03, 0.105, 0.008, { seg: 1 });
    for (let i = 0; i < 5; i++) s.box('wpn_poly', 0, 0, -0.03 + i * 0.016, 0.0215, 0.031, 0.005);
    s.rbox('wpn_steel', 0, 0, 0.06, 0.018, 0.028, 0.012, 0.004, { seg: 1 });
  },
  spike(s) { // attacker objective device: ruggedised case on legs with mast, origin at floor centre
    for (const [x, z] of [[-0.19, -0.13], [0.19, -0.13], [-0.19, 0.13], [0.19, 0.13]]) { s.cyl('wpn_steel', x, 0.03, z, 0.008, 0.07, { seg: 6, rz: x > 0 ? -0.25 : 0.25 }); s.cyl('wpn_rubber', x * 1.05, 0.006, z, 0.014, 0.012, { seg: 8 }); }
    s.rbox('wpn_poly', 0, 0.11, 0, 0.44, 0.1, 0.3, 0.018, { seg: 1 });
    s.rbox('wpn_metal', 0, 0.162, 0, 0.41, 0.006, 0.27, 0.002, { seg: 1 });
    // open lid with screen
    s.group({ y: 0.16, z: -0.145, rx: -0.42 }, (g) => {
      g.rbox('wpn_poly', 0, 0.12, -0.012, 0.44, 0.25, 0.03, 0.012, { seg: 1 });
      g.box('emit_screen', 0, 0.125, 0.0045, 0.36, 0.18, 0.003);
      g.box('emit_green', -0.15, 0.022, 0.0045, 0.03, 0.008, 0.003); g.box('emit_amber', -0.1, 0.022, 0.0045, 0.03, 0.008, 0.003);
    });
    // keypad, dials, cables
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) s.rbox('wpn_poly_grey', -0.14 + i * 0.03, 0.169, 0.03 + j * 0.03, 0.022, 0.008, 0.022, 0.003, { seg: 1 });
    s.cyl('wpn_steel', 0.02, 0.172, 0.06, 0.02, 0.014, { seg: 10 }); s.cyl('metal_red', 0.08, 0.174, 0.06, 0.016, 0.018, { seg: 10 });
    s.box('emit_red', 0.02, 0.18, 0.06, 0.004, 0.002, 0.03);
    // intrusion mast with glowing collar
    s.cyl('wpn_metal', 0.15, 0.3, -0.02, 0.016, 0.28, { seg: 10 }); s.cyl('emit_blue', 0.15, 0.39, -0.02, 0.019, 0.02, { seg: 10 });
    s.cyl('wpn_steel', 0.15, 0.47, -0.02, 0.006, 0.08, { seg: 6, rTop: 0.002 });
    for (const dx of [-0.03, 0.03]) s.cyl('wpn_black', 0.15 + dx, 0.36, -0.02, 0.003, 0.2, { seg: 5 });
    s.tube('wpn_rubber', [[0.11, 0.17, 0.09], [0.16, 0.2, 0.12], [0.2, 0.14, 0.13], [0.21, 0.06, 0.1]], 0.006, { seg: 10, rseg: 5 });
    for (const x of [-0.2, 0.2]) s.rbox('wpn_steel', x, 0.11, 0.152, 0.03, 0.04, 0.008, 0.002, { seg: 1 });
    s.torus('nylon_black', 0, 0.11, 0.165, 0.05, 0.007, { axis: 'y', seg: 10, tseg: 4, arc: PI, ry: PI });
  },
  shell(s) { // shotgun shell, along -Z
    s.cyl('plastic_red', 0, 0, -0.008, 0.0098, 0.044, { axis: 'z', seg: 8 }); s.cyl('brass', 0, 0, 0.02, 0.0102, 0.014, { axis: 'z', seg: 8 });
  },
  speedloader(s) {
    s.cyl('wpn_steel', 0, 0, 0.012, 0.018, 0.012, { axis: 'z', seg: 10 }); s.cyl('wpn_poly', 0, 0, 0.026, 0.008, 0.018, { axis: 'z', seg: 8 });
    for (let a = 0; a < 6; a++) { const an = a * PI / 3 + PI / 2; s.cyl('brass', Math.cos(an) * 0.0135, Math.sin(an) * 0.0135, -0.01, 0.0052, 0.034, { axis: 'z', seg: 6 }); }
  },
};

export const GADGET_KINDS = ['frag', 'stun', 'impact', 'ram', 'satchel', 'breach', 'thermal', 'cam', 'mapcam', 'drone', 'jammer', 'shield', 'scanner', 'launcher', 'knife', 'spike', 'shell', 'speedloader'];

function buildDrone(materials, o) {
  const lg = o.lightGroup || 'gadget';
  const mk = (fn) => { const b = new GeoBatch(); fn(new Shape(b)); return b.buildDynamic(materials, lg, { own: !!o.own }); };
  // origin on the ground under the chassis centre, facing -Z
  const root = mk((s) => {
    s.rbox('wpn_poly', 0, 0.062, 0, 0.15, 0.05, 0.12, 0.014, { seg: 1 });
    s.rbox('wpn_metal', 0, 0.09, 0.005, 0.11, 0.012, 0.085, 0.004, { seg: 1 });
    s.sphere('wpn_metal', 0, 0.066, -0.058, 0.024, { seg: 10, rings: 8 });
    s.cyl('screen', 0, 0.066, -0.079, 0.013, 0.006, { axis: 'z', seg: 10 }); s.cyl('chrome', 0, 0.066, -0.0815, 0.006, 0.002, { axis: 'z', seg: 8 });
    s.sphere('emit_blue', 0.04, 0.08, -0.058, 0.004, { seg: 6, rings: 5 }); s.sphere('emit_blue', -0.04, 0.08, -0.058, 0.004, { seg: 6, rings: 5 });
    s.cyl('wpn_steel', 0, 0.062, 0, 0.007, 0.2, { axis: 'x', seg: 6 });                          // axle
    s.box('wpn_steel', 0, 0.04, 0.09, 0.02, 0.012, 0.08, { rx: 0.35 }); s.sphere('wpn_rubber', 0, 0.018, 0.125, 0.014, { seg: 8, rings: 6 }); // tail skid
    s.cyl('wpn_black', 0.04, 0.14, 0.035, 0.0025, 0.1, { seg: 5 }); s.sphere('emit_red', 0.04, 0.192, 0.035, 0.004, { seg: 6, rings: 5 });
  });
  for (const [name, x] of [['wheelL', -0.108], ['wheelR', 0.108]]) {
    const w = new THREE.Group(); w.name = name; w.position.set(x, 0.062, 0);
    const g = mk((s) => {
      s.cyl('wpn_rubber', 0, 0, 0, 0.062, 0.034, { axis: 'x', seg: 14 });
      for (let i = 0; i < 10; i++) s.box('wpn_rubber', 0, Math.cos(i * PI / 5) * 0.062, Math.sin(i * PI / 5) * 0.062, 0.036, 0.008, 0.012, { rx: i * PI / 5 });
      s.cyl('wpn_metal', 0, 0, 0, 0.03, 0.038, { axis: 'x', seg: 8 });
      for (let i = 0; i < 4; i++) s.box('wpn_steel', 0, 0, 0, 0.04, 0.008, 0.09, { rx: i * PI / 4 });
    });
    while (g.children.length) w.add(g.children[0]);
    root.add(w);
  }
  root.name = 'drone';
  return root;
}

// opts: { lightGroup, own }
export function buildGadgetModel(materials, kind, opts = {}) {
  if (kind === 'drone') return buildDrone(materials, opts);
  const fn = G[kind];
  const b = new GeoBatch(), s = new Shape(b);
  if (fn) fn(s); else s.rbox('wpn_poly', 0, 0, 0, 0.1, 0.1, 0.1, 0.01);
  const g = b.buildDynamic(materials, opts.lightGroup || 'gadget', { own: !!opts.own });
  g.name = kind;
  return g;
}
