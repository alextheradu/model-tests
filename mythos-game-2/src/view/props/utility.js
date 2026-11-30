// Garage, basement, storage, recreation and the objective device.
import { PI, pick, rng, seedOf, plank, legs4, drawers } from './util.js';

const BIN_COLORS = ['plastic_blue', 'plastic_red', 'plastic_grey', 'plastic_green', 'plastic_yellow'];

function dumbbell(sh, x, y, z, s) {
  sh.cyl('chrome', x, y, z, 0.014, 0.3 * s, { axis: 'z', seg: 6 });
  for (const sz of [-1, 1]) sh.cyl('rubber', x, y, z + sz * 0.11 * s, 0.06 * s, 0.08 * s, { axis: 'z', seg: 8 });
}

export const utility = {
  // Procedural saloon car (the glTF m_car is the hero version). o.color = paint key
  car(sh, w, h, d, o) {
    const paint = pick(o, 'color', 'metal_blue'), hw = w / 2 - 0.09, L = d, wr = 0.34;
    const zf = L / 2, zb = -L / 2, ax = L * 0.3;
    // side profile (z, y) -> extruded across the width
    const body = [[zb, 0.32], [zb + 0.04, 0.66], [zb + 0.3, 0.78], [zb + L * 0.3, 0.82], [zf - L * 0.3, 0.8], [zf - 0.18, 0.7], [zf, 0.56], [zf, 0.3], [zf - 0.2, 0.22], [zb + 0.2, 0.22]];
    const cabin = [[zb + L * 0.14, 0.8], [zb + L * 0.27, h - 0.02], [zf - L * 0.42, h], [zf - L * 0.27, 0.8]];
    sh.extrude(paint, 0, 0, 0, body, hw * 2, { ry: -PI / 2, bevel: 0.07, curve: 4 });
    sh.extrude('glass_dark', 0, 0, 0, cabin, hw * 2 - 0.16, { ry: -PI / 2, bevel: 0.05 });
    // roof skin + pillars
    sh.rbox(paint, 0, h - 0.012, (cabin[1][0] + cabin[2][0]) / 2, hw * 2 - 0.22, 0.03, cabin[2][0] - cabin[1][0] - 0.04, 0.012, { seg: 1 });
    for (const sx of [-1, 1]) { sh.box(paint, sx * (hw - 0.085), 0.8 + (h - 0.8) / 2, (cabin[1][0] + cabin[2][0]) / 2 - 0.1, 0.03, h - 0.82, 0.07); sh.box('plastic_black', sx * (hw + 0.005), 0.5, 0.05, 0.012, 0.012, L * 0.5); }
    // wheels + arches
    for (const sx of [-1, 1]) for (const z of [ax, -ax]) {
      sh.cyl('plastic_black', sx * (hw - 0.02), wr, z, wr + 0.06, 0.2, { axis: 'x', seg: 16 });
      sh.cyl('rubber', sx * (hw + 0.04), wr, z, wr, 0.2, { axis: 'x', seg: 18 });
      sh.cyl('metal_brushed', sx * (hw + 0.141), wr, z, wr * 0.62, 0.012, { axis: 'x', seg: 14 });
      for (let k = 0; k < 5; k++) sh.box('metal_dark', sx * (hw + 0.148), wr, z, 0.006, wr * 1.1, 0.045, { rx: k * PI / 5 });
    }
    // lights, grille, plates, mirrors, handles
    for (const sx of [-1, 1]) {
      sh.rbox('emit_white', sx * (hw - 0.22), 0.6, zf - 0.03, 0.3, 0.07, 0.1, 0.02, { seg: 1 });
      sh.rbox('emit_red', sx * (hw - 0.2), 0.66, zb + 0.03, 0.32, 0.06, 0.08, 0.02, { seg: 1 });
      sh.rbox(paint, sx * (hw + 0.12), 0.86, zf - L * 0.3, 0.16, 0.08, 0.06, 0.02, { seg: 1 });
      for (const z of [0.25, -0.65]) sh.box('chrome', sx * (hw + 0.073), 0.68, z, 0.012, 0.02, 0.13);
      for (const z of [zf - L * 0.3 - 0.05, -0.2, zb + L * 0.25]) sh.box('plastic_black', sx * (hw + 0.071), 0.52, z, 0.004, 0.52, 0.008);
    }
    sh.box('laminate_black', 0, 0.42, zf - 0.005, hw * 1.1, 0.16, 0.04);
    for (let i = 0; i < 4; i++) sh.box('chrome', 0, 0.36 + i * 0.04, zf + 0.017, hw * 1.05, 0.008, 0.006);
    sh.box('plastic_white', 0, 0.42, zb - 0.002, 0.42, 0.11, 0.01); sh.box('plastic_black', 0, 0.27, 0, hw * 1.9, 0.1, L - 0.2);
  },

  workbench(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), top = pick(o, 'wood', 'wood_rough');
    plank(sh, top, 0, h - 0.03, 0, w, 0.06, d, 0.006);
    legs4(sh, 'metal_dark', w, d, h - 0.06, 0.05, 0.05);
    for (const sz of [-1, 1]) sh.box('metal_dark', 0, 0.2, sz * (d / 2 - 0.05), w - 0.1, 0.04, 0.04);
    plank(sh, 'wood_pale', 0, 0.23, 0, w - 0.12, 0.02, d - 0.12, 0.002);
    sh.box('metal_dark', 0, h - 0.1, d / 2 - 0.05, w - 0.1, 0.06, 0.03);
    drawers(sh, 'metal_red', -w / 2 + 0.08, -w / 2 + 0.55, h - 0.24, h - 0.07, d / 2 - 0.03, [1], { handle: 'strip' });
    // vise, toolbox, loose tools
    sh.rbox('metal_blue', w / 2 - 0.2, h + 0.06, d / 2 - 0.12, 0.12, 0.12, 0.2, 0.01, { seg: 1 }); sh.box('steel', w / 2 - 0.2, h + 0.11, d / 2 - 0.02, 0.14, 0.06, 0.02); sh.box('steel', w / 2 - 0.2, h + 0.11, d / 2 + 0.04, 0.14, 0.06, 0.02);
    sh.cyl('steel', w / 2 - 0.2, h + 0.07, d / 2 + 0.1, 0.01, 0.14, { axis: 'z', seg: 6 }); sh.cyl('steel', w / 2 - 0.2, h + 0.07, d / 2 + 0.17, 0.006, 0.16, { seg: 5 });
    sh.rbox('plastic_red', -w * 0.22, h + 0.09, -d * 0.18, 0.42, 0.18, 0.2, 0.02, { seg: 1 }); sh.box('plastic_black', -w * 0.22, h + 0.19, -d * 0.18, 0.2, 0.025, 0.03);
    sh.box('steel', 0.1, h + 0.006, 0.05 + R() * 0.05, 0.24, 0.012, 0.025, { ry: R() }); sh.cyl('plastic_yellow', 0.28, h + 0.014, -0.1, 0.014, 0.2, { axis: 'x', seg: 6, ry: R() * 2 });
    for (let i = 0; i < 3; i++) sh.cyl(['metal_white', 'metal_blue', 'metal_dark'][i], w * 0.12 + i * 0.13, 0.24 + 0.09, -d * 0.1, 0.055, 0.14 + i * 0.02, { seg: 10 });
    sh.rbox('cardboard', -w * 0.25, 0.24 + 0.13, 0, 0.4, 0.26, 0.34, 0.006, { seg: 1 });
  },

  tool_chest(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_red');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { sh.cyl('rubber', sx * (w / 2 - 0.06), 0.04, sz * (d / 2 - 0.06), 0.04, 0.03, { axis: 'x', seg: 10 }); sh.box('steel', sx * (w / 2 - 0.06), 0.085, sz * (d / 2 - 0.06), 0.05, 0.02, 0.06); }
    sh.rbox(c, 0, 0.1 + (h - 0.1) / 2, -0.008, w, h - 0.1, d - 0.016, 0.01, { seg: 1 });
    drawers(sh, c, -w / 2 + 0.02, w / 2 - 0.02, 0.12, h - 0.03, d / 2 - 0.016, [0.6, 0.6, 0.8, 0.8, 1.2, 1.5], { handle: 'strip', hmat: 'metal_brushed', t: 0.012 });
    sh.box('rubber_floor', 0, h + 0.003, 0, w - 0.03, 0.006, d - 0.04);
    sh.cyl('steel', w / 2 + 0.02, h * 0.75, 0, 0.012, d * 0.6, { axis: 'z', seg: 6 });
  },

  // Storage racking with seeded contents.
  shelf_metal(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), fr = pick(o, 'frame', 'metal_dark'), n = Math.max(3, Math.round(h / 0.45));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.box(fr, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0.04, h, 0.04);
    for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - 0.02), h * 0.5, 0, 0.006, 0.03, d * 1.3, { rx: 0.9 });
    for (let i = 0; i < n; i++) {
      const y = 0.12 + (h - 0.2) * i / (n - 1);
      sh.box(pick(o, 'shelf', 'wood_pale'), 0, y, 0, w - 0.02, 0.022, d - 0.02);
      for (const sz of [-1, 1]) sh.box(fr, 0, y - 0.02, sz * (d / 2 - 0.012), w - 0.08, 0.04, 0.012);
      if (i === n - 1 && R() < 0.4) continue;
      let x = -w / 2 + 0.08; const maxH = Math.min(0.36, (h - 0.2) / (n - 1) - 0.07);
      while (x < w / 2 - 0.2) {
        const r = R(), bw = 0.2 + R() * 0.22, bh = maxH * (0.5 + R() * 0.5);
        if (x + bw > w / 2 - 0.05) break;
        if (r < 0.4) { sh.rbox('cardboard', x + bw / 2, y + 0.011 + bh / 2, (R() - 0.5) * 0.04, bw, bh, d * 0.78, 0.005, { seg: 1 }); sh.box('paper', x + bw / 2, y + 0.011 + bh + 0.001, 0, 0.05, 0.002, d * 0.78); }
        else if (r < 0.7) { const c = BIN_COLORS[(R() * 5) | 0]; sh.rbox(c, x + bw / 2, y + 0.011 + bh * 0.4, 0, bw, bh * 0.8, d * 0.8, 0.015, { seg: 1 }); sh.rbox('plastic_grey', x + bw / 2, y + 0.011 + bh * 0.82, 0, bw + 0.012, 0.03, d * 0.82, 0.01, { seg: 1 }); }
        else if (r < 0.9) { for (let k = 0; k < 2; k++) { sh.cyl(['metal_white', 'metal_blue', 'metal_red', 'steel'][(R() * 4) | 0], x + 0.08 + k * 0.16, y + 0.011 + 0.09, (R() - 0.5) * 0.1, 0.07, 0.18, { seg: 10 }); } }
        x += bw + 0.03 + R() * 0.08;
      }
    }
  },

  crate(sh, w, h, d, o) {
    const m = pick(o, 'wood', 'wood_rough'), fr = pick(o, 'frame', 'wood_pale'), t = 0.022, b = 0.07;
    sh.box(m, 0, h / 2, 0, w - t * 2, h - t * 2, d - t * 2);
    for (const sy of [-1, 1]) { for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - b / 2), h / 2 + sy * (h / 2 - b / 2), 0, b, b, d); for (const sz of [-1, 1]) sh.box(fr, 0, h / 2 + sy * (h / 2 - b / 2), sz * (d / 2 - b / 2), w - b * 2, b, b); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.box(fr, sx * (w / 2 - b / 2), h / 2, sz * (d / 2 - b / 2), b, h - b * 2, b);
    const dl = Math.hypot(w - b * 2, h - b * 2), a = Math.atan2(h - b * 2, w - b * 2);
    for (const sz of [-1, 1]) sh.box(fr, 0, h / 2, sz * (d / 2 - t / 2), dl, b * 0.8, t, { rz: sz * a });
    for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - t / 2), h / 2, 0, t, b * 0.8, Math.hypot(d - b * 2, h - b * 2), { rx: sx * Math.atan2(h - b * 2, d - b * 2) });
  },

  cardboard_box(sh, w, h, d, o) {
    sh.rbox('cardboard', 0, h / 2, 0, w, h, d, 0.006, { seg: 1 });
    sh.box('paper', 0, h + 0.0006, 0, w + 0.002, 0.002, 0.055); sh.box('paper', 0, h * 0.88, d / 2 + 0.0006, 0.055, h * 0.24, 0.002); sh.box('paper', 0, h * 0.88, -d / 2 - 0.0006, 0.055, h * 0.24, 0.002);
    sh.box('laminate_white', -w * 0.22, h * 0.45, d / 2 + 0.0008, w * 0.26, h * 0.26, 0.002);
    if (pick(o, 'open', false)) for (const sx of [-1, 1]) sh.box('cardboard', sx * (w / 2 + 0.06), h + 0.05, 0, w * 0.5, 0.004, d, { rz: sx * 0.9 });
  },

  barrel(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_blue'), r = Math.min(w, d) / 2;
    const p = [[r * 0.94, 0], [r * 0.97, 0.012], [r * 0.97, h * 0.3], [r, h * 0.32], [r, h * 0.35], [r * 0.97, h * 0.37], [r * 0.97, h * 0.63], [r, h * 0.65], [r, h * 0.68], [r * 0.97, h * 0.7], [r * 0.97, h - 0.012], [r, h - 0.006], [r, h], [r * 0.93, h], [r * 0.93, h - 0.022], [0, h - 0.022]];
    sh.lathe(c, 0, 0, 0, p, { seg: 18 });
    sh.cyl('steel', r * 0.5, h - 0.016, 0, 0.035, 0.014, { seg: 8 }); sh.cyl('steel', -r * 0.45, h - 0.018, r * 0.2, 0.018, 0.01, { seg: 6 });
    if (pick(o, 'label', true)) sh.cyl('hazard', 0, h * 0.5, 0, r * 0.975, h * 0.1, { seg: 18, open: true });
  },

  tires(sh, w, h, d, o) {
    const r = Math.min(w, d) / 2, tube = h / 6, n = 3;
    for (let i = 0; i < n; i++) { const y = tube + i * tube * 2, ox = (i === 1 ? 0.02 : 0), oz = (i === 2 ? -0.015 : 0); sh.torus('rubber', ox, y, oz, r - tube, tube, { axis: 'y', seg: 20, tseg: 8 }); sh.cyl('rubber', ox, y, oz, r - tube * 0.55, tube * 1.7, { seg: 20, open: true }); }
  },

  pallet(sh, w, h, d, o) {
    const m = 'wood_rough', bt = 0.022, n = 6;
    for (const sz of [-1, 0, 1]) plank(sh, m, 0, h / 2, sz * (d / 2 - 0.05), w, h - bt * 2, 0.09, 0.002);
    for (let i = 0; i < n; i++) sh.box(m, -w / 2 + 0.06 + (w - 0.12) * i / (n - 1), h - bt / 2, 0, 0.11, bt, d);
    for (const sx of [-1, 0, 1]) sh.box(m, sx * (w / 2 - 0.06), bt / 2, 0, 0.11, bt, d);
  },

  washer(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_white'), zf = d / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl('plastic_black', sx * (w / 2 - 0.06), 0.012, sz * (d / 2 - 0.06), 0.025, 0.024, { seg: 8 });
    sh.rbox(c, 0, 0.024 + (h - 0.024) / 2, 0, w, h - 0.024, d, 0.018);
    sh.torus('chrome', 0, h * 0.44, zf + 0.004, w * 0.3, 0.022, { seg: 22, tseg: 6 });
    sh.cyl('glass_dark', 0, h * 0.44, zf + 0.006, w * 0.285, 0.012, { axis: 'z', seg: 22 });
    sh.box('chrome', w * 0.34, h * 0.44, zf + 0.022, 0.03, 0.09, 0.02);
    sh.box('plastic_grey', 0, h - 0.07, zf + 0.002, w - 0.03, 0.1, 0.004);
    sh.cyl('chrome', w * 0.2, h - 0.07, zf + 0.016, 0.03, 0.028, { axis: 'z', seg: 14 });
    sh.box('emit_screen', -w * 0.02, h - 0.07, zf + 0.005, 0.1, 0.035, 0.002);
    sh.rbox(c, -w * 0.3, h - 0.07, zf + 0.006, w * 0.26, 0.07, 0.008, 0.004, { seg: 1 });
    sh.box('plastic_grey', 0, 0.07, zf + 0.002, w * 0.3, 0.05, 0.004);
  },

  water_heater(sh, w, h, d, o) {
    const r = Math.min(w, d) / 2 - 0.01, c = pick(o, 'color', 'metal_white');
    sh.cyl('metal_dark', 0, 0.04, 0, r * 0.92, 0.08, { seg: 14 });
    sh.lathe(c, 0, 0.08, 0, [[r * 0.96, 0], [r, 0.02], [r, h - 0.22], [r * 0.9, h - 0.14], [r * 0.5, h - 0.09], [0, h - 0.08]], { seg: 18 });
    for (const y of [0.5, h - 0.45]) sh.cyl('steel', 0, y, 0, r + 0.004, 0.016, { seg: 18, open: true });
    // controls, relief valve, pipework
    sh.rbox('plastic_grey', 0, 0.36, r + 0.02, 0.16, 0.2, 0.06, 0.012, { seg: 1 }); sh.cyl('plastic_red', 0.03, 0.4, r + 0.055, 0.02, 0.014, { axis: 'z', seg: 8 }); sh.box('emit_green', -0.04, 0.42, r + 0.052, 0.01, 0.01, 0.004);
    sh.box('hazard', 0, h * 0.62, r + 0.002, 0.12, 0.08, 0.002);
    for (const sx of [-1, 1]) { sh.cyl('copper', sx * r * 0.45, h + 0.05, 0, 0.014, 0.3, { seg: 8 }); sh.cyl('brass', sx * r * 0.45, h - 0.07, 0, 0.022, 0.03, { seg: 8 }); }
    sh.tube('copper', [[r * 0.45, h + 0.2, 0], [r * 0.45, h + 0.24, -0.03], [r * 0.45, h + 0.24, -r - 0.0]], 0.014, { seg: 8, rseg: 6 });
    sh.tube('copper', [[r - 0.01, h - 0.3, 0.02], [r + 0.05, h - 0.3, 0.02], [r + 0.06, h - 0.36, 0.02], [r + 0.06, 0.2, 0.02]], 0.009, { seg: 12, rseg: 5 });
  },

  wine_rack(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), wd = pick(o, 'wood', 'wood_walnut'), t = 0.02;
    sh.box(wd, 0, h / 2, -d / 2 + 0.006, w, h, 0.012);
    for (const sx of [-1, 1]) sh.box(wd, sx * (w / 2 - t / 2), h / 2, 0, t, h, d);
    sh.box(wd, 0, h - t / 2, 0, w, t, d); sh.box(wd, 0, 0.04, 0, w, 0.08, d - 0.02);
    const cols = Math.max(3, Math.round(w / 0.2)), rows = Math.max(4, Math.round((h - 0.1) / 0.2)), cw = (w - t * 2) / cols, ch = (h - 0.1 - t) / rows;
    for (let i = 1; i < cols; i++) sh.box(wd, -w / 2 + t + cw * i, 0.08 + (h - 0.1) / 2, 0, 0.012, h - 0.1 - t, d - 0.03);
    for (let j = 1; j < rows; j++) sh.box(wd, 0, 0.08 + ch * j, 0, w - t * 2, 0.012, d - 0.03);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (R() < 0.38) continue;
      const x = -w / 2 + t + cw * (i + 0.5), y = 0.08 + ch * j + 0.052;
      sh.cyl('glass_dark', x, y, -0.02, 0.04, d - 0.1, { axis: 'z', seg: 8 });
      sh.cyl(R() < 0.5 ? 'brass' : 'metal_red', x, y, d / 2 - 0.035, 0.016, 0.07, { axis: 'z', seg: 6 });
    }
  },

  pool_table(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), felt = pick(o, 'felt', 'fabric_green'), R = rng(seedOf(sh, o)), rail = 0.12;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl(wd, sx * (w / 2 - 0.22), (h - 0.26) / 2, sz * (d / 2 - 0.2), 0.05, h - 0.26, { seg: 8, rTop: 0.085 });
    sh.rbox(wd, 0, h - 0.17, 0, w - 0.1, 0.2, d - 0.1, 0.02, { seg: 1 });
    sh.box(felt, 0, h - 0.045, 0, w - rail * 2 + 0.02, 0.02, d - rail * 2 + 0.02);
    for (const sz of [-1, 1]) { plank(sh, wd, 0, h - 0.03, sz * (d / 2 - rail / 2), w, 0.06, rail, 0.012); sh.box(felt, 0, h - 0.022, sz * (d / 2 - rail - 0.012), w - rail * 2 - 0.12, 0.03, 0.03, { rx: sz * 0.35 }); }
    for (const sx of [-1, 1]) { sh.rbox(wd, sx * (w / 2 - rail / 2), h - 0.03, 0, rail, 0.06, d - rail * 2, 0.012, { seg: 1 }); sh.box(felt, sx * (w / 2 - rail - 0.012), h - 0.022, 0, 0.03, 0.03, d - rail * 2 - 0.12, { rz: -sx * 0.35 }); }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) sh.cyl('laminate_black', sx * (w / 2 - rail + 0.01), h - 0.032, sz * (d / 2 - rail + (sx === 0 ? -0.01 : 0.01)), 0.055, 0.006, { seg: 12 });
    // rack of balls, cue ball, cue
    const cols = ['plastic_yellow', 'plastic_blue', 'plastic_red', 'paint_navy', 'plastic_orange', 'plastic_green', 'paint_terra', 'laminate_black', 'plastic_yellow', 'plastic_red'], br = 0.0286, by = h - 0.035 + br;
    let k = 0; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) sh.sphere(cols[k++ % cols.length], w * 0.2 + row * br * 1.74, by, (i - row / 2) * br * 2.02, br, { seg: 8, rings: 6 });
    sh.sphere('plastic_white', -w * 0.25 + R() * 0.1, by, (R() - 0.5) * 0.3, br, { seg: 8, rings: 6 });
    sh.cyl('wood_pale', -w * 0.1, h + 0.004, d * 0.22, 0.006, 1.4, { axis: 'x', seg: 6, rTop: 0.013, ry: 0.25 });
  },

  // Home bar: customer side faces +Z. o.wood, o.top
  bar_counter(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), top = pick(o, 'top', 'marble_dark'), R = rng(seedOf(sh, o));
    sh.box('laminate_black', 0, 0.05, 0, w - 0.06, 0.1, d - 0.12);
    sh.box(wd, 0, 0.1 + (h - 0.15) / 2, 0.02, w, h - 0.15, d - 0.2);
    const n = Math.round(w / 0.14);
    for (let i = 0; i < n; i++) sh.rbox(wd, -w / 2 + w * (i + 0.5) / n, 0.1 + (h - 0.15) / 2, d / 2 - 0.075, w / n - 0.012, h - 0.17, 0.022, 0.006, { seg: 1 });
    sh.rbox(top, 0, h - 0.025, 0.01, w + 0.06, 0.05, d + 0.02, 0.01, { seg: 1 });
    sh.cyl('brass', 0, 0.2, d / 2 - 0.0, 0.016, w - 0.1, { axis: 'x', seg: 8 });
    for (const sx of [-1, 0, 1]) sh.box('brass', sx * (w / 2 - 0.12), 0.2, d / 2 - 0.035, 0.014, 0.014, 0.07);
    // back bar shelf + bottles and glasses on top
    sh.box(wd, 0, h * 0.5, -d / 2 + 0.13, w - 0.06, 0.02, 0.24);
    const bm = ['glass_dark', 'glass', 'glass_frost', 'copper'];
    for (let i = 0; i < 5; i++) { const x = -w * 0.38 + i * 0.11, bh = 0.22 + R() * 0.08; sh.cyl(bm[(R() * 4) | 0], x, h + bh / 2, -d * 0.2, 0.034, bh, { seg: 8 }); sh.cyl('laminate_black', x, h + bh + 0.03, -d * 0.2, 0.012, 0.06, { seg: 6 }); }
    for (let i = 0; i < 3; i++) sh.cyl('glass', w * 0.2 + i * 0.09, h + 0.05, 0.02 + (i % 2) * 0.06, 0.032, 0.1, { seg: 8, open: true });
  },

  gym_bench(sh, w, h, d, o) {
    const m = 'metal_black', pad = pick(o, 'pad', 'leather_black');
    for (const sz of [-1, 1]) { sh.box(m, 0, 0.02, sz * (d / 2 - 0.1), w * 0.9, 0.04, 0.05); sh.box(m, 0, (h - 0.1) / 2, sz * (d / 2 - 0.1), 0.05, h - 0.1, 0.05); }
    sh.box(m, 0, h - 0.12, 0, 0.06, 0.05, d - 0.2);
    sh.rbox(pad, 0, h - 0.045, 0, w * 0.5, 0.09, d, 0.03);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.box('rubber', sx * w * 0.42, 0.012, sz * (d / 2 - 0.1), 0.06, 0.024, 0.07);
  },

  weight_rack(sh, w, h, d, o) {
    const m = 'metal_black';
    for (const sx of [-1, 1]) { sh.box(m, sx * (w / 2 - 0.03), h / 2, -d * 0.12, 0.05, h, 0.05, { rx: -0.22 }); sh.box(m, sx * (w / 2 - 0.03), 0.02, 0, 0.06, 0.04, d); }
    for (let t = 0; t < 3; t++) {
      const y = 0.22 + t * (h - 0.3) / 2, z = d * 0.2 - t * d * 0.2;
      for (const dz of [-0.09, 0.09]) sh.box(m, 0, y, z + dz, w - 0.06, 0.025, 0.025);
      const n = 5; for (let i = 0; i < n; i++) dumbbell(sh, -w / 2 + 0.13 + (w - 0.26) * i / (n - 1), y + 0.065, z, 0.75 + t * 0.12 + (i % 2) * 0.06);
    }
  },

  // Running deck along Z, console and uprights at the -Z end.
  treadmill(sh, w, h, d, o) {
    const pl = 'plastic_black', gy = 'polymer_grey';
    sh.rbox(gy, 0, 0.11, 0.06, w, 0.14, d - 0.12, 0.03, { seg: 1 });
    sh.box('rubber', 0, 0.185, 0.14, w - 0.2, 0.012, d - 0.44);
    for (const sx of [-1, 1]) sh.box(pl, sx * (w / 2 - 0.045), 0.19, 0.14, 0.09, 0.02, d - 0.4);
    sh.rbox(pl, 0, 0.18, -d / 2 + 0.22, w - 0.04, 0.2, 0.4, 0.05);
    for (const sx of [-1, 1]) { sh.box(gy, sx * (w / 2 - 0.07), 0.2 + (h - 0.35) / 2, -d / 2 + 0.2, 0.06, h - 0.3, 0.08, { rx: 0.1 }); sh.cyl(pl, sx * (w / 2 - 0.07), h - 0.28, -d / 2 + 0.5, 0.02, 0.5, { axis: 'z', seg: 8 }); }
    sh.rbox(pl, 0, h - 0.13, -d / 2 + 0.16, w - 0.06, 0.24, 0.07, 0.02, { seg: 1, rx: -0.45 });
    sh.box('emit_screen', 0, h - 0.115, -d / 2 + 0.196, w * 0.45, 0.13, 0.004, { rx: -0.45 });
    sh.cyl(pl, 0, h - 0.27, -d / 2 + 0.26, 0.018, w - 0.14, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) sh.cyl(pl, sx * (w / 2 - 0.03), 0.04, d / 2 - 0.1, 0.04, 0.03, { axis: 'x', seg: 10 });
  },

  // Service pipes (run length = w). Hang them under a ceiling or along a wall.
  pipes(sh, w, h, d, o) {
    const mats = [pick(o, 'a', 'copper'), pick(o, 'b', 'steel'), pick(o, 'c', 'metal_red')], rs = [0.025, 0.04, 0.03], n = pick(o, 'n', 3);
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * (d / n), y = h * 0.42;
      sh.cyl(mats[i % 3], 0, y, z, rs[i % 3], w, { axis: 'x', seg: 8 });
      for (let x = -w / 2 + 0.7; x < w / 2 - 0.2; x += 1.4) sh.cyl('metal_dark', x, y, z, rs[i % 3] + 0.012, 0.03, { axis: 'x', seg: 8 });
    }
    for (let x = -w / 2 + 0.35; x < w / 2; x += 1.2) { sh.box('metal_dark', x, h * 0.42 - 0.05, 0, 0.03, 0.012, d); for (const sz of [-1, 1]) sh.box('metal_dark', x, h * 0.42 + (h * 0.58) / 2 - 0.05, sz * (d / 2 - 0.006), 0.012, h * 0.58 + 0.1, 0.012); }
    if (pick(o, 'valve', true)) { sh.cyl('metal_red', w * 0.2, h * 0.42 + 0.08, (2 - (n - 1) / 2) * (d / n) * (n > 2 ? 1 : 0), 0.05, 0.012, { seg: 10 }); sh.cyl('steel', w * 0.2, h * 0.42 + 0.04, (2 - (n - 1) / 2) * (d / n) * (n > 2 ? 1 : 0), 0.008, 0.08, { seg: 5 }); }
  },

  // Rectangular ventilation duct (run length = w), hung from the ceiling.
  duct(sh, w, h, d, o) {
    const m = pick(o, 'color', 'steel'), dh = h * 0.8;
    sh.box(m, 0, dh / 2, 0, w, dh, d);
    for (let x = -w / 2; x <= w / 2 + 0.01; x += Math.min(1.2, w)) sh.box(m, Math.max(-w / 2 + 0.02, Math.min(w / 2 - 0.02, x)), dh / 2, 0, 0.04, dh + 0.04, d + 0.04);
    for (let x = -w / 2 + 0.6; x < w / 2; x += 1.2) { for (const sz of [-1, 1]) sh.box('metal_dark', x, dh + (h - dh) / 2, sz * (d / 2 - 0.02), 0.012, h - dh + 0.04, 0.012); sh.box('metal_dark', x, -0.006, 0, 0.03, 0.012, d + 0.03); }
    if (pick(o, 'vent', true)) { sh.box('metal_white', 0, -0.006, 0, 0.5, 0.012, d * 0.7); for (let i = 0; i < 6; i++) sh.box('metal_dark', -0.2 + i * 0.08, -0.014, 0, 0.012, 0.006, d * 0.6, { rz: 0.5 }); }
  },

  // The objective: a ruggedised signal relay / server console. Front faces +Z.
  relay_core(sh, w, h, d, o) {
    const body = 'gunmetal', dark = 'metal_black', zf = d / 2;
    // skid base with forklift slots
    sh.rbox('metal_dark', 0, 0.05, 0, w, 0.1, d, 0.012, { seg: 1 });
    for (const sx of [-1, 1]) sh.box('laminate_black', sx * w * 0.24, 0.045, zf - 0.02, w * 0.2, 0.05, 0.06);
    sh.box('hazard', 0, 0.092, zf + 0.001, w * 0.9, 0.016, 0.004);
    // main chassis + protective roll frame
    const cy0 = 0.1, ch = h * 0.62;
    sh.rbox(body, 0, cy0 + ch / 2, -0.02, w - 0.1, ch, d - 0.12, 0.018, { seg: 1 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) sh.cyl('steel', sx * (w / 2 - 0.03), cy0 + (ch + 0.06) / 2, sz * (d / 2 - 0.035), 0.016, ch + 0.06, { seg: 8 });
      sh.cyl('steel', sx * (w / 2 - 0.03), cy0 + ch + 0.06, 0, 0.016, d - 0.07, { axis: 'z', seg: 8 });
      sh.rbox('rubber', sx * (w / 2 - 0.03), cy0 + ch * 0.55, zf - 0.035, 0.05, 0.16, 0.05, 0.02, { seg: 1 });      // carry grips
    }
    // front: three rack modules with LED rows, vents and a glowing core window
    const fz = zf - 0.078, fw = w - 0.2;
    sh.box(dark, 0, cy0 + ch / 2, fz, fw, ch - 0.06, 0.012);
    const leds = ['emit_green', 'emit_amber', 'emit_blue', 'emit_green'];
    for (let m = 0; m < 3; m++) {
      const y = cy0 + 0.08 + m * (ch - 0.1) / 3, mh = (ch - 0.1) / 3 - 0.02;
      sh.rbox('polymer_grey', -fw * 0.2, y + mh / 2, fz + 0.01, fw * 0.56, mh, 0.014, 0.004, { seg: 1 });
      sh.box('acoustic', -fw * 0.3, y + mh * 0.35, fz + 0.018, fw * 0.3, mh * 0.45, 0.002);
      for (let i = 0; i < 6; i++) sh.box(leds[(i + m) % 4], -fw * 0.44 + i * 0.022, y + mh * 0.8, fz + 0.019, 0.01, 0.01, 0.004);
      for (let i = 0; i < 3; i++) sh.cyl('steel', fw * 0.0 + i * 0.03, y + mh * 0.3, fz + 0.022, 0.008, 0.012, { axis: 'z', seg: 6 });
      for (const sx of [-1, 1]) sh.box('steel', -fw * 0.2 + sx * fw * 0.265, y + mh / 2, fz + 0.022, 0.008, mh * 0.6, 0.014);
    }
    const cx = fw * 0.3, ccy = cy0 + ch / 2;
    sh.cyl('steel', cx, ccy, fz + 0.012, 0.1, 0.02, { axis: 'z', seg: 20 });
    sh.cyl('emit_blue', cx, ccy, fz + 0.016, 0.075, 0.016, { axis: 'z', seg: 20 });
    sh.cyl('glass_dark', cx, ccy, fz + 0.026, 0.085, 0.004, { axis: 'z', seg: 20 });
    for (let k = 0; k < 3; k++) sh.box('steel', cx, ccy, fz + 0.03, 0.012, 0.19, 0.006, { rz: k * PI / 3 });
    sh.box('hazard', cx, cy0 + 0.07, fz + 0.008, 0.2, 0.03, 0.002); sh.box('emit_red', cx, cy0 + ch - 0.07, fz + 0.01, 0.05, 0.016, 0.004);
    // sloped operator console with display + keypad
    const ky = cy0 + ch;
    sh.group({ x: 0, y: ky, z: 0.02, rx: -0.5 }, (g) => {
      g.rbox(body, 0, 0.13, 0, w - 0.16, 0.26, 0.07, 0.012, { seg: 1 });
      g.box('emit_screen', -w * 0.12, 0.14, 0.037, w * 0.42, 0.18, 0.003);
      g.box('laminate_black', w * 0.24, 0.14, 0.037, w * 0.2, 0.18, 0.003);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.box(r === 0 && c === 2 ? 'emit_amber' : 'polymer_grey', w * 0.24 - 0.05 + c * 0.05, 0.19 - r * 0.05, 0.041, 0.03, 0.03, 0.006);
    });
    sh.box(body, 0, ky + 0.02, -d * 0.2, w - 0.16, 0.04, d * 0.4);
    // antenna mast, patch array and beacon
    sh.cyl('steel', -w * 0.3, ky + 0.04 + (h - ky - 0.04) / 2, -d * 0.25, 0.012, h - ky - 0.04, { seg: 6 });
    sh.sphere('emit_red', -w * 0.3, h - 0.012, -d * 0.25, 0.018, { seg: 8, rings: 6 });
    sh.rbox('polymer_grey', w * 0.22, ky + 0.16, -d * 0.28, 0.2, 0.24, 0.03, 0.008, { seg: 1, rx: -0.15 });
    sh.cyl('steel', w * 0.22, ky + 0.06, -d * 0.27, 0.012, 0.08, { seg: 6 });
    sh.cyl('metal_black', -w * 0.05, ky + 0.07, -d * 0.25, 0.03, 0.06, { seg: 10 }); sh.cyl('emit_green', -w * 0.05, ky + 0.104, -d * 0.25, 0.022, 0.008, { seg: 10 });
    // cable looms spilling to the floor at the back
    const bz = -d / 2 + 0.04;
    sh.tube('plastic_black', [[-w * 0.2, cy0 + ch * 0.7, bz], [-w * 0.24, cy0 + ch * 0.4, bz - 0.07], [-w * 0.3, 0.06, bz - 0.06], [-w * 0.5, 0.025, bz - 0.02]], 0.018, { seg: 12, rseg: 6 });
    sh.tube('plastic_orange', [[w * 0.05, cy0 + ch * 0.75, bz], [w * 0.02, cy0 + ch * 0.35, bz - 0.08], [w * 0.1, 0.05, bz - 0.07], [w * 0.42, 0.02, bz - 0.04]], 0.012, { seg: 12, rseg: 5 });
    sh.tube('plastic_yellow', [[w * 0.25, cy0 + ch * 0.6, bz], [w * 0.3, cy0 + ch * 0.3, bz - 0.06], [w * 0.28, 0.04, bz - 0.05]], 0.01, { seg: 10, rseg: 5 });
    for (const sx of [-1, 1]) sh.box('acoustic', sx * (w / 2 - 0.049), cy0 + ch * 0.4, -0.02, 0.004, ch * 0.5, d * 0.5);
  },
};
