// Application shell: boot, main loop, screen flow and glue between the menus,
// the game session, settings, audio and (optionally) the multiplayer client.
import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import { Engine } from './view/engine.js';
import { Assets } from './view/assets.js';
import { Materials } from './view/materials.js';
import { setTextureQuality } from './view/textures.js';
import { PROP_MODEL_FILES } from './view/props.js';
import { CharacterView } from './view/character.js';
import { buildWeaponModel } from './view/weaponmodels.js';
import { Settings } from './core/settings.js';
import { Input } from './core/input.js';
import { AudioEngine } from './core/audio.js';
import { PerfOverlay, Benchmark } from './core/perf.js';
import { HUD } from './ui/hud.js';
import { UI } from './ui/menu.js';
import { Game, MAPS } from './game/game.js';
import { mapId } from './sim/maps/index.js';
import { NetClient } from './net/client.js';

const Q = new URLSearchParams(location.search);

class App {
  constructor() {
    this.settings = new Settings();
    this.canvas = document.getElementById('game');
    this.uiRoot = document.getElementById('ui');
    this.engine = new Engine(this.canvas);
    this.input = new Input(this.canvas, this.settings);
    this.audio = new AudioEngine();
    this.hud = new HUD(this.uiRoot, this.settings, this.input);
    this.perf = new PerfOverlay(this.uiRoot);
    this.ui = new UI(this.uiRoot, this);
    this.assets = new Assets();
    this.game = null; this.state = 'boot'; this.lastCfg = null; this.bakeCache = {}; this.show = null; this.playT = 0;
    this.net = new NetClient(this);
    if (Q.get('synthetic')) this.input.synthetic = true;
    if (Q.get('q')) this.settings.applyPreset(Q.get('q'));
    if (Q.get('rs')) this.settings.g.renderScale = +Q.get('rs');
    if (Q.get('dyn') === '0') this.settings.g.dynRes = false;
    this.applyGraphics(); this.applyAudio();
    // the whole interface scales with the window so it stays usable on small screens
    const fit = () => { const sc = Math.max(0.55, Math.min(1.35, Math.min(window.innerHeight / 800, window.innerWidth / 1280))); document.documentElement.style.setProperty('--ui', sc.toFixed(3)); this.engine.uiScale = sc; };
    fit(); window.addEventListener('resize', fit);
    this.perf.setVisible(this.settings.data.perfOverlay);
    this.settings.onChange((w) => { if (w === 'graphics') this.applyGraphics(); else if (w === 'audio') this.applyAudio(); else if (w === 'perf') this.perf.setVisible(this.settings.data.perfOverlay); });
    this.input.onLockChange = (locked, error) => this.onLock(locked, error);
    this.canvas.addEventListener('mousedown', () => { if (this.state === 'game' && this.ui.screen === 'none' && !this.input.locked) this.input.lock(); });
    window.addEventListener('keydown', (e) => { if (e.code === 'F3') { this.settings.data.perfOverlay = !this.settings.data.perfOverlay; this.settings.changed('perf'); } });
    const first = () => { this.audio.init().then(() => { this.applyAudio(); if (this.state === 'menu') this.audio.music('menu'); }); window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); };
    window.addEventListener('pointerdown', first); window.addEventListener('keydown', first);
    window.addEventListener('beforeunload', () => this.settings.saveNow());
  }

  applyGraphics() { const g = this.settings.g; this.engine.setQuality(g); this.engine.targetFps = g.targetFps || 60; }
  applyAudio() { this.audio.setVolumes(this.settings.data.audio); }

  async boot() {
    this.ui.show('loading', { title: 'TACTICAL BREACH OPERATIONS' });
    this.assets.onProgress = (p) => this.ui.setLoading(p * 0.15, 'LOADING ASSETS');
    await this.assets.loadCore(PROP_MODEL_FILES);
    this.materials = new Materials(this.assets);
    setTextureQuality(this.settings.g.texture >= 1 ? 1 : 0.5);
    this.ui.setLoading(0.16, 'GENERATING MATERIALS');
    await new Promise(r => setTimeout(r, 30));
    this.materials.initArrays(this.settings.g.texture >= 1 ? 1 : 0.5);
    requestAnimationFrame((t) => this.loop(t));
    const auto = Q.get('auto');
    if (Q.get('join')) { await this.toMenu(true); if (Q.get('server')) this.settings.data.mp.server = Q.get('server'); this.ui.mpCode = Q.get('join').toUpperCase(); this.mpAction('join', null, this.ui.mpCode); }
    else if (auto) await this.launch(auto);
    else await this.toMenu(true);
    window.__ready = true;
  }

  // ------------------------------------------------------------ flow
  async loadGame(cfg, title) {
    this.state = 'loading';
    this.hud.setVisible(false); this.hud.reset();
    this.clearShowcase();
    if (this.game) { this.game.dispose(); this.game = null; }
    this.ui.show('loading', { title });
    await new Promise(r => setTimeout(r, 40));
    const g = new Game(this);
    g.bakeCache = this.bakeCache;
    await g.load(cfg, (p, label) => this.ui.setLoading(0.2 + p * 0.8, label));
    this.game = g; this.lastCfg = cfg;
    return g;
  }

  async toMenu(first) {
    if (this.net.connected && this.net.inMatch) this.net.leave();
    this.input.unlock();
    this.audio.music('menu');
    await this.loadGame({ mode: 'menu', map: 'villa' }, 'TACTICAL BREACH OPERATIONS');
    this.state = 'menu';
    this.ui.show('main');
    void first;
  }

  // Menu entry points.
  async launch(kind) {
    const d = this.settings.data;
    let cfg;
    const qm = Q.get('map'); // ?map= picks the map for the auto modes (screenshots, tests)
    if (kind === 'match') cfg = { mode: 'match', map: mapId(qm || d.match.map), difficulty: d.prefs.difficulty, rounds: d.match.rounds, roundTime: d.match.roundTime, prepTime: d.match.prepTime };
    else if (kind === 'quick') cfg = { mode: 'quick', map: d.quick.map === 'range' && !qm ? 'range' : mapId(qm || d.quick.map), difficulty: d.quick.difficulty, enemies: d.quick.enemies, teammates: d.quick.teammates, operator: d.quick.operator, weapon: d.quick.weapon, respawn: d.quick.respawn, roundTime: d.quick.roundTime, role: 0 };
    else if (kind === 'range') cfg = { mode: 'range', map: 'range' };
    else if (kind === 'roam' || kind === 'clear' || kind === 'hunt') cfg = { mode: 'range', map: mapId(qm), scenario: kind };
    else if (kind === 'bench') return this.runBenchmark();
    else return this.toMenu();
    if (cfg.mode === 'quick' && cfg.map === 'range') { cfg = { mode: 'range', map: 'range', arena: true, operator: d.quick.operator }; }
    return this.startGame(cfg);
  }

  async startGame(cfg) {
    this.audio.music(null);
    const g = await this.loadGame(cfg, (MAPS[cfg.map] || MAPS.villa).name);
    g.onEnd = (res) => this.onMatchEnd(res);
    this.state = 'game';
    this.hud.setVisible(true);
    if (cfg.mode === 'range' && cfg.arena && g.training) { g.training.deployBots(); const mk = g.sim.map.markers; g.sim.placeSoldier(g.local, { x: mk.arenaEntry[0], y: 0, z: mk.arenaEntry[1], yaw: Math.PI }); g.controller.attach(g.local); }
    if (cfg.mode === 'match' && g.match.phase === 'pick') this.ui.show('pick');
    else if (cfg.mode === 'bench') this.ui.show('bench', { left: '' });
    else { this.ui.show('click', { first: true }); if (this.input.synthetic) this.resume(); }
    if (cfg.mode !== 'range') this.audio.music('action');
  }

  async startNetGame(net) {
    this.audio.music(null);
    const map = mapId(net.mapId);
    const g = await this.loadGame({ mode: 'mp', map, net }, MAPS[map].name + ' // ONLINE');
    g.onEnd = (res) => this.onMatchEnd(res);
    this.state = 'game'; this.hud.setVisible(true);
    this.ui.show('click', { first: true }); if (this.input.synthetic) this.resume();
    this.audio.music('action');
    return g;
  }

  restart() { if (this.lastCfg && this.lastCfg.mode !== 'mp') { this.input.unlock(); this.startGame(this.lastCfg); } }

  resume() {
    if (this.state !== 'game' || !this.game) return;
    if (this.game.match && this.game.match.phase === 'pick' && (this.lastCfg.mode === 'match' || this.lastCfg.mode === 'mp') && !this.game.match.playerReady && this.game.local) { this.ui.show('pick'); return; }
    if (this.input.synthetic) { this.ui.show('none'); this.game.setPaused(false); }
    this._wantLock = performance.now();
    this.input.lock();
  }

  backFromOverlay() {
    const s = this.ui.screen;
    if (s === 'training' || s === 'gloadout' || s === 'gsettings') { if (this._directOverlay) { this._directOverlay = false; this.resume(); } else this.ui.show('pause'); }
    else if (s === 'lobby') this.mpAction('leave');
    else this.ui.show('main');
  }

  onLock(locked, error) {
    if (this.state !== 'game' || !this.game) return;
    if (error) {
      // browsers refuse a new pointer lock for about a second after Esc: ask for another click
      if (this.ui.screen === 'none' || this.ui.screen === 'pause' || this.ui.screen === 'click') { this.ui.show('click', {}); this.ui.toast('CLICK AGAIN TO CAPTURE THE MOUSE', 1800); }
      return;
    }
    if (!locked) {
      if (this.ui.screen === 'none') { this.ui.show('pause'); if (!this.game.net) this.game.setPaused(true); this.audio.ui('back'); }
    } else { this.ui.show('none'); this.game.setPaused(false); }
  }

  // round start operator pick (match mode)
  onPick() { if (this.state !== 'game') return; this.input.unlock(); this.ui.show('pick'); }
  pickReady() { const g = this.game; g.applyPrefs(); g.match.ready(); this.ui.show('click', {}); this.resume(); }
  afterPick() { if (this.state === 'game' && this.ui.screen === 'pick') { this.ui.show('click', {}); if (this.input.synthetic) this.resume(); } }
  onRoundStart(g) {
    // attackers begin the preparation phase in their drone
    const p = g.local; if (!p || !g.match) return;
    if (g.match.phase === 'prep' && p.team === 0) this._autoDrone = 0.4;
  }

  onMatchEnd(res) {
    if (this.bench) return;
    setTimeout(() => { if (this.state !== 'game') return; this.input.unlock(); this.game.setPaused(false); this.ui.show('results', res); }, 4500);
  }

  // ------------------------------------------------------------ training hooks
  trainingChanged() { const tr = this.game && this.game.training; if (tr) { const t = this.settings.data.training; tr.applyRules(t); tr.arena.n = t.bots; tr.arena.diff = t.botDifficulty; if (tr.range.dist !== t.targetDist || tr.range.speed !== t.targetSpeed) { tr.range.dist = t.targetDist; tr.range.speed = t.targetSpeed; if (tr.isRange) tr._buildRange(); } for (const b of tr.arena.bots) tr._behave(b); if (tr.isRange) tr._arenaText(); } }
  trainingAction(a) {
    const tr = this.game && this.game.training; if (!tr) return;
    if (a === 'resetEnv') { tr.resetEnvironment(); this.ui.toast('ENVIRONMENT RESET'); }
    else if (a === 'resetStats') { tr.resetStats(); this.ui.toast('STATISTICS RESET'); }
    else if (a === 'resetTargets') { if (tr.isRange) tr.usePanel('r_reset'); this.ui.toast('TARGETS RESET'); }
    else if (a === 'loadout') { this.ui.tab.loadOp = tr.player.opId; this.ui.show('gloadout'); }
    else if (a === 'bots') { tr.deployBots(); this.ui.toast('ENEMIES DEPLOYED'); }
    else if (a === 'clear') { tr.clearBots(); this.ui.toast('ENEMIES CLEARED'); }
  }
  openLoadout() { const tr = this.game.training; this.ui.tab.loadOp = tr.player.opId; this._directOverlay = true; this.game.setPaused(true); this.input.unlock(); this.ui.show('gloadout'); }
  openTraining() { this._directOverlay = true; this.game.setPaused(true); this.input.unlock(); this.ui.show('training'); }

  // loadout edited: live-update training player / menu showcase
  loadoutChanged(opId) {
    const tr = this.game && this.game.training;
    if (tr && this.state === 'game') tr.setLoadout(opId);
    else if (this.state === 'menu') this.showcase('weapon', opId);
  }

  // ------------------------------------------------------------ menu showcase (operator / weapon preview)
  onScreen(screen) {
    if (this.state !== 'menu') return;
    if (screen === 'operators') this.showcase('operator', this.ui.tab.opSel);
    else if (screen === 'loadouts') this.showcase('weapon', this.ui.tab.loadOp || this.settings.data.prefs.attacker);
    else this.clearShowcase();
  }
  clearShowcase() {
    const s = this.show; if (!s) return;
    this.engine.viewScene.remove(s.root);
    if (s.char) s.char.dispose();
    s.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.show = null;
  }
  showcase(kind, id) {
    this.clearShowcase();
    if (!this.materials) return;
    const cam = this.engine.viewCamera; cam.fov = 36; cam.updateProjectionMatrix();
    this.engine.viewSun.position.set(2, 2.5, 2.5); this.engine.viewSun.target.position.set(0.8, 0, -3); this.engine.viewSun.intensity = 2.6;
    if (kind === 'operator') {
      const lo = this.settings.loadout(id);
      const ch = new CharacterView(this.assets, this.materials, { team: OP_TEAM(id), opId: id, name: '' });
      ch.setWeapon(buildWeaponModel(this.materials, lo.primary, lo.attP, { lod: 1, lightGroup: 'show' }));
      ch.setLight(2.3, 2.3, 2.5, 1.0);
      const fake = { id: 999, x: 1.38, y: -1.02, z: -3.6, yaw: 2.6, pitch: 0, height: 1.8, stance: 0, lean: 0, vx: 0, vz: 0, speed: 0, moving: false, sprinting: false, onGround: true, ads: 0, alive: true, vault: null, meleeT: 0, throwT: 0, useT: 0, tool: null, weapon: { reloading: false }, slot: 0 };
      this.engine.viewScene.add(ch.root);
      this.show = { kind, root: ch.root, char: ch, fake, t: 0 };
    } else {
      const lo = this.settings.loadout(id), slot = this.ui.tab.loadSlot || 0;
      const wid = slot === 0 ? lo.primary : lo.secondary;
      const m = buildWeaponModel(this.materials, wid, slot === 0 ? lo.attP : lo.attS, { lod: 0, lightGroup: 'show', own: true });
      const mats = []; m.group.traverse(o => { if (o.isMesh && o.material.userData && o.material.userData.uBake) mats.push(o.material); });
      for (const mt of mats) mt.userData.uBake.value.set(1.8, 1.8, 1.95, 1.0);
      const piv = new (m.group.constructor)(); piv.add(m.group);
      m.group.position.set(0, 0.02, (m.length || 0.6) * 0.35);
      const pistol = wid.startsWith('p_');
      piv.position.set(pistol ? 0.36 : 0.42, pistol ? -0.2 : -0.36, pistol ? -1.0 : -1.75);
      this.engine.viewScene.add(piv);
      this.show = { kind, root: piv, t: 0 };
    }
  }

  // ------------------------------------------------------------ benchmark
  async runBenchmark() {
    this.input.unlock(); this.audio.music(null);
    const cfg = { mode: 'bench', map: 'villa', difficulty: 'advanced', enemies: 5, teammates: 4, respawn: true, roundTime: 600, operator: 'cinder', seed: 4242 };
    const g = await this.loadGame(cfg, 'PERFORMANCE BENCHMARK');
    this.state = 'game'; this.hud.setVisible(true);
    g.controller.auto = () => { };
    const b = this.bench = g.bench = new Benchmark(+(Q.get('benchSec') || 40), 4);
    this.ui.show('bench', { left: b.left + 's' });
    b.onDone = (r) => {
      this.bench = null; g.bench = null; g.setPaused(true);
      this.settings.data.stats.bestBenchmark = r; this.settings.save();
      this.benchResult = r; this.ui.show('bench', { result: r }); window.__bench = r;
    };
  }

  // ------------------------------------------------------------ multiplayer
  mpAction(a, v, code) { this.net.action(a, v, code); }

  // ------------------------------------------------------------ main loop
  loop(t) {
    requestAnimationFrame((q) => this.loop(q));
    const raw = this.last === undefined ? 16.7 : t - this.last; this.last = t;
    const dt = Math.min(0.1, raw / 1000);
    const g = this.game;
    if (this.state === 'game' && g) {
      // keys that work regardless of pointer lock state
      if (this.input.hit('pause') && this.input.synthetic) { if (this.ui.screen === 'none') { this.input.unlock(); } else this.resume(); }
      if (this.input.locked && this.input.hit('trainingMenu') && g.training) this.openTraining();
      if (this._autoDrone > 0) { this._autoDrone -= dt; if (this._autoDrone <= 0 && g.local && g.local.alive && !g.local.tool) { this.input.press('Digit5'); setTimeout(() => this.input.release('Digit5'), 80); } }
      this.playT += dt; if (this.playT > 15) { this.settings.addStat('playtime', Math.round(this.playT)); this.playT = 0; }
      if (this.bench && this.ui.screen === 'bench') { const e = this.uiRoot.querySelector('.toast'); const l = 'BENCHMARK RUNNING  //  ' + this.bench.left + 's'; const el = this.ui.el.querySelector('.toast'); if (el && el.textContent !== l) el.textContent = l; void e; }
    }
    if (this.net) this.net.update(dt);
    if (g && g.loaded && this.state !== 'loading') g.frame(dt, raw);
    else if (this.state !== 'loading' && this.state !== 'boot') this.engine.render(dt, raw);
    if (this.show) {
      const s = this.show; s.t += dt;
      if (s.kind === 'operator') { s.fake.yaw = 2.9 + Math.sin(s.t * 0.4) * 0.5; s.char.update(dt, s.fake); }
      else { s.root.rotation.y = s.t * 0.5 + 1.2; s.root.rotation.x = Math.sin(s.t * 0.6) * 0.08; }
    }
    this.perf.frame(raw, this);
    this.input.endFrame();
  }
}

import { OPERATORS } from './sim/operators.js';
function OP_TEAM(id) { return OPERATORS[id].team; }

const app = new App();
window.__app = app;
app.boot().catch((e) => { console.error(e); window.__err = String(e && e.stack || e); });
