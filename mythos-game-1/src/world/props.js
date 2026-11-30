// Procedural prop library. Each prop is modelled with the Kit DSL in local
// space: origin at the footprint centre on the floor, "front" facing +z.
//   w / d  footprint in metres (x / z)      h  collision height
//   solid  blocks movement                  tall  blocks line of sight
//   light  optional baked glow {color, intensity, radius, y}

import { Kit } from './geokit.js';

const PAINT = [0xc9ced6, 0xd9a520, 0xc8642a, 0x2e8f8a, 0x40536f, 0xa83a32, 0x74835a, 0x8d93a0];
const cache = new Map();

export const PROPS = {
  crate: {
    w: 1, d: 1, h: 1, solid: true, variants: 6,
    build(k, v) {
      const c = PAINT[v % PAINT.length];
      k.box(0.94, 0.94, 0.94, 0, 0.5, 0, 'hull', { color: c });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.1, 1, 0.1, x * 0.45, 0.5, z * 0.45, 'dark');
      k.box(1, 0.07, 1, 0, 0.035, 0, 'dark'); k.box(1, 0.07, 1, 0, 0.965, 0, 'dark');
      k.box(0.5, 0.22, 0.02, 0, 0.6, 0.48, 'hull', { color: 0xe8eaee }); k.box(0.3, 0.05, 0.05, 0, 0.3, 0.49, 'chrome');
      k.box(0.02, 0.5, 0.5, 0.48, 0.5, 0, 'dark');
    },
  },
  crateTall: {
    w: 1, d: 1, h: 1.6, solid: true, tall: false, variants: 4,
    build(k, v) {
      const c = PAINT[(v + 2) % PAINT.length];
      k.box(0.92, 1.56, 0.92, 0, 0.8, 0, 'hull', { color: c });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.12, 1.6, 0.12, x * 0.44, 0.8, z * 0.44, 'dark');
      for (const y of [0.04, 0.8, 1.56]) k.box(1, 0.08, 1, 0, y, 0, 'dark');
      k.box(0.36, 0.36, 0.02, 0, 1.2, 0.47, 'hazard'); k.box(0.1, 0.04, 0.02, 0.3, 0.5, 0.47, 'glow', { color: 0x30ff80 });
    },
  },
  crateLong: {
    w: 2, d: 1, h: 0.8, solid: true, variants: 4,
    build(k, v) {
      k.box(1.94, 0.74, 0.92, 0, 0.4, 0, 'hull', { color: PAINT[(v + 4) % PAINT.length] });
      for (const x of [-0.95, -0.32, 0.32, 0.95]) k.box(0.08, 0.8, 0.98, x, 0.4, 0, 'dark');
      k.box(2, 0.06, 1, 0, 0.77, 0, 'dark'); k.box(0.3, 0.06, 0.06, -0.6, 0.5, 0.49, 'chrome'); k.box(0.3, 0.06, 0.06, 0.6, 0.5, 0.49, 'chrome');
    },
  },
  locker: {
    w: 1, d: 0.6, h: 2.1, solid: true, tall: true, variants: 4,
    build(k, v) {
      const c = [0x8d96a3, 0x5b6f8c, 0xb7bcc4, 0x7c6a52][v % 4];
      k.box(0.96, 2.05, 0.56, 0, 1.03, 0, 'hull', { color: c });
      k.box(1, 0.08, 0.6, 0, 2.08, 0, 'dark'); k.box(1, 0.1, 0.6, 0, 0.05, 0, 'dark');
      k.box(0.02, 1.9, 0.02, 0, 1.05, 0.29, 'dark');
      for (const x of [-0.24, 0.24]) {
        for (let i = 0; i < 4; i++) k.box(0.3, 0.025, 0.02, x, 1.7 + i * 0.06, 0.29, 'dark');
        k.box(0.04, 0.16, 0.04, x + (x < 0 ? 0.16 : -0.16), 1.1, 0.3, 'chrome');
      }
      k.box(0.05, 0.03, 0.02, 0.38, 1.3, 0.29, 'glow', { color: v % 2 ? 0x30ff80 : 0xff4030 });
    },
  },
  shelf: {
    w: 2, d: 0.7, h: 2.2, solid: true, tall: true, variants: 4,
    build(k, v) {
      for (const [x, z] of [[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]]) k.box(0.06, 2.2, 0.06, x, 1.1, z, 'dark');
      for (let s = 0; s < 4; s++) {
        const y = 0.15 + s * 0.62;
        k.box(1.96, 0.04, 0.66, 0, y, 0, 'hull', { color: 0x8a9099 });
        let x = -0.85;
        for (let i = 0; i < 5 && x < 0.7; i++) {
          const r = Math.abs(Math.sin((v + 1) * 12.9898 + s * 78.233 + i * 37.719) * 43758.5453) % 1;
          const w = 0.18 + r * 0.3, h = 0.16 + ((r * 7) % 1) * 0.34;
          if (r > 0.78) k.cyl(w * 0.4, h, x + w / 2, y + h / 2 + 0.02, 0, 'hull', { color: PAINT[Math.floor(r * 53) % 8], seg: 8 });
          else if (r > 0.15) k.box(w, h, 0.3 + ((r * 3) % 1) * 0.25, x + w / 2, y + h / 2 + 0.02, 0, 'hull', { color: PAINT[Math.floor(r * 31) % 8] });
          x += w + 0.06 + ((r * 5) % 1) * 0.12;
        }
      }
      k.box(1.9, 2.1, 0.02, 0, 1.1, -0.32, 'dark');
    },
  },
  console: {
    w: 2, d: 1, h: 1.25, solid: true, variants: 4,
    light: { color: 0x39d5ff, intensity: 0.3, radius: 4.5, y: 1.4 },
    build(k, v) {
      k.beam([[-0.45, 0], [0.3, 0], [0.3, 0.78], [-0.1, 1.02], [-0.45, 1.25]], 1.8, 0, 0, 0, 'hull', { color: 0x9aa2ad });
      k.box(1.9, 0.12, 0.84, 0, 0.06, -0.06, 'dark'); k.box(0.06, 1.2, 0.8, -0.93, 0.62, -0.06, 'dark'); k.box(0.06, 1.2, 0.8, 0.93, 0.62, -0.06, 'dark');
      k.push(0, 0.905, 0.105, -1.03, 0, 0);
      k.quad(0.7, 0.36, -0.42, 0, 0.012, 'screen' + (v % 4), { uvRect: [0, 0, 1, 1] });
      for (let i = 0; i < 12; i++) k.box(0.07, 0.07, 0.02, 0.12 + (i % 6) * 0.11, 0.08 - Math.floor(i / 6) * 0.14, 0.012, 'glow', { color: [0x39d5ff, 0xff9a30, 0x30ff80, 0xff3030][(i * 7 + v) % 4] });
      k.pop();
      k.box(1.4, 0.62, 0.07, 0, 1.62, -0.4, 'dark'); k.quad(1.28, 0.5, 0, 1.62, -0.36, 'screen' + ((v + 1) % 4), { uvRect: [0, 0, 1, 1] });
      k.box(0.12, 0.2, 0.08, 0, 1.3, -0.42, 'dark');
    },
  },
  pipes: {
    w: 1, d: 0.6, h: 4, solid: true, variants: 2, stretch: true,
    build(k, v, H) {
      k.cyl(0.14, H, -0.25, H / 2, -0.08, 'hull', { color: 0x9aa0a8, seg: 10 }); k.cyl(0.1, H, 0.08, H / 2, -0.12, 'chrome', { seg: 10 });
      k.cyl(0.07, H, 0.32, H / 2, -0.14, 'hull', { color: 0xb5562a, seg: 8 });
      for (const y of [0.5, 1.9, H - 0.5]) { k.box(0.9, 0.08, 0.34, 0, y, -0.1, 'dark'); k.cyl(0.17, 0.08, -0.25, y + 0.2, -0.08, 'dark', { seg: 10 }); }
      k.tor(0.16, 0.025, 0.08, 1.25, 0.06, 'hull', { color: 0xc0392b, seg: 14 }); k.cyl(0.02, 0.2, 0.08, 1.25, -0.03, 'dark', { axis: 'z', seg: 6 });
      k.box(0.2, 0.24, 0.12, -0.25, 1.3, 0.1, 'dark'); k.cyl(0.07, 0.02, -0.25, 1.3, 0.17, 'glow', { axis: 'z', seg: 10, color: v ? 0xffb030 : 0x30ff80 });
    },
  },
  tank: {
    w: 2, d: 2, h: 2.6, solid: true, tall: true, variants: 3,
    build(k, v) {
      const c = [0xb9bfc7, 0xc8642a, 0x2e8f8a][v % 3];
      k.cyl(0.8, 0.2, 0, 0.1, 0, 'dark', { seg: 16 });
      k.cyl(0.72, 1.9, 0, 1.15, 0, 'hull', { color: c, seg: 18 });
      k.sph(0.72, 0, 2.1, 0, 'hull', { color: c, sy: 0.45, seg: 18 });
      for (const y of [0.45, 1.2, 1.95]) k.tor(0.735, 0.04, 0, y, 0, 'dark', { axis: 'y', seg: 20 });
      k.box(0.36, 0.5, 0.1, 0, 1.3, 0.74, 'dark'); k.cyl(0.11, 0.03, 0, 1.4, 0.8, 'glow', { axis: 'z', seg: 12, color: 0xe8f4ff });
      k.box(0.2, 0.06, 0.02, 0, 1.15, 0.8, 'glow', { color: v === 1 ? 0xff5020 : 0x30ff80 });
      k.cyl(0.09, 0.7, 0.5, 2.3, -0.4, 'chrome', { seg: 8 }); k.cyl(0.09, 0.6, 0.5, 2.62, -0.68, 'chrome', { axis: 'z', seg: 8 });
      k.box(1.5, 0.3, 0.02, 0, 0.75, 0.0, 'hazard', { ry: 0 });
    },
  },
  specimen: {
    w: 2, d: 2, h: 2.8, solid: true, variants: 3,
    light: { color: 0x4dffc3, intensity: 0.62, radius: 6, y: 1.5 },
    build(k, v) {
      const g = [0x38ffb0, 0x60c8ff, 0xc070ff][v % 3], gd = [0x124a34, 0x1c3c52, 0x3a2152][v % 3];
      k.cyl(0.78, 0.5, 0, 0.25, 0, 'dark', { seg: 18 }); k.cyl(0.66, 0.08, 0, 0.54, 0, 'hull', { seg: 18 });
      k.tor(0.7, 0.03, 0, 0.42, 0, 'glow', { axis: 'y', seg: 24, color: g });
      k.cyl(0.6, 1.8, 0, 1.48, 0, 'tube', { seg: 20, color: g, open: true });
      k.cyl(0.52, 1.7, 0, 1.45, 0, 'holo', { seg: 14, open: true, color: 0x020304, color2: gd });
      // suspended specimen: lumpy silhouette
      k.sph(0.24, 0, 1.6, 0, 'rubber', { sy: 1.6, seg: 10 }); k.sph(0.18, 0.06, 1.98, 0.04, 'rubber', { seg: 10 }); k.sph(0.13, -0.12, 1.3, 0.05, 'rubber', { sy: 1.9, seg: 8 });
      k.sph(0.1, 0.16, 1.4, -0.06, 'rubber', { sy: 2.2, seg: 8 }); k.sph(0.035, 0.1, 2.02, 0.17, 'glow', { color: 0xff3030, seg: 6 });
      k.cyl(0.68, 0.34, 0, 2.55, 0, 'dark', { seg: 18 }); k.cyl(0.2, 0.5, 0, 2.9, 0, 'hull', { seg: 10 });
      k.box(0.3, 0.4, 0.14, 0, 0.9, 0.72, 'dark'); k.box(0.2, 0.12, 0.02, 0, 0.98, 0.8, 'glow', { color: g });
    },
  },
  rack: {
    w: 1, d: 1, h: 2.2, solid: true, tall: true, variants: 3,
    light: { color: 0x3080ff, intensity: 0.18, radius: 3.5, y: 1.2 },
    build(k, v) {
      k.box(0.86, 2.16, 0.94, 0, 1.08, 0, 'dark'); k.box(0.9, 0.06, 0.98, 0, 2.17, 0, 'hull', { color: 0x70777f }); k.box(0.9, 0.08, 0.98, 0, 0.04, 0, 'hull', { color: 0x70777f });
      for (const z of [0.475, -0.475]) for (let r = 0; r < 9; r++) {
        const y = 0.28 + r * 0.2;
        k.box(0.74, 0.16, 0.012, 0, y, z, 'hull', { color: 0x4b5058 });
        for (let i = 0; i < 5; i++) {
          const h = Math.abs(Math.sin((v + 3) * 91.7 + r * 13.1 + i * 7.7 + z) * 9973) % 1;
          if (h > 0.3) k.box(0.035, 0.035, 0.012, -0.28 + i * 0.07, y + 0.03, z + Math.sign(z) * 0.008, 'glow', { color: h > 0.9 ? 0xff4030 : h > 0.75 ? 0xffb030 : h > 0.5 ? 0x30ff80 : 0x39a5ff });
        }
      }
    },
  },
  workbench: {
    w: 2, d: 1, h: 0.95, solid: true, variants: 3,
    build(k, v) {
      k.box(2, 0.08, 0.92, 0, 0.91, 0, 'hull', { color: 0x6b727b }); k.box(1.9, 0.5, 0.8, 0, 0.6, -0.02, 'hull', { color: 0x9a6a2e });
      for (const x of [-0.92, 0.92]) k.box(0.08, 0.9, 0.86, x, 0.45, 0, 'dark');
      for (let i = 0; i < 3; i++) { k.box(0.56, 0.2, 0.02, -0.62 + i * 0.62, 0.68, 0.39, 'dark'); k.box(0.2, 0.03, 0.04, -0.62 + i * 0.62, 0.68, 0.41, 'chrome'); }
      k.box(0.44, 0.24, 0.3, -0.6, 1.07, -0.15, 'hull', { color: 0xa83a32 }); k.box(0.3, 0.04, 0.05, -0.6, 1.22, -0.15, 'chrome');
      k.box(0.2, 0.2, 0.22, 0.2, 1.05, 0.1, 'dark'); k.box(0.34, 0.08, 0.08, 0.2, 1.17, 0.1, 'chrome');
      k.cyl(0.02, 0.7, 0.8, 1.3, -0.3, 'dark', { seg: 6 }); k.cyl(0.02, 0.5, 0.63, 1.62, -0.3, 'dark', { seg: 6, axis: 'x', rz: 0.3 });
      k.cone(0.11, 0.16, 0.42, 1.6, -0.3, 'dark', { seg: 10 }); k.cyl(0.07, 0.02, 0.42, 1.51, -0.3, 'glow', { seg: 10, color: 0xfff0c0 });
      if (v % 2) { k.cyl(0.05, 0.3, 0.6, 1.1, 0.25, 'hull', { seg: 8, color: 0x2e8f8a }); k.box(0.3, 0.04, 0.2, -0.1, 0.97, 0.25, 'hull', { color: 0xc9ced6, ry: 0.4 }); }
    },
    light: { color: 0xffe0a0, intensity: 0.26, radius: 4, y: 1.5 },
  },
  bunk: {
    w: 2, d: 1, h: 2.0, solid: true, tall: false, variants: 2,
    build(k, v) {
      for (const [x, z] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) k.box(0.07, 2.0, 0.07, x * 0.97, 1.0, z, 'dark');
      for (const y of [0.42, 1.36]) {
        k.box(2, 0.1, 0.96, 0, y, 0, 'hull', { color: 0x70777f }); k.box(1.86, 0.14, 0.84, 0, y + 0.12, 0, 'matte', { color: v ? 0x40536f : 0x5a6654 });
        k.box(0.4, 0.1, 0.6, -0.68, y + 0.23, 0, 'matte', { color: 0xc9ced6 }); k.box(1.0, 0.05, 0.86, 0.36, y + 0.21, 0, 'matte', { color: v ? 0x2c3a52 : 0x3f4a3a });
      }
      k.box(0.04, 1.4, 0.04, 0.6, 0.9, 0.47, 'chrome'); k.box(0.04, 1.4, 0.04, 0.9, 0.9, 0.47, 'chrome');
      for (let i = 0; i < 4; i++) k.box(0.3, 0.03, 0.04, 0.75, 0.4 + i * 0.3, 0.47, 'chrome');
      k.box(0.1, 0.06, 0.02, -0.8, 1.8, -0.44, 'glow', { color: 0xffe0a0 });
    },
  },
  table: {
    w: 2, d: 1, h: 0.85, solid: true, variants: 3,
    build(k, v) {
      k.box(1.96, 0.07, 0.96, 0, 0.82, 0, 'hull', { color: 0xb7bcc4 }); k.box(1.98, 0.03, 0.98, 0, 0.775, 0, 'dark');
      k.cyl(0.07, 0.76, -0.7, 0.38, 0, 'dark', { seg: 8 }); k.cyl(0.07, 0.76, 0.7, 0.38, 0, 'dark', { seg: 8 });
      k.cyl(0.24, 0.04, -0.7, 0.02, 0, 'dark', { seg: 10 }); k.cyl(0.24, 0.04, 0.7, 0.02, 0, 'dark', { seg: 10 });
      if (v === 0) { k.box(0.34, 0.03, 0.24, -0.5, 0.875, 0.1, 'hull', { color: 0x8d93a0 }); k.cyl(0.04, 0.1, -0.2, 0.91, -0.2, 'hull', { seg: 8, color: 0xc9ced6 }); k.cyl(0.04, 0.1, 0.5, 0.91, 0.15, 'hull', { seg: 8, color: 0xc8642a }); k.box(0.3, 0.02, 0.2, 0.3, 0.87, -0.2, 'hull', { color: 0xe8eaee, ry: 0.3 }); }
      else if (v === 1) {       // lab bench clutter
        k.box(0.3, 0.34, 0.26, -0.6, 1.03, -0.1, 'hull', { color: 0xe8eaee }); k.cyl(0.05, 0.3, -0.6, 1.2, 0.02, 'dark', { seg: 8, rx: 0.5 });
        for (let i = 0; i < 4; i++) { k.cyl(0.035, 0.2, 0.1 + i * 0.13, 0.96, -0.25, 'tube', { seg: 8, color: 0x80ffd0 }); k.cyl(0.028, 0.1 + (i % 3) * 0.03, 0.1 + i * 0.13, 0.92, -0.25, 'glow', { seg: 6, color: [0x38ffb0, 0x60c8ff, 0xff6ad0, 0xffd040][i] }); }
        k.sph(0.09, 0.6, 0.95, 0.2, 'tube', { seg: 10, color: 0x9fdcff }); k.box(0.4, 0.26, 0.03, 0.1, 1.0, 0.3, 'dark', { rx: -0.2 }); k.quad(0.36, 0.22, 0.1, 1.0, 0.32, 'screen1', { uvRect: [0, 0, 1, 1], rx: -0.2 });
      } else { k.box(0.5, 0.12, 0.34, 0.3, 0.92, 0, 'dark'); k.box(0.2, 0.2, 0.2, -0.5, 0.96, 0.2, 'hull', { color: 0x40536f }); }
    },
  },
  stool: {
    w: 1, d: 1, h: 0.5, solid: false, variants: 1,
    build(k) { k.cyl(0.2, 0.06, 0, 0.5, 0, 'matte', { seg: 10, color: 0x40536f }); k.cyl(0.035, 0.46, 0, 0.24, 0, 'chrome', { seg: 6 }); k.cyl(0.18, 0.03, 0, 0.015, 0, 'dark', { seg: 10 }); },
  },
  machine: {
    w: 2, d: 2, h: 2.4, solid: true, tall: true, variants: 3,
    light: { color: 0xff9a30, intensity: 0.22, radius: 4, y: 1.2 },
    build(k, v) {
      const c = [0x8d96a3, 0xc8642a, 0x40536f][v % 3];
      k.box(1.9, 1.1, 1.9, 0, 0.55, 0, 'hull', { color: c }); k.box(2, 0.12, 2, 0, 0.06, 0, 'dark');
      k.column([[-0.8, -0.8], [0.8, -0.8], [0.95, -0.4], [0.95, 0.4], [0.8, 0.8], [-0.8, 0.8], [-0.95, 0.4], [-0.95, -0.4]], 1.0, 0, 1.1, 0, 'hull', { color: 0x9aa2ad });
      k.box(1.5, 0.1, 1.5, 0, 2.15, 0, 'dark'); k.cyl(0.36, 0.3, 0, 2.3, 0, 'dark', { seg: 14 }); k.cyl(0.3, 0.02, 0, 2.46, 0, 'grate', { seg: 14 });
      for (let i = 0; i < 6; i++) k.box(1.2, 0.05, 0.04, 0, 1.3 + i * 0.12, 0.82, 'dark', { rx: 0.5 });
      k.box(0.6, 0.5, 0.06, -0.5, 0.65, 0.96, 'dark'); k.quad(0.5, 0.3, -0.5, 0.72, 1.0, 'screen' + (v % 4), { uvRect: [0, 0, 1, 1] });
      for (let i = 0; i < 4; i++) k.box(0.06, 0.06, 0.02, -0.68 + i * 0.12, 0.46, 1.0, 'glow', { color: [0x30ff80, 0xffb030, 0xff3030, 0x39d5ff][i] });
      k.cyl(0.11, 1.7, 0.7, 1.4, -0.7, 'chrome', { seg: 8 }); k.cyl(0.08, 1.2, 0.98, 0.7, 0.3, 'hull', { color: 0xb5562a, seg: 8 });
      k.box(0.5, 0.3, 0.02, 0.45, 0.6, 0.96, 'hazard');
    },
  },
  pillar: {
    w: 1, d: 1, h: 4, solid: true, tall: true, variants: 1, stretch: true,
    build(k, v, H) {
      const o = [[-0.36, -0.2], [-0.2, -0.36], [0.2, -0.36], [0.36, -0.2], [0.36, 0.2], [0.2, 0.36], [-0.2, 0.36], [-0.36, 0.2]];
      k.column(o, H, 0, 0, 0, 'hull', { color: 0x9aa2ad });
      k.column(o.map(([x, z]) => [x * 1.3, z * 1.3]), 0.3, 0, 0, 0, 'dark'); k.column(o.map(([x, z]) => [x * 1.3, z * 1.3]), 0.3, 0, H - 0.3, 0, 'dark');
      k.column(o.map(([x, z]) => [x * 1.12, z * 1.12]), 0.12, 0, 1.4, 0, 'hazard');
      for (const [x, z, ry] of [[0, 0.37, 0], [0, -0.37, 0], [0.37, 0, 1.5708], [-0.37, 0, 1.5708]]) k.box(0.06, Math.min(H - 2.2, 2.4), 0.02, x, 1.6 + Math.min(H - 2.2, 2.4) / 2, z, 'lampAccent', { ry });
    },
  },
  planter: {
    w: 3, d: 1, h: 1.0, solid: true, variants: 2,
    light: { color: 0xff60d0, intensity: 0.4, radius: 5, y: 1.8 },
    build(k, v) {
      k.box(2.9, 0.7, 0.9, 0, 0.35, 0, 'hull', { color: 0xb7bcc4 }); k.box(2.7, 0.06, 0.7, 0, 0.71, 0, 'matte', { color: 0x2a2019 });
      for (let i = 0; i < 16; i++) {
        const r = Math.abs(Math.sin((v + 1) * 31.3 + i * 17.17) * 4375.85) % 1, q = (r * 7.3) % 1, x = -1.3 + i * 0.172, z = (q - 0.5) * 0.5;
        const hh = 0.12 + r * 0.42, g1 = [0x2f6b2c, 0x3f8f3a, 0x2b6e3a, 0x4a9a44][i % 4];
        k.cyl(0.012, hh, x, 0.74 + hh / 2, z, 'matte', { seg: 4, color: 0x2a5a26 });
        // leafy crown: a few flattened, tilted blades instead of one ball
        for (let l = 0; l < 3; l++) { const a = l * 2.1 + r * 6; k.sph(0.09 + q * 0.05, x + Math.cos(a) * 0.06, 0.75 + hh + l * 0.03, z + Math.sin(a) * 0.06, 'matte', { seg: 6, sy: 0.28, sz: 0.55, ry: a, rz: 0.5, color: g1 }); }
        if (r > 0.72) k.sph(0.03, x, 0.83 + hh, z, 'glow', { seg: 5, color: v ? 0xffd040 : 0xff5a8a });
      }
      for (const x of [-1.4, 1.4]) k.cyl(0.03, 1.4, x, 1.2, 0, 'dark', { seg: 6 });
      k.box(2.9, 0.07, 0.22, 0, 1.92, 0, 'dark'); k.box(2.7, 0.015, 0.08, 0, 1.88, 0, 'glow', { color: 0xb03a90 });
    },
  },
  medbed: {
    w: 1, d: 2, h: 1.0, solid: true, variants: 1,
    light: { color: 0x9fe8ff, intensity: 0.3, radius: 4, y: 1.5 },
    build(k) {
      k.box(0.9, 0.5, 1.9, 0, 0.3, 0, 'hull', { color: 0xdfe3e8 }); k.box(0.94, 0.1, 1.94, 0, 0.05, 0, 'dark');
      k.box(0.8, 0.12, 1.7, 0, 0.62, 0.05, 'matte', { color: 0xe8ecef }); k.box(0.6, 0.1, 0.34, 0, 0.72, -0.62, 'matte', { color: 0xb9d6e0 });
      k.tor(0.52, 0.045, 0, 0.6, 0.1, 'hull', { seg: 16, arc: Math.PI, color: 0xc9ced6 }); k.tor(0.5, 0.02, 0, 0.6, 0.1, 'glow', { seg: 16, arc: Math.PI, color: 0x70e0ff });
      k.box(0.34, 0.26, 0.06, 0.3, 1.5, -0.9, 'dark'); k.quad(0.3, 0.2, 0.3, 1.5, -0.86, 'screen1', { uvRect: [0, 0, 1, 1] }); k.cyl(0.02, 1.0, 0.3, 1.0, -0.92, 'chrome', { seg: 6 });
    },
  },
  cryopod: {
    w: 1, d: 3, h: 1.3, solid: true, variants: 2,
    light: { color: 0x66d8ff, intensity: 0.5, radius: 5, y: 1.2 },
    build(k, v) {
      k.box(0.96, 0.4, 2.7, 0, 0.2, 0, 'dark'); k.box(0.9, 0.3, 2.5, 0, 0.5, 0, 'hull', { color: 0xaeb5bf });
      k.cyl(0.42, 2.1, 0, 0.72, 0.1, 'hull', { axis: 'z', seg: 14, color: 0x9aa2ad });
      k.box(0.7, 0.05, 1.8, 0, 0.76, 0.1, 'matte', { color: 0x1c2630 });
      if (v === 0) {      // sealed, frosted and occupied
        k.cyl(0.45, 2.0, 0, 0.74, 0.1, 'tube', { axis: 'z', seg: 14, color: 0x9fe8ff, open: true });
        k.sph(0.14, 0, 0.92, -0.62, 'matte', { color: 0x6f7d86, seg: 8 }); k.box(0.4, 0.2, 1.1, 0, 0.84, 0.05, 'matte', { color: 0x54606a });
        k.box(0.7, 0.02, 1.7, 0, 0.8, 0.1, 'holo', { color: 0x16485a });
      } else {            // open: canopy swung up
        k.push(0.44, 0.76, 0.1, 0, 0, -1.25); k.cyl(0.45, 2.0, -0.44, 0, 0, 'tube', { axis: 'z', seg: 14, color: 0x9fe8ff, open: true }); k.pop();
      }
      k.box(0.96, 0.9, 0.5, 0, 0.45, -1.22, 'hull', { color: 0x70777f }); k.box(0.5, 0.2, 0.02, 0, 0.7, -0.96, 'glow', { color: v ? 0xffb030 : 0x40d8ff });
      for (let i = 0; i < 3; i++) k.box(0.06, 0.06, 0.02, -0.3 + i * 0.1, 0.5, -0.96, 'glow', { color: [0x30ff80, 0x30ff80, 0xff3030][(i + v) % 3] });
      k.cyl(0.05, 1.2, 0.3, 1.4, -1.3, 'rubber', { seg: 6 }); k.cyl(0.04, 1.2, -0.3, 1.4, -1.34, 'chrome', { seg: 6 });
    },
  },
  barrier: {
    w: 3, d: 1, h: 1.15, solid: true, variants: 1,
    build(k) {
      k.beam([[-0.35, 0], [0.35, 0], [0.16, 1.15], [-0.16, 1.15]], 2.9, 0, 0, 0, 'hull', { color: 0x70777f });
      k.box(2.96, 0.1, 0.8, 0, 0.05, 0, 'dark'); k.box(2.6, 0.2, 0.02, 0, 0.7, 0.27, 'hazard', { rx: -0.16 }); k.box(2.6, 0.2, 0.02, 0, 0.7, -0.27, 'hazard', { rx: 0.16 });
      k.box(2.9, 0.04, 0.2, 0, 1.16, 0, 'lampAccent');
    },
  },
  holotable: {
    w: 2, d: 2, h: 1.0, solid: true, variants: 1,
    light: { color: 0x39d5ff, intensity: 0.5, radius: 6, y: 1.6 },
    build(k) {
      k.cyl(0.95, 0.16, 0, 0.9, 0, 'dark', { seg: 20 }); k.cyl(0.5, 0.85, 0, 0.43, 0, 'hull', { seg: 12, r2: 0.7, color: 0x70777f });
      k.cyl(0.8, 0.06, 0, 0.03, 0, 'dark', { seg: 16 }); k.tor(0.9, 0.025, 0, 0.99, 0, 'lampAccent', { axis: 'y', seg: 28 });
      k.cyl(0.62, 0.02, 0, 0.99, 0, 'glow', { seg: 20, color: 0x0a3a4a });
    },
  },
  debris: {
    w: 1, d: 1, h: 0.2, solid: false, variants: 3,
    build(k, v) {
      for (let i = 0; i < 6; i++) {
        const r = Math.abs(Math.sin((v + 2) * 57.3 + i * 23.1) * 7919) % 1, x = (r - 0.5) * 0.8, z = (((r * 7) % 1) - 0.5) * 0.8;
        if (i % 3 === 0) k.box(0.3 + r * 0.3, 0.03, 0.2 + r * 0.2, x, 0.02 + i * 0.012, z, 'hull', { ry: r * 6, rz: (r - 0.5) * 0.2, color: 0x7d848d });
        else if (i % 3 === 1) k.cyl(0.03, 0.4 + r * 0.3, x, 0.04, z, 'rubber', { axis: 'x', ry: r * 6, seg: 5 });
        else k.box(0.1, 0.08, 0.14, x, 0.04, z, 'dark', { ry: r * 3 });
      }
    },
  },
  husk: {       // destroyed service robot slumped on the floor
    w: 1, d: 1, h: 0.5, solid: false, variants: 1,
    build(k) {
      k.box(0.5, 0.3, 0.7, 0, 0.18, 0, 'dark', { rz: 0.2, ry: 0.4 }); k.sph(0.2, 0.3, 0.3, 0.3, 'hull', { color: 0x70777f, seg: 8 });
      k.cyl(0.04, 0.6, -0.3, 0.08, 0.2, 'chrome', { axis: 'x', ry: 0.6, seg: 6 }); k.cyl(0.04, 0.5, 0.2, 0.08, -0.4, 'chrome', { axis: 'z', ry: 0.3, seg: 6 });
      k.sph(0.05, 0.42, 0.34, 0.42, 'glow', { color: 0x401008, seg: 6 });
    },
  },
};

export function propKit(key, variant = 0, height = 4) {
  const def = PROPS[key], v = variant % (def.variants || 1);
  const ck = key + ':' + v + (def.stretch ? ':' + height.toFixed(1) : '');
  let k = cache.get(ck);
  if (!k) { k = new Kit(); def.build(k, v, height); cache.set(ck, k); }
  return k;
}
