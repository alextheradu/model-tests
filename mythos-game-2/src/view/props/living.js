// Living room furniture and decor.
import { PI, pick, rng, seedOf, plank, legs4, doors, blob, bookRow, bookStack } from './util.js';

function upholstered(sh, w, h, d, o, seats) {
  const f = pick(o, 'fabric', 'fabric_grey'), legM = pick(o, 'legs', 'wood_walnut'), pm = pick(o, 'pillow', f === 'fabric_navy' ? 'fabric_mustard' : 'fabric_navy');
  const arm = Math.min(0.2, w * 0.2), seatY = 0.42, baseY = 0.11;
  // feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl(legM, sx * (w / 2 - 0.08), baseY / 2, sz * (d / 2 - 0.09), 0.02, baseY, { seg: 8, rTop: 0.028 });
  // plinth, arms, back
  sh.rbox(f, 0, baseY + 0.1, 0.01, w - 0.04, 0.2, d - 0.04, 0.03);
  for (const sx of [-1, 1]) sh.rbox(f, sx * (w / 2 - arm / 2), baseY + 0.27, 0, arm, 0.54, d, 0.06);
  sh.rbox(f, 0, baseY + (h - baseY) / 2, -d / 2 + 0.11, w - arm * 1.2, h - baseY, 0.22, 0.07, { rx: -0.06 });
  // seat + back cushions
  const inner = w - arm * 2, cw = inner / seats;
  for (let i = 0; i < seats; i++) {
    const cx = -inner / 2 + cw * (i + 0.5);
    sh.rbox(f, cx, seatY - 0.02, 0.1, cw - 0.012, 0.17, d - 0.3, 0.055);
    sh.rbox(f, cx, seatY + 0.26, -d / 2 + 0.3, cw - 0.03, 0.42, 0.17, 0.07, { rx: -0.2 });
  }
  if (pick(o, 'pillows', true)) {
    sh.rbox(pm, -inner / 2 + 0.2, seatY + 0.24, -d / 2 + 0.44, 0.4, 0.4, 0.12, 0.055, { rx: -0.3, rz: 0.12, ry: 0.25 });
    if (seats > 1) sh.rbox(pick(o, 'pillow2', 'fabric_white'), inner / 2 - 0.22, seatY + 0.22, -d / 2 + 0.46, 0.36, 0.36, 0.11, 0.05, { rx: -0.35, rz: -0.1, ry: -0.3 });
  }
}

export const living = {
  sofa(sh, w, h, d, o) { upholstered(sh, w, h, d, o, Math.max(2, Math.round((w - 0.4) / 0.75))); },
  armchair(sh, w, h, d, o) { upholstered(sh, w, h, d, { pillows: false, ...o }, 1); },

  coffee_table(sh, w, h, d, o) {
    const top = pick(o, 'top', pick(o, 'wood', 'wood_walnut')), fr = pick(o, 'frame', 'metal_black'), R = rng(seedOf(sh, o));
    if (pick(o, 'glass', false)) { sh.box('glass', 0, h - 0.008, 0, w, 0.016, d); sh.box(fr, 0, h - 0.03, 0, w - 0.02, 0.025, d - 0.02); }
    else plank(sh, top, 0, h - 0.022, 0, w, 0.044, d, 0.012);
    const t = 0.028;
    legs4(sh, fr, w, d, h - 0.045, 0.045, t);
    // stretchers + lower shelf
    for (const sz of [-1, 1]) sh.box(fr, 0, 0.14, sz * (d / 2 - 0.045), w - 0.09, t, t);
    for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - 0.045), 0.14, 0, t, t, d - 0.09);
    plank(sh, top, 0, 0.165, 0, w - 0.1, 0.022, d - 0.1, 0.004);
    // decor: books + a shallow bowl
    if (pick(o, 'decor', true)) {
      bookStack(sh, R, -w * 0.24, h, d * 0.08, 2 + ((R() * 2) | 0), 0.3);
      sh.lathe('ceramic', w * 0.22, h, -d * 0.05, [[0.03, 0], [0.06, 0.006], [0.11, 0.035], [0.125, 0.06], [0.118, 0.062], [0.1, 0.04], [0.05, 0.016], [0, 0.014]], { seg: 14 });
      bookStack(sh, R, w * 0.05, 0.176, 0, 3, 1.3);
    }
  },

  side_table(sh, w, h, d, o) {
    const top = pick(o, 'top', 'marble'), m = pick(o, 'metal', 'brass'), r = Math.min(w, d) / 2;
    sh.cyl(top, 0, h - 0.014, 0, r, 0.028, { seg: 24 });
    sh.cyl(m, 0, h - 0.034, 0, r * 0.55, 0.012, { seg: 16 });
    sh.cyl(m, 0, h / 2, 0, 0.016, h - 0.05, { seg: 8 });
    sh.cyl(m, 0, 0.009, 0, r * 0.62, 0.018, { seg: 20 });
  },

  tv_stand(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_oak'), lh = 0.12;
    legs4(sh, 'metal_black', w, d, lh, 0.07, 0.03, 0, true);
    sh.rbox(wd, 0, lh + (h - lh) / 2, -0.012, w, h - lh, d - 0.024, 0.008, { seg: 1 });
    const n = Math.max(2, Math.round(w / 0.6));
    const open = n > 2 ? 1 : -1;                      // one open bay with a console box
    const cw = (w - 0.04) / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 0.02 + cw * i, x1 = x0 + cw;
      if (i === open) { sh.box('laminate_black', (x0 + x1) / 2, lh + (h - lh) / 2, d / 2 - 0.012, cw - 0.02, h - lh - 0.05, 0.004); sh.rbox('plastic_black', (x0 + x1) / 2, lh + 0.075, d / 2 - 0.1, cw * 0.7, 0.05, 0.18, 0.006, { seg: 1 }); sh.box('emit_blue', (x0 + x1) / 2 + cw * 0.28, lh + 0.075, d / 2 - 0.008, 0.012, 0.004, 0.004); }
      else doors(sh, wd, x0, x1, lh + 0.02, h - 0.02, d / 2 - 0.024, 1, { handle: 'edge', hmat: 'metal_black' });
    }
    // soundbar
    sh.rbox('fabric_black', 0, h + 0.035, d / 2 - 0.1, Math.min(0.9, w * 0.55), 0.06, 0.08, 0.02, { seg: 1 });
  },

  // Wall mounted television. o.on lights the panel.
  tv(sh, w, h, d, o) {
    sh.rbox('plastic_black', 0, h / 2, d * 0.55 - 0.012, w, h, 0.024, 0.006, { seg: 1 });
    sh.box(pick(o, 'on', false) ? 'emit_screen' : 'screen', 0, h / 2 + 0.006, d * 0.55 + 0.001, w - 0.024, h - 0.036, 0.003);
    sh.box('metal_black', 0, h / 2, d * 0.25, w * 0.35, h * 0.4, d * 0.5);
    sh.box('emit_red', w / 2 - 0.05, 0.012, d * 0.55 + 0.002, 0.008, 0.004, 0.003);
  },

  bookshelf(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), R = rng(seedOf(sh, o)), t = 0.028;
    for (const sx of [-1, 1]) sh.box(wd, sx * (w / 2 - t / 2), h / 2, 0, t, h, d);
    sh.box(wd, 0, h - t / 2, 0, w - t * 2, t, d); sh.box(wd, 0, 0.05, 0, w - t * 2, 0.1, d - 0.02);
    sh.box(pick(o, 'back', wd), 0, h / 2, -d / 2 + 0.006, w - t * 2, h - 0.1, 0.012);
    const n = Math.max(3, Math.round((h - 0.1) / 0.37)), sp = (h - 0.1 - t) / n, iw = w - t * 2;
    for (let i = 0; i < n; i++) {
      const y = 0.1 + sp * i;
      if (i > 0) plank(sh, wd, 0, y - 0.011, 0, iw, 0.022, d - 0.016, 0.002);
      const mode = R();
      if (mode < 0.62) bookRow(sh, R, -iw / 2 + 0.012, iw / 2 - 0.012, y, d / 2 - 0.03 - (d - 0.07) / 2, d - 0.07, sp - 0.07);
      else if (mode < 0.85) {
        const split = -iw / 2 + iw * (0.4 + R() * 0.25);
        bookRow(sh, R, -iw / 2 + 0.012, split, y, d / 2 - 0.03 - (d - 0.07) / 2, d - 0.07, sp - 0.07);
        // decor object in the open part
        const cx = (split + iw / 2) / 2 + 0.03;
        if (R() < 0.5) sh.lathe('ceramic', cx, y, 0, [[0.035, 0], [0.06, 0.03], [0.07, 0.1], [0.045, 0.17], [0.03, 0.21], [0.036, 0.225]], { seg: 12 });
        else { sh.rbox('laminate_black', cx, y + 0.09, 0, 0.16, 0.18, 0.03, 0.004, { seg: 1 }); sh.box('paint_cream', cx, y + 0.09, 0.016, 0.12, 0.14, 0.002); }
      } else {
        bookStack(sh, R, -iw * 0.22, y, 0, 3 + ((R() * 3) | 0), PI / 2);
        sh.rbox(R() < 0.5 ? 'canvas_tan' : 'fabric_grey', iw * 0.2, y + 0.085, 0, 0.3, 0.17, d - 0.1, 0.012, { seg: 1 });
      }
    }
  },

  // o.color = main carpet key, o.border = border key
  rug(sh, w, h, d, o) {
    const c = pick(o, 'color', 'carpet_beige'), b = pick(o, 'border', c === 'carpet_navy' ? 'carpet_beige' : 'carpet_navy');
    sh.box(b, 0, h * 0.4, 0, w, h * 0.8, d);
    sh.box(c, 0, h * 0.5 + 0.001, 0, w - 0.24, h, d - 0.24);
    if (pick(o, 'pattern', true)) { sh.box(b, 0, h * 0.5 + 0.002, 0, w - 0.6, h, 0.03); sh.box(b, 0, h * 0.5 + 0.002, 0, 0.03, h, d - 0.6); }
  },

  floor_lamp(sh, w, h, d, o) {
    const m = pick(o, 'metal', 'metal_black'), shade = pick(o, 'shade', 'fabric_white'), r = Math.min(w, d) / 2;
    sh.cyl(m, 0, 0.012, 0, r * 0.7, 0.024, { seg: 20 });
    sh.cyl(m, 0, (h - 0.3) / 2 + 0.02, 0, 0.011, h - 0.3, { seg: 8 });
    const y0 = h - 0.34, pts = [[r * 0.95, 0], [r * 0.72, 0.32]];
    sh.lathe(shade, 0, y0, 0, pts, { seg: 18 });
    sh.lathe(shade, 0, y0, 0, [[r * 0.71, 0.32], [r * 0.94, 0]], { seg: 18 });
    sh.cyl('emit_warm', 0, y0 + 0.16, 0, 0.035, 0.16, { seg: 8 });
    sh.cyl(m, 0, y0 + 0.31, 0, r * 0.72, 0.006, { seg: 12 });
  },

  table_lamp(sh, w, h, d, o) {
    const base = pick(o, 'base', 'ceramic'), r = Math.min(w, d) / 2;
    sh.lathe(base, 0, 0, 0, [[0.055, 0], [0.06, 0.012], [0.035, 0.04], [0.065, 0.13], [0.05, 0.21], [0.014, 0.25], [0.012, h - 0.2]], { seg: 14 });
    sh.lathe(pick(o, 'shade', 'fabric_white'), 0, h - 0.22, 0, [[r, 0], [r * 0.68, 0.22]], { seg: 16 });
    sh.lathe(pick(o, 'shade', 'fabric_white'), 0, h - 0.22, 0, [[r * 0.67, 0.22], [r * 0.99, 0]], { seg: 16 });
    sh.sphere('emit_warm', 0, h - 0.12, 0, 0.035, { seg: 8, rings: 6 });
  },

  fireplace(sh, w, h, d, o) {
    const st = pick(o, 'stone', 'stone'), man = pick(o, 'mantel', 'wood_walnut');
    const pw = w * 0.22, ow = w - pw * 2, oh = h * 0.56;
    for (const sx of [-1, 1]) sh.box(st, sx * (w / 2 - pw / 2), (h - 0.08) / 2, 0, pw, h - 0.08, d);
    sh.box(st, 0, oh + (h - 0.08 - oh) / 2, 0, ow, h - 0.08 - oh, d);
    plank(sh, man, 0, h - 0.04, 0.03, w + 0.1, 0.08, d + 0.06, 0.012);
    // firebox
    sh.box('paint_charcoal', 0, oh / 2, -d / 2 + 0.03, ow, oh, 0.06);
    sh.box('marble_dark', 0, 0.02, 0.02, ow, 0.04, d - 0.04);
    for (const sx of [-1, 1]) sh.box('metal_black', sx * (ow / 2 - 0.01), oh / 2, 0, 0.02, oh, d - 0.08);
    // grate + logs + embers
    sh.box('metal_black', 0, 0.09, 0, ow * 0.6, 0.02, d * 0.45);
    for (const sx of [-1, 1]) sh.box('metal_black', sx * ow * 0.26, 0.065, 0, 0.02, 0.05, d * 0.45);
    sh.cyl('bark', -0.04, 0.15, 0.02, 0.05, ow * 0.5, { axis: 'x', seg: 8, ry: 0.15 });
    sh.cyl('bark', 0.05, 0.15, -0.08, 0.045, ow * 0.45, { axis: 'x', seg: 8, ry: -0.2 });
    sh.cyl('bark', 0, 0.23, -0.03, 0.04, ow * 0.4, { axis: 'x', seg: 8, ry: 0.4 });
    sh.box('emit_amber', 0, 0.105, 0, ow * 0.4, 0.012, d * 0.3);
    // mantel decor
    if (pick(o, 'decor', true)) { sh.rbox('laminate_black', -w * 0.3, h + 0.11, 0, 0.16, 0.22, 0.025, 0.004, { seg: 1, rx: -0.12 }); sh.lathe('brass', w * 0.3, h, 0, [[0.03, 0], [0.012, 0.02], [0.012, 0.16], [0.03, 0.18]], { seg: 10 }); }
  },

  // Tall potted plant. o.pot material key.
  plant(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), pot = pick(o, 'pot', 'ceramic'), pr = Math.min(w, d) * 0.36;
    sh.lathe(pot, 0, 0, 0, [[pr * 0.7, 0], [pr * 0.74, 0.02], [pr, 0.4], [pr * 1.02, 0.44], [pr * 0.9, 0.44]], { seg: 16 });
    sh.cyl('soil', 0, 0.41, 0, pr * 0.9, 0.02, { seg: 14 });
    sh.cyl('bark', 0, 0.42 + (h * 0.5) / 2, 0, 0.018, h * 0.5, { seg: 6, rTop: 0.012, rz: 0.05 });
    const n = 13;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = i * 2.4 + R() * 0.5, y = 0.62 + t * (h - 0.78), out = (0.1 + 0.16 * Math.sin(t * PI) + 0.05) * (0.85 + R() * 0.3);
      const lx = Math.cos(a) * out, lz = Math.sin(a) * out, len = 0.17 + 0.07 * Math.sin(t * PI) + R() * 0.03;
      sh.sphere('leaves', lx, y, lz, 1, { seg: 7, rings: 5, sx: len, sy: 0.012, sz: len * 0.55, ry: -a, rz: 0.5 - t * 0.9 + (R() - 0.5) * 0.3 });
      sh.cyl('leaves', lx * 0.5, y - 0.02, lz * 0.5, 0.004, out, { axis: 'x', seg: 4, ry: -a, rz: 0.3 });
    }
  },

  plant_small(sh, w, h, d, o) {
    const pr = Math.min(w, d) * 0.3, R = rng(seedOf(sh, o));
    sh.lathe(pick(o, 'pot', 'tile_terracotta'), 0, 0, 0, [[pr * 0.7, 0], [pr, h * 0.38], [pr * 1.06, h * 0.4], [pr * 0.9, h * 0.4]], { seg: 12 });
    sh.cyl('soil', 0, h * 0.37, 0, pr * 0.88, 0.012, { seg: 10 });
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + R(), tilt = 0.35 + R() * 0.5, l = h * (0.4 + R() * 0.25); sh.sphere('leaves', Math.cos(a) * l * 0.25, h * 0.4 + l * 0.42, Math.sin(a) * l * 0.25, 1, { seg: 6, rings: 4, sx: 0.022, sy: l * 0.5, sz: 0.012, ry: -a, rz: -tilt }); }
  },

  // Framed abstract artwork, hangs flat against the wall behind it (-Z).
  // o.style: 'blocks' | 'stripes' | 'circles'; o.frame: material key; o.seed
  painting(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), fr = pick(o, 'frame', R() < 0.5 ? 'wood_black' : 'wood_oak'), fw = 0.035;
    const styles = ['blocks', 'stripes', 'circles'], st = pick(o, 'style', styles[(R() * 3) | 0]);
    sh.box(fr, 0, h - fw / 2, 0, w, fw, d); sh.box(fr, 0, fw / 2, 0, w, fw, d);
    for (const sx of [-1, 1]) sh.box(fr, sx * (w / 2 - fw / 2), h / 2, 0, fw, h - fw * 2, d);
    const iw = w - fw * 2, ih = h - fw * 2, z = d / 2 - 0.014;
    const pal = [['paint_navy', 'paint_terra', 'paint_cream', 'fabric_mustard', 'paint_charcoal'], ['paint_sage', 'paint_cream', 'paint_charcoal', 'paint_terra', 'paint_white'], ['paint_blue', 'paint_white', 'paint_navy', 'plastic_orange', 'paint_grey']][(R() * 3) | 0];
    sh.box(pal[2], 0, h / 2, z - 0.004, iw, ih, 0.006);
    if (st === 'blocks') {
      for (let i = 0; i < 6; i++) { const bw = iw * (0.15 + R() * 0.4), bh = ih * (0.15 + R() * 0.45); const x = (R() - 0.5) * (iw - bw), y = fw + bh / 2 + R() * (ih - bh); sh.box(pal[(R() * 5) | 0], x, y, z + i * 0.0008, bw, bh, 0.002); }
    } else if (st === 'stripes') {
      const n = 5 + ((R() * 5) | 0); let x = -iw / 2;
      for (let i = 0; i < n; i++) { const bw = iw / n * (0.5 + R() * 0.5); sh.box(pal[(i + ((R() * 2) | 0)) % 5], x + iw / n / 2, h / 2, z, bw, ih * (0.6 + R() * 0.4), 0.002); x += iw / n; }
    } else {
      for (let i = 0; i < 4; i++) { const r = Math.min(iw, ih) * (0.12 + R() * 0.22); sh.cyl(pal[(R() * 5) | 0], (R() - 0.5) * (iw - r * 2), fw + r + R() * (ih - r * 2), z + i * 0.0008, r, 0.002, { axis: 'z', seg: 22 }); }
      sh.box(pal[4], 0, fw + ih * (0.3 + R() * 0.4), z + 0.004, iw, 0.012, 0.002);
    }
  },

  // Pleated curtain on a rod. o.fabric, o.open (true = drawn to both sides)
  curtain(sh, w, h, d, o) {
    const f = pick(o, 'fabric', 'fabric_beige'), R = rng(seedOf(sh, o));
    sh.cyl('metal_black', 0, h - 0.03, 0, 0.012, w + 0.12, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) sh.sphere('metal_black', sx * (w / 2 + 0.06), h - 0.03, 0, 0.022, { seg: 8, rings: 6 });
    const open = pick(o, 'open', true);
    const spans = open ? [[-w / 2, -w / 2 + w * 0.2], [w / 2 - w * 0.2, w / 2]] : [[-w / 2, w / 2]];
    for (const [a, b] of spans) {
      const n = Math.max(3, Math.round((b - a) / (open ? 0.055 : 0.11)));
      for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, r = (b - a) / n * 0.62; sh.cyl(f, x, (h - 0.05) / 2 + 0.01, (i % 2 ? 1 : -1) * 0.014 + (R() - 0.5) * 0.008, r, h - 0.07, { seg: 6, open: true }); }
    }
  },

  wall_clock(sh, w, h, d, o) {
    const r = Math.min(w, h) / 2, z = d / 2;
    sh.cyl(pick(o, 'rim', 'metal_black'), 0, r, 0, r, d, { axis: 'z', seg: 28 });
    sh.cyl('plastic_white', 0, r, z - 0.004, r * 0.9, 0.012, { axis: 'z', seg: 28 });
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; sh.box('metal_black', Math.sin(a) * r * 0.76, r + Math.cos(a) * r * 0.76, z + 0.003, 0.008, i % 3 ? 0.02 : 0.04, 0.002, { rz: -a }); }
    sh.box('metal_black', 0.03, r + 0.035, z + 0.005, 0.012, r * 0.5, 0.003, { rz: -0.7 });
    sh.box('metal_black', -0.045, r + 0.03, z + 0.007, 0.008, r * 0.72, 0.003, { rz: 1.0 });
    sh.cyl('metal_black', 0, r, z + 0.008, 0.012, 0.006, { axis: 'z', seg: 10 });
  },

  books(sh, w, h, d, o) { const R = rng(seedOf(sh, o)); bookStack(sh, R, 0, 0, 0, pick(o, 'n', 4), R() * 3); },

  // Baby grand piano, keyboard toward +Z.
  piano(sh, w, h, d, o) {
    const b = pick(o, 'finish', 'wood_black'), top = h, bodyH = 0.3, y0 = top - bodyH;
    const hw = w / 2, zf = d / 2 - 0.34, zb = -d / 2;
    // plan outline (x, z) of the case behind the keyboard; extruded shape lives in XY so z is negated
    const pl = [[-hw, -zf], [hw, -zf], [hw, -(zf - 0.55)], [hw * 0.92, -(zb * 0.35)], [hw * 0.5, -(zb * 0.78)], [hw * 0.05, -zb], [-hw * 0.55, -zb], [-hw * 0.92, -(zb * 0.86)], [-hw, -(zb * 0.5)]];
    sh.extrude(b, 0, y0 + bodyH / 2, 0, pl, bodyH, { rx: -PI / 2, bevel: 0.012, curve: 4 });
    // raised lid on a prop stick
    sh.group({ x: -hw, y: top + 0.012, z: 0, rz: 0.42 }, (g) => { g.extrude(b, hw, 0, 0, pl, 0.02, { rx: -PI / 2 }); });
    sh.cyl(b, hw * 0.55, top + 0.26, -0.1, 0.008, 0.56, { seg: 5, rz: 0.2 });
    sh.box('brass', 0, top - 0.04, -d * 0.1, w * 0.8, 0.012, d * 0.5);
    // keyboard block
    sh.rbox(b, 0, y0 + 0.07, d / 2 - 0.17, w, 0.14, 0.34, 0.01, { seg: 1 });
    for (const sx of [-1, 1]) sh.rbox(b, sx * (hw - 0.04), y0 + 0.17, d / 2 - 0.17, 0.08, 0.08, 0.34, 0.01, { seg: 1 });
    sh.box('plastic_white', 0, y0 + 0.148, d / 2 - 0.1, w - 0.18, 0.016, 0.15);
    const nk = 30; for (let i = 0; i < nk; i++) { if (i % 7 === 2 || i % 7 === 6) continue; sh.box('laminate_black', -(w - 0.2) / 2 + (w - 0.2) * (i + 0.5) / nk, y0 + 0.162, d / 2 - 0.135, 0.014, 0.014, 0.09); }
    sh.box(b, 0, y0 + 0.24, d / 2 - 0.3, w - 0.16, 0.2, 0.02, { rx: -0.12 });        // music desk / fallboard
    // legs, lyre
    for (const [x, z] of [[-hw + 0.12, zf - 0.05], [hw - 0.12, zf - 0.05], [0.05, zb + 0.3]]) { sh.cyl(b, x, y0 / 2, z, 0.035, y0, { seg: 8, rTop: 0.055 }); sh.sphere('brass', x, 0.03, z, 0.03, { seg: 8, rings: 5 }); }
    sh.box(b, 0, y0 * 0.45, zf - 0.18, 0.05, y0 * 0.9, 0.04); sh.box(b, 0, 0.08, zf - 0.14, 0.22, 0.05, 0.1);
    for (const sx of [-1, 0, 1]) sh.box('brass', sx * 0.07, 0.06, zf - 0.07, 0.03, 0.012, 0.07);
  },
};
