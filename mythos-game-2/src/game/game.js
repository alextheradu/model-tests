// Game session: owns the simulation and every view of it, and routes sim
// events to rendering, audio and the HUD. One instance per loaded map.
import * as THREE from 'three';
import { Sim } from '../sim/sim.js';
import { Match } from '../sim/match.js';
import { Brain } from '../sim/bot.js';
import { WEAPONS } from '../sim/weapons.js';
import { OPERATORS } from '../sim/operators.js';
import { F_VISION, MATS } from '../sim/world.js';
import { findInteraction } from '../sim/gadgets.js';
import { MAPS as SIM_MAPS } from '../sim/maps/index.js';
import { buildRange } from '../sim/maps/range.js';
import { MapView } from '../view/mapview.js';
import { FX } from '../view/fx.js';
import { EntityViews } from '../view/entities.js';
import { ViewModel } from '../view/viewmodel.js';
import { CharacterView } from '../view/character.js';
import { buildWeaponModel } from '../view/weaponmodels.js';
import { PlayerController } from './controller.js';
import { Training } from './training.js';

export const MAPS = { ...SIM_MAPS, range: { id: 'range', name: 'KILLHOUSE TRAINING FACILITY', build: buildRange } };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _fwd = new THREE.Vector3(), _up = new THREE.Vector3();
const E = { x: 0, y: 0, z: 0 };

export class Game {
  constructor(app) {
    this.app = app; this.engine = app.engine; this.settings = app.settings; this.input = app.input; this.audio = app.audio; this.hud = app.hud;
    this.sim = null; this.loaded = false; this.paused = false; this.time = 0; this.frameN = 0;
    this.chars = new Map(); this.local = null; this.viewMode = 'none';
    this.stats = { shots: 0, hits: 0, kills: 0, deaths: 0, headshots: 0 };
    this.interaction = { kind: null, label: '', dur: 0 }; this.intT = 0;
    this.markers = []; this.pings = [];
    this.sunVis = 1; this.indoor = 0; this.lastImpactSnd = 0;
    this.onEnd = null; this.bench = null; this.prof = { sim: 0, view: 0, render: 0 };
  }

  async load(cfg, onProgress = () => { }) {
    this.cfg = cfg;
    const app = this.app, engine = this.engine;
    const mapDef = MAPS[cfg.map] || MAPS.villa;
    onProgress(0.01, 'BUILDING WORLD');
    await new Promise(r => setTimeout(r, 30));
    const sim = this.sim = new Sim(mapDef.build, { seed: cfg.seed });
    if (cfg.mode !== 'mp') sim.initNav();
    this.mapView = new MapView(engine, sim, app.materials, app.assets);
    this.mapView.bakeCache = this.bakeCache || null;
    await this.mapView.build((p, label) => onProgress(0.05 + p * 0.85, label === 'LIGHTING' ? 'BAKING LIGHT' : label));
    const lightAt = (x, y, z) => this.mapView.lightAt(x, y, z);
    this.fx = new FX(engine, app.materials, sim, engine.quality, lightAt);
    this.fx.onShellBounce = (x, y, z, v) => { if (v > 1.5) this.audio.play('casing', { x, y, z, vol: Math.min(1, v * 0.25) }); };
    this.entities = new EntityViews(engine, app.materials, sim, this.fx, lightAt, this.audio);
    for (const e of sim.entities) this.entities.add(e);
    this.controller = new PlayerController(engine, this.input, this.settings);
    this.viewmodel = new ViewModel(engine, app.materials, app.assets);
    this.viewmodel.setVisible(false);
    onProgress(0.93, 'DEPLOYING');
    await this._setupMode(cfg);
    sim.world.events.length = 0;
    this.audio.ambience(cfg.map === 'range' ? 'range' : 'villa');
    onProgress(0.97, 'COMPILING SHADERS');
    await new Promise(r => setTimeout(r, 20));
    engine.prewarm();
    this.loaded = true;
    onProgress(1, 'READY');
  }

  async _setupMode(cfg) {
    const sim = this.sim, st = this.settings.data;
    this.match = null; this.training = null;
    if (cfg.mode === 'match' || cfg.mode === 'quick' || cfg.mode === 'bench') {
      const quick = cfg.mode !== 'match';
      const mc = quick
        ? { pickTime: 0, prepTime: 0, respawn: !!cfg.respawn, roundTime: cfg.roundTime || 240, winRounds: 1, maxRounds: 1, swapEvery: 0, difficulty: cfg.difficulty || 'normal', teamSize: (cfg.teammates ?? 4) + 1, enemySize: cfg.enemies ?? 5, playerSide: 0, firstAttack: (cfg.role ?? 0) === 0 ? 0 : 1, postTime: 6 }
        : { pickTime: 20, prepTime: cfg.prepTime ?? 30, roundTime: cfg.roundTime || 180, winRounds: cfg.rounds || 3, maxRounds: (cfg.rounds || 3) * 2 - 1, swapEvery: 2, difficulty: cfg.difficulty || 'normal', playerSide: 0, firstAttack: 0 };
      const m = this.match = new Match(sim, mc);
      const p = this.local = m.addPlayer(st.playerName || 'YOU', 0);
      sim.localSoldier = p;
      this.applyPrefs();
      if (quick && cfg.operator) {
        const op = cfg.operator, role = OPERATORS[op].team; const lo = this.settings.loadout(op);
        if (cfg.weapon && OPERATORS[op].primaries.includes(cfg.weapon)) { lo.primary = cfg.weapon; lo.attP = this.settings.att(cfg.weapon); }
        m.setPref(p, role, op, lo);
      }
      m.fillBots();
      if (cfg.mode === 'bench') { p.brain = new Brain(sim, p, 'advanced'); p.isBot = true; }
      this.controller.attach(p);
      m.start();
    } else if (cfg.mode === 'range') {
      this.training = new Training(this, cfg);
      this.local = this.training.player; sim.localSoldier = this.local;
      this.controller.attach(this.local);
    } else if (cfg.mode === 'mp') {
      // online: the server runs the match, this side predicts and mirrors
      this.net = cfg.net; this.match = cfg.net.match; sim.mode = this.match; sim.rules.predict = true; this.local = null;
      for (const e of sim.entities) { if (e.col) sim.world.removeCollider(e.col); this.entities.remove(e.eid, false); }
      sim.entities.length = 0; sim.cameras.length = 0;
    } else {
      this.local = null; // menu backdrop
    }
    this.syncChars(true);
    if (this.local) this.rebuildViewmodel();
  }

  // Push the player's preferred operators + loadouts into the match.
  applyPrefs() {
    const m = this.match, p = this.local, st = this.settings.data; if (!m || !p) return;
    m.setPref(p, 0, st.prefs.attacker, this.settings.loadout(st.prefs.attacker));
    m.setPref(p, 1, st.prefs.defender, this.settings.loadout(st.prefs.defender));
  }

  rebuildViewmodel() {
    const p = this.local; if (!p || !p.weapons.length) return;
    this.viewmodel.setLoadout(p, { operator: p.opId });
    this.vmKey = p.opId + '|' + p.weapons.map(w => w.id + JSON.stringify(w.stats.att)).join('|');
  }

  // Create / refresh third-person characters for every soldier.
  syncChars(force) {
    const sim = this.sim;
    for (const s of sim.soldiers) {
      const key = s.opId + '|' + s.team + '|' + (s.weapons[0] ? s.weapons[0].id : '');
      let c = this.chars.get(s.id);
      if (c && (c.key !== key || force)) { this.engine.scene.remove(c.view.root); c.view.dispose(); this.chars.delete(s.id); c = null; }
      if (!c) {
        const view = new CharacterView(this.app.assets, this.app.materials, { team: s.team, opId: s.opId, name: s.name });
        c = { view, key, slot: -1, lt: Math.random() * 0.3, wm: [null, null] };
        this.engine.scene.add(view.root); this.chars.set(s.id, c);
      } else if (s.alive && c.dead) { c.view.revive(); }
      c.dead = !s.alive;
    }
    for (const [id, c] of this.chars) if (!sim.soldierById(id)) { this.engine.scene.remove(c.view.root); c.view.dispose(); this.chars.delete(id); }
  }

  _charWeapon(s, c) {
    if (c.slot === s.slot || !s.weapons[s.slot]) return;
    c.slot = s.slot;
    const w = s.weapons[s.slot];
    if (!c.wm[s.slot]) c.wm[s.slot] = buildWeaponModel(this.app.materials, w.id, w.stats.att, { lod: 1, lightGroup: 'char' + s.id });
    c.view.setWeapon(c.wm[s.slot]);
  }

  // ------------------------------------------------------------------ frame
  frame(dt, rawMs) {
    if (!this.loaded) return;
    const sim = this.sim, eng = this.engine, ctl = this.controller, p = this.local;
    this.frameN++;
    const T0 = performance.now();
    const simDt = this.paused ? 0 : Math.min(dt, 0.05);
    if (p) ctl.updateInput(simDt || dt, sim);
    if (this.net) { this.time += Math.min(dt, 0.05); this.net.frame(Math.min(dt, 0.05), this); }
    else if (simDt > 0) {
      this.time += simDt;
      if (this.training) this.training.preStep(simDt);
      // keep the sim step short enough for fast weapons and thin walls
      const steps = simDt > 1 / 50 ? 2 : 1;
      for (let i = 0; i < steps; i++) sim.step(simDt / steps);
      if (this.training) this.training.postStep(simDt);
    }
    const T1 = performance.now();
    // events
    const evs = sim.world.events;
    for (let i = 0; i < evs.length; i++) this.onEvent(evs[i]);
    evs.length = 0;
    if (p) {
      this.viewMode = ctl.updateCamera(dt, sim, this.fx.shake);
    } else if (this.net) { this._menuCam(dt); this.viewMode = 'none'; } else this._menuCam(dt);
    const cam = eng.camera; cam.updateMatrixWorld();
    // lighting probe at the camera drives viewmodel light, ambience mix and sun on the gun
    const lp = this.mapView.lightAt(cam.position.x, cam.position.y - 0.2, cam.position.z);
    this.sunVis += (lp.sun - this.sunVis) * Math.min(1, dt * 6);
    this.indoor += ((1 - lp.sky) - this.indoor) * Math.min(1, dt * 3);
    // auto exposure: eye adaptation from the ambient level around the camera
    const er = (sim.map.env && sim.map.env.exposure) || [1, 2.2];
    const lum = (lp.r + lp.g + lp.b) / 3 + lp.sun * 0.9;
    const targetExp = Math.max(er[0], Math.min(er[1], 0.62 / (lum + 0.1)));
    this.exposure = (this.exposure || targetExp) + (targetExp - (this.exposure || targetExp)) * Math.min(1, dt * 1.6);
    eng.setExposure(this.exposure);
    // characters
    for (const s of sim.soldiers) {
      const c = this.chars.get(s.id); if (!c) continue;
      const hide = (s === p && (this.viewMode === 'fp' || this.viewMode === 'tool' && false)) || (this.viewMode === 'spectate' && s === ctl.spectate);
      c.view.setVisible(!hide);
      if (hide && s.alive) continue;
      this._charWeapon(s, c);
      c.view.cheap = Math.hypot(s.x - cam.position.x, s.z - cam.position.z) > 28; // far characters animate at half rate
      c.view.update(dt, s);
      c.lt -= dt; if (c.lt <= 0) { c.lt = 0.25 + Math.random() * 0.1; const q = this.mapView.lightAt(s.x, s.y + 1, s.z); c.view.setLight(q.r, q.g, q.b, 0.15 + 0.85 * q.sky); }
      const marked = p && s.team !== p.team && s.alive && s.marked > 0;
      if (marked !== c.marked) { c.marked = marked; c.view.setOutline(marked, 0xff4030); }
    }
    // first person
    const vm = this.viewmodel;
    const fp = p && p.alive && this.viewMode === 'fp';
    vm.setVisible(!!fp);
    if (fp) {
      vm.update(dt, p, ctl.look, { bob: this.settings.g.bob });
      vm.setLight(lp.r, lp.g, lp.b, 0.15 + 0.85 * lp.sky, this.sunVis);
      ctl.zoom = vm.zoom || 1;
    } else ctl.zoom = 1;
    this.entities.setSpike(this.match ? this.match.spike : null);
    this.entities.update(dt);
    this.fx.update(dt, cam);
    this.mapView.update(dt);
    if (this.training) this.training.viewUpdate(dt);
    // screen effects
    const blind = p && p.alive ? Math.min(1, p.blind / 1.2) : 0;
    eng.setFlash(blind * 0.96);
    const hurt = p && p.alive ? Math.max(0, 1 - p.hp / 55) : 0;
    eng.setTint(0.55, 0.02, 0.02, hurt * 0.55 + (ctl.punch > 0 ? Math.min(0.5, ctl.punch * 9) : 0));
    eng.setDesat(p && !p.alive ? 0.6 : 0);
    // audio listener
    cam.getWorldDirection(_fwd); _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, _fwd.x, _fwd.y, _fwd.z, _up.x, _up.y, _up.z);
    if ((this.frameN & 7) === 0) { this.audio.setEnvironment({ indoor: this.indoor }); this.audio.setDeaf(p && p.alive ? Math.min(1, p.deaf / 2.5) : 0); }
    // attackers have to find the objective (drone or in person) before it is marked
    if (this.match && p && this.match.site && !this.siteKnown && (this.frameN & 15) === 0) {
      const st = this.match.site, c = cam.position;
      if (p.team === 1 || this.match.spike.planted || this.match.inSite(c.x, c.y - 0.5, c.z) || (Math.hypot(st.x - c.x, st.y + 1 - c.y, st.z - c.z) < 11 && sim.world.los(c.x, c.y, c.z, st.x, st.y + 1.0, st.z, F_VISION))) {
        this.siteKnown = true;
        if (p.team === 0 && !this.match.spike.planted) { this.hud.banner('RELAY CORE LOCATED', st.name, 3, '#ffb347'); this.audio.play('mark', {}); }
      }
    }
    // interaction prompt
    this.intT -= dt;
    if (p && p.alive && this.intT <= 0) { this.intT = 0.1; const it = findInteraction(sim, p); this.interaction.kind = it.kind; this.interaction.label = it.label; this.interaction.dur = it.dur; }
    if (this.bench) this.bench.sample(rawMs, this);
    const T2 = performance.now();
    eng.render(dt, rawMs);
    const T3 = performance.now(), pf = this.prof;
    pf.sim += (T1 - T0 - pf.sim) * 0.05; pf.view += (T2 - T1 - pf.view) * 0.05; pf.render += (T3 - T2 - pf.render) * 0.05;
    if (this.hud) this.hud.update(dt, this);
    // match finished?
    if (this.match && this.match.over && !this.endFired) { this.endFired = true; this._finishMatch(); }
  }

  // Advance the simulation without rendering (automated tests / fast-forward).
  simulate(sec, step = 1 / 30) {
    const sim = this.sim, n = Math.round(sec / step);
    for (let i = 0; i < n; i++) {
      if (this.training) this.training.preStep(step);
      sim.step(step); this.time += step;
      if (this.training) this.training.postStep(step);
      const evs = sim.world.events; for (let k = 0; k < evs.length; k++) this.onEvent(evs[k]); evs.length = 0;
      if (this.match && this.match.over) break;
    }
  }

  _menuCam(dt) {
    // slow cinematic orbit around the house for the main menu backdrop
    this.menuT = (this.menuT || 0) + dt;
    const t = this.menuT * 0.035, cam = this.engine.camera;
    const r = 33 + Math.sin(t * 0.7) * 3, a = t - 1.1;
    cam.position.set(Math.cos(a) * r, 11.5 + Math.sin(t * 1.3) * 1.5, Math.sin(a) * r * 0.8);
    cam.lookAt(1.5, 3.4, 0);
    if (Math.abs(cam.fov - 42) > 0.1) { cam.fov = 42; cam.updateProjectionMatrix(); }
    this.viewMode = 'menu';
  }

  occ(x, y, z) { const c = this.engine.camera.position; return this.sim.world.los(c.x, c.y, c.z, x, y, z, F_VISION) ? 0 : 0.7; }

  // ------------------------------------------------------------------ events
  onEvent(ev) {
    const sim = this.sim, p = this.local, fx = this.fx, au = this.audio, hud = this.hud, pid = p ? p.id : -99;
    this.mapView.handleEvent(ev); this.entities.handleEvent(ev); this.controller.onEvent(ev, sim);
    if (this.training) this.training.onEvent(ev);
    const ch = ev.id !== undefined ? this.chars.get(ev.id) : null;
    switch (ev.type) {
      case 'shot': {
        const own = ev.id === pid, wdef = WEAPONS[ev.wid];
        const fpv = own && this.viewMode === 'fp';
        if (fpv) { this.viewmodel.onEvent(ev); this.viewmodel.muzzleWorld(_v); }
        else if (ch) { ch.view.onEvent(ev); ch.view.muzzleWorld(_v); if (!isFinite(_v.x)) _v.set(ev.x, ev.y, ev.z); }
        else _v.set(ev.x, ev.y, ev.z);
        if (!ev.silent) fx.muzzle(_v.x, _v.y, _v.z, ev.dx, ev.dy, ev.dz, false); else fx.muzzle(_v.x, _v.y, _v.z, ev.dx, ev.dy, ev.dz, true);
        const en = ev.ends;
        for (let i = 0; i < en.length; i += 3) if (!ev.silent || own) { if (ev.pellets > 1 && i % 6 !== 0) continue; fx.tracer(_v.x, _v.y, _v.z, en[i], en[i + 1], en[i + 2]); }
        if (fpv && wdef.cls !== 'sg' && ev.wid !== 'p_marshal') { this.viewmodel.ejectWorld(_v2); const cam = this.engine.camera; const e = cam.matrixWorld.elements; fx.shell(_v2.x, _v2.y, _v2.z, e[0], e[1], e[2], false); }
        au.shot(wdef.sound, own ? { own: true, silent: ev.silent } : { x: ev.x, y: ev.y, z: ev.z, silent: ev.silent, occlusion: this.occ(ev.x, ev.y, ev.z) });
        if (own) { this.stats.shots++; this.settings.weaponStat('weaponShots', ev.wid); }
        break;
      }
      case 'impact':
        fx.impact(ev);
        if (this.time - this.lastImpactSnd > 0.03) { this.lastImpactSnd = this.time; au.impact(ev.fx, { x: ev.x, y: ev.y, z: ev.z, vol: 0.8 }); }
        break;
      case 'surfaceFx':
        fx.surface(ev);
        if (ev.big) au.play(ev.style === 'drywall' ? 'drywall_break' : 'wood_break', { x: ev.x, y: ev.y, z: ev.z, vol: ev.blast ? 1 : 0.7, occlusion: this.occ(ev.x, ev.y, ev.z) * 0.6 });
        break;
      case 'glass': { const g = sim.map.glass[ev.gid]; fx.glassBreak(g, ev); au.play('glass_break', { x: g.x, y: g.y, z: g.z, occlusion: this.occ(g.x, g.y, g.z) * 0.5 }); break; }
      case 'barricadeBreak': fx.planks(sim.world.surfaces[ev.sid], ev); au.play('barricade_break', { x: ev.x, y: ev.y, z: ev.z }); break;
      case 'barricade': { const c = sim.world.surfaces[ev.sid].collider; au.play('barricade_build', { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2 }); break; }
      case 'reinforced': { const c = sim.world.surfaces[ev.sid].collider; const x = (c.x0 + c.x1) / 2, y = (c.y0 + c.y1) / 2, z = (c.z0 + c.z1) / 2; au.play('reinforce', { x, y, z }); fx.sparks(x, y, z, 6); break; }
      case 'door': { const d = sim.map.doors[ev.did]; au.play(ev.open ? 'door_open' : 'door_close', { x: d.x, y: d.y, z: d.z }); break; }
      case 'doorBreak': { au.play('door_break', { x: ev.x, y: ev.y, z: ev.z }); fx.surface({ x: ev.x, y: ev.y, z: ev.z, nx: ev.dx > 0 ? -1 : 1, ny: 0, nz: 0, amount: 900, style: 'wood', big: true, blast: true }); break; }
      case 'explosion': fx.explosion(ev); au.play('explosion', { x: ev.x, y: ev.y, z: ev.z, vol: ev.big ? 1 : 0.8, occlusion: this.occ(ev.x, ev.y, ev.z) * 0.5 }); break;
      case 'flash': fx.explosion({ x: ev.x, y: ev.y, z: ev.z, kind: 'stun' }); au.play('flash', { x: ev.x, y: ev.y, z: ev.z }); break;
      case 'bounce': au.play('grenade_bounce', { x: ev.x, y: ev.y, z: ev.z, vol: 0.7 }); break;
      case 'step': if (ev.id !== pid) au.step(ev.mat, ev.loud, { x: ev.x, y: ev.y, z: ev.z, occlusion: this.occ(ev.x, ev.y + 1, ev.z) * 0.8 }); else au.step(ev.mat, ev.loud * 0.6, {}); break;
      case 'vault': au.play('vault', ch && ev.id !== pid ? { x: sim.soldierById(ev.id).x, y: sim.soldierById(ev.id).y + 1, z: sim.soldierById(ev.id).z } : {}); if (ch) ch.view.onEvent(ev); break;
      case 'land': if (ev.id === pid) { au.play('land', { vol: ev.hard ? 1 : 0.6 }); this.viewmodel.onEvent(ev); } break;
      case 'jump': if (ev.id === pid) { au.play('jump', { vol: 0.5 }); this.viewmodel.onEvent(ev); } break;
      case 'reload':
        if (ev.id === pid) { this.viewmodel.onEvent(ev); if (!ev.shell) { au.play('reload_magout', {}); this._later(ev.dur * 0.55, () => au.play('reload_magin', {})); if (ev.empty) this._later(ev.dur * 0.86, () => au.play('reload_bolt', {})); } }
        else if (ch) { ch.view.onEvent(ev); const s = sim.soldierById(ev.id); au.play('reload_magout', { x: s.x, y: s.y + 1.2, z: s.z, vol: 0.6 }); }
        break;
      case 'shell': if (ev.id === pid) { this.viewmodel.onEvent(ev); au.play('reload_shell', {}); } break;
      case 'pump': if (ev.id === pid) { this.viewmodel.onEvent(ev); this._later(0.22, () => { au.play('pump', {}); if (p.alive) { this.viewmodel.ejectWorld(_v2); const e = this.engine.camera.matrixWorld.elements; fx.shell(_v2.x, _v2.y, _v2.z, e[0], e[1], e[2], true); } }); } break;
      case 'reloadDone': case 'mode': case 'useStart': case 'useCancel': case 'useDone': case 'place':
        if (ev.id === pid) { this.viewmodel.onEvent(ev); if (ev.type === 'mode') { au.ui('tick'); hud.notice('FIRE MODE: ' + ev.mode.toUpperCase()); } if (ev.type === 'place') au.play('place_charge', {}); }
        break;
      case 'dry': if (ev.id === pid) { this.viewmodel.onEvent(ev); au.play('dry', {}); } break;
      case 'switch': if (ev.id === pid) { this.viewmodel.onEvent(ev); au.play('switch', {}); } break;
      case 'melee': if (ev.id === pid) { this.viewmodel.onEvent(ev); au.play('melee_swing', {}); } else if (ch) ch.view.onEvent(ev); break;
      case 'meleeHit': au.play('melee_hit', { x: ev.x, y: ev.y, z: ev.z }); fx.impact({ x: ev.x, y: ev.y, z: ev.z, nx: 0, ny: 0.3, nz: 0, fx: (MATS[ev.mat] || MATS.concrete).fx, decal: false }); break;
      case 'throw': case 'launch': if (ev.id === pid) { this.viewmodel.onEvent(ev); au.play(ev.type === 'launch' ? 'throw' : 'throw', {}); if (ev.type === 'launch') au.shot('launcher', { own: true }); } else if (ch) ch.view.onEvent(ev); break;
      case 'hit': {
        const vc = this.chars.get(ev.victim); if (vc) vc.view.onEvent(ev);
        if (ev.attacker === pid && ev.victim !== pid) { this.stats.hits++; hud.hitmarker(ev.part === 0, ev.killed, ev.dmg); au.play(ev.part === 0 ? 'headshot' : 'hitmarker', { vol: 0.8 }); if (this.training) this.training.onPlayerHit(ev); }
        if (ev.victim === pid && ev.dmg > 0) { const a = sim.soldierById(ev.attacker); au.play('hurt', { vol: 0.8 }); if (a && a !== p) hud.damageFrom(a.x, a.z); }
        break;
      }
      case 'kill': {
        const v = sim.soldierById(ev.victim), a = sim.soldierById(ev.attacker);
        const vc = this.chars.get(ev.victim); if (vc) { vc.view.onEvent(ev); vc.dead = true; }
        hud.killfeed(a, v, ev.wid, ev.head, p);
        if (ev.attacker === pid && ev.victim !== pid) { this.stats.kills++; if (ev.head) this.stats.headshots++; au.play('kill', {}); this.settings.weaponStat('weaponKills', ev.wid); }
        if (ev.victim === pid) { this.stats.deaths++; au.play('death', {}); au.stinger('eliminated'); }
        break;
      }
      case 'respawn': {
        this.syncChars(false);
        if (ev.id === pid) { const key = p.opId + '|' + p.weapons.map(w => w.id + JSON.stringify(w.stats.att)).join('|'); if (key !== this.vmKey) this.rebuildViewmodel(); else this.viewmodel.setLoadout(p, { operator: p.opId }); }
        const c = this.chars.get(ev.id); if (c) { c.slot = -1; c.wm = [null, null]; }
        break;
      }
      case 'teleport': { const c = this.chars.get(ev.id); if (c) c.view.onEvent(ev); break; }
      case 'scan': fx.ring(ev.x, ev.y, ev.z, ev.r, 0.9, ev.jammed ? 0xff5040 : 0x55ccff, 0.25); au.play(ev.jammed ? 'jam' : 'scan', { x: ev.x, y: ev.y, z: ev.z }); if (ev.id === pid) { this.viewmodel.onEvent({ type: 'throw', kind: 'scanner' }); hud.notice(ev.jammed ? 'SCANNER JAMMED' : (ev.found ? ev.found + ' CONTACT' + (ev.found > 1 ? 'S' : '') + ' REVEALED' : 'NO CONTACTS')); } break;
      case 'ping': {
        // pings (the player's own, drone marks and team mates' contact callouts) are only shown to the pinger's team
        const by = sim.soldierById(ev.id), mine = ev.id === pid || !!(p && by && by.team === p.team);
        if (mine || !p) this.pings.push({ x: ev.x, y: ev.y, z: ev.z, t: ev.callout ? 2.2 : 3 });
        if (mine) au.play('mark', { vol: ev.hit ? 1 : ev.callout ? 0.35 : 0.5 });
        break;
      }
      case 'tool': if (ev.id === pid) { au.play(ev.on ? (ev.kind === 'drone' ? 'drone_deploy' : 'cam_switch') : 'switch', {}); } break;
      case 'droneJump': au.play('drone_jump', {}); break;
      case 'entBreak': au.play('gadget_break', { x: ev.x, y: ev.y, z: ev.z }); break;
      case 'blinded': break;
      case 'notice': if (ev.id === pid) { hud.notice(ev.text); au.ui('error'); } break;
      case 'pickup': if (ev.id === pid) au.ui('equip'); break;
      case 'panel': au.play('panel', {}); break;
      case 'phase': this._onPhase(ev); break;
      case 'spike':
        if (ev.state === 'planted') { au.stinger('plant'); hud.banner('SPIKE PLANTED', p && p.team === 1 ? 'DISABLE IT BEFORE THE UPLINK COMPLETES' : 'DEFEND THE SPIKE', 3.5, '#ffb347'); }
        else if (ev.state === 'disabled') au.stinger('defuse');
        break;
      case 'roundEnd': this._onRoundEnd(ev); break;
      case 'matchEnd': break;
      case 'envReset': fx.clear(); this.pings.length = 0; break;
    }
  }

  _later(sec, fn) { const t0 = this.time; const id = this.sim; const tick = () => { if (this.sim !== id) return; if (this.time - t0 >= sec) fn(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }

  _onPhase(ev) {
    const p = this.local, hud = this.hud, au = this.audio, m = this.match;
    if (!m) return;
    const role = p ? p.team : 0;
    if (ev.phase === 'pick' || ev.phase === 'prep' || (ev.phase === 'action' && m.cfg.prepTime <= 0)) this.siteKnown = false;
    if (ev.phase === 'pick') { if (this.app.onPick && (this.cfg.mode === 'match' || this.cfg.mode === 'mp')) this.app.onPick(this, ev); }
    else if (ev.phase === 'prep') {
      au.stinger('prep');
      hud.banner('PREPARATION PHASE', role === 0 ? 'SCOUT WITH YOUR DRONE - FIND THE RELAY CORE' : 'REINFORCE AND BARRICADE ' + m.site.name, 4, '#7fe0ff');
      if (this.app.onRoundStart) this.app.onRoundStart(this);
    } else if (ev.phase === 'action') {
      au.stinger('roundStart');
      hud.banner(role === 0 ? 'ATTACK' : 'DEFEND', role === 0 ? (this.siteKnown ? 'PLANT THE SPIKE IN ' + m.site.name : 'FIND THE RELAY CORE, PLANT THE SPIKE') + ' OR ELIMINATE ALL DEFENDERS' : 'PROTECT THE RELAY CORE IN ' + m.site.name, 4, role === 0 ? '#ffb347' : '#7fe0ff');
      if (m.cfg.prepTime <= 0 && this.app.onRoundStart) this.app.onRoundStart(this);
    }
  }

  _onRoundEnd(ev) {
    const p = this.local, won = p && ev.winRole === p.team;
    this.audio.stinger(won ? 'roundWin' : 'roundLose');
    this.hud.banner(won ? 'ROUND WON' : 'ROUND LOST', ev.reason + '   ' + ev.score[0] + ' : ' + ev.score[1], 5, won ? '#7dffa8' : '#ff6a5a');
    const st = this.settings.data.stats; st.rounds++; if (won) st.roundsWon++;
    this.flushStats();
  }

  flushStats() {
    const st = this.settings.data.stats, s = this.stats;
    st.shots += s.shots; st.hits += s.hits; st.kills += s.kills; st.deaths += s.deaths; st.headshots += s.headshots;
    this.totals = this.totals || { shots: 0, hits: 0, kills: 0, deaths: 0, headshots: 0 };
    for (const k in s) { this.totals[k] += s[k]; s[k] = 0; }
    this.settings.save();
  }

  _finishMatch() {
    const m = this.match, p = this.local;
    this.flushStats();
    const st = this.settings.data.stats;
    const won = m.winner === (p ? p.side : 0), draw = m.winner === -2;
    if (this.cfg.mode !== 'bench') { st.matches++; if (draw) st.draws++; else if (won) st.wins++; else st.losses++; this.settings.save(); }
    this.audio.stinger(won ? 'matchWin' : 'matchLose');
    if (this.onEnd) this.onEnd({ won, draw, score: m.score.slice(), history: m.history, totals: this.totals });
  }

  // world -> screen (css pixels). Returns false when behind the camera.
  project(x, y, z, out) {
    _v.set(x, y, z).project(this.engine.camera);
    const us = this.engine.uiScale || 1;
    out.x = (_v.x * 0.5 + 0.5) * this.engine.cssW / us; out.y = (-_v.y * 0.5 + 0.5) * this.engine.cssH / us; out.behind = _v.z > 1;
    return !out.behind;
  }

  setPaused(v) { this.paused = v; }

  dispose() {
    this.loaded = false;
    if (this.training) this.training.dispose();
    for (const c of this.chars.values()) { this.engine.scene.remove(c.view.root); c.view.dispose(); }
    this.chars.clear();
    if (this.viewmodel) this.viewmodel.dispose();
    if (this.entities) this.entities.dispose();
    if (this.fx) this.fx.dispose();
    if (this.mapView) this.mapView.dispose();
    this.audio.ambience(null);
    this.engine.setFlash(0); this.engine.setTint(0, 0, 0, 0); this.engine.setDesat(0);
    this.sim = null;
  }
}
void E;
