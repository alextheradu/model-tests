// Registry of the playable maps. Pure simulation data (no rendering imports), so the
// browser, the multiplayer server and the headless tools all share it.
import { buildVilla } from './villa.js';

export const MAPS = {
  villa: { id: 'villa', name: 'HIGHPOINT RESIDENCE', blurb: 'Modern three-story home on a walled lot', build: buildVilla },
};
export const MAP_IDS = Object.keys(MAPS);
export const mapId = (id) => (MAPS[id] ? id : 'villa');
