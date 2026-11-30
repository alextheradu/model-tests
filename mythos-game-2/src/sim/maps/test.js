import { MapBuilder } from '../mapbuilder.js';
export function buildTestMap(world) {
  const b = new MapBuilder(world, 'test');
  const m = b.map;
  m.bounds = { x0: -20, z0: -20, x1: 20, z1: 20 };
  m.env = { hdr: 'blouberg_sunrise_2_1k', sunDir: { x: -0.55, y: 0.6, z: 0.45 }, sunIntensity: 3.4, sunBake: 3.4 };
  b.box(-30, -0.5, -30, 30, 0, 30, 'grass', { sim: 'grass' });
  b.room('LIVING', -5, -4, 5, 4, 0, 3);
  b.slab(-5, -4, 5, 4, 0.02, 0.1, 'wood_floor', 'concrete');
  b.slab(-5.2, -4.2, 5.2, 4.2, 3.2, 0.2, 'roof', 'ceiling');
  b.wall(2, -4, -5, 5, 0, 3, { matA: 'paint_warm', matB: 'stucco', ext: -1, thick: 0.3, openings: [{ at: -2.5, w: 2, sill: 0.9, head: 2.3, type: 'window' }, { at: 2.5, w: 1, type: 'doorway' }] });
  b.wall(2, 4, -5, 5, 0, 3, { matA: 'stucco', matB: 'paint_warm', ext: 1, thick: 0.3, openings: [{ at: 0, w: 3, sill: 0.5, head: 2.5, type: 'window' }] });
  b.wall(0, -5, -4, 4, 0, 3, { matA: 'paint_warm', matB: 'stucco', ext: -1, thick: 0.3 });
  b.wall(0, 5, -4, 4, 0, 3, { matA: 'stucco', matB: 'paint_warm', ext: 1, thick: 0.3 });
  b.wall(0, 0, -4, 4, 0, 3, { soft: true, matA: 'paint_blue', matB: 'paint_white', openings: [{ at: 2.5, w: 1, type: 'door' }] });
  b.prop('table', -2.5, 0.02, 0, 0); b.prop('crate', 3, 0.02, -2, 0); b.prop('crate', 3.6, 0.02, 2.6, 0);
  b.light(-2.5, 2.96, 0, { intensity: 3, range: 6 }); b.light(2.5, 2.96, 0, { intensity: 3, range: 6, color: 0xdfeaff, fixture: 'panel' });
  b.outside();
  b.spawn(0, -2.5, 0.02, 2, 0); b.spawn(1, 2.5, 0.02, 2, 0);
  return m;
}
