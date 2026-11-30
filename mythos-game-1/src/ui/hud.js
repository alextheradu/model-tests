// In-game HUD and the fog-of-war station map.

import { TILE, T_SOLID, T_ROOM, T_TUNNEL, WEAPONS, WEAPON_ORDER, AMMO_LABEL, ROOM_LABEL, PLAYER } from '../core/config.js';

const $ = (s) => document.querySelector(s);
const PX = 10;      // base map pixels per tile

export class StationMap {
  constructor(game) {
    this.game = game; this.mini = $('#minimap'); this.mctx = this.mini.getContext('2d'); this.big = $('#bigmap'); this.bctx = this.big.getContext('2d');
    this.base = document.createElement('canvas'); this.bx = this.base.getContext('2d'); this.dirty = true; this.revealT = 0; this.zoom = 1.6; this.open = false; this.pan = { x: 0, y: 0 }; this.bzoom = 1.4; this.t = 0;
    let drag = null;
    this.big.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, px: this.pan.x, py: this.pan.y }; });
    addEventListener('mousemove', (e) => { if (drag && this.open) { this.pan.x = drag.px + (e.clientX - drag.x) / this.bzoom; this.pan.y = drag.py + (e.clientY - drag.y) / this.bzoom; } });
    addEventListener('mouseup', () => { drag = null; });
    this.big.addEventListener('wheel', (e) => { this.bzoom = Math.max(0.6, Math.min(4, this.bzoom * (e.deltaY < 0 ? 1.15 : 0.87))); }, { passive: true });
  }
  setWorld(world, seen) {
    this.world = world; const L = world.layout; this.L = L;
    this.seen = new Uint8Array(L.W * L.H); this.visited = new Set();
    if (seen) { try { const bin = atob(seen); for (let i = 0; i < this.seen.length; i++) this.seen[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1; } catch (e) { /* ignore corrupt fog data */ } }
    this.base.width = L.W * PX; this.base.height = L.H * PX; this.dirty = true; this.pan = { x: 0, y: 0 };
  }
  serialize() { let s = ''; for (let i = 0; i < this.seen.length; i += 8) { let b = 0; for (let j = 0; j < 8 && i + j < this.seen.length; j++) b |= this.seen[i + j] << j; s += String.fromCharCode(b); } return btoa(s); }
  reveal(px, pz) {
    const L = this.L, nav = this.world.nav, ti = Math.floor(px / TILE), tj = Math.floor(pz / TILE), R = 5;
    const rid = L.roomId[tj * L.W + ti];
    if (rid >= 0 && !this.visited.has(rid)) { this.visited.add(rid); const r = L.rooms[rid]; for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) if (!this.seen[j * L.W + i]) { this.seen[j * L.W + i] = 1; this.dirty = true; } }
    for (let j = tj - R; j <= tj + R; j++) for (let i = ti - R; i <= ti + R; i++) {
      if (i < 0 || j < 0 || i >= L.W || j >= L.H) continue; const k = j * L.W + i;
      if (this.seen[k] || L.tiles[k] === T_SOLID) continue;
      if ((i - ti) * (i - ti) + (j - tj) * (j - tj) > R * R) continue;
      if (nav.los(px, pz, (i + 0.5) * TILE, (j + 0.5) * TILE)) { this.seen[k] = 1; this.dirty = true; }
    }
  }
  redraw() {
    const L = this.L, c = this.bx, W = L.W, H = L.H; this.dirty = false;
    c.clearRect(0, 0, this.base.width, this.base.height);
    const accent = '#' + this.world.cfg.palette.accent.toString(16).padStart(6, '0');
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; if (!this.seen[k]) continue; const t = L.tiles[k];
      c.fillStyle = t === T_ROOM ? 'rgba(46,78,98,0.9)' : t === T_TUNNEL ? 'rgba(92,70,30,0.9)' : 'rgba(30,52,68,0.9)';
      c.fillRect(i * PX, j * PX, PX, PX);
    }
    c.strokeStyle = accent; c.globalAlpha = 0.75; c.lineWidth = 1.2; c.beginPath();
    const solid = (i, j) => i < 0 || j < 0 || i >= W || j >= H || L.tiles[j * W + i] === T_SOLID;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!this.seen[j * W + i]) continue; const x = i * PX, y = j * PX;
      if (solid(i, j - 1)) { c.moveTo(x, y); c.lineTo(x + PX, y); } if (solid(i, j + 1)) { c.moveTo(x, y + PX); c.lineTo(x + PX, y + PX); }
      if (solid(i - 1, j)) { c.moveTo(x, y); c.lineTo(x, y + PX); } if (solid(i + 1, j)) { c.moveTo(x + PX, y); c.lineTo(x + PX, y + PX); }
    }
    c.stroke(); c.globalAlpha = 1;
    c.strokeStyle = '#9fd0ff'; c.lineWidth = 2; c.beginPath();
    for (const w of L.windows) { if (!this.seen[w.y * W + w.x]) continue; const x = w.x * PX, y = w.y * PX; if (w.side === 'N') { c.moveTo(x, y); c.lineTo(x + PX, y); } else if (w.side === 'S') { c.moveTo(x, y + PX); c.lineTo(x + PX, y + PX); } else if (w.side === 'W') { c.moveTo(x, y); c.lineTo(x, y + PX); } else { c.moveTo(x + PX, y); c.lineTo(x + PX, y + PX); } }
    c.stroke();
  }
  overlay(c, scale, detail) {
    const g = this.game, L = this.L, W = L.W, m = PX / TILE, world = this.world, t = this.t;
    for (const d of world.doors) {
      if (d.arch || !this.seen[d.d.y * W + d.d.x]) continue;
      c.fillStyle = d.locked ? '#ff3b30' : d.lock ? '#3dffa0' : '#8fe6ff';
      const x = d.x * m, y = d.z * m; if (d.d.axis === 'z') c.fillRect(x - PX * 0.32, y - 1.2, PX * 0.64, 2.4); else c.fillRect(x - 1.2, y - PX * 0.32, 2.4, PX * 0.64);
    }
    for (const it of world.interactables) {
      if (!this.seen[Math.floor(it.d.z / TILE) * W + Math.floor(it.d.x / TILE)]) continue;
      const x = it.d.x * m, y = it.d.z * m, k = it.kind;
      if (k === 'container' || k === 'liftpad') continue;
      c.fillStyle = k === 'elevator' || k === 'pod' ? '#3dffa0' : k === 'fabricator' ? '#3dffa0' : '#39d5ff';
      if (k === 'elevator' || k === 'pod') { c.beginPath(); c.arc(x, y, 4, 0, 6.283); c.lineWidth = 1.6; c.strokeStyle = '#3dffa0'; c.stroke(); } else c.fillRect(x - 2, y - 2, 4, 4);
    }
    if (detail) {
      c.fillStyle = 'rgba(200,225,240,0.75)'; c.font = `600 ${Math.max(5, 6.5)}px "Segoe UI", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const r of L.rooms) if (this.visited.has(r.id) || this.seen[Math.floor(r.cy) * W + Math.floor(r.cx)]) c.fillText(ROOM_LABEL[r.type] || '', r.cx * PX, r.cy * PX);
    }
    for (const e of g.enemies.list) {
      const near = Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z);
      if (!(e.state === 'combat' || (near < 14 && e.canSee) || near < 6)) continue;
      c.fillStyle = e.state === 'combat' ? '#ff4a3a' : '#ffb030'; c.beginPath(); c.arc(e.pos.x * m, e.pos.z * m, e.type === 'enforcer' ? 3.2 : 2.3, 0, 6.283); c.fill();
    }
    for (const x of g.enemies.extra) if (!x.dead && x.pos) { c.fillStyle = '#ff3355'; c.beginPath(); c.arc(x.pos.x * m, x.pos.z * m, x.maxHp ? 6 : 3, 0, 6.283); c.fill(); }
    // objective beacons
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    for (const o of g.objectives.targets()) {
      c.strokeStyle = '#ffb030'; c.fillStyle = '#ffb030'; c.lineWidth = 1.5; c.beginPath(); c.arc(o.x * m, o.z * m, 3 + pulse * 4, 0, 6.283); c.stroke(); c.beginPath(); c.arc(o.x * m, o.z * m, 2, 0, 6.283); c.fill();
    }
    // player
    const p = g.player; c.save(); c.translate(p.pos.x * m, p.pos.z * m); c.rotate(-p.yaw);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 26, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -6); c.lineTo(4.2, 4.5); c.lineTo(0, 2.2); c.lineTo(-4.2, 4.5); c.closePath(); c.fill(); c.restore();
  }
  update(dt) {
    if (!this.world) return; const g = this.game, p = g.player; this.t += dt;
    this.revealT -= dt; if (this.revealT <= 0) { this.revealT = 0.2; this.reveal(p.pos.x, p.pos.z); }
    if (this.dirty) this.redraw();
    const c = this.mctx, S = 200, m = PX / TILE, z = this.zoom;
    c.clearRect(0, 0, S, S); c.save(); c.translate(S / 2, S / 2); c.scale(z, z); c.translate(-p.pos.x * m, -p.pos.z * m);
    c.drawImage(this.base, 0, 0); this.overlay(c, z, false); c.restore();
    // edge arrows toward off-map objectives
    for (const o of g.objectives.targets()) {
      const dx = (o.x - p.pos.x) * m * z, dy = (o.z - p.pos.z) * m * z;
      if (Math.abs(dx) < S / 2 - 8 && Math.abs(dy) < S / 2 - 8) continue;
      const a = Math.atan2(dy, dx), r = S / 2 - 12, k = Math.min(r / Math.abs(Math.cos(a) || 1e-6), r / Math.abs(Math.sin(a) || 1e-6));
      c.save(); c.translate(S / 2 + Math.cos(a) * k, S / 2 + Math.sin(a) * k); c.rotate(a); c.fillStyle = '#ffb030'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-4, -5); c.lineTo(-4, 5); c.closePath(); c.fill(); c.restore();
    }
  }
  drawBig() {
    const cv = this.big, c = this.bctx, dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    if (this.dirty) this.redraw();
    const fit = Math.min(w / this.base.width, h / this.base.height) * 0.92, z = fit * this.bzoom;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-this.base.width / 2 + this.pan.x, -this.base.height / 2 + this.pan.y);
    c.strokeStyle = 'rgba(120,180,210,0.08)'; c.lineWidth = 0.5; c.beginPath(); for (let i = 0; i <= this.L.W; i += 4) { c.moveTo(i * PX, 0); c.lineTo(i * PX, this.base.height); } for (let j = 0; j <= this.L.H; j += 4) { c.moveTo(0, j * PX); c.lineTo(this.base.width, j * PX); } c.stroke();
    c.drawImage(this.base, 0, 0); this.overlay(c, z, true); c.restore();
  }
}

export class HUD {
  constructor(game) {
    this.game = game; this.el = $('#hud'); this.map = new StationMap(game); this.fpsT = 0; this.frames = 0; this.subT = 0; this.bannerT = 0; this.hitT = 0; this.last = {};
    this.slots = WEAPON_ORDER.map((k, i) => { const s = document.createElement('span'); s.textContent = i + 1; $('#w-slots').appendChild(s); return s; });
    this.circle = $('#charge circle');
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  set(sel, key, value) { const k = sel + key; if (this.last[k] === value) return false; this.last[k] = value; return true; }
  text(sel, v) { if (this.set(sel, 't', v)) $(sel).textContent = v; }
  notify(text, kind = 'item') {
    if (!text) return; const f = $('#feed'), d = document.createElement('div'); d.className = kind; d.textContent = text; f.appendChild(d);
    while (f.children.length > 6) f.removeChild(f.firstChild); setTimeout(() => d.remove(), 3800);
  }
  banner(title, sub = '') { const b = $('#banner'); b.querySelector('.bt').textContent = title; b.querySelector('.bs').textContent = sub; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; this.bannerT = 4.2; }
  subtitle(who, text, dur = 4.5) { const s = $('#subtitle'); s.querySelector('b').textContent = who; s.querySelector('span').textContent = text; s.classList.remove('hidden'); this.subT = dur; }
  hitmarker(weak, kill) { const h = $('#hitmarker'); h.className = kill ? 'kill' : weak ? 'weak' : ''; h.style.opacity = 1; this.hitT = kill ? 0.3 : 0.14; }
  damageFrom(angle) { const d = $('#dmgdir'), i = document.createElement('i'); i.style.transform = `rotate(${-angle}rad)`; d.appendChild(i); setTimeout(() => i.remove(), 1100); }
  prompt(text, locked = false) {
    const p = $('#prompt'); if (!text) { if (this.set('#prompt', 'v', '')) { p.classList.add('hidden'); $('#crosshair').classList.remove('interact'); } return; }
    if (this.set('#prompt', 'v', text + locked)) { p.classList.remove('hidden'); p.classList.toggle('locked', locked); p.querySelector('span').textContent = text; $('#crosshair').classList.add('interact'); }
  }
  setObjective(title, steps) {
    $('#obj-title').textContent = title; const ul = $('#obj-steps'); const prev = this.stepState || []; ul.innerHTML = '';
    steps.forEach((s, i) => { const li = document.createElement('li'); li.textContent = s.text; if (s.done) li.className = 'done'; else if (prev[i] !== s.text) li.className = 'new'; ul.appendChild(li); });
    this.stepState = steps.map((s) => s.text);
  }
  setDeck(code, name) { $('#deck-code').textContent = code; $('#deck-name').textContent = name; }
  setBoss(name, frac = 1, nodes = 0) {
    const b = $('#bossbar'); if (!name) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden'); b.querySelector('.bossname').textContent = name; b.querySelector('.bossmeter i').style.width = (frac * 100).toFixed(1) + '%';
    b.querySelector('.bossnodes').textContent = nodes > 0 ? `SHIELDED  //  RELAY NODES ${'◆'.repeat(nodes)}${'◇'.repeat(3 - nodes)}` : '';
  }
  setTimer(sec) { const t = $('#timer'); if (sec == null) { t.classList.add('hidden'); return; } t.classList.remove('hidden'); t.classList.toggle('crit', sec < 30); const s = Math.max(0, Math.ceil(sec)); t.querySelector('.tv').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  update(dt) {
    const g = this.game, p = g.player, w = p.weapons, d = w.def, inv = p.inv;
    const shieldMax = p.maxShield + inv.upgrades.shield * 25, staMax = PLAYER.staminaMax + inv.upgrades.stamina * 30;
    const sh = Math.round(p.shield), hp = Math.ceil(p.hp);
    if (this.set('sh', 'w', sh)) { $('.bar.shield i').style.width = (p.shield / shieldMax) * 100 + '%'; $('#v-shield').textContent = sh; }
    if (this.set('hp', 'w', hp)) { $('.bar.health i').style.width = (p.hp / p.maxHp) * 100 + '%'; $('#v-hp').textContent = hp; $('.bar.health').classList.toggle('low', p.hp < 35); }
    const st = Math.round((p.stamina / staMax) * 50); if (this.set('st', 'w', st + (p.exhausted ? 'x' : ''))) { $('.bar.stamina i').style.width = st * 2 + '%'; $('.bar.stamina').classList.toggle('ex', p.exhausted); }
    if (this.set('med', 'n', inv.medkits)) $('#c-med b').textContent = inv.medkits;
    if (this.set('scr', 'n', inv.scrap)) $('#c-scrap b').textContent = inv.scrap;
    if (this.set('cel', 'n', inv.cells)) { $('#c-cell b').textContent = inv.cells; $('#c-cell').classList.toggle('hidden', inv.cells <= 0); }
    if (this.set('kr', 'n', !!inv.keys.red)) $('#c-red').classList.toggle('hidden', !inv.keys.red);
    if (this.set('kb', 'n', !!inv.keys.blue)) $('#c-blue').classList.toggle('hidden', !inv.keys.blue);
    if (this.set('fl', 'n', p.flashOn)) $('#c-light').classList.toggle('on', p.flashOn);
    // weapon block
    this.text('#w-name', d.name); this.text('#w-mag', String(w.mag)); this.text('#w-res', String(w.reserve)); this.text('#w-type', w.reload ? 'RELOADING' : AMMO_LABEL[d.ammo]);
    if (this.set('magc', 'c', w.mag === 0 ? 2 : w.mag <= d.mag * 0.25 ? 1 : 0)) { const m = $('#w-mag'); m.classList.toggle('empty', w.mag === 0); m.classList.toggle('low', w.mag > 0 && w.mag <= d.mag * 0.25); }
    const slotKey = WEAPON_ORDER.map((k) => (inv.weapons[k] ? (k === w.current ? 'c' : 'o') : '-')).join('');
    if (this.set('slots', 'k', slotKey)) this.slots.forEach((s, i) => { s.className = slotKey[i] === 'c' ? 'own cur' : slotKey[i] === 'o' ? 'own' : ''; });
    // crosshair
    const gap = Math.round(5 + w.spreadNow * 4.2 + w.kick * 20); if (this.set('gap', 'g', gap)) $('#crosshair').style.setProperty('--gap', gap + 'px');
    const ch = Math.round(w.charge * 100); if (this.set('chg', 'c', ch)) { $('#charge').style.opacity = ch > 0 ? 1 : 0; this.circle.style.strokeDashoffset = 100.5 * (1 - w.charge); }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('#hitmarker').style.opacity = 0; }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('#subtitle').classList.add('hidden'); }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('#banner').classList.add('hidden'); }
    // detection meter: the highest awareness of any unit that has not yet engaged
    let aw = 0, hot = false; for (const e of g.enemies.list) { if (e.state === 'combat') { hot = true; } else if (e.awareness > aw) aw = e.awareness; }
    const dv = hot ? 100 : Math.round(aw * 100); if (this.set('det', 'v', dv + (hot ? 'h' : ''))) { const el = $('#detect'); el.classList.toggle('hidden', dv < 4); el.classList.toggle('hot', hot); el.firstElementChild.style.width = dv + '%'; }
    this.map.update(dt);
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { const f = $('#fps'); if (g.settings.data.showFps) { f.classList.remove('hidden'); f.textContent = `${Math.round(this.frames / this.fpsT)} FPS  //  ${g.renderer.info.render.calls} DRAWS  //  ${(g.renderer.info.render.triangles / 1000).toFixed(0)}K TRIS`; } else f.classList.add('hidden'); this.frames = 0; this.fpsT = 0; }
  }
}
