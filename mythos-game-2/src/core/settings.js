// Persistent settings, loadouts and statistics (localStorage, no account needed).
import { PRESETS } from '../view/engine.js';
import { OPERATORS } from '../sim/operators.js';
import { sanitizeAtt, WEAPONS } from '../sim/weapons.js';

const KEY = 'breachline.v1';

export const DEFAULT_BINDS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  sprint: ['ShiftLeft'], walk: ['AltLeft'], crouch: ['KeyC', 'ControlLeft'], prone: ['KeyZ'], jump: ['Space'],
  leanLeft: ['KeyQ'], leanRight: ['KeyE'],
  fire: ['Mouse0'], ads: ['Mouse2'], reload: ['KeyR'], melee: ['KeyV'], use: ['KeyF'],
  gadget: ['KeyG'], ability: ['Mouse1', 'KeyX'], fireMode: ['KeyB'], tool: ['Digit5'], ping: ['KeyT'],
  primary: ['Digit1'], secondary: ['Digit2'], nextWeapon: ['WheelDown'], prevWeapon: ['WheelUp'],
  scoreboard: ['Tab'], pause: ['Escape'], perf: ['F3'], spectateNext: ['Mouse0'], trainingMenu: ['KeyN'],
};

export const BIND_LABELS = {
  forward: 'Move forward', back: 'Move back', left: 'Strafe left', right: 'Strafe right', sprint: 'Sprint', walk: 'Walk (quiet)',
  crouch: 'Crouch', prone: 'Prone', jump: 'Vault / jump', leanLeft: 'Lean left', leanRight: 'Lean right', fire: 'Fire', ads: 'Aim down sights',
  reload: 'Reload', melee: 'Melee', use: 'Interact / hold to use', gadget: 'Secondary gadget', ability: 'Operator ability', fireMode: 'Fire mode',
  tool: 'Drone / cameras', ping: 'Ping', primary: 'Primary weapon', secondary: 'Sidearm', nextWeapon: 'Next weapon', prevWeapon: 'Previous weapon',
  scoreboard: 'Scoreboard', pause: 'Pause menu', perf: 'Performance overlay', trainingMenu: 'Training panel',
};

function defaults() {
  return {
    graphics: { preset: 'medium', ...PRESETS.medium, fov: 80, targetFps: 60, bob: true, vsyncNote: true },
    audio: { master: 0.8, music: 0.55, sfx: 0.9, ui: 0.7 },
    controls: { sens: 1.0, adsSens: 0.75, invertY: false, toggleCrouch: true, toggleLean: false, toggleAds: false, holdSprint: true },
    crosshair: { style: 'cross', color: '#e8f4ff', size: 6, gap: 4, thickness: 2, dot: true, dynamic: true, opacity: 0.9, outline: true },
    binds: JSON.parse(JSON.stringify(DEFAULT_BINDS)),
    perfOverlay: false,
    playerName: 'OPERATOR',
    prefs: { attacker: 'cinder', defender: 'bulwark', difficulty: 'normal' },
    loadouts: {},
    match: { rounds: 3, roundTime: 180, prepTime: 30, map: 'villa' },
    quick: { map: 'villa', enemies: 5, teammates: 4, difficulty: 'normal', operator: 'cinder', weapon: 'ar_sentinel', respawn: true, roundTime: 240, role: 0 },
    training: { infiniteAmmo: true, infiniteHealth: false, noReload: false, enemyMove: true, targetDist: 15, targetSpeed: 1.5, bots: 3, botDifficulty: 'normal' },
    stats: { matches: 0, wins: 0, losses: 0, draws: 0, rounds: 0, roundsWon: 0, kills: 0, deaths: 0, headshots: 0, shots: 0, hits: 0, playtime: 0, weaponKills: {}, weaponShots: {}, training: {}, bestBenchmark: null },
    mp: { server: '', transport: 'auto' },
  };
}

function merge(base, over) {
  for (const k in over) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], over[k]);
    else base[k] = over[k];
  }
  return base;
}

export class Settings {
  constructor() {
    this.data = defaults();
    try { const raw = localStorage.getItem(KEY); if (raw) merge(this.data, JSON.parse(raw)); } catch (e) { /* private mode */ }
    // make sure every action still has a binding entry after updates
    for (const k in DEFAULT_BINDS) if (!this.data.binds[k]) this.data.binds[k] = DEFAULT_BINDS[k].slice();
    this._t = 0; this.listeners = [];
  }
  get g() { return this.data.graphics; }
  save() { clearTimeout(this._t); this._t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ } }, 250); }
  saveNow() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ } }
  onChange(fn) { this.listeners.push(fn); }
  changed(what) { this.save(); for (const f of this.listeners) f(what); }
  applyPreset(name) { const fov = this.g.fov, tf = this.g.targetFps, bob = this.g.bob; this.data.graphics = { preset: name, ...PRESETS[name], fov, targetFps: tf, bob }; this.changed('graphics'); }
  resetBinds() { this.data.binds = JSON.parse(JSON.stringify(DEFAULT_BINDS)); this.changed('binds'); }
  resetStats() { this.data.stats = defaults().stats; this.changed('stats'); }

  // loadout for an operator, always valid for that operator
  loadout(opId) {
    const op = OPERATORS[opId]; let l = this.data.loadouts[opId];
    if (!l) l = this.data.loadouts[opId] = { primary: op.primaries[0], secondary: op.secondaries[0], att: {} };
    if (!op.primaries.includes(l.primary)) l.primary = op.primaries[0];
    if (!op.secondaries.includes(l.secondary)) l.secondary = op.secondaries[0];
    return { primary: l.primary, secondary: l.secondary, attP: this.att(l.primary), attS: this.att(l.secondary) };
  }
  // attachments are stored per weapon so they follow the gun between operators
  att(wid) { const a = this.data.loadouts._att || (this.data.loadouts._att = {}); return sanitizeAtt(wid, a[wid]); }
  setAtt(wid, type, val) { const a = this.data.loadouts._att || (this.data.loadouts._att = {}); a[wid] = { ...this.att(wid), [type]: val }; this.changed('loadout'); }
  setWeapon(opId, slot, wid) { this.loadout(opId); this.data.loadouts[opId][slot === 0 ? 'primary' : 'secondary'] = wid; this.changed('loadout'); }

  addStat(k, n = 1) { this.data.stats[k] = (this.data.stats[k] || 0) + n; this.save(); }
  weaponStat(kind, wid, n = 1) { if (!WEAPONS[wid]) return; const m = this.data.stats[kind]; m[wid] = (m[wid] || 0) + n; this.save(); }
  // training record: keeps the best score per mode key. Returns true on a new personal best.
  record(mode, score, extra) {
    const t = this.data.stats.training; const prev = t[mode];
    const best = !prev || score > prev.score;
    t[mode] = { score: best ? score : prev.score, last: score, plays: (prev ? prev.plays : 0) + 1, extra: best ? extra : prev.extra, date: best ? Date.now() : prev.date };
    this.save();
    return best;
  }
}
