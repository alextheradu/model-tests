// BREACHLINE multiplayer server.
// Authoritative: runs the exact same headless simulation as single player
// (movement, gunplay, destruction, gadgets, bots, match rules) and streams
// snapshots + events to the clients. Also serves the built game from ./dist.
//
//   npm run build && npm start        (PORT defaults to 8080)
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { Sim } from '../src/sim/sim.js';
import { Match } from '../src/sim/match.js';
import { buildVilla } from '../src/sim/maps/villa.js';
import { OPERATORS } from '../src/sim/operators.js';
import { sanitizeAtt } from '../src/sim/weapons.js';
import { B } from '../src/sim/soldier.js';
import { DIFFICULTY } from '../src/sim/bot.js';
import { Brain } from '../src/sim/bot.js';

const PORT = +(process.env.PORT || 8080);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TICK = 1 / 30;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

// ------------------------------------------------------------------ static files
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/health') { res.writeHead(200); res.end('ok ' + lobbies.size); return; }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end(fs.existsSync(ROOT) ? 'not found' : 'Game not built yet: run "npm run build" (the WebSocket server is running).'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': p.includes('/assets/') ? 'public, max-age=86400' : 'no-cache' });
    res.end(data);
  });
});

// ------------------------------------------------------------------ lobbies
const lobbies = new Map();
let nextPid = 1;
const code = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do { c = ''; for (let i = 0; i < 5; i++) c += a[(Math.random() * a.length) | 0]; } while (lobbies.has(c)); return c; };
const cleanName = (n) => String(n || 'OPERATOR').replace(/[^\w \-.]/g, '').trim().slice(0, 14) || 'OPERATOR';
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

class Lobby {
  constructor(c) { this.code = c; this.players = new Map(); this.host = null; this.cfg = { difficulty: 'normal', winRounds: 3, bots: true }; this.room = null; this.empty = 0; }
  info() { return { code: this.code, host: this.host, cfg: this.cfg, inMatch: !!this.room, players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, side: p.side, ready: p.ready, ping: p.ping, host: p.id === this.host, on: !!p.ws })) }; }
  broadcast(m) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); }
  sync() { this.broadcast({ t: 'lobby', lobby: this.info() }); }
  add(ws, name) {
    if (this.players.size >= 10) return null;
    const c = [0, 0]; for (const p of this.players.values()) c[p.side]++;
    const p = { id: nextPid++, token: Math.random().toString(36).slice(2) + Date.now().toString(36), ws, name: cleanName(name), side: c[0] <= c[1] ? 0 : 1, ready: false, ping: 0, soldier: null, ack: 0, simT: 0, lastIn: 0, msgs: 0, gone: 0 };
    this.players.set(p.id, p); if (!this.host) this.host = p.id;
    ws.player = p; ws.lobby = this;
    return p;
  }
  remove(p) {
    this.players.delete(p.id);
    if (this.room && p.soldier) this.room.dropPlayer(p);
    if (this.host === p.id) this.host = this.players.size ? this.players.keys().next().value : null;
    this.sync();
  }
  start() {
    if (this.room) return;
    for (const p of this.players.values()) p.ready = false;
    this.room = new Room(this);
  }
}

// ------------------------------------------------------------------ a running match
const EVKEEP = new Set(['shot', 'impact', 'surfaceFx', 'glass', 'barricadeBreak', 'barricade', 'barricadeGone', 'reinforced', 'door', 'doorBreak', 'explosion', 'flash', 'bounce', 'step', 'vault', 'land', 'jump', 'reload', 'reloadDone', 'shell', 'pump', 'dry', 'switch', 'melee', 'meleeHit', 'throw', 'launch', 'hit', 'kill', 'respawn', 'teleport', 'scan', 'ping', 'tool', 'droneJump', 'entAdd', 'entGone', 'entBreak', 'stick', 'camDeployed', 'notice', 'pickup', 'phase', 'spike', 'roundEnd', 'matchEnd', 'envReset', 'mode', 'useStart', 'useCancel', 'useDone', 'place', 'blinded']);
const entLite = (e) => ({ eid: e.eid, type: e.type, kind: e.kind, team: e.team, owner: e.owner ? e.owner.id : -1, x: e.x, y: e.y, z: e.z, nx: e.nx, ny: e.ny, nz: e.nz, yaw: e.yaw, pitch: e.pitch, baseYaw: e.baseYaw, basePitch: e.basePitch, axis: e.axis, sgn: e.sgn, fixed: e.fixed, label: e.label, stuck: e.stuck, radius: e.radius });

class Room {
  constructor(lobby) {
    this.lobby = lobby;
    const sim = this.sim = new Sim(buildVilla, { seed: (Math.random() * 1e9) | 0 });
    sim.initNav(); sim.world.logOps = true;
    const c = lobby.cfg;
    const m = this.match = new Match(sim, { pickTime: 18, prepTime: 30, roundTime: 180, winRounds: c.winRounds, maxRounds: c.winRounds * 2 - 1, swapEvery: 2, difficulty: c.difficulty, teamSize: c.bots ? 5 : 0, enemySize: c.bots ? 5 : 0, playerSide: 0, firstAttack: 0, postTime: 8 });
    for (const p of lobby.players.values()) this.addPlayer(p);
    if (c.bots) m.fillBots();
    for (const s of sim.soldiers) if (!s.weapons.length) { s.setLoadout(s.op.primaries[0], s.op.secondaries[0]); s.resetForRound(); }
    this.opsSent = 0; this.hist = []; this.t0 = Date.now(); this.acc = 0; this.last = Date.now(); this.over = 0; this.tickN = 0;
    lobby.broadcast({ t: 'start', cfg: { winRounds: c.winRounds, difficulty: c.difficulty } });
    m.start();
    this.flush(true);
    for (const p of lobby.players.values()) this.sendFull(p);
    this.timer = setInterval(() => this.loop(), 1000 / 60);
  }

  addPlayer(p) {
    const s = this.match.addPlayer(p.name, p.side);
    s.remote = true; s.pid = p.id; p.soldier = s; p.simT = this.sim.time; p.ack = 0;
    if (!s.weapons.length) { s.setLoadout(s.op.primaries[0], s.op.secondaries[0]); s.resetForRound(); }
    return s;
  }
  // a disconnected player's soldier is driven by a bot until they return
  dropPlayer(p) { const s = p.soldier; if (!s) return; s.remote = false; s.isBot = true; s.brain = new Brain(this.sim, s, this.lobby.cfg.difficulty); s.pid = null; s.name = s.name + ' (AI)'; this.sendRoster(); }
  returnPlayer(p) { const s = p.soldier; if (!s) return; s.remote = true; s.isBot = false; s.brain = null; s.pid = p.id; s.name = p.name; p.simT = this.sim.time; this.sendRoster(); this.sendFull(p); }

  roster() {
    return this.sim.soldiers.map(s => ({ id: s.id, pid: s.pid ?? null, name: s.name, side: s.side || 0, team: s.team, opId: s.opId, bot: !!s.isBot, k: s.kills, d: s.deaths, sc: s.score, w: s.weapons.map(w => [w.id, w.stats.att]) }));
  }
  sendRoster() { const r = this.roster(); for (const p of this.lobby.players.values()) send(p.ws, { t: 'roster', soldiers: r, you: p.soldier ? p.soldier.id : -1, match: this.matchInfo() }); }
  sendFull(p) {
    const sim = this.sim;
    send(p.ws, { t: 'full', ops: sim.world.surfaceOps, glass: sim.map.glass.filter(g => g.broken).map(g => g.id), doors: sim.map.doors.map(d => [d.id, d.open ? 1 : 0, d.broken ? 1 : 0, d.swing]), ents: sim.entities.filter(e => e.alive).map(entLite), match: this.matchInfo() });
  }
  matchInfo() { const m = this.match; return { phase: m.phase, timer: m.timer, round: m.round, score: m.score, atkSide: m.atkSide, site: m.site ? m.site.id : -1, spike: m.spike, win: m.cfg.winRounds, over: m.over, winner: m.winner, history: m.history, prefs: null }; }

  loop() {
    const now = Date.now(); this.acc += (now - this.last) / 1000; this.last = now;
    let n = 0;
    while (this.acc >= TICK && n++ < 4) { this.acc -= TICK; this.tick(); }
    if (this.acc > 0.25) this.acc = 0;
  }

  tick() {
    const sim = this.sim, m = this.match, lobby = this.lobby;
    this.tickN++;
    // all connected humans ready -> skip the rest of the pick timer
    if (m.phase === 'pick') { let all = true, any = false; for (const p of lobby.players.values()) if (p.ws) { any = true; if (!p.pickReady) all = false; } if (any && all) m.ready(); }
    // position history for lag compensation (1 s)
    const h = { t: sim.time, s: sim.soldiers.map(s => [s, s.x, s.y, s.z, s.height, s.lean, s.yaw]) };
    this.hist.push(h); if (this.hist.length > 32) this.hist.shift();
    sim.step(TICK);
    this.flush(false);
    if (m.over && !this.over) { this.over = sim.time; }
    if (this.over && sim.time - this.over > 10) this.end();
    if (![...lobby.players.values()].some(p => p.ws)) { this.idle = (this.idle || 0) + TICK; if (this.idle > 60) this.end(); } else this.idle = 0;
  }

  // broadcast events, surface ops and a snapshot
  flush(first) {
    const sim = this.sim, lobby = this.lobby, m = this.match;
    const evs = sim.world.events; let roster = first, out = [];
    for (const e of evs) {
      if (!EVKEEP.has(e.type)) continue;
      if (e.type === 'respawn') roster = true;
      if (e.type === 'phase' && e.phase === 'pick') for (const p of lobby.players.values()) p.pickReady = false;
      if (e.type === 'entAdd') out.push({ type: 'entAdd', eid: e.eid, ent: entLite(e.ent) }); else out.push(e);
    }
    evs.length = 0;
    if (roster) this.sendRoster();
    const ops = sim.world.surfaceOps;
    if (ops.length < this.opsSent) this.opsSent = 0; // environment was reset
    const newOps = ops.length > this.opsSent ? ops.slice(this.opsSent) : null; this.opsSent = ops.length;
    const sol = sim.soldiers.map(s => [s.id, +s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3), +s.yaw.toFixed(3), +s.pitch.toFixed(3), +s.height.toFixed(2), s.stance, +s.lean.toFixed(2), Math.max(0, Math.round(s.hp)),
      (s.alive ? 1 : 0) | (s.sprinting ? 2 : 0) | (s.onGround ? 4 : 0) | (s.weapons[s.slot] && s.weapons[s.slot].reloading ? 8 : 0) | (s.moving ? 16 : 0) | (s.vault ? 32 : 0) | (s.tool ? 64 : 0) | (s.marked > 0 ? 128 : 0),
      s.slot, +s.vx.toFixed(2), +s.vz.toFixed(2), +s.ads.toFixed(2), s.kills, s.deaths, s.score]);
    const ents = []; for (const e of sim.entities) if (e.alive && (e.type === 'drone' || (e.type === 'proj' && !e.stuck) || e.type === 'cam')) ents.push([e.eid, +e.x.toFixed(3), +e.y.toFixed(3), +e.z.toFixed(3), +(e.yaw || 0).toFixed(3), +(e.pitch || 0).toFixed(3), e.jammed ? 1 : 0]);
    const base = { t: 'snap', st: +sim.time.toFixed(3), s: sol, e: ents, m: [m.phase, +m.timer.toFixed(2), m.round, m.score[0], m.score[1], m.atkSide, m.site ? m.site.id : -1, m.spike.planted ? 1 : 0, +m.spike.x.toFixed(2), +m.spike.y.toFixed(2), +m.spike.z.toFixed(2), m.spike.done ? 1 : 0], cams: sim.cameras.length };
    const evMsg = out.length ? JSON.stringify({ t: 'ev', l: out }) : null, opMsg = newOps ? JSON.stringify({ t: 'ops', l: newOps }) : null;
    for (const p of lobby.players.values()) {
      const ws = p.ws; if (!ws || ws.readyState !== 1) continue;
      if (opMsg) ws.send(opMsg); if (evMsg) ws.send(evMsg);
      const s = p.soldier;
      if (s) {
        const w = s.weapons;
        base.you = { ack: p.ack, am: [w[0].ammo, w[0].reserve, w[1].ammo, w[1].reserve], au: s.abilityUses, gu: s.gadgetUses, acd: +s.abilityCd.toFixed(1), dr: s.drones, rf: s.reinforcements, ut: +s.useT.toFixed(2), ud: s.useDur || 0, uk: s.useKind || null, tool: s.tool ? [s.tool.kind, s.tool.ref.eid] : null, bl: +Math.max(0, s.blind).toFixed(2), df: +Math.max(0, s.deaf).toFixed(2), vy: +s.vy.toFixed(2), mode: w[s.slot].modeIdx, grp: m.prefs.get(s.id).group };
      } else base.you = null;
      ws.send(JSON.stringify(base));
    }
  }

  // one input packet from a client: step that player's soldier
  input(p, msg) {
    const s = p.soldier, sim = this.sim; if (!s || !s.remote) return;
    let dt = +msg.dt; if (!(dt > 0)) return; dt = Math.min(dt, 0.05);
    // server-side validation: a client cannot simulate more time than has really passed
    if (p.simT + dt > sim.time + 0.3) { p.ack = msg.q | 0; return; }
    if (p.simT < sim.time - 1) p.simT = sim.time - 1;
    p.simT += dt;
    const c = s.cmd;
    c.buttons = (msg.b | 0) & 8191; c.fwd = Math.max(-1, Math.min(1, +msg.f || 0)); c.right = Math.max(-1, Math.min(1, +msg.r || 0));
    c.yaw = isFinite(msg.y) ? +msg.y : c.yaw; c.pitch = Math.max(-1.5, Math.min(1.5, isFinite(msg.p) ? +msg.p : c.pitch));
    c.stance = Math.max(0, Math.min(2, msg.st | 0)); c.lean = Math.max(-1, Math.min(1, msg.l | 0)); c.slot = msg.sl ? 1 : 0;
    // lag compensation: while this player shoots, other soldiers are moved back to where the shooter saw them
    let rew = null;
    if ((c.buttons & (B.FIRE | B.MELEE)) && isFinite(msg.rt)) {
      const rt = Math.max(sim.time - 0.4, Math.min(sim.time, +msg.rt));
      let best = null; for (const h of this.hist) if (!best || Math.abs(h.t - rt) < Math.abs(best.t - rt)) best = h;
      if (best && sim.time - best.t > 0.02) {
        rew = [];
        for (const r of best.s) { const v = r[0]; if (v === s || !v.alive) continue; rew.push([v, v.x, v.y, v.z, v.height, v.lean, v.yaw]); v.x = r[1]; v.y = r[2]; v.z = r[3]; v.height = r[4]; v.lean = r[5]; v.yaw = r[6]; }
      }
    }
    sim.stepSoldier(s, dt);
    if (rew) for (const r of rew) { const v = r[0]; v.x = r[1]; v.y = r[2]; v.z = r[3]; v.height = r[4]; v.lean = r[5]; v.yaw = r[6]; }
    p.ack = msg.q | 0;
  }

  pick(p, msg) {
    const s = p.soldier, m = this.match; if (!s) return;
    const role = s.team, op = OPERATORS[msg.op];
    if (op && op.team === role) {
      const pr = op.primaries.includes(msg.pri) ? msg.pri : op.primaries[0], se = op.secondaries.includes(msg.sec) ? msg.sec : op.secondaries[0];
      m.setPref(s, role, msg.op, { primary: pr, secondary: se, attP: sanitizeAtt(pr, msg.attP), attS: sanitizeAtt(se, msg.attS) });
    }
    if (msg.group >= 0 && msg.group < 4) m.setSpawnGroup(s, msg.group | 0);
    if (msg.ready) p.pickReady = true;
  }

  end() {
    clearInterval(this.timer);
    const lobby = this.lobby;
    lobby.broadcast({ t: 'end', score: this.match.score, winner: this.match.winner });
    for (const p of lobby.players.values()) { p.soldier = null; p.ready = false; }
    lobby.room = null; lobby.sync();
  }
}

// ------------------------------------------------------------------ websocket protocol
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    let msg; try { msg = JSON.parse(data); } catch (e) { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const p = ws.player, lobby = ws.lobby;
    // basic flood protection
    ws.n = (ws.n || 0) + 1; const now = Date.now(); if (!ws.w || now - ws.w > 1000) { ws.w = now; ws.n = 0; } if (ws.n > 240) return;
    switch (msg.t) {
      case 'create': {
        if (p) return;
        const l = new Lobby(code()); lobbies.set(l.code, l);
        const np = l.add(ws, msg.name); send(ws, { t: 'joined', id: np.id, token: np.token, code: l.code }); l.sync(); break;
      }
      case 'join': {
        if (p) return;
        const l = lobbies.get(String(msg.code || '').toUpperCase());
        if (!l) { send(ws, { t: 'err', m: 'LOBBY NOT FOUND' }); return; }
        const np = l.add(ws, msg.name); if (!np) { send(ws, { t: 'err', m: 'LOBBY IS FULL' }); return; }
        send(ws, { t: 'joined', id: np.id, token: np.token, code: l.code }); l.sync();
        if (l.room) { // join in progress: take a soldier next round is complex, so join as a new soldier now
          const s = l.room.addPlayer(np); s.alive = false; s.hp = 0; send(ws, { t: 'start', cfg: { winRounds: l.cfg.winRounds, difficulty: l.cfg.difficulty } }); l.room.sendRoster(); l.room.sendFull(np);
        }
        break;
      }
      case 'rejoin': {
        if (p) return;
        const l = lobbies.get(String(msg.code || '').toUpperCase()); if (!l) { send(ws, { t: 'err', m: 'LOBBY CLOSED' }); return; }
        const old = [...l.players.values()].find(q => q.token === msg.token);
        if (!old) { send(ws, { t: 'err', m: 'SESSION EXPIRED' }); return; }
        old.ws = ws; ws.player = old; ws.lobby = l; old.gone = 0;
        send(ws, { t: 'joined', id: old.id, token: old.token, code: l.code, re: true }); l.sync();
        if (l.room) { send(ws, { t: 'start', cfg: { winRounds: l.cfg.winRounds, difficulty: l.cfg.difficulty } }); if (old.soldier) l.room.returnPlayer(old); }
        break;
      }
      case 'team': if (p && lobby && !lobby.room) { p.side = 1 - p.side; lobby.sync(); } break;
      case 'ready': if (p && lobby) { p.ready = !!msg.v; lobby.sync(); } break;
      case 'cfg': if (p && lobby && lobby.host === p.id && !lobby.room) {
        if (msg.k === 'difficulty' && DIFFICULTY[msg.v]) lobby.cfg.difficulty = msg.v;
        if (msg.k === 'winRounds') lobby.cfg.winRounds = Math.max(2, Math.min(4, msg.v | 0));
        if (msg.k === 'bots') lobby.cfg.bots = !!msg.v;
        lobby.sync();
      } break;
      case 'start': if (p && lobby && lobby.host === p.id && !lobby.room) lobby.start(); break;
      case 'in': if (p && lobby && lobby.room) lobby.room.input(p, msg); break;
      case 'pick': if (p && lobby && lobby.room) lobby.room.pick(p, msg); break;
      case 'ping': send(ws, { t: 'pong', c: msg.c, st: lobby && lobby.room ? lobby.room.sim.time : 0 }); if (p && isFinite(msg.rtt)) p.ping = Math.max(0, Math.min(999, +msg.rtt)); break;
      case 'leave': if (p && lobby) { lobby.remove(p); ws.player = null; ws.lobby = null; } break;
    }
  });
  ws.on('close', () => {
    const p = ws.player, lobby = ws.lobby; if (!p || !lobby) return;
    if (p.ws !== ws) return;
    p.ws = null; p.gone = Date.now();
    if (lobby.room && p.soldier) { lobby.room.dropPlayer(p); lobby.sync(); } // keep the slot for a reconnect
    else lobby.remove(p);
  });
});

// lobby housekeeping: drop players who never came back, close empty lobbies, sync pings
setInterval(() => {
  const now = Date.now();
  for (const [c, l] of lobbies) {
    for (const p of [...l.players.values()]) if (!p.ws && p.gone && now - p.gone > 90000) l.players.delete(p.id);
    if (![...l.players.values()].some(p => p.ws)) { l.empty++; if (l.empty > 6) { if (l.room) clearInterval(l.room.timer); lobbies.delete(c); } } else { l.empty = 0; if (!l.room) l.sync(); }
  }
}, 5000);

server.listen(PORT, () => console.log(`BREACHLINE server on http://localhost:${PORT}  (WebSocket on the same port)`));
