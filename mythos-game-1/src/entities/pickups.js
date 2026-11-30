// Projectiles, pickups / loot, and explosive canisters.

import * as THREE from 'three';
import { Kit } from '../world/geokit.js';
import { AMMO_MAX, AMMO_LABEL, WEAPONS } from '../core/config.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------------------
export class Projectiles {
  constructor(game) {
    this.game = game; this.list = []; this.pool = [];
    this.geo = new THREE.SphereGeometry(1, 8, 6); this.geo.scale(1, 1, 2.6);
  }
  spawn(pos, dir, speed, damage, color, radius = 0.1, opts = {}) {
    let p = this.pool.pop();
    if (!p) { const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); m.material.userData = { noShadow: true }; p = { mesh: m, pos: new THREE.Vector3(), vel: new THREE.Vector3() }; }
    p.pos.copy(pos); p.vel.copy(dir).multiplyScalar(speed); p.damage = damage; p.radius = radius; p.life = opts.life || 5; p.color = color; p.homing = opts.homing || 0; p.trail = 0;
    p.mesh.material.color.set(color).multiplyScalar(3.2); p.mesh.scale.setScalar(radius); p.mesh.position.copy(pos); p.mesh.quaternion.setFromUnitVectors(Z, dir);
    this.game.entityGroup.add(p.mesh); this.list.push(p); return p;
  }
  update(dt) {
    const game = this.game, world = game.world, pl = game.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.life -= dt; let done = p.life <= 0;
      if (p.homing && !pl.dead) { pl.center(_a).sub(p.pos).normalize(); const sp = p.vel.length(); p.vel.addScaledVector(_a, p.homing * dt * sp).setLength(sp); p.mesh.quaternion.setFromUnitVectors(Z, _d.copy(p.vel).normalize()); }
      const step = p.vel.length() * dt; _d.copy(p.vel).normalize();
      if (!done) {
        const hit = world.raycast(p.pos, _d, step + p.radius);
        // player capsule test along the travelled segment
        pl.center(_a); _b.copy(_a).sub(p.pos); const t = Math.max(0, Math.min(step, _b.dot(_d)));
        const cx = p.pos.x + _d.x * t - _a.x, cz = p.pos.z + _d.z * t - _a.z, cy = p.pos.y + _d.y * t;
        const inY = cy > pl.pos.y - 0.1 && cy < pl.pos.y + pl.height + 0.15;
        if (!pl.dead && inY && cx * cx + cz * cz < (0.36 + p.radius) * (0.36 + p.radius) && (hit.kind === null || t <= hit.t)) {
          pl.damage(p.damage, { x: p.pos.x - _d.x * 4, z: p.pos.z - _d.z * 4 }); game.fx.sparks(p.pos, 6, p.color, 3); done = true;
        } else if (hit.kind) {
          game.fx.impact(hit, 'metal', p.color); done = true;
          if (hit.collider && hit.collider.ref && hit.collider.ref.onShot && hit.collider.kind === 'barrel') hit.collider.ref.onShot(p.damage, hit);
        } else p.pos.addScaledVector(_d, step);
      }
      if (done) { game.entityGroup.remove(p.mesh); this.list.splice(i, 1); this.pool.push(p); continue; }
      p.mesh.position.copy(p.pos);
      p.trail -= dt; if (p.trail <= 0) { p.trail = 0.03; game.fx.glow(p.pos, p.color, p.radius * 2.6, 0.16, 0.7); }
    }
  }
  clear() { for (const p of this.list) { this.game.entityGroup.remove(p.mesh); this.pool.push(p); } this.list.length = 0; }
}

// ---------------------------------------------------------------------------
const AMMO_COLOR = { cells: 0x39d5ff, shells: 0xff8a30, rounds: 0xffd040, slugs: 0xa070ff };
const AMMO_AMOUNT = { cells: 18, shells: 6, rounds: 30, slugs: 3 };
const KITS = {};
function itemKit(kind) {
  if (KITS[kind]) return KITS[kind];
  const k = new Kit();
  if (kind.startsWith('ammo_')) {
    const c = AMMO_COLOR[kind.slice(5)];
    k.box(0.34, 0.2, 0.22, 0, 0, 0, 'hull', { color: 0x4f565f }); k.box(0.36, 0.04, 0.24, 0, 0.1, 0, 'dark'); k.box(0.3, 0.06, 0.225, 0, 0, 0, 'glow', { color: c }); k.box(0.1, 0.03, 0.04, 0, 0.13, 0, 'chrome');
  } else if (kind === 'medkit') {
    k.box(0.36, 0.22, 0.24, 0, 0, 0, 'matte', { color: 0xe8ecef }); k.box(0.38, 0.03, 0.26, 0, 0.1, 0, 'dark'); k.box(0.14, 0.045, 0.245, 0, 0, 0, 'glow', { color: 0x30ff80 }); k.box(0.045, 0.14, 0.245, 0, 0, 0, 'glow', { color: 0x30ff80 });
  } else if (kind === 'shield') {
    k.cyl(0.1, 0.3, 0, 0, 0, 'hull', { seg: 10, color: 0x40536f }); k.cyl(0.105, 0.14, 0, 0, 0, 'glow', { seg: 10, color: 0x3aa0ff }); k.cyl(0.07, 0.36, 0, 0, 0, 'chrome', { seg: 8 });
  } else if (kind === 'scrap') {
    k.box(0.16, 0.05, 0.2, 0, 0, 0, 'chrome', { ry: 0.4, rz: 0.2 }); k.cyl(0.07, 0.04, 0.08, 0.04, 0.02, 'hull', { seg: 6, color: 0xb5562a, rx: 0.5 }); k.box(0.1, 0.1, 0.03, -0.06, 0.05, -0.04, 'dark', { ry: 1 }); k.box(0.05, 0.05, 0.05, 0, 0.08, 0, 'glow', { color: 0x30ffc0 });
  } else if (kind.startsWith('key_')) {
    const c = kind === 'key_red' ? 0xff3020 : 0x3080ff;
    k.box(0.22, 0.32, 0.02, 0, 0, 0, 'hull', { color: 0xe8ecef }); k.box(0.18, 0.1, 0.025, 0, 0.08, 0, 'glow', { color: c }); k.box(0.1, 0.03, 0.025, 0, -0.08, 0, 'dark'); k.box(0.225, 0.03, 0.025, 0, -0.14, 0, 'glow', { color: c });
  } else if (kind === 'cell') {
    k.cyl(0.13, 0.42, 0, 0, 0, 'dark', { seg: 12 }); k.cyl(0.115, 0.26, 0, 0, 0, 'glow', { seg: 12, color: 0xffa030 }); k.cyl(0.14, 0.05, 0, 0.2, 0, 'chrome', { seg: 12 }); k.cyl(0.14, 0.05, 0, -0.2, 0, 'chrome', { seg: 12 }); k.box(0.2, 0.03, 0.03, 0, 0.25, 0, 'chrome');
  } else if (kind.startsWith('weapon_')) {
    const w = kind.slice(7), c = WEAPONS[w].tracer;
    const len = w === 'shotgun' ? 0.8 : w === 'rifle' ? 0.85 : 1.0;
    k.box(0.06, 0.1, len * 0.5, 0, 0, 0.1, 'dark'); k.cyl(0.022, len * 0.6, 0, 0.02, -len * 0.38, 'chrome', { axis: 'z', seg: 8 }); k.box(0.05, 0.14, 0.06, 0, -0.1, 0.22, 'rubber', { rx: 0.25 }); k.box(0.05, 0.08, 0.2, 0, -0.02, 0.44, 'hull', { color: 0x5d646d });
    k.box(0.064, 0.03, len * 0.3, 0, 0.02, -0.1, 'glow', { color: c });
  }
  return (KITS[kind] = k);
}

export class Pickups {
  constructor(game) { this.game = game; this.list = []; this.t = 0; this.barrels = []; }
  reset() { for (const p of this.list) this.game.entityGroup.remove(p.group); this.list.length = 0; for (const b of this.barrels) this.game.entityGroup.remove(b.group); this.barrels.length = 0; }
  populate(items, takenIds) { const taken = new Set(takenIds || []); for (const it of items) if (!taken.has(it.id)) this.add(it.kind, it.x, it.z, it.amount, it.id); }
  add(kind, x, z, amount = 0, id = -1, from = null) {
    const group = itemKit(kind).toGroup(this.game.commonM, { castShadow: false });
    const base = kind.startsWith('weapon_') ? 0.95 : 0.55;
    const p = { kind, amount, id, group, x, z, base, phase: rnd(0, 6), t: 0, from: from ? { x: from.x, y: from.y, z: from.z } : null };
    group.position.set(from ? from.x : x, from ? from.y : base, from ? from.z : z);
    if (kind.startsWith('weapon_')) group.rotation.z = 0.3;
    this.game.entityGroup.add(group); this.list.push(p); return p;
  }
  // enemy loot
  dropFrom(e) {
    const game = this.game, inv = game.player.inv, def = e.def, n = Math.floor(rnd(def.scrap[0], def.scrap[1] + 1));
    const at = () => game.world.nav.randomIn(game.rng, e.pos.x - 1.2, e.pos.z - 1.2, e.pos.x + 1.2, e.pos.z + 1.2, { clearance: 1, crawl: true }, 6) || { x: e.pos.x, z: e.pos.z };
    let a = at(); this.add('scrap', a.x, a.z, n, -1, { x: e.pos.x, y: 0.8, z: e.pos.z });
    const r = Math.random(), owned = Object.keys(inv.weapons);
    if (r < 0.34) { const w = owned[Math.floor(Math.random() * owned.length)]; a = at(); this.add('ammo_' + WEAPONS[w].ammo, a.x, a.z, 0, -1, { x: e.pos.x, y: 0.8, z: e.pos.z }); }
    else if (r < 0.34 + (game.player.hp < 50 ? 0.2 : 0.07)) { a = at(); this.add('medkit', a.x, a.z, 0, -1, { x: e.pos.x, y: 0.8, z: e.pos.z }); }
  }
  spillLoot(container, game) {
    const inv = game.player.inv, owned = Object.keys(inv.weapons), origin = { x: container.d.x, y: 0.9, z: container.d.z };
    const front = { x: container.d.x + Math.sin(container.d.ry) * 1.1, z: container.d.z + Math.cos(container.d.ry) * 1.1 };
    const kinds = ['scrap', 'ammo_' + WEAPONS[owned[Math.floor(Math.random() * owned.length)]].ammo];
    const r = Math.random(); kinds.push(r < 0.3 ? 'medkit' : r < 0.5 ? 'shield' : r < 0.8 ? 'ammo_cells' : 'scrap');
    kinds.forEach((k, i) => this.add(k, front.x + (i - 1) * 0.55 * Math.cos(container.d.ry), front.z - (i - 1) * 0.55 * Math.sin(container.d.ry), k === 'scrap' ? Math.floor(rnd(4, 9)) : 0, -1, origin));
  }
  tryTake(p) {
    const game = this.game, pl = game.player, inv = pl.inv, k = p.kind; let msg = null, sound = 'pickup';
    if (k.startsWith('ammo_')) {
      const type = k.slice(5), got = pl.addAmmo(type, p.amount || AMMO_AMOUNT[type]); if (got <= 0) return false; msg = `+${got}  ${AMMO_LABEL[type]}`;
    } else if (k === 'medkit') { if (inv.medkits >= 4) return false; inv.medkits++; msg = 'MEDKIT  (press Q to use)'; }
    else if (k === 'shield') { const max = pl.maxShield + inv.upgrades.shield * 25; if (pl.shield >= max) return false; pl.shield = Math.min(max, pl.shield + 30); msg = '+30  SHIELD CHARGE'; sound = 'shieldUp'; }
    else if (k === 'scrap') { const n = p.amount || 3; inv.scrap += n; pl.stats.scrap += n; msg = `+${n}  SCRAP`; }
    else if (k.startsWith('key_')) { const c = k.slice(4); inv.keys[c] = true; msg = `${c.toUpperCase()} KEYCARD acquired`; sound = 'pickupKey'; }
    else if (k === 'cell') { inv.cells++; msg = 'POWER CELL acquired'; sound = 'pickupKey'; }
    else if (k.startsWith('weapon_')) {
      const w = k.slice(7), def = WEAPONS[w];
      if (inv.weapons[w]) { pl.addAmmo(def.ammo, def.mag * 2); msg = `${def.name} ammunition`; }
      else { inv.weapons[w] = true; inv.mags[w] = def.mag; pl.addAmmo(def.ammo, def.mag * 2); pl.weapons.equip(w); msg = `${def.name} acquired`; sound = 'pickupKey'; game.hud.banner(def.name, 'NEW WEAPON  //  SLOT ' + def.slot); }
    }
    game.audio.play(sound); game.hud.notify(msg, k.startsWith('key_') || k === 'cell' || k.startsWith('weapon_') ? 'key' : 'item');
    if (p.id >= 0) game.run.deckState.taken.push(p.id);
    game.objectives.onEvent('pickup', p);
    return true;
  }
  update(dt) {
    const game = this.game, pl = game.player; this.t += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt;
      const g = p.group;
      if (p.from && p.t < 0.5) { const k = p.t / 0.5; g.position.set(p.from.x + (p.x - p.from.x) * k, p.from.y + (p.base - p.from.y) * k + Math.sin(k * Math.PI) * 0.7, p.from.z + (p.z - p.from.z) * k); }
      else g.position.set(p.x, p.base + Math.sin(this.t * 2 + p.phase) * 0.06, p.z);
      g.rotation.y = this.t * 1.4 + p.phase;
      if (p.t < 0.4 || pl.dead) continue;
      const dx = pl.pos.x - p.x, dz = pl.pos.z - p.z;
      if (dx * dx + dz * dz < 1.25 && Math.abs(pl.pos.y - 0) < 2.2) {
        if (this.tryTake(p)) { game.fx.sparks(g.position, 8, 0x80ffe0, 2); game.entityGroup.remove(g); this.list.splice(i, 1); }
      }
    }
    for (const b of this.barrels) if (b.fuse > 0) { b.fuse -= dt; if (b.fuse <= 0) b.explode(); }
  }
  addBarrels(list, goneIds) { const gone = new Set(goneIds || []); for (const b of list) { if (gone.has(b.id)) { this.game.world.nav.block[Math.floor(b.z) * this.game.world.nav.w + Math.floor(b.x)] = 0; continue; } this.barrels.push(new Barrel(this.game, b)); } }
}

let barrelKit = null;
class Barrel {
  constructor(game, d) {
    this.game = game; this.d = d; this.hp = 18; this.fuse = 0; this.gone = false;
    if (!barrelKit) { barrelKit = new Kit(); barrelKit.cyl(0.36, 1.1, 0, 0.55, 0, 'hull', { seg: 14, color: 0xb03a2a }); for (const y of [0.05, 0.55, 1.07]) barrelKit.tor(0.365, 0.03, 0, y, 0, 'dark', { axis: 'y', seg: 16 }); barrelKit.cyl(0.37, 0.2, 0, 0.78, 0, 'hazard', { seg: 14 }); barrelKit.cyl(0.08, 0.08, 0.15, 1.12, 0, 'chrome', { seg: 6 }); barrelKit.box(0.1, 0.06, 0.02, 0, 0.4, 0.36, 'glow', { color: 0xff5020 }); }
    this.group = barrelKit.toGroup(game.commonM); this.group.position.set(d.x, 0, d.z); this.group.rotation.y = rnd(0, 6); game.entityGroup.add(this.group);
    this.collider = game.world.addCollider({ minX: d.x - 0.36, maxX: d.x + 0.36, minZ: d.z - 0.36, maxZ: d.z + 0.36, minY: 0, maxY: 1.15, kind: 'barrel', ref: this });
  }
  onShot(dmg) { if (this.gone) return; this.hp -= dmg; if (this.hp <= 0 && this.fuse <= 0) this.fuse = 0.06; else this.game.fx.puff({ x: this.d.x, y: 1.1, z: this.d.z }, 2, 0.3, 0.2, 1, 1, 0.3); }
  explode() {
    if (this.gone) return; this.gone = true; const game = this.game, c = _a.set(this.d.x, 0.7, this.d.z).clone(), R = 5.2;
    this.collider.active = false; game.entityGroup.remove(this.group); game.run.deckState.barrels.push(this.d.id);
    const nav = game.world.nav; nav.block[Math.floor(this.d.z) * nav.w + Math.floor(this.d.x)] = 0;
    game.fx.explosion(c, 3.4, 0xff7a20); game.audio.play('explosion', { pos: c }); game.enemies.noise(c, 34, true);
    const hurt = (pos, cy) => { const d = Math.hypot(pos.x - c.x, pos.z - c.z); if (d > R) return 0; if (!game.world.visible(c, _b.set(pos.x, cy, pos.z))) return 0; return 1 - (d / R) * 0.75; };
    const pk = hurt(game.player.pos, game.player.pos.y + 0.9); if (pk > 0) { game.player.damage(70 * pk, c); game.player.shake(0.7); } else { const d = Math.hypot(game.player.pos.x - c.x, game.player.pos.z - c.z); if (d < 16) game.player.shake(0.4 * (1 - d / 16)); }
    for (const e of [...game.enemies.list]) { const k = hurt(e.pos, e.type === 'drone' ? e.pos.y : 0.7); if (k > 0) e.takeDamage(150 * k, { x: e.pos.x, y: 0.8, z: e.pos.z, nx: 0, ny: 1, nz: 0, dir: _d.set(e.pos.x - c.x, 0, e.pos.z - c.z).normalize() }); }
    for (const x of game.enemies.extra) if (!x.dead && x.blastable) { const k = hurt(x.pos, x.pos.y); if (k > 0) x.takeDamage(150 * k, { x: x.pos.x, y: x.pos.y, z: x.pos.z, nx: 0, ny: 1, nz: 0 }); }
    for (const b of game.pickups.barrels) if (b !== this && !b.gone && Math.hypot(b.d.x - c.x, b.d.z - c.z) < R) b.fuse = b.fuse > 0 ? b.fuse : rnd(0.12, 0.3);
    game.world.emitters.push({ kind: 'fire', x: c.x, y: 0.15, z: c.z });
  }
}
