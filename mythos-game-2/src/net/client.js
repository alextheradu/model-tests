// Multiplayer client. The server is authoritative; this side
//  * sends one input packet per frame,
//  * predicts the local soldier with the same movement / weapon code and
//    reconciles against acknowledged server state by replaying pending inputs,
//  * interpolates every other soldier and entity ~100 ms in the past,
//  * mirrors destruction through the server's surface-operation log.
// It connects by WebSocket and falls back to plain HTTPS requests (HttpSocket) when a
// network filter blocks WebSockets.
import { Soldier, stepMovement, B } from '../sim/soldier.js';
import { stepWeapon } from '../sim/combat.js';
import { OPERATORS } from '../sim/operators.js';
import { F_ALL } from '../sim/world.js';
import { HttpSocket } from './httpsocket.js';

const INTERP = 0.1;       // normal interpolation delay; grows when snapshots arrive in bursts (http transport)
const WS_OPEN_MS = 4000;  // how long a WebSocket may take to open before the http transport is tried
const WS_REPLY_MS = 5000; // ...and to deliver its first message after opening
const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

// Client-side mirror of the server's Match (what HUD / menus read).
class NetMatch {
  constructor(net) {
    this.net = net; this.phase = 'idle'; this.timer = 0; this.round = 0; this.score = [0, 0]; this.atkSide = 0; this.site = null;
    this.spike = { planted: false, x: 0, y: 0, z: 0, done: false }; this.cfg = { winRounds: 3, respawn: false, prepTime: 30, plantTime: 5, defuseTime: 6 };
    this.over = false; this.winner = -1; this.history = []; this.prefs = new Map(); this.playerReady = false; this.group = 0;
  }
  step() { }
  frozen(s) { return this.phase === 'pick' || (this.phase === 'prep' && s.team === 0); }
  alive(role) { let n = 0; for (const s of this.net.game.sim.soldiers) if (s.team === role && s.alive) n++; return n; }
  inSite(x, y, z) { const r = this.site && this.site.room; return !!r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y > r.y - 0.6 && y < r.y + 2.4; }
  interaction(sim, s, I) {
    if (this.phase !== 'action') return false;
    const sp = this.spike;
    if (s.team === 0 && !sp.planted && this.inSite(s.x, s.y, s.z) && s.onGround) { I.kind = 'plant'; I.dur = this.cfg.plantTime; I.label = 'PLANT INTRUSION SPIKE'; I.target = sp; return true; }
    if (s.team === 1 && sp.planted && !sp.done && Math.hypot(s.x - sp.x, s.z - sp.z) < 1.9 && Math.abs(s.y - sp.y) < 1.2) { I.kind = 'defuse'; I.dur = this.cfg.defuseTime; I.label = 'DISABLE SPIKE'; I.target = sp; return true; }
    return false;
  }
  setPref() { }
  setSpawnGroup(s, g) { this.group = g; const p = this.prefs.get(s.id); if (p) p.group = g; this.net.sendPick(false); }
  ready() { this.playerReady = true; this.net.sendPick(true); }
}

export class NetClient {
  constructor(app) {
    this.app = app; this.ws = null; this.connected = false; this.inMatch = false; this.status = 'OFFLINE'; this.ping = 0; this.loss = 0;
    this.lobby = null; this.id = null; this.token = null; this.code = null; this.game = null; this.match = null;
    this.seq = 0; this.pending = []; this.snaps = []; this.offset = null; this.queue = []; this.ents = new Map(); this.pingT = 0; this.retry = 0; this.retryT = 0; this.sendAcc = 0; this.lastShotT = -9; this.clock = 0; this.force = true;
    this.transport = ''; this.wsBlocked = false; this.fellBack = false; this.toldHttp = false; this.interp = INTERP; this.gapMax = 0; this.lastSnapAt = 0;
  }

  url() {
    const s = (this.app.settings.data.mp.server || '').trim();
    if (s) return /^wss?:\/\//.test(s) ? s : (location.protocol === 'https:' ? 'wss://' : 'ws://') + s;
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    return location.port === '5173' || location.port === '4173' ? proto + location.hostname + ':8080' : proto + location.host;
  }

  // 'auto' (WebSocket, then http if it is blocked), 'ws' or 'http'. ?net= in the address overrides the setting.
  transportPref() {
    let q = null; try { q = new URLSearchParams(location.search).get('net'); } catch (e) { /* no location */ }
    const v = q || this.app.settings.data.mp.transport || 'auto';
    return v === 'ws' || v === 'http' ? v : 'auto';
  }

  connect(first) {
    return new Promise((res) => {
      if (this.ws && this.ws.readyState <= 1) { res(true); return; }
      const pref = this.transportPref();
      const http = pref === 'http' || (pref === 'auto' && this.wsBlocked);
      this._open(http, first, res, pref === 'auto' && !http);
    });
  }

  // Open one connection. With `canFall`, a WebSocket that is refused, never opens or stays silent is
  // replaced by the http transport and `first` is sent again over it.
  _open(http, first, res, canFall) {
    const url = this.url(), shown = http ? url.replace(/^ws/, 'http') : url;
    this.status = 'CONNECTING TO ' + shown;
    let ws, opened = false, heard = false, dead = false, timer = 0;
    try { ws = this.ws = http ? new HttpSocket(url.replace(/^ws/, 'http')) : new WebSocket(url); } catch (e) { this.status = 'INVALID SERVER ADDRESS'; res(false); return; }
    const fall = () => {
      if (dead) return; dead = true; clearTimeout(timer);
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) { /* ignore */ }
      this.connected = false; this.fellBack = true;
      this.status = 'WEBSOCKET BLOCKED - TRYING HTTPS'; if (this.app.ui.screen === 'mp') this.app.ui.render();
      this._open(true, first, res, false);
    };
    if (canFall) timer = setTimeout(fall, WS_OPEN_MS);
    ws.onopen = () => {
      opened = true; clearTimeout(timer);
      this.connected = true; this.transport = http ? ws.label : 'WEBSOCKET'; this.status = 'CONNECTED'; this.retry = 0;
      if (http && this.fellBack) { this.wsBlocked = true; if (!this.toldHttp) { this.toldHttp = true; this.app.ui.toast('WEBSOCKETS ARE BLOCKED ON THIS NETWORK. USING HTTPS.', 5000); } }
      if (first) ws.send(JSON.stringify(first));
      // the server always answers the first message, so silence means frames are being dropped
      if (canFall && first) timer = setTimeout(() => { if (!heard) fall(); }, WS_REPLY_MS);
      res(true);
    };
    ws.onmessage = (e) => { heard = true; let m = e.data; if (typeof m === 'string') { try { m = JSON.parse(m); } catch (er) { return; } } this.onMessage(m); };
    ws.onerror = () => { if (!canFall || opened) this.status = 'CANNOT REACH SERVER (' + shown + ')'; };
    ws.onclose = () => {
      if (dead) return;
      clearTimeout(timer);
      if (canFall && !opened) { fall(); return; } // refused during the handshake
      const was = this.connected; this.connected = false; res(false);
      if (was && this.code && this.token) { this.status = 'CONNECTION LOST - RECONNECTING'; this.retry = 1; this.retryT = 1; this.app.ui.toast('CONNECTION LOST. RECONNECTING...'); }
      else if (!was) this.status = 'CANNOT REACH SERVER (' + shown + ')';
      if (this.app.ui.screen === 'mp') this.app.ui.render();
    };
  }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }

  async action(a, v, code) {
    const app = this.app, name = app.settings.data.playerName;
    switch (a) {
      case 'create': if (!(await this.connect({ t: 'create', name }))) app.ui.render(); break;
      case 'join': if (!code || code.length < 4) { app.ui.toast('ENTER A LOBBY CODE'); return; } if (!(await this.connect({ t: 'join', code, name }))) app.ui.render(); break;
      case 'leave': this.leave(); app.ui.show('mp'); break;
      case 'switch': this.send({ t: 'team' }); break;
      case 'ready': { const me = this.lobby && this.lobby.players.find(p => p.id === this.id); this.send({ t: 'ready', v: !(me && me.ready) }); break; }
      case 'start': this.send({ t: 'start' }); break;
      case 'diff': this.send({ t: 'cfg', k: 'difficulty', v }); break;
      case 'rounds': this.send({ t: 'cfg', k: 'winRounds', v: +v }); break;
      case 'bots': this.send({ t: 'cfg', k: 'bots', v: v === '1' }); break;
      case 'map': this.send({ t: 'cfg', k: 'map', v }); break;
      case 'transport': app.settings.data.mp.transport = v === 'ws' || v === 'http' ? v : 'auto'; app.settings.save(); this.wsBlocked = false; this.fellBack = false; app.ui.render(); break;
      case 'copy': { const url = location.origin + location.pathname + '?join=' + this.code + (app.settings.data.mp.server ? '&server=' + encodeURIComponent(app.settings.data.mp.server) : ''); try { await navigator.clipboard.writeText(url); app.ui.toast('INVITE LINK COPIED'); } catch (e) { app.ui.toast(url, 6000); } break; }
    }
  }

  leave() { this.send({ t: 'leave' }); this.code = null; this.token = null; this.lobby = null; this.inMatch = false; this.game = null; if (this.ws) { try { this.ws.close(); } catch (e) { /* ignore */ } } this.ws = null; this.connected = false; this.status = 'OFFLINE'; }

  onMessage(m) {
    const app = this.app;
    switch (m.t) {
      case 'joined': this.id = m.id; this.token = m.token; this.code = m.code; this.status = 'IN LOBBY ' + m.code; if (m.re) app.ui.toast('RECONNECTED'); break;
      case 'err': this.status = m.m; app.ui.toast(m.m); if (app.ui.screen === 'mp') app.ui.render(); break;
      case 'lobby': this.lobby = m.lobby; if (!this.inMatch && app.state === 'menu') app.ui.show('lobby'); break;
      case 'pong': { const rtt = performance.now() - m.c; this.ping = this.ping ? this.ping * 0.7 + rtt * 0.3 : rtt; break; }
      case 'start': this.begin(m); break;
      case 'end': this.inMatch = false; setTimeout(() => { if (!this.inMatch && app.state === 'game') { this.game = null; app.toMenu().then(() => { if (this.lobby) app.ui.show('lobby'); }); } }, 6000); break;
      default: if (this.inMatch) { if (this.game && this.game.loaded) this.handle(m); else this.queue.push(m); }
    }
  }

  // match start: build the world locally, then drain messages queued while loading
  async begin(m) {
    if (this.inMatch) return;
    this.inMatch = true; this.queue = []; this.snaps = []; this.pending = []; this.seq = 0; this.offset = null; this.ents.clear(); this.force = true; this.interp = INTERP; this.gapMax = 0; this.lastSnapAt = 0;
    this.match = new NetMatch(this); this.match.cfg.winRounds = m.cfg.winRounds; this.mapId = m.cfg.map || 'villa';
    const g = await this.app.startNetGame(this);
    this.game = g;
    for (const q of this.queue) this.handle(q); this.queue = [];
  }

  sendPick(ready) {
    const g = this.game, p = g && g.local; if (!p) return;
    const S = this.app.settings, op = S.data.prefs[p.team === 0 ? 'attacker' : 'defender'], lo = S.loadout(op);
    this.send({ t: 'pick', op, pri: lo.primary, sec: lo.secondary, attP: lo.attP, attS: lo.attS, group: this.match.group, ready: !!ready });
  }

  // ------------------------------------------------------------ server -> local sim
  _mirror(e) {
    const g = this.game, sim = g.sim;
    let o = this.ents.get(e.eid);
    if (!o) { o = { alive: true }; this.ents.set(e.eid, o); sim.entities.push(o); }
    Object.assign(o, e); o.alive = true; o.owner = sim.soldierById(e.owner) || null;
    if (o.type === 'cam' && !sim.cameras.includes(o)) sim.cameras.push(o);
    if (o.type === 'shield' && !o.col) { const hw = 0.62, ht = 0.07, ax = o.axis; o.col = sim.world.addBox(o.x - (ax === 0 ? ht : hw), o.y, o.z - (ax === 2 ? ht : hw), o.x + (ax === 0 ? ht : hw), o.y + 1.02, o.z + (ax === 2 ? ht : hw), 'shield', F_ALL, { kind: 'gadget', ref: o }); }
    return o;
  }
  _unmirror(eid) {
    const sim = this.game.sim, o = this.ents.get(eid); if (!o) return;
    o.alive = false; this.ents.delete(eid);
    let i = sim.entities.indexOf(o); if (i >= 0) sim.entities.splice(i, 1);
    i = sim.cameras.indexOf(o); if (i >= 0) sim.cameras.splice(i, 1);
    if (o.col) { sim.world.removeCollider(o.col); o.col = null; }
    const p = this.game.local; if (p && p.tool && p.tool.ref === o) p.tool = null;
  }

  handle(m) {
    const g = this.game, sim = g.sim, w = sim.world, match = this.match;
    if (m.t === 'snap') { this.onSnap(m); return; }
    if (m.t === 'ops') { for (const op of m.l) w.applyOp(op); w.navDirty.length = 0; return; }
    if (m.t === 'roster') { this.onRoster(m); return; }
    if (m.t === 'full') {
      // complete world state (match start / rejoin)
      sim.resetEnvironment(); w.events.length = 0;
      for (const e of sim.entities.slice()) { w.emit('entGone', { eid: e.eid, kind: e.type }); }
      for (const e of sim.entities) if (e.col) w.removeCollider(e.col);
      sim.entities.length = 0; sim.cameras.length = 0; this.ents.clear();
      for (const op of m.ops) w.applyOp(op);
      for (const id of m.glass) { const gl = sim.map.glass[id]; if (gl) { gl.broken = true; gl.col.enabled = false; g.mapView.handleEvent({ type: 'glass', gid: id }); } }
      for (const d of m.doors) { const dr = sim.map.doors[d[0]]; if (dr) { dr.open = !!d[1]; dr.broken = !!d[2]; dr.swing = d[3]; dr.col.enabled = !dr.open && !dr.broken; if (dr.broken) g.mapView.handleEvent({ type: 'doorBreak', did: dr.id }); } }
      for (const e of m.ents) w.emit('entAdd', { eid: e.eid, ent: this._mirror(e) });
      w.navDirty.length = 0; this.force = true;
      return;
    }
    if (m.t !== 'ev') return;
    const me = g.local ? g.local.id : -99;
    for (const ev of m.l) {
      switch (ev.type) {
        case 'entAdd': ev.ent = this._mirror(ev.ent); break;
        case 'entGone': case 'entBreak': w.events.push(ev); this._unmirror(ev.eid); continue;
        case 'stick': { const o = this.ents.get(ev.eid); if (o) { o.x = ev.x; o.y = ev.y; o.z = ev.z; o.stuck = true; } break; }
        case 'camDeployed': { const o = this.ents.get(ev.eid); if (o) { o.type = 'cam'; if (!sim.cameras.includes(o)) sim.cameras.push(o); } break; }
        case 'glass': { const gl = sim.map.glass[ev.gid]; if (gl) { gl.broken = true; gl.col.enabled = false; } break; }
        case 'door': { const d = sim.map.doors[ev.did]; if (d) { d.open = ev.open; d.swing = ev.swing; d.col.enabled = !d.open; } break; }
        case 'doorBreak': { const d = sim.map.doors[ev.did]; if (d) { d.broken = true; d.col.enabled = false; } break; }
        case 'envReset': {
          // new round: restore the local world, drop every non-fixed entity mirror
          for (const [eid, o] of [...this.ents]) if (!(o.type === 'cam' && o.fixed)) { w.events.push({ type: 'entGone', eid, kind: o.type }); this._unmirror(eid); }
          const keep = sim.entities.slice(), cams = sim.cameras.slice();
          sim.entities = []; sim.resetEnvironment(); // emits its own envReset for the views
          for (const e of sim.entities) if (e.col) w.removeCollider(e.col); // locally recreated map cameras are replaced by server mirrors
          sim.entities = keep; sim.cameras = cams; w.navDirty.length = 0;
          continue;
        }
        case 'shot': if (ev.id === me && g.local.alive) continue; break; // already predicted locally
        case 'melee': if (ev.id === me) g.local.meleeT = 0.55; break;
        case 'throw': case 'place': case 'launch': if (ev.id === me) g.local.throwT = 0.5; break;
        case 'teleport': if (ev.id === me) this.force = true; break;
        case 'respawn': { const s = sim.soldierById(ev.id); if (s) { const keep = [s.kills, s.deaths, s.score]; s.resetForRound(); [s.kills, s.deaths, s.score] = keep; if (ev.id === me) { this.force = true; this.pending.length = 0; } } break; }
        case 'phase': match.phase = ev.phase; match.round = ev.round; match.site = sim.map.sites[ev.site] || match.site; match.timer = ev.time; match.atkSide = ev.atkSide; if (ev.phase === 'pick') { match.playerReady = false; match.spike.planted = false; match.spike.done = false; } break;
        case 'roundEnd': match.phase = 'post'; match.score = ev.score; match.history.push({ round: ev.round, winRole: ev.winRole, side: ev.side, reason: ev.reason, site: match.site ? match.site.name : '' }); break;
        case 'matchEnd': match.over = true; match.winner = ev.winner; match.score = ev.score; break;
        case 'kill': { const v = sim.soldierById(ev.victim); if (v) { v.alive = false; v.hp = 0; v.tool = null; } break; }
      }
      w.events.push(ev);
    }
  }

  onRoster(m) {
    const g = this.game, sim = g.sim, ids = new Set();
    for (const r of m.soldiers) {
      ids.add(r.id);
      let s = sim.soldierById(r.id);
      if (!s) { s = new Soldier(r.id, r.team, r.opId, r.name, r.bot); sim.soldiers.push(s); s.alive = false; s.hp = 0; }
      const key = r.opId + '|' + JSON.stringify(r.w);
      s.name = r.name; s.side = r.side; s.team = r.team; s.isBot = r.bot; s.kills = r.k; s.deaths = r.d; s.score = r.sc;
      if (s.loKey !== key && r.w.length === 2) { s.opId = r.opId; s.op = OPERATORS[r.opId]; const al = s.alive, hp = s.hp; s.setLoadout(r.w[0][0], r.w[1][0], r.w[0][1], r.w[1][1]); s.loKey = key; s.alive = al; s.hp = hp; }
      if (!this.match.prefs.has(s.id)) this.match.prefs.set(s.id, { group: 0 });
    }
    for (const s of sim.soldiers.slice()) if (!ids.has(s.id)) sim.removeSoldier(s);
    const you = sim.soldierById(m.you);
    if (you && g.local !== you) { g.local = you; sim.localSoldier = you; g.controller.attach(you); g.rebuildViewmodel(); }
    const mi = m.match; if (mi) { const mt = this.match; mt.phase = mi.phase; mt.timer = mi.timer; mt.round = mi.round; mt.score = mi.score; mt.atkSide = mi.atkSide; mt.site = sim.map.sites[mi.site] || mt.site; mt.cfg.winRounds = mi.win; if (mi.history) mt.history = mi.history; }
    g.syncChars(false);
  }

  onSnap(m) {
    const now = this.clock;
    const off = m.st - now; this.offset = this.offset === null || Math.abs(off - this.offset) > 0.5 ? off : this.offset + (off - this.offset) * 0.05;
    // snapshots that arrive in bursts (http batching) need a longer interpolation delay to stay smooth
    const gap = Math.min(0.5, now - this.lastSnapAt); this.lastSnapAt = now;
    this.gapMax = Math.max(gap, this.gapMax * 0.985);
    const want = Math.max(INTERP, Math.min(0.35, this.gapMax * 1.3 + 0.05)); this.interp += (want - this.interp) * 0.05;
    m.at = now; this.snaps.push(m); if (this.snaps.length > 40) this.snaps.shift();
    const g = this.game, sim = g.sim, mt = this.match, a = m.m;
    mt.phase = a[0]; mt.timer = a[1]; mt.round = a[2]; mt.score[0] = a[3]; mt.score[1] = a[4]; mt.atkSide = a[5]; mt.site = sim.map.sites[a[6]] || mt.site;
    mt.spike.planted = !!a[7]; mt.spike.x = a[8]; mt.spike.y = a[9]; mt.spike.z = a[10]; mt.spike.done = !!a[11];
    const p = g.local, you = m.you;
    if (!p || !you) return;
    let row = null; for (const r of m.s) if (r[0] === p.id) { row = r; break; }
    if (!row) return;
    const alive = !!(row[10] & 1);
    p.hp = row[9]; p.kills = row[15]; p.deaths = row[16]; p.score = row[17];
    if (p.alive !== alive) { p.alive = alive; this.force = true; }
    p.blind = you.bl; p.deaf = you.df; p.abilityUses = you.au; p.gadgetUses = you.gu; p.abilityCd = you.acd; p.drones = you.dr; p.reinforcements = you.rf;
    p.useT = you.ut; p.useDur = you.ud; p.useKind = you.uk;
    const pr = mt.prefs.get(p.id); if (pr) pr.group = you.grp;
    // weapon state: trust local prediction while shooting, otherwise converge on the server's numbers
    const quiet = now - this.lastShotT > 0.4;
    for (let i = 0; i < 2; i++) { const w = p.weapons[i]; if (!w) continue; if (quiet && !w.reloading) w.ammo = you.am[i * 2]; w.reserve = you.am[i * 2 + 1]; }
    if (quiet && p.weapons[p.slot]) p.weapons[p.slot].modeIdx = you.mode;
    // observation tool
    if (you.tool) { const o = this.ents.get(you.tool[1]); if (o && (!p.tool || p.tool.ref !== o)) { p.tool = { kind: you.tool[0], ref: o }; p.bodyYaw = p.yaw; p.bodyPitch = p.pitch; sim.world.events.push({ type: 'tool', id: p.id, on: true, kind: you.tool[0], eid: o.eid, cycle: false }); } }
    else if (p.tool) { p.tool = null; sim.world.events.push({ type: 'tool', id: p.id, on: false }); }
    // reconciliation: rewind to the acknowledged server state and replay unacknowledged inputs
    while (this.pending.length && this.pending[0].q <= you.ack) this.pending.shift();
    if (!alive) { p.x = row[1]; p.y = row[2]; p.z = row[3]; return; }
    if (p.vault || (row[10] & 32)) { if (this.force) { p.x = row[1]; p.y = row[2]; p.z = row[3]; this.force = false; } return; }
    const px = p.x, py = p.y, pz = p.z;
    p.x = row[1]; p.y = row[2]; p.z = row[3]; p.vx = row[12]; p.vz = row[13]; p.vy = you.vy; p.height = row[6]; p.stance = row[7]; p.lean = row[8]; p.onGround = !!(row[10] & 4);
    const real = p.cmd, pb = p.prevButtons, evn = sim.world.events.length, sd = p.stepDist;
    for (const c of this.pending) { p.cmd = c.cmd; p.prevButtons = c.pb; if (!c.frozen) stepMovement(sim, p, c.dt); }
    p.cmd = real; p.prevButtons = pb; p.stepDist = sd; sim.world.events.length = evn; sim._noisesNext.length = 0;
    // tiny corrections are blended away instead of snapping the camera
    const ex = p.x - px, ey = p.y - py, ez = p.z - pz, err = Math.hypot(ex, ey, ez);
    if (!this.force && err < 0.6 && err > 0.0005) { p.x = px + ex * 0.35; p.y = py + ey * 0.35; p.z = pz + ez * 0.35; }
    this.force = false;
  }

  // ------------------------------------------------------------ per frame (replaces sim.step on the client)
  frame(dt, game) {
    const sim = game.sim, p = game.local, mt = this.match;
    this.clock += dt; sim.time += dt; sim.world.time = sim.time;
    if (mt.phase !== 'post' && mt.phase !== 'over') mt.timer = Math.max(0, mt.timer - dt);
    for (const d of sim.map.doors) { const t = d.open ? 1 : 0; if (d.t !== t) d.t += Math.sign(t - d.t) * Math.min(Math.abs(t - d.t), dt * 3.2); }
    // local player: send input, predict
    if (p && this.connected) {
      const c = p.cmd, frozen = mt.frozen(p);
      const rt = this.offset !== null ? this.clock + this.offset - this.interp : 0;
      this.seq++;
      this.send({ t: 'in', q: this.seq, dt: +dt.toFixed(4), b: c.buttons, f: c.fwd, r: c.right, y: +c.yaw.toFixed(4), p: +c.pitch.toFixed(4), st: c.stance, l: c.lean, sl: c.slot, rt: +rt.toFixed(3) });
      if (p.alive) {
        const rec = { q: this.seq, dt, cmd: { buttons: c.buttons, fwd: frozen ? 0 : c.fwd, right: frozen ? 0 : c.right, yaw: p.tool ? p.bodyYaw : c.yaw, pitch: p.tool ? p.bodyPitch : c.pitch, stance: c.stance, lean: p.tool ? 0 : c.lean, slot: c.slot }, pb: p.prevButtons, frozen: false };
        if (frozen || p.tool) rec.cmd.buttons = 0;
        this.pending.push(rec); if (this.pending.length > 240) this.pending.shift();
        const real = p.cmd; p.cmd = rec.cmd;
        const shots = p.shots;
        stepMovement(sim, p, dt);
        if (p.meleeT > 0) p.meleeT -= dt; if (p.throwT > 0) p.throwT -= dt;
        if (!p.tool && !frozen) stepWeapon(sim, p, dt); else p.ads = Math.max(0, p.ads - dt * 5);
        if (p.shots !== shots) this.lastShotT = this.clock;
        p.cmd = real; p.prevButtons = c.buttons; p.prevLean = c.lean;
        if (p.marked > 0) p.marked -= dt;
      }
    }
    sim._noisesNext.length = 0; sim.world.navDirty.length = 0;
    // everyone else: interpolate between the two snapshots around (server time - 100 ms)
    const sn = this.snaps;
    if (sn.length && this.offset !== null) {
      const rt = this.clock + this.offset - this.interp;
      let a = sn[0], b = sn[sn.length - 1];
      for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].st <= rt) { a = sn[i - 1]; b = sn[i]; break; }
      const k = b.st > a.st ? Math.max(0, Math.min(1.15, (rt - a.st) / (b.st - a.st))) : 1;
      const prev = new Map(); for (const r of a.s) prev.set(r[0], r);
      for (const r of b.s) {
        const s = sim.soldierById(r[0]); if (!s || s === p) continue;
        const q = prev.get(r[0]) || r, fl = r[10];
        const jump = Math.hypot(r[1] - q[1], r[3] - q[3]) > 4; // teleports are not interpolated
        s.x = jump ? r[1] : q[1] + (r[1] - q[1]) * k; s.y = jump ? r[2] : q[2] + (r[2] - q[2]) * k; s.z = jump ? r[3] : q[3] + (r[3] - q[3]) * k;
        s.yaw = lerpAng(q[4], r[4], Math.min(1, k)); s.pitch = q[5] + (r[5] - q[5]) * Math.min(1, k); s.height = q[6] + (r[6] - q[6]) * Math.min(1, k); s.stance = r[7]; s.lean = q[8] + (r[8] - q[8]) * Math.min(1, k);
        s.hp = r[9]; const al = !!(fl & 1); if (s.alive && !al) s.alive = false; else if (!s.alive && al) s.alive = true;
        s.sprinting = !!(fl & 2); s.onGround = !!(fl & 4); if (s.weapons[r[11]]) { s.slot = r[11]; s.weapons[s.slot].reloading = !!(fl & 8); }
        s.moving = !!(fl & 16); s.vx = r[12]; s.vz = r[13]; s.speed = Math.hypot(r[12], r[13]); s.ads = r[14]; s.marked = fl & 128 ? 1 : 0; s.kills = r[15]; s.deaths = r[16]; s.score = r[17];
        s.vault = fl & 32 ? (s.vault || { t: 0, dur: 1 }) : null;
      }
      const pe = new Map(); for (const r of a.e) pe.set(r[0], r);
      for (const r of b.e) { const o = this.ents.get(r[0]); if (!o) continue; const q = pe.get(r[0]) || r, kk = Math.min(1, k); const ox = o.x, oz = o.z; o.x = q[1] + (r[1] - q[1]) * kk; o.y = q[2] + (r[2] - q[2]) * kk; o.z = q[3] + (r[3] - q[3]) * kk; o.yaw = lerpAng(q[4], r[4], kk); o.pitch = q[5] + (r[5] - q[5]) * kk; o.jammed = !!r[6]; o.speed = Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 1e-3); }
    }
  }

  // housekeeping independent of the game loop: ping + reconnect
  update() {
    // wall-clock based so reconnects are not slowed down by a struggling frame rate
    const nowMs = performance.now(), dt = Math.min(1, (nowMs - (this._lastUp || nowMs)) / 1000); this._lastUp = nowMs;
    this.pingT -= dt;
    if (this.connected && this.pingT <= 0) { this.pingT = 1; this.send({ t: 'ping', c: performance.now(), rtt: Math.round(this.ping) }); }
    if (!this.connected && this.retry > 0 && this.code && this.token) {
      this.retryT -= dt;
      if (this.retryT <= 0) {
        this.retryT = 2.5;
        if (this.retry++ > 8) { this.retry = 0; this.status = 'CONNECTION LOST'; this.app.ui.toast('COULD NOT RECONNECT'); if (this.inMatch) { this.inMatch = false; this.game = null; this.code = null; this.app.toMenu(); } return; }
        const wasIn = this.inMatch; this.inMatch = wasIn; // keep the running game; the server resends full state
        this.ws = null; this.connect({ t: 'rejoin', code: this.code, token: this.token });
      }
    }
  }
}
void B;
