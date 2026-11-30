// Dynamic world objects: sliding doors, terminals, fabricators, loot
// containers, the generator, coolant pumps, lifts, the reactor and pods.

import * as THREE from 'three';
import { Kit } from './geokit.js';
import { SIDE_RY } from './builder.js';
import { TILE, LORE } from '../core/config.js';

const T = TILE;
const glowMat = (hex, k = 2.2) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }); m.userData = { noShadow: true }; return m; };
const setGlow = (mat, hex, k = 2.2) => mat.color.set(hex).multiplyScalar(k);
const LOCK_TEXT = {
  red: 'RED KEYCARD', blue: 'BLUE KEYCARD', power: 'No power: restore the auxiliary generator', keypad: 'Keypad lock',
  lockdown: 'Sealed by security lockdown', reactor: 'Lift offline: main reactor is cold', boss: 'Sealed by ECHO',
};

// ---------------------------------------------------------------------------
export class Door {
  constructor(world, d, index) {
    this.world = world; this.d = d; this.index = index; this.lock = d.lock; this.unlocked = false;
    this.arch = d.kind === 'arch'; this.openAmount = this.arch ? 1 : 0; this.target = this.openAmount; this.hold = 0;
    this.x = d.x * T + T / 2; this.z = d.y * T + T / 2; this.pos = new THREE.Vector3(this.x, 1.3, this.z);
    this.group = new THREE.Group(); this.group.position.set(this.x, 0, this.z); this.group.rotation.y = SIDE_RY[d.side];
    world.group.add(this.group);
    if (this.arch) return;
    const leaf = new Kit();
    leaf.box(0.95, 2.56, 0.12, 0, 1.28, 0, 'hull', { color: 0x8f98a4 });
    leaf.box(0.8, 0.9, 0.16, 0, 0.62, 0, 'dark'); leaf.box(0.8, 0.7, 0.16, 0, 2.05, 0, 'dark');
    leaf.box(0.6, 0.1, 0.17, 0, 1.36, 0, 'lampAccent'); leaf.box(0.86, 0.05, 0.18, 0, 1.18, 0, 'hazard'); leaf.box(0.86, 0.05, 0.18, 0, 1.54, 0, 'hazard');
    for (let i = 0; i < 3; i++) leaf.box(0.5, 0.03, 0.18, 0, 0.36 + i * 0.2, 0, 'hull', { color: 0x5d646d });
    this.leaves = [-1, 1].map((s) => { const g = leaf.toGroup(world.M); g.position.x = s * 0.475; g.userData.s = s; this.group.add(g); return g; });
    this.statusMat = glowMat(0xffffff);
    for (const z of [-0.27, 0.27]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.03), this.statusMat); m.position.set(0, 2.5, z); this.group.add(m); }
    const alongZ = d.axis === 'z';
    this.collider = world.addCollider(alongZ ? { minX: this.x - 0.95, maxX: this.x + 0.95, minZ: this.z - 0.1, maxZ: this.z + 0.1, minY: 0, maxY: 2.56, kind: 'door', ref: this }
      : { minZ: this.z - 0.95, maxZ: this.z + 0.95, minX: this.x - 0.1, maxX: this.x + 0.1, minY: 0, maxY: 2.56, kind: 'door', ref: this });
    this.refreshStatus();
  }
  get locked() { return !!this.lock && !this.unlocked; }
  blocksAI() { return this.locked; }
  refreshStatus() {
    if (this.arch) return;
    const p = this.world.cfg.palette;
    if (this.locked) setGlow(this.statusMat, this.lock === 'power' || this.lock === 'reactor' ? 0x553311 : 0xff2a20, 2.4);
    else setGlow(this.statusMat, this.lock ? 0x30ff80 : p.accent, 1.8);
  }
  unlock(silent) {
    if (!this.locked) return; this.unlocked = true; this.refreshStatus();
    if (!silent) this.world.game.audio.play('unlock', { pos: this.pos });
  }
  request() { this.hold = 1.2; }
  prompt(game) {
    if (this.arch || !this.locked) return null;
    if (this.lock === 'red' || this.lock === 'blue') return game.player.inv.keys[this.lock] ? `Unlock with ${LOCK_TEXT[this.lock]}` : `Locked: ${LOCK_TEXT[this.lock]} required`;
    if (this.lock === 'keypad') return 'Enter keypad code';
    return LOCK_TEXT[this.lock];
  }
  use(game) {
    if (!this.locked) return;
    if (this.lock === 'red' || this.lock === 'blue') {
      if (game.player.inv.keys[this.lock]) { this.unlock(); game.hud.notify(`${LOCK_TEXT[this.lock]} accepted`, 'good'); game.objectives.onEvent('doorUnlocked', this); }
      else { game.audio.play('deny'); game.hud.notify(`${LOCK_TEXT[this.lock]} required`, 'warn'); }
    } else if (this.lock === 'keypad') {
      game.ui.openKeypad(this.world.pop.codes.armory, () => { this.unlock(); game.hud.notify('Armory unlocked', 'good'); game.objectives.onEvent('doorUnlocked', this); });
    } else { game.audio.play('deny'); game.hud.notify(LOCK_TEXT[this.lock], 'warn'); }
  }
  update(dt) {
    if (this.arch) return;
    const game = this.world.game, p = game.player;
    let want = false;
    if (!this.locked) {
      if (p && Math.abs(p.pos.x - this.x) < 2.9 && Math.abs(p.pos.z - this.z) < 2.9) want = true;
      if (this.hold > 0) { this.hold -= dt; want = true; }
    }
    const tgt = want ? 1 : 0;
    if (tgt !== this.target) {
      this.target = tgt;
      game.audio.play(tgt ? 'doorOpen' : 'doorClose', { pos: this.pos });
    }
    if (this.openAmount !== this.target) {
      const sp = dt * (this.target ? 2.6 : 1.9);
      this.openAmount = this.target > this.openAmount ? Math.min(1, this.openAmount + sp) : Math.max(0, this.openAmount - sp);
      const e = this.openAmount * this.openAmount * (3 - 2 * this.openAmount);
      for (const l of this.leaves) l.position.x = l.userData.s * (0.475 + e * 0.93);
      this.collider.active = this.openAmount < 0.75;
    }
  }
}

// ---------------------------------------------------------------------------
class Interactable {
  constructor(world, d) {
    this.world = world; this.d = d; this.id = d.id; this.kind = d.kind; this.range = 2.6;
    this.group = new THREE.Group(); this.group.position.set(d.x, 0, d.z); this.group.rotation.y = d.ry || 0;
    this.pos = new THREE.Vector3(d.x, 1.2, d.z);
    world.group.add(this.group);
  }
  add(kit) { const g = kit.toGroup(this.world.M); this.group.add(g); return g; }
  prompt() { return null; }
  use() {}
  update() {}
  save() { return null; }
  load() {}
}

function screenTexture(title, lines, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 224; const x = c.getContext('2d');
  x.fillStyle = '#03080b'; x.fillRect(0, 0, 256, 224);
  x.fillStyle = color; x.fillRect(0, 0, 256, 34); x.fillStyle = '#03080b'; x.font = '700 17px "Segoe UI", Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText(title, 10, 18);
  x.fillStyle = color; x.font = '13px monospace';
  lines.forEach((l, i) => { x.globalAlpha = i === lines.length - 1 ? 1 : 0.75; x.fillText(l, 10, 58 + i * 20); });
  x.globalAlpha = 0.9; x.strokeStyle = color; x.lineWidth = 2; x.strokeRect(8, 168, 240, 44); x.font = '700 15px "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.fillText('[ E ]  ACCESS', 128, 191);
  x.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 224; y += 3) x.fillRect(0, y, 256, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const TERMINAL_INFO = {
  log: ['DATA LOG', ['> personnel archive', '> 1 unread entry', '', 'integrity 71%'], '#7fd8ff'],
  breaker: ['POWER ROUTING', ['> aux bus: OFFLINE', '> manual routing req.', '', 'insert 2 power cells'], '#ffb030'],
  secterm: ['SECURITY', ['> deck lockdown ACTIVE', '> lift access denied', '', 'override available'], '#ff5a4a'],
  reactorterm: ['REACTOR CONTROL', ['> core: COLD', '> coolant loop: 0 / 3', '', 'ignition calibration'], '#ff9a3c'],
};

class Terminal extends Interactable {
  constructor(world, d) {
    super(world, d);
    const [title, lines, color] = TERMINAL_INFO[d.kind];
    const k = new Kit();
    k.box(0.5, 0.9, 0.34, 0, 0.45, -0.2, 'dark'); k.box(0.8, 0.08, 0.6, 0, 0.04, -0.12, 'dark');
    k.beam([[-0.36, 0.9], [0.16, 0.9], [0.22, 1.05], [-0.18, 1.78], [-0.36, 1.78]], 0.96, 0, 0, 0, 'hull', { color: 0x8f98a4 });
    k.box(1.0, 0.06, 0.5, 0, 1.8, -0.24, 'dark'); k.box(0.03, 0.78, 0.03, -0.49, 1.41, 0.03, 'lampAccent', { rx: -0.519 }); k.box(0.03, 0.78, 0.03, 0.49, 1.41, 0.03, 'lampAccent', { rx: -0.519 });
    this.add(k);
    this.tex = screenTexture(title, lines, color);
    const m = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.7, 1.7, 1.7) });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.72), m); s.position.set(0, 1.415, 0.03); s.rotation.x = -0.519; this.group.add(s);
    this.pos.set(d.x + Math.sin(d.ry) * 0.2, 1.4, d.z + Math.cos(d.ry) * 0.2);
    this.done = false;
  }
  prompt(game) {
    if (this.kind === 'log') return this.read ? 'Re-read data log' : 'Read data log';
    if (this.kind === 'breaker') return this.done ? null : (game.objectives.flag('cells') >= 2 ? 'Route auxiliary power' : 'Power routing: generator needs 2 power cells');
    if (this.kind === 'secterm') return this.done ? null : 'Override security lockdown';
    if (this.kind === 'reactorterm') return this.done ? null : (game.objectives.flag('pumps') >= 3 ? 'Begin reactor ignition' : `Reactor control: coolant pumps ${game.objectives.flag('pumps') || 0} / 3`);
    return null;
  }
  use(game) {
    if (this.kind === 'log') {
      const l = LORE[this.d.lore] || LORE[0];
      this.read = true; game.ui.openLog(l.title, l.body + (this.d.append || '')); game.objectives.onEvent('log', this);
      if (this.d.append) game.player.inv.notes[this.d.lore] = this.d.append.trim();
      return;
    }
    if (this.done) return;
    const finish = () => { this.done = true; game.objectives.onEvent(this.kind, this); };
    if (this.kind === 'breaker') { if (game.objectives.flag('cells') >= 2) game.ui.openCircuit(this.world.layout.rngSeed, finish); else { game.audio.play('deny'); game.hud.notify('Insert 2 power cells into the generator first', 'warn'); } }
    else if (this.kind === 'secterm') game.ui.openHack(this.world.layout.rngSeed, finish);
    else if (this.kind === 'reactorterm') { if (game.objectives.flag('pumps') >= 3) game.ui.openCalibrate(finish); else { game.audio.play('deny'); game.hud.notify('Prime all three coolant pumps first', 'warn'); } }
  }
  save() { return { done: this.done, read: this.read }; }
  load(s) { this.done = !!s.done; this.read = !!s.read; }
}

class Fabricator extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.box(1.9, 0.5, 0.9, 0, 0.25, 0, 'dark'); k.box(1.9, 0.5, 0.9, 0, 1.95, 0, 'hull', { color: 0x8f98a4 });
    k.box(0.5, 1.2, 0.9, -0.7, 1.1, 0, 'hull', { color: 0x8f98a4 }); k.box(0.16, 1.2, 0.9, 0.87, 1.1, 0, 'hull', { color: 0x8f98a4 }); k.box(1.24, 1.2, 0.1, 0.17, 1.1, -0.4, 'dark');
    k.box(1.2, 0.04, 0.7, 0.17, 0.53, 0.02, 'grate'); k.cyl(0.07, 0.3, 0.17, 1.55, 0, 'chrome', { seg: 8 }); k.cone(0.09, 0.14, 0.17, 1.36, 0, 'dark', { seg: 8, rx: Math.PI });
    k.cyl(0.03, 0.03, 0.17, 1.29, 0, 'glow', { seg: 8, color: 0x30ff90 });
    k.quad(1.18, 1.18, 0.17, 1.1, 0.44, 'glass', { uv: 1 });
    k.box(1.94, 0.06, 0.94, 0, 2.22, 0, 'dark'); k.box(1.9, 0.08, 0.02, 0, 1.75, 0.46, 'hazard'); k.box(0.36, 0.05, 0.02, -0.7, 0.8, 0.46, 'lampAccent');
    this.add(k);
    this.tex = screenTexture('FABRICATOR', ['> matter stock: OK', '> accepts SCRAP', '', 'ammo // meds // upgrades'], '#30ff90');
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.35), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.6, 1.6, 1.6) })); s.position.set(-0.7, 1.3, 0.46); this.group.add(s);
    this.pos.set(d.x + Math.sin(d.ry) * 0.4, 1.3, d.z + Math.cos(d.ry) * 0.4); this.range = 2.9;
    world.fixtures.push({ kind: 'always', x: this.pos.x, y: 1.3, z: this.pos.z, color: new THREE.Color(0x30ff90), intensity: 0.3, radius: 4.5 });
  }
  prompt() { return 'Use fabricator'; }
  use(game) { game.ui.openFabricator(); }
}

class Container extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.box(0.92, 0.6, 0.86, 0, 0.3, 0, 'hull', { color: 0xc8a030 }); k.box(0.96, 0.08, 0.9, 0, 0.04, 0, 'dark');
    for (const x of [-0.44, 0.44]) k.box(0.06, 0.62, 0.9, x, 0.31, 0, 'dark');
    k.box(0.4, 0.14, 0.02, 0, 0.36, 0.44, 'hazard');
    this.add(k);
    const lid = new Kit();
    lid.box(0.96, 0.2, 0.9, 0, 0.1, 0.45, 'hull', { color: 0xb8922a }); lid.box(0.96, 0.05, 0.94, 0, 0.21, 0.45, 'dark'); lid.box(0.3, 0.06, 0.05, 0, 0.08, 0.92, 'chrome');
    this.lid = lid.toGroup(world.M); this.lid.position.set(0, 0.6, -0.45); this.group.add(this.lid);
    this.strip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.02), glowMat(world.cfg.palette.accent)); this.strip.position.set(0, 0.52, 0.445); this.group.add(this.strip);
    this.open = false; this.anim = 0; this.pos.y = 0.7; this.range = 2.3;
  }
  prompt() { return this.open ? null : 'Open supply container'; }
  use(game) {
    if (this.open) return; this.open = true; this.strip.visible = false;
    game.audio.play('container', { pos: this.pos }); game.objectives.onEvent('container', this);
    game.pickups.spillLoot(this, game);
  }
  update(dt) { if (this.open && this.anim < 1) { this.anim = Math.min(1, this.anim + dt * 2.5); this.lid.rotation.x = -1.9 * (1 - Math.pow(1 - this.anim, 3)); } }
  save() { return { open: this.open }; }
  load(s) { if (s.open) { this.open = true; this.anim = 1; this.lid.rotation.x = -1.9; this.strip.visible = false; } }
}

class Generator extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.box(2.9, 0.3, 1.9, 0, 0.15, 0, 'dark'); k.box(1.0, 1.7, 1.6, 0, 1.15, 0, 'hull', { color: 0x9aa2ad });
    for (const s of [-1, 1]) {
      k.cyl(0.72, 0.9, s * 0.95, 1.1, 0, 'hull', { axis: 'x', seg: 18, color: 0xc8642a }); k.cyl(0.78, 0.12, s * 0.55, 1.1, 0, 'dark', { axis: 'x', seg: 18 }); k.cyl(0.78, 0.12, s * 1.36, 1.1, 0, 'dark', { axis: 'x', seg: 18 });
      k.box(0.9, 0.5, 1.5, s * 0.95, 0.45, 0, 'dark');
    }
    k.box(0.9, 0.5, 0.1, 0, 1.3, 0.82, 'dark'); k.box(1.04, 0.08, 1.64, 0, 2.04, 0, 'dark');
    k.cyl(0.16, 1.4, 0.2, 2.7, -0.4, 'chrome', { seg: 10 }); k.cyl(0.1, 1.4, -0.25, 2.7, -0.5, 'hull', { seg: 8, color: 0xb5562a });
    k.box(0.7, 0.14, 0.02, 0, 0.75, 0.81, 'hazard');
    this.add(k);
    this.rotors = [-1, 1].map((s) => {
      const r = new Kit(); r.cyl(0.6, 0.06, 0, 0, 0, 'chrome', { axis: 'x', seg: 6 });
      for (let i = 0; i < 6; i++) r.box(0.08, 0.5, 0.1, 0, Math.cos(i * 1.047) * 0.3, Math.sin(i * 1.047) * 0.3, 'dark', { rx: i * 1.047 });
      const g = r.toGroup(world.M); g.position.set(s * 1.46, 1.1, 0); this.group.add(g); return g;
    });
    this.sockets = [-1, 1].map((s) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), glowMat(0x221408, 1)); m.rotation.x = Math.PI / 2; m.position.set(s * 0.22, 1.3, 0.88); this.group.add(m); return m;
    });
    this.cells = 0; this.spin = 0; this.speed = 0; this.range = 3.4;
    this.pos.set(d.x + Math.sin(d.ry) * 0.9, 1.3, d.z + Math.cos(d.ry) * 0.9);
    this.light = { kind: 'always', x: this.pos.x, y: 1.4, z: this.pos.z, color: new THREE.Color(0xffa040), intensity: 0.0, radius: 6 };
    world.fixtures.push(this.light);
  }
  setCells(n) { this.cells = n; this.sockets.forEach((m, i) => setGlow(m.material, i < n ? 0xffa030 : 0x221408, i < n ? 2.6 : 1)); }
  prompt(game) {
    if (this.cells >= 2) return null;
    return game.player.inv.cells > 0 ? `Insert power cell (${this.cells} / 2)` : `Generator: needs power cells (${this.cells} / 2)`;
  }
  use(game) {
    if (this.cells >= 2) return;
    if (game.player.inv.cells <= 0) { game.audio.play('deny'); game.hud.notify('You need a power cell', 'warn'); return; }
    game.player.inv.cells--; this.setCells(this.cells + 1); game.audio.play('insert', { pos: this.pos });
    game.objectives.onEvent('cell', this);
  }
  update(dt) {
    const tgt = this.world.power ? 9 : this.cells >= 2 ? 0.6 : 0;
    this.speed += (tgt - this.speed) * Math.min(1, dt * 0.8); this.spin += this.speed * dt;
    if (this.speed > 2) this.world.game.audio.loop('m-gen', this.pos, 'machine'); else this.world.game.audio.stopLoop('m-gen');
    this.rotors[0].rotation.x = this.spin; this.rotors[1].rotation.x = -this.spin;
  }
  save() { return { cells: this.cells }; }
  load(s) { this.setCells(s.cells || 0); }
}

class Pump extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.box(1.9, 0.3, 1.9, 0, 0.15, 0, 'dark'); k.cyl(0.75, 1.5, 0, 1.05, 0, 'hull', { seg: 18, color: 0x2e8f8a }); k.tor(0.76, 0.05, 0, 0.5, 0, 'dark', { axis: 'y' }); k.tor(0.76, 0.05, 0, 1.6, 0, 'dark', { axis: 'y' });
    k.cyl(0.5, 0.3, 0, 1.95, 0, 'dark', { seg: 14 }); k.box(0.5, 0.7, 0.3, 0, 1.2, 0.72, 'dark');
    k.cyl(0.13, 1.0, 0.9, 0.8, 0, 'chrome', { axis: 'x', seg: 10 }); k.cyl(0.13, 2.4, 1.3, 2.0, 0, 'chrome', { seg: 10 }); k.cyl(0.13, 1.0, -0.9, 0.8, 0, 'chrome', { axis: 'x', seg: 10 });
    k.box(0.5, 0.12, 0.02, 0, 0.82, 0.88, 'hazard');
    this.add(k);
    const p = new Kit(); p.cyl(0.3, 0.9, 0, 0.45, 0, 'chrome', { seg: 12 }); p.cyl(0.4, 0.14, 0, 0.92, 0, 'dark', { seg: 12 });
    this.piston = p.toGroup(world.M); this.piston.position.set(0, 1.7, 0); this.group.add(this.piston);
    const w = new Kit(); w.tor(0.26, 0.035, 0, 0, 0, 'hull', { color: 0xc0392b, seg: 16 }); for (let i = 0; i < 3; i++) w.box(0.5, 0.04, 0.03, 0, 0, 0, 'hull', { color: 0xc0392b, rz: i * 1.047 }); w.cyl(0.05, 0.12, 0, 0, -0.04, 'dark', { axis: 'z', seg: 8 });
    this.wheel = w.toGroup(world.M); this.wheel.position.set(0, 1.25, 0.94); this.group.add(this.wheel);
    this.status = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.02), glowMat(0xff3020)); this.status.position.set(0, 1.5, 0.88); this.group.add(this.status);
    this.primed = false; this.priming = 0; this.phase = Math.random() * 6; this.range = 3.0;
    this.pos.set(d.x + Math.sin(d.ry) * 0.9, 1.3, d.z + Math.cos(d.ry) * 0.9);
  }
  prompt() { return this.primed ? null : this.priming > 0 ? 'Priming…' : 'Prime coolant pump'; }
  use(game) { if (this.primed || this.priming > 0) return; this.priming = 0.001; game.audio.play('valve', { pos: this.pos }); }
  update(dt) {
    if (this.priming > 0 && !this.primed) {
      this.priming += dt / 1.8; this.wheel.rotation.z -= dt * 5;
      if (this.priming >= 1) { this.primed = true; setGlow(this.status.material, 0x30ff80); this.world.game.audio.play('pumpStart', { pos: this.pos }); this.world.game.objectives.onEvent('pump', this); }
    }
    if (this.primed) { this.phase += dt * 5; this.piston.position.y = 1.7 + Math.sin(this.phase) * 0.22; }
  }
  save() { return { primed: this.primed }; }
  load(s) { if (s.primed) { this.primed = true; this.priming = 1; setGlow(this.status.material, 0x30ff80); } }
}

class LiftPad extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.cyl(1.36, 0.07, 0, 0.035, 0, 'dark', { seg: 28 }); k.cyl(1.1, 0.02, 0, 0.08, 0, 'grate', { seg: 24 }); k.tor(1.22, 0.05, 0, 0.07, 0, 'hazard', { axis: 'y', seg: 32 });
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; k.box(0.14, 0.5, 0.14, Math.cos(a) * 1.3, 0.25, Math.sin(a) * 1.3, 'dark'); k.box(0.06, 0.3, 0.16, Math.cos(a) * 1.3, 0.3, Math.sin(a) * 1.3, 'lampAccent', { ry: -a }); }
    this.add(k);
    this.exit = d.kind === 'elevator';
    this.ringMat = glowMat(this.exit ? 0xff2a20 : world.cfg.palette.accent, this.exit ? 2.4 : 1.4);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.03, 8, 40), this.ringMat); this.ring.rotation.x = Math.PI / 2; this.ring.position.y = 0.1; this.group.add(this.ring);
    this.ready = false; this.range = 2.2; this.pos.y = 0.4; this.t = 0;
    if (this.exit) {
      const beamMat = new THREE.MeshBasicMaterial({ color: 0x30ff80, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3.6, 28, 1, true), beamMat); this.beam.position.y = 1.8; this.group.add(this.beam);
      world.fixtures.push({ kind: 'always', x: d.x, y: 1, z: d.z, color: new THREE.Color(0xff4030), intensity: 0.35, radius: 5 });
    }
  }
  setReady(v) { this.ready = v; if (this.exit) setGlow(this.ringMat, v ? 0x30ff80 : 0xff2a20, 2.6); }
  prompt(game) { if (!this.exit) return null; return this.ready ? `Ride lift to ${game.objectives.nextDeckName()}` : 'Lift offline'; }
  use(game) { if (!this.exit) return; if (this.ready) game.objectives.onEvent('elevator', this); else { game.audio.play('deny'); game.hud.notify(game.objectives.liftHint(), 'warn'); } }
  update(dt) {
    this.t += dt; this.ring.position.y = 0.1 + (this.ready || !this.exit ? (this.t * 0.6) % 1 * 0.5 : 0);
    if (this.beam) this.beam.material.opacity = this.ready ? 0.07 + 0.03 * Math.sin(this.t * 3) : 0;
  }
}

class Pod extends Interactable {
  constructor(world, d) {
    super(world, d);
    const k = new Kit();
    k.cyl(1.25, 2.5, 0, 1.4, -0.2, 'hull', { axis: 'z', seg: 20, color: 0xd9dde2 }); k.sph(1.25, 0, 1.4, -1.45, 'hull', { seg: 18, sz: 0.5, color: 0xd9dde2 });
    k.tor(1.27, 0.1, 0, 1.4, 1.02, 'dark', { seg: 28 }); k.tor(1.27, 0.07, 0, 1.4, -0.6, 'dark', { seg: 28 });
    k.cyl(0.92, 0.06, 0, 1.4, 1.06, 'rubber', { axis: 'z', seg: 24 });
    k.box(0.5, 0.9, 0.3, 0, 1.0, 0.7, 'matte', { color: 0x2c3a52 }); k.box(0.5, 0.2, 0.5, 0, 0.6, 0.85, 'matte', { color: 0x2c3a52 });
    k.box(2.6, 0.2, 2.6, 0, 0.1, -0.1, 'dark'); k.box(2.2, 0.03, 0.5, 0, 0.02, 1.25, 'hazard');
    for (const s of [-1, 1]) k.box(0.2, 2.8, 0.3, s * 1.35, 1.4, 1.0, 'hull', { color: 0x8f98a4 });
    this.add(k);
    this.active = !!d.active;
    this.ringMat = glowMat(this.active ? 0xff2a20 : 0x331111, this.active ? 2.2 : 1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.035, 8, 40), this.ringMat); ring.position.set(0, 1.4, 1.1); this.group.add(ring);
    this.pos.set(d.x + Math.sin(d.ry) * 1.3, 1.3, d.z + Math.cos(d.ry) * 1.3); this.range = 3.2; this.ready = false;
    world.fixtures.push({ kind: 'always', x: this.pos.x, y: 1.4, z: this.pos.z, color: new THREE.Color(this.active ? 0xff5040 : 0x402020), intensity: 0.3, radius: 5 });
  }
  setReady(v) { this.ready = v; if (this.active) setGlow(this.ringMat, v ? 0x30ff80 : 0xff2a20, 2.6); }
  prompt() { if (!this.active) return 'Pod damaged: launch rail fused'; return this.ready ? 'LAUNCH ESCAPE POD' : 'Pod locked by ECHO'; }
  use(game) { if (this.active && this.ready) game.objectives.onEvent('pod', this); else game.audio.play('deny'); }
}

export function createInteractable(world, d) {
  switch (d.kind) {
    case 'log': case 'breaker': case 'secterm': case 'reactorterm': return new Terminal(world, d);
    case 'fabricator': return new Fabricator(world, d);
    case 'container': return new Container(world, d);
    case 'generator': return new Generator(world, d);
    case 'pump': return new Pump(world, d);
    case 'liftpad': case 'elevator': return new LiftPad(world, d);
    case 'pod': return new Pod(world, d);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reactor: a glass containment column with animated plasma and gimbal rings.
export class ReactorCore {
  constructor(world, d) {
    this.world = world; this.d = d; const H = d.height;
    this.group = new THREE.Group(); this.group.position.set(d.x, 0, d.z); world.group.add(this.group);
    const k = new Kit();
    k.cyl(2.9, 0.5, 0, 0.25, 0, 'dark', { seg: 28 }); k.cyl(2.4, 0.3, 0, 0.65, 0, 'hull', { seg: 28, color: 0x8f98a4 }); k.tor(2.9, 0.08, 0, 0.5, 0, 'hazard', { axis: 'y', seg: 36 });
    k.cyl(1.9, 0.9, 0, H - 0.45, 0, 'dark', { seg: 24 }); k.cyl(1.5, 0.5, 0, H - 1.1, 0, 'hull', { seg: 24, color: 0x8f98a4 });
    k.cyl(1.3, H - 2.1, 0, (H - 0.5) / 2 + 0.05, 0, 'tube', { seg: 28, open: true, color: 0xffc890 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; k.box(0.16, H - 1.6, 0.16, Math.cos(a) * 1.42, H / 2 - 0.05, Math.sin(a) * 1.42, 'dark'); k.cyl(0.14, 2.6, Math.cos(a) * 2.6, 0.9, Math.sin(a) * 2.6, 'chrome', { seg: 8 }); }
    this.group.add(k.toGroup(world.M));
    world.addCollider({ minX: d.x - 2.6, maxX: d.x + 2.6, minZ: d.z - 2.6, maxZ: d.z + 2.6, minY: 0, maxY: 0.5, kind: 'prop' });
    world.addCollider({ minX: d.x - 1.5, maxX: d.x + 1.5, minZ: d.z - 1.5, maxZ: d.z + 1.5, minY: 0, maxY: H, kind: 'prop' });
    this.uniforms = { uTime: { value: 0 }, uPower: { value: 0.12 }, uColor: { value: new THREE.Color(0xff8a30) } };
    this.plasma = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, H - 2.2, 24, 24, true), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uPower; uniform vec3 uColor; varying vec2 vUv; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 p=vec2(vUv.x*8.0, vUv.y*6.0 - uTime*(0.6+uPower*2.4));
          float v=n(p)*0.6+n(p*2.3+uTime)*0.4; v=pow(v, 2.2-uPower*1.2);
          float core=smoothstep(0.2,0.9,v)*(0.5+uPower*3.2);
          gl_FragColor=vec4(uColor*core + vec3(1.0,0.95,0.8)*pow(v,6.0)*uPower*3.0, 1.0); }`,
    }));
    this.plasma.position.y = H / 2; this.group.add(this.plasma);
    this.rings = [0, 1, 2].map((i) => {
      const r = new Kit(); r.tor(2.0 + i * 0.25, 0.09, 0, 0, 0, 'chrome', { axis: 'y', seg: 40 });
      for (let j = 0; j < 4; j++) r.box(0.3, 0.24, 0.3, Math.cos(j * 1.5708) * (2.0 + i * 0.25), 0, Math.sin(j * 1.5708) * (2.0 + i * 0.25), 'lampAccent');
      const g = r.toGroup(world.M); g.position.y = 2.6 + i * 1.9; this.group.add(g); return g;
    });
    this.ignited = false; this.power = 0.12; this.t = 0;
    this.light = { kind: 'always', x: d.x + 2.2, y: 3, z: d.z + 2.2, color: new THREE.Color(0xff8a30), intensity: 0.35, radius: 9, dyn: true };
    this.lights = [this.light];
    for (const [sx, sz] of [[-1, 1], [1, -1], [-1, -1]]) this.lights.push({ kind: 'always', x: d.x + sx * 2.2, y: 3, z: d.z + sz * 2.2, color: new THREE.Color(0xff8a30), intensity: 0.35, radius: 9 });
    world.fixtures.push(...this.lights);
  }
  ignite(instant) {
    this.ignited = true; for (const l of this.lights) { l.intensity = 1.5; l.radius = 20; l.color.set(0xffc070); }
    if (instant) this.power = 1;
  }
  update(dt) {
    this.t += dt; const tgt = this.ignited ? 1 : 0.12; this.power += (tgt - this.power) * Math.min(1, dt * 0.5);
    if (this.ignited) this.world.game.audio.loop('m-reactor', { x: this.d.x, y: 3, z: this.d.z }, 'reactor');
    this.uniforms.uTime.value = this.t; this.uniforms.uPower.value = this.power;
    this.rings.forEach((g, i) => { g.rotation.y += dt * (0.2 + this.power * 2.2) * (i % 2 ? -1 : 1); g.rotation.x = Math.sin(this.t * 0.4 + i * 2) * 0.22 * (0.3 + this.power); g.rotation.z = Math.cos(this.t * 0.33 + i) * 0.18 * (0.3 + this.power); });
  }
}

// Ceiling fans and holographic displays.
export class AnimatedProp {
  constructor(world, a) {
    this.kind = a.kind; this.group = new THREE.Group(); this.group.position.set(a.x, a.y, a.z); world.group.add(this.group); this.t = Math.random() * 10; this.world = world;
    if (a.kind === 'fan') {
      const k = new Kit(); k.tor(0.62, 0.06, 0, -0.08, 0, 'dark', { axis: 'y', seg: 20 }); k.cyl(0.66, 0.05, 0, -0.02, 0, 'dark', { seg: 20 });
      this.group.add(k.toGroup(world.M));
      const b = new Kit(); b.cyl(0.1, 0.1, 0, 0, 0, 'chrome', { seg: 8 }); for (let i = 0; i < 5; i++) b.box(0.5, 0.02, 0.16, Math.cos(i * 1.2566) * 0.3, 0, Math.sin(i * 1.2566) * 0.3, 'hull', { ry: -i * 1.2566, rx: 0.35, color: 0x5d646d });
      this.spin = b.toGroup(world.M); this.spin.position.y = -0.1; this.group.add(this.spin);
      this.speed = 2 + Math.random() * 5;
    } else {
      const c = new THREE.Color(world.cfg.palette.accent);
      const mat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6), wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      this.spin = new THREE.Group(); this.group.add(this.spin);
      if (a.variant === 0) {
        this.spin.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), mat));
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.8, 40, 1), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.2), transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = 1.25; this.spin.add(ring);
      } else {
        this.spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 6, 24), mat));
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8), mat); this.spin.add(hub);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 0.03), mat); this.spin.add(arm);
      }
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.3, 1.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.y = -0.1; this.group.add(cone); this.spin.position.y = 0.45; this.speed = 0.5;
    }
  }
  update(dt) {
    this.t += dt;
    if (this.kind === 'fan') this.spin.rotation.y += dt * this.speed * (0.25 + 0.75 * this.world.power);
    else { this.spin.rotation.y += dt * this.speed; this.spin.position.y = 0.45 + Math.sin(this.t * 1.3) * 0.04; this.spin.visible = Math.sin(this.t * 37) > -0.985; }
  }
}
