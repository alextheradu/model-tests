// Structural builder: turns a tile layout into batched architecture
// (floors, ceilings, wall panels, windows, door frames, crawlways, fixtures).

import * as THREE from 'three';
import { Kit } from './geokit.js';
import { TILE, T_SOLID, T_ROOM, T_CORR, T_TUNNEL, H_CORRIDOR, H_TUNNEL, ROOM_LABEL } from '../core/config.js';
import { hash2 } from '../core/rng.js';

const T = TILE, HALF = T / 2;
const SIDES = [
  { key: 'N', dx: 0, dy: -1, ry: 0, ox: HALF, oz: 0 },
  { key: 'S', dx: 0, dy: 1, ry: Math.PI, ox: HALF, oz: T },
  { key: 'W', dx: -1, dy: 0, ry: Math.PI / 2, ox: 0, oz: HALF },
  { key: 'E', dx: 1, dy: 0, ry: -Math.PI / 2, ox: T, oz: HALF },
];
export const SIDE_RY = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };
const kitCache = new Map();
const memo = (key, make) => { let k = kitCache.get(key); if (!k) { k = make(); kitCache.set(key, k); } return k; };

// --- wall segment kits (local: x along wall, +z into the room) ---------------
function wallKit(h, y0, f) {
  return memo(`w${h}|${y0}|${f}`, () => {
    const k = new Kit(), hh = h - y0;
    k.quad(T, hh, 0, y0 + hh / 2, 0, 'wall', { uv: 1 / 3 });
    // cornice
    k.beam([[0, h], [0, h - 0.3], [0.1, h - 0.3], [0.22, h - 0.1], [0.22, h]], T, 0, 0, 0, 'dark', { key: 'cornice' + h });
    if (y0 > 0) {
      k.beam([[0, y0], [0.16, y0], [0.16, y0 + 0.14], [0, y0 + 0.24]], T, 0, 0, 0, 'dark', { key: 'lintel' + y0 });
      return k;
    }
    // skirt with accent light strip
    k.beam([[0, 0], [0.15, 0], [0.15, 0.2], [0.06, 0.34], [0, 0.34]], T, 0, 0, 0, 'dark', { key: 'skirt' });
    k.box(T, 0.03, 0.02, 0, 0.275, 0.115, 'lampAccent');
    // structural rib on the segment boundary
    k.column([[-0.17, 0], [0.17, 0], [0.1, 0.13], [-0.1, 0.13]], h - 0.64, -HALF, 0.34, 0, 'hull', { color: 0xb9c0c9, key: 'rib' + h });
    k.box(0.24, 0.1, 0.16, -HALF, 1.1, 0.08, 'dark'); k.box(0.24, 0.1, 0.16, -HALF, h - 0.9, 0.08, 'dark');
    if (f.includes('p')) {            // service pipes
      k.cyl(0.065, T, 0, h - 0.72, 0.13, 'chrome', { axis: 'x', seg: 10 });
      k.cyl(0.04, T, 0, h - 0.9, 0.1, 'hull', { axis: 'x', seg: 8, color: 0xb5562a });
      k.box(0.08, 0.42, 0.2, 0.6, h - 0.8, 0.1, 'dark'); k.box(0.08, 0.42, 0.2, -0.7, h - 0.8, 0.1, 'dark');
    }
    if (f.includes('l')) {            // wall light bar
      k.box(0.3, 1.3, 0.07, 0, 2.0, 0.035, 'dark'); k.box(0.14, 1.1, 0.03, 0, 2.0, 0.08, 'lampMain');
    }
    if (f.includes('s')) {            // monitor
      const n = f.charCodeAt(f.indexOf('s') + 1) - 48;
      k.box(1.3, 0.86, 0.1, 0.2, 1.75, 0.05, 'dark'); k.quad(1.16, 0.72, 0.2, 1.75, 0.105, 'screen' + n, { uvRect: [0, 0, 1, 1] });
      k.box(0.5, 0.06, 0.14, 0.2, 1.27, 0.07, 'hull');
    }
    if (f.includes('v')) {            // vent grille
      k.box(1.0, 0.6, 0.06, 0.3, 0.85, 0.03, 'dark');
      for (let i = 0; i < 5; i++) k.box(0.9, 0.04, 0.05, 0.3, 0.65 + i * 0.1, 0.07, 'hull', { rx: 0.5, color: 0x8a9099 });
    }
    if (f.includes('c')) {            // conduit and junction box
      k.box(0.14, h - 0.64, 0.08, 0.9, h / 2 + 0.02, 0.04, 'dark');
      k.box(0.44, 0.56, 0.16, 0.9, 1.5, 0.08, 'hull', { color: 0xc7a13a });
      k.box(0.05, 0.05, 0.02, 0.8, 1.62, 0.17, 'glow', { color: 0x30ff70 }); k.box(0.05, 0.05, 0.02, 0.92, 1.62, 0.17, 'glow', { color: 0xff3020 });
      k.cyl(0.03, 0.9, 1.05, h - 1.2, 0.1, 'rubber', { seg: 6 });
    }
    return k;
  });
}

function windowKit(h) {
  return memo('win' + h, () => {
    const k = new Kit(), sill = 0.8, head = h - 0.55;
    k.quad(T, sill, 0, sill / 2, 0, 'wall', { uv: 1 / 3 });
    k.quad(T, h - head, 0, (h + head) / 2, 0, 'wall', { uv: 1 / 3 });
    k.beam([[0, 0], [0.15, 0], [0.15, 0.2], [0.06, 0.34], [0, 0.34]], T, 0, 0, 0, 'dark', { key: 'skirt' });
    k.box(T, 0.03, 0.02, 0, 0.275, 0.115, 'lampAccent');
    k.beam([[0, h], [0, h - 0.3], [0.1, h - 0.3], [0.22, h - 0.1], [0.22, h]], T, 0, 0, 0, 'dark', { key: 'cornice' + h });
    // deep frame so the hull reads as thick
    k.box(T, 0.14, 0.62, 0, sill, -0.14, 'hull', { color: 0xaab1bb }); k.box(T, 0.14, 0.62, 0, head, -0.14, 'hull', { color: 0xaab1bb });
    k.box(0.22, head - sill, 0.62, -HALF, (head + sill) / 2, -0.14, 'dark'); k.box(0.08, head - sill, 0.3, 0, (head + sill) / 2, -0.2, 'dark');
    k.quad(T, head - sill, 0, (head + sill) / 2, -0.3, 'glass', { uv: 1 });
    return k;
  });
}

function doorFrameKit(arch) {
  return memo('door' + arch, () => {
    const k = new Kit(), H = H_CORRIDOR;
    if (arch) {
      for (const s of [-1, 1]) {
        k.column([[-0.2, -0.3], [0.2, -0.3], [0.2, 0.3], [-0.2, 0.3]], H, s * 1.3, 0, 0, 'hull', { color: 0xaeb5bf });
        k.box(0.06, 2.4, 0.64, s * 1.09, 1.3, 0, 'hazard');
      }
      k.box(2.2, 0.4, 0.6, 0, H - 0.2, 0, 'hull', { color: 0xaeb5bf }); k.box(2.2, 0.06, 0.64, 0, H - 0.42, 0, 'dark');
      return k;
    }
    for (const s of [-1, 1]) {
      k.box(0.55, H, 0.5, s * 1.225, H / 2, 0, 'hull', { color: 0x9da5b0 });
      k.box(0.5, H - 0.4, 0.58, s * 1.25, H / 2 - 0.1, 0, 'dark');
      k.box(0.07, 2.56, 0.6, s * 0.965, 1.28, 0, 'hazard');
      k.box(0.2, 0.5, 0.62, s * 1.2, 1.3, 0, 'hull', { color: 0x70777f });
    }
    k.box(1.9, 0.64, 0.5, 0, H - 0.32, 0, 'hull', { color: 0x9da5b0 });
    k.box(1.94, 0.1, 0.6, 0, 2.6, 0, 'dark');
    k.box(1.9, 0.03, 0.9, 0, 0.015, 0, 'hazard');
    return k;
  });
}

function tunnelKit(axis) {
  return memo('tun' + axis, () => {
    const k = new Kit();
    if (axis === 'c') return k;
    for (const s of [-1, 1]) {
      k.box(0.5, 0.75, T, s * 1.25, 0.375, 0, 'dark');
      k.cyl(0.09, T, s * 1.12, 0.95, 0, 'chrome', { axis: 'z', seg: 8 });
      k.cyl(0.06, T, s * 1.2, 1.14, 0, 'hull', { axis: 'z', seg: 8, color: 0xb5562a });
      k.cyl(0.05, T, s * 1.02, 0.82, 0, 'rubber', { axis: 'z', seg: 6 });
      k.box(0.3, 1.3, 0.1, s * 1.2, 0.65, 0.9, 'hull', { color: 0x7d848d }); k.box(0.3, 1.3, 0.1, s * 1.2, 0.65, -0.9, 'hull', { color: 0x7d848d });
    }
    return k;
  });
}

function fixtureKit(kind, mat) {
  return memo('fx' + kind + mat, () => {
    const k = new Kit();
    if (kind === 'panel') {
      k.box(1.5, 0.12, 0.56, 0, -0.06, 0, 'dark'); k.box(1.3, 0.03, 0.36, 0, -0.13, 0, mat);
      k.box(0.06, 0.05, 0.56, -0.7, -0.14, 0, 'hull'); k.box(0.06, 0.05, 0.56, 0.7, -0.14, 0, 'hull');
    } else if (kind === 'small') {
      k.box(0.9, 0.1, 0.34, 0, -0.05, 0, 'dark'); k.box(0.76, 0.03, 0.2, 0, -0.11, 0, mat);
    } else if (kind === 'hang') {
      k.cyl(0.02, 1, -0.6, 0.5, 0, 'dark', { seg: 5 }); k.cyl(0.02, 1, 0.6, 0.5, 0, 'dark', { seg: 5 });
      k.box(1.9, 0.16, 0.7, 0, -0.08, 0, 'dark'); k.box(1.7, 0.03, 0.5, 0, -0.17, 0, mat);
    } else if (kind === 'tunnel') {
      k.box(0.3, 0.07, 0.3, 0, -0.035, 0, 'dark'); k.box(0.2, 0.03, 0.2, 0, -0.08, 0, 'glow', { color: 0xff9a30 });
    } else if (kind === 'dead') {
      k.box(1.5, 0.12, 0.56, 0, -0.06, 0, 'dark', { rz: 0.08 }); k.box(1.3, 0.03, 0.36, 0.02, -0.15, 0, 'rubber', { rz: 0.08 });
      k.cyl(0.015, 0.7, 0.5, -0.4, 0.1, 'rubber', { seg: 5, rz: 0.2 }); k.cyl(0.012, 0.5, 0.3, -0.3, -0.1, 'rubber', { seg: 5, rz: -0.3 });
    }
    return k;
  });
}

export function chunkOf(i, j) { return (i >> 3) + (j >> 3) * 32; }

// ---------------------------------------------------------------------------
export function buildStructure(ctx) {
  const { layout: L, batcher, rng, palette } = ctx;
  const { W, H } = L, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const at = (x, y, z, ry = 0) => m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), one);
  const tile = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? T_SOLID : L.tiles[j * W + i]);
  const hgt = (i, j) => L.height[j * W + i];
  const windows = new Set(L.windows.map((w) => `${w.x},${w.y},${w.side}`));
  const ventAt = new Map(L.vents.map((v) => [v.y * W + v.x, v]));
  const lampColor = new THREE.Color(palette.lamp), emergColor = new THREE.Color(palette.emerg), skyColor = new THREE.Color(0x8fb4ff);
  const floorKit = memo('floor', () => new Kit().quad(T, T, 0, 0, 0, 'floor', { rx: -Math.PI / 2, uv: 1 / 3 }));
  const grateKit = memo('gratef', () => new Kit().quad(T, T, 0, 0, 0, 'grate', { rx: -Math.PI / 2, uv: 2 / 3 }));
  const ceilKit = memo('ceil', () => new Kit().quad(T, T, 0, 0, 0, 'ceil', { rx: Math.PI / 2, uv: 1 / 3 }));
  const skyKit = memo('skylight', () => {
    const k = new Kit(); k.quad(T, T, 0, 0, 0, 'glass', { rx: Math.PI / 2, uv: 1 });
    k.box(T, 0.5, 0.36, 0, 0.1, -HALF, 'dark'); k.box(0.36, 0.5, T, -HALF, 0.1, 0, 'dark'); return k;
  });

  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = tile(i, j); if (t === T_SOLID) continue;
    const k = j * W + i, h = hgt(i, j), chunk = chunkOf(i, j), cx = i * T + HALF, cz = j * T + HALF;
    const room = L.roomId[k] >= 0 ? L.rooms[L.roomId[k]] : null;
    const door = L.doorAt.get(k);

    // floor & ceiling
    batcher.addKit(t === T_TUNNEL ? grateKit : floorKit, at(cx, 0, cz), chunk);
    if (room && room.type === 'arena') {
      batcher.addKit(skyKit, at(cx, h, cz), chunk);
      if ((i - room.x) % 3 === 1 && (j - room.y) % 3 === 1) ctx.fixtures.push({ kind: 'window', x: cx, y: h, z: cz, color: skyColor, intensity: 0.5, radius: 10 });
    } else {
      batcher.addKit(ceilKit, at(cx, h, cz), chunk);
    }
    if (room && room.type !== 'arena') {      // coffered ceiling beams
      const b = h > 6 ? 0.5 : 0.26;
      batcher.addPart(memo('beamx' + b, () => new Kit().box(T, b, b * 0.9, 0, 0, 0, 'dark')).parts[0], at(cx, h - b / 2, j * T), chunk);
      if ((i - room.x) % 2 === 0) batcher.addPart(memo('beamz' + b, () => new Kit().box(b * 0.9, b * 0.8, T, 0, 0, 0, 'dark')).parts[0], at(i * T, h - b * 0.4, cz), chunk);
    }

    // walls
    for (let s = 0; s < 4; s++) {
      const S = SIDES[s], ni = i + S.dx, nj = j + S.dy, nt = tile(ni, nj);
      const wx = i * T + S.ox, wz = j * T + S.oz;
      if (nt === T_SOLID) {
        if (windows.has(`${i},${j},${S.key}`)) {
          batcher.addKit(windowKit(h), at(wx, 0, wz, S.ry), chunk);
          ctx.fixtures.push({ kind: 'window', x: cx, y: 2, z: cz, color: skyColor, intensity: 0.62, radius: 11 });
          continue;
        }
        let f = '';
        if (t === T_TUNNEL) f = 't';
        else {
          const line = S.dx ? i * 31 + s : j * 57 + s;       // features run continuous along a wall line
          if (hash2(room ? room.id * 13 + s : line, 7, L.rngSeed) < 0.55) f += 'p';
          const r = hash2(i * 3 + s, j * 5 + s, L.rngSeed);
          if (t === T_CORR) { if ((i + j) % 3 === 0 && s < 2 === (hash2(i, j, 3) < 0.5)) f += 'l'; else if (r < 0.1) f += 'c'; else if (r < 0.17) f += 'v'; }
          else if (r < 0.09) f += 's' + Math.floor(hash2(i, j, 5) * 4); else if (r < 0.19) f += 'c'; else if (r < 0.3) f += 'v';
          if (door) f = '';
        }
        if (f === 't') {
          batcher.addPart(memo('twall', () => new Kit().quad(T, H_TUNNEL, 0, H_TUNNEL / 2, 0, 'wall', { uv: 1 / 3, color: 0x777777 })).parts[0], at(wx, 0, wz, S.ry), chunk);
        } else {
          batcher.addKit(wallKit(h, 0, f), at(wx, 0, wz, S.ry), chunk);
          if (f.includes('l')) ctx.fixtures.push({ kind: 'wall', x: cx + S.dx * 1.3, y: 2, z: cz + S.dy * 1.3, color: lampColor, intensity: 0.5, radius: 6.5 });
          if (f.includes('s')) ctx.fixtures.push({ kind: 'always', x: cx + S.dx * 1.2, y: 1.7, z: cz + S.dy * 1.2, color: new THREE.Color(palette.accent), intensity: 0.22, radius: 4.5 });
        }
      } else {
        const hn = hgt(ni, nj);
        if (hn < h - 0.01) batcher.addKit(wallKit(h, hn, ''), at(wx, 0, wz, S.ry), chunk);
      }
    }

    // crawlway dressing
    if (t === T_TUNNEL) {
      const axis = L.tunnelAxis.get(k) || 'c';
      batcher.addKit(tunnelKit(axis), at(cx, 0, cz, axis === 'x' ? Math.PI / 2 : 0), chunk);
      if (axis !== 'c') ctx.tunnelRacks.push({ i, j, axis });
      if ((i + j) % 2 === 0) {
        batcher.addKit(fixtureKit('tunnel', ''), at(cx, H_TUNNEL, cz), chunk);
        ctx.fixtures.push({ kind: 'always', x: cx, y: 1.2, z: cz, color: new THREE.Color(0xff8a30), intensity: 0.34, radius: 4.2 });
      }
      const v = ventAt.get(k);
      if (v) {                       // hazard-framed mouth where the crawlway meets a room
        const ry = SIDE_RY[v.side], vk = memo('ventmouth', () => {
          const kk = new Kit();
          kk.box(0.6, H_TUNNEL, 0.24, -1.2, H_TUNNEL / 2, 0, 'dark'); kk.box(0.6, H_TUNNEL, 0.24, 1.2, H_TUNNEL / 2, 0, 'dark');
          kk.box(T, 0.16, 0.3, 0, H_TUNNEL + 0.08, 0, 'hazard'); kk.box(0.08, H_TUNNEL, 0.28, -0.92, H_TUNNEL / 2, 0, 'hazard'); kk.box(0.08, H_TUNNEL, 0.28, 0.92, H_TUNNEL / 2, 0, 'hazard');
          return kk;
        });
        const off = HALF - 0.1, dx = v.side === 'W' ? off : v.side === 'E' ? -off : 0, dz = v.side === 'N' ? off : v.side === 'S' ? -off : 0;
        batcher.addKit(vk, at(cx + dx, 0, cz + dz, ry), chunk);
        const uv = ctx.signs.label('MAINT. ACCESS', 'CRAWLWAY');
        batcher.addPart(new Kit().quad(1.5, 0.375, 0, 1.85, 0.03, 'sign', { uvRect: uv }).parts[0], at(cx + dx * 1.07, 0, cz + dz * 1.07, ry), chunk);
      }
    }

    // corridor ceiling tray + fixtures
    if (t === T_CORR && !door) {
      const ex = tile(i - 1, j) !== T_SOLID || tile(i + 1, j) !== T_SOLID, ez = tile(i, j - 1) !== T_SOLID || tile(i, j + 1) !== T_SOLID;
      const tray = memo('tray', () => { const kk = new Kit(); kk.box(0.5, 0.1, T, 0, -0.05, 0, 'dark'); kk.cyl(0.04, T, 0.34, -0.1, 0, 'rubber', { axis: 'z', seg: 6 }); kk.cyl(0.03, T, -0.36, -0.08, 0, 'hull', { axis: 'z', seg: 6, color: 0x3c6ea8 }); return kk; });
      if (ex !== ez) batcher.addKit(tray, at(cx + (ez ? 0.9 : 0), h, cz + (ex ? 0.9 : 0), ex ? Math.PI / 2 : 0), chunk);
      if ((i + j) % 2 === 0) addFixture(ctx, cx, h, cz, ex && !ez ? Math.PI / 2 : 0, 'small', chunk, 0.85, 7.5, null);
      if ((ex && ez && hash2(i, j, 11) < 0.7) || (ex !== ez && (i + j) % 4 === 1)) ctx.fixtures.push({ kind: 'emerg', x: cx + (ex && !ez ? 0 : 1.1), y: h - 0.1, z: cz + (ex && !ez ? 1.1 : 0), color: emergColor, intensity: 0.55, radius: 7, model: true });
    }
  }

  // room ceiling fixtures on an even lattice
  for (const r of L.rooms) {
    const nx = Math.max(1, Math.round(r.w / 2.1)), nz = Math.max(1, Math.round(r.h / 2.1)), tall = r.height > 6;
    const y = tall ? 6.4 : r.height;
    if (r.type === 'arena') continue;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x = (r.x + (r.w * (a + 0.5)) / nx) * T, z = (r.y + (r.h * (b + 0.5)) / nz) * T;
      if (r.type === 'reactor' && Math.hypot(x - r.cx * T, z - r.cy * T) < 6) continue;
      addFixture(ctx, x, y, z, r.w >= r.h ? 0 : Math.PI / 2, tall ? 'hang' : 'panel', chunkOf(Math.floor(x / T), Math.floor(z / T)), tall ? 1.25 : 1.0, tall ? 13 : 9, r, tall ? r.height - y : 0);
    }
  }
  // emergency beacons that carry their own model
  for (const f of ctx.fixtures) if (f.kind === 'emerg' && f.model) {
    batcher.addKit(memo('beacon', () => { const k = new Kit(); k.cyl(0.14, 0.08, 0, -0.04, 0, 'dark', { seg: 10 }); k.cyl(0.1, 0.1, 0, -0.12, 0, 'lampEmerg', { seg: 10 }); return k; }), at(f.x, f.y + 0.1, f.z), chunkOf(Math.floor(f.x / T), Math.floor(f.z / T)));
  }

  // door frames, labels, beacons
  for (const d of L.doors) {
    const cx = d.x * T + HALF, cz = d.y * T + HALF, ry = SIDE_RY[d.side], chunk = chunkOf(d.x, d.y), room = L.rooms[d.room];
    batcher.addKit(doorFrameKit(d.kind === 'arch'), at(cx, 0, cz, ry), chunk);
    const label = ROOM_LABEL[room.type] || room.type.toUpperCase();
    const sub = d.lock ? { red: 'RED CLEARANCE', blue: 'BLUE CLEARANCE', power: 'AUX POWER REQUIRED', keypad: 'KEYPAD LOCK', lockdown: 'SECURITY LOCKDOWN', reactor: 'MAIN POWER REQUIRED', boss: 'EMERGENCY EGRESS' }[d.lock] : `${L.cfg.code} // SECTION ${String.fromCharCode(65 + (room.id % 26))}${room.id + 1}`;
    const uvOut = ctx.signs.label(label, sub), uvIn = ctx.signs.label(L.cfg.name, 'CORRIDOR ACCESS');
    const sk = new Kit();
    sk.quad(1.7, 0.425, 0, H_CORRIDOR - 0.3, -0.26, 'sign', { uvRect: uvOut, ry: Math.PI });
    sk.quad(1.7, 0.425, 0, H_CORRIDOR - 0.3, 0.26, 'sign', { uvRect: uvIn });
    sk.box(0.3, 0.07, 0.06, 0, 2.72, -0.28, 'lampEmerg'); sk.box(0.3, 0.07, 0.06, 0, 2.72, 0.28, 'lampEmerg');
    batcher.addKit(sk, at(cx, 0, cz, ry), chunk);
    const s = Math.sin(ry), c = Math.cos(ry);
    ctx.fixtures.push({ kind: 'emerg', x: cx + s * 1.6, y: 2.7, z: cz + c * 1.6, color: emergColor, intensity: 0.5, radius: 6.5 });
    ctx.fixtures.push({ kind: 'emerg', x: cx - s * 1.6, y: 2.7, z: cz - c * 1.6, color: emergColor, intensity: 0.4, radius: 5.5 });
  }
}

// Ceiling light: picks a condition (ok / flickering / dead) from deck decay.
function addFixture(ctx, x, y, z, ry, kind, chunk, intensity, radius, room, rod = 0) {
  const { rng, layout, batcher } = ctx, decay = layout.cfg.decay;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, rod > 0 ? 1 : 1, 1));
  const safe = room && (room.role === 'start' || room.type === 'elevator');
  const r = rng.next();
  let status = 'ok';
  if (!safe) { if (r < decay * 0.42) status = 'dead'; else if (r < decay * 0.95) status = 'flicker'; }
  const ch = status === 'flicker' ? (rng.chance(0.5) ? 1 : 2) : 0;
  const mat = status === 'ok' ? 'lampMain' : status === 'flicker' ? 'lampFlick' + ch : '';
  if (status === 'dead') {
    batcher.addKit(fixtureKit(kind === 'hang' ? 'hang' : 'dead', 'rubber'), m, chunk);
    if (rng.chance(0.55)) ctx.emitters.push({ kind: 'sparks', x, y: y - 0.3, z, rate: rng.range(0.15, 0.5) });
    return;
  }
  if (kind === 'hang' && rod > 0) {
    const k = new Kit(); k.cyl(0.025, rod, -0.6, rod / 2, 0, 'dark', { seg: 5 }); k.cyl(0.025, rod, 0.6, rod / 2, 0, 'dark', { seg: 5 });
    batcher.addKit(k, m, chunk);
  }
  batcher.addKit(fixtureKit(kind, mat), m, chunk);
  const color = new THREE.Color(ctx.palette.lamp);
  ctx.fixtures.push({ kind: 'main', x, y: y - 0.25, z, color, intensity: status === 'ok' ? intensity : intensity * 0.22, radius, status, ch, big: kind !== 'small' });
  // fake volumetric cone under healthy room fixtures
  if (status === 'ok' && kind !== 'small' && rng.chance(0.5)) {
    const hh = y - 0.2, k = new Kit();
    k.cyl(hh * 0.42 + 0.5, hh, 0, -hh / 2 - 0.16, 0, 'shaft', { r2: 0.45, seg: 14, open: true, color: 0x000000, color2: color.clone().multiplyScalar(0.05) });
    batcher.addKit(k, m, chunk);
  }
}
