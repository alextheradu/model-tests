// Dining room and kitchen: tables, chairs, cabinetry and appliances.
import { PI, pick, rng, seedOf, plank, doors, drawers, frustum } from './util.js';

// Base cabinet run: toe-kick, carcass, alternating door / drawer bays.
function baseCabinets(sh, w, h, d, o, zFront, zBack) {
  const body = pick(o, 'wood', 'laminate_white'), kick = 0.1, topT = 0.04;
  const depth = zFront - zBack, cz = (zFront + zBack) / 2;
  sh.box('laminate_black', 0, kick / 2, cz - 0.03, w - 0.01, kick, depth - 0.08);
  sh.box(body, 0, kick + (h - kick - topT) / 2, cz - 0.01, w, h - kick - topT, depth - 0.02);
  const n = Math.max(1, Math.round(w / 0.55)), cw = w / n;
  const hm = pick(o, 'handles', 'metal_brushed'), front = pick(o, 'front', body);
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + cw * i, x1 = x0 + cw;
    const dr = o.drawers === true || (o.drawers === undefined && i % 3 === 1);
    if (dr) drawers(sh, front, x0, x1, kick + 0.004, h - topT - 0.004, zFront - 0.02, [1, 1.3, 1.6], { hmat: hm });
    else doors(sh, front, x0, x1, kick + 0.004, h - topT - 0.004, zFront - 0.02, 1, { hmat: hm, handleY: h - topT - 0.2 });
  }
}

function burners(sh, x0, x1, z0, z1, y) {
  for (const fx of [0.27, 0.73]) for (const fz of [0.28, 0.74]) {
    const x = x0 + (x1 - x0) * fx, z = z0 + (z1 - z0) * fz;
    sh.cyl('metal_black', x, y + 0.006, z, 0.05, 0.012, { seg: 12 });
    sh.torus('metal_black', x, y + 0.02, z, 0.085, 0.008, { axis: 'y', seg: 14, tseg: 5 });
    for (let k = 0; k < 4; k++) sh.box('metal_black', x + Math.cos(k * PI / 2) * 0.07, y + 0.02, z + Math.sin(k * PI / 2) * 0.07, 0.07, 0.01, 0.012, { ry: -k * PI / 2 });
  }
}

export const kitchen = {
  // o.wood (top), o.legs, o.style: 'legs' | 'trestle'
  dining_table(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_oak'), lg = pick(o, 'legs', wd), R = rng(seedOf(sh, o));
    plank(sh, wd, 0, h - 0.025, 0, w, 0.05, d, 0.014);
    if (pick(o, 'style', 'legs') === 'trestle') {
      for (const sx of [-1, 1]) { sh.box(lg, sx * (w / 2 - 0.3), (h - 0.05) / 2, 0, 0.06, h - 0.05, d * 0.5); sh.box(lg, sx * (w / 2 - 0.3), 0.03, 0, 0.1, 0.06, d * 0.72); }
      sh.box(lg, 0, 0.3, 0, w - 0.6, 0.07, 0.04);
    } else {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl(lg, sx * (w / 2 - 0.1), (h - 0.05) / 2, sz * (d / 2 - 0.1), 0.024, h - 0.05, { seg: 8, rTop: 0.038, rz: sx * 0.04, rx: -sz * 0.04 });
      sh.box(lg, 0, h - 0.09, 0, w - 0.3, 0.07, d - 0.3);
    }
    if (pick(o, 'decor', true)) {
      sh.box(pick(o, 'runner', 'fabric_beige'), 0, h + 0.002, 0, w * 0.75, 0.004, 0.32);
      sh.lathe('ceramic', 0, h + 0.004, 0, [[0.05, 0], [0.09, 0.01], [0.17, 0.06], [0.18, 0.085], [0.165, 0.085], [0.08, 0.02], [0, 0.018]], { seg: 16 });
      for (let i = 0; i < 4; i++) sh.sphere(['plastic_orange', 'plastic_red', 'plastic_green', 'plastic_yellow'][i], Math.cos(i * 1.7) * 0.07, h + 0.065 + (i === 3 ? 0.03 : 0), Math.sin(i * 1.7) * 0.07 * (i === 3 ? 0 : 1), 0.036 + R() * 0.008, { seg: 8, rings: 6 });
    }
  },

  // o.wood (frame), o.fabric (seat)
  chair(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), f = pick(o, 'fabric', 'fabric_beige'), sy = 0.46;
    for (const sx of [-1, 1]) {
      sh.cyl(wd, sx * (w / 2 - 0.04), (sy - 0.04) / 2, d / 2 - 0.045, 0.014, sy - 0.04, { seg: 6, rTop: 0.02 });
      sh.cyl(wd, sx * (w / 2 - 0.04), h / 2, -d / 2 + 0.05, 0.016, h, { seg: 6, rTop: 0.016, rx: -0.07 });
    }
    sh.box(wd, 0, sy - 0.05, 0, w - 0.06, 0.04, d - 0.08);
    sh.rbox(f, 0, sy, 0.01, w - 0.02, 0.06, d - 0.05, 0.025);
    sh.rbox(f, 0, sy + (h - sy) * 0.62, -d / 2 + 0.03, w - 0.08, (h - sy) * 0.52, 0.035, 0.016, { rx: -0.1 });
    sh.box(wd, 0, sy + (h - sy) * 0.2, -d / 2 + 0.065, w - 0.1, 0.03, 0.018, { rx: -0.07 });
  },

  // o.top (worktop key), o.wood (carcass), o.front, o.sink, o.stove (cooktop), o.drawers
  kitchen_counter(sh, w, h, d, o) {
    const top = pick(o, 'top', 'marble'), topT = 0.04, zF = d / 2 - 0.02, zB = -d / 2;
    baseCabinets(sh, w, h, d, o, zF, zB);
    const ty = h - topT / 2;
    if (pick(o, 'sink', false)) {
      const sw = Math.min(0.8, w - 0.3), sd = 0.4, sx = pick(o, 'sinkX', 0), sz = 0.02;
      // worktop pieces around the basin
      sh.box(top, 0, ty, d / 2 - (d / 2 - sz - sd / 2) / 2, w, topT, d / 2 - sz - sd / 2);
      sh.box(top, 0, ty, -d / 2 + (d / 2 + sz - sd / 2) / 2, w, topT, d / 2 + sz - sd / 2);
      const side = (w - sw) / 2;
      sh.box(top, sx - sw / 2 - (side + sx) / 2, ty, sz, Math.max(0.01, side + sx), topT, sd);
      sh.box(top, sx + sw / 2 + (side - sx) / 2, ty, sz, Math.max(0.01, side - sx), topT, sd);
      // steel basin
      const by = h - 0.2;
      sh.box('steel', sx, by, sz, sw, 0.01, sd);
      for (const s of [-1, 1]) { sh.box('steel', sx + s * (sw / 2 - 0.004), by + 0.1, sz, 0.008, 0.2, sd); sh.box('steel', sx, by + 0.1, sz + s * (sd / 2 - 0.004), sw, 0.2, 0.008); }
      sh.cyl('metal_black', sx, by + 0.008, sz, 0.035, 0.006, { seg: 10 });
      // tap
      sh.cyl('chrome', sx, h + 0.02, sz - sd / 2 - 0.06, 0.024, 0.04, { seg: 10 });
      sh.tube('chrome', [[sx, h + 0.03, sz - sd / 2 - 0.06], [sx, h + 0.3, sz - sd / 2 - 0.06], [sx, h + 0.36, sz - sd / 2], [sx, h + 0.28, sz - sd / 2 + 0.1]], 0.012, { seg: 12, rseg: 6 });
      sh.box('chrome', sx + 0.05, h + 0.06, sz - sd / 2 - 0.06, 0.07, 0.012, 0.016);
    } else sh.rbox(top, 0, ty, 0, w + 0.01, topT, d + 0.01, 0.006, { seg: 1 });
    if (pick(o, 'stove', false)) {
      const cw = Math.min(0.74, w - 0.2), cx = pick(o, 'stoveX', 0);
      sh.box('laminate_black', cx, h + 0.003, 0, cw, 0.006, d - 0.14);
      burners(sh, cx - cw / 2, cx + cw / 2, -d / 2 + 0.07, d / 2 - 0.07, h);
    }
  },

  // Island with seating overhang on the -Z side. o.top, o.wood, o.front
  kitchen_island(sh, w, h, d, o) {
    const top = pick(o, 'top', 'marble'), topT = 0.05, over = 0.28;
    baseCabinets(sh, w - 0.04, h - 0.01, d - over, { drawers: undefined, ...o }, d / 2 - 0.02, -d / 2 + over);
    sh.rbox(top, 0, h - topT / 2, 0, w, topT, d, 0.008, { seg: 1 });
    // end panels + back panel
    const body = pick(o, 'wood', 'laminate_white');
    for (const sx of [-1, 1]) sh.box(pick(o, 'panel', body), sx * (w / 2 - 0.012), (h - topT) / 2, 0.14, 0.024, h - topT, d - over);
    sh.box(pick(o, 'panel', body), 0, (h - topT) / 2 + 0.05, -d / 2 + over + 0.006, w - 0.04, h - topT - 0.1, 0.012);
    if (pick(o, 'sink', false)) { sh.box('steel', 0.4, h + 0.001, 0.12, 0.5, 0.004, 0.36); sh.box('metal_dark', 0.4, h - 0.004, 0.12, 0.44, 0.012, 0.3); sh.tube('chrome', [[0.4, h, -0.1], [0.4, h + 0.3, -0.1], [0.4, h + 0.34, 0.0], [0.4, h + 0.26, 0.08]], 0.012, { seg: 12, rseg: 6 }); }
  },

  // Wall cabinets (w = run length), mounted with the back against -Z. o.wood, o.front, o.glass
  kitchen_upper(sh, w, h, d, o) {
    const body = pick(o, 'wood', 'laminate_white'), front = pick(o, 'front', body);
    sh.box(body, 0, h / 2, -0.01, w, h, d - 0.02);
    const n = Math.max(1, Math.round(w / 0.5));
    doors(sh, front, -w / 2, w / 2, 0.004, h - 0.004, d / 2 - 0.02, n, { handle: 'edge', hmat: pick(o, 'handles', 'metal_brushed') });
    sh.box('emit_warm', 0, -0.004, d / 2 - 0.1, w - 0.1, 0.008, 0.02);
  },

  // French-door fridge. o.finish
  fridge(sh, w, h, d, o) {
    const m = pick(o, 'finish', 'steel'), dz = d / 2 - 0.05;
    sh.box('laminate_black', 0, 0.04, -0.02, w - 0.04, 0.08, d - 0.1);
    sh.rbox(pick(o, 'body', 'metal_dark'), 0, 0.08 + (h - 0.08) / 2, -0.03, w, h - 0.08, d - 0.06, 0.01, { seg: 1 });
    const fy = 0.08 + (h - 0.08) * 0.36;
    for (const sx of [-1, 1]) {
      sh.rbox(m, sx * w / 4, (fy + h) / 2, dz, w / 2 - 0.006, h - fy - 0.006, 0.05, 0.012, { seg: 1 });
      sh.cyl('metal_brushed', sx * 0.045, (fy + h) / 2, dz + 0.06, 0.011, (h - fy) * 0.62, { seg: 8 });
      for (const sy of [-1, 1]) sh.box('metal_brushed', sx * 0.045, (fy + h) / 2 + sy * (h - fy) * 0.27, dz + 0.04, 0.014, 0.014, 0.04);
    }
    sh.rbox(m, 0, (0.08 + fy) / 2, dz, w - 0.006, fy - 0.08 - 0.006, 0.05, 0.012, { seg: 1 });
    sh.cyl('metal_brushed', 0, fy - 0.1, dz + 0.06, 0.011, w * 0.7, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) sh.box('metal_brushed', sx * w * 0.3, fy - 0.1, dz + 0.04, 0.014, 0.014, 0.04);
    // water dispenser + display
    sh.box('laminate_black', -w / 4, fy + (h - fy) * 0.52, dz + 0.026, 0.16, 0.26, 0.004);
    sh.box('emit_screen', -w / 4, fy + (h - fy) * 0.52 + 0.09, dz + 0.029, 0.1, 0.035, 0.002);
  },

  // Free-standing range cooker.
  stove(sh, w, h, d, o) {
    const m = pick(o, 'finish', 'steel'), zF = d / 2 - 0.03;
    sh.box('laminate_black', 0, 0.045, -0.02, w - 0.03, 0.09, d - 0.08);
    sh.rbox(m, 0, 0.09 + (h - 0.09) / 2, -0.015, w, h - 0.09, d - 0.03, 0.008, { seg: 1 });
    // oven door with window + handle
    sh.rbox(m, 0, 0.42, zF, w - 0.02, 0.58, 0.03, 0.008, { seg: 1 });
    sh.box('glass_dark', 0, 0.42, zF + 0.016, w - 0.2, 0.3, 0.004);
    sh.cyl('metal_brushed', 0, 0.66, zF + 0.05, 0.012, w - 0.12, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) sh.box('metal_brushed', sx * (w / 2 - 0.1), 0.66, zF + 0.03, 0.016, 0.016, 0.04);
    // control fascia + knobs
    sh.box('laminate_black', 0, h - 0.1, zF + 0.012, w - 0.02, 0.1, 0.02);
    for (let i = 0; i < 5; i++) { const x = -w / 2 + w * (i + 0.5) / 5; sh.cyl('metal_brushed', x, h - 0.1, zF + 0.036, 0.022, 0.028, { axis: 'z', seg: 10 }); }
    sh.box('emit_screen', 0, h - 0.065, zF + 0.0225, 0.1, 0.02, 0.002);
    // hob
    sh.box('laminate_black', 0, h + 0.003, -0.02, w - 0.02, 0.006, d - 0.1);
    burners(sh, -w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.05, d / 2 - 0.1, h + 0.004);
    sh.box(m, 0, h + 0.05, -d / 2 + 0.02, w, 0.1, 0.03);
  },

  // Chimney hood: back against -Z, h includes the flue.
  range_hood(sh, w, h, d, o) {
    const m = pick(o, 'finish', 'steel');
    sh.rbox(m, 0, 0.04, 0, w, 0.08, d, 0.006, { seg: 1 });
    frustum(sh, m, 0, 0.08 + 0.07, -d * 0.1, w * 0.96, d * 0.78, 0.36, 0.14);
    sh.box(m, 0, 0.22 + (h - 0.22) / 2, -d / 2 + 0.14, w * 0.34, h - 0.22, 0.26);
    sh.box('metal_dark', 0, 0.002, 0.02, w - 0.1, 0.004, d - 0.14);
    for (const sx of [-1, 1]) sh.box('emit_warm', sx * w * 0.3, -0.002, d * 0.3, 0.1, 0.004, 0.035);
  },

  // Pedestal stool. o.seat, o.metal
  bar_stool(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'chrome'), r = Math.min(w, d) / 2;
    sh.cyl(m, 0, 0.012, 0, r * 0.95, 0.024, { seg: 20 });
    sh.cyl(m, 0, (h - 0.1) / 2, 0, 0.025, h - 0.1, { seg: 10 });
    sh.torus(m, 0, h * 0.36, 0, r * 0.72, 0.011, { axis: 'y', seg: 18, tseg: 6 });
    for (let k = 0; k < 3; k++) sh.box(m, Math.cos(k * 2.094) * r * 0.36, h * 0.36, Math.sin(k * 2.094) * r * 0.36, r * 0.72, 0.012, 0.012, { ry: -k * 2.094 });
    sh.cyl(pick(o, 'seat', 'leather_black'), 0, h - 0.045, 0, r * 0.88, 0.07, { seg: 18, rTop: r * 0.92 });
    sh.cyl(pick(o, 'seat', 'leather_black'), 0, h - 0.008, 0, r * 0.78, 0.016, { seg: 18, rTop: r * 0.6 });
  },

  // Worktop clutter: board, jars, fruit bowl. Seeded.
  kitchen_clutter(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o));
    plank(sh, 'wood_oak', -w * 0.22, 0.012, 0.02, w * 0.42, 0.024, d * 0.62, 0.006);
    sh.box('steel', -w * 0.2, 0.03, 0.06, 0.2, 0.004, 0.03, { ry: 0.5 }); sh.box('laminate_black', -w * 0.3, 0.034, 0.0, 0.1, 0.014, 0.022, { ry: 0.5 });
    const jars = ['ceramic', 'glass_frost', 'copper', 'plastic_white'];
    for (let i = 0; i < 3; i++) { const jh = 0.12 + R() * 0.14, jr = 0.035 + R() * 0.015, x = w * 0.08 + i * 0.1, z = -d * 0.28 + R() * 0.05; sh.cyl(jars[(R() * 4) | 0], x, jh / 2, z, jr, jh, { seg: 10 }); sh.cyl('wood_walnut', x, jh + 0.01, z, jr * 0.95, 0.02, { seg: 10 }); }
    sh.lathe('ceramic', w * 0.22, 0, d * 0.18, [[0.04, 0], [0.07, 0.008], [0.12, 0.05], [0.125, 0.07], [0.112, 0.07], [0.06, 0.016], [0, 0.014]], { seg: 14 });
    for (let i = 0; i < 3; i++) sh.sphere(['plastic_yellow', 'plastic_green', 'plastic_red'][i], w * 0.22 + Math.cos(i * 2.1) * 0.045, 0.062, d * 0.18 + Math.sin(i * 2.1) * 0.045, 0.034, { seg: 8, rings: 6 });
  },
};
