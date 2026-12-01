// Tactical HUD (DOM overlay). Values are cached so the DOM is only touched when
// something actually changes.
import { WEAPONS } from '../sim/weapons.js';
import { ABILITIES, GADGETS } from '../sim/operators.js';
import { ownDrone } from '../sim/gadgets.js';

const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const fmtTime = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const P = { x: 0, y: 0, behind: false };

export class HUD {
  constructor(root, settings, input) {
    this.settings = settings; this.input = input;
    const r = this.root = el('div', 'hud', root);
    this.cache = {};
    // crosshair + hit marker
    this.cross = el('canvas', 'hud-cross', r); this.cross.width = this.cross.height = 128; this.cx = this.cross.getContext('2d');
    this.hm = el('div', 'hud-hitmarker', r, '<i></i><i></i><i></i><i></i>');
    this.dmgArc = el('div', 'hud-dmgarc', r);
    // top bar
    const top = el('div', 'hud-top', r);
    this.teamL = el('div', 'hud-team l', top); this.scoreL = el('div', 'hud-score l', top, '0');
    const mid = el('div', 'hud-clock', top); this.phase = el('div', 'hud-phase', mid); this.timer = el('div', 'hud-timer', mid, '0:00');
    this.scoreR = el('div', 'hud-score r', top, '0'); this.teamR = el('div', 'hud-team r', top);
    // compass + location
    const cw = el('div', 'hud-compasswrap', r);
    this.compass = el('canvas', 'hud-compass', cw); this.compass.width = 520; this.compass.height = 34; this.cc = this.compass.getContext('2d');
    this.loc = el('div', 'hud-loc', cw);
    // bottom left: health
    const bl = el('div', 'hud-bl', r);
    this.opName = el('div', 'hud-op', bl);
    const hb = el('div', 'hud-hpbar', bl); this.hpFill = el('div', 'hud-hpfill', hb); this.hpNum = el('div', 'hud-hpnum', bl, '100');
    this.stance = el('div', 'hud-stance', bl);
    // bottom right: weapon
    const br = el('div', 'hud-br', r);
    this.gadgets = el('div', 'hud-gadgets', br);
    this.gAb = el('div', 'hud-gad', this.gadgets); this.gGd = el('div', 'hud-gad', this.gadgets); this.gTl = el('div', 'hud-gad', this.gadgets);
    const wrow = el('div', 'hud-weapon', br);
    this.wName = el('div', 'hud-wname', wrow); this.wMode = el('div', 'hud-wmode', wrow);
    const arow = el('div', 'hud-ammo', br); this.ammo = el('span', 'hud-ammo-cur', arow, '30'); this.reserve = el('span', 'hud-ammo-res', arow, '/ 150');
    this.slots = el('div', 'hud-slots', br);
    // feeds
    this.feed = el('div', 'hud-feed', r);
    this.noticeEl = el('div', 'hud-notice', r);
    this.bannerEl = el('div', 'hud-banner', r); this.bTitle = el('div', 'hud-banner-t', this.bannerEl); this.bSub = el('div', 'hud-banner-s', this.bannerEl);
    this.prompt = el('div', 'hud-prompt', r); this.pKey = el('span', 'hud-key', this.prompt); this.pText = el('span', '', this.prompt); this.pBar = el('div', 'hud-pbar', this.prompt); this.pFill = el('div', 'hud-pfill', this.pBar);
    this.hint = el('div', 'hud-hint', r);
    this.markers = el('div', 'hud-markers', r); this.mkPool = [];
    this.tool = el('div', 'hud-tool', r); this.toolLabel = el('div', 'hud-tool-label', this.tool); this.toolHint = el('div', 'hud-tool-hint', this.tool);
    this.spec = el('div', 'hud-spec', r);
    this.board = el('div', 'hud-board', r);
    this.train = el('div', 'hud-train', r); this.trTitle = el('div', 'hud-train-title', this.train); this.trBig = el('div', 'hud-train-big', this.train); this.trLines = el('div', 'hud-train-lines', this.train);
    this.trCanvas = el('canvas', 'hud-train-pattern', this.train); this.trCanvas.width = 180; this.trCanvas.height = 180;
    this.spike = el('div', 'hud-spike', r);
    this.nums = el('div', 'hud-nums', r);
    this.noticeT = 0; this.bannerT = 0; this.hmT = 0; this.arcs = []; this.feedItems = []; this.boardT = 0; this.crossKey = ''; this.patN = -1;
    this.visible = true;
    this.setVisible(false);
  }

  setVisible(v) { this.visible = v; this.root.style.display = v ? '' : 'none'; }
  set(key, node, text) { if (this.cache[key] !== text) { this.cache[key] = text; node.textContent = text; } }
  cls(key, node, name, on) { const k = key + name; if (this.cache[k] !== on) { this.cache[k] = on; node.classList.toggle(name, on); } }

  hitmarker(head, killed) { this.hm.className = 'hud-hitmarker on' + (killed ? ' kill' : '') + (head ? ' head' : ''); this.hmT = killed ? 0.35 : 0.16; }
  damageFrom(x, z) { this.arcs.push({ x, z, t: 1.6 }); if (this.arcs.length > 4) this.arcs.shift(); }
  notice(text) { this.noticeEl.textContent = text; this.noticeEl.classList.add('on'); this.noticeT = 2.2; }
  banner(title, sub, secs = 3, color = '#7fe0ff') { this.bTitle.textContent = title; this.bSub.textContent = sub || ''; this.bannerEl.style.setProperty('--c', color); this.bannerEl.classList.remove('on'); void this.bannerEl.offsetWidth; this.bannerEl.classList.add('on'); this.bannerT = secs; }
  killfeed(a, v, wid, head, local) {
    if (!v) return;
    const d = el('div', 'hud-kill');
    const side = (s) => !local ? 'n' : s.team === local.team ? 'f' : 'e';
    const wn = WEAPONS[wid] ? WEAPONS[wid].name : (wid || 'ELIMINATED').toUpperCase();
    d.innerHTML = (a && a !== v ? `<b class="${side(a)}">${a.name}</b>` : '') + `<span>${wn}${head ? ' <em>HS</em>' : ''}</span><b class="${side(v)}">${v.name}</b>`;
    if (local && (a === local || v === local)) d.classList.add('me');
    this.feed.appendChild(d); this.feedItems.push({ d, t: 6 });
    if (this.feedItems.length > 6) { const o = this.feedItems.shift(); o.d.remove(); }
  }
  damageNumber(x, y, z, dmg, head) { const d = el('div', 'hud-num' + (head ? ' head' : ''), this.nums, String(dmg)); this.numList = this.numList || []; this.numList.push({ d, x, y, z, t: 0.8 }); if (this.numList.length > 14) { const o = this.numList.shift(); o.d.remove(); } }

  _marker(i) { let m = this.mkPool[i]; if (!m) { m = el('div', 'hud-marker', this.markers); m.icon = el('i', '', m); m.lab = el('span', '', m); this.mkPool[i] = m; } return m; }

  drawCross(spread, ads, show) {
    const c = this.settings.data.crosshair;
    const gap = Math.round(c.gap + (c.dynamic ? spread * 5.5 : 0));
    const key = [c.style, c.color, c.size, gap, c.thickness, c.dot, c.opacity, c.outline, show].join('|');
    const op = show ? c.opacity * (1 - ads) : 0;
    if (this.cache.crossOp !== op) { this.cache.crossOp = op; this.cross.style.opacity = op.toFixed(2); }
    if (key === this.crossKey) return; this.crossKey = key;
    const x = this.cx; x.clearRect(0, 0, 128, 128); if (!show) return;
    const t = c.thickness, s = c.size, m = 64;
    const bar = (ax, ay, w, h) => { if (c.outline) { x.fillStyle = 'rgba(0,0,0,0.7)'; x.fillRect(ax - 1, ay - 1, w + 2, h + 2); } x.fillStyle = c.color; x.fillRect(ax, ay, w, h); };
    if (c.style === 'cross' || c.style === 'crossdot') { bar(m - t / 2, m - gap - s, t, s); bar(m - t / 2, m + gap, t, s); bar(m - gap - s, m - t / 2, s, t); bar(m + gap, m - t / 2, s, t); }
    if (c.style === 'circle') { x.lineWidth = t + (c.outline ? 2 : 0); if (c.outline) { x.strokeStyle = 'rgba(0,0,0,0.7)'; x.beginPath(); x.arc(m, m, gap + s * 0.6, 0, 6.283); x.stroke(); } x.lineWidth = t; x.strokeStyle = c.color; x.beginPath(); x.arc(m, m, gap + s * 0.6, 0, 6.283); x.stroke(); }
    if (c.dot || c.style === 'dot') bar(m - Math.max(1, t / 2), m - Math.max(1, t / 2), Math.max(2, t), Math.max(2, t));
  }

  drawCompass(yaw, objBearing) {
    const key = Math.round(yaw * 180 / Math.PI * 2) + '|' + (objBearing === null ? 'n' : Math.round(objBearing * 60));
    if (this.cache.comp === key) return; this.cache.comp = key;
    const x = this.cc, W = 520, H = 34; x.clearRect(0, 0, W, H);
    const deg = ((-yaw * 180 / Math.PI) % 360 + 360) % 360; // 0 = north (-Z), clockwise
    const ppd = 3.2;
    x.textAlign = 'center'; x.font = '600 13px Rajdhani, sans-serif';
    for (let d = Math.floor((deg - 85) / 5) * 5; d <= deg + 85; d += 5) {
      const px = W / 2 + (d - deg) * ppd, dd = ((d % 360) + 360) % 360;
      const fade = Math.max(0, 1 - Math.abs(px - W / 2) / (W / 2)); x.globalAlpha = fade;
      if (dd % 45 === 0) { x.fillStyle = dd % 90 === 0 ? '#ffffff' : '#b8c6cf'; x.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][dd / 45], px, 15); x.fillRect(px - 1, 20, 2, 9); }
      else if (dd % 15 === 0) { x.fillStyle = '#9fb0ba'; x.fillText(String(dd), px, 14); x.fillRect(px - 0.5, 22, 1, 7); }
      else { x.fillStyle = '#6f808a'; x.fillRect(px - 0.5, 25, 1, 4); }
    }
    x.globalAlpha = 1;
    if (objBearing !== null) { let rel = ((objBearing - deg + 540) % 360) - 180; const px = W / 2 + Math.max(-80, Math.min(80, rel)) * ppd; x.fillStyle = '#ffb347'; x.beginPath(); x.moveTo(px, 33); x.lineTo(px - 6, 22); x.lineTo(px + 6, 22); x.fill(); }
    x.fillStyle = '#35c8ff'; x.fillRect(W / 2 - 1, 0, 2, 6);
  }

  update(dt, g) {
    if (!this.visible) return;
    const p = g.local, sim = g.sim, m = g.match, inp = this.input;
    // timers
    if (this.hmT > 0) { this.hmT -= dt; if (this.hmT <= 0) this.hm.className = 'hud-hitmarker'; }
    if (this.noticeT > 0) { this.noticeT -= dt; if (this.noticeT <= 0) this.noticeEl.classList.remove('on'); }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.bannerEl.classList.remove('on'); }
    for (let i = this.feedItems.length - 1; i >= 0; i--) { const f = this.feedItems[i]; f.t -= dt; if (f.t <= 0) { f.d.remove(); this.feedItems.splice(i, 1); } else if (f.t < 1) f.d.style.opacity = f.t; }
    if (!p) return;
    const mode = g.viewMode, alive = p.alive, fp = mode === 'fp';
    const w = p.weapons[p.slot];
    this.cls('root', this.root, 'dead', !alive); this.cls('root', this.root, 'tooling', mode === 'tool');
    // crosshair
    if (w) {
      const st = w.stats;
      const spread = fp ? (st.spreadHip * (1 + Math.min(1.2, p.speed / 3.5) * 0.9 + (p.onGround ? 0 : 1.5)) + w.bloom) : 0;
      const noCross = !fp || p.sprinting || w.reloading && false || g.paused;
      this.drawCross(spread, st.def.cls === 'sg' ? p.ads * 0.6 : p.ads, !noCross);
    }
    // health
    this.set('hp', this.hpNum, String(Math.max(0, Math.round(p.hp))));
    const hpw = Math.max(0, Math.min(100, p.hp)).toFixed(0) + '%'; if (this.cache.hpw !== hpw) { this.cache.hpw = hpw; this.hpFill.style.width = hpw; }
    this.cls('hp', this.hpFill, 'low', p.hp < 35);
    this.set('op', this.opName, p.op.name + '  /  ' + p.op.role);
    this.set('stance', this.stance, p.stance === 1 ? 'CROUCHED' : p.stance === 2 ? 'PRONE' : p.sprinting ? 'SPRINT' : '');
    // weapon
    if (w) {
      this.set('wn', this.wName, w.stats.def.name); this.set('wm', this.wMode, w.stats.def.modes[w.modeIdx].toUpperCase());
      this.set('am', this.ammo, String(w.ammo)); this.set('rs', this.reserve, '/ ' + (sim.rules.infiniteAmmo ? '∞' : w.reserve));
      this.cls('am', this.ammo, 'low', w.ammo <= Math.ceil(w.stats.mag * 0.25));
      const other = p.weapons[1 - p.slot];
      this.set('sl', this.slots, other ? `[${inp.label(p.slot === 0 ? 'secondary' : 'primary')}] ${other.stats.def.name}  ${other.ammo}` : '');
    }
    const ab = ABILITIES[p.op.ability], gd = GADGETS[p.op.gadget];
    this.set('gab', this.gAb, `[${inp.label('ability')}] ${ab.name}  ×${sim.rules.infiniteGadgets ? '∞' : p.abilityUses}` + (p.abilityCd > 0.2 ? '  ' + p.abilityCd.toFixed(0) + 's' : ''));
    this.cls('gab', this.gAb, 'off', p.abilityUses <= 0 || p.abilityCd > 0.2);
    this.set('ggd', this.gGd, `[${inp.label('gadget')}] ${gd.name}  ×${sim.rules.infiniteGadgets ? '∞' : p.gadgetUses}`);
    this.cls('ggd', this.gGd, 'off', p.gadgetUses <= 0);
    this.set('gtl', this.gTl, p.team === 0 ? `[${inp.label('tool')}] DRONE  ×${p.drones + (ownDrone(sim, p) ? 1 : 0)}` : `[${inp.label('tool')}] CAMERAS  ×${sim.cameras.length}` + (p.reinforcements > 0 && !sim.rules.infiniteGadgets ? `   REINFORCE ×${p.reinforcements}` : ''));
    // match info
    let objBearing = null;
    this.spike.classList.toggle('on', !!(m && m.spike.planted && !m.spike.done));
    if (m) {
      const myRole = p.team, mySide = p.side || 0;
      this.set('scl', this.scoreL, String(m.score[mySide])); this.set('scr', this.scoreR, String(m.score[1 - mySide]));
      const pips = (role) => { let s = ''; for (const q of sim.soldiers) if (q.team === role) s += q.alive ? '▮' : '▯'; return s; };
      this.set('tl', this.teamL, (myRole === 0 ? 'ATK ' : 'DEF ') + pips(myRole)); this.set('tr', this.teamR, pips(1 - myRole) + (myRole === 0 ? ' DEF' : ' ATK'));
      this.cls('tl', this.teamL, 'atk', myRole === 0); this.cls('tr', this.teamR, 'atk', myRole === 1);
      const ph = m.phase === 'prep' ? 'PREPARATION' : m.phase === 'action' ? (m.spike.planted ? 'SPIKE ACTIVE' : 'ROUND ' + m.round) : m.phase === 'post' ? 'ROUND OVER' : m.phase === 'pick' ? 'SELECT OPERATOR' : '';
      this.set('ph', this.phase, ph); this.set('tm', this.timer, m.phase === 'over' ? '' : fmtTime(m.timer));
      this.cls('tm', this.timer, 'warn', (m.phase === 'action' && m.timer < 15) || m.spike.planted);
      if (m.spike.planted && !m.spike.done) this.set('spk', this.spike, 'INTRUSION SPIKE UPLOADING   ' + Math.max(0, m.timer).toFixed(1) + 's');
      // objective marker
      const site = m.site;
      if (site && (m.phase === 'action' || m.phase === 'prep') && (g.siteKnown || p.team === 1 || m.spike.planted)) {
        const tx = m.spike.planted ? m.spike.x : site.x, ty = (m.spike.planted ? m.spike.y : site.y) + 1.2, tz = m.spike.planted ? m.spike.z : site.z;
        const cam = g.engine.camera.position;
        objBearing = ((Math.atan2(tx - cam.x, -(tz - cam.z)) * 180 / Math.PI) + 360) % 360;
        const mk = this._marker(0); const d = Math.hypot(tx - cam.x, ty - cam.y, tz - cam.z);
        if (mode !== 'tool' || true) {
          const vis = g.project(tx, ty, tz, P);
          const sx = Math.max(40, Math.min((g.engine.cssW / g.engine.uiScale) - 40, vis ? P.x : (P.x < (g.engine.cssW / g.engine.uiScale) / 2 ? (g.engine.cssW / g.engine.uiScale) - 40 : 40))), sy = Math.max(90, Math.min((g.engine.cssH / g.engine.uiScale) - 160, vis ? P.y : (g.engine.cssH / g.engine.uiScale) - 160));
          mk.style.display = ''; mk.style.transform = `translate(${sx.toFixed(0)}px,${sy.toFixed(0)}px)`;
          const lab = (m.spike.planted ? (p.team === 1 ? 'DISABLE' : 'DEFEND') : (p.team === 0 ? 'OBJECTIVE' : 'PROTECT')) + ' ' + d.toFixed(0) + 'm';
          if (mk.lab.textContent !== lab) mk.lab.textContent = lab;
          mk.className = 'hud-marker obj' + (m.spike.planted ? ' hot' : '');
        }
      } else if (this.mkPool[0]) this.mkPool[0].style.display = 'none';
    } else {
      this.set('scl', this.scoreL, ''); this.set('scr', this.scoreR, ''); this.set('tl', this.teamL, ''); this.set('tr', this.teamR, '');
      this.set('ph', this.phase, g.training ? 'TRAINING' : ''); this.set('tm', this.timer, '');
      if (this.mkPool[0]) this.mkPool[0].style.display = 'none';
    }
    // pings + teammates
    let mi = 1;
    for (let i = g.pings.length - 1; i >= 0; i--) {
      const pg = g.pings[i]; pg.t -= dt; if (pg.t <= 0) { g.pings.splice(i, 1); continue; }
      const mk = this._marker(mi++); if (g.project(pg.x, pg.y, pg.z, P)) { mk.style.display = ''; mk.style.transform = `translate(${P.x.toFixed(0)}px,${P.y.toFixed(0)}px)`; mk.className = 'hud-marker ping'; if (mk.lab.textContent) mk.lab.textContent = ''; } else mk.style.display = 'none';
    }
    for (const q of sim.soldiers) {
      if (q === p || q.team !== p.team || !q.alive || mi > 12) continue;
      const mk = this._marker(mi++);
      if (g.project(q.x, q.y + q.height + 0.3, q.z, P)) { mk.style.display = ''; mk.style.transform = `translate(${P.x.toFixed(0)}px,${P.y.toFixed(0)}px)`; mk.className = 'hud-marker mate'; if (mk.lab.textContent !== q.name) mk.lab.textContent = q.name; } else mk.style.display = 'none';
    }
    for (; mi < this.mkPool.length; mi++) this.mkPool[mi].style.display = 'none';
    // compass + location
    const yaw = g.engine.camera.rotation.y;
    this.drawCompass(yaw, objBearing);
    const cp = g.engine.camera.position, room = sim.map.roomAt(cp.x, cp.y - 0.5, cp.z);
    this.set('loc', this.loc, room ? room.name : '');
    // interaction prompt
    const it = g.interaction;
    if (alive && fp && p.useT > 0 && p.useDur > 0) {
      this.prompt.classList.add('on', 'busy'); this.set('pk', this.pKey, inp.label('use')); this.set('pt', this.pText, (it.label || 'WORKING') + '...');
      this.pFill.style.width = Math.min(100, p.useT / p.useDur * 100).toFixed(0) + '%';
    } else if (alive && fp && it.kind) {
      this.prompt.classList.add('on'); this.prompt.classList.remove('busy');
      this.set('pk', this.pKey, inp.label('use')); this.set('pt', this.pText, (it.dur > 0 ? 'HOLD: ' : '') + it.label);
    } else this.prompt.classList.remove('on', 'busy');
    // contextual hints
    let hint = '';
    if (alive && fp && w) {
      if (w.reloading) hint = 'RELOADING';
      else if (w.ammo === 0) hint = w.reserve > 0 || sim.rules.infiniteAmmo ? `[${inp.label('reload')}] RELOAD` : 'OUT OF AMMO';
      if (m && m.phase === 'prep' && p.team === 0) hint = `[${inp.label('tool')}] DEPLOY DRONE`;
    }
    this.set('hint', this.hint, hint);
    // observation tool overlay
    if (mode === 'tool' && p.tool) {
      const e = p.tool.ref;
      this.tool.classList.add('on');
      this.set('tool', this.toolLabel, p.tool.kind === 'drone' ? 'DRONE FEED' + (e.jammed ? '  //  SIGNAL JAMMED' : '') : 'CAM  //  ' + (e.label || 'WATCHER'));
      this.cls('tool', this.tool, 'jam', !!e.jammed);
      this.set('toolh', this.toolHint, p.tool.kind === 'drone' ? `[${inp.label('fire')}] TAG   [${inp.label('jump')}] HOP   [${inp.label('tool')}] EXIT` : `[${inp.label('leanLeft')}/${inp.label('leanRight')}] SWITCH CAMERA   [${inp.label('fire')}] TAG   [${inp.label('tool')}] EXIT`);
    } else this.tool.classList.remove('on');
    // spectator
    if (!alive) {
      const sp = g.controller.spectate;
      const txt = mode === 'spectate' && sp ? `SPECTATING  ${sp.name}  //  ${sp.op.name}   [${inp.label('fire')}] NEXT` : (g.training ? 'RESPAWNING...' : m && m.cfg.respawn ? 'RESPAWNING...' : 'ELIMINATED');
      this.spec.classList.add('on'); this.set('spec', this.spec, txt);
    } else this.spec.classList.remove('on');
    // damage direction arcs
    if (this.arcs.length) {
      let html = '';
      for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i]; a.t -= dt; if (a.t <= 0) { this.arcs.splice(i, 1); continue; }
        const ang = Math.atan2(a.x - p.x, -(a.z - p.z)) + yaw; html += `<i style="transform:rotate(${(ang * 180 / Math.PI).toFixed(0)}deg);opacity:${Math.min(1, a.t).toFixed(2)}"></i>`; }
      this.dmgArc.innerHTML = html; this.arcDirty = true;
    } else if (this.arcDirty) { this.dmgArc.innerHTML = ''; this.arcDirty = false; }
    // damage numbers
    if (this.numList && this.numList.length) for (let i = this.numList.length - 1; i >= 0; i--) { const n = this.numList[i]; n.t -= dt; if (n.t <= 0) { n.d.remove(); this.numList.splice(i, 1); continue; } if (g.project(n.x, n.y + (0.8 - n.t) * 0.5, n.z, P)) { n.d.style.transform = `translate(${P.x.toFixed(0)}px,${P.y.toFixed(0)}px)`; n.d.style.opacity = Math.min(1, n.t * 2.5); } }
    // scoreboard
    const showBoard = inp.held('scoreboard') || (m && m.phase === 'post');
    this.cls('board', this.board, 'on', !!showBoard && !!m);
    if (showBoard && m) { this.boardT -= dt; if (this.boardT <= 0) { this.boardT = 0.4; this.board.innerHTML = scoreboardHTML(g); } }
    // training widget
    const ti = g.training ? g.training.hudInfo() : null;
    this.cls('train', this.train, 'on', !!ti);
    if (ti) {
      this.set('trt', this.trTitle, ti.title); this.set('trb', this.trBig, ti.big); this.set('trl', this.trLines, ti.lines.filter(Boolean).join('\n'));
      const pat = ti.pattern; this.cls('trc', this.trCanvas, 'on', !!(pat && pat.length));
      if (pat && pat.length !== this.patN) { this.patN = pat.length; this.drawPattern(pat); }
    }
  }

  // Recoil pattern plot: impacts on the recoil board relative to the aim point.
  drawPattern(pat) {
    const x = this.trCanvas.getContext('2d'), W = 180; x.clearRect(0, 0, W, W);
    x.strokeStyle = 'rgba(127,224,255,0.25)'; x.lineWidth = 1; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(i * 30, 0); x.lineTo(i * 30, W); x.moveTo(0, i * 30); x.lineTo(W, i * 30); x.stroke(); }
    x.strokeStyle = 'rgba(255,179,71,0.9)'; x.beginPath(); x.moveTo(90, 142); x.lineTo(90, 158); x.moveTo(82, 150); x.lineTo(98, 150); x.stroke();
    const sc = 75; // px per metre
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.beginPath();
    pat.forEach((p, i) => { const px = 90 + p[0] * sc, py = 150 - p[1] * sc; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }); x.stroke();
    pat.forEach((p, i) => { x.fillStyle = i === pat.length - 1 ? '#ffb347' : `rgba(255,255,255,${0.35 + 0.65 * i / pat.length})`; x.beginPath(); x.arc(90 + p[0] * sc, 150 - p[1] * sc, 2.6, 0, 6.283); x.fill(); });
  }

  reset() { this.feed.innerHTML = ''; this.feedItems.length = 0; this.arcs.length = 0; this.bannerEl.classList.remove('on'); this.noticeEl.classList.remove('on'); this.board.classList.remove('on'); this.cache = {}; this.crossKey = ''; if (this.numList) { for (const n of this.numList) n.d.remove(); this.numList.length = 0; } }
}

export function scoreboardHTML(g) {
  const sim = g.sim, m = g.match, p = g.local; if (!m) return '';
  const row = (s) => `<tr class="${s === p ? 'me' : ''} ${s.alive ? '' : 'dead'}"><td>${s.name}${s.isBot && s !== p ? ' <small>BOT</small>' : ''}</td><td>${s.op.name}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.score}</td><td>${s.alive ? '' : 'KIA'}</td></tr>`;
  const team = (side) => { const list = sim.soldiers.filter(s => (s.side || 0) === side).sort((a, b) => b.score - a.score); const role = list[0] ? list[0].team : 0;
    return `<div class="sb-team ${role === 0 ? 'atk' : 'def'}"><h3>${side === (p ? p.side || 0 : 0) ? 'YOUR TEAM' : 'OPPONENTS'} <span>${role === 0 ? 'ATTACKERS' : 'DEFENDERS'}</span><b>${m.score[side]}</b></h3><table><tr><th>PLAYER</th><th>OPERATOR</th><th>K</th><th>D</th><th>SCORE</th><th></th></tr>${list.map(row).join('')}</table></div>`; };
  const ps = p ? p.side || 0 : 0;
  return `<div class="sb-head">ROUND ${m.round}  //  ${m.site ? m.site.name : ''}  //  FIRST TO ${m.cfg.winRounds}</div>` + team(ps) + team(1 - ps);
}
