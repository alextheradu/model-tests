// Training facility fixtures.
import { PI, pick, rng, seedOf, plank, legs4, drawers } from './util.js';

// Simplified long gun silhouette lying along X, used on racks.
function rackGun(sh, x, y, z, len, kind) {
  const g = 'gunmetal', p = 'polymer';
  sh.box(g, x, y, z, len * 0.34, 0.07, 0.035);                                   // receiver
  sh.cyl(g, x + len * 0.36, y + 0.012, z, 0.011, len * 0.4, { axis: 'x', seg: 6 });  // barrel
  sh.box(p, x + len * 0.26, y + 0.004, z, len * 0.22, 0.05, 0.04);               // handguard
  sh.box(p, x - len * 0.32, y - 0.012, z, len * 0.3, 0.06, 0.032, { rz: 0.08 }); // stock
  sh.box(p, x - len * 0.1, y - 0.07, z, 0.035, 0.09, 0.03, { rz: -0.3 });        // grip
  if (kind !== 'sg') sh.box(g, x + len * 0.03, y - 0.09, z, 0.04, 0.13, 0.026, { rz: 0.15 });  // magazine
  if (kind === 'dmr') sh.cyl('metal_black', x + len * 0.02, y + 0.065, z, 0.018, len * 0.24, { axis: 'x', seg: 8 });
  else sh.box('metal_black', x, y + 0.05, z, 0.05, 0.03, 0.03);
}

export const training = {
  // Shooting bench with a mat, front rest bag and ammo box.
  bench_rest(sh, w, h, d, o) {
    plank(sh, pick(o, 'wood', 'wood_pale'), 0, h - 0.025, 0, w, 0.05, d, 0.008);
    legs4(sh, 'metal_dark', w, d, h - 0.05, 0.05, 0.045);
    for (const sx of [-1, 1]) sh.box('metal_dark', sx * (w / 2 - 0.05), 0.25, 0, 0.03, 0.03, d - 0.1);
    sh.box('metal_dark', 0, 0.25, 0, w - 0.1, 0.03, 0.03);
    plank(sh, 'wood_pale', 0, h * 0.42, 0, w - 0.14, 0.02, d - 0.14, 0.002);
    sh.box('rubber_floor', 0, h + 0.004, 0.02, w - 0.16, 0.008, d - 0.12);
    sh.rbox('canvas_tan', -w * 0.18, h + 0.06, -d * 0.2, 0.26, 0.11, 0.16, 0.045);
    sh.rbox('gun_green', w * 0.32, h + 0.075, -d * 0.12, 0.14, 0.15, 0.26, 0.008, { seg: 1 }); sh.box('metal_dark', w * 0.32, h + 0.16, -d * 0.12, 0.03, 0.016, 0.12);
    sh.box('metal_dark', 0, h - 0.07, -d / 2 + 0.02, w, 0.1, 0.02);                   // brass catcher lip
    sh.box('hazard', 0, h - 0.07, -d / 2 + 0.008, w * 0.3, 0.05, 0.004);
  },

  ammo_crate(sh, w, h, d, o) {
    const c = pick(o, 'color', 'gun_green');
    sh.rbox(c, 0, h * 0.42, 0, w, h * 0.84, d, 0.012, { seg: 1 });
    sh.rbox(c, 0, h * 0.92, 0, w + 0.012, h * 0.16, d + 0.012, 0.01, { seg: 1 });
    for (const sx of [-1, 1]) { sh.box('metal_dark', sx * (w / 2 + 0.004), h * 0.6, 0, 0.008, h * 0.4, 0.05); sh.cyl('metal_dark', sx * (w / 2 + 0.02), h * 0.45, 0, 0.007, d * 0.5, { axis: 'z', seg: 5 }); }
    sh.box('metal_dark', 0, h * 0.78, d / 2 + 0.006, 0.05, h * 0.2, 0.012);
    sh.box('plastic_yellow', -w * 0.18, h * 0.42, d / 2 + 0.001, w * 0.36, h * 0.22, 0.002);
  },

  // Lane divider: steel frame, acoustic lower panel, clear upper window. Thin along X.
  range_divider(sh, w, h, d, o) {
    const t = Math.max(0.03, w);
    sh.box('metal_dark', 0, h / 2, -d / 2 + 0.02, t, h, 0.04); sh.box('metal_dark', 0, h / 2, d / 2 - 0.02, t, h, 0.04);
    sh.box('metal_dark', 0, h - 0.02, 0, t, 0.04, d); sh.box('metal_dark', 0, 0.03, 0, t, 0.06, d); sh.box('metal_dark', 0, h * 0.55, 0, t, 0.04, d - 0.08);
    sh.box('acoustic', 0, (0.06 + h * 0.55 - 0.02) / 2, 0, t * 0.6, h * 0.55 - 0.08, d - 0.08);
    sh.box('glass', 0, (h * 0.55 + 0.02 + h - 0.04) / 2, 0, 0.012, h * 0.45 - 0.06, d - 0.08);
    sh.box('hazard', 0, 0.09, d / 2 - 0.02, t + 0.004, 0.06, 0.042);
  },

  locker(sh, w, h, d, o) {
    const c = pick(o, 'color', 'metal_blue'), zf = d / 2, R = rng(seedOf(sh, o));
    sh.box('metal_dark', 0, 0.04, -0.01, w - 0.02, 0.08, d - 0.04);
    sh.rbox(c, 0, 0.08 + (h - 0.08) / 2, -0.008, w, h - 0.08, d - 0.016, 0.006, { seg: 1 });
    sh.rbox(c, 0, 0.08 + (h - 0.08) / 2, zf - 0.008, w - 0.03, h - 0.12, 0.012, 0.004, { seg: 1 });
    for (const y of [h - 0.22, 0.34]) for (let i = 0; i < 4; i++) sh.box('metal_dark', 0, y - i * 0.028, zf + 0.0, w * 0.55, 0.012, 0.006, { rx: 0.5 });
    sh.rbox('metal_brushed', w * 0.3, h * 0.52, zf + 0.008, 0.03, 0.12, 0.016, 0.005, { seg: 1 });
    sh.box('plastic_white', 0, h - 0.4, zf + 0.0, w * 0.4, 0.05, 0.002);
    if (R() < 0.4) sh.cyl('metal_brushed', w * 0.3, h * 0.44, zf + 0.012, 0.014, 0.02, { axis: 'z', seg: 8 });
  },

  // Armoury wall: drawer base, pegboard back and racked long guns.
  gun_rack(sh, w, h, d, o) {
    const bh = 0.7, m = 'metal_dark';
    sh.box('laminate_black', 0, 0.04, 0, w - 0.04, 0.08, d - 0.04);
    sh.rbox(m, 0, 0.08 + (bh - 0.08) / 2, -0.008, w, bh - 0.08, d - 0.016, 0.008, { seg: 1 });
    const n = Math.max(2, Math.round(w / 0.6));
    for (let i = 0; i < n; i++) drawers(sh, 'polymer_grey', -w / 2 + w * i / n + 0.006, -w / 2 + w * (i + 1) / n - 0.006, 0.1, bh - 0.03, d / 2 - 0.016, [1, 1.2], { handle: 'strip', hmat: 'metal_brushed', t: 0.012 });
    plank(sh, 'wood_rough', 0, bh + 0.015, 0, w + 0.02, 0.03, d + 0.02, 0.004);
    // back board + frame
    sh.box('acoustic', 0, bh + 0.03 + (h - bh - 0.03) / 2, -d / 2 + 0.015, w - 0.04, h - bh - 0.06, 0.03);
    for (const sx of [-1, 1]) sh.box(m, sx * (w / 2 - 0.02), bh + (h - bh) / 2, -d / 2 + 0.03, 0.04, h - bh, 0.06);
    sh.box(m, 0, h - 0.02, -d / 2 + 0.03, w, 0.04, 0.06);
    sh.box('emit_cool', 0, h - 0.05, -d / 2 + 0.07, w - 0.2, 0.012, 0.03);
    // racked weapons, 4 rows
    const kinds = ['ar', 'dmr', 'sg', 'ar'], rows = 4, rh = (h - bh - 0.16) / rows;
    for (let r = 0; r < rows; r++) {
      const y = bh + 0.16 + rh * (r + 0.4), z = -d / 2 + 0.085;
      for (const sx of [-1, 1]) for (const k of [0.18, 0.38]) { sh.box(m, sx * w * k, y - 0.045, z, 0.016, 0.016, 0.07); sh.box('rubber', sx * w * k, y - 0.03, z + 0.03, 0.02, 0.03, 0.012); }
      rackGun(sh, -w * 0.02 + (r % 2 ? 0.04 : -0.04), y + 0.02, z + 0.012, Math.min(0.95, w * 0.52) * (kinds[r] === 'dmr' ? 1.1 : 1), kinds[r]);
    }
  },

  // Stacked sandbags.
  sandbag(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), m = pick(o, 'fabric', 'canvas_tan'), layers = Math.max(2, Math.round(h / 0.2)), lh = h / layers;
    for (let l = 0; l < layers; l++) {
      const n = l % 2 === 0 ? 2 : (layers > 2 && l === layers - 1 ? 1 : 2), off = l % 2 ? w * 0.12 : 0, bw = (w - (l % 2 ? w * 0.24 : 0)) / n;
      for (let i = 0; i < n; i++) sh.rbox(m, -w / 2 + off + bw * (i + 0.5) + (R() - 0.5) * 0.02, lh * (l + 0.5), (R() - 0.5) * 0.03, bw - 0.01, lh * 1.06, d * (0.9 + R() * 0.08), Math.min(lh * 0.46, 0.09), { ry: (R() - 0.5) * 0.08 });
    }
  },

  // Concrete jersey barrier (run length = w).
  barrier(sh, w, h, d, o) {
    const hd = d / 2, p = [[-hd, 0], [hd, 0], [hd, h * 0.1], [hd * 0.52, h * 0.34], [hd * 0.3, h], [-hd * 0.3, h], [-hd * 0.52, h * 0.34], [-hd, h * 0.1]];
    sh.extrude(pick(o, 'color', 'concrete'), 0, 0, 0, p, w, { ry: PI / 2, bevel: 0.012 });
    for (const sx of [-1, 1]) sh.box('laminate_black', sx * w * 0.28, 0.035, 0, 0.26, 0.07, d + 0.004);
    if (pick(o, 'stripe', true)) for (const sz of [-1, 1]) sh.box('hazard', 0, h * 0.72, sz * hd * 0.41, w * 0.9, h * 0.16, 0.004, { rx: -sz * 0.12 });
  },

  cone(sh, w, h, d, o) {
    const r = Math.min(w, d) / 2;
    sh.rbox('plastic_orange', 0, 0.015, 0, w, 0.03, d, 0.01, { seg: 1 });
    sh.cyl('plastic_orange', 0, 0.03 + (h - 0.03) / 2, 0, r * 0.68, h - 0.03, { seg: 14, rTop: r * 0.14 });
    const y = h * 0.6, rr = r * 0.68 + (r * 0.14 - r * 0.68) * ((y - 0.03) / (h - 0.03));
    sh.cyl('plastic_white', 0, y, 0, rr * 1.12 + 0.002, h * 0.16, { seg: 14, rTop: rr * 0.88 + 0.002, open: true });
  },
};
