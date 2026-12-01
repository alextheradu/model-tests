// Training facility logic: weapon range targets and statistics, aim trainer
// drills, destruction lab, combat arena bots and the villa practice scenarios.
// Uses the same sim (gunplay, movement, destruction, damage) as matches.
import * as THREE from 'three';
import { Brain } from '../sim/bot.js';
import { OPERATORS, DEFENDERS, ABILITIES, GADGETS } from '../sim/operators.js';
import { F_BULLET } from '../sim/world.js';
import { randomLoadout } from '../sim/match.js';
import { GeoBatch, Shape } from '../view/geo.js';
import { setBake } from '../view/materials.js';

const E = { x: 0, y: 0, z: 0 }, Dv = { x: 0, y: 0, z: 0 };
const DIFFS = ['beginner', 'normal', 'advanced', 'expert'];
const BEHAVE = ['PATROL', 'STATIONARY', 'AGGRESSIVE', 'PASSIVE'];
const AIM = {
  beginner: { r: 0.3, life: 3.0, speed: 2.2 }, normal: { r: 0.22, life: 2.0, speed: 3.4 },
  advanced: { r: 0.16, life: 1.4, speed: 4.6 }, expert: { r: 0.11, life: 1.0, speed: 6.0 },
};
const DRILLS = { flick: { name: 'FLICK', time: 30 }, track: { name: 'TRACKING', time: 30 }, switch: { name: 'TARGET SWITCH', time: 30 }, react: { name: 'REACTION', time: 0 }, speed: { name: 'SPEED RUN', time: 60 } };

export class Training {
  constructor(game, cfg) {
    this.game = game; this.sim = game.sim; this.cfg = cfg; this.settings = game.settings;
    const sim = this.sim, st = this.settings.data, map = sim.map;
    this.isRange = map.id === 'range';
    this.opts = { ...st.training };
    sim.mode = this; // lets the sim ask us about interactions (none) and stepping
    this.group = new THREE.Group(); game.engine.scene.add(this.group);
    // player
    const op = cfg.operator || st.prefs.attacker;
    const p = this.player = sim.addSoldier(0, op, st.playerName || 'YOU', false);
    const lo = this.settings.loadout(op);
    p.setLoadout(lo.primary, lo.secondary, lo.attP, lo.attS); p.resetForRound();
    const sp = this.isRange ? map.spawns[0][0] : map.spawns[0][(Math.random() * map.spawns[0].length) | 0];
    sim.placeSoldier(p, { x: sp.x, y: sp.y, z: sp.z, yaw: this.isRange ? 0 : sp.yaw });
    this.applyRules();
    // stats
    this.range = { shots: 0, hits: 0, head: 0, dmg: 0, t0: 0, tLast: 0, dist: st.training.targetDist || 15, moving: true, speed: st.training.targetSpeed || 1.5, pattern: [], best: 0 };
    this.arena = { n: st.training.bots || 3, diff: st.training.botDifficulty || 'normal', behave: 0, bots: [], active: false, kills: 0, deaths: 0, shots: 0, hits: 0, instant: true };
    this.aim = { drill: null, diff: 'normal', t: 0, score: 0, hits: 0, misses: 0, targets: [], state: 'idle', reactT: 0, reactList: [], onT: 0, totT: 0, lastHitT: 0, sumMs: 0, result: null };
    this.targets = []; this.textT = 0; this.respawnT = 0;
    if (this.isRange) this._buildRange();
    else this._scenario(cfg.scenario || 'roam');
    this.banner = null;
  }

  // sim.mode hooks
  step() { }
  frozen() { return false; }

  applyRules(o) {
    if (o) { Object.assign(this.opts, o); Object.assign(this.settings.data.training, o); this.settings.save(); }
    const r = this.sim.rules, t = this.opts;
    r.infiniteAmmo = !!t.infiniteAmmo; r.infiniteHealth = !!t.infiniteHealth; r.noReload = !!t.noReload;
    r.infiniteGadgets = true; r.anyBarricade = true; r.fastUse = true; r.friendlyFire = false;
    for (const b of (this.arena ? this.arena.bots : [])) if (b.brain) b.brain.holdStill = !t.enemyMove || this.arena.behave === 1;
  }

  // Swap operator / weapons instantly (loadout UI).
  setLoadout(opId) {
    const p = this.player, sim = this.sim, lo = this.settings.loadout(opId);
    const pos = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    p.opId = opId; p.op = OPERATORS[opId];
    p.setLoadout(lo.primary, lo.secondary, lo.attP, lo.attS); p.resetForRound();
    sim.placeSoldier(p, pos);
    sim.world.emit('respawn', { id: p.id, opId, team: p.team });
    this.resetRangeStats();
  }

  // ------------------------------------------------------------ range targets
  _mkTarget(kind, x, y, z, o = {}) {
    const sim = this.sim, w = sim.world, mats = this.game.app.materials;
    const t = { kind, x, y, z, bx: x, hp: 100, down: 0, cols: [], lane: o.lane, vx: 0, moving: !!o.moving, phase: Math.random() * 6, mesh: new THREE.Group(), fall: 0, hits: 0 };
    const b = new GeoBatch(), s = new Shape(b);
    if (kind === 'sil') {
      // steel silhouette on a hinged stand
      s.rbox('target_paper', 0, 1.12, 0, 0.46, 0.76, 0.02, 0.004); s.rbox('target_paper', 0, 1.62, 0, 0.21, 0.24, 0.02, 0.004);
      s.cyl('plastic_black', 0, 1.2, 0.012, 0.16, 0.004, { axis: 'z', seg: 20 }); s.cyl('target_paper', 0, 1.2, 0.014, 0.1, 0.004, { axis: 'z', seg: 20 }); s.cyl('plastic_red', 0, 1.2, 0.016, 0.04, 0.004, { axis: 'z', seg: 14 });
      s.cyl('plastic_red', 0, 1.63, 0.012, 0.045, 0.004, { axis: 'z', seg: 14 });
      s.box('metal_dark', 0, 0.38, -0.02, 0.05, 0.76, 0.03);
      const g = b.buildDynamic(mats, 'tgt', { own: true }); t.plate = g; t.mesh.add(g);
      const b2 = new GeoBatch(), s2 = new Shape(b2); s2.rbox('metal_dark', 0, 0.03, 0, 0.5, 0.06, 0.34, 0.01); s2.cyl('hazard', 0, 0.07, 0.1, 0.03, 0.44, { axis: 'x' });
      t.mesh.add(b2.buildDynamic(mats, 'tgtbase', { own: true }));
      const mk = (y0, y1, hw, head) => { const ref = { onShot: (sm, dmg, by, px, py, pz, dist, o2) => this._targetHit(t, head, dmg, by, px, py, pz, dist, o2) }; const c = w.addBox(x - hw, y + y0, z - 0.03, x + hw, y + y1, z + 0.03, 'metal', F_BULLET, { kind: 'gadget', ref }); c.hw = hw; c.y0 = y0; c.y1 = y1; t.cols.push(c); };
      mk(0.74, 1.5, 0.23, false); mk(1.5, 1.74, 0.105, true);
    } else if (kind === 'board') {
      s.rbox('target_paper', 0, 1.6, 0, 2.2, 2.6, 0.03, 0.004);
      for (let i = 1; i <= 4; i++) { s.box('plastic_grey', 0, 0.3 + i * 0.52, 0.017, 2.2, 0.004, 0.002); s.box('plastic_grey', -1.1 + i * 0.44, 1.6, 0.017, 0.004, 2.6, 0.002); }
      s.cyl('plastic_red', 0, 1.2, 0.018, 0.035, 0.004, { axis: 'z', seg: 12 });
      s.box('metal_dark', -1.0, 0.15, -0.03, 0.06, 0.3, 0.06); s.box('metal_dark', 1.0, 0.15, -0.03, 0.06, 0.3, 0.06);
      t.mesh.add(b.buildDynamic(mats, 'board', { own: true }));
      const ref = { onShot: (sm, dmg, by, px, py, pz) => { this._boardHit(t, px, py); return false; } };
      t.cols.push(w.addBox(x - 1.1, y + 0.3, z - 0.03, x + 1.1, y + 2.9, z + 0.03, 'wood', F_BULLET, { kind: 'gadget', ref }));
    } else {
      // aim trainer orb
      const r = o.r || 0.2;
      const m = new THREE.Mesh(Training.orbGeo || (Training.orbGeo = new THREE.SphereGeometry(1, 20, 14)), new THREE.MeshBasicMaterial({ color: o.color || 0xff7a1a, toneMapped: false }));
      m.scale.setScalar(r); t.mesh.add(m); t.r = r; t.orb = m; t.born = this.sim.time; t.life = o.life || 0;
      const ref = { onShot: (sm, dmg, by) => { if (by === this.player) this._orbHit(t); return true; } };
      const h = r * 0.82; t.cols.push(w.addBox(x - h, y - h, z - h, x + h, y + h, z + h, 'electronics', F_BULLET, { kind: 'gadget', ref }));
      t.vz = 0; t.vy = 0; t.turnT = 0;
    }
    t.mesh.position.set(x, y, z);
    this.group.add(t.mesh); this.targets.push(t);
    const mlist = []; t.mesh.traverse(q => { if (q.isMesh && q.material.userData.uBake) mlist.push(q.material); });
    const p = this.game.mapView.lightAt(x, y + 1, z); for (const m of mlist) setBake(m, p.r * 1.5 + 0.1, p.g * 1.5 + 0.1, p.b * 1.5 + 0.1, 0.3);
    return t;
  }

  _rmTarget(t) {
    for (const c of t.cols) this.sim.world.removeCollider(c);
    this.group.remove(t.mesh);
    t.mesh.traverse(o => { if (o.geometry && o.geometry !== Training.orbGeo) o.geometry.dispose(); if (o.isMesh && o.material.dispose) o.material.dispose(); });
    const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1);
    t.dead = true;
  }

  _moveTarget(t, x, y, z) {
    t.x = x; t.y = y; t.z = z; t.mesh.position.set(x, y, z);
    const w = this.sim.world;
    for (const c of t.cols) {
      if (t.kind === 'sil') w.moveCollider(c, x - c.hw, y + c.y0, z - 0.03, x + c.hw, y + c.y1, z + 0.03);
      else if (t.kind === 'orb') { const h = t.r * 0.82; w.moveCollider(c, x - h, y - h, z - h, x + h, y + h, z + h); }
      else w.moveCollider(c, x - 1.1, y + 0.3, z - 0.03, x + 1.1, y + 2.9, z + 0.03);
    }
  }

  _buildRange() {
    const mk = this.sim.map.markers, R = this.range;
    for (const t of this.targets.slice()) if (t.kind !== 'orb') this._rmTarget(t);
    const z = mk.lineZ - R.dist;
    this.rangeTargets = [];
    for (let i = 1; i < mk.lanes.length; i++) this.rangeTargets.push(this._mkTarget('sil', mk.lanes[i], 0, z, { lane: i }));
    if (R.moving) for (let k = 0; k < 2; k++) { const t = this._mkTarget('sil', -2 + k * 4, 0, z - 2.5 - k * 1.5, { moving: true }); t.dir = k ? -1 : 1; this.rangeTargets.push(t); }
    this.board = this._mkTarget('board', mk.lanes[0], 0, mk.lineZ - 10);
    this._rangeText();
  }

  resetRangeStats() { const R = this.range; R.shots = R.hits = R.head = R.dmg = 0; R.t0 = 0; R.pattern.length = 0; this._rangeText(); if (this.game.fx) this.game.fx.decals.clear(); }

  _targetHit(t, head, dmg, by, px, py, pz, dist, o) {
    if (by !== this.player) return true;
    const R = this.range, w = by.weapon, st = w.stats;
    const fall = dist <= st.range0 ? 1 : dist >= st.range1 ? st.def.minDmg : 1 - (1 - st.def.minDmg) * (dist - st.range0) / (st.range1 - st.range0);
    let d = dmg * fall * (head ? (st.def.pellets > 1 ? 1.5 : 50) : 1);
    d = Math.min(d, head && st.def.pellets === 1 ? 100 : d);
    R.hits++; if (head) R.head++; R.dmg += Math.round(d); R.tLast = this.sim.time; if (!R.t0) R.t0 = this.sim.time;
    this.game.hud.hitmarker(head, t.hp - d <= 0, Math.round(d));
    this.game.audio.play(head ? 'headshot' : 'hitmarker', { vol: 0.7 });
    this.game.hud.damageNumber(px, py, pz, Math.round(d), head);
    if (t.down <= 0) { t.hp -= d; if (t.hp <= 0) { t.down = 1.4; t.hp = 100; this.game.audio.play('melee_hit', { x: t.x, y: 1.2, z: t.z, vol: 0.6 }); } }
    return true;
  }

  _boardHit(t, px, py) {
    const R = this.range;
    R.pattern.push([px - t.x, py - 1.2, this.sim.time]); if (R.pattern.length > 60) R.pattern.shift();
    R.hits++; if (!R.t0) R.t0 = this.sim.time; R.tLast = this.sim.time;
  }

  _rangeText() {
    if (!this.isRange) return;
    const R = this.range, mv = this.game.mapView;
    const acc = R.shots ? Math.round(100 * Math.min(1, R.hits / R.shots)) : 0;
    const span = Math.max(0.25, R.tLast - R.t0), dps = R.dmg && span > 0.3 ? Math.round(R.dmg / span) : 0;
    mv.setPanelText('r_board', `ACC ${acc}%   DMG ${R.dmg}   DPS ${dps}`, `SHOTS ${R.shots}   HITS ${R.hits}   HEADSHOTS ${R.head}   TARGETS ${R.dist} M`, '#7dffa8');
    mv.setPanelText('r_move', 'MOVING TARGETS', R.moving ? 'ON' : 'OFF', R.moving ? '#7dffa8' : '#ff8a6a');
    mv.setPanelText('r_speed', 'TARGET SPEED', R.speed.toFixed(1) + ' M/S');
    mv.setPanelText('r_dist_minus', 'DISTANCE -5 M', R.dist + ' M'); mv.setPanelText('r_dist_plus', 'DISTANCE +5 M', R.dist + ' M');
  }

  // ------------------------------------------------------------ aim trainer
  startDrill(name) {
    this.stopDrill(false);
    const A = this.aim; A.drill = name; A.t = 0; A.score = 0; A.hits = 0; A.misses = 0; A.state = 'run'; A.onT = 0; A.totT = 0; A.sumMs = 0; A.reactList = []; A.result = null; A.lastHitT = this.sim.time; A.shots = 0;
    const d = AIM[A.diff];
    if (name === 'flick') this._orb(d);
    else if (name === 'track') { const t = this._orb({ r: d.r * 1.25, life: 0 }, 0x35c8ff); t.track = true; }
    else if (name === 'switch') for (let i = 0; i < 3; i++) this._orb({ r: d.r, life: 0 });
    else if (name === 'speed') { this._orb(d); this._orb(d); }
    else if (name === 'react') { A.state = 'wait'; A.reactT = this.sim.time + 1.2 + Math.random() * 2.2; }
    this.game.audio.stinger('roundStart');
    this.game.hud.banner(DRILLS[name].name, 'DIFFICULTY ' + A.diff.toUpperCase(), 1.6, '#7fe0ff');
    this._aimText();
  }

  stopDrill(finish) {
    const A = this.aim;
    for (const t of this.targets.slice()) if (t.kind === 'orb') this._rmTarget(t);
    if (finish && A.drill) {
      const acc = A.shots ? Math.round(100 * Math.min(1, A.hits / A.shots)) : 0;
      let score = A.score, extra = { acc, hits: A.hits, misses: A.misses };
      if (A.drill === 'track') { const pct = A.totT > 0 ? A.onT / A.totT : 0; score = Math.round(pct * 1000); extra.onTarget = Math.round(pct * 100); }
      if (A.drill === 'react') { const l = A.reactList; const avg = l.length ? l.reduce((a, b) => a + b, 0) / l.length : 999; score = Math.round(100000 / Math.max(80, avg)); extra.avgMs = Math.round(avg); extra.bestMs = Math.round(Math.min(...l, 9999)); }
      else if (A.hits) extra.avgMs = Math.round(A.sumMs / A.hits);
      const key = 'aim_' + A.drill + '_' + A.diff;
      const best = this.settings.record(key, score, extra);
      A.result = { drill: A.drill, score, extra, best, record: this.settings.data.stats.training[key] };
      this.game.audio.stinger(best ? 'roundWin' : 'prep');
      this.game.hud.banner(best ? 'NEW PERSONAL BEST' : 'DRILL COMPLETE', DRILLS[A.drill].name + '   SCORE ' + score + (extra.avgMs ? '   AVG ' + extra.avgMs + ' MS' : '') + '   ACC ' + acc + '%', 4, best ? '#7dffa8' : '#7fe0ff');
    }
    A.drill = null; A.state = 'idle';
    this._aimText();
  }

  _orb(d, color) {
    const a = this.sim.map.markers.aim; if (!a) return null;
    const near = this.aim.drill === 'react';
    const x = near ? a.x0 + 2 : a.x0 + Math.random() * (a.x1 - a.x0), y = near ? 1.6 + (Math.random() - 0.5) * 0.8 : a.y0 + Math.random() * (a.y1 - a.y0), z = near ? (Math.random() - 0.5) * 5 : a.z0 + Math.random() * (a.z1 - a.z0);
    return this._mkTarget('orb', x, y, z, { r: d.r, life: d.life, color });
  }

  _orbHit(t) {
    if (t.dead) return;
    const A = this.aim, now = this.sim.time, d = AIM[A.diff];
    if (t.track) { A.hits++; return; }
    const ms = (now - Math.max(t.born, A.lastHitT)) * 1000;
    A.hits++; A.sumMs += ms; A.lastHitT = now;
    A.score += Math.round(100 + Math.max(0, 600 - ms) * 0.25);
    this.game.fx.sparks(t.x, t.y, t.z, 5, 0xffa040); this.game.audio.play('mark', { vol: 0.7 });
    this._rmTarget(t);
    if (A.drill === 'react') { A.reactList.push((now - t.born) * 1000); this.game.hud.notice(Math.round((now - t.born) * 1000) + ' MS'); if (A.reactList.length >= 8) { this.stopDrill(true); return; } A.state = 'wait'; A.reactT = now + 1.0 + Math.random() * 2.4; return; }
    if (A.drill === 'switch') { if (!this.targets.some(q => q.kind === 'orb')) { A.score += 150; for (let i = 0; i < 3; i++) this._orb({ r: d.r, life: 0 }); } return; }
    this._orb(d);
  }

  _aimText() {
    if (!this.isRange) return;
    const A = this.aim, mv = this.game.mapView;
    const key = A.drill ? 'aim_' + A.drill + '_' + A.diff : null, rec = key && this.settings.data.stats.training[key];
    if (A.drill) mv.setPanelText('a_board', `${DRILLS[A.drill].name}   SCORE ${A.score}`, DRILLS[A.drill].time ? `TIME ${Math.max(0, DRILLS[A.drill].time - A.t).toFixed(0)} S   HITS ${A.hits}   MISSES ${A.misses}${rec ? '   BEST ' + rec.score : ''}` : `TRIAL ${A.reactList.length + 1} / 8`, '#ffb347');
    else if (A.result) mv.setPanelText('a_board', `${DRILLS[A.result.drill].name}   SCORE ${A.result.score}`, `${A.result.best ? 'NEW PERSONAL BEST' : 'BEST ' + A.result.record.score}   ACC ${A.result.extra.acc}%`, '#7dffa8');
    else mv.setPanelText('a_board', 'AIM TRAINER', 'SELECT A DRILL   DIFFICULTY ' + A.diff.toUpperCase());
    mv.setPanelText('a_diff', 'DIFFICULTY', A.diff.toUpperCase());
  }

  // ------------------------------------------------------------ combat arena / scenarios
  _spawnBot(i, area) {
    const sim = this.sim, A = this.arena;
    const op = DEFENDERS[(Math.random() * DEFENDERS.length) | 0];
    const s = sim.addSoldier(1, op, 'TARGET-' + (i + 1), true);
    const lo = randomLoadout(op, sim.rng); s.setLoadout(lo.primary, lo.secondary, lo.attP, lo.attS); s.resetForRound();
    s.brain = new Brain(sim, s, A.diff);
    s.brain.area = area || null;
    this._placeBot(s);
    A.bots.push(s);
    return s;
  }
  _placeBot(s) {
    const sim = this.sim, A = this.arena, p = this.player;
    let sp = null;
    if (this.isRange) { const list = sim.map.spawns[1]; for (let k = 0; k < 8; k++) { const c = list[(Math.random() * list.length) | 0]; if (Math.hypot(c.x - p.x, c.z - p.z) > 8) { sp = c; break; } sp = c; } }
    else { for (let k = 0; k < 12; k++) { const r = sim.map.rooms[(Math.random() * sim.map.rooms.length) | 0]; const n = sim.nav.randomIn(r.x0 + 0.6, r.z0 + 0.6, r.x1 - 0.6, r.z1 - 0.6, r.y, sim.rng); if (n >= 0 && Math.hypot(sim.nav.X[n] - p.x, sim.nav.Z[n] - p.z) > 10) { sp = { x: sim.nav.X[n], y: sim.nav.Y[n], z: sim.nav.Z[n] }; break; } } if (!sp) sp = sim.map.sites[0]; }
    s.resetForRound(); if (s.brain) { const ar = s.brain.area; s.brain.reset(); s.brain.area = ar; this._behave(s); }
    sim.placeSoldier(s, { x: sp.x, y: sp.y, z: sp.z, yaw: Math.random() * 6.28 });
    sim.world.emit('respawn', { id: s.id, opId: s.opId, team: 1 });
  }
  _behave(s) {
    const A = this.arena, b = s.brain; if (!b) return;
    b.setDifficulty(A.diff);
    b.holdStill = A.behave === 1 || !this.opts.enemyMove; b.hunt = A.behave === 2 ? this.player : null; b.passive = A.behave === 3;
  }
  deployBots() {
    this.clearBots();
    const A = this.arena, mk = this.sim.map.markers;
    const area = this.isRange ? { x0: mk.arena.x0, z0: mk.arena.z0, x1: mk.arena.x1, z1: mk.arena.z1, y: 0 } : null;
    for (let i = 0; i < A.n; i++) this._spawnBot(i, area);
    A.active = true; A.kills = A.deaths = A.shots = A.hits = 0;
    this.game.syncChars(false);
    this.game.audio.stinger('roundStart');
    this._arenaText();
  }
  clearBots() {
    const A = this.arena, sim = this.sim;
    for (const s of A.bots) sim.removeSoldier(s);
    A.bots.length = 0; A.active = false;
    this.game.syncChars(false);
    this._arenaText();
  }
  _arenaText() {
    if (!this.isRange) return;
    const A = this.arena, mv = this.game.mapView;
    mv.setPanelText('c_bots', 'ENEMY COUNT', String(A.n)); mv.setPanelText('c_diff', 'DIFFICULTY', A.diff.toUpperCase()); mv.setPanelText('c_behave', 'BEHAVIOUR', BEHAVE[A.behave]);
    mv.setPanelText('c_respawn', 'ENEMY RESPAWN', A.instant ? 'INSTANT' : 'OFF');
    const acc = A.shots ? Math.round(100 * Math.min(1, A.hits / A.shots)) : 0;
    mv.setPanelText('c_board', A.active ? `ELIMINATIONS ${A.kills}   DEATHS ${A.deaths}` : 'COMBAT ARENA', A.active ? `ACCURACY ${acc}%   ENEMIES ${A.bots.filter(b => b.alive).length} / ${A.n}   ${A.diff.toUpperCase()}` : 'DEPLOY ENEMIES TO BEGIN', A.active ? '#ffb347' : '#7fe0ff');
  }
  _scenario(name) {
    // practice inside the competitive map
    this.scenario = name;
    const A = this.arena;
    A.behave = name === 'hunt' ? 2 : 0;
    if (name !== 'roam') this.deployBots();
  }

  // ------------------------------------------------------------ panels
  usePanel(id) {
    const R = this.range, A = this.arena, M = this.aim, mk = this.sim.map.markers, app = this.game.app;
    switch (id) {
      case 'r_dist_minus': R.dist = Math.max(mk.rangeMin, R.dist - 5); this._buildRange(); break;
      case 'r_dist_plus': R.dist = Math.min(mk.rangeMax, R.dist + 5); this._buildRange(); break;
      case 'r_move': R.moving = !R.moving; this._buildRange(); break;
      case 'r_speed': R.speed = R.speed >= 4 ? 0.5 : R.speed + 0.5; this._rangeText(); break;
      case 'r_reset': this._buildRange(); if (this.game.fx) this.game.fx.decals.clear(); R.pattern.length = 0; break;
      case 'r_stats': this.resetRangeStats(); break;
      case 'r_weapon': case 'l_loadout': case 'd_op': if (app.openLoadout) app.openLoadout(); break;
      case 'l_settings': if (app.openTraining) app.openTraining(); break;
      case 'a_flick': this.startDrill('flick'); break; case 'a_track': this.startDrill('track'); break; case 'a_switch': this.startDrill('switch'); break;
      case 'a_react': this.startDrill('react'); break; case 'a_speed': this.startDrill('speed'); break;
      case 'a_diff': M.diff = DIFFS[(DIFFS.indexOf(M.diff) + 1) % 4]; this._aimText(); break;
      case 'a_stop': this.stopDrill(false); M.result = null; this._aimText(); break;
      case 'd_reset': this.resetEnvironment(); break;
      case 'c_bots': A.n = A.n >= 8 ? 1 : A.n + 1; this._arenaText(); break;
      case 'c_diff': A.diff = DIFFS[(DIFFS.indexOf(A.diff) + 1) % 4]; for (const b of A.bots) this._behave(b); this._arenaText(); break;
      case 'c_behave': A.behave = (A.behave + 1) % 4; for (const b of A.bots) this._behave(b); this._arenaText(); break;
      case 'c_start': this.deployBots(); break;
      case 'c_clear': this.clearBots(); break;
      case 'c_respawn': A.instant = !A.instant; this._arenaText(); break;
    }
    this.settings.data.training.targetDist = R.dist; this.settings.data.training.targetSpeed = R.speed; this.settings.data.training.bots = A.n; this.settings.data.training.botDifficulty = A.diff; this.settings.save();
  }

  resetEnvironment() { this.sim.resetEnvironment(); this.game.hud.notice('ENVIRONMENT RESET'); this.game.audio.ui('confirm'); }
  resetStats() { this.resetRangeStats(); const A = this.arena; A.kills = A.deaths = A.shots = A.hits = 0; this._arenaText(); }
  respawnPlayer() {
    const p = this.player, sim = this.sim, mk = sim.map.markers;
    p.resetForRound(); p.spawnProt = 1.5;
    const sp = this.isRange ? (this.arena.active && p.z > 4 ? { x: mk.arenaEntry[0], y: 0, z: mk.arenaEntry[1], yaw: Math.PI } : sim.map.spawns[0][0]) : sim.map.spawns[0][(Math.random() * sim.map.spawns[0].length) | 0];
    sim.placeSoldier(p, sp); sim.world.emit('respawn', { id: p.id, opId: p.opId, team: 0 });
  }

  // ------------------------------------------------------------ per-frame
  preStep(dt) {
    const sim = this.sim, p = this.player, R = this.range, now = sim.time;
    // moving range targets
    if (this.isRange) {
      for (const t of this.targets) {
        if (t.kind !== 'sil') continue;
        if (t.down > 0) { t.down -= dt; t.fall = Math.min(1, t.fall + dt * 7); for (const c of t.cols) c.enabled = false; if (t.down <= 0) for (const c of t.cols) c.enabled = true; }
        else t.fall = Math.max(0, t.fall - dt * 4);
        if (t.moving && t.down <= 0) { let x = t.x + t.dir * R.speed * dt; if (x > 6.2) { x = 6.2; t.dir = -1; } if (x < -4) { x = -4; t.dir = 1; } this._moveTarget(t, x, 0, t.z); }
        t.plate.rotation.x = -t.fall * 1.45;
      }
    }
    // aim drills
    const A = this.aim;
    if (A.drill) {
      const d = AIM[A.diff], a = sim.map.markers.aim;
      A.t += dt;
      if (A.drill === 'react') { if (A.state === 'wait' && now >= A.reactT) { A.state = 'go'; this._orb({ r: 0.2, life: 0 }, 0x7dff5a); this.game.audio.play('beep', {}); } }
      for (const t of this.targets.slice()) {
        if (t.kind !== 'orb') continue;
        if (t.life > 0 && now - t.born > t.life) { A.misses++; this._rmTarget(t); this._orb(d); continue; }
        if (t.track) {
          // unpredictable smooth wander inside the volume
          t.turnT -= dt; if (t.turnT <= 0) { t.turnT = 0.35 + Math.random() * 0.9; const ang = Math.random() * 6.283; t.tvz = Math.cos(ang) * d.speed; t.tvy = Math.sin(ang) * d.speed * 0.45; }
          t.vz += (t.tvz - t.vz) * Math.min(1, dt * 4); t.vy += (t.tvy - t.vy) * Math.min(1, dt * 4);
          let z = t.z + t.vz * dt, y = t.y + t.vy * dt;
          if (z < a.z0 || z > a.z1) { t.vz = -t.vz; t.tvz = -t.tvz; z = Math.max(a.z0, Math.min(a.z1, z)); } if (y < a.y0 || y > a.y1) { t.vy = -t.vy; t.tvy = -t.tvy; y = Math.max(a.y0, Math.min(a.y1, y)); }
          this._moveTarget(t, t.x, y, z);
          // time on target: is the crosshair on the orb?
          p.eye(E); p.dir(Dv);
          const mx = t.x - E.x, my = t.y - E.y, mz = t.z - E.z, bb = mx * Dv.x + my * Dv.y + mz * Dv.z, cc = mx * mx + my * my + mz * mz - t.r * t.r;
          const on = bb > 0 && bb * bb - cc >= 0;
          A.totT += dt; if (on) { A.onT += dt; A.score = Math.round(A.onT / A.totT * 1000); }
          t.orb.material.color.setHex(on ? 0x7dff5a : 0x35c8ff);
        }
      }
      if (DRILLS[A.drill] && DRILLS[A.drill].time && A.t >= DRILLS[A.drill].time) this.stopDrill(true);
    }
  }

  postStep(dt) {
    const sim = this.sim, p = this.player, A = this.arena, now = sim.time;
    // unlimited gadgets in training
    if (p.alive) { p.abilityUses = Math.max(p.abilityUses, ABILITIES[p.op.ability].uses); p.gadgetUses = Math.max(p.gadgetUses, GADGETS[p.op.gadget].uses); p.reinforcements = 9; p.drones = 2; if (p.abilityCd > 1.5) p.abilityCd = 1.5; }
    if (this.opts.infiniteHealth && p.alive) p.hp = 100;
    if (!p.alive) { this.respawnT += dt; if (this.respawnT > 1.6) { this.respawnT = 0; A.deaths++; this.respawnPlayer(); } }
    else if (p.y < -15) this.respawnPlayer();
    for (const b of A.bots) {
      if (!b.alive) { b.rt = (b.rt || 0) + dt; if (A.instant && b.rt > 2.2) { b.rt = 0; this._placeBot(b); } }
      else if (b.brain && b.brain.hunt && (sim.tick & 31) === 0) sim.report(1, p, 0.5);
    }
    this.textT -= dt;
    if (this.textT <= 0) { this.textT = 0.25; if (this.isRange) { this._rangeText(); if (this.aim.drill) this._aimText(); if (A.active) this._arenaText(); } }
  }

  viewUpdate() { }

  onEvent(ev) {
    const p = this.player, R = this.range, A = this.arena, M = this.aim;
    switch (ev.type) {
      case 'panel': if (ev.id === p.id) this.usePanel(ev.panel); break;
      case 'shot': if (ev.id === p.id) {
        const n = ev.pellets || 1;
        const room = this.sim.map.roomAt(p.x, p.y + 0.5, p.z);
        if (M.drill) { M.shots = (M.shots || 0) + 1; if (M.drill !== 'track') { /* misses are derived at the end */ } }
        if (A.active && (!this.isRange || (room && (room.name === 'COMBAT ARENA' || room.name === 'ARENA STAGING')))) A.shots += n;
        else if (!M.drill) { R.shots += n; if (!R.t0) R.t0 = this.sim.time; R.tLast = this.sim.time; }
        if (M.drill && M.drill !== 'track' && M.drill !== 'react') this._missCheck = { hits: M.hits, t: this.sim.time };
      } break;
      case 'kill': if (ev.attacker === p.id && ev.victim !== p.id) { A.kills++; this._arenaText(); } break;
      case 'envReset': break;
    }
    if (this._missCheck && ev.type === 'shot' && ev.id === p.id) { /* evaluated next frame */ }
  }

  onPlayerHit(ev) { const A = this.arena; if (A.active) A.hits++; }

  // Data for the HUD training widget.
  hudInfo() {
    const R = this.range, A = this.arena, M = this.aim, p = this.player;
    const room = this.sim.map.roomAt(p.x, p.y + 0.5, p.z), rn = room ? room.name : '';
    if (M.drill) {
      if (M.drill !== 'track') M.misses = Math.max(M.misses, (M.shots || 0) - M.hits);
      const d = DRILLS[M.drill];
      return { title: d.name + ' / ' + M.diff.toUpperCase(), big: String(M.score), lines: [d.time ? 'TIME ' + Math.max(0, d.time - M.t).toFixed(1) : 'TRIAL ' + (M.reactList.length + 1) + ' / 8', M.drill === 'track' ? 'ON TARGET ' + (M.totT ? Math.round(100 * M.onT / M.totT) : 0) + '%' : 'HITS ' + M.hits + '   MISSES ' + M.misses, M.drill === 'react' ? (M.state === 'wait' ? 'WAIT FOR THE TARGET...' : 'SHOOT!') : (M.hits ? 'AVG ' + Math.round(M.sumMs / M.hits) + ' MS' : '')] };
    }
    if (A.active && (!this.isRange || (rn === 'COMBAT ARENA' || rn === 'ARENA STAGING'))) return { title: this.isRange ? 'COMBAT ARENA' : 'PRACTICE: ' + (this.scenario || '').toUpperCase(), big: String(A.kills), lines: ['ELIMINATIONS', 'DEATHS ' + A.deaths + '   ACC ' + (A.shots ? Math.round(100 * Math.min(1, A.hits / A.shots)) : 0) + '%', 'ENEMIES ' + A.bots.filter(b => b.alive).length + ' / ' + A.n + '   ' + A.diff.toUpperCase()] };
    if (this.isRange && rn === 'WEAPON RANGE') {
      const span = Math.max(0.25, R.tLast - R.t0);
      return { title: 'WEAPON RANGE / ' + R.dist + ' M', big: (R.shots ? Math.round(100 * Math.min(1, R.hits / R.shots)) : 0) + '%', lines: ['ACCURACY', 'SHOTS ' + R.shots + '   HITS ' + R.hits + '   HS ' + R.head, 'DAMAGE ' + R.dmg + '   DPS ' + (R.dmg && span > 0.3 ? Math.round(R.dmg / span) : 0)], pattern: R.pattern };
    }
    if (this.isRange && rn === 'AIM ARENA' && M.result) return { title: DRILLS[M.result.drill].name + ' RESULT', big: String(M.result.score), lines: [M.result.best ? 'NEW PERSONAL BEST' : 'BEST ' + M.result.record.score, 'ACC ' + M.result.extra.acc + '%' + (M.result.extra.avgMs ? '   AVG ' + M.result.extra.avgMs + ' MS' : ''), 'USE A PANEL TO RESTART'] };
    return null;
  }

  dispose() {
    for (const t of this.targets.slice()) this._rmTarget(t);
    this.game.engine.scene.remove(this.group);
  }
}
