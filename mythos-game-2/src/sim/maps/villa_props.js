// Furnishing, lighting, cameras, spawns and objective sites for HIGHPOINT RESIDENCE.
// rot is in quarter turns: 0 = front faces +Z (south), 1 = +X (east), 2 = -Z (north), 3 = -X (west).

export function furnishVilla(b, { YB, Y1, Y2, YR, H }) {
  const WARM = 0xffddb0, COOL = 0xdfeaff, NEUT = 0xfff1dc;
  let Y = 0;
  const P = (kind, x, z, rot = 0, o) => b.prop(kind, x, Y, z, rot, o);
  const PY = (kind, x, y, z, rot = 0, o) => b.prop(kind, x, Y + y, z, rot, o);
  const L = (x, z, o = {}) => b.light(x, Y + H - 0.045, z, { intensity: 3.0, range: 7, color: WARM, fixture: 'ceiling', ...o });
  const grid = (x0, z0, x1, z1, nx, nz, o) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L(x0 + (x1 - x0) * (i + 0.5) / nx, z0 + (z1 - z0) * (j + 0.5) / nz, o); };
  const strip = (x, z, rot, o = {}) => b.light(x, Y + H - 0.07, z, { intensity: 3.6, range: 8, color: COOL, fixture: 'strip', rot, len: 1.3, ...o });
  const pend = (x, z, drop = 0.75, o = {}) => b.light(x, Y + H - drop, z, { intensity: 2.4, range: 5.5, color: WARM, fixture: 'pendant', ...o });
  const sconce = (x, y, z, dir, o = {}) => b.light(x, Y + y, z, { intensity: 1.2, range: 4.5, color: WARM, fixture: 'wall', dir, ...o });

  // ============================================================ BASEMENT
  Y = YB;
  b.enter('WINE CELLAR');
  for (const x of [-11.3, -10.2, -9.1, -8.0, -6.9, -5.8]) P('wine_rack', x, -7.72, 0);
  for (const z of [-6.6, -5.5]) P('wine_rack', -11.72, z, 1);
  P('barrel', -11.4, -3.0, 0); P('barrel', -11.4, -3.8, 0); P('barrel', -10.6, -2.6, 0);
  P('dining_table', -7.2, -4.6, 0, { w: 1.4, d: 0.8, h: 1.0 }); P('bar_stool', -7.9, -4.6, 0); P('bar_stool', -6.5, -4.6, 0);
  P('crate', -5.6, -2.6, 0); P('crate', -5.6, -3.5, 0, { w: 0.6, h: 0.6, d: 0.6 });
  pend(-7.2, -4.6, 0.9); L(-10.5, -4.5, { intensity: 2.2 }); L(-6.5, -6.6, { intensity: 2.2 }); sconce(-11.9, 1.9, -4.8, [1, 0, 0]);

  b.enter('SERVER ROOM');
  for (const x of [-4.45, -3.75, -3.05, -2.35, -1.65]) P('server_rack', x, -7.45, 0);
  for (const x of [-4.45, -3.75, -3.05]) P('server_rack', x, -4.9, 2);
  P('relay_core', -0.5, -5.0, 0);
  P('desk', -1.2, -2.42, 2); P('office_chair', -1.2, -3.2, 0); PY('monitor', -1.5, 0.75, -2.3, 2); PY('monitor', -0.85, 0.75, -2.3, 2);
  P('ac_unit', 1.45, -7.45, 0); P('file_cabinet', 1.68, -4.4, 3); P('crate', -4.5, -2.6, 0, { w: 0.6, h: 0.6, d: 0.6 });
  PY('duct', -1.5, 2.4, -6.2, 0, { w: 6.4 });
  strip(-3.2, -6.2, 0); strip(0.3, -6.2, 0); strip(-3.2, -3.5, 0); strip(0.3, -3.5, 0);
  b.light(-0.5, YB + 1.6, -5.0, { intensity: 1.2, range: 4, color: 0x58b8ff, fixture: 'none' });

  b.enter('MECHANICAL');
  P('water_heater', 6.5, -7.5, 0); P('water_heater', 5.7, -7.5, 0); P('ac_unit', 3.0, -7.4, 0); P('tool_chest', 6.6, -3.6, 3);
  P('shelf_metal', 2.4, -3.6, 1); PY('pipes', 4.5, 2.5, -7.0, 0, { w: 4.6 }); PY('pipes', 6.5, 2.3, -5, 1, { w: 5 });
  P('barrel', 3.2, -2.5, 0);
  strip(4.5, -5.8, 0, { intensity: 3 }); strip(4.5, -3.4, 0, { intensity: 3 });

  b.enter('COLD STORAGE');
  P('m_fridge', 8.0, -7.5, 0); P('m_fridge', 9.4, -7.5, 0); P('shelf_metal', 11.65, -6.4, 3); P('shelf_metal', 11.65, -5.0, 3); P('shelf_metal', 11.65, -3.6, 3);
  P('crate', 7.6, -2.6, 0); P('crate', 7.6, -3.5, 0); PY('cardboard_box', 7.6, 0.8, -2.6, 0); P('pallet', 10.3, -3.1, 0); PY('cardboard_box', 10.1, 0.15, -3.2, 0); PY('cardboard_box', 10.6, 0.15, -2.9, 1);
  P('barrel', 7.5, -4.6, 0);
  strip(9.5, -6, 0, { intensity: 3 }); strip(9.5, -3.6, 0, { intensity: 3 });

  b.enter('BASEMENT HALL');
  P('shelf_metal', 11.3, 1.68, 2); P('crate', 10.0, 1.5, 0); P('cardboard_box', 9.2, 1.6, 0); P('crate', -11.4, 1.4, 0); PY('crate', -11.4, 0.8, 1.4, 0, { w: 0.6, h: 0.6, d: 0.6 });
  P('barrel', 6.0, -1.6, 0); P('cardboard_box', -1.2, 1.65, 0); P('cardboard_box', -0.6, 1.6, 1); // kept clear of the door at x -2.5
  PY('pipes', 0, 2.55, 1.2, 0, { w: 23 }); PY('duct', 3, 2.45, -1.2, 0, { w: 16 });
  for (const x of [-10.5, -3.5, 0, 3.5, 7, 10.5]) b.light(x, YB + H - 0.07, x < -4 ? 1.2 : 0, { intensity: 2.6, range: 7, color: COOL, fixture: 'bulkhead' });
  b.light(12.9, YB + 2.5, 0, { intensity: 2.2, range: 6, color: COOL, fixture: 'bulkhead' });

  b.enter('GYM');
  P('treadmill', -10.8, 6.9, 0); P('treadmill', -9.6, 6.9, 0); P('gym_bench', -7.6, 4.2, 0); P('weight_rack', -11.35, 3.4, 1); P('weight_rack', -4.4, 4.5, 3);
  PY('mirror', -8, 0.6, 7.9, 2, { w: 3.6, h: 1.8 }); P('m_boombox', -4.45, 7.4, 3); PY('painting', -11.92, 1.4, 5.2, 1, { seed: 9 });
  P('rug', -7.6, 4.2, 0, { w: 2.4, d: 2.0, mat: 'rubber_floor' });
  grid(-11.5, 2.5, -4.5, 7.5, 3, 2, { color: COOL, intensity: 2.8 });

  b.enter('HOME THEATER');
  PY('tv', 0.5, 0.85, 7.88, 2, { w: 3.0, h: 1.7 }); P('tv_stand', 0.5, 7.68, 2, { w: 3.2 });
  P('sofa', 0.5, 5.3, 0, { w: 2.6, fabric: 'leather_black' }); P('sofa', 0.5, 3.4, 0, { w: 2.6, fabric: 'leather_black' });
  P('armchair', -2.6, 5.0, 0, { fabric: 'leather_black' }); P('armchair', 3.6, 5.0, 0, { fabric: 'leather_black' });
  P('side_table', -1.3, 5.3, 0, { w: 0.4, d: 0.4 }); P('side_table', 2.3, 5.3, 0, { w: 0.4, d: 0.4 });
  PY('painting', -3.92, 1.5, 4.5, 1, { seed: 3 }); PY('painting', 4.92, 1.5, 4.0, 3, { seed: 4 });
  sconce(-3.9, 1.9, 6.6, [1, 0, 0], { intensity: 0.9 }); sconce(4.9, 1.9, 6.6, [-1, 0, 0], { intensity: 0.9 }); sconce(-3.9, 1.9, 3.2, [1, 0, 0], { intensity: 0.9 }); sconce(4.9, 1.9, 3.2, [-1, 0, 0], { intensity: 0.9 });
  L(0.5, 3.2, { intensity: 1.6 });

  b.enter('CELLAR BAR');
  P('bar_counter', 9.2, 6.6, 2, { w: 2.6 }); for (const x of [8.3, 9.2, 10.1]) P('bar_stool', x, 5.9, 0);
  P('wine_rack', 8.0, 7.72, 2); P('wine_rack', 9.1, 7.72, 2); P('wine_rack', 10.2, 7.72, 2); P('fridge', 11.5, 7.5, 2, { w: 0.8 });
  P('m_sofa_leather', 9.3, 2.62, 0); P('coffee_table', 9.3, 3.9, 0); P('armchair', 7.3, 3.9, 1, { fabric: 'leather_brown' }); P('armchair', 11.3, 3.9, 3, { fabric: 'leather_brown' });
  P('rug', 9.3, 3.8, 0, { w: 3.4, d: 2.4, mat: 'carpet_red' }); P('m_lantern', 5.5, 2.5, 0); P('plant', 11.5, 2.5, 0);
  pend(8.5, 6.5, 0.8); pend(9.9, 6.5, 0.8); L(9.3, 3.8, { intensity: 2.2 }); L(6.2, 5.2, { intensity: 2.0 }); sconce(11.9, 1.9, 5.0, [-1, 0, 0]);

  // ============================================================ GROUND FLOOR
  Y = Y1;
  b.enter('GARAGE');
  P('m_car', -8.5, -4.7, 2);
  P('workbench', -7.3, -1.42, 2); P('tool_chest', -9.0, -1.32, 2); P('shelf_metal', -5.32, -5.6, 3); P('shelf_metal', -5.32, -4.3, 3);
  P('tires', -11.5, -1.5, 0); PY('tires', -11.5, 0.66, -1.5, 0, { h: 0.33 }); P('barrel', -11.5, -2.5, 0); P('crate', -11.4, -7.4, 0); P('crate', -10.5, -7.45, 0, { w: 0.7, h: 0.7, d: 0.7 });
  P('pallet', -5.9, -7.2, 0); PY('cardboard_box', -5.9, 0.15, -7.2, 0); PY('cardboard_box', -6.2, 0.55, -7.2, 1, { w: 0.4, h: 0.3, d: 0.35 });
  P('trash_bin', -5.5, -3.0, 3, { w: 0.5, d: 0.55, h: 0.9 });
  strip(-8.5, -6.2, 0, { len: 2.4 }); strip(-8.5, -3.2, 0, { len: 2.4 }); strip(-11, -4.7, 1, { intensity: 2.4 }); strip(-6, -4.7, 1, { intensity: 2.4 });

  b.enter('UTILITY');
  P('washer', -11.6, 0.2, 1); P('washer', -11.6, 0.86, 1); P('shelf_metal', -9.85, 1.7, 3, { w: 1.4 }); P('cardboard_box', -11.6, 2.5, 0);
  b.light(-10.75, Y1 + H - 0.045, 1, { intensity: 3.2, range: 6, color: COOL, fixture: 'panel' });

  b.enter('PANTRY');
  P('shelf_metal', -8.7, 0.84, 0); P('shelf_metal', -7.4, 0.84, 0); P('shelf_metal', -6.1, 0.84, 0); P('crate', -5.5, 2.5, 0, { w: 0.6, h: 0.6, d: 0.6 }); P('cardboard_box', -9.1, 2.6, 0);
  L(-7.25, 1.8, { color: NEUT });

  b.enter('KITCHEN');
  P('kitchen_counter', -11.62, 5.75, 1, { w: 3.5, sink: true, top: 'marble' });
  P('kitchen_counter', -9.85, 7.62, 2, { w: 2.7, top: 'marble' }); P('fridge', -9.3, 3.47, 0); P('kitchen_counter', -8.35, 3.38, 0, { w: 1.0, top: 'marble' });
  P('stove', -5.6, 3.38, 0); PY('range_hood', -5.6, 1.75, 3.33, 0); PY('kitchen_upper', -8.35, 1.5, 3.25, 0, { w: 1.0 });
  P('kitchen_island', -8.5, 5.6, 1, { top: 'marble' }); P('bar_stool', -7.75, 5.0, 3); P('bar_stool', -7.75, 5.9, 3);
  PY('kitchen_clutter', -8.5, 0.92, 5.2, 1); PY('kitchen_clutter', -11.6, 0.92, 7.0, 1, { seed: 2 }); PY('m_bottle', -8.5, 0.92, 6.3, 0); PY('plant_small', -9.9, 0.92, 7.65, 0);
  pend(-8.5, 5.0, 0.9); pend(-8.5, 6.2, 0.9); grid(-11.5, 3.6, -5.5, 7.6, 2, 2, { color: NEUT });

  b.enter('DINING ROOM');
  P('rug', -2, 5.6, 0, { w: 3.4, d: 2.6, mat: 'carpet_beige' });
  P('dining_table', -2, 5.6, 0, { w: 2.2 });
  for (const x of [-2.7, -2, -1.3]) { P('chair', x, 4.85, 0); P('chair', x, 6.35, 2); }
  P('chair', -3.35, 5.6, 1); P('chair', -0.65, 5.6, 3);
  P('dresser', 0.25, 3.35, 0, { w: 1.3 }); PY('m_vase', 0.25, 0.85, 3.35, 0); PY('painting', 0.25, 1.5, 3.09, 0, { seed: 5, w: 1.1 });
  P('plant', -4.55, 7.5, 0); PY('m_candle', -2.3, 0.76, 5.6, 0); PY('m_candle', -1.7, 0.76, 5.6, 0);
  pend(-2.6, 5.6, 0.95); pend(-1.4, 5.6, 0.95); L(-4, 3.8, { intensity: 2 }); L(0, 7.2, { intensity: 2 });

  b.enter('LIVING ROOM');
  P('rug', 9.4, 5.1, 0, { w: 4.2, d: 3.0, mat: 'carpet_grey' });
  P('m_sofa_velvet', 9.5, 6.75, 2); P('sofa', 7.0, 5.0, 1, { fabric: 'fabric_beige' }); P('coffee_table', 9.5, 5.1, 0); P('armchair', 11.35, 5.5, 3, { fabric: 'fabric_navy' });
  P('tv_stand', 10.5, 3.33, 0); PY('tv', 10.5, 1.0, 3.12, 0);
  P('piano', 3.6, 6.5, 1); P('bookshelf', 1.3, 7.3, 1); P('plant', 1.5, 3.5, 0); P('side_table', 11.5, 7.4, 0); PY('table_lamp', 11.5, 0.55, 7.4, 0); P('floor_lamp', 5.6, 7.5, 0);
  P('m_plant', 5.5, 3.5, 0); PY('painting', 4.0, 1.5, 3.09, 0, { seed: 6, w: 1.4, h: 0.9 }); PY('books', 9.2, 0.42, 5.1, 0); PY('m_boombox', 11.1, 0.5, 3.33, 0);
  PY('curtain', 3.5, 0.2, 7.85, 2, { w: 2.9 }); PY('curtain', 8.5, 0.2, 7.85, 2, { w: 2.9 });
  grid(1.6, 3.6, 11.4, 7.6, 4, 2); b.light(11.5, Y1 + 1.1, 7.4, { intensity: 1.2, range: 4, color: WARM, fixture: 'none' }); b.light(5.6, Y1 + 1.5, 7.5, { intensity: 1.4, range: 4.5, color: WARM, fixture: 'none' });

  b.enter('LOUNGE');
  P('fireplace', 5.33, 1.9, 1); P('m_chair_sheen', 7.3, 1.3, 3); P('m_chair_damask', 7.3, 2.45, 3); P('side_table', 7.5, 1.9, 0, { w: 0.4, d: 0.4 });
  P('bookshelf', 8.6, -2.76, 0); P('bookshelf', 9.7, -2.76, 0); P('m_pouf', 8.7, 2.3, 0); P('plant', 9.9, 2.5, 0); P('rug', 7.4, 1.9, 0, { w: 2.6, d: 2.2, mat: 'carpet_navy' });
  PY('painting', 5.09, 1.55, -2.6, 1, { seed: 7, w: 0.7 }); P('side_table', 9.9, -1.0, 0); PY('m_vase', 9.9, 0.55, -1.0, 0);
  L(6.5, -1.5, { intensity: 2.4 }); L(8.5, -1.0, { intensity: 2.4 }); L(7.5, 1.9, { intensity: 2.4 }); L(9.5, 1.5, { intensity: 2 }); sconce(11.9, 2.6, 0.5, [-1, 0, 0], { intensity: 1.6 });
  b.light(5.6, Y1 + 0.5, 1.9, { intensity: 1.3, range: 3.5, color: 0xff9a4a, fixture: 'none' });

  b.enter('LIBRARY');
  P('bookshelf', 5.3, -5.6, 1); P('bookshelf', 5.3, -4.5, 1); P('bookshelf', 5.3, -3.5, 1, { w: 0.8 });
  P('bookshelf', 8.6, -3.3, 2); P('bookshelf', 9.7, -3.3, 2); P('bookshelf', 10.8, -3.3, 2);
  P('desk', 9.3, -7.4, 0, { wood: 'wood_walnut' }); P('office_chair', 9.3, -6.6, 2); PY('table_lamp', 8.8, 0.75, -7.5, 0); PY('laptop', 9.4, 0.75, -7.4, 0);
  P('armchair', 11.3, -4.7, 3, { fabric: 'leather_brown' }); P('m_sofa_leather', 7.6, -5.2, 1); P('coffee_table', 9.3, -5.1, 1, { w: 1.0 }); P('rug', 8.9, -5.2, 0, { w: 3.6, d: 2.6, mat: 'carpet_red' });
  P('floor_lamp', 11.5, -3.5, 0); PY('books', 9.3, 0.42, -5.1, 1); PY('painting', 11.92, 1.5, -7.2, 3, { seed: 8, w: 0.7 });
  grid(5.6, -7.5, 11.4, -3.5, 3, 2, { intensity: 2.6 }); b.light(11.5, Y1 + 1.5, -3.6, { intensity: 1.3, range: 4, color: WARM, fixture: 'none' });

  b.enter('OFFICE');
  P('relay_core', 2.0, -4.3, 0);
  // the desk sits north of the doorway to the library (z -7.5..-6.5), which has to stay clear
  P('desk', 4.57, -5.2, 3, { wood: 'wood_walnut' }); P('office_chair', 3.85, -5.2, 1); PY('monitor', 4.65, 0.75, -5.45, 3); PY('monitor', 4.65, 0.75, -4.85, 3); PY('table_lamp', 4.6, 0.75, -5.8, 0);
  P('bookshelf', -0.17, -6.6, 1); P('file_cabinet', -0.12, -5.3, 1); P('safe', -0.1, -7.55, 1); P('rug', 2.0, -6.5, 0, { w: 2.6, d: 1.8, mat: 'carpet_navy' });
  PY('painting', 4.92, 1.55, -4.2, 3, { seed: 11 }); PY('whiteboard', 1.3, 1.0, -3.09, 2, { w: 1.6 }); P('plant', 0.1, -3.5, 0);
  grid(0, -7.5, 4.5, -3.5, 2, 2, { intensity: 2.6 });

  b.enter('FOYER');
  P('rug', -2.75, -5.6, 0, { w: 2.2, d: 3.0, mat: 'carpet_grey' });
  P('dresser', -4.67, -5.6, 1, { w: 1.3 }); PY('table_lamp', -4.65, 0.85, -6.0, 0); PY('mirror', -4.92, 1.1, -5.6, 1, { w: 0.9, h: 1.1 }); PY('m_vase', -4.65, 0.85, -5.2, 0);
  P('m_pouf', -0.95, -6.9, 0); P('m_pouf', -0.95, -6.1, 0); P('plant', -4.55, -7.5, 0); P('plant', -0.95, -7.5, 0); PY('painting', -0.58, 1.55, -5.4, 3, { seed: 12, w: 1.2, h: 0.9 });
  pend(-2.75, -5.6, 0.9, { intensity: 3.4, range: 7 }); L(-4, -3.6, { intensity: 2 }); L(-1.4, -3.6, { intensity: 2 }); L(-2.75, -7.4, { intensity: 2 });

  b.enter('MAIN HALL');
  P('dresser', 0.2, 2.7, 2, { w: 1.3, wood: 'wood_walnut' }); PY('m_candle', 0.2, 0.85, 2.7, 0); PY('painting', 0.2, 1.55, 2.91, 2, { seed: 13, w: 1.2 });
  P('plant', 3.7, -1.25, 0); P('rug', -1.5, 0.6, 0, { w: 4.5, d: 1.6, mat: 'carpet_red' }); P('side_table', -4.6, 2.5, 0); PY('m_candle', -4.6, 0.55, 2.5, 0);
  PY('painting', -4.92, 1.55, 1.7, 1, { seed: 14, w: 1.3, h: 0.9 }); PY('wall_clock', 2.91, 2.0, 0.2, 3);
  grid(-4.6, -1.4, 2.6, 2.6, 3, 2); L(4, -2.2, { intensity: 2.2 }); L(4, 0, { intensity: 2.2 });

  b.enter('POWDER ROOM');
  P('toilet', 4.55, 1.45, 3); P('vanity', 4.2, 2.7, 2, { w: 0.9 }); PY('mirror', 4.2, 1.15, 2.92, 2, { w: 0.7, h: 0.8 }); PY('towel_rack', 3.09, 1.2, 1.4, 1);
  L(4, 2, { intensity: 2.4, color: NEUT });

  // ============================================================ UPPER FLOOR
  Y = Y2;
  b.enter('MASTER BEDROOM');
  P('bed_double', -10.85, 5.0, 1, { fabric: 'fabric_white' }); P('nightstand', -11.66, 3.8, 1); P('nightstand', -11.66, 6.2, 1);
  PY('table_lamp', -11.66, 0.55, 3.8, 0); PY('table_lamp', -11.66, 0.55, 6.2, 0);
  P('dresser', -8.3, 2.34, 0); PY('tv', -5.1, 1.2, 5.0, 3, { w: 1.2, h: 0.7 }); P('relay_core', -11.2, 7.35, 2);
  P('m_pouf', -8.5, 2.6, 0); PY('painting', -8.3, 1.6, 2.09, 0, { seed: 15, w: 1.2 }); P('rug', -8.6, 5.0, 0, { w: 2.2, d: 3.0, mat: 'carpet_grey' });
  PY('curtain', -8.5, 0.3, 7.85, 2, { w: 2.9 });
  grid(-11.4, 2.6, -5.6, 7.6, 2, 2, { intensity: 2.6 }); b.light(-11.66, Y2 + 1.0, 3.8, { intensity: 0.9, range: 3.5, color: WARM, fixture: 'none' }); b.light(-11.66, Y2 + 1.0, 6.2, { intensity: 0.9, range: 3.5, color: WARM, fixture: 'none' });

  b.enter('MASTER BATH');
  P('bathtub', -10.6, -0.5, 1); P('vanity', -11.67, 1.2, 1, { w: 1.2 }); PY('mirror', -9.3, 1.15, -0.92, 0, { w: 0.9, h: 0.9 }); P('toilet', -8.45, -0.55, 0); P('shower', -8.5, 1.5, 0);
  PY('towel_rack', -10.8, 1.2, 1.91, 2); L(-10.3, 0.6, { color: NEUT, intensity: 2.6 }); L(-8.6, 0.6, { color: NEUT, intensity: 2.2 });

  b.enter('WALK-IN CLOSET');
  P('wardrobe', -6.5, -0.62, 0, { w: 2.6 }); P('wardrobe', -5.37, 1.0, 3, { w: 1.6 }); P('m_pouf', -6.9, 1.0, 0); PY('mirror', -7.92, 0.3, 1.5, 1, { w: 0.6, h: 1.6 });
  L(-6.7, 0.7, { color: NEUT, intensity: 2.4 });

  b.enter('BEDROOM 2');
  P('bed_single', -1.1, -6.9, 0, { fabric: 'fabric_navy' }); P('nightstand', -1.95, -7.65, 0); PY('table_lamp', -1.95, 0.55, -7.65, 0);
  P('desk', -4.57, -7.0, 1, { wood: 'wood_pale' }); P('office_chair', -3.85, -7.0, 3); PY('laptop', -4.55, 0.75, -7.0, 1); P('wardrobe', -1.4, -3.37, 2);
  P('bookshelf', -4.7, -4.2, 1, { w: 0.9, h: 1.4 }); P('rug', -3.2, -4.3, 0, { w: 1.8, d: 1.3, mat: 'carpet_navy' }); PY('painting', -0.58, 1.6, -4.6, 3, { seed: 16 });
  grid(-4.5, -7.5, -1, -3.5, 2, 2, { intensity: 2.2 });

  b.enter('MEDIA ROOM');
  P('tv_stand', -0.17, -5.5, 1); PY('tv', -0.42, 1.0, -5.5, 1, { w: 1.7, h: 1.0 }); P('m_sofa_velvet', 3.2, -5.5, 3); P('armchair', 1.9, -7.2, 0, { fabric: 'fabric_grey' });
  P('coffee_table', 1.7, -5.5, 1, { w: 1.0 }); P('bookshelf', 4.7, -7.4, 3); P('m_boombox', 0.0, -3.5, 1); P('rug', 1.9, -5.5, 0, { w: 2.4, d: 3.0, mat: 'carpet_grey' });
  P('floor_lamp', 4.6, -6.5, 0); PY('painting', 2.2, 1.6, -7.92, 0, { seed: 17, w: 1.4 });
  L(1, -4.2, { intensity: 2 }); L(3.5, -4.2, { intensity: 2 }); L(1, -7, { intensity: 2 }); L(3.5, -7, { intensity: 2 });

  b.enter('SECURITY OFFICE');
  P('relay_core', 8.8, -4.3, 0);
  P('desk', 11.57, -6.5, 3); P('office_chair', 10.85, -6.5, 1); PY('monitor', 11.65, 0.75, -6.85, 3); PY('monitor', 11.65, 0.75, -6.5, 3); PY('monitor', 11.65, 0.75, -6.15, 3);
  P('server_rack', 10.9, -3.55, 2); P('server_rack', 11.58, -3.55, 2); P('file_cabinet', 5.3, -5.5, 1); P('file_cabinet', 5.3, -6.1, 1);
  PY('whiteboard', 8.8, 1.0, -3.09, 2, { w: 1.6 }); PY('tv', 5.1, 1.4, -6.8, 1, { w: 1.2, h: 0.7 }); P('printer', 5.4, -7.5, 1); P('safe', 11.6, -4.6, 3);
  grid(5.6, -7.5, 11.4, -3.5, 3, 2, { color: COOL, intensity: 2.6 });

  b.enter('UPPER HALL');
  P('dresser', -1.0, 2.7, 2, { w: 1.3 }); PY('m_vase', -1.0, 0.85, 2.7, 0); PY('painting', -1.0, 1.6, 2.91, 2, { seed: 18, w: 1.2 });
  P('plant', -4.55, 0.3, 0); P('m_pouf', 4.3, 2.4, 0); P('rug', -2.5, 0.5, 0, { w: 3.6, d: 1.6, mat: 'carpet_beige' }); PY('painting', -4.92, 1.6, 1.3, 1, { seed: 19 });
  grid(-4.6, -1.4, 4.6, 2.6, 3, 2, { intensity: 2.4 }); L(-3.5, -2.4, { intensity: 2 }); L(4.1, -2.3, { intensity: 2 });

  b.enter('REC ROOM');
  P('pool_table', 8.4, -1.75, 0); P('bar_counter', 9.3, 2.62, 2, { w: 2.0 }); P('bar_stool', 8.8, 1.95, 0); P('bar_stool', 9.8, 1.95, 0);
  P('m_pouf', 5.6, 2.4, 0); P('armchair', 5.55, -2.3, 1, { fabric: 'fabric_mustard' }); PY('wall_clock', 5.09, 1.9, 0.3, 1); PY('painting', 11.92, 1.6, -2.75, 3, { seed: 20, w: 0.6 });
  pend(7.8, -1.75, 0.95); pend(9.0, -1.75, 0.95); L(6.2, 1.8, { intensity: 2.2 }); L(9.3, 2.0, { intensity: 2.2 }); L(11.2, -2.3, { intensity: 2 });

  b.enter('BEDROOM 3');
  P('bed_double', 6.15, 6.0, 1, { fabric: 'fabric_green' }); P('nightstand', 5.35, 4.8, 1); P('nightstand', 5.35, 7.2, 1); PY('table_lamp', 5.35, 0.55, 4.8, 0);
  P('wardrobe', 10.5, 3.37, 0); P('desk', 11.57, 6.5, 3, { wood: 'wood_oak' }); P('office_chair', 10.85, 6.5, 1); P('rug', 8.3, 5.9, 0, { w: 1.8, d: 2.4, mat: 'carpet_beige' });
  PY('painting', 5.09, 1.7, 6.0, 1, { seed: 21, w: 1.3 }); P('plant', 11.5, 7.5, 0);
  grid(5.6, 3.6, 11.4, 7.6, 2, 2, { intensity: 2.4 });

  b.enter('GUEST BEDROOM');
  P('bed_double', 3.85, 6.0, 3, { fabric: 'fabric_grey' }); P('nightstand', 4.65, 4.8, 3); P('nightstand', 4.65, 7.2, 3); PY('table_lamp', 4.65, 0.55, 7.2, 0);
  P('dresser', -1.67, 5.0, 1); P('armchair', -1.3, 7.2, 1, { fabric: 'fabric_beige' }); P('rug', 1.4, 6.0, 0, { w: 2.0, d: 2.6, mat: 'carpet_grey' }); PY('painting', -1.92, 1.6, 5.0, 1, { seed: 22 });
  grid(-1.5, 3.6, 4.5, 7.6, 2, 2, { intensity: 2.4 });

  b.enter('BATHROOM');
  P('vanity', -4.67, 5.0, 1, { w: 1.2 }); PY('mirror', -4.92, 1.15, 5.0, 1, { w: 0.9, h: 0.9 }); P('toilet', -4.6, 7.0, 1); P('bathtub', -2.47, 6.0, 0); P('shower', -2.52, 3.55, 0);
  PY('towel_rack', -3.6, 1.2, 7.91, 2); L(-3.6, 4.4, { color: NEUT, intensity: 2.4 }); L(-3.6, 6.6, { color: NEUT, intensity: 2.4 });

  b.enter('WEST TERRACE');
  P('lounger', -10.8, -6.6, 1); P('lounger', -10.8, -5.6, 1); P('patio_table', -7.2, -5.2, 0); P('patio_chair', -7.2, -6.0, 0); P('patio_chair', -7.2, -4.4, 2); P('patio_chair', -8.0, -5.2, 1); P('patio_chair', -6.4, -5.2, 3);
  P('umbrella', -7.2, -5.2, 0); P('planter', -5.5, -7.5, 1, { w: 1.0 }); P('planter', -11.4, -3.6, 0, { w: 1.0 }); P('bush', -5.6, -3.4, 0, { w: 0.7, d: 0.7, h: 0.8 });
  b.light(-5.2, Y2 + 2.3, -5.5, { intensity: 2.4, range: 7, color: WARM, fixture: 'wall', dir: [-1, 0, 0] });

  b.outside();
  P('lounger', 3.0, 9.05, 3); P('planter', 10.2, 9.5, 0, { w: 1.4, d: 0.4 }); P('patio_chair', -3.6, 9.0, 1); P('patio_table', -2.6, 9.0, 0, { w: 0.7, d: 0.7 });
  b.light(1.5, Y2 + 2.4, 8.4, { intensity: 2.0, range: 6, color: WARM, fixture: 'wall', dir: [0, 0, 1] }); b.light(8.5, Y2 + 2.4, 8.4, { intensity: 2.0, range: 6, color: WARM, fixture: 'wall', dir: [0, 0, 1] });

  // ============================================================ ROOF
  Y = YR;
  b.enter('ROOF');
  P('ac_unit', 2.5, -6.2, 0); P('ac_unit', 3.8, -6.2, 0); P('ac_unit', -9.5, 5.5, 1);
  for (const z of [3.2, 4.7, 6.2]) for (const x of [5.5, 7.5, 9.5]) P('solar_panel', x, z, 0);
  P('chimney', 5.5, 1.9, 0); P('satellite_dish', 10.8, -6.8, 0); P('vent_pipe', -2, 5.5, 0); P('vent_pipe', -7.5, 2.2, 0); P('vent_pipe', 1.2, -3.2, 0);
  P('skylight', 2.2, -5.0, 0, { w: 1.2, d: 1.2 }); P('skylight', -8.5, 6.2, 0, { w: 1.2, d: 1.2 }); P('crate', 0.5, 6.8, 0); P('pallet', -3.5, 6.5, 1);
  P('duct', 7.0, -5.2, 0, { w: 4.5, h: 0.45 });

  // ============================================================ EXTERIOR
  Y = 0;
  b.outside();
  // front: hedges, trees, lights, second car, mailbox
  for (const x of [-24, -20.5, -17, 0, 3.5, 7, 10.5, 14, 17.5, 21, 24.3]) P('hedge', x, -21.9, 0, { w: 3.4 });
  for (const [x, z] of [[-20, -16], [8, -17], [19, -18], [22, -6], [-21, 3], [-22, 15], [-15, 19.5], [13, 19], [21, 12], [20.5, 3.5]]) P('tree', x, z, 0, { seed: Math.round(x * 7 + z * 3) });
  for (const [x, z] of [[-4.2, -9.4], [-1.2, -9.4], [3, -9.2], [7, -9.2], [11, -9.2], [-14.5, 9.5], [16, -9], [15.8, 5.5], [-13.5, 15], [9, 12.6], [-9, 12.6]]) P('bush', x, z, 0, { seed: Math.round(x * 5 + z) });
  P('planter', -4.4, -8.9, 0, { w: 1.0 }); P('planter', -1.0, -8.9, 0, { w: 1.0 });
  P('m_car', -9.6, -15.5, 2); P('mailbox', -4.0, -21.6, 0); P('trash_bin', -14.6, -7.4, 1); P('trash_bin', -14.6, -6.6, 1);
  P('lamp_post', -4.2, -14.5, 0); P('lamp_post', -12.3, -20, 0); P('lamp_post', 14.5, -12, 0); P('lamp_post', -15, 12, 0); P('lamp_post', 9.5, 19.5, 0);
  P('ac_unit', 13.2, 3.5, 3); P('ac_unit', 13.2, 4.6, 3); P('crate', 16.5, -2.5, 0); P('pallet', 17.2, 0.4, 0); P('barrier', 19, -8, 1); P('barrier', -18.5, -9.5, 0);
  P('fence', -17, 8.24, 0, { w: 9.2 }); P('fence', 19.5, 8.24, 0, { w: 14 });
  // back patio + pool
  P('patio_table', -8.5, 10.2, 0, { w: 1.6, d: 1.0 }); for (const [x, z, r] of [[-9.1, 9.4, 0], [-7.9, 9.4, 0], [-9.1, 11, 2], [-7.9, 11, 2]]) P('patio_chair', x, z, r);
  P('bbq', -11.4, 9.0, 1); P('umbrella', -8.5, 10.2, 0);
  for (const x of [-1.5, 0.3, 3.2, 5.0]) P('lounger', x, 19.3, 2);
  P('lounger', 7.4, 14.5, 3); P('lounger', 7.4, 16.2, 3); P('umbrella', 1.8, 19.6, 0); P('planter', -3.6, 12.4, 0, { w: 0.8 }); P('planter', 7.1, 12.4, 0, { w: 0.8 });
  P('m_sofa_velvet', 9.8, 10.2, 2, { nc: false }); P('coffee_table', 9.8, 9.0, 0, { w: 1.0 });
  for (const x of [-22, -18.5, -15]) P('hedge', x, 21.9, 0, { w: 3.4 }); for (const x of [16, 19.5, 23]) P('hedge', x, 21.9, 0, { w: 3.4 });
  // exterior lights
  const flood = (x, y, z, dir, i = 3) => b.light(x, y, z, { intensity: i, range: 11, color: NEUT, fixture: 'flood', dir });
  flood(-8.5, 2.75, -8.3, [0, -0.4, -1]); flood(-2.75, 2.75, -8.3, [0, -0.4, -1], 2.4); flood(8.5, 2.75, -8.3, [0, -0.4, -1], 2.2);
  flood(-6.5, 2.75, 8.3, [0, -0.4, 1]); flood(3.5, 2.75, 8.3, [0, -0.4, 1]); flood(12.3, 2.75, 0, [1, -0.4, 0], 2.4); flood(-12.3, 2.75, 5.5, [-1, -0.4, 0], 2.4);
  for (const [x, z] of [[-4.2, -14.5], [-12.3, -20], [14.5, -12], [-15, 12], [9.5, 19.5]]) b.light(x, 3.0, z, { intensity: 3.2, range: 10, color: WARM, fixture: 'none' });

  // ============================================================ CAMERAS (defender network)
  // yaw 0 looks toward -Z (north), +PI/2 toward -X (west), PI toward +Z (south), -PI/2 toward +X (east)
  b.camera(-4.7, Y1 + 2.6, -3.3, -2.4, -0.45, 'FOYER');
  b.camera(4.7, Y1 + 2.6, 2.7, 0.9, -0.45, 'MAIN HALL');
  b.camera(11.6, YB + 2.6, 1.7, 1.15, -0.4, 'BASEMENT HALL');
  b.camera(4.7, Y2 + 2.6, 2.7, 0.9, -0.45, 'UPPER HALL');
  b.camera(-8.5, 2.9, -8.5, 0.0, -0.5, 'DRIVEWAY');
  b.camera(2.0, 2.9, 8.5, Math.PI, -0.5, 'POOL TERRACE');
  b.camera(-5.3, YR + 0.6, -7.9, 0.9, -0.35, 'WEST TERRACE');

  // ============================================================ SPAWNS
  const ring = (team, cx, cz, yaw, g, y = 0) => { for (const [dx, dz] of [[0, 0], [-1.4, 0.6], [1.4, 0.6], [-2.6, 1.4], [2.6, 1.4]]) { const c = Math.cos(yaw), s = Math.sin(yaw); b.spawn(team, cx + dx * c + dz * s, y, cz - dx * s + dz * c, yaw, g); } };
  ring(0, -8, -19.5, Math.PI, 0);         // north: street / driveway
  ring(0, 2, 20.5, 0, 1);                 // south: garden
  ring(0, 22.5, 0, Math.PI / 2, 2);       // east yard
  ring(0, -22, 4, -Math.PI / 2, 3);       // west yard
  m_groups(b);
  // defender spawns: inside the house (generic) - site specific ones are on the sites
  for (const [x, z] of [[-2, 0.8], [0, 0.8], [2, 0.5], [-3.5, 1.6], [1, 1.8]]) b.spawn(1, x, Y1, z, 0, 0);

  // ============================================================ OBJECTIVE SITES
  const rooms = Object.fromEntries(b.map.rooms.map(r => [r.name, r]));
  b.site('SERVER ROOM', rooms['SERVER ROOM'], -0.5, YB, -5.0, {
    spawn: [[-2.5, -3.2], [-1.5, -5.8], [0.8, -3.4], [-3.6, -6.2], [0.9, -6.0]],
    hold: [[1.4, -6.6, 2.4], [-4.4, -2.7, -0.8], [0.9, -2.8, 0.3], [-1.0, -6.3, 3.1], [-6.5, 0.9, -1.2], [3.5, -0.2, 1.6]],
  });
  b.site('OFFICE', rooms['OFFICE'], 2.0, Y1, -4.3, {
    spawn: [[1.0, -6.6], [3.2, -5.2], [0.4, -4.4], [3.0, -7.2], [1.8, -3.5]],
    hold: [[0.2, -7.3, 2.3], [3.2, -3.5, 0.3], [4.3, -5.0, 1.2], [-2.5, -4.5, 3.1], [6.3, -6.5, 1.2], [1.5, -0.8, 0.2]],
  });
  b.site('MASTER BEDROOM', rooms['MASTER BEDROOM'], -11.2, Y2, 7.35, {
    spawn: [[-7.5, 3.4], [-9.0, 6.8], [-6.2, 6.0], [-8.2, 4.8], [-10.2, 3.0]],
    hold: [[-5.6, 7.4, 1.3], [-9.2, 2.6, 2.6], [-11.4, 2.6, 2.4], [-6.5, 0.8, 3.1], [-10.2, 0.9, 3.0], [-3.8, 1.6, 1.6]],
  });
  b.site('SECURITY OFFICE', rooms['SECURITY OFFICE'], 8.8, Y2, -4.3, {
    spawn: [[6.5, -4.0], [10.0, -5.2], [7.8, -6.8], [9.6, -7.0], [6.2, -6.4]],
    hold: [[11.3, -7.5, 1.0], [5.6, -7.4, -0.8], [10.2, -3.6, 0.6], [3.8, -4.2, -1.5], [8.6, -1.2, 0.1], [6.2, 1.9, 0.4]],
  });
}

function m_groups(b) { b.map.attackerGroups = ['NORTH DRIVEWAY', 'SOUTH GARDEN', 'EAST YARD', 'WEST YARD']; }
