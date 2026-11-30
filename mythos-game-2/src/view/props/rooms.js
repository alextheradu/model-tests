// Bedroom, bathroom and office furniture.
import { PI, pick, rng, seedOf, plank, legs4, doors, drawers, bookStack } from './util.js';

function bed(sh, w, h, d, o, pillows) {
  const frame = pick(o, 'wood', 'wood_walnut'), head = pick(o, 'head', 'fabric_grey'), cover = pick(o, 'fabric', 'fabric_navy'), sheet = pick(o, 'sheet', 'fabric_white');
  const headH = pick(o, 'headH', w > 1.3 ? 1.1 : 1.0), baseY = 0.14, mTop = h - 0.02;
  legs4(sh, frame, w, d, baseY, 0.06, 0.05);
  sh.rbox(frame, 0, baseY + 0.07, 0.02, w, 0.14, d - 0.06, 0.012, { seg: 1 });
  // headboard (at -Z) with upholstered panels
  sh.rbox(frame, 0, headH / 2, -d / 2 + 0.035, w + 0.04, headH, 0.07, 0.012, { seg: 1 });
  const np = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i < np; i++) sh.rbox(head, -w / 2 + w * (i + 0.5) / np, baseY + 0.3 + (headH - baseY - 0.34) / 2, -d / 2 + 0.085, w / np - 0.02, headH - baseY - 0.34, 0.05, 0.022);
  // mattress, duvet, fold, pillows
  sh.rbox(sheet, 0, baseY + 0.14 + (mTop - baseY - 0.14) / 2, 0.04, w - 0.04, mTop - baseY - 0.14, d - 0.14, 0.06);
  sh.rbox(cover, 0, mTop - 0.04, d * 0.16, w + 0.03, 0.12, d * 0.66, 0.05);
  sh.rbox(sheet, 0, mTop + 0.005, -d * 0.2, w + 0.02, 0.06, 0.2, 0.028);
  for (let i = 0; i < pillows; i++) {
    const px = pillows === 1 ? 0 : (i - 0.5) * (w * 0.48);
    sh.rbox(sheet, px, mTop + 0.08, -d / 2 + 0.36, pillows === 1 ? w * 0.6 : w * 0.42, 0.13, 0.36, 0.06, { rx: -0.25 });
  }
  if (pick(o, 'throw', true)) sh.rbox(pick(o, 'throwFabric', 'fabric_beige'), 0, mTop + 0.02, d / 2 - 0.36, w + 0.05, 0.035, 0.42, 0.016, { seg: 1 });
}

export const rooms = {
  bed_double(sh, w, h, d, o) { bed(sh, w, h, d, o, 2); },
  bed_single(sh, w, h, d, o) { bed(sh, w, h, d, o, 1); },

  nightstand(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), lh = 0.12;
    legs4(sh, pick(o, 'legs', 'metal_black'), w, d, lh, 0.045, 0.025, 0, true);
    sh.rbox(wd, 0, lh + (h - lh) / 2, -0.01, w, h - lh, d - 0.02, 0.008, { seg: 1 });
    drawers(sh, pick(o, 'front', wd), -w / 2 + 0.012, w / 2 - 0.012, lh + 0.012, h - 0.016, d / 2 - 0.02, [1, 1], { handle: 'knob', hmat: pick(o, 'handles', 'brass') });
  },

  // o.wood, o.front, o.mirror (middle door mirrored)
  wardrobe(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_white'), front = pick(o, 'front', wd);
    sh.box('laminate_black', 0, 0.04, -0.02, w - 0.04, 0.08, d - 0.08);
    sh.box(wd, 0, 0.08 + (h - 0.08) / 2, -0.012, w, h - 0.08, d - 0.024);
    plank(sh, wd, 0, h - 0.015, 0, w + 0.03, 0.03, d + 0.02, 0.004);
    const n = Math.max(2, Math.round(w / 0.55));
    doors(sh, front, -w / 2 + 0.01, w / 2 - 0.01, 0.09, h - 0.035, d / 2 - 0.024, n, { hmat: pick(o, 'handles', 'metal_black'), handleY: h * 0.5 });
    if (pick(o, 'mirror', false)) { const cw = (w - 0.02) / n, i = (n / 2) | 0; sh.box('mirror', -w / 2 + 0.01 + cw * (i + 0.5), h * 0.52, d / 2 - 0.004, cw - 0.12, h * 0.7, 0.003); }
  },

  dresser(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_oak'), lh = 0.13, R = rng(seedOf(sh, o));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.cyl(pick(o, 'legs', wd), sx * (w / 2 - 0.07), lh / 2, sz * (d / 2 - 0.07), 0.016, lh, { seg: 6, rTop: 0.026 });
    sh.rbox(wd, 0, lh + (h - lh) / 2, -0.01, w, h - lh, d - 0.02, 0.01, { seg: 1 });
    for (const sx of [-1, 1]) drawers(sh, pick(o, 'front', wd), sx < 0 ? -w / 2 + 0.014 : 0.003, sx < 0 ? -0.003 : w / 2 - 0.014, lh + 0.014, h - 0.02, d / 2 - 0.02, [1, 1, 1.15], { handle: 'cup', hmat: pick(o, 'handles', 'brass') });
    if (pick(o, 'decor', true)) { bookStack(sh, R, -w * 0.25, h, 0, 2, 0.2); sh.lathe('ceramic', w * 0.25, h, -0.04, [[0.04, 0], [0.065, 0.05], [0.05, 0.14], [0.025, 0.19], [0.032, 0.2]], { seg: 12 }); }
  },

  // Desk with a drawer pedestal on the -X side. o.wood, o.frame
  desk(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_oak'), fr = pick(o, 'frame', 'metal_black');
    plank(sh, wd, 0, h - 0.02, 0, w, 0.04, d, 0.01);
    const pw = 0.42, px = -w / 2 + pw / 2 + 0.01;
    sh.rbox(pick(o, 'ped', 'laminate_white'), px, (h - 0.04) / 2 + 0.01, -0.02, pw - 0.02, h - 0.06, d - 0.08, 0.006, { seg: 1 });
    drawers(sh, pick(o, 'ped', 'laminate_white'), px - pw / 2 + 0.014, px + pw / 2 - 0.014, 0.03, h - 0.05, d / 2 - 0.06, [1, 1, 1.5], { handle: 'strip', hmat: 'metal_black' });
    // right-hand leg frame + modesty panel
    const lx = w / 2 - 0.05;
    for (const sz of [-1, 1]) sh.box(fr, lx, (h - 0.04) / 2, sz * (d / 2 - 0.06), 0.035, h - 0.04, 0.035);
    sh.box(fr, lx, 0.018, 0, 0.035, 0.035, d - 0.12); sh.box(fr, lx, h - 0.058, 0, 0.035, 0.035, d - 0.12);
    sh.box(wd, 0.2, h * 0.62, -d / 2 + 0.04, w - pw - 0.14, h * 0.36, 0.018);
    // cable tray + grommet
    sh.cyl('plastic_black', w * 0.2, h + 0.002, -d / 2 + 0.09, 0.03, 0.004, { seg: 12 });
  },

  office_chair(sh, w, h, d, o) {
    const f = pick(o, 'fabric', 'fabric_black'), pl = 'plastic_black', sy = 0.48;
    for (let k = 0; k < 5; k++) {
      const a = k * PI * 0.4 + 0.3, r = Math.min(w, d) * 0.46;
      sh.box(pl, Math.cos(a) * r / 2, 0.075, Math.sin(a) * r / 2, r, 0.03, 0.045, { ry: -a, rz: -0.08 });
      sh.sphere('rubber', Math.cos(a) * r, 0.032, Math.sin(a) * r, 0.032, { seg: 8, rings: 6 });
    }
    sh.cyl('chrome', 0, 0.26, 0, 0.024, 0.34, { seg: 10 });
    sh.cyl(pl, 0, sy - 0.07, 0, 0.09, 0.05, { seg: 10 });
    sh.rbox(f, 0, sy, 0.02, w * 0.78, 0.09, d * 0.76, 0.04);
    // back: lumbar + upper, on a spine
    sh.box(pl, 0, sy + 0.2, -d * 0.36, 0.06, 0.4, 0.03, { rx: -0.14 });
    sh.rbox(f, 0, sy + 0.32, -d * 0.39, w * 0.7, 0.4, 0.06, 0.03, { rx: -0.14 });
    sh.rbox(f, 0, sy + (h - sy) * 0.86, -d * 0.44, w * 0.5, (h - sy) * 0.22, 0.05, 0.025, { rx: -0.1 });
    for (const sx of [-1, 1]) { sh.box(pl, sx * w * 0.42, sy + 0.12, -0.02, 0.03, 0.2, 0.04); sh.rbox(pl, sx * w * 0.42, sy + 0.23, 0.02, 0.055, 0.03, 0.26, 0.012, { seg: 1 }); }
  },

  // o.off = dark screen
  monitor(sh, w, h, d, o) {
    sh.rbox('metal_dark', 0, 0.008, 0, w * 0.4, 0.016, d, 0.006, { seg: 1 });
    sh.box('metal_dark', 0, h * 0.3, -d * 0.2, 0.05, h * 0.55, 0.025, { rx: 0.12 });
    const ph = h * 0.74, py = h - ph / 2;
    sh.rbox('plastic_black', 0, py, -d * 0.05, w, ph, 0.022, 0.006, { seg: 1 });
    sh.box(pick(o, 'off', false) ? 'screen' : 'emit_screen', 0, py + 0.004, -d * 0.05 + 0.012, w - 0.02, ph - 0.03, 0.002);
  },

  laptop(sh, w, h, d, o) {
    sh.rbox('metal_brushed', 0, 0.008, 0.01, w, 0.016, d - 0.02, 0.005, { seg: 1 });
    sh.box('laminate_black', 0, 0.0165, -0.005, w * 0.84, 0.002, d * 0.42);
    sh.box('metal_dark', 0, 0.0165, d * 0.3, w * 0.34, 0.002, d * 0.26);
    sh.group({ x: 0, y: 0.016, z: -d / 2 + 0.012, rx: -0.3 }, (g) => { g.rbox('metal_brushed', 0, (h - 0.016) / 2, 0, w, h - 0.016, 0.008, 0.003, { seg: 1 }); g.box(pick(o, 'off', false) ? 'screen' : 'emit_screen', 0, (h - 0.016) / 2, 0.005, w - 0.02, h - 0.04, 0.002); });
  },

  // ---------------------------------------------------------------- bathroom
  toilet(sh, w, h, d, o) {
    const c = 'ceramic', seatY = 0.4;
    // pedestal + bowl (front toward +Z), cistern against the wall (-Z)
    sh.rbox(c, 0, 0.19, -0.02, w * 0.5, 0.38, d * 0.5, 0.05);
    sh.sphere(c, 0, seatY - 0.02, d * 0.14, 1, { seg: 14, rings: 8, sx: w * 0.48, sy: 0.2, sz: d * 0.36, t0: PI * 0.5, t1: PI * 0.5 });
    sh.cyl(c, 0, seatY - 0.012, d * 0.14, 1, 0.03, { seg: 18, sx: w * 0.48, sz: d * 0.36 });
    sh.cyl('plastic_white', 0, seatY + 0.012, d * 0.14, 1, 0.02, { seg: 18, sx: w * 0.47, sz: d * 0.355 });
    sh.cyl('plastic_white', 0, seatY + 0.03, d * 0.13, 1, 0.016, { seg: 18, sx: w * 0.46, sz: d * 0.34 });
    sh.rbox(c, 0, seatY + (h - seatY) / 2 + 0.01, -d / 2 + 0.1, w * 0.96, h - seatY - 0.02, 0.19, 0.03);
    sh.rbox(c, 0, h - 0.012, -d / 2 + 0.1, w, 0.03, 0.21, 0.012, { seg: 1 });
    sh.cyl('chrome', 0, h + 0.006, -d / 2 + 0.1, 0.022, 0.008, { seg: 12 });
  },

  // Free-standing tub, taps at the -Z end.
  bathtub(sh, w, h, d, o) {
    const c = pick(o, 'finish', 'ceramic'), r = w * 0.42, hw = w / 2, hd = d / 2;
    const outline = (inset, n = 6) => { const pts = [], rr = r - inset * 0.6, x = hw - inset, z = hd - inset; for (const [cx, cz, a0] of [[x - rr, z - rr, 0], [-(x - rr), z - rr, PI / 2], [-(x - rr), -(z - rr), PI], [x - rr, -(z - rr), PI * 1.5]]) for (let i = 0; i <= n; i++) { const a = a0 + (PI / 2) * i / n; pts.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); } return pts; };
    sh.extrude(c, 0, h / 2 + 0.03, 0, outline(0), h - 0.06, { rx: -PI / 2, holes: [outline(0.06).reverse()], bevel: 0.012 });
    sh.extrude(c, 0, 0.12, 0, outline(0.05), 0.06, { rx: -PI / 2 });
    sh.rbox(c, 0, 0.03, 0, w * 0.7, 0.06, d * 0.8, 0.02, { seg: 1 });
    sh.cyl('chrome', 0, 0.152, d * 0.2, 0.03, 0.004, { seg: 10 });
    // floor-standing filler
    sh.cyl('chrome', hw * 0.55, (h + 0.25) / 2, -hd - 0.0 + 0.04, 0.014, h + 0.25, { seg: 8 });
    sh.tube('chrome', [[hw * 0.55, h + 0.24, -hd + 0.04], [hw * 0.55, h + 0.3, -hd + 0.06], [hw * 0.5, h + 0.3, -hd + 0.2], [hw * 0.48, h + 0.24, -hd + 0.24]], 0.013, { seg: 10, rseg: 6 });
    sh.box('chrome', hw * 0.55 + 0.04, h + 0.12, -hd + 0.04, 0.07, 0.014, 0.014);
  },

  // Corner shower: glass on +X and +Z, fittings on the -Z wall.
  shower(sh, w, h, d, o) {
    sh.rbox('ceramic', 0, 0.04, 0, w, 0.08, d, 0.012, { seg: 1 });
    sh.cyl('chrome', 0, 0.082, 0, 0.05, 0.004, { seg: 12 });
    const gh = h - 0.12;
    sh.box('glass', w / 2 - 0.006, 0.08 + gh / 2, 0, 0.01, gh, d - 0.03);
    sh.box('glass', -w * 0.2, 0.08 + gh / 2, d / 2 - 0.006, w * 0.6, gh, 0.01);
    sh.box('glass', w * 0.3, 0.08 + gh / 2, d / 2 - 0.006, w * 0.38, gh, 0.01);       // door leaf
    for (const [x, z] of [[w / 2 - 0.008, d / 2 - 0.008], [w / 2 - 0.008, -d / 2 + 0.01], [-w / 2 + 0.01, d / 2 - 0.008]]) sh.box('chrome', x, 0.08 + gh / 2, z, 0.02, gh, 0.02);
    sh.box('chrome', 0, 0.08 + gh + 0.01, d / 2 - 0.008, w, 0.02, 0.02); sh.box('chrome', w / 2 - 0.008, 0.08 + gh + 0.01, 0, 0.02, 0.02, d);
    sh.cyl('chrome', w * 0.12, 1.0, d / 2 + 0.03, 0.01, 0.3, { seg: 6 });                 // door handle
    // riser, head, mixer
    sh.cyl('chrome', -w * 0.1, 1.5, -d / 2 + 0.04, 0.012, 1.1, { seg: 8 });
    sh.tube('chrome', [[-w * 0.1, 2.04, -d / 2 + 0.04], [-w * 0.1, 2.1, -d / 2 + 0.08], [-w * 0.1, 2.1, -d / 2 + 0.3]], 0.012, { seg: 8, rseg: 6 });
    sh.cyl('chrome', -w * 0.1, 2.08, -d / 2 + 0.32, 0.11, 0.014, { seg: 16 });
    sh.rbox('chrome', -w * 0.1, 1.1, -d / 2 + 0.04, 0.26, 0.05, 0.05, 0.02, { seg: 1 });
    sh.rbox('plastic_white', -w * 0.32, 1.25, -d / 2 + 0.06, 0.18, 0.02, 0.1, 0.006, { seg: 1 });
    sh.cyl('plastic_blue', -w * 0.35, 1.33, -d / 2 + 0.06, 0.025, 0.14, { seg: 8 });
  },

  // o.wood, o.top
  vanity(sh, w, h, d, o) {
    const wd = pick(o, 'wood', 'wood_walnut'), top = pick(o, 'top', 'marble');
    sh.rbox(wd, 0, 0.2 + (h - 0.24) / 2, -0.01, w, h - 0.44, d - 0.02, 0.008, { seg: 1 });       // wall-hung carcass
    doors(sh, wd, -w / 2 + 0.01, w / 2 - 0.01, 0.42, h - 0.05, d / 2 - 0.02, Math.max(2, Math.round(w / 0.5)), { handle: 'edge', hmat: 'metal_black' });
    legs4(sh, 'metal_black', w, d, 0.4, 0.05, 0.022, 0, true);
    sh.rbox(top, 0, h - 0.02, 0, w + 0.01, 0.04, d + 0.01, 0.006, { seg: 1 });
    // vessel basin + tap
    sh.lathe('ceramic', 0, h, 0.02, [[0.08, 0], [0.16, 0.025], [0.2, 0.11], [0.205, 0.12], [0.19, 0.12], [0.14, 0.035], [0.04, 0.02], [0, 0.02]], { seg: 18 });
    sh.cyl('chrome', 0, h + 0.022, 0.02, 0.02, 0.004, { seg: 8 });
    sh.cyl('chrome', 0, h + 0.1, -d / 2 + 0.07, 0.016, 0.2, { seg: 8 });
    sh.cyl('chrome', 0, h + 0.19, -d / 2 + 0.13, 0.012, 0.14, { axis: 'z', seg: 8 });
    sh.box('chrome', 0.035, h + 0.21, -d / 2 + 0.07, 0.05, 0.01, 0.014);
    sh.cyl('ceramic', -w * 0.34, h + 0.06, 0.0, 0.03, 0.12, { seg: 10 }); sh.cyl('chrome', -w * 0.34, h + 0.13, 0, 0.012, 0.03, { seg: 6 });
  },

  mirror(sh, w, h, d, o) {
    const fr = pick(o, 'frame', 'metal_black'), fw = 0.018;
    if (pick(o, 'round', false)) { const r = Math.min(w, h) / 2; sh.cyl(fr, 0, r, 0, r, d, { axis: 'z', seg: 32 }); sh.cyl('mirror', 0, r, d / 2 + 0.001, r - fw, 0.003, { axis: 'z', seg: 32 }); return; }
    sh.rbox(fr, 0, h / 2, 0, w, h, d, 0.006, { seg: 1 });
    sh.box('mirror', 0, h / 2, d / 2 + 0.001, w - fw * 2, h - fw * 2, 0.003);
  },

  towel_rack(sh, w, h, d, o) {
    const y = h - 0.04;
    sh.cyl('chrome', 0, y, d * 0.7, 0.009, w, { axis: 'x', seg: 8 });
    for (const sx of [-1, 1]) { sh.cyl('chrome', sx * (w / 2 - 0.02), y, d * 0.35, 0.007, d * 0.7, { axis: 'z', seg: 6 }); sh.cyl('chrome', sx * (w / 2 - 0.02), y, 0.004, 0.022, 0.008, { axis: 'z', seg: 10 }); }
    const f = pick(o, 'fabric', 'fabric_white');
    sh.rbox(f, -w * 0.08, y - (h - 0.06) / 2 + 0.012, d * 0.7 + 0.014, w * 0.52, h - 0.06, 0.018, 0.008, { seg: 1 });
    sh.rbox(f, -w * 0.08, y - (h - 0.2) / 2 + 0.012, d * 0.7 - 0.014, w * 0.52, h - 0.2, 0.018, 0.008, { seg: 1 });
    sh.rbox(f, -w * 0.08, y + 0.008, d * 0.7, w * 0.52, 0.024, 0.05, 0.01, { seg: 1 });
  },

  // ---------------------------------------------------------------- office / tech
  file_cabinet(sh, w, h, d, o) {
    const m = pick(o, 'color', 'laminate_grey');
    sh.rbox(m, 0, h / 2, -0.01, w, h, d - 0.02, 0.008, { seg: 1 });
    const n = Math.max(2, Math.round(h / 0.33)), dh = (h - 0.04) / n;
    for (let i = 0; i < n; i++) {
      const cy = 0.02 + dh * (i + 0.5);
      sh.rbox(m, 0, cy, d / 2 - 0.011, w - 0.02, dh - 0.008, 0.018, 0.004, { seg: 1 });
      sh.rbox('metal_brushed', 0, cy + dh * 0.18, d / 2 + 0.008, w * 0.36, 0.022, 0.02, 0.006, { seg: 1 });
      sh.box('paper', 0, cy - dh * 0.12, d / 2 + 0.0, w * 0.26, 0.04, 0.002); sh.box('metal_brushed', 0, cy - dh * 0.12, d / 2 - 0.001, w * 0.3, 0.052, 0.002);
    }
    sh.cyl('metal_brushed', w / 2 - 0.045, h - 0.035, d / 2, 0.01, 0.006, { axis: 'z', seg: 8 });
  },

  // 42U style rack with blinking server faces.
  server_rack(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o)), fr = 'metal_black';
    sh.box(fr, 0, 0.03, 0, w, 0.06, d); sh.box(fr, 0, h - 0.03, 0, w, 0.06, d);
    for (const sx of [-1, 1]) { sh.box(fr, sx * (w / 2 - 0.012), h / 2, 0, 0.024, h - 0.12, d); for (const sz of [-1, 1]) sh.box('metal_dark', sx * (w / 2 - 0.04), h / 2, sz * (d / 2 - 0.02), 0.03, h - 0.12, 0.03); }
    sh.box(fr, 0, h / 2, -d / 2 + 0.01, w - 0.048, h - 0.12, 0.02);
    // units
    const zf = d / 2 - 0.06, iw = w - 0.11; let y = 0.1;
    const leds = ['emit_green', 'emit_green', 'emit_amber', 'emit_blue'];
    while (y < h - 0.16) {
      const u = R() < 0.25 ? 0.088 : R() < 0.5 ? 0.132 : 0.044, r = R();
      if (y + u > h - 0.1) break;
      if (r < 0.12) { y += u; continue; }
      sh.box(r < 0.5 ? 'metal_dark' : 'polymer_grey', 0, y + u / 2, zf - 0.2, iw, u - 0.006, 0.42);
      sh.box('laminate_black', 0, y + u / 2, zf + 0.011, iw, u - 0.008, 0.004);
      if (r > 0.75) for (let i = 0; i < 8; i++) sh.box('metal_dark', -iw / 2 + iw * (i + 0.5) / 8, y + u / 2, zf + 0.014, iw / 8 - 0.008, u - 0.02, 0.004);     // drive bays
      else sh.box('acoustic', -iw * 0.12, y + u / 2, zf + 0.014, iw * 0.6, u - 0.018, 0.003);
      const nl = 2 + ((R() * 4) | 0);
      for (let i = 0; i < nl; i++) sh.box(leds[(R() * 4) | 0], iw / 2 - 0.02 - i * 0.016, y + u / 2 + (u > 0.05 ? 0.012 : 0), zf + 0.015, 0.007, 0.007, 0.004);
      y += u;
    }
    // cable loom up the side + top fan tray
    sh.tube('plastic_blue', [[w / 2 - 0.06, 0.12, -d / 2 + 0.06], [w / 2 - 0.07, h * 0.5, -d / 2 + 0.07], [w / 2 - 0.06, h - 0.1, -d / 2 + 0.06]], 0.012, { seg: 8, rseg: 5 });
    sh.tube('plastic_yellow', [[w / 2 - 0.09, 0.12, -d / 2 + 0.06], [w / 2 - 0.1, h * 0.45, -d / 2 + 0.05], [w / 2 - 0.09, h - 0.1, -d / 2 + 0.06]], 0.009, { seg: 8, rseg: 5 });
    for (const sx of [-1, 1]) sh.cyl('metal_dark', sx * w * 0.2, h + 0.004, 0, 0.09, 0.008, { seg: 14 });
    // glass door on the front
    sh.box('glass_dark', 0, h / 2, d / 2 - 0.008, w - 0.07, h - 0.14, 0.006);
    sh.box('metal_brushed', w / 2 - 0.06, h * 0.52, d / 2 + 0.0, 0.02, 0.12, 0.012);
  },

  safe(sh, w, h, d, o) {
    const m = pick(o, 'color', 'metal_dark');
    sh.rbox(m, 0, h / 2, -0.015, w, h, d - 0.03, 0.02);
    sh.rbox(m, 0, h / 2, d / 2 - 0.022, w - 0.07, h - 0.07, 0.04, 0.012, { seg: 1 });
    for (const sy of [-1, 1]) sh.cyl('steel', -w / 2 + 0.05, h / 2 + sy * h * 0.3, d / 2 - 0.005, 0.016, 0.09, { seg: 8 });
    // dial + three-spoke handle + keypad
    sh.cyl('steel', w * 0.1, h * 0.66, d / 2 + 0.008, 0.055, 0.02, { axis: 'z', seg: 20 });
    sh.cyl('metal_black', w * 0.1, h * 0.66, d / 2 + 0.024, 0.036, 0.016, { axis: 'z', seg: 16 });
    sh.cyl('steel', w * 0.1, h * 0.4, d / 2 + 0.014, 0.024, 0.03, { axis: 'z', seg: 10 });
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; sh.cyl('steel', w * 0.1 + Math.cos(a) * 0.05, h * 0.4 + Math.sin(a) * 0.05, d / 2 + 0.026, 0.008, 0.1, { seg: 6, rz: a - PI / 2 }); sh.sphere('steel', w * 0.1 + Math.cos(a) * 0.1, h * 0.4 + Math.sin(a) * 0.1, d / 2 + 0.026, 0.014, { seg: 6, rings: 5 }); }
    sh.box('laminate_black', -w * 0.18, h * 0.66, d / 2 + 0.001, 0.07, 0.1, 0.004); sh.box('emit_green', -w * 0.18, h * 0.66 + 0.035, d / 2 + 0.004, 0.04, 0.012, 0.002);
  },

  // Briefing whiteboard with a hand-drawn plan. Back against -Z.
  whiteboard(sh, w, h, d, o) {
    const R = rng(seedOf(sh, o));
    sh.rbox('metal_brushed', 0, h / 2, 0, w, h, d * 0.6, 0.006, { seg: 1 });
    sh.box('laminate_white', 0, h / 2, d * 0.31, w - 0.04, h - 0.04, 0.002);
    sh.box('metal_brushed', 0, 0.01, d * 0.6, w * 0.6, 0.012, d * 0.6);
    const cols = ['plastic_red', 'plastic_blue', 'plastic_black', 'plastic_green'];
    for (let i = 0; i < 3; i++) sh.cyl(cols[i], -0.12 + i * 0.1, 0.026, d * 0.6, 0.008, 0.11, { axis: 'x', seg: 6 });
    if (!pick(o, 'blank', false)) {
      const z = d * 0.31 + 0.002;
      // floor-plan sketch: rooms, arrows, notes
      sh.box('plastic_black', -w * 0.2, h * 0.5, z, w * 0.4, 0.006, 0.001); sh.box('plastic_black', -w * 0.2, h * 0.8, z, w * 0.4, 0.006, 0.001);
      sh.box('plastic_black', -w * 0.4, h * 0.65, z, 0.006, h * 0.3, 0.001); sh.box('plastic_black', 0, h * 0.65, z, 0.006, h * 0.3, 0.001); sh.box('plastic_black', -w * 0.22, h * 0.6, z, 0.006, h * 0.2, 0.001);
      for (let i = 0; i < 3; i++) { const x = -w * 0.34 + i * w * 0.12, a = (R() - 0.5) * 1.2; sh.box('plastic_red', x, h * 0.36, z, 0.1, 0.008, 0.001, { rz: a + 1.2 }); sh.cyl('plastic_red', x + 0.02, h * 0.42, z, 0.016, 0.001, { axis: 'z', seg: 3, rz: a }); }
      sh.cyl('plastic_blue', -w * 0.1, h * 0.66, z, 0.04, 0.001, { axis: 'z', seg: 14 }); sh.cyl('laminate_white', -w * 0.1, h * 0.66, z + 0.0006, 0.032, 0.001, { axis: 'z', seg: 14 });
      for (let i = 0; i < 6; i++) sh.box(i % 3 === 0 ? 'plastic_blue' : 'plastic_black', w * 0.26 + (R() - 0.5) * 0.04, h * 0.82 - i * 0.085, z, w * (0.22 + R() * 0.14), 0.007, 0.001);
      sh.box('plastic_yellow', w * 0.4, h * 0.2, z + 0.001, 0.075, 0.075, 0.002, { rz: 0.08 }); sh.box('plastic_green', w * 0.31, h * 0.21, z + 0.001, 0.075, 0.075, 0.002, { rz: -0.1 });
    }
  },

  printer(sh, w, h, d, o) {
    const c = pick(o, 'color', 'plastic_white');
    sh.rbox(c, 0, h * 0.36, 0, w, h * 0.72, d, 0.02);
    sh.rbox('plastic_grey', 0, h * 0.78, -0.01, w - 0.02, h * 0.12, d - 0.04, 0.012, { seg: 1 });
    sh.rbox(c, 0, h * 0.9, -0.02, w - 0.06, h * 0.12, d - 0.1, 0.012, { seg: 1 });
    sh.box('laminate_black', 0, h * 0.42, d / 2 - 0.02, w * 0.72, h * 0.14, 0.05);                 // output slot
    sh.box('paper', 0, h * 0.375, d / 2 + 0.03, w * 0.5, 0.004, 0.16);
    sh.rbox('plastic_grey', 0, h * 0.1, d / 2 + 0.005, w * 0.8, h * 0.16, 0.02, 0.006, { seg: 1 });   // tray
    sh.box('laminate_black', w * 0.3, h * 0.72, d / 2 - 0.04, w * 0.28, 0.006, 0.07, { rx: 0.5 });
    sh.box('emit_screen', w * 0.3, h * 0.724, d / 2 - 0.038, w * 0.16, 0.004, 0.04, { rx: 0.5 });
    sh.box('emit_green', w * 0.13, h * 0.71, d / 2 - 0.02, 0.008, 0.004, 0.008);
  },
};
