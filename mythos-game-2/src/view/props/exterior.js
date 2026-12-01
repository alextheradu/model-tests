// Garden, patio, roof and street furniture.
import { PI, pick, rng, seedOf, plank, legs4, doors, blob, frustum } from './util.js';

export const exterior = {
  // Deciduous tree: collider is only the trunk. o.leaves material key.
  tree(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), lf = pick(o, 'leaves', 'leaves'), th = h * 0.48, cr = Math.min(w, d) / 2;
    sh.cyl('bark', 0, th / 2, 0, 0.2, th, { seg: 9, rTop: 0.12, rz: 0.02 });
    sh.cyl('bark', 0, 0.12, 0, 0.3, 0.24, { seg: 9, rTop: 0.2 });
    const tips = [];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + R() * 0.8, tilt = 0.5 + R() * 0.35, len = h * (0.2 + R() * 0.1), y0 = th * (0.78 + R() * 0.2);
      const dx = Math.cos(a) * Math.sin(tilt), dz = Math.sin(a) * Math.sin(tilt), dy = Math.cos(tilt);
      sh.cyl('bark', dx * len / 2, y0 + dy * len / 2, dz * len / 2, 0.075, len, { seg: 6, rTop: 0.035, ry: -a, rz: -tilt });
      tips.push([dx * len, y0 + dy * len, dz * len]);
    }
    sh.cyl('bark', 0, th + h * 0.1, 0, 0.11, h * 0.2, { seg: 6, rTop: 0.04 });
    // canopy: a big core, a clump on each branch tip, then filler clumps
    blob(sh, lf, 0, h * 0.72, 0, cr * 0.72, h * 0.22, cr * 0.72, 0, 2, R() * 6);
    tips.forEach((t, i) => blob(sh, lf, t[0] * 1.15, t[1] + 0.25, t[2] * 1.15, cr * (0.42 + R() * 0.12), h * (0.11 + R() * 0.04), cr * (0.42 + R() * 0.12), (i + 1) % 4, 2, R() * 6));
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.8 + R(), rr = cr * (0.4 + R() * 0.2); blob(sh, lf, Math.cos(a) * rr, h * (0.78 + R() * 0.12), Math.sin(a) * rr, cr * 0.36, h * 0.1, cr * 0.36, i % 4, 1, R() * 6); }
  },

  bush(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), m = pick(o, 'leaves', 'hedge');
    blob(sh, m, 0, h * 0.5, 0, w * 0.42, h * 0.52, d * 0.42, 0, 2, R() * 6);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); blob(sh, m, Math.cos(a) * w * 0.26, h * (0.34 + R() * 0.16), Math.sin(a) * d * 0.26, w * 0.28, h * 0.34, d * 0.28, (i + 1) % 4, 1, R() * 6); }
  },

  // Clipped hedge (run length = w).
  hedge(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), m = pick(o, 'leaves', 'hedge');
    sh.rbox(m, 0, h / 2 - 0.02, 0, w, h - 0.04, d, 0.09);
    const n = Math.max(2, Math.round(w / 0.7));
    for (let i = 0; i < n; i++) blob(sh, m, -w / 2 + w * (i + 0.5) / n + (R() - 0.5) * 0.15, h - 0.16 + R() * 0.05, (R() - 0.5) * 0.08, w / n * 0.62, 0.2 + R() * 0.05, d * 0.52, i % 4, 1, R() * 6);
  },

  // Trough planter with shrubs. o.shell material key
  planter(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), c = pick(o, 'shell', 'concrete_dark'), t = 0.05;
    sh.box(c, 0, 0.03, 0, w - 0.06, 0.06, d - 0.06);
    for (const sz of [-1, 1]) sh.rbox(c, 0, h / 2, sz * (d / 2 - t / 2), w, h, t, 0.01, { seg: 1 });
    for (const sx of [-1, 1]) sh.rbox(c, sx * (w / 2 - t / 2), h / 2, 0, t, h, d - t * 2, 0.01, { seg: 1 });
    sh.box('soil', 0, h - 0.06, 0, w - t * 2, 0.04, d - t * 2);
    const n = Math.max(2, Math.round(w / 0.4));
    for (let i = 0; i < n; i++) { const x = -w / 2 + w * (i + 0.5) / n; blob(sh, i % 2 ? 'hedge' : 'leaves', x, h + 0.1 + R() * 0.06, (R() - 0.5) * 0.06, 0.2, 0.2 + R() * 0.08, d * 0.42, i % 4, 1, R() * 6); }
  },

  patio_table(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'metal_black'), top = pick(o, 'top', 'wood_deck'), r = Math.min(w, d) / 2;
    sh.cyl(top, 0, h - 0.018, 0, r, 0.036, { seg: 24 });
    sh.cyl(m, 0, h - 0.045, 0, r * 0.5, 0.02, { seg: 14 });
    sh.cyl(m, 0, h / 2, 0, 0.035, h - 0.06, { seg: 10 });
    for (let k = 0; k < 4; k++) sh.box(m, Math.cos(k * PI / 2 + 0.78) * r * 0.36, 0.02, Math.sin(k * PI / 2 + 0.78) * r * 0.36, r * 0.75, 0.035, 0.05, { ry: -(k * PI / 2 + 0.78) });
  },

  patio_chair(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'metal_black'), f = pick(o, 'fabric', 'canvas_tan'), sy = 0.42;
    for (const sx of [-1, 1]) {
      sh.box(m, sx * (w / 2 - 0.02), sy / 2, d / 2 - 0.04, 0.025, sy, 0.025);
      sh.box(m, sx * (w / 2 - 0.02), h / 2, -d / 2 + 0.04, 0.025, h, 0.025, { rx: -0.08 });
      sh.box(m, sx * (w / 2 - 0.02), sy + 0.2, 0, 0.03, 0.025, d - 0.06);          // arm
      sh.box(m, sx * (w / 2 - 0.02), sy - 0.02, 0, 0.025, 0.025, d - 0.08);
    }
    sh.rbox(f, 0, sy + 0.02, 0.01, w - 0.07, 0.07, d - 0.1, 0.03);
    sh.rbox(f, 0, sy + (h - sy) * 0.56, -d / 2 + 0.07, w - 0.08, (h - sy) * 0.8, 0.06, 0.028, { rx: -0.12 });
  },

  // Sun lounger: head end at -Z.
  lounger(sh, w, h, d, o) {
    const fr = pick(o, 'frame', 'wood_deck'), f = pick(o, 'fabric', 'fabric_white');
    for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - 0.03), h - 0.12, 0, 0.05, 0.05, d);
    for (const z of [-d / 2 + 0.2, d / 2 - 0.2]) for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - 0.03), (h - 0.14) / 2, z, 0.05, h - 0.14, 0.05);
    const n = 8; for (let i = 0; i < n; i++) sh.box(fr, 0, h - 0.1, -d * 0.14 + d * 0.6 * i / (n - 1), w - 0.12, 0.018, 0.08);
    sh.rbox(f, 0, h - 0.04, d * 0.16, w - 0.08, 0.08, d * 0.64, 0.03);
    sh.group({ x: 0, y: h - 0.06, z: -d * 0.16, rx: 0.52 }, (g) => { g.rbox(f, 0, 0.03, -d * 0.17, w - 0.08, 0.08, d * 0.36, 0.03); g.box(fr, 0, -0.03, -d * 0.17, w - 0.1, 0.02, d * 0.34); });
    sh.rbox(pick(o, 'towel', 'fabric_navy'), 0, h + 0.01, d * 0.3, w - 0.2, 0.02, 0.5, 0.008, { seg: 1 });
  },

  umbrella(sh, w, h, d, o) {
    const f = pick(o, 'fabric', 'canvas_tan'), r = Math.min(w, d) / 2;
    sh.cyl('concrete_dark', 0, 0.04, 0, 0.28, 0.08, { seg: 16 }); sh.cyl('metal_black', 0, 0.13, 0, 0.04, 0.1, { seg: 8 });
    sh.cyl('wood_pale', 0, h / 2, 0, 0.022, h, { seg: 8 });
    sh.cyl(f, 0, h - 0.24, 0, r, 0.42, { seg: 8, rTop: 0.03, open: true });
    sh.cyl(f, 0, h - 0.24, 0, r - 0.004, 0.418, { seg: 8, rTop: 0.026, open: true, sx: -1 });      // underside
    for (let k = 0; k < 8; k++) { const a = k * PI / 4 + PI / 8; sh.cyl('wood_pale', Math.cos(a) * r * 0.5, h - 0.25, -Math.sin(a) * r * 0.5, 0.008, Math.hypot(r, 0.42), { seg: 4, axis: 'x', ry: a, rz: -Math.atan2(0.42, r) }); }
    sh.sphere('wood_pale', 0, h - 0.02, 0, 0.03, { seg: 8, rings: 6 });
  },

  bbq(sh, w, h, d, o) {
    const m = pick(o, 'finish', 'steel'), cw = w * 0.56, zf = d / 2 - 0.03, ch = h * 0.72;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl('rubber', sx * (cw / 2 - 0.05), 0.04, sz * (d / 2 - 0.08), 0.04, 0.03, { axis: 'x', seg: 10 });
    sh.rbox('metal_black', 0, 0.08 + (ch - 0.08) / 2, -0.015, cw, ch - 0.08, d - 0.03, 0.008, { seg: 1 });
    doors(sh, m, -cw / 2 + 0.01, cw / 2 - 0.01, 0.1, ch - 0.14, zf - 0.015, 2, {});
    sh.box('laminate_black', 0, ch - 0.07, zf + 0.004, cw - 0.02, 0.1, 0.012);
    for (let i = 0; i < 4; i++) sh.cyl('metal_brushed', -cw / 2 + cw * (i + 0.5) / 4, ch - 0.07, zf + 0.024, 0.022, 0.03, { axis: 'z', seg: 10 });
    // side shelves
    for (const sx of [-1, 1]) { sh.rbox(m, sx * (cw / 2 + (w - cw) / 4), ch - 0.02, 0, (w - cw) / 2, 0.03, d - 0.1, 0.006, { seg: 1 }); sh.box('metal_black', sx * (cw / 2 + 0.02), ch - 0.08, 0, 0.02, 0.1, d - 0.2); }
    // firebox + rounded lid + handle + thermometer
    sh.box('metal_black', 0, ch + 0.03, 0, cw, 0.06, d - 0.04);
    sh.cyl(m, 0, ch + 0.06, 0, (d - 0.04) / 2, cw, { axis: 'x', seg: 14, arc: PI, sy: (h - ch - 0.06) / ((d - 0.04) / 2), ry: 0 });
    sh.cyl('metal_brushed', 0, ch + 0.14, zf + 0.03, 0.012, cw * 0.7, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) sh.box('metal_brushed', sx * cw * 0.3, ch + 0.14, zf + 0.0, 0.014, 0.014, 0.06);
    sh.cyl('plastic_white', 0, h - 0.07, d * 0.24, 0.03, 0.01, { seg: 10, rx: 0.7 });
  },

  // Outdoor condenser unit.
  ac_unit(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_white');
    sh.box('concrete', 0, 0.04, 0, w + 0.1, 0.08, d + 0.1);
    sh.rbox(c, 0, 0.08 + (h - 0.08) / 2, 0, w, h - 0.08, d, 0.02, { seg: 1 });
    const n = 9; for (let i = 0; i < n; i++) { const y = 0.16 + (h - 0.3) * i / (n - 1); sh.box('metal_dark', 0, y, d / 2 + 0.003, w - 0.12, 0.02, 0.006, { rx: 0.4 }); for (const sx of [-1, 1]) sh.box('metal_dark', sx * (w / 2 + 0.003), y, 0, 0.006, 0.02, d - 0.12, { rz: -sx * 0.4 }); }
    // top fan
    const r = Math.min(w, d) * 0.38;
    sh.cyl('laminate_black', 0, h + 0.002, 0, r, 0.006, { seg: 22 });
    for (let k = 0; k < 4; k++) sh.box('metal_dark', 0, h + 0.012, 0, r * 1.8, 0.006, 0.09, { ry: k * PI / 4 + 0.3, rx: 0.25 });
    for (const rr of [r, r * 0.66, r * 0.33]) sh.torus('steel', 0, h + 0.03, 0, rr, 0.005, { axis: 'y', seg: 22, tseg: 4 });
    for (let k = 0; k < 4; k++) sh.box('steel', 0, h + 0.03, 0, r * 2, 0.006, 0.008, { ry: k * PI / 4 });
    sh.box('plastic_grey', w * 0.3, h * 0.3, -d / 2 - 0.02, 0.14, 0.18, 0.04); sh.cyl('copper', w * 0.3, h * 0.12, -d / 2 - 0.04, 0.01, 0.24, { seg: 6 });
  },

  // Timber privacy fence (run length = w). o.wood, o.style: 'boards' | 'slats'
  fence(sh, w, h, d, o) {
    const m = pick(o, 'wood', 'wood_deck'), slats = pick(o, 'style', 'boards') === 'slats';
    const np = Math.max(2, Math.round(w / 1.5) + 1);
    for (let i = 0; i < np; i++) { const x = -w / 2 + 0.05 + (w - 0.1) * i / (np - 1); sh.box(m, x, h / 2 + 0.01, -0.01, 0.09, h + 0.02, 0.09); sh.box('metal_dark', x, h + 0.03, -0.01, 0.1, 0.02, 0.1); }
    if (slats) { const n = Math.round((h - 0.1) / 0.12); for (let i = 0; i < n; i++) plank(sh, m, 0, 0.1 + (h - 0.14) * (i + 0.5) / n, 0.03, w, (h - 0.14) / n - 0.025, 0.02, 0.002); }
    else {
      for (const y of [0.25, h - 0.25]) plank(sh, m, 0, y, 0.0, w, 0.08, 0.035, 0.002);
      const n = Math.round(w / 0.13); for (let i = 0; i < n; i++) sh.box(m, -w / 2 + w * (i + 0.5) / n, h / 2 + 0.02, 0.03, w / n - 0.012, h - 0.06, 0.02);
    }
  },

  lamp_post(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'metal_black');
    sh.cyl(m, 0, 0.12, 0, 0.09, 0.24, { seg: 10, rTop: 0.06 });
    sh.cyl(m, 0, (h - 0.3) / 2 + 0.1, 0, 0.045, h - 0.5, { seg: 10, rTop: 0.035 });
    frustum(sh, m, 0, h - 0.34, 0, 0.14, 0.14, 1.5, 0.06);
    frustum(sh, pick(o, 'lamp', 'emit_warm'), 0, h - 0.19, 0, 0.16, 0.16, 1.25, 0.22);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.box(m, sx * 0.092, h - 0.19, sz * 0.092, 0.012, 0.24, 0.012, { rz: -sx * 0.09, rx: sz * 0.09 });
    frustum(sh, m, 0, h - 0.04, 0, 0.3, 0.3, 0.2, 0.08);
  },

  // Wheelie bin, lid hinge at -Z. o.color
  trash_bin(sh, w, h, d, o) {
    const c = pick(o, 'color', 'plastic_green'), bh = h - 0.1;
    sh.group({ x: 0, y: 0.06 + bh / 2, z: 0.02 }, (g) => frustum(g, c, 0, 0, 0, w * 0.78, d * 0.74, 1.22, bh));
    sh.rbox(c, 0, h - 0.035, 0.02, w, 0.07, d - 0.02, 0.025, { seg: 1 });
    sh.box(c, 0, h - 0.06, d / 2 + 0.01, w * 0.5, 0.03, 0.04);
    sh.cyl('plastic_black', 0, h - 0.07, -d / 2 + 0.04, 0.018, w * 0.9, { axis: 'x', seg: 6 });
    for (const sx of [-1, 1]) sh.cyl('rubber', sx * (w / 2 - 0.06), 0.1, -d / 2 + 0.11, 0.1, 0.05, { axis: 'x', seg: 14 });
    sh.cyl('steel', 0, 0.1, -d / 2 + 0.11, 0.012, w - 0.1, { axis: 'x', seg: 5 });
    sh.box('plastic_white', 0, h * 0.55, d / 2 - 0.035, w * 0.3, 0.12, 0.004, { rx: -0.08 });
  },

  skylight(sh, w, h, d, o) {
    const m = pick(o, 'frame', 'metal_white'), t = 0.07;
    for (const sz of [-1, 1]) sh.box(m, 0, h * 0.42, sz * (d / 2 - t / 2), w, h * 0.84, t);
    for (const sx of [-1, 1]) sh.box(m, sx * (w / 2 - t / 2), h * 0.42, 0, t, h * 0.84, d - t * 2);
    sh.box('glass', 0, h * 0.9, 0, w - 0.06, 0.016, d - 0.06);
    sh.box('metal_dark', 0, h * 0.93, 0, w, 0.03, 0.04); sh.box('metal_dark', 0, h * 0.93, 0, 0.04, 0.03, d);
    for (const sz of [-1, 1]) sh.box('metal_dark', 0, h * 0.93, sz * (d / 2 - 0.02), w, 0.03, 0.04);
    for (const sx of [-1, 1]) sh.box('metal_dark', sx * (w / 2 - 0.02), h * 0.93, 0, 0.04, 0.03, d);
  },

  chimney(sh, w, h, d, o) {
    const m = pick(o, 'wall', 'brick');
    sh.box(m, 0, (h - 0.26) / 2, 0, w, h - 0.26, d);
    sh.box('concrete', 0, h - 0.22, 0, w + 0.12, 0.08, d + 0.12);
    for (const sx of [-1, 1]) { sh.lathe('tile_terracotta', sx * w * 0.2, h - 0.18, 0, [[0.11, 0], [0.1, 0.14], [0.085, 0.18], [0.07, 0.18], [0.07, 0]], { seg: 10 }); sh.cyl('laminate_black', sx * w * 0.2, h - 0.01, 0, 0.068, 0.004, { seg: 10 }); }
  },

  // Tilted PV module on a frame, low edge toward +Z.
  solar_panel(sh, w, h, d, o) {
    const tilt = Math.atan2(h - 0.08, d), len = Math.hypot(d, h - 0.08);
    sh.group({ x: 0, y: h / 2 + 0.01, z: 0, rx: tilt }, (g) => {
      g.box('metal_brushed', 0, 0, 0, w, 0.035, len);
      g.box('solar_cell', 0, 0.019, 0, w - 0.04, 0.004, len - 0.04);
      for (let i = 1; i < 6; i++) g.box('steel', -w / 2 + w * i / 6, 0.0215, 0, 0.006, 0.002, len - 0.04);
      for (let i = 1; i < 4; i++) g.box('steel', 0, 0.0215, -len / 2 + len * i / 4, w - 0.04, 0.002, 0.006);
    });
    for (const sx of [-1, 1]) { sh.box('metal_dark', sx * (w / 2 - 0.15), (h - 0.06) / 2, -d / 2 + 0.06, 0.03, h - 0.06, 0.03); sh.box('metal_dark', sx * (w / 2 - 0.15), 0.03, d / 2 - 0.08, 0.03, 0.06, 0.03); sh.box('metal_dark', sx * (w / 2 - 0.15), 0.015, 0, 0.05, 0.03, d); }
  },

  satellite_dish(sh, w, h, d, o) {
    const r = Math.min(w, d) * 0.46;
    sh.box('metal_dark', 0, 0.01, 0, 0.3, 0.02, 0.3);
    sh.cyl('steel', 0, h * 0.3, 0, 0.022, h * 0.6, { seg: 8 });
    sh.group({ x: 0, y: h * 0.62, z: 0.02, rx: PI / 2 - 0.55 }, (g) => {
      const p = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([r * t + 0.001, r * 0.28 * t * t]); }
      g.lathe('metal_white', 0, 0, 0, p, { seg: 18 });
      g.lathe('metal_white', 0, 0.004, 0, p.slice().reverse(), { seg: 18 });
      g.cyl('steel', 0, r * 0.38, r * 0.5, 0.008, r * 1.1, { seg: 5, rx: -0.75 });
      g.cyl('plastic_grey', 0, r * 0.82, 0.0, 0.03, 0.09, { seg: 8 });
    });
  },

  vent_pipe(sh, w, h, d, o) {
    const r = Math.min(w, d) * 0.3;
    sh.cyl('metal_dark', 0, 0.02, 0, r * 1.6, 0.04, { seg: 12 });
    sh.cyl('steel', 0, (h - 0.12) / 2, 0, r, h - 0.12, { seg: 12 });
    sh.cyl('steel', 0, h - 0.15, 0, r * 1.25, 0.03, { seg: 12 });
    sh.cyl('steel', 0, h - 0.05, 0, r * 1.6, 0.1, { seg: 12, rTop: r * 0.3 });
    for (let k = 0; k < 3; k++) sh.box('steel', Math.cos(k * 2.09) * r * 1.1, h - 0.115, Math.sin(k * 2.09) * r * 1.1, 0.012, 0.05, 0.012);
  },

  // Cable railing (run length = w).
  railing(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'metal_black');
    const np = Math.max(2, Math.round(w / 1.25) + 1);
    for (let i = 0; i < np; i++) { const x = -w / 2 + 0.02 + (w - 0.04) * i / (np - 1); sh.box(m, x, (h - 0.03) / 2, 0, 0.04, h - 0.03, 0.04); sh.box(m, x, 0.006, 0, 0.1, 0.012, 0.1); }
    sh.rbox(pick(o, 'rail', m), 0, h - 0.02, 0, w, 0.04, 0.06, 0.01, { seg: 1 });
    for (let i = 1; i <= 5; i++) sh.cyl('steel', 0, (h - 0.06) * i / 6, 0, 0.005, w - 0.04, { axis: 'x', seg: 4 });
  },

  // Frameless glass balustrade (run length = w).
  railing_glass(sh, w, h, d, o) {
    const np = Math.max(1, Math.round(w / 1.4)), pw = w / np;
    sh.box('metal_brushed', 0, 0.045, 0, w, 0.09, 0.06);
    for (let i = 0; i < np; i++) sh.box('glass', -w / 2 + pw * (i + 0.5), 0.09 + (h - 0.13) / 2, 0, pw - 0.02, h - 0.13, 0.016);
    sh.rbox('metal_brushed', 0, h - 0.02, 0, w, 0.035, 0.05, 0.012, { seg: 1 });
  },

  mailbox(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_black'), bh = 0.22;
    sh.box('wood_deck', 0, (h - bh) / 2, 0, 0.09, h - bh, 0.09);
    sh.box(c, 0, h - bh + 0.05, 0, w * 0.7, 0.1, d);
    sh.cyl(c, 0, h - bh + 0.1, 0, w * 0.35, d, { axis: 'z', seg: 12, arc: PI, rz: -PI / 2 });
    sh.box('metal_brushed', 0, h - bh + 0.1, d / 2 + 0.004, w * 0.3, 0.02, 0.01);
    sh.box('plastic_red', w * 0.36, h - bh + 0.14, 0.02, 0.006, 0.12, 0.03); sh.box('plastic_red', w * 0.36, h - bh + 0.185, 0.045, 0.006, 0.05, 0.07);
    sh.box('plastic_white', 0, h - bh + 0.05, d / 2 + 0.001, w * 0.3, 0.04, 0.002);
  },
};
