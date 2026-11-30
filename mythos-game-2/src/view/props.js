// Visual builders for props. Keys match src/sim/props.js.
// buildProp(sh, kind, w, h, d, opts, ctx): `sh` is a Shape whose local frame has
// its origin at the footprint centre on the floor, +Y up, front facing +Z.
// Builders are grouped by theme in ./props/*.js; glTF-backed props are listed
// in PROP_MODELS and placed by MapView._model.
import { living } from './props/living.js';
import { kitchen } from './props/kitchen.js';
import { rooms } from './props/rooms.js';
import { utility } from './props/utility.js';
import { exterior } from './props/exterior.js';
import { training } from './props/training.js';

// kind -> { model, scale, ox, oy, oz (metres, applied after scale), ry }
// so the model's footprint centre sits on the origin with its front toward +Z.
export const PROP_MODELS = {
  m_sofa_velvet: { model: 'sofa_velvet', scale: 1, ox: 0.02, oz: 0.117, ry: 0 },
  m_sofa_leather: { model: 'sofa_leather', scale: 0.85, ry: 0 },
  m_chair_sheen: { model: 'chair_sheen', scale: 1.1, oz: -0.01, ry: 0 },
  m_chair_damask: { model: 'chair_damask', scale: 1.1, oz: -0.01, ry: 0 },
  m_pouf: { model: 'pouf', scale: 1.4 },
  m_plant: { model: 'plant', scale: 1.0, ox: 0.0, oz: 0.0 },
  m_vase: { model: 'vase', scale: 1.8 },
  m_candle: { model: 'candle', scale: 1 },
  m_lantern: { model: 'lantern', scale: 0.1 },
  m_boombox: { model: 'boombox', scale: 22, oy: 0.22 },
  m_bottle: { model: 'bottle', scale: 1, oy: 0.13 },
  m_cone: { model: 'cone', scale: 1.15, ox: -0.345 },
  m_car: { model: 'car', scale: 0.9, oz: -0.215 },
  m_fridge: { model: 'fridge', scale: 1, ox: 0.033, oz: -0.012 },
};

// model name -> file in public/assets/models (pass to Assets.loadCore)
export const PROP_MODEL_FILES = {
  sofa_velvet: 'sofa_velvet.glb', sofa_leather: 'sofa_leather.glb', chair_sheen: 'chair_sheen.glb', chair_damask: 'chair_damask.glb',
  pouf: 'pouf.glb', plant: 'plant.glb', vase: 'vase.glb', candle: 'candle.glb', lantern: 'lantern.glb', boombox: 'boombox.glb',
  bottle: 'bottle.glb', cone: 'cone.glb', car: 'car.glb', fridge: 'fridge.glb',
};

const BUILDERS = { ...living, ...kitchen, ...rooms, ...utility, ...exterior, ...training };
// legacy alias used by the early test map
BUILDERS.table = (sh, w, h, d, o) => kitchen.dining_table(sh, w, h, d, { decor: false, ...o });

export function buildProp(sh, kind, w, h, d, o, ctx) {
  const fn = BUILDERS[kind];
  if (fn) fn(sh, w, h, d, o || {}, ctx);
  else sh.rbox('plastic_grey', 0, h / 2, 0, w, h, d, 0.02);
}
export { BUILDERS };
