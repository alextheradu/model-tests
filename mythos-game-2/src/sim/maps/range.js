// KILLHOUSE TRAINING FACILITY: lobby/armory hub with four wings:
// weapon range (north), aim arena (east), destruction lab (west), combat arena (south).
import { MapBuilder } from '../mapbuilder.js';

const DW = (at, w = 1.0, o = {}) => ({ at, w, head: 2.15, type: 'doorway', ...o });
const D = (at, w = 1.0, o = {}) => ({ at, w, head: 2.1, type: 'door', ...o });
const OP = (at, w, head = 2.6) => ({ at, w, head, type: 'open', barricade: false });
const W = (at, w, sill = 0.9, head = 2.3) => ({ at, w, sill, head, type: 'window' });

export function buildRange(world) {
  const b = new MapBuilder(world, 'KILLHOUSE TRAINING FACILITY');
  const m = b.map;
  m.id = 'range';
  m.bounds = { x0: -33, z0: -47, x1: 33, z1: 41 };
  m.env = { hdr: 'pedestrian_overpass_1k', bgIntensity: 0.4, envIntensity: 0.5, sunDir: { x: 0.2, y: 0.9, z: 0.3 }, sunIntensity: 0.0, sunBake: 0, skyIntensity: 0.0, ambient: 0.03, albedo: 0.65, lampScale: 7.0, exposure: [1.0, 1.7] };
  const COOL = 0xdfeaff, NEUT = 0xfff1dc, WARM = 0xffddb0;
  const hard = (axis, n, a, z, y0, y1, A, Bm, openings, thick = 0.3) => b.wall(axis, n, a, z, y0, y1, { thick, matA: A, matB: Bm || A, openings, trim: 'trim_dark' });
  const soft = (axis, n, a, z, y0, y1, A, Bm, openings) => b.wall(axis, n, a, z, y0, y1, { soft: true, matA: A, matB: Bm || A, openings, trim: 'trim_dark' });
  const strip = (x, y, z, rot = 0, i = 4.2, len = 2.4) => b.light(x, y - 0.07, z, { intensity: i, range: 15, color: COOL, fixture: 'strip', rot, len });
  const P = (kind, x, z, rot = 0, o) => b.prop(kind, x, 0, z, rot, o);

  // ground slab under everything + outer shell roof per wing
  b.zone('SHELL');
  b.box(-33, -0.5, -47, 33, 0, 41, 'concrete_floor', { sim: 'concrete' });

  // ================================================================ LOBBY / ARMORY
  const LH = 3.4;
  b.room('ARMORY', -7, -5, 7, 5, 0, LH, {});
  b.box(-7.3, LH, -5.3, 7.3, LH + 0.3, 5.3, 'ceiling_dark');
  b.box(-6.85, 0, -4.85, 6.85, 0.015, 4.85, 'epoxy', { sim: 'concrete' });
  hard(2, -5, -7, 7, 0, LH, 'paint_range', 'acoustic', [OP(0, 3.2, 2.7)]);          // to weapon range
  hard(2, 5, -7, 7, 0, LH, 'concrete', 'paint_range', [OP(0, 2.4, 2.6)]);           // to combat arena
  hard(0, -7, -5, 5, 0, LH, 'paint_range', 'concrete', [OP(0, 2.4, 2.6)]);          // to destruction lab
  hard(0, 7, -5, 5, 0, LH, 'concrete', 'paint_range', [OP(0, 2.4, 2.6)]);           // to aim arena
  for (const x of [-4.2, 4.2]) for (const z of [-2.4, 2.4]) strip(x, LH, z, 0, 2.2);
  b.light(0, LH - 0.05, 0, { intensity: 2.2, range: 8, color: NEUT, fixture: 'panel' });
  P('gun_rack', -5.6, -4.6, 0); P('gun_rack', -3.4, -4.6, 0); P('gun_rack', 3.4, -4.6, 0); P('gun_rack', 5.6, -4.6, 0);
  P('locker', -6.6, 2.2, 1); P('locker', -6.6, 2.65, 1); P('locker', -6.6, 3.1, 1); P('locker', -6.6, 3.55, 1); P('locker', -6.6, 4.0, 1);
  P('locker', 6.6, 2.2, 3); P('locker', 6.6, 2.65, 3); P('locker', 6.6, 3.1, 3); P('locker', 6.6, 3.55, 3); P('locker', 6.6, 4.0, 3);
  P('workbench', -4.6, 4.55, 2); P('ammo_crate', -2.6, 4.5, 0); P('ammo_crate', -2.0, 4.5, 0); b.prop('ammo_crate', -2.3, 0.3, 4.5, 0);
  P('workbench', 4.6, 4.55, 2); P('crate', 2.4, 4.4, 0, { w: 0.7, h: 0.7, d: 0.7 }); P('table', 0, 2.2, 0, { w: 2.2, d: 1.0 });
  P('bench_rest', -5.8, -2.6, 1, { w: 1.6, h: 0.45, d: 0.4 }); P('bench_rest', 5.8, -2.6, 3, { w: 1.6, h: 0.45, d: 0.4 });
  b.panel('l_loadout', -2.4, 1.5, -4.84, 2, 1, 'LOADOUT TERMINAL', { w: 0.9, h: 0.5, sub: 'OPERATOR / WEAPON / ATTACHMENTS' });
  b.panel('l_settings', 2.4, 1.5, -4.84, 2, 1, 'TRAINING SETTINGS', { w: 0.9, h: 0.5, sub: 'HEALTH / AMMO / RESET' });
  b.panel('l_north', 0, 3.0, -4.84, 2, 1, 'WEAPON RANGE', { w: 1.6, h: 0.3 });
  b.panel('l_south', 0, 2.9, 4.84, 2, -1, 'COMBAT ARENA', { w: 1.6, h: 0.3 });
  b.panel('l_west', -6.84, 2.9, 0, 0, 1, 'DESTRUCTION LAB', { w: 1.6, h: 0.3 });
  b.panel('l_east', 6.84, 2.9, 0, 0, -1, 'AIM ARENA', { w: 1.6, h: 0.3 });
  b.spawn(0, 0, 0, 3.4, 0, 0);

  // ================================================================ WEAPON RANGE (north)
  const RH = 4.0;
  b.room('WEAPON RANGE', -7, -45, 7, -5, 0, RH, {});
  b.box(-7.3, RH, -45.3, 7.3, RH + 0.3, -5, 'ceiling_dark');
  b.box(-7, LH, -5.15, 7, RH, -4.85, 'acoustic', {});
  hard(0, -7, -45, -5, 0, RH, 'acoustic', 'concrete', []);
  hard(0, 7, -45, -5, 0, RH, 'concrete', 'acoustic', []);
  hard(2, -45, -7, 7, 0, RH, 'concrete', 'concrete', []);
  b.box(-6.85, 0, -44.85, 6.85, 0.015, -8.2, 'epoxy', { sim: 'concrete' });
  // sand trap backstop + angled deflector
  b.box(-6.85, 0, -44.85, 6.85, 1.4, -43.6, 'dirt', { sim: 'dirt' }); b.box(-6.85, 1.4, -44.85, 6.85, 2.6, -44.2, 'dirt', { sim: 'dirt' });
  b.box(-6.85, 2.6, -44.85, 6.85, RH, -44.6, 'metal_dark', { sim: 'metal' });
  // firing line: lane dividers and benches
  const LANES = [-5.6, -2.8, 0, 2.8, 5.6];
  for (let i = 0; i < LANES.length; i++) {
    const x = LANES[i];
    P('bench_rest', x, -7.5, 0, { w: 1.5 });
    b.vis(x - 1.3, 0.016, -8.25, x + 1.3, 0.02, -8.15, 'hazard');
    if (i < LANES.length - 1) P('range_divider', x + 1.4, -7.0, 0, { d: 2.0 });
    b.light(x, RH - 0.07, -6.4, { intensity: 1.9, range: 7, color: NEUT, fixture: 'strip', rot: 0, len: 1.6 });
  }
  // distance markers on the floor / walls every 5 m, downrange lighting
  for (let d = 5; d <= 35; d += 5) { const z = -8.2 - d; b.vis(-6.85, 0.016, z - 0.04, 6.85, 0.02, z + 0.04, 'plastic_yellow'); b.panel('r_m' + d, -6.84, 2.2, z, 0, 1, d + ' M', { w: 0.7, h: 0.3 }); }
  for (let z = -12; z >= -42; z -= 6) { strip(-3.5, RH, z, 1, 2.8, 2.4); strip(3.5, RH, z, 1, 2.8, 2.4); }
  // ceiling baffles
  for (let z = -11; z >= -41; z -= 6) b.vis(-6.85, RH - 0.9, z - 0.08, 6.85, RH - 0.05, z + 0.08, 'acoustic');
  // range control console (west side of the firing line)
  const rp = [['r_dist_minus', 'DISTANCE -5 M'], ['r_dist_plus', 'DISTANCE +5 M'], ['r_move', 'MOVING TARGETS'], ['r_speed', 'TARGET SPEED'], ['r_reset', 'RESET TARGETS'], ['r_stats', 'RESET STATS']];
  rp.forEach((q, i) => b.panel(q[0], -6.84, i % 2 ? 1.25 : 1.75, -5.75 - Math.floor(i / 2) * 0.7, 0, 1, q[1], { w: 0.6, h: 0.4 }));
  b.panel('r_board', 0, 3.25, -9.2, 2, 1, 'RANGE STATISTICS', { w: 3.6, h: 1.1, sub: 'FIRE TO BEGIN' });
  b.box(-1.9, 3.82, -9.28, 1.9, RH, -9.12, 'metal_dark', { collide: false });
  b.panel('r_weapon', 6.84, 1.5, -6.2, 0, -1, 'CHANGE WEAPON', { w: 0.7, h: 0.45, sub: 'OPEN LOADOUT' });
  P('ammo_crate', 6.4, -7.6, 3); P('ammo_crate', 6.4, -8.1, 3); P('trash_bin', -6.4, -9.0, 1, { w: 0.5, d: 0.5, h: 0.8 });
  m.markers.lanes = LANES; m.markers.lineZ = -8.2; m.markers.rangeMin = 5; m.markers.rangeMax = 35;

  // ================================================================ AIM ARENA (east)
  const AH = 5.0;
  b.room('AIM ARENA', 7, -12, 31, 12, 0, AH, {});
  b.box(7, AH, -12.3, 31.3, AH + 0.3, 12.3, 'ceiling_dark');
  hard(2, -12, 7, 31, 0, AH, 'paint_charcoal', 'concrete', []); hard(2, 12, 7, 31, 0, AH, 'concrete', 'paint_charcoal', []);
  hard(0, 31, -12, 12, 0, AH, 'concrete', 'acoustic', []);
  hard(0, 7, -12, -5, 0, AH, 'paint_charcoal', 'concrete', []); hard(0, 7, 5, 12, 0, AH, 'paint_charcoal', 'concrete', []);
  b.box(7.15, LH, -5, 7.45, AH, 5, 'paint_charcoal', {});
  b.box(7.15, 0, -11.85, 30.85, 0.015, 11.85, 'epoxy', { sim: 'concrete' });
  // shooter pad
  b.vis(9.5, 0.016, -2.5, 14.5, 0.03, 2.5, 'epoxy'); b.vis(9.5, 0.03, -2.5, 14.5, 0.034, -2.4, 'hazard'); b.vis(9.5, 0.03, 2.4, 14.5, 0.034, 2.5, 'hazard'); b.vis(14.4, 0.03, -2.5, 14.5, 0.034, 2.5, 'hazard');
  for (const x of [11, 17, 23, 28]) for (const z of [-7, 0, 7]) strip(x, AH, z, 0, 5.0, 2.4);
  // target emitter rails on the far wall (decor)
  for (const y of [1.0, 2.2, 3.4]) b.vis(30.7, y - 0.03, -10, 30.82, y + 0.03, 10, 'metal_dark');
  for (const z of [-10, -5, 0, 5, 10]) b.vis(30.7, 0.4, z - 0.03, 30.82, 4.2, z + 0.03, 'metal_dark');
  const ap = [['a_flick', 'FLICK'], ['a_track', 'TRACKING'], ['a_switch', 'TARGET SWITCH'], ['a_react', 'REACTION'], ['a_speed', 'SPEED RUN 60S'], ['a_diff', 'DIFFICULTY'], ['a_stop', 'STOP / RESET']];
  ap.forEach((q, i) => b.panel(q[0], 8.6 + 0.0, 1.15 + (i % 2) * 0.48, -3.6 + Math.floor(i / 2) * 0.72 - 0.0, 0, 1, q[1], { w: 0.62, h: 0.4 }));
  b.box(8.2, 0, -4.1, 8.55, 1.9, -0.9, 'metal_dark', { sim: 'metal' });
  b.panel('a_board', 20, 4.1, -11.84, 2, 1, 'AIM TRAINER', { w: 4.2, h: 1.2, sub: 'SELECT A DRILL' });
  P('barrier', 16, 9.5, 0); P('sandbag', 12, -9.8, 0); P('sandbag', 12.95, -9.8, 0); b.prop('sandbag', 12.5, 0.6, -9.8, 0);
  m.markers.aim = { pad: [12, 0], x0: 20, x1: 29.5, y0: 0.7, y1: 4.0, z0: -9.5, z1: 9.5, wallX: 30.5 };

  // ================================================================ DESTRUCTION LAB (west)
  const DH = 4.6;
  b.room('DESTRUCTION LAB', -31, -12, -7, 12, 0, DH, {});
  b.box(-31.3, DH, -12.3, -7, DH + 0.3, 12.3, 'ceiling_dark');
  hard(2, -12, -31, -7, 0, DH, 'paint_grey', 'concrete', []); hard(2, 12, -31, -7, 0, DH, 'concrete', 'paint_grey', []);
  hard(0, -31, -12, 12, 0, DH, 'paint_grey', 'concrete', []);
  hard(0, -7, -12, -5, 0, DH, 'concrete', 'paint_grey', []); hard(0, -7, 5, 12, 0, DH, 'concrete', 'paint_grey', []);
  b.box(-7.45, LH, -5, -7.15, DH, 5, 'paint_grey', {});
  b.box(-30.85, 0, -11.85, -7.15, 0.015, 11.85, 'concrete_floor', { sim: 'concrete' });
  for (const x of [-27, -21, -15, -10]) for (const z of [-8, 0, 8]) strip(x, DH, z, 0, 4.6, 2.4);
  // row of free-standing test walls (soft), steel posts between them
  const post = (x, z, h = 3) => b.box(x - 0.12, 0, z - 0.12, x + 0.12, h, z + 0.12, 'metal_dark', { sim: 'metal' });
  const top = (x0, x1, z, h = 3) => b.box(x0, h, z - 0.12, x1, h + 0.14, z + 0.12, 'metal_dark', { sim: 'metal' });
  for (let i = 0; i < 4; i++) { const x0 = -28.5 + i * 4.5; post(x0, -7); soft(2, -7, x0 + 0.12, x0 + 4.38, 0, 3, i % 2 ? 'paint_sage' : 'paint_white', i % 2 ? 'paint_blue' : 'paint_warm', []); }
  post(-10.5, -7); top(-28.6, -10.4, -7);
  b.panel('d_lbl1', -19.5, 3.5, -6.86, 2, 1, 'SOFT WALLS', { w: 1.6, h: 0.3 });
  // reinforced vs unreinforced pair
  post(-28.5, -2); post(-24, -2); post(-19.5, -2); top(-28.6, -19.4, -2);
  soft(2, -2, -28.38, -24.12, 0, 3, 'paint_white', 'paint_white', []);
  { const before = world.surfaces.length; soft(2, -2, -23.88, -19.62, 0, 3, 'paint_white', 'paint_white', []); for (let i = before; i < world.surfaces.length; i++) { world.surfaces[i].initialReinforced = true; world.surfaces[i].reinforce(); } }
  b.panel('d_lbl2', -26.25, 3.5, -1.86, 2, 1, 'UNREINFORCED', { w: 1.6, h: 0.3 }); b.panel('d_lbl3', -21.75, 3.5, -1.86, 2, 1, 'REINFORCED', { w: 1.6, h: 0.3 });
  // opening wall: windows, barricaded doorways, a door
  post(-18, 4); post(-8.6, 4); top(-18.1, -8.5, 4);
  b.wall(2, 4, -17.88, -8.72, 0, 3, { soft: true, matA: 'paint_warm', matB: 'paint_grey', trim: 'trim_dark', openings: [W(-16.6, 1.4), DW(-14.6, 1.0, { barricade: 'on' }), W(-12.7, 1.4), D(-10.9, 1.0), DW(-9.5, 1.0)] });
  b.panel('d_lbl4', -13.3, 3.5, 4.14, 2, 1, 'WINDOWS / BARRICADES / DOORS', { w: 2.6, h: 0.3 });
  // mezzanine with destructible floor + hatch, open room underneath
  const MZ = 3.0;
  b.zone('MEZZANINE');
  for (const [x, z] of [[-30.6, 5], [-30.6, 11.6], [-22.4, 5], [-22.4, 11.6], [-26.5, 5], [-26.5, 11.6]]) post(x, z, MZ - 0.3);
  b.slab(-30.85, 4.8, -22.2, 11.85, MZ, 0.3, 'wood_planks', 'ceiling_dark', { holes: [[-30, 5.6, -24.4, 9.6], [-24, 9.9, -22.5, 11.4]], sim: 'wood' });
  b.softFloor(-30, 5.6, -24.4, 9.6, MZ, 0.3, 'wood_planks', 'ceiling_dark');
  b.hatch(-23.25, 10.65, MZ, 0.3, 1.5);
  b.stairs(-22.2, 6.0, -18.2, 7.3, 0, MZ, 1, 'metal_dark', { open: true, sim: 'metal' });
  b.prop('railing', -22.23, MZ, 9.6, 1, { w: 4.5 }); b.prop('railing', -26.5, MZ, 4.83, 0, { w: 8.6 });
  b.panel('d_lbl5', -26.5, MZ + 1.6, 11.84, 2, -1, 'DESTRUCTIBLE FLOOR + HATCH', { w: 2.4, h: 0.3 });
  b.enter('DESTRUCTION LAB');
  b.panel('d_reset', -7.16, 1.5, -8.5, 0, -1, 'RESET ENVIRONMENT', { w: 0.9, h: 0.5, sub: 'RESTORE ALL SURFACES' });
  b.panel('d_info', -7.16, 1.5, -7.2, 0, -1, 'UNLIMITED GADGETS', { w: 0.9, h: 0.5, sub: 'F: REINFORCE / BARRICADE' });
  b.panel('d_op', -7.16, 1.5, -5.9, 0, -1, 'CHANGE OPERATOR', { w: 0.9, h: 0.5, sub: 'OPEN LOADOUT' });
  P('crate', -29.8, -10.8, 0); P('crate', -28.9, -10.9, 0, { w: 0.7, h: 0.7, d: 0.7 }); P('pallet', -9, -10.5, 0); P('barrier', -12, 9.5, 0); P('sandbag', -9.2, 10.8, 0);
  P('shelf_metal', -30.55, -4.5, 1); P('tool_chest', -30.5, -3.2, 1);
  b.seed(-20, 0, 0); b.seed(-26, MZ, 10.6);

  // ================================================================ COMBAT ARENA (south)
  const CH = 4.2;
  // staging corridor between the lab and the aim arena, then the arena hall itself
  b.room('ARENA STAGING', -7, 5, 7, 12, 0, CH, {});
  b.room('COMBAT ARENA', -15, 12, 15, 39, 0, CH, {});
  b.box(-7, CH, 5, 7, CH + 0.3, 12, 'ceiling_dark'); b.box(-15.3, CH, 12, 15.3, CH + 0.3, 39.3, 'ceiling_dark');
  hard(0, -15, 12, 39, 0, CH, 'concrete', 'concrete', []); hard(0, 15, 12, 39, 0, CH, 'concrete', 'concrete', []); hard(2, 39, -15, 15, 0, CH, 'concrete', 'concrete', []);
  b.box(-7, LH, 5.15, 7, CH, 5.45, 'concrete', {});
  b.box(-6.85, 0, 5.15, 6.85, 0.015, 12, 'concrete_floor', { sim: 'concrete' }); b.box(-14.85, 0, 12, 14.85, 0.015, 38.85, 'concrete_floor', { sim: 'concrete' });
  for (const x of [-10, -3.5, 3.5, 10]) for (const z of [9, 16, 23, 30, 36]) if (z > 12 || Math.abs(x) < 7) strip(x, CH, z, 0, 4.4, 2.4);
  // staging area + control console
  const cp = [['c_bots', 'ENEMY COUNT'], ['c_diff', 'DIFFICULTY'], ['c_behave', 'BEHAVIOUR'], ['c_start', 'DEPLOY ENEMIES'], ['c_clear', 'CLEAR ARENA'], ['c_respawn', 'RESPAWN: INSTANT']];
  b.box(-6.2, 0, 6.6, -5.85, 1.9, 9.0, 'metal_dark', { sim: 'metal' });
  cp.forEach((q, i) => b.panel(q[0], -5.82, 1.15 + (i % 2) * 0.48, 7.1 + Math.floor(i / 2) * 0.72, 0, 1, q[1], { w: 0.62, h: 0.4 }));
  b.panel('c_board', 0, 3.4, 5.6, 2, 1, 'COMBAT ARENA', { w: 3.6, h: 0.9, sub: 'DEPLOY ENEMIES TO BEGIN' });
  P('barrier', 3.5, 9.5, 0); P('barrier', -1.5, 10.5, 0); P('sandbag', 6.5, 8.2, 0); P('ammo_crate', 5.4, 6.2, 0);
  // the killhouse: plywood rooms (soft walls 2.8 m high, open top)
  const KH = 2.8, ply = 'wood_planks', plyB = 'wood_rough';
  const kw = (axis, n, a, z, openings) => b.wall(axis, n, a, z, 0, KH, { soft: true, matA: ply, matB: plyB, openings, trim: 'wood_rough' });
  b.zone('KILLHOUSE');
  kw(2, 13, -12, 12, [DW(-8, 1.0), W(-3, 1.4), DW(2.5, 1.0), W(8, 1.4)]);       // front face
  kw(2, 34, -12, 12, [DW(-6, 1.0), DW(7, 1.0)]);                                 // back face
  kw(0, -12, 13, 34, [DW(20, 1.0), W(28, 1.4)]); kw(0, 12, 13, 34, [W(18, 1.4), DW(27, 1.0)]);
  kw(0, -4, 13, 20, [DW(16.5, 1.0)]); kw(0, 5, 13, 21, [D(17, 1.0)]);            // front rooms
  kw(2, 20, -12, -4, [DW(-8, 1.0)]); kw(2, 21, 5, 12, [DW(9, 1.0)]);
  kw(2, 20.5, -4, 5, [OP(0.5, 2.0, 2.3)]);
  kw(0, -5, 24, 34, [DW(28, 1.0)]); kw(0, 4, 24, 34, [D(30, 1.0)]);              // back rooms
  kw(2, 26, -12, -5, [DW(-9, 1.0)]); kw(2, 27, 4, 12, [W(8, 1.4)]);
  kw(2, 24, -5, 4, [DW(-2.5, 1.0), W(2, 1.2)]);
  for (const [x, z] of [[-12, 13], [12, 13], [-12, 34], [12, 34]]) post(x, z, KH);
  // cover and clutter inside
  for (const [k, x, z, r, o] of [['crate', -9, 16, 0], ['crate', -6.5, 18.6, 0, { w: 0.7, h: 0.7, d: 0.7 }], ['table', 0.5, 16.5, 0, { w: 1.6 }], ['barrel', 3.8, 14, 0], ['sofa', 8.5, 19.9, 2, { fabric: 'fabric_grey' }], ['crate', 10.6, 14.2, 0],
    ['shelf_metal', -11.6, 23, 1], ['barrier', -8, 23, 0], ['crate', 0, 22.5, 0], ['barrel', 1, 22.3, 0], ['sandbag', 8, 24.2, 0], ['table', -8.5, 30, 1, { w: 1.4 }], ['crate', -6, 32.8, 0], ['desk', 0, 32.9, 2], ['file_cabinet', 3.5, 33.3, 2],
    ['crate', 8, 31, 0], ['crate', 8.85, 31, 0, { w: 0.7, h: 0.7, d: 0.7 }], ['barrel', 10.8, 32.6, 0], ['pallet', -13.5, 36.5, 0], ['barrier', 0, 36.5, 0], ['barrier', 13.6, 20, 1], ['barrier', -13.6, 30, 1], ['sandbag', -13.7, 16, 1], ['tires', 13.8, 36.8, 0]]) b.prop(k, x, 0, z, r || 0, o);
  b.enter('COMBAT ARENA');
  for (const [x, z, yaw] of [[-8, 17, 0], [8.5, 17, 0], [0.5, 18, 0], [-8.5, 23.5, 0], [8, 25, 0], [0, 26, 0], [-8.5, 31, 0], [0, 30, 0], [8, 31, 0], [-13.5, 26, 0], [13.5, 26, 0], [0, 37, 0]]) b.spawn(1, x, 0, z, yaw, 0);
  b.seed(0, 0, 8);
  m.markers.arenaEntry = [0, 7.5]; m.markers.arena = { x0: -14.5, z0: 13, x1: 14.5, z1: 38.5 };
  b.outside();
  return m;
}
