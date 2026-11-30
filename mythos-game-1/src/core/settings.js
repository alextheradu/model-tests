// Persistent user settings (graphics, audio, controls).

import { QUALITY_PRESETS } from './config.js';

const KEY = 'echo-protocol/settings/v1';
const DEFAULTS = {
  preset: 'high', scale: 1.0, shadows: 2, bloom: true, ao: false, aa: true, particles: 1.0, volumetrics: true,
  adaptive: true, fov: 78, sensitivity: 1.0, invertY: false, volMaster: 0.8, volSfx: 0.9, volMusic: 0.6, headBob: true, showFps: false,
};

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS }; this.listeners = [];
    try { const raw = localStorage.getItem(KEY); if (raw) Object.assign(this.data, JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  }
  quality() { const d = this.data; return { scale: d.scale, shadows: d.shadows, bloom: d.bloom, ao: d.ao, aa: d.aa, particles: d.particles, volumetrics: d.volumetrics }; }
  applyPreset(name) { Object.assign(this.data, QUALITY_PRESETS[name], { preset: name }); this.save(true); }
  set(key, value, graphics = false) { this.data[key] = value; if (graphics && key !== 'preset') this.data.preset = 'custom'; this.save(graphics); }
  save(graphics = false) {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    for (const l of this.listeners) l(graphics);
  }
  onChange(fn) { this.listeners.push(fn); }
}
