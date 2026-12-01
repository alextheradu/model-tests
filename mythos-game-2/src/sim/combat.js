// Gunplay: weapon state machine, hitscan ballistics with material penetration,
// melee, explosions and damage. Shared by players, bots, training and server.
import { F_BULLET, F_VISION, MATS, makeHit } from './world.js';
import { B, HALF, EYE_DROP } from './soldier.js';
import { ARMOR_FACTOR } from './operators.js';
import { recoilKick } from './weapons.js';

const H = makeHit(), H2 = makeHit();
const E = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 }, K = { v: 0, h: 0 };
const DEG = Math.PI / 180;
let _part = 0;

// Ray vs soldier hit volumes. Returns t or Infinity; part in _part (0 head,1 torso,2 legs).
export function raySoldier(s, ox, oy, oz, dx, dy, dz, maxT) {
  const l = s.lean * 0.34, lx = Math.cos(s.yaw) * l, lz = -Math.sin(s.yaw) * l;
  let best = Infinity;
  // head sphere
  const hx = s.x + lx, hy = s.y + s.height - 0.13 - Math.abs(s.lean) * 0.05, hz = s.z + lz;
  let fx = 0, fz = 0;
  if (s.stance === 2 || s.height < 0.8) { fx = -Math.sin(s.yaw) * 0.55; fz = -Math.cos(s.yaw) * 0.55; }
  const mx = hx + fx - ox, my = hy - oy, mz = hz + fz - oz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - 0.0196; // r = 0.14
  const disc = b * b - c;
  if (disc >= 0) { const t = b - Math.sqrt(disc); if (t >= 0 && t < maxT) { best = t; _part = 0; } }
  // boxes
  const h = s.height;
  const prone = h < 0.8;
  const boxes = prone ? 1 : 2;
  for (let i = 0; i < boxes; i++) {
    let x0, x1, y0, y1, z0, z1;
    if (prone) { const e = 0.48; x0 = s.x - e; x1 = s.x + e; z0 = s.z - e; z1 = s.z + e; y0 = s.y; y1 = s.y + 0.42; }
    else if (i === 0) { const e = 0.22; x0 = s.x + lx * 0.5 - e; x1 = s.x + lx * 0.5 + e; z0 = s.z + lz * 0.5 - e; z1 = s.z + lz * 0.5 + e; y0 = s.y + h * 0.44; y1 = s.y + h * 0.86; }
    else { const e = 0.19; x0 = s.x - e; x1 = s.x + e; z0 = s.z - e; z1 = s.z + e; y0 = s.y; y1 = s.y + h * 0.44; }
    let t0 = 0, t1 = maxT;
    if (dx !== 0) { let a = (x0 - ox) / dx, bb = (x1 - ox) / dx; if (a > bb) { const t = a; a = bb; bb = t; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (ox < x0 || ox > x1) continue;
    if (dy !== 0) { let a = (y0 - oy) / dy, bb = (y1 - oy) / dy; if (a > bb) { const t = a; a = bb; bb = t; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (oy < y0 || oy > y1) continue;
    if (dz !== 0) { let a = (z0 - oz) / dz, bb = (z1 - oz) / dz; if (a > bb) { const t = a; a = bb; bb = t; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (oz < z0 || oz > z1) continue;
    if (t0 <= t1 && t0 < best) { best = t0; _part = prone ? 1 : i === 0 ? 1 : 2; }
  }
  return best;
}
export function lastPart() { return _part; }

export function damageSoldier(sim, v, dmg, attacker, part, wid, x, y, z) {
  if (!v.alive || v.invuln || v.spawnProt > 0) return 0;
  // nobody can be hurt before the action phase starts (operator pick and preparation)
  const ph = sim.mode && sim.mode.phase; if (ph === 'prep' || ph === 'pick') return 0;
  if (sim.rules.infiniteHealth && v === sim.localSoldier) dmg = 0;
  if (attacker && attacker !== v && attacker.team === v.team) {
    if (!sim.rules.friendlyFire) return 0;
    dmg *= 0.5;
  }
  dmg = Math.round(dmg * ARMOR_FACTOR[v.op.armor] * (sim.rules.damageScale ? sim.rules.damageScale(attacker, v) : 1));
  if (dmg <= 0 && !sim.rules.infiniteHealth) return 0;
  v.hp -= dmg; v.flinch = 0.12;
  if (attacker && attacker !== v) { v.lastHurtBy = attacker.id; v.lastHurtT = sim.time; attacker.dmgDealt += dmg; }
  const killed = v.hp <= 0;
  sim.world.emit('hit', { victim: v.id, attacker: attacker ? attacker.id : -1, dmg, part, killed, x: x ?? v.x, y: y ?? v.y + 1.2, z: z ?? v.z, wid });
  if (v.brain) v.brain.onDamaged(sim, attacker, x, y, z);
  if (killed) killSoldier(sim, v, attacker, wid, part === 0);
  return dmg;
}

export function killSoldier(sim, v, attacker, wid, head) {
  if (!v.alive) return;
  v.alive = false; v.hp = 0; v.deathT = sim.time; v.deaths++; v.tool = null; v.vault = null;
  if (attacker && attacker !== v && attacker.team !== v.team) { attacker.kills++; attacker.score += 100; if (head) attacker.headshots++; }
  sim.world.emit('kill', { victim: v.id, attacker: attacker ? attacker.id : -1, wid: wid || '', head: !!head, x: v.x, y: v.y, z: v.z });
  if (sim.onKill) sim.onKill(v, attacker, wid, head);
}

// One projectile path with penetration. Returns the end distance.
export function castBullet(sim, shooter, ox, oy, oz, dx, dy, dz, o) {
  const w = sim.world, sol = sim.soldiers;
  let t0 = 0, power = o.pen, dmgScale = 1, skip = null, skipSol = null, endT = o.maxRange || 110, hitSomething = false;
  for (let seg = 0; seg < 7; seg++) {
    const sx = ox + dx * t0, sy = oy + dy * t0, sz = oz + dz * t0;
    const maxT = endT - t0;
    const wh = w.raycast(sx, sy, sz, dx, dy, dz, maxT, F_BULLET, H, skip);
    const wt = wh ? H.t : maxT;
    // soldiers
    let st = Infinity, sv = null, sp = 0;
    for (let i = 0; i < sol.length; i++) {
      const v = sol[i];
      if (!v.alive || v === shooter || v === skipSol) continue;
      // quick reject
      const rx = v.x - sx, rz = v.z - sz, proj = rx * dx + rz * dz;
      if (proj < -1 || proj > wt + 1) continue;
      const t = raySoldier(v, sx, sy, sz, dx, dy, dz, wt);
      if (t < st) { st = t; sv = v; sp = _part; }
    }
    // other shootable entities (drones, gadgets)
    if (sv) {
      const dist = t0 + st;
      const fall = dist <= o.range0 ? 1 : dist >= o.range1 ? o.minDmg : 1 - (1 - o.minDmg) * (dist - o.range0) / (o.range1 - o.range0);
      let dmg = o.dmg * fall * dmgScale;
      const pm = sp === 0 ? (o.pellets > 1 ? 1.5 : 50) : sp === 2 ? 0.75 : 1;
      dmg *= pm;
      const px = sx + dx * st, py = sy + dy * st, pz = sz + dz * st;
      const dealt = damageSoldier(sim, sv, dmg, shooter, sp, o.wid, px, py, pz);
      if (shooter && dealt >= 0 && sv.team !== shooter.team) { shooter.hitsLanded++; }
      w.emit('impact', { x: px, y: py, z: pz, nx: -dx, ny: -dy, nz: -dz, mat: 'flesh', fx: 'blood', sid: -1 });
      hitSomething = true;
      power -= MATS.flesh.pen / Math.max(0.3, o.pen) * 0.6; dmgScale *= 0.7;
      if (power <= 0) { endT = dist; break; }
      skipSol = sv; t0 = dist + 0.3; skip = null;
      continue;
    }
    if (!wh) break;
    const c = H.col, dist = t0 + H.t;
    const px = sx + dx * H.t, py = sy + dy * H.t, pz = sz + dz * H.t;
    const m = MATS[c.mat] || MATS.concrete;
    const sf = c.surface;
    let stopped = m.pen >= 1;
    if (c.kind === 'glass') {
      sim.breakGlass(c.ref, px, py, pz, dx, dy, dz);
    } else if (sf) {
      if (sf.reinforced) stopped = true;
      else {
        const bar = sf.style === 'barricade';
        const r = (o.carve || 0.034) * (bar ? 1.5 : 1);
        const removed = w.carve(sf, sf.uOf(px, py, pz), sf.vOf(px, py, pz), r, 255, o.frameDmg || 0, (sim.rng() * 1e6) | 0, false, 0);
        w.emit('surfaceFx', { sid: sf.id, x: px, y: py, z: pz, nx: H.nx, ny: H.ny, nz: H.nz, amount: removed, style: sf.style, big: r > 0.08 });
        if (bar && sf.removedFraction > 0.5) sim.breakBarricade(sf, dx, dy, dz);
      }
    } else if (c.kind === 'door') {
      sim.damageDoor(c.ref, o.dmg * 0.35, dx, dz);
    } else if (c.kind === 'gadget') {
      if (c.ref && c.ref.onShot) stopped = c.ref.onShot(sim, o.dmg * dmgScale, shooter, px, py, pz, dist, o) || stopped;
    }
    w.emit('impact', { x: px, y: py, z: pz, nx: H.nx, ny: H.ny, nz: H.nz, mat: c.mat, fx: sf && sf.reinforced ? 'spark' : m.fx, sid: sf ? sf.id : -1, pen: !stopped, decal: !sf || sf.reinforced });
    hitSomething = true;
    if (stopped) { endT = dist; break; }
    const cost = m.pen / Math.max(0.3, o.pen);
    power -= cost; dmgScale *= Math.max(0.3, 1 - cost * 0.9);
    if (power <= 0) { endT = dist; break; }
    // exit decal / fx on the far side of thick penetrable things
    t0 = t0 + H.tOut + 0.005; skip = c; skipSol = null;
  }
  return endT;
}

function fireShot(sim, s, wst) {
  const st = wst.stats, def = st.def, w = sim.world;
  s.eye(E); s.dir(D);
  const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
  // up = right x forward
  const ux = -rz * D.y, uy = rz * D.x - rx * D.z, uz = rx * D.y;
  let spread = st.spreadHip + (st.spreadAds - st.spreadHip) * s.ads;
  if (def.pellets === 1) {
    let mv = 1 + Math.min(1.2, s.speed / 3.5) * (1 - s.ads * 0.6) * 0.9;
    if (!s.onGround) mv += 1.5;
    if (s.stance === 1) mv *= 0.85; else if (s.stance === 2) mv *= 0.7;
    spread = spread * mv + wst.bloom * (1 - s.ads * 0.75);
  }
  if (s.brain) spread += s.brain.aimSpread || 0;
  const tan = Math.tan(spread * DEG);
  const opts = {
    dmg: st.dmg, pen: def.pen, range0: st.range0, range1: st.range1, minDmg: def.minDmg, carve: def.carve, frameDmg: def.frameDmg,
    wid: wst.id, pellets: def.pellets, maxRange: def.pellets > 1 ? 45 : 120,
  };
  const ends = [];
  const predict = sim.rules.predict; // multiplayer client: cosmetic shot only, the server resolves hits
  for (let p = 0; p < def.pellets; p++) {
    const a = sim.rng() * Math.PI * 2, rr = tan * Math.pow(sim.rng(), def.pellets > 1 ? 0.5 : 0.75);
    const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
    let dx = D.x + rx * ca + ux * sa, dy = D.y + uy * sa, dz = D.z + rz * ca + uz * sa;
    const il = 1 / Math.hypot(dx, dy, dz); dx *= il; dy *= il; dz *= il;
    const t = predict ? (w.raycast(E.x, E.y, E.z, dx, dy, dz, opts.maxRange, F_BULLET, H) ? H.t : opts.maxRange) : castBullet(sim, s, E.x, E.y, E.z, dx, dy, dz, opts);
    ends.push(E.x + dx * t, E.y + dy * t, E.z + dz * t);
  }
  s.shots++;
  wst.shotsFired++;
  recoilKick(st, wst.shotIdx, K);
  const stanceMul = s.stance === 1 ? 0.85 : s.stance === 2 ? 0.65 : 1;
  s.kickV += K.v * stanceMul * (1 - s.ads * 0.12);
  s.kickH += K.h * stanceMul;
  wst.shotIdx++; wst.lastShot = sim.time;
  wst.bloom = Math.min(3.5, wst.bloom + def.bloom);
  w.emit('shot', { id: s.id, wid: wst.id, x: E.x, y: E.y, z: E.z, dx: D.x, dy: D.y, dz: D.z, ends, silent: st.silent, slot: s.slot, pellets: def.pellets, pred: !!predict });
  sim.noise(E.x, E.y, E.z, st.silent ? 11 : 55, s, 'shot');
}

export function startReload(sim, s, wst) {
  const st = wst.stats, def = st.def;
  if (wst.reloading || wst.ammo >= st.mag || (wst.reserve <= 0 && !sim.rules.infiniteAmmo)) return false;
  wst.reloading = true; wst.burstLeft = 0;
  wst.reloadT = def.shellReload ? def.reload + (wst.shellStarted ? 0 : 0.35) : (wst.ammo === 0 ? def.reloadEmpty : def.reload);
  wst.reloadDur = wst.reloadT; wst.shellStarted = true;
  sim.world.emit('reload', { id: s.id, wid: wst.id, dur: wst.reloadT, empty: wst.ammo === 0, shell: !!def.shellReload });
  sim.noise(s.x, s.y + 1, s.z, 6, s, 'reload');
  return true;
}

export function stepWeapon(sim, s, dt) {
  const cmd = s.cmd, w = sim.world;
  let wst = s.weapons[s.slot];
  if (!wst) return;
  // weapon switching
  if (cmd.slot !== s.slotNext && s.switchT <= 0 && s.useT <= 0 && s.weapons[cmd.slot]) {
    s.slotNext = cmd.slot;
    wst.reloading = false; wst.shellStarted = false; wst.burstLeft = 0;
    const next = s.weapons[s.slotNext];
    s.switchDur = 0.22 + next.stats.def.equip;
    s.switchT = s.switchDur;
    w.emit('switch', { id: s.id, slot: s.slotNext, dur: s.switchDur });
  }
  if (s.switchT > 0) {
    s.switchT -= dt;
    if (s.slot !== s.slotNext && s.switchT <= s.switchDur - 0.22) { s.slot = s.slotNext; }
    s.ads = Math.max(0, s.ads - dt * 6);
    return;
  }
  wst = s.weapons[s.slot];
  const st = wst.stats, def = st.def;
  const busy = s.vault || s.useT > 0 || s.meleeT > 0 || s.tool || s.throwT > 0;
  // ads
  const wantAds = (cmd.buttons & B.ADS) && !s.sprinting && !wst.reloading && !busy && (s.onGround || true);
  const ar = dt / st.adsTime;
  s.ads = wantAds ? Math.min(1, s.ads + ar) : Math.max(0, s.ads - ar * 1.2);
  // timers
  if (wst.cool > 0) wst.cool -= dt;
  if (wst.bloom > 0) wst.bloom = Math.max(0, wst.bloom - dt * (3 + wst.bloom * 2.5));
  if (wst.shotIdx > 0 && sim.time - wst.lastShot > Math.max(0.22, st.interval * 2.2)) wst.shotIdx = Math.max(0, wst.shotIdx - Math.ceil(dt * 30));
  // fire mode toggle
  if (s.pressed(B.MODE) && def.modes.length > 1) { wst.modeIdx = (wst.modeIdx + 1) % def.modes.length; w.emit('mode', { id: s.id, mode: def.modes[wst.modeIdx] }); }
  const mode = def.modes[wst.modeIdx];
  const noReload = sim.rules.noReload && (s === sim.localSoldier || !s.isBot);
  if (noReload && wst.ammo < st.mag) wst.ammo = st.mag;
  // reload
  if (s.pressed(B.RELOAD) && !busy) startReload(sim, s, wst);
  if (wst.reloading) {
    if (busy) { wst.reloading = false; wst.shellStarted = false; }
    else {
      wst.reloadT -= dt;
      if (def.shellReload && s.pressed(B.FIRE) && wst.ammo > 0) { wst.reloading = false; wst.shellStarted = false; }
      else if (wst.reloadT <= 0) {
        const inf = sim.rules.infiniteAmmo && (s === sim.localSoldier || sim.rules.infiniteAmmoAll);
        if (def.shellReload) {
          wst.ammo++; if (!inf) wst.reserve--;
          w.emit('shell', { id: s.id });
          wst.reloading = false;
          if (wst.ammo < st.mag && (wst.reserve > 0 || inf)) startReload(sim, s, wst); else { wst.shellStarted = false; w.emit('reloadDone', { id: s.id }); }
        } else {
          const need = st.mag - wst.ammo, take = inf ? need : Math.min(need, wst.reserve);
          wst.ammo += take; if (!inf) wst.reserve -= take;
          wst.reloading = false; w.emit('reloadDone', { id: s.id });
        }
      }
    }
  }
  // trigger
  const press = s.pressed(B.FIRE), held = s.held(B.FIRE);
  if (press) wst.queued = sim.time;
  if (busy || s.sprinting || wst.reloading) { wst.burstLeft = 0; return; }
  if (wst.cool < -dt) wst.cool = -dt;
  let guard = 0;
  while (wst.cool <= 0 && guard++ < 6) {
    let want = false;
    if (mode === 'auto') want = held;
    else if (mode === 'burst') { if (wst.burstLeft > 0) want = true; else if (sim.time - (wst.queued ?? -9) < 0.12) { wst.burstLeft = 3; wst.queued = -9; want = true; } }
    else { if (sim.time - (wst.queued ?? -9) < 0.12) { want = true; wst.queued = -9; } }
    if (!want) break;
    if (wst.ammo <= 0) {
      wst.burstLeft = 0;
      if (press || mode === 'auto') { if (press) w.emit('dry', { id: s.id }); startReload(sim, s, wst); }
      break;
    }
    const inf = sim.rules.infiniteAmmo && (s === sim.localSoldier || sim.rules.infiniteAmmoAll);
    if (!(noReload)) wst.ammo--;
    if (inf && wst.reserve < st.reserve) wst.reserve = st.reserve;
    fireShot(sim, s, wst);
    wst.cool += st.interval;
    if (mode === 'burst') { wst.burstLeft--; if (wst.burstLeft === 0) wst.cool += st.interval * 2.2; }
    if (mode === 'pump') w.emit('pump', { id: s.id });
  }
}

// Knife / rifle-butt strike: lethal to soldiers, opens drywall, breaks barricades.
export function stepMelee(sim, s, dt) {
  if (s.meleeT > 0) {
    s.meleeT -= dt;
    if (!s.meleeHit && s.meleeT <= 0.32) { s.meleeHit = true; meleeStrike(sim, s); }
    return;
  }
  if (s.pressed(B.MELEE) && !s.vault && s.useT <= 0 && !s.tool && s.switchT <= 0) {
    s.meleeT = 0.55; s.meleeHit = false;
    const wst = s.weapon; if (wst) { wst.reloading = false; wst.shellStarted = false; }
    sim.world.emit('melee', { id: s.id });
  }
}

function meleeStrike(sim, s) {
  const w = sim.world;
  s.eye(E); s.dir(D);
  const reach = 1.7;
  const wh = w.raycast(E.x, E.y, E.z, D.x, D.y, D.z, reach, F_BULLET, H);
  const wt = wh ? H.t : reach;
  let best = Infinity, bv = null;
  for (const v of sim.soldiers) {
    if (!v.alive || v === s) continue;
    const t = raySoldier(v, E.x, E.y, E.z, D.x, D.y, D.z, wt);
    if (t < best) { best = t; bv = v; }
  }
  if (bv && (bv.team !== s.team || sim.rules.friendlyFire)) {
    damageSoldier(sim, bv, 120, s, 1, 'melee', E.x + D.x * best, E.y + D.y * best, E.z + D.z * best);
    w.emit('meleeHit', { id: s.id, x: E.x + D.x * best, y: E.y + D.y * best, z: E.z + D.z * best, mat: 'flesh' });
    return;
  }
  if (!wh) return;
  const c = H.col, px = E.x + D.x * H.t, py = E.y + D.y * H.t, pz = E.z + D.z * H.t;
  w.emit('meleeHit', { id: s.id, x: px, y: py, z: pz, mat: c.mat });
  sim.noise(px, py, pz, 14, s, 'melee');
  const sf = c.surface;
  if (c.kind === 'glass') sim.breakGlass(c.ref, px, py, pz, D.x, D.y, D.z);
  else if (sf) {
    if (sf.reinforced) return;
    if (sf.style === 'barricade') {
      sf.hits++;
      const removed = w.carve(sf, sf.uOf(px, py, pz), sf.vOf(px, py, pz), 0.3, 255, 0, (sim.rng() * 1e6) | 0);
      w.emit('surfaceFx', { sid: sf.id, x: px, y: py, z: pz, nx: H.nx, ny: H.ny, nz: H.nz, amount: removed, style: sf.style, big: true });
      if (sf.hits >= 3 || sf.removedFraction > 0.5) sim.breakBarricade(sf, D.x, D.y, D.z);
    } else {
      const removed = w.carve(sf, sf.uOf(px, py, pz), sf.vOf(px, py, pz), 0.27, 255, 130, (sim.rng() * 1e6) | 0);
      w.emit('surfaceFx', { sid: sf.id, x: px, y: py, z: pz, nx: H.nx, ny: H.ny, nz: H.nz, amount: removed, style: sf.style, big: true });
    }
  } else if (c.kind === 'door') sim.damageDoor(c.ref, 60, D.x, D.z);
  else if (c.kind === 'gadget' && c.ref && c.ref.onShot) c.ref.onShot(sim, 200, s);
}

// Explosion: carves every nearby destructible surface, breaks glass/doors/gadgets
// and damages soldiers with cover taken into account.
export function explode(sim, x, y, z, o) {
  const w = sim.world;
  const R = o.radius, cr = o.carveR ?? 0.9, fr = o.frameR ?? cr * 0.6;
  w.emit('explosion', { x, y, z, r: R, kind: o.kind || 'frag', big: cr > 0.8 });
  sim.noise(x, y, z, 70, o.owner, 'explosion');
  const seed = (sim.rng() * 1e6) | 0;
  for (const sf of w.surfaces) {
    if (!sf.present) continue;
    const c = sf.collider;
    if (x < c.x0 - cr || x > c.x1 + cr || y < c.y0 - cr || y > c.y1 + cr || z < c.z0 - cr || z > c.z1 + cr) continue;
    const dn = Math.abs(sf.nOf(x, y, z) - sf.n);
    if (dn > cr) continue;
    if (sf.style === 'barricade') { sim.breakBarricade(sf, 0, 0, 0); continue; }
    if (sf.reinforced && !o.force) { w.carve(sf, sf.uOf(x, y, z), sf.vOf(x, y, z), 0.01, 0, 0, seed, false, cr * 0.9); continue; }
    const k = Math.sqrt(Math.max(0, 1 - (dn / cr) * (dn / cr)));
    const u = sf.uOf(x, y, z), v = sf.vOf(x, y, z);
    let removed = 0;
    if (cr * k > 0.05) removed += w.carve(sf, u, v, cr * k, 255, 0, seed, !!o.force, cr * 0.7);
    if (fr * k > 0.05) removed += w.carve(sf, u, v, fr * k, 255, 255, seed + 7, !!o.force, 0);
    if (removed > 0) {
      const p = sf.point(Math.max(sf.u0, Math.min(sf.u1, u)), Math.max(sf.v0, Math.min(sf.v1, v)), E);
      const sgn = sf.nOf(x, y, z) >= sf.n ? -1 : 1;
      w.emit('surfaceFx', { sid: sf.id, x: p.x, y: p.y, z: p.z, nx: sf.axis === 0 ? sgn : 0, ny: sf.axis === 1 ? sgn : 0, nz: sf.axis === 2 ? sgn : 0, amount: removed, style: sf.style, big: true, blast: true });
    }
  }
  sim.blastObjects(x, y, z, Math.max(cr * 1.6, 1.6), o);
  if (o.dmg > 0) {
    for (const v of sim.soldiers) {
      if (!v.alive) continue;
      const tx = v.x, ty = v.y + v.height * 0.6, tz = v.z;
      let dx = tx - x, dy = ty - y, dz = tz - z;
      const d = Math.hypot(dx, dy, dz);
      if (d > R) continue;
      let scale = 1;
      if (d > 0.3) {
        dx /= d; dy /= d; dz /= d;
        if (w.raycast(x, y, z, dx, dy, dz, d, F_BULLET, H2)) {
          const m = MATS[H2.col.mat] || MATS.concrete;
          scale = m.pen >= 1 || (H2.col.surface && H2.col.surface.reinforced) ? 0 : 0.35;
        }
      }
      if (scale <= 0) continue;
      const fall = Math.max(0, 1 - d / R);
      let dmg = o.dmg * fall * fall * scale + (d < 1.2 ? o.dmg * 0.4 * scale : 0);
      if (o.owner && v !== o.owner && v.team === o.owner.team) dmg *= sim.rules.friendlyFire ? 1 : 0.0;
      else if (v === o.owner) dmg *= 0.6;
      if (dmg >= 1) {
        const hp = v.hp;
        // bypass team filter for self damage
        if (v === o.owner) { v.hp -= Math.round(dmg); w.emit('hit', { victim: v.id, attacker: v.id, dmg: Math.round(dmg), part: 1, killed: v.hp <= 0, x: v.x, y: v.y + 1, z: v.z, wid: o.kind }); if (v.hp <= 0) killSoldier(sim, v, null, o.kind, false); }
        else damageSoldier(sim, v, dmg, o.owner, 1, o.kind || 'explosion', v.x, v.y + 1, v.z);
        void hp;
      }
    }
  }
}

// Flash / stun effect with line of sight and facing taken into account.
export function flashbang(sim, x, y, z, owner) {
  const w = sim.world;
  w.emit('flash', { x, y, z });
  sim.noise(x, y, z, 45, owner, 'explosion');
  for (const v of sim.soldiers) {
    if (!v.alive) continue;
    v.eye(E);
    const dx = x - E.x, dy = y - E.y, dz = z - E.z, d = Math.hypot(dx, dy, dz);
    if (d > 12) continue;
    if (d > 0.2 && !w.los(E.x, E.y, E.z, x, y, z, F_VISION)) { if (d < 5) v.deaf = Math.max(v.deaf, 1.5); continue; }
    v.dir(D);
    const facing = d > 0.2 ? (dx * D.x + dy * D.y + dz * D.z) / d : 1;
    const base = Math.max(0, 1 - d / 12);
    const amt = base * (facing > 0.2 ? 1 : facing > -0.3 ? 0.55 : 0.25);
    v.blind = Math.max(v.blind, 0.6 + amt * 3.4);
    v.deaf = Math.max(v.deaf, 1 + amt * 3);
    w.emit('blinded', { id: v.id, amt: v.blind });
  }
}

export { H as bulletHit };
