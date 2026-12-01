// Round-based 5v5 objective mode: UPLINK.
// Attackers must plant an intrusion spike in the room holding the relay core and
// keep it alive until the upload finishes; defenders stop them by elimination,
// by running the clock out, or by disabling a planted spike.
import { OPERATORS, ATTACKERS, DEFENDERS } from './operators.js';
import { WEAPONS, sanitizeAtt } from './weapons.js';
import { Brain, assignDefenderRoles, assignAttackerPlan } from './bot.js';
import { exitTool } from './gadgets.js';

export const DEFAULT_MATCH = {
  winRounds: 3, maxRounds: 5, swapEvery: 2, roundTime: 180, prepTime: 30, pickTime: 12, postTime: 7,
  plantTime: 5, defuseTime: 6, spikeTime: 40, respawn: false, respawnDelay: 5, difficulty: 'normal',
  teamSize: 5, enemySize: 5, playerSide: 0, firstAttack: 0, siteOrder: null,
};

const BOT_NAMES = ['Mako', 'Rook', 'Vesper', 'Dax', 'Juno', 'Orin', 'Pike', 'Sable', 'Tarn', 'Wren', 'Ash', 'Brix', 'Cole', 'Nyx', 'Reef', 'Holt', 'Ivo', 'Kestrel', 'Lark', 'Moss'];

export function randomLoadout(opId, rng) {
  const op = OPERATORS[opId];
  const p = op.primaries[(rng() * op.primaries.length) | 0], s = op.secondaries[(rng() * op.secondaries.length) | 0];
  const pick = (l) => l[(rng() * l.length) | 0];
  const att = (wid) => { const w = WEAPONS[wid]; return sanitizeAtt(wid, { sight: pick(w.sights.filter(x => x !== 'scope4')), barrel: pick(w.barrels), grip: pick(w.grips), under: 'none' }); };
  return { primary: p, secondary: s, attP: att(p), attS: att(s) };
}

export class Match {
  constructor(sim, cfg = {}) {
    this.sim = sim; sim.mode = this;
    this.cfg = { ...DEFAULT_MATCH, ...cfg };
    this.phase = 'idle'; this.timer = 0; this.round = 0; this.score = [0, 0];
    this.atkSide = this.cfg.firstAttack; this.site = null; this.lastSite = -1;
    this.spike = { planted: false, x: 0, y: 0, z: 0, t: 0, by: -1, done: false };
    this.over = false; this.winner = -1; this.history = [];
    this.prefs = new Map(); // soldier id -> {atk:{op,loadout}, def:{op,loadout}, group}
    this.playerReady = false;
    sim.onKill = (v, a) => this.onKill(v, a);
  }

  // side 0 / 1 are the two squads; which one attacks changes during the match.
  addPlayer(name, side) { const s = this.sim.addSoldier(side === this.atkSide ? 0 : 1, side === this.atkSide ? 'cinder' : 'bulwark', name, false); s.side = side; s.setLoadout(s.op.primaries[0], s.op.secondaries[0]); s.resetForRound(); this.prefs.set(s.id, { atk: null, def: null, group: 0 }); return s; }
  addBot(side, difficulty) {
    const used = new Set(this.sim.soldiers.map(s => s.name));
    let name = BOT_NAMES.find(n => !used.has(n)) || ('Bot' + this.sim.soldiers.length);
    const s = this.sim.addSoldier(side === this.atkSide ? 0 : 1, side === this.atkSide ? 'cinder' : 'bulwark', name, true);
    s.side = side; s.setLoadout(s.op.primaries[0], s.op.secondaries[0]); s.resetForRound(); s.brain = new Brain(this.sim, s, difficulty || this.cfg.difficulty);
    this.prefs.set(s.id, { atk: null, def: null, group: 0 });
    return s;
  }
  fillBots() {
    const count = [0, 0]; for (const s of this.sim.soldiers) count[s.side]++;
    const ps = this.cfg.playerSide;
    while (count[ps] < this.cfg.teamSize) { this.addBot(ps); count[ps]++; }
    while (count[1 - ps] < this.cfg.enemySize) { this.addBot(1 - ps); count[1 - ps]++; }
  }
  setPref(s, role, opId, loadout) { const p = this.prefs.get(s.id); p[role === 0 ? 'atk' : 'def'] = { op: opId, loadout }; }
  setSpawnGroup(s, g) { this.prefs.get(s.id).group = g; }

  roleOf(s) { return s.side === this.atkSide ? 0 : 1; }
  alive(role) { let n = 0; for (const s of this.sim.soldiers) if (s.team === role && s.alive) n++; return n; }

  start() { this.round = 0; this.score = [0, 0]; this.over = false; this.beginPick(); }

  beginPick() {
    const sim = this.sim, c = this.cfg;
    this.round++;
    if (this.round > 1 && c.swapEvery > 0 && (this.round - 1) % c.swapEvery === 0) this.atkSide = 1 - this.atkSide;
    // site selection: no immediate repeats
    const sites = sim.map.sites; let i;
    if (c.siteOrder) i = c.siteOrder[(this.round - 1) % c.siteOrder.length];
    else do { i = (sim.rng() * sites.length) | 0; } while (sites.length > 1 && i === this.lastSite);
    this.lastSite = i; this.site = sites[i];
    this.spike = { planted: false, x: 0, y: 0, z: 0, t: 0, by: -1, done: false };
    for (const s of sim.soldiers) { s.team = this.roleOf(s); if (s.tool) exitTool(sim, s); }
    this.phase = 'pick'; this.timer = c.pickTime; this.playerReady = false;
    sim.world.emit('phase', { phase: 'pick', round: this.round, site: this.site.id, time: this.timer, atkSide: this.atkSide });
    if (c.pickTime <= 0) this.beginRound();
  }

  ready() { this.playerReady = true; }

  beginRound() {
    const sim = this.sim, c = this.cfg, site = this.site;
    sim.resetEnvironment();
    sim.intel[0].clear(); sim.intel[1].clear();
    const atkGroupVotes = [0, 0, 0, 0];
    for (const s of sim.soldiers) if (!s.isBot && s.team === 0) atkGroupVotes[this.prefs.get(s.id).group]++;
    let atkGroup = atkGroupVotes.indexOf(Math.max(...atkGroupVotes));
    if (Math.max(...atkGroupVotes) === 0) atkGroup = (sim.rng() * 4) | 0;
    this.atkGroup = atkGroup;
    let ai = 0, di = 0;
    for (const s of sim.soldiers) {
      const role = s.team, pr = this.prefs.get(s.id);
      let pref = role === 0 ? pr.atk : pr.def;
      if (!pref || OPERATORS[pref.op].team !== role) {
        const list = role === 0 ? ATTACKERS : DEFENDERS;
        const op = list[(sim.rng() * list.length) | 0];
        pref = { op, loadout: randomLoadout(op, sim.rng) };
        if (s.isBot) { /* bots re-roll every side swap */ } else { if (role === 0) pr.atk = pref; else pr.def = pref; }
      }
      s.opId = pref.op; s.op = OPERATORS[pref.op];
      const lo = pref.loadout || randomLoadout(pref.op, sim.rng);
      s.setLoadout(lo.primary, lo.secondary, lo.attP, lo.attS);
      s.resetForRound();
      let sp;
      if (role === 0) { const g = sim.map.spawns[0].filter(q => q.group === (s.isBot ? atkGroup : pr.group)); sp = g[ai++ % g.length]; }
      else { const q = site.spawn[di++ % site.spawn.length]; sp = { x: q[0], y: site.y, z: q[1], yaw: sim.rng() * 6.28 }; }
      sim.placeSoldier(s, sp);
      sim.world.emit('respawn', { id: s.id, opId: s.opId, team: s.team });
    }
    assignDefenderRoles(sim, site); assignAttackerPlan(sim, site, atkGroup);
    this.phase = c.prepTime > 0 ? 'prep' : 'action';
    this.timer = c.prepTime > 0 ? c.prepTime : c.roundTime;
    sim.world.emit('phase', { phase: this.phase, round: this.round, site: site.id, time: this.timer, atkSide: this.atkSide });
  }

  // attackers are held at their spawn during the preparation phase (drones only)
  frozen(s) { return this.phase === 'pick' || this.phase === 'post' && false || (this.phase === 'prep' && s.team === 0); }

  inSite(x, y, z) { const r = this.site.room; return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y > r.y - 0.6 && y < r.y + 2.4; }

  interaction(sim, s, I) {
    if (this.phase !== 'action') return false;
    const sp = this.spike;
    if (s.team === 0 && !sp.planted && this.inSite(s.x, s.y, s.z) && s.onGround) { I.kind = 'plant'; I.dur = this.cfg.plantTime; I.label = 'PLANT INTRUSION SPIKE'; I.target = sp; return true; }
    if (s.team === 1 && sp.planted && !sp.done && Math.hypot(s.x - sp.x, s.z - sp.z) < 1.9 && Math.abs(s.y - sp.y) < 1.2) { I.kind = 'defuse'; I.dur = this.cfg.defuseTime; I.label = 'DISABLE SPIKE'; I.target = sp; return true; }
    return false;
  }

  completeInteraction(sim, s, kind) {
    const sp = this.spike;
    if (kind === 'plant' && !sp.planted && this.phase === 'action') {
      sp.planted = true; sp.t = 0; sp.by = s.id;
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      sp.x = s.x + fx * 0.55; sp.y = s.y; sp.z = s.z + fz * 0.55;
      if (sim.world.boxBlocked(sp.x - 0.15, sp.y + 0.05, sp.z - 0.15, sp.x + 0.15, sp.y + 0.4, sp.z + 0.15)) { sp.x = s.x; sp.z = s.z; }
      s.score += 150; this.timer = this.cfg.spikeTime;
      sim.world.emit('spike', { state: 'planted', x: sp.x, y: sp.y, z: sp.z, by: s.id, time: this.cfg.spikeTime });
      sim.noise(sp.x, sp.y + 0.5, sp.z, 60, null, 'spike');
    } else if (kind === 'defuse' && sp.planted && !sp.done) {
      sp.done = true; s.score += 200;
      sim.world.emit('spike', { state: 'disabled', x: sp.x, y: sp.y, z: sp.z, by: s.id });
      this.endRound(1, 'SPIKE DISABLED');
    }
  }

  onKill(v, a) {
    if (this.cfg.respawn && this.phase === 'action') v.respawnAt = this.sim.time + this.cfg.respawnDelay;
  }

  endRound(winRole, reason) {
    if (this.phase === 'post' || this.phase === 'over') return;
    const side = winRole === 0 ? this.atkSide : 1 - this.atkSide;
    this.score[side]++;
    this.history.push({ round: this.round, winRole, side, reason, site: this.site.name });
    this.phase = 'post'; this.timer = this.cfg.postTime; this.lastWin = { role: winRole, side, reason };
    this.sim.world.emit('roundEnd', { winRole, side, reason, score: this.score.slice(), round: this.round });
    for (const s of this.sim.soldiers) if (s.team === winRole) s.score += 50;
  }

  step(sim, dt) {
    const c = this.cfg;
    if (this.phase === 'idle' || this.phase === 'over') return;
    this.timer -= dt;
    if (this.phase === 'pick') {
      if (this.timer <= 0 || this.playerReady) this.beginRound();
    } else if (this.phase === 'prep') {
      if (this.timer <= 0) {
        this.phase = 'action'; this.timer = c.roundTime;
        for (const s of sim.soldiers) if (s.team === 0 && s.tool) exitTool(sim, s);
        sim.world.emit('phase', { phase: 'action', round: this.round, site: this.site.id, time: this.timer, atkSide: this.atkSide });
      }
    } else if (this.phase === 'action') {
      const sp = this.spike;
      if (c.respawn) {
        for (const s of sim.soldiers) if (!s.alive && s.respawnAt && sim.time >= s.respawnAt) {
          s.respawnAt = 0; const ammo = s.weapons.map(w => w.reserve);
          s.resetForRound(); void ammo; s.spawnProt = 2;
          let spn;
          if (s.team === 0) { const g = sim.map.spawns[0].filter(q => q.group === this.atkGroup); spn = g[(sim.rng() * g.length) | 0]; }
          else { const q = this.site.spawn[(sim.rng() * this.site.spawn.length) | 0]; spn = { x: q[0], y: this.site.y, z: q[1], yaw: 0 }; }
          sim.placeSoldier(s, spn); sim.world.emit('respawn', { id: s.id, opId: s.opId, team: s.team });
        }
      }
      const atk = this.alive(0), def = this.alive(1);
      if (sp.planted) {
        sp.t += dt;
        if (this.timer <= 0) { sp.done = true; sim.world.emit('spike', { state: 'complete', x: sp.x, y: sp.y, z: sp.z }); this.endRound(0, 'UPLINK COMPLETE'); }
        else if (def === 0 && !c.respawn) this.endRound(0, 'DEFENDERS ELIMINATED');
      } else {
        if (def === 0 && !c.respawn) this.endRound(0, 'DEFENDERS ELIMINATED');
        else if (atk === 0 && !c.respawn) this.endRound(1, 'ATTACKERS ELIMINATED');
        else if (this.timer <= 0) {
          // overtime while someone is planting
          let planting = false; for (const s of sim.soldiers) if (s.alive && s.useKind === 'plant') planting = true;
          if (!planting) this.endRound(1, 'TIME EXPIRED');
        }
      }
    } else if (this.phase === 'post') {
      if (this.timer <= 0) {
        const win = this.score[0] >= c.winRounds ? 0 : this.score[1] >= c.winRounds ? 1 : (this.round >= c.maxRounds ? (this.score[0] === this.score[1] ? -2 : this.score[0] > this.score[1] ? 0 : 1) : -1);
        if (win !== -1) { this.phase = 'over'; this.over = true; this.winner = win; sim.world.emit('matchEnd', { winner: win, score: this.score.slice(), history: this.history }); }
        else this.beginPick();
      }
    }
  }
}
