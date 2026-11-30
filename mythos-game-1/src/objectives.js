// Mission scripting: per-deck objective chains, world state changes when they
// complete, and the Director that paces pressure and voices ECHO.

import { DECKS, TAUNTS, TILE } from './core/config.js';

const SCRIPTS = [
  {
    title: 'RESTORE AUXILIARY POWER',
    steps(o, g) {
      const have = o.flags.cells + g.player.inv.cells;
      return [
        { text: `Recover 2 power cells  (${Math.min(2, have)} / 2)`, done: have >= 2 },
        { text: `Insert the cells into the aux generator  (${o.flags.cells} / 2)`, done: o.flags.cells >= 2 },
        { text: 'Route power at the generator terminal', done: !!o.flags.power },
        { text: 'Ride the lift down to the Research Labs', done: false },
        { text: 'Optional: security locker (red keycard in crew quarters)', done: !!g.player.inv.weapons.shotgun, optional: true },
      ];
    },
    targets(o, g) {
      const P = g.world.pop, have = o.flags.cells + g.player.inv.cells;
      if (have < 2) return g.pickups.list.filter((p) => p.kind === 'cell');
      if (o.flags.cells < 2) return [P.generator];
      if (!o.flags.power) return [P.breaker];
      return [P.elevator];
    },
  },
  {
    title: 'BREAK THE SECURITY LOCKDOWN',
    steps(o, g) {
      return [
        { text: 'Find the blue keycard in Xeno Containment', done: !!g.player.inv.keys.blue },
        { text: 'Override the lockdown in Security Control', done: !!o.flags.lockdown },
        { text: 'Ride the lift down to the Reactor', done: false },
        { text: 'Optional: armory keypad (code split across lab terminals)', done: !!g.player.inv.weapons.rifle, optional: true },
      ];
    },
    targets(o, g) {
      const P = g.world.pop;
      if (!g.player.inv.keys.blue) return g.pickups.list.filter((p) => p.kind === 'key_blue');
      if (!o.flags.lockdown) return [P.secterm];
      return [P.elevator];
    },
  },
  {
    title: 'REIGNITE THE REACTOR',
    steps(o) {
      return [
        { text: `Prime the coolant pumps  (${o.flags.pumps} / 3)`, done: o.flags.pumps >= 3 },
        { text: 'Run the ignition sequence at Reactor Control', done: !!o.flags.ignited },
        { text: 'Ride the lift up to the Command Spire', done: false },
      ];
    },
    targets(o, g) {
      const P = g.world.pop;
      if (o.flags.pumps < 3) return g.world.interactables.filter((i) => i.kind === 'pump' && !i.primed).map((i) => i.d);
      if (!o.flags.ignited) return [P.reactorTerm];
      return [P.elevator];
    },
  },
  {
    title: 'SILENCE ECHO',
    steps(o, g) {
      const b = g.boss, n = b ? 3 - b.nodesAlive : 3;
      return [
        { text: 'Reach the ECHO core chamber', done: !!o.flags.bossSeen },
        { text: `Destroy the relay nodes  (${n} / 3)`, done: n >= 3 },
        { text: 'Destroy the core', done: !!o.flags.bossDead },
        { text: 'Reach the escape pods before the station falls', done: false },
      ];
    },
    targets(o, g) {
      const P = g.world.pop;
      if (!o.flags.bossSeen) return [P.arena];
      if (!o.flags.bossDead) return g.boss ? g.boss.nodes.filter((n) => !n.dead).map((n) => n.d) : [];
      return P.pod ? [P.pod] : [];
    },
  },
];

export class Objectives {
  constructor(game) { this.game = game; this.flags = {}; this.deck = 0; this.timer = null; this.alarmT = 0; this.quakeT = 0; this.pending = []; }
  flag(k) { return this.flags[k] || 0; }
  start(deck, flags) {
    this.deck = deck; this.flags = Object.assign({ cells: 0, pumps: 0 }, flags || {}); this.timer = this.flags.timer ?? null; this.pending.length = 0;
    const g = this.game, w = g.world;
    // re-apply persisted world state
    if (this.flags.power) { w.setPower(true, true); this.unlock('power', true); }
    if (this.flags.lockdown) this.unlock('lockdown', true);
    if (this.flags.ignited) { w.setPower(true, true); if (w.reactorCore) w.reactorCore.ignite(true); this.unlock('reactor', true); }
    if (this.flags.bossDead) { this.unlock('boss', true); w.alarm = true; }
    this.syncLift(); this.refresh();
  }
  unlock(lock, silent) { for (const d of this.game.world.doors) if (d.lock === lock) d.unlock(silent); }
  syncLift() {
    const g = this.game, f = this.flags, ready = [f.power, f.lockdown, f.ignited, f.bossDead][this.deck];
    for (const it of g.world.interactables) { if (it.kind === 'elevator') it.setReady(!!ready); if (it.kind === 'pod') it.setReady(!!f.bossDead); }
  }
  refresh() { const s = SCRIPTS[this.deck]; this.game.hud.setObjective(s.title, s.steps(this, this.game)); }
  targets() { const t = SCRIPTS[this.deck].targets(this, this.game) || []; return t.filter(Boolean); }
  nextDeckName() { const d = DECKS[this.deck + 1]; return d ? d.name : 'ESCAPE'; }
  liftHint() { return ['Lift offline: restore auxiliary power first', 'Lift sealed: override the security lockdown', 'Lift offline: reignite the reactor', ''][this.deck]; }
  later(t, fn) { this.pending.push({ t, fn }); }

  onEvent(name, payload) {
    const g = this.game, f = this.flags, w = g.world, cfg = w.cfg;
    switch (name) {
      case 'pickup': if (payload.kind === 'cell' || payload.kind.startsWith('key_') || payload.kind.startsWith('weapon_')) { this.refresh(); g.audio.play('objective', { vol: 0.6 }); } break;
      case 'cell': f.cells++; this.refresh(); if (f.cells >= 2) { g.hud.notify('Generator primed: route power at the terminal', 'good'); w.pop.generator && (w.interactables.find((i) => i.kind === 'generator').light.intensity = 0.5); w.bakeLighting(); } g.checkpoint(); break;
      case 'breaker':
        f.power = 1; w.setPower(true); this.unlock('power'); this.syncLift(); g.audio.play('powerUp'); g.player.shake(0.5); g.hud.banner('POWER RESTORED', 'AUXILIARY GRID ONLINE  //  LIFT ACCESS GRANTED');
        this.later(3.5, () => { g.director.taunt('power'); const n = g.enemies.wave(cfg.reinforce); if (n) g.hud.notify('ECHO is routing units to your position', 'warn'); });
        this.refresh(); g.checkpoint(); break;
      case 'secterm':
        f.lockdown = 1; this.unlock('lockdown'); this.syncLift(); g.audio.play('powerUp', { vol: 0.5 }); g.hud.banner('LOCKDOWN LIFTED', 'LIFT ACCESS GRANTED'); w.surge = 1.6; g.audio.play('alarm');
        this.later(2.5, () => { g.director.taunt('deck'); const n = g.enemies.wave(cfg.reinforce); if (n) g.hud.notify('Security breach detected: hunters inbound', 'warn'); });
        this.refresh(); g.checkpoint(); break;
      case 'pump':
        f.pumps++; this.refresh(); g.hud.notify(`Coolant pump primed  (${f.pumps} / 3)`, 'good'); g.audio.play('objective');
        this.later(1.5, () => g.enemies.wave(f.pumps === 3 ? { crawler: 2, drone: 2 } : { crawler: 2, drone: 1 }));
        g.checkpoint(); break;
      case 'reactorterm':
        f.ignited = 1; w.reactorCore.ignite(); w.setPower(true); w.bakeLighting(); this.unlock('reactor'); this.syncLift(); g.audio.play('powerUp'); g.player.shake(0.8); g.postfx.state.glitch = 0.6;
        g.hud.banner('REACTOR ONLINE', 'MAIN POWER RESTORED  //  COMMAND LIFT UNLOCKED');
        this.later(4, () => { g.director.taunt('power'); g.enemies.wave(cfg.reinforce); });
        this.refresh(); g.checkpoint(); break;
      case 'elevator': g.descend(); break;
      case 'kill': if (this.deck === 3) this.refresh(); break;
      case 'bossDead':
        f.bossDead = 1; this.unlock('boss'); this.syncLift(); w.alarm = true; this.timer = 150; g.audio.setMusic('boss'); g.audio.setIntensity(1);
        g.hud.banner('ORBITAL DECAY', 'THE STATION IS COMING APART  //  REACH THE ESCAPE PODS');
        this.later(2, () => g.enemies.wave({ crawler: 2, drone: 2 }));
        this.refresh(); g.checkpoint(); break;
      case 'pod': this.timer = null; g.hud.setTimer(null); g.startEnding(); break;
      case 'doorUnlocked': case 'container': case 'log': this.refresh(); break;
    }
  }

  update(dt) {
    const g = this.game, w = g.world;
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); } }
    if (this.deck === 3) {
      if (g.boss && g.boss.active && !this.flags.bossSeen) { this.flags.bossSeen = 1; this.refresh(); }
      if (g.boss && g.boss.active) { const n = g.boss.nodesAlive; if (n !== this.lastNodes) { this.lastNodes = n; this.refresh(); } }
    }
    if (this.timer != null) {
      this.timer -= dt; this.flags.timer = this.timer; g.hud.setTimer(this.timer);
      this.alarmT -= dt; if (this.alarmT <= 0) { this.alarmT = 0.95; g.audio.play('alarm', { vol: 0.7 }); }
      this.quakeT -= dt;
      if (this.quakeT <= 0) {
        this.quakeT = 1.2 + Math.random() * 3.2; const p = g.player.pos, a = Math.random() * 6.28, d = 5 + Math.random() * 12;
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        if (w.tileAt(x, z) !== 0) { const h = w.heightAt(x, z), pos = { x, y: Math.random() < 0.5 ? h - 0.3 : 0.4, z }; g.fx.explosion(pos, 2 + Math.random() * 2, 0xff7a30); g.audio.play('explosion', { pos, vol: 0.7 }); if (Math.random() < 0.5) w.emitters.push({ kind: 'fire', x, y: 0.15, z }); }
        g.player.shake(0.3 + Math.random() * 0.3);
      }
      if (this.timer <= 0) { this.timer = null; g.hud.setTimer(null); g.fx.explosion(g.player.eye, 9, 0xffffff); g.audio.play('explosion'); g.player.hp = 0; g.player.dead = true; g.player.deadT = 0; g.onPlayerDeath('The station broke apart before you reached the pods.'); }
    }
  }
}

// ---------------------------------------------------------------------------
export class Director {
  constructor(game) { this.game = game; this.tauntCD = 12; this.huntT = 110; this.peaceful = false; this.initial = 1; this.alertLevel = 0; }
  reset() { this.tauntCD = 10; this.huntT = 100 + Math.random() * 50; this.initial = Math.max(1, this.game.enemies.list.length); this.alertLevel = 0; }
  say(text, dur) { const g = this.game; g.hud.subtitle('ECHO', text, dur); g.audio.play('voice'); g.postfx.state.glitch = Math.max(g.postfx.state.glitch, 0.35); }
  taunt(kind, index) {
    const lines = TAUNTS[kind]; if (!lines) return;
    const forced = kind === 'boss' || kind === 'bossPhase' || kind === 'bossDead' || kind === 'wake' || kind === 'power' || kind === 'deck';
    if (!forced && this.tauntCD > 0) return;
    this.tauntCD = 22 + Math.random() * 16; this.say(index != null ? lines[index] : lines[Math.floor(Math.random() * lines.length)]);
  }
  onSpotted() { this.alertLevel = Math.min(1, this.alertLevel + 0.15); if (Math.random() < 0.35) this.taunt('spotted'); }
  onKill() { if (Math.random() < 0.12) this.taunt('kill'); }
  onPuzzleFail() { const g = this.game; g.enemies.noise(g.player.pos, 26, true); }
  update(dt) {
    const g = this.game; this.tauntCD -= dt; this.alertLevel = Math.max(0, this.alertLevel - dt * 0.01);
    // adaptive pressure: ECHO replaces losses with hunters as the deck is cleared
    if (g.world.deck < 3 && !this.peaceful) {
      this.huntT -= dt * (1 + this.alertLevel);
      if (this.huntT <= 0) {
        this.huntT = 95 + Math.random() * 60 - g.world.deck * 12;
        if (g.enemies.list.length < this.initial * 0.7 && g.enemies.list.length < 34) {
          const mix = g.world.cfg.enemies.mix, pick = () => { let r = Math.random(), t = 0; for (const k in mix) { t += mix[k]; if (r <= t) return k; } return 'crawler'; };
          const counts = {}; for (let i = 0; i < 2 + (g.world.deck > 0 ? 1 : 0); i++) { const k = pick(); counts[k] = (counts[k] || 0) + 1; }
          if (g.enemies.wave(counts)) g.audio.play('search', { vol: 0.5, pitch: 0.5 });
        }
      }
    }
  }
}
export { TILE };
