// Game: owns the renderer, the main loop, the state machine and all systems.

import * as THREE from 'three';
import { RNG } from './core/rng.js';
import { DECKS, TILE } from './core/config.js';
import { Input } from './core/input.js';
import { Settings } from './core/settings.js';
import { SaveGame } from './core/save.js';
import { buildTextures } from './world/textures.js';
import { buildCommonMaterials, gridUniforms } from './world/materials.js';
import { generateDeck } from './world/generator.js';
import { World } from './world/world.js';
import { SpaceEnvironment, SUN_DIR } from './world/space.js';
import { PostFX } from './fx/postfx.js';
import { Effects, LightPool } from './fx/effects.js';
import { AudioEngine } from './audio/audio.js';
import { Player } from './entities/player.js';
import { EnemyManager } from './entities/enemies.js';
import { Projectiles, Pickups } from './entities/pickups.js';
import { Boss } from './entities/boss.js';
import { HUD } from './ui/hud.js';
import { UI } from './ui/menus.js';
import { Objectives, Director } from './objectives.js';
import { Backdrop } from './cinematics.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _v = new THREE.Vector3();

export class Game {
  constructor(canvas) {
    this.canvas = canvas; this.state = 'boot'; this.time = 0; this.rng = new RNG((Date.now() & 0xffffff) + 17);
    this.settings = new Settings(); this.input = new Input(canvas); this.audio = new AudioEngine(this.settings);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(this.settings.data.fov, 1, 0.045, 7000); this.scene.add(this.camera);
    this.entityGroup = new THREE.Group(); this.entityGroup.name = 'entities'; this.scene.add(this.entityGroup);
    this.postfx = new PostFX(this.renderer, this.settings);
    this.run = null; this.world = null; this.space = null; this.boss = null; this.overlayKind = null; this.invulnerable = false; this.timeScale = 1;
    this.settings.onChange((gfx) => this.applySettings(gfx));
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    this.hints = new Set();
    this.input.onLockChange = (locked) => { if (!locked && this.state === 'playing' && this.hadLock) this.pause(); if (locked) { this.hadLock = true; this.ui.clickToLock(false); } };
    canvas.addEventListener('click', () => { this.audio.init(); if (this.state === 'playing' && !this.input.locked) this.input.lock(); });
  }

  async init() {
    this.ui = new UI(this); this.hud = new HUD(this);
    this.ui.loading('SYNTHESISING SURFACES', 0.15); await frame(); await frame();
    this.textures = buildTextures(this.renderer);
    this.ui.loading('FORGING MATERIALS', 0.45); await frame();
    this.commonM = buildCommonMaterials(this.textures);
    this.envMap = this.buildEnvMap(); this.scene.environment = this.envMap;
    this.sun = new THREE.DirectionalLight(0xfff1de, 3.0); this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.autoUpdate = false;
    this.scene.add(this.sun, this.sun.target);
    this.lights = new LightPool(this, this.scene); this.fx = new Effects(this); this.scene.add(this.fx.group);
    this.player = new Player(this); this.enemies = new EnemyManager(this); this.projectiles = new Projectiles(this); this.pickups = new Pickups(this);
    this.objectives = new Objectives(this); this.director = new Director(this);
    this.ui.loading('CHARTING ORBIT', 0.8); await frame();
    this.backdrop = new Backdrop(this); this.backdrop.scene.environment = this.envMap; this.backdrop.scene.environmentIntensity = 0.35;
    this.resize(); this.applySettings(true);
    this.ui.loading(null); this.toMenu(true);
    this.last = performance.now(); requestAnimationFrame((t) => this.loop(t));
  }

  buildEnvMap() {
    const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0x0b0f14, side: THREE.BackSide })); s.add(box);
    const strip = (x, y, z, w, h, d, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
    strip(0, 3.9, 0, 6, 0.1, 1.2, 0xdfeeff, 9); strip(-6, 3.9, 5, 3, 0.1, 0.8, 0xdfeeff, 6); strip(6, 3.9, -5, 3, 0.1, 0.8, 0xdfeeff, 6);
    strip(-9.9, 0, 0, 0.1, 0.4, 14, 0x39d5ff, 3); strip(9.9, 1, 0, 0.1, 3, 6, 0x8fb4ff, 2.5); strip(0, -3.9, 0, 14, 0.1, 14, 0x20262e, 1);
    const pm = new THREE.PMREMGenerator(this.renderer), tex = pm.fromScene(s, 0.03).texture; pm.dispose(); return tex;
  }

  applySettings(gfx) {
    const q = this.settings.quality(), S = this.settings.data;
    this.audio.applyVolumes();
    if (!gfx || !this.lights) return;
    this.dynScale = 1; this.perf = { t: performance.now(), n: 0, grace: 2 };
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q.scale);
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.player.flash.castShadow = q.shadows >= 1; this.lights.applyQuality(q);
    this.sun.castShadow = q.shadows >= 2; this.sun.intensity = q.shadows >= 2 ? 3.0 : 0; this.sun.shadow.needsUpdate = true;
    this.fx.density = q.particles;
    this.scene.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial) o.material.needsUpdate = true; });
    if (this.world) this.world.M.shaft.visible = q.volumetrics !== false;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.backdrop) this.backdrop.resize(w / h);
    this.postfx.setSize(w, h);
  }

  // ---- flow ------------------------------------------------------------------------
  toMenu(first) {
    this.state = 'menu'; this.hud.show(false); this.ui.show('menu'); this.ui.letterbox(false); this.ui.fade(0);
    this.backdrop.reset(); this.postfx.setScene(this.backdrop.scene, this.backdrop.camera);
    this.audio.setAmbience(false); this.audio.setMusic('menu'); this.audio.stopAllLoops(); this.input.unlock();
    this.postfx.state.desat = 0; this.postfx.tint.set(1, 1, 1);
  }
  quitToMenu() { this.unloadDeck(); this.toMenu(); }
  async newGame(seed) {
    this.input.lock();          // taken inside the click gesture so play starts with mouse control
    SaveGame.clear();
    this.run = { seed, deck: 0, deckState: this.freshDeckState() };
    this.player = this.resetPlayer();
    await this.loadDeck(0, null, true);
  }
  async continueGame() {
    const s = SaveGame.load(); if (!s) return;
    this.input.lock();
    this.run = { seed: s.seed, deck: s.deck, deckState: s.deckState || this.freshDeckState() };
    this.player = this.resetPlayer(); this.player.restore(s.player);
    await this.loadDeck(s.deck, s, false);
  }
  async retry() { if (SaveGame.exists()) await this.continueGame(); else await this.newGame(this.run ? this.run.seed : 1); }
  resetPlayer() {
    if (this.player) { this.camera.remove(this.player.flash, this.player.flash.target, this.player.weapons.vm); }
    const p = new Player(this); p.flash.castShadow = this.settings.quality().shadows >= 1; return p;
  }
  freshDeckState() { return { dead: [], taken: [], barrels: [], interact: {}, doors: [], flags: {}, seen: null }; }

  unloadDeck() {
    this.enemies.reset(); this.pickups.reset(); this.projectiles.clear(); this.fx.clear(); if (this.boss) { this.boss.remove(); this.boss = null; }
    if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); this.world = null; }
    if (this.space) { this.scene.remove(this.space.group); this.space.dispose(); this.space = null; }
    this.hud.setBoss(null); this.hud.setTimer(null);
  }

  async loadDeck(index, save, intro) {
    this.state = 'transition'; this.ui.hideAll(); this.hud.show(false);
    const cfg = DECKS[index];
    this.ui.loading(`GENERATING ${cfg.code} // ${cfg.name}`, 0.2); await frame(); await frame();
    this.unloadDeck();
    this.run.deck = index;
    const layout = generateDeck(this.run.seed, index);
    this.ui.loading('ASSEMBLING STRUCTURE', 0.5); await frame();
    this.world = new World(this, layout); this.scene.add(this.world.group);
    this.world.M.shaft.visible = this.settings.quality().volumetrics !== false;
    const S = layout.W * TILE;
    this.space = new SpaceEnvironment(this.run.seed + index * 13, { deckSize: S, cx: S / 2, cz: S / 2 }); this.scene.add(this.space.group);
    this.scene.fog = new THREE.FogExp2(cfg.palette.fog, 0.017);
    // static sun: one shadow render per deck
    const c = new THREE.Vector3(S / 2, 0, S / 2); this.sun.position.copy(c).addScaledVector(SUN_DIR, 260); this.sun.target.position.copy(c);
    const sc = this.sun.shadow.camera; sc.left = -S * 0.75; sc.right = S * 0.75; sc.top = S * 0.75; sc.bottom = -S * 0.75; sc.near = 20; sc.far = 520; sc.updateProjectionMatrix(); this.sun.shadow.needsUpdate = true;
    this.ui.loading('WAKING SYSTEMS', 0.8); await frame();

    // persisted state
    const ds = this.run.deckState;
    for (const i of ds.doors) if (this.world.doors[i]) this.world.doors[i].unlock(true);
    for (const it of this.world.interactables) if (ds.interact[it.id]) it.load(ds.interact[it.id]);
    this.pickups.populate(this.world.pop.items, ds.taken); this.pickups.addBarrels(this.world.pop.barrels, ds.barrels);
    this.enemies.populate(this.world.pop.enemies, ds.dead, index);
    this.objectives.start(index, ds.flags);
    if (index === 3 && this.world.pop.arena && !ds.flags.bossDead) { this.boss = new Boss(this, this.world.pop.arena, this.world.pop.nodes); this.objectives.refresh(); }
    this.world.bakeLighting();
    const st = this.world.pop.start, pos = save && save.player && save.player.pos && save.deck === index ? save.player.pos : [st.x, st.z, st.yaw];
    this.player.spawn(pos[0], pos[1], pos[2]);
    this.hud.map.setWorld(this.world, ds.seen); this.hud.setDeck(cfg.code, cfg.name); this.director.reset();
    this.postfx.setScene(this.scene, this.camera); this.applySettings(true);
    this.renderer.compile(this.scene, this.camera);
    this.world.ambienceBase = [55, 49, 41.2, 61.7][index]; this.audio.setAmbience(true, this.world.power, this.world.ambienceBase); this.audio.setMusic('explore'); this.audio.setIntensity(0);
    if (!save) this.checkpoint();

    this.ui.loading(null); this.ui.fade(1, '#000', true); await frame();
    if (intro && !this.input.debug) await this.ui.intro(['Meridian Station  //  high orbit', 'Cryogenics bay 3  //  unscheduled thaw', 'Station intelligence: not responding']);
    this.hud.show(true); this.state = 'playing'; this.input.lock(); this.last = performance.now(); if (this.perf) { this.perf.grace = 2; this.perf.n = 0; this.perf.t = this.last; }
    this.ui.fade(0); this.hud.banner(cfg.code, `${cfg.name}  //  ${cfg.tagline}`);
    if (intro) { this.player.landDip = 0.9; this.objectives.later(2.5, () => this.director.taunt('wake', 0)); this.hud.notify('WASD move  //  SHIFT sprint  //  C crouch  //  F flashlight  //  E interact', 'key'); }
    else if (!save) this.objectives.later(3, () => this.director.taunt('deck'));
  }

  async descend() {
    if (this.state !== 'playing') return;
    this.state = 'transition'; this.player.frozen = true; this.audio.play('elevator'); this.ui.letterbox(true);
    const t0 = performance.now();
    while (performance.now() - t0 < 2200) { this.player.shake(0.08); await wait(16); if (performance.now() - t0 > 1000) this.ui.fade(1); }
    this.run.deck++; this.run.deckState = this.freshDeckState(); this.player.frozen = false;
    this.ui.letterbox(false);
    await this.loadDeck(this.run.deck, null, false);
  }

  startEnding() {
    this.state = 'cinematic'; this.input.unlock(); this.hud.show(false); this.audio.play('launch'); this.ui.fade(1, '#fff');
    this.audio.setMusic('menu'); this.audio.setAmbience(false); this.audio.stopAllLoops();
    setTimeout(() => {
      this.unloadDeck(); this.postfx.setScene(this.backdrop.scene, this.backdrop.camera); this.ui.letterbox(true); this.ui.fade(0, '#fff');
      this.backdrop.startEnding(() => { this.ui.fade(1, '#000'); setTimeout(() => { SaveGame.clear(); this.ui.letterbox(false); this.backdrop.reset(); this.state = 'victory'; this.ui.showVictory(); this.ui.fade(0); }, 900); });
    }, 900);
  }

  onPlayerDeath(reason) {
    if (this.state !== 'playing') return; this.state = 'dead'; this.deadT = 0; this.audio.setIntensity(0); this.audio.play('powerDown', { vol: 0.7 });
    this.hud.prompt(null); if (reason) this.hud.notify(reason, 'warn');
  }

  // one-time contextual tips
  hint(key, text) { if (this.hints.has(key)) return; this.hints.add(key); this.hud.notify(text, 'key'); }

  // ---- pause / overlays ----------------------------------------------------------------
  pause() { if (this.state !== 'playing') return; this.state = 'paused'; this.hadLock = false; this.ui.clickToLock(false); this.ui.show('pause'); document.querySelector('#pause-info').textContent = `SEED ${this.run.seed}  //  ${this.world.cfg.code} ${this.world.cfg.name}`; this.input.unlock(); }
  resume() { if (this.state !== 'paused') return; this.ui.hideAll(); this.state = 'playing'; this.input.lock(); this.last = performance.now(); }
  openOverlay(kind) { if (this.state !== 'playing') return false; this.state = 'overlay'; this.overlayKind = kind; this.input.unlock(); this.hud.prompt(null); return true; }
  closeOverlay() {
    if (this.state !== 'overlay') return; this.ui.closeOverlayScreens(); this.state = 'playing'; this.overlayKind = null; this.input.lock(); this.last = performance.now(); this.input.endFrame();
  }

  // ---- persistence ---------------------------------------------------------------------
  snapshot() {
    const ds = this.run.deckState; ds.interact = {}; ds.doors = [];
    for (const it of this.world.interactables) { const s = it.save(); if (s) ds.interact[it.id] = s; }
    this.world.doors.forEach((d, i) => { if (d.lock && d.unlocked) ds.doors.push(i); });
    ds.flags = { ...this.objectives.flags }; ds.seen = this.hud.map.serialize();
    return { seed: this.run.seed, deck: this.run.deck, deckState: ds, player: this.player.serialize() };
  }
  saveNow() { if (!this.world || this.player.dead) return false; return SaveGame.store(this.snapshot()); }
  checkpoint() { if (this.saveNow()) this.hud.notify('Checkpoint saved', 'item'); }

  // Adaptive resolution: if the frame rate sags, trade pixels for smoothness.
  watchPerformance(now) {
    const pf = this.perf; if (!pf || this.state !== 'playing' || !this.settings.data.adaptive) { if (pf) { pf.t = now; pf.n = 0; } return; }
    pf.n++; const span = (now - pf.t) / 1000; if (span < 2.5) return;
    const fps = pf.n / span; pf.t = now; pf.n = 0;
    if (pf.grace > 0) { pf.grace--; return; }          // ignore shader-compile hitches right after loading
    if (fps < 50 && this.dynScale > 0.55) {
      this.dynScale = Math.max(0.55, this.dynScale - 0.1); pf.grace = 1;
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.settings.quality().scale * this.dynScale); this.resize();
    }
  }

  // ---- main loop -------------------------------------------------------------------------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    this.watchPerformance(now);
    let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; if (dt <= 0) return;
    this.renderer.info.reset();
    if (this.state === 'menu' || this.state === 'cinematic' || this.state === 'victory') { this.backdrop.update(dt); this.audio.update(dt); this.postfx.render(dt, this.time += dt); this.input.endFrame(); return; }
    if (this.state === 'boot' || !this.world) { this.input.endFrame(); return; }
    // the simulation only runs while the player actually has mouse control
    const waiting = this.state === 'playing' && !this.input.locked;
    if (waiting) { this.unlockedT = (this.unlockedT || 0) + dt; if (this.unlockedT > 0.45) this.ui.clickToLock(true); } else if (this.unlockedT) { this.unlockedT = 0; this.ui.clickToLock(false); }
    if (waiting) { /* hold */ }
    else if (this.state === 'playing' || this.state === 'dead' || (this.state === 'transition' && this.world)) this.update(dt * this.timeScale * (this.state === 'dead' ? 0.35 : 1));
    else if (this.state === 'overlay' && this.overlayKind === 'map') this.hud.map.drawBig();
    this.audio.update(dt);
    this.postfx.render(dt, this.time);
    this.input.endFrame();
  }

  update(dt) {
    const inp = this.input, p = this.player, w = this.world; this.time += dt;
    if (this.state === 'playing') {
      if (inp.hit('Tab')) { this.ui.openInventory(); return; }
      if (inp.hit('KeyM')) { this.ui.openMap(); return; }
      if (inp.hit('Equal')) this.hud.map.zoom = Math.min(3, this.hud.map.zoom * 1.25); if (inp.hit('Minus')) this.hud.map.zoom = Math.max(0.8, this.hud.map.zoom / 1.25);
    }
    p.frozen = this.state !== 'playing';
    p.update(dt, inp);
    w.update(dt);
    this.enemies.update(dt); this.projectiles.update(dt); this.pickups.update(dt);
    if (this.boss) { this.boss.update(dt); if (this.boss.dead) this.boss = null; }
    this.objectives.update(dt); this.director.update(dt);
    this.space.update(dt);
    this.lights.update(dt, w, this.camera.position); this.fx.update(dt, this.camera, w);
    if (this.state === 'playing') this.interact(inp);
    if (!p.flashOn && (this.envLum ?? 1) < 0.07) { this.darkT = (this.darkT || 0) + dt; if (this.darkT > 5) this.hint('flash', 'It is dark here: press F for your flashlight'); } else this.darkT = 0;
    if (p.inv.medkits > 0 && p.hp < 40) this.hint('medkit', 'Low health: press Q to use a medkit');
    // feedback
    const low = p.dead ? 1 : Math.max(0, 1 - p.hp / 40);
    this.postfx.state.desat += (low * 0.75 - this.postfx.state.desat) * Math.min(1, dt * 3);
    if (low > 0.3 && !p.dead) { this.hbT = (this.hbT || 0) - dt; if (this.hbT <= 0) { this.hbT = 1.1 - low * 0.4; this.audio.play('heartbeat', { vol: 0.4 + low * 0.5 }); this.postfx.state.damage = Math.max(this.postfx.state.damage, 0.18 * low); } }
    const hot = this.enemies.combatCount > 0 || (this.boss && this.boss.active) || this.objectives.timer != null;
    this.audio.setIntensity(hot ? 1 : 0);
    this.camera.getWorldDirection(_fwd); _up.set(0, 1, 0).applyQuaternion(this.camera.quaternion); this.audio.setListener(this.camera.position, _fwd, _up);
    const lumHere = Math.min(1, w.lightGrid.luminance(w.gridA, w.gridB, w.liveMix ?? w.gridMix, p.pos.x, p.pos.z));
    this.envLum = (this.envLum ?? lumHere) + (lumHere - (this.envLum ?? lumHere)) * Math.min(1, dt * 2.5);
    this.scene.environmentIntensity = 0.03 + this.envLum * 0.55;
    this.hud.update(dt);
    if (this.state === 'dead') { this.deadT += dt; this.postfx.state.fade = Math.min(0.85, this.deadT * 0.5); this.postfx.fadeColor.setRGB(0.08, 0, 0); if (this.deadT > 1.3 && this.ui.current !== 'death') { this.input.unlock(); this.hud.show(false); this.ui.showDeath(); } }
    else this.postfx.state.fade = 0;
  }

  interact(inp) {
    const p = this.player, w = this.world; let best = null, bestScore = Infinity;
    const consider = (t, range) => {
      _v.copy(t.pos).sub(p.eye); const d = _v.length(); if (d > range) return;
      _v.multiplyScalar(1 / (d || 1)); const dot = _v.dot(p.forward); if (dot < (d < 1.3 ? 0.2 : 0.72)) return;
      const score = d * (1.5 - dot); if (score < bestScore) { bestScore = score; best = t; }
    };
    for (const it of w.interactables) consider(it, it.range);
    for (const d of w.doors) if (d.locked) consider(d, 3.2);
    const text = best ? best.prompt(this) : null;
    if (!text) { this.hud.prompt(null); return; }
    const usable = !/required|offline|No power|Sealed|needs|locked|damaged|coolant pumps|generator needs/i.test(text);
    this.hud.prompt(text, !usable);
    if (inp.hit('KeyE')) { best.use(this); this.objectives.refresh(); }
  }
}
