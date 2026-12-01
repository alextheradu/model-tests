// HIGHPOINT RESIDENCE: a modern three-story luxury home (basement, ground,
// upper floor, roof) on a walled lot. Everything sits on a 0.5 m grid; wall
// centre lines fall on grid lines so the nav grid lines up with the geometry.
import { MapBuilder } from '../mapbuilder.js';
import { furnishVilla } from './villa_props.js';

export const YB = -3.2, Y1 = 0, Y2 = 3.2, YR = 6.4, H = 2.9, SLAB = 0.3;

const W = (at, w, sill = 0.9, head = 2.3, o = {}) => ({ at, w, sill, head, type: 'window', ...o });
const D = (at, w = 1.0, o = {}) => ({ at, w, head: 2.1, type: 'door', ...o });
const DW = (at, w = 1.0, o = {}) => ({ at, w, head: 2.15, type: 'doorway', ...o });
const OP = (at, w, head = 2.4) => ({ at, w, head, type: 'open' });

export function buildVilla(world) {
  const b = new MapBuilder(world, 'HIGHPOINT RESIDENCE');
  const m = b.map;
  m.id = 'villa';
  m.bounds = { x0: -27, z0: -23, x1: 27, z1: 23 };
  m.env = {
    hdr: 'blouberg_sunrise_2_1k', skyRot: 2.2, bgIntensity: 0.9, envIntensity: 0.55,
    sunDir: { x: 0.66, y: 0.52, z: -0.42 }, sunColorHex: 0xffe9c8, sunIntensity: 3.6, sunBake: 3.6, sunColor: [1, 0.9, 0.74],
    skyZenith: [0.3, 0.45, 0.8], skyHorizon: [0.85, 0.82, 0.8], skyIntensity: 0.5, lampScale: 2.3, albedo: 0.62, exposure: [0.95, 1.45],
  };
  // interior wall, exterior wall helpers
  const iw = (axis, n, a, z, y, A, B, openings, soft = true) => b.wall(axis, n, a, z, y, y + H, { soft, matA: A, matB: B, openings });
  const ew = (axis, n, a, z, y, side, inner, outer, openings, yTop) => b.wall(axis, n, a, z, y, yTop ?? y + 3.2, {
    c0: side > 0 ? n - 0.06 : n - 0.24, c1: side > 0 ? n + 0.24 : n + 0.06, thick: 0.3, ext: side,
    matA: side > 0 ? outer : inner, matB: side > 0 ? inner : outer, matEdge: outer, openings, trim: 'trim_dark',
  });

  // stepped glass guard following a stair: axis 0 = runs along x at z=fixed, 2 = along z at x=fixed
  const stepRail = (axis, fixed, a0, a1, y0, y1, n = 4) => {
    for (let i = 0; i < n; i++) {
      const s0 = a0 + (a1 - a0) * i / n, s1 = a0 + (a1 - a0) * (i + 1) / n, ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n;
      const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
      if (axis === 0) b.box(lo, ya, fixed - 0.03, hi, yb + 1.0, fixed + 0.03, 'glass_dark', { sim: 'glass', flags: 1 });
      else b.box(fixed - 0.03, ya, lo, fixed + 0.03, yb + 1.0, hi, 'glass_dark', { sim: 'glass', flags: 1 });
    }
  };

  // ================================================================ SITE / GROUND
  b.outside();
  // ground with the basement footprint and the east areaway cut out
  b.slab(-27, -23, 27, 23, 0, 0.6, 'grass', 'dirt', { sim: 'grass', holes: [[-12.24, -8.24, 12.24, 8.24], [12.24, -5, 13.8, 0.6], [-2.5, 13.2, 6, 17.3]] });
  // paving (thin overlays, 2 cm proud of the grass)
  const pave = (x0, z0, x1, z1, mat, sim = 'concrete') => b.box(x0, 0, z0, x1, 0.02, z1, mat, { sim });
  pave(-11.5, -22, -5.5, -8.24, 'asphalt');            // driveway
  pave(-5.5, -15, -1, -14, 'pavers'); pave(-3.5, -14, -2, -8.24, 'pavers'); // front path
  pave(-13.9, -8.3, -12.24, -0.5, 'pavers');           // west stair landing strip
  pave(-12.24, 8.24, 12.24, 12, 'pavers');             // back patio
  pave(-4, 12, 7.5, 13.2, 'pavers'); pave(-4, 17.3, 7.5, 18.5, 'pavers'); pave(-4, 13.2, -2.5, 17.3, 'pavers'); pave(6, 13.2, 7.5, 17.3, 'pavers'); // pool deck
  // east side yard, laid around the areaway stairwell (x 12.24..14, z -5.2..0.8) so the basement stair stays open
  pave(12.24, -8.24, 15, -5.2, 'gravel', 'gravel'); pave(12.24, 0.8, 15, 8.24, 'gravel', 'gravel'); pave(14.0, -5.2, 15, 0.8, 'gravel', 'gravel');
  pave(-27, -23, 27, -22, 'asphalt');                  // street edge
  // pool: sunken basin with water surface
  b.box(-2.5, -0.6, 13.2, 6, -0.12, 17.3, 'water', { sim: 'tile', flags: 1 });
  b.vis(-2.5, -0.6, 13.2, 6, -0.1, 13.24, 'tile_white'); b.vis(-2.5, -0.6, 17.26, 6, -0.1, 17.3, 'tile_white'); b.vis(-2.5, -0.6, 13.2, -2.46, -0.1, 17.3, 'tile_white'); b.vis(5.96, -0.6, 13.2, 6, -0.1, 17.3, 'tile_white');
  b.vis(-2.7, -0.02, 13, 6.2, 0.06, 13.2, 'marble'); b.vis(-2.7, -0.02, 17.3, 6.2, 0.06, 17.5, 'marble');
  b.vis(-2.7, -0.02, 13.2, -2.5, 0.06, 17.3, 'marble'); b.vis(6, -0.02, 13.2, 6.2, 0.06, 17.3, 'marble');
  // perimeter wall (map boundary)
  const pw = (x0, z0, x1, z1) => { b.box(x0, 0, z0, x1, 2.6, z1, 'stucco_dark', { sim: 'concrete' }); b.vis(x0 - 0.04, 2.6, z0 - 0.04, x1 + 0.04, 2.68, z1 + 0.04, 'concrete'); };
  pw(-27, -23, -26.6, 23); pw(26.6, -23, 27, 23); pw(-27, 22.6, 27, 23);
  pw(-27, -23, -12.5, -22.6); pw(-4.5, -23, 27, -22.6);        // street side with driveway gap
  b.box(-12.5, 0, -22.9, -4.5, 2.3, -22.75, 'shutter_dark', { sim: 'metal' }); // closed driveway gate

  // ================================================================ BASEMENT
  const bw = 'concrete';
  b.zone('BASEMENT SHELL');
  b.slab(-12.24, -8.24, 12.24, 8.24, YB, 0.4, 'concrete_floor', 'concrete');
  // retaining walls
  b.wall(0, -12, -8.24, 8.24, YB, 0, { c0: -12.24, c1: -11.94, matA: bw, matB: bw, sim: 'concrete' });
  b.wall(0, 12, -8.24, 8.24, YB, 0, { c0: 11.94, c1: 12.24, matA: bw, matB: bw, sim: 'concrete', ext: 1, thick: 0.3, openings: [DW(0, 1.0)] });
  b.wall(2, -8, -11.94, 11.94, YB, 0, { c0: -8.24, c1: -7.94, matA: bw, matB: bw });
  b.wall(2, 8, -11.94, 11.94, YB, 0, { c0: 7.94, c1: 8.24, matA: bw, matB: bw });
  // areaway (exterior stair down to the basement door on the east side)
  b.outside();
  b.box(12.24, YB - 0.3, -5, 13.8, YB, 0.6, 'concrete_floor');
  b.box(13.8, YB, -5.2, 14.0, 0.02, 0.8, 'concrete'); b.box(12.24, YB, 0.6, 13.8, 0.02, 0.8, 'concrete'); b.box(12.24, YB, -5.2, 13.8, 0.02, -5, 'concrete');
  b.stairs(12.3, -5, 13.8, -1, YB, 0, 3, 'concrete');
  // areaway guard rail
  b.prop('railing', 14.0, 0, -2.2, 1, { w: 6.0 });

  const B = YB;
  b.room('WINE CELLAR', -12, -8, -5, -2, B, H, { level: -1 });
  b.room('SERVER ROOM', -5, -8, 2, -2, B, H, { level: -1, site: true });
  b.room('MECHANICAL', 2, -8, 7, -2, B, H, { level: -1 });
  b.room('COLD STORAGE', 7, -8, 12, -2, B, H, { level: -1 });
  b.room('BASEMENT HALL', -12, -2, 12, 2, B, H, { level: -1 });
  b.room('GYM', -12, 2, -4, 8, B, H, { level: -1 });
  b.room('HOME THEATER', -4, 2, 5, 8, B, H, { level: -1 });
  b.room('CELLAR BAR', 5, 2, 12, 8, B, H, { level: -1 });
  b.zone('BASEMENT');
  // floor finishes (thin overlays)
  const fin = (x0, z0, x1, z1, y, mat, sim = 'concrete') => b.box(x0, y, z0, x1, y + 0.015, z1, mat, { sim });
  fin(-11.94, -7.94, -5.06, -2.06, B, 'tile_terracotta', 'tile'); fin(-4.94, -7.94, 1.94, -2.06, B, 'epoxy');
  fin(-11.94, 2.06, -4.06, 7.94, B, 'rubber_floor', 'carpet'); fin(-3.94, 2.06, 4.94, 7.94, B, 'carpet_red', 'carpet'); fin(5.06, 2.06, 11.94, 7.94, B, 'wood_floor_dark', 'wood');
  // partitions
  iw(2, -2, -11.94, -5, B, 'paint_grey', 'brick', [DW(-7, 1.0)]);
  iw(2, -2, -5, 2, B, 'paint_grey', 'acoustic', [DW(-3, 1.0), D(0.5, 1.0)]);
  iw(2, -2, 2, 7, B, 'paint_grey', 'concrete', [D(4.5, 1.0)]);
  iw(2, -2, 7, 11.94, B, 'paint_grey', 'paint_white', [DW(9.5, 1.0)]);
  iw(0, -5, -7.94, -2, B, 'acoustic', 'brick', []);
  iw(0, 2, -7.94, -2, B, 'concrete', 'acoustic', [D(-6, 1.0)]);
  iw(0, 7, -7.94, -2, B, 'paint_white', 'concrete', []);
  iw(2, 2, -11.94, -4, B, 'paint_charcoal', 'paint_grey', [OP(-8, 2.0)]);
  iw(2, 2, -4, 5, B, 'paint_charcoal', 'paint_grey', [D(-2.5, 1.0), DW(3.5, 1.0)]);
  iw(2, 2, 5, 11.94, B, 'paint_navy', 'paint_grey', [OP(8.5, 2.0)]);
  iw(0, -4, 2, 7.94, B, 'paint_charcoal', 'paint_charcoal', []);
  iw(0, 5, 2, 7.94, B, 'paint_navy', 'paint_charcoal', [DW(6.5, 1.0)]);

  // ================================================================ GROUND FLOOR
  // 1F slab with openings for the basement stair and floor hatches / soft floors
  const HATCH_G = [-10.5, -5.5], HATCH_K = [-6.5, 6.5]; // garage, kitchen hatch centres
  const SOFT1 = [0.5, -7.5, 3.5, -5.5];                 // office floor (above server room)
  b.zone('GROUND SLAB');
  const g1 = [[-9.25, -0.94, -5.25, 0.44], [HATCH_G[0] - 0.75, HATCH_G[1] - 0.75, HATCH_G[0] + 0.75, HATCH_G[1] + 0.75], [HATCH_K[0] - 0.75, HATCH_K[1] - 0.75, HATCH_K[0] + 0.75, HATCH_K[1] + 0.75], SOFT1];
  const f1 = (x0, z0, x1, z1, mat, sim) => b.slab(x0, z0, x1, z1, Y1, SLAB, mat, 'ceiling_dark', { holes: g1, sim });
  f1(-11.94, -7.94, -5, -1, 'epoxy');                    // garage
  f1(-11.94, -1, -5, 3, 'tile_dark', 'tile');            // utility + stair + pantry
  f1(-11.94, 3, -5, 7.94, 'tile_dark', 'tile');          // kitchen
  f1(-5, -7.94, -0.5, -3, 'marble', 'tile');             // foyer
  f1(-0.5, -7.94, 5, -3, 'wood_floor_dark', 'wood');     // office
  f1(-5, -3, 5, 3, 'wood_floor', 'wood');                // main hall (+ powder room)
  f1(-5, 3, 1, 7.94, 'wood_floor', 'wood');              // dining
  f1(1, 3, 11.94, 7.94, 'wood_floor', 'wood');           // living
  f1(5, -3, 11.94, 3, 'wood_floor_dark', 'wood');        // lounge
  f1(5, -7.94, 11.94, -3, 'wood_floor_dark', 'wood');    // library
  b.softFloor(SOFT1[0], SOFT1[1], SOFT1[2], SOFT1[3], Y1, SLAB, 'wood_floor_dark', 'ceiling_dark');
  b.hatch(HATCH_G[0], HATCH_G[1], Y1, SLAB); b.hatch(HATCH_K[0], HATCH_K[1], Y1, SLAB);
  fin(3.06, 1.06, 4.94, 2.94, Y1, 'tile_dark', 'tile'); // powder room floor

  const G = Y1;
  const ST = 'stucco', SN = 'stone', WC = 'wood_clad';
  b.room('GARAGE', -12, -8, -5, -1, G, H, { level: 0 });
  // exterior walls, ground floor
  ew(2, -8, -12.24, -5, G, -1, 'concrete', SN, [{ at: -8.5, w: 5, head: 2.4, type: 'shutter', mat: 'shutter' }]);
  ew(0, -12, -8.24, -1, G, -1, 'concrete', SN, [DW(-6.25, 1.0)]);
  b.room('UTILITY', -12, -1, -9.5, 3, G, H, { level: 0 });
  ew(0, -12, -1, 3, G, -1, 'paint_white', SN, [W(1, 1.2, 1.1, 2.2)]);
  b.room('BASEMENT STAIRS', -9.5, -1, -5, 0.5, G, H, { level: 0 });
  b.room('PANTRY', -9.5, 0.5, -5, 3, G, H, { level: 0 });
  b.room('KITCHEN', -12, 3, -5, 8, G, H, { level: 0 });
  ew(0, -12, 3, 8.24, G, -1, 'paint_white', ST, [W(5.5, 1.8, 1.05, 2.3)]);
  ew(2, 8, -12.24, -5, G, 1, 'paint_white', ST, [W(-10, 2.0, 1.05, 2.3), DW(-6.5, 1.0)]);
  b.room('DINING ROOM', -5, 3, 1, 8, G, H, { level: 0 });
  ew(2, 8, -5, 1, G, 1, 'paint_warm', ST, [DW(-2, 2.0, { head: 2.3 })]);
  b.room('LIVING ROOM', 1, 3, 12, 8, G, H, { level: 0 });
  ew(2, 8, 1, 12.24, G, 1, 'paint_cream', ST, [W(3.5, 2.5, 0.5, 2.4), W(8.5, 2.5, 0.5, 2.4)]);
  ew(0, 12, 3, 8.24, G, 1, 'paint_cream', ST, [W(5.5, 2.0, 0.9, 2.3)]);
  b.room('LOUNGE', 5, -3, 12, 3, G, H, { level: 0 });
  ew(0, 12, -3, 3, G, 1, 'paint_charcoal', ST, []);
  b.room('LIBRARY', 5, -8, 12, -3, G, H, { level: 0 });
  ew(0, 12, -8.24, -3, G, 1, 'paint_sage', ST, [W(-5.5, 2.0, 0.9, 2.3)]);
  ew(2, -8, 5, 12.24, G, -1, 'paint_sage', ST, [W(8.5, 2.2, 0.9, 2.3)]);
  b.room('OFFICE', -0.5, -8, 5, -3, G, H, { level: 0, site: true });
  ew(2, -8, -0.5, 5, G, -1, 'paint_navy', ST, [W(2.25, 2.0, 0.9, 2.3)]);
  b.room('FOYER', -5, -8, -0.5, -3, G, H, { level: 0 });
  ew(2, -8, -5, -0.5, G, -1, 'paint_white', WC, [DW(-2.75, 1.5, { head: 2.3 })]);
  b.room('MAIN HALL', -5, -3, 5, 3, G, H, { level: 0 });
  b.room('POWDER ROOM', 3, 1, 5, 3, G, H, { level: 0 });
  b.zone('GROUND WALLS');
  // interior walls, ground floor
  iw(0, -5, -7.94, -1, G, 'paint_white', 'concrete', [D(-2, 1.0)]);
  iw(0, -5, -1, 0.5, G, 'paint_white', 'concrete', [D(-0.25, 1.0, { hinge: 1 })], false);
  iw(0, -5, 0.5, 3, G, 'paint_white', 'paint_cream', []);
  iw(0, -5, 3, 7.94, G, 'paint_warm', 'paint_white', [OP(5.5, 3.0)]);
  iw(0, -9.5, -1, 0.5, G, 'concrete', 'paint_white', [], false);
  iw(0, -9.5, 0.5, 3, G, 'paint_cream', 'paint_white', []);
  iw(0, -0.5, -7.94, -3, G, 'paint_navy', 'paint_white', [D(-4, 1.0)]);
  iw(0, 5, -7.94, -3, G, 'paint_sage', 'paint_navy', [DW(-7, 1.0)]);
  iw(0, 5, -3, 3, G, 'paint_charcoal', 'paint_white', [OP(-1, 2.5)]);
  iw(0, 1, 3, 7.94, G, 'paint_cream', 'paint_warm', [OP(5.5, 3.0)]);
  iw(0, 3, 1, 3, G, 'tile_subway', 'paint_white', [D(2, 0.9)]);
  iw(2, -1, -11.94, -9.5, G, 'paint_white', 'concrete', [D(-10.75, 1.0)]);
  iw(2, -1, -9.5, -5, G, 'concrete', 'concrete', [], false);
  iw(2, 0.5, -9.5, -5, G, 'paint_cream', 'concrete', [], false);
  iw(2, 3, -11.94, -9.5, G, 'paint_white', 'paint_white', [DW(-10.75, 1.0)]);
  iw(2, 3, -9.5, -5, G, 'paint_white', 'paint_cream', [OP(-7.25, 1.2, 2.1)]);
  iw(2, -3, -5, -0.5, G, 'paint_white', 'paint_white', [OP(-3.25, 2.5)]);
  iw(2, -3, -0.5, 5, G, 'paint_white', 'paint_navy', [DW(4.1, 1.0)]);
  iw(2, 3, -5, 5, G, 'paint_warm', 'paint_white', [OP(-2, 2.5), OP(2, 1.6)]);
  iw(2, 1, 3, 5, G, 'tile_subway', 'paint_white', []);
  iw(2, -3, 5, 11.94, G, 'paint_charcoal', 'paint_sage', [DW(7, 1.2)]);
  iw(2, 3, 5, 11.94, G, 'paint_cream', 'paint_charcoal', [OP(7.5, 3.0)]);
  // stairs: basement flight (under the garage side), main flight, east flight
  b.zone('STAIRS');
  b.stairs(-9.25, -0.94, -5.25, 0.44, YB, Y1, 0, 'concrete', { treadMat: 'wood_planks' });
  b.stairs(-1, -2.94, 3, -1.8, Y1, Y2, 1, 'paint_white', { treadMat: 'wood_floor_dark', sim: 'wood' });
  b.stairs(10.5, -1.5, 11.94, 2.5, Y1, Y2, 3, 'paint_white', { treadMat: 'wood_floor_dark', sim: 'wood' });
  // stepped glass balustrades beside the open stair sides
  stepRail(0, -1.77, 3, -1, Y1, Y2); stepRail(2, 10.47, 2.5, -1.5, Y1, Y2);

  // ================================================================ UPPER FLOOR
  const HATCH_B2 = [-2.75, -5.5], HATCH_REC = [7.5, 0.5];  // bedroom 2 -> foyer, rec room -> lounge
  const SOFT_M = [-9.5, 3.5, -5.5, 7.5];                   // master bedroom floor (above kitchen)
  const SOFT_S = [6, -7.5, 10, -5.5];                       // security office floor (above library)
  b.zone('UPPER SLAB');
  const g2 = [[-1, -2.94, 3.2, -1.8], [10.5, -1.5, 11.94, 2.7], [HATCH_B2[0] - 0.75, HATCH_B2[1] - 0.75, HATCH_B2[0] + 0.75, HATCH_B2[1] + 0.75], [HATCH_REC[0] - 0.75, HATCH_REC[1] - 0.75, HATCH_REC[0] + 0.75, HATCH_REC[1] + 0.75], SOFT_M, SOFT_S];
  const f2 = (x0, z0, x1, z1, mat, sim, under = 'ceiling') => b.slab(x0, z0, x1, z1, Y2, SLAB, mat, under, { holes: g2, sim });
  f2(-11.94, -7.94, -5, -1, 'wood_deck', 'wood', 'ceiling_dark');        // west terrace (roof of the garage)
  f2(-11.94, -1, -8, 2, 'tile_white', 'tile');           // master bath
  f2(-8, -1, -5, 2, 'carpet_beige', 'carpet');           // closet
  f2(-11.94, 2, -5, 7.94, 'carpet_beige', 'carpet');     // master bedroom
  f2(-5, -7.94, -0.5, -3, 'carpet_grey', 'carpet');      // bedroom 2
  f2(-0.5, -7.94, 5, -3, 'carpet_navy', 'carpet');       // media room
  f2(5, -7.94, 11.94, -3, 'carpet_grey', 'carpet');      // security office
  f2(-5, -3, 5, 3, 'wood_floor', 'wood');                // upper hall
  f2(5, -3, 11.94, 3, 'wood_floor_dark', 'wood');        // rec room
  f2(-5, 3, -2, 7.94, 'tile_dark', 'tile');              // bathroom
  f2(-2, 3, 5, 7.94, 'carpet_beige', 'carpet');          // guest bedroom
  f2(5, 3, 11.94, 7.94, 'wood_floor', 'wood');           // bedroom 3
  b.softFloor(SOFT_M[0], SOFT_M[1], SOFT_M[2], SOFT_M[3], Y2, SLAB, 'wood_planks', 'ceiling');
  b.softFloor(SOFT_S[0], SOFT_S[1], SOFT_S[2], SOFT_S[3], Y2, SLAB, 'wood_planks', 'ceiling');
  b.hatch(HATCH_B2[0], HATCH_B2[1], Y2, SLAB); b.hatch(HATCH_REC[0], HATCH_REC[1], Y2, SLAB);
  // south balcony + east roof-stair landing
  b.outside();
  b.slab(-5, 8.24, 13.6, 9.9, Y2, 0.22, 'wood_deck', 'concrete', { sim: 'wood' });
  b.prop('railing_glass', 4.3, Y2, 9.87, 0, { w: 18.6 }); b.prop('railing_glass', -4.97, Y2, 9.07, 1, { w: 1.66 });
  b.prop('railing_glass', 13.57, Y2, 9.65, 1, { w: 0.5 });
  for (const x of [-4.8, 1, 6.5, 12]) b.box(x - 0.09, 0, 9.7, x + 0.09, Y2 - 0.22, 9.88, 'metal_black', { sim: 'metal' });
  // east exterior stair: balcony (3.2) up to the roof (6.4)
  b.stairs(12.3, 5.4, 13.6, 9.4, Y2, YR, 3, 'metal_dark', { open: true, sim: 'metal' });
  b.slab(12.24, 4.2, 13.6, 5.4, YR, 0.12, 'metal_dark', 'metal_dark', { sim: 'metal' });
  stepRail(2, 13.63, 9.4, 5.4, Y2, YR); b.prop('railing', 13.57, YR, 4.8, 1, { w: 1.2 }); b.prop('railing', 12.9, YR, 4.23, 0, { w: 1.3 });
  for (const z of [4.3, 5.3]) b.box(13.44, 0, z, 13.6, YR - 0.12, z + 0.14, 'metal_black', { sim: 'metal' });
  // west terrace railings + exterior stair from the side yard
  b.prop('railing_glass', -8.6, Y2, -8.2, 0, { w: 7.2 });
  b.prop('railing_glass', -12.2, Y2, -7.4, 1, { w: 1.6 }); b.prop('railing_glass', -12.2, Y2, -3, 1, { w: 4.0 });
  b.stairs(-13.8, -5, -12.3, -1, Y1, Y2, 3, 'metal_dark', { open: true, sim: 'metal' });
  b.slab(-13.8, -6.6, -12.24, -5, Y2, 0.12, 'metal_dark', 'metal_dark', { sim: 'metal' });
  stepRail(2, -13.83, -1, -5, Y1, Y2); b.prop('railing', -13.77, Y2, -5.8, 1, { w: 1.6 }); b.prop('railing', -13.0, Y2, -6.57, 0, { w: 1.5 });
  for (const z of [-6.5, -5.15]) b.box(-13.8, 0, z, -13.64, Y2 - 0.12, z + 0.14, 'metal_black', { sim: 'metal' });
  // terrace -> roof stair along the upper floor's north wall
  b.stairs(-11.5, -2.4, -7.5, -1.26, Y2, YR, 0, 'metal_dark', { open: true, sim: 'metal' });
  b.slab(-7.5, -2.4, -6.3, -1.24, YR, 0.12, 'metal_dark', 'metal_dark', { sim: 'metal' });
  stepRail(0, -2.43, -11.5, -7.5, Y2, YR); b.prop('railing', -6.9, YR, -2.43, 0, { w: 1.2 }); b.prop('railing', -6.27, YR, -1.85, 1, { w: 1.2 });

  const U = Y2;
  b.room('WEST TERRACE', -12, -8, -5, -1, U, H, { level: 1, ext: true });
  b.room('MASTER BATH', -12, -1, -8, 2, U, H, { level: 1 });
  ew(0, -12, -1, 2, U, -1, 'tile_subway', ST, [W(0.5, 1.2, 1.3, 2.2)]);
  ew(2, -1, -12.24, -5, U, -1, 'tile_subway', ST, []);
  b.room('WALK-IN CLOSET', -8, -1, -5, 2, U, H, { level: 1 });
  b.room('MASTER BEDROOM', -12, 2, -5, 8, U, H, { level: 1, site: true });
  ew(0, -12, 2, 8.24, U, -1, 'paint_warm', ST, [W(5, 2.0, 0.9, 2.3)]);
  ew(2, 8, -12.24, -5, U, 1, 'paint_warm', ST, [W(-8.5, 2.5, 0.6, 2.4)]);
  b.room('BEDROOM 2', -5, -8, -0.5, -3, U, H, { level: 1 });
  ew(2, -8, -5, -0.5, U, -1, 'paint_blue', ST, [W(-2.75, 2.0, 0.9, 2.3)]);
  ew(0, -5, -8.24, -1, U, -1, 'paint_blue', WC, [W(-5.5, 1.5, 0.9, 2.3), DW(-2, 1.0)]);
  b.room('MEDIA ROOM', -0.5, -8, 5, -3, U, H, { level: 1 });
  ew(2, -8, -0.5, 5, U, -1, 'paint_charcoal', ST, [W(2.25, 2.0, 0.9, 2.3)]);
  b.room('SECURITY OFFICE', 5, -8, 12, -3, U, H, { level: 1, site: true });
  ew(2, -8, 5, 12.24, U, -1, 'paint_grey', ST, [W(8.5, 2.2, 0.9, 2.3)]);
  ew(0, 12, -8.24, -3, U, 1, 'paint_grey', ST, [W(-5.5, 2.0, 0.9, 2.3)]);
  b.room('REC ROOM', 5, -3, 12, 3, U, H, { level: 1 });
  ew(0, 12, -3, 3, U, 1, 'paint_terra', ST, [W(-2.25, 1.0, 0.9, 2.3)]);
  b.room('BEDROOM 3', 5, 3, 12, 8, U, H, { level: 1 });
  ew(0, 12, 3, 8.24, U, 1, 'paint_cream', ST, [W(4.25, 1.5, 0.9, 2.3)]);
  ew(2, 8, 5, 12.24, U, 1, 'paint_cream', ST, [DW(8.5, 1.2), W(10.75, 1.3, 0.9, 2.3)]);
  b.room('GUEST BEDROOM', -2, 3, 5, 8, U, H, { level: 1 });
  ew(2, 8, -2, 5, U, 1, 'paint_sage', ST, [DW(1.5, 1.6, { head: 2.3 })]);
  b.room('BATHROOM', -5, 3, -2, 8, U, H, { level: 1 });
  ew(2, 8, -5, -2, U, 1, 'tile_subway', ST, [W(-3.5, 1.0, 1.4, 2.2)]);
  b.room('UPPER HALL', -5, -3, 5, 3, U, H, { level: 1 });
  b.room('SOUTH BALCONY', -5, 8.24, 13.6, 9.9, U, H, { level: 1, ext: true });
  b.zone('UPPER WALLS');
  iw(0, -5, -1, 3, U, 'paint_white', 'paint_cream', [D(2.5, 0.9)]);
  iw(0, -5, 3, 7.94, U, 'tile_subway', 'paint_warm', []);
  iw(0, -8, -0.94, 2, U, 'paint_cream', 'tile_subway', [D(0.5, 0.9)]);
  iw(2, 2, -11.94, -5, U, 'paint_warm', 'tile_subway', [D(-10, 0.9), OP(-6.5, 1.0, 2.1)]);
  iw(0, -0.5, -7.94, -3, U, 'paint_charcoal', 'paint_blue', []);
  iw(0, 5, -7.94, -3, U, 'paint_grey', 'paint_charcoal', [DW(-4, 1.0)]);
  iw(0, 5, -3, 3, U, 'paint_terra', 'paint_white', [OP(1, 2.5)]);
  iw(2, -3, -5, 5, U, 'paint_white', 'paint_blue', [D(-3.5, 1.0), DW(4.1, 1.0)]);
  iw(2, -3, 5, 11.94, U, 'paint_terra', 'paint_grey', [D(7, 1.0)]);
  iw(2, 3, -5, 5, U, 'paint_sage', 'paint_white', [D(-3.5, 0.9), D(1.5, 1.0)]);
  iw(0, -2, 3, 7.94, U, 'paint_sage', 'tile_subway', []);
  iw(0, 5, 3, 7.94, U, 'paint_cream', 'paint_sage', []);
  iw(2, 3, 5, 11.94, U, 'paint_cream', 'paint_terra', [D(7.5, 1.0)]);
  // railings around the stair openings on the upper floor
  b.prop('railing_glass', 1.1, U, -1.77, 0, { w: 4.2 }); b.prop('railing_glass', 3.23, U, -2.37, 1, { w: 1.14 });
  b.prop('railing_glass', 10.47, U, 0.6, 1, { w: 4.2 }); b.prop('railing_glass', 11.2, U, 2.73, 0, { w: 1.44 });

  // ================================================================ ROOF
  const HATCH_R1 = [-3, 1], HATCH_R2 = [8, 0.5];
  b.zone('ROOF', false);
  const gr = [[HATCH_R1[0] - 0.75, HATCH_R1[1] - 0.75, HATCH_R1[0] + 0.75, HATCH_R1[1] + 0.75], [HATCH_R2[0] - 0.75, HATCH_R2[1] - 0.75, HATCH_R2[0] + 0.75, HATCH_R2[1] + 0.75]];
  b.slab(-11.94, -0.94, -5, 7.94, YR, SLAB, 'roof', 'ceiling', { holes: gr, sim: 'gravel' });
  b.slab(-5, -7.94, 11.94, 7.94, YR, SLAB, 'roof', 'ceiling', { holes: gr, sim: 'gravel' });
  b.hatch(HATCH_R1[0], HATCH_R1[1], YR, SLAB); b.hatch(HATCH_R2[0], HATCH_R2[1], YR, SLAB);
  // parapets (with gaps where the two roof stairs arrive)
  const par = (x0, z0, x1, z1) => { b.box(x0, YR, z0, x1, YR + 0.9, z1, 'stucco', { sim: 'concrete' }); b.vis(x0 - 0.03, YR + 0.9, z0 - 0.03, x1 + 0.03, YR + 0.96, z1 + 0.03, 'metal_dark'); };
  par(-12.24, -1.24, -7.5, -1.0); par(-6.3, -1.24, -5.24, -1.0); par(-5.24, -8.24, -5.0, -1.0);
  par(-5, -8.24, 12.24, -8.0); par(12.0, -8.24, 12.24, 4.2); par(12.0, 5.4, 12.24, 8.24);
  par(-12.24, 8.0, 12.0, 8.24); par(-12.24, -1.0, -12.0, 8.0);
  b.room('ROOFTOP', -12.24, -8.24, 12.24, 8.24, YR, 3, { level: 2, ext: true, keepZone: true });

  // ================================================================ rooms outside (for callouts)
  b.outside();
  b.room('DRIVEWAY', -12.5, -23, -4.5, -8.24, 0, 4, { level: 0, ext: true, keepZone: true });
  b.room('FRONT YARD', -27, -23, 27, -8.24, 0, 4, { level: 0, ext: true, keepZone: true });
  b.room('POOL TERRACE', -12.24, 8.24, 12.24, 23, 0, 3, { level: 0, ext: true, keepZone: true });
  b.room('WEST YARD', -27, -8.24, -12.24, 23, 0, 4, { level: 0, ext: true, keepZone: true });
  b.room('EAST YARD', 12.24, -8.24, 27, 23, 0, 4, { level: 0, ext: true, keepZone: true });
  b.room('BASEMENT ENTRY', 12.24, -5, 13.8, 0.6, YB, 3, { level: -1, ext: true, keepZone: true });

  furnishVilla(b, { YB, Y1, Y2, YR, H });
  return m;
}
