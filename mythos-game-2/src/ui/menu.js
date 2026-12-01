// Menu screens (DOM). One UI instance renders the current screen from state and
// routes clicks through data-a="action:arg" attributes.
import { OPERATORS, ABILITIES, GADGETS, ATTACKERS, DEFENDERS } from '../sim/operators.js';
import { MAPS as SIM_MAPS, MAP_IDS, mapId } from '../sim/maps/index.js';
import { WEAPONS, WEAPON_CLASSES, ATTACHMENTS, weaponStats, allowedAtt } from '../sim/weapons.js';
import { DIFFICULTY } from '../sim/bot.js';
import { PRESETS } from '../view/engine.js';
import { BIND_LABELS } from '../core/settings.js';
import { codeLabel } from '../core/input.js';
import { scoreboardHTML } from './hud.js';

const TIPS = [
  'Bullets pass through drywall. If you can hear them, you can probably hit them.',
  'Hold the interact key on a soft wall as a defender to reinforce it. Reinforced walls stop bullets and regular charges.',
  'Melee a soft wall to open a murder hole. Three hits take down a wooden barricade.',
  'Shotguns chew through wall studs. Two blasts in the same place make a hole you can crouch through.',
  'Lean with Q and E to expose less of yourself around a corner.',
  'Attackers start each round in their drone. Find the relay core before the action phase begins.',
  'CINDER can burn through reinforced walls. STATIC can stop him with a NULL jammer.',
  'Walking is quiet, sprinting is loud. Bots listen for footsteps, gunfire and breaking glass.',
  'A planted spike must be disabled by the defenders. Guard it until the uplink completes.',
  'Hatches and soft floors can be opened from above or below. Check the ceiling.',
];
const MENU = [['play', 'PLAY', 'Competitive 5v5 vs bots'], ['quick', 'QUICK PLAY', 'Instant action'], ['range', 'SHOOTING RANGE', 'Training facility'], ['mp', 'MULTIPLAYER', 'Online lobbies'], ['operators', 'OPERATORS', 'Roster'], ['loadouts', 'LOADOUTS', 'Weapons and attachments'], ['settings', 'SETTINGS', 'Graphics, audio, controls']];
const hx = (n) => '#' + n.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const seg = (action, opts, cur) => `<div class="seg">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<button data-a="${action}:${v}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`; }).join('')}</div>`;
const row = (label, inner) => `<div class="row"><label>${label}</label>${inner}</div>`;
const slider = (action, min, max, step, val, fmt) => `<input type="range" data-i="${action}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="val" data-v="${action}">${fmt ? fmt(val) : val}</span>`;

export class UI {
  constructor(root, app) {
    this.app = app; this.root = root;
    this.el = document.createElement('div'); root.appendChild(this.el);
    this.screen = 'none'; this.tab = { settings: 'graphics', loadOp: null, loadSlot: 0, opSel: 'cinder', statTab: 0 };
    this.pickT = null; this.fmt = {};
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('input', (e) => this.onInput(e));
    this.el.addEventListener('mouseover', (e) => { const t = e.target.closest('[data-a]'); if (t && t !== this._hov) { this._hov = t; app.audio.ui('hover'); } });
    this.toastEl = document.createElement('div'); this.toastEl.className = 'toast'; this.toastEl.style.display = 'none'; root.appendChild(this.toastEl);
  }

  toast(text, ms = 2600) { this.toastEl.textContent = text; this.toastEl.style.display = ''; clearTimeout(this._tt); this._tt = setTimeout(() => { this.toastEl.style.display = 'none'; }, ms); }

  show(screen, args = {}) {
    this.screen = screen; this.args = args;
    clearInterval(this.pickT);
    this.render();
    if (this.app.onScreen) this.app.onScreen(screen, this);
  }

  render() {
    const s = this.screen, a = this.args;
    let html = '';
    if (s === 'none') html = '';
    else if (s === 'loading') html = this.loading(a);
    else if (s === 'click') html = `<div class="screen clickplay" data-a="resume">CLICK TO ${a.first ? 'DEPLOY' : 'RESUME'}</div>`;
    else if (['main', 'play', 'quick', 'range', 'mp', 'operators', 'loadouts', 'settings', 'stats'].includes(s)) html = this.main(s);
    else if (s === 'pause') html = this.pause();
    else if (s === 'results') html = this.results(a);
    else if (s === 'pick') html = this.pick();
    else if (s === 'training') html = this.modal('TRAINING SETTINGS', this.trainingPanel(), true);
    else if (s === 'gloadout') html = this.modal('LOADOUT', this.loadouts(true), true);
    else if (s === 'gsettings') html = this.modal('SETTINGS', this.settings(), true);
    else if (s === 'bench') html = this.bench(a);
    else if (s === 'lobby') html = this.lobby();
    this.el.innerHTML = html;
    if (s === 'pick') this.pickT = setInterval(() => { const m = this.app.game && this.app.game.match; const t = this.el.querySelector('.pick-timer'); if (t && m) t.textContent = Math.max(0, Math.ceil(m.timer)) + 's'; if (m && m.phase !== 'pick') { clearInterval(this.pickT); if (this.screen === 'pick') this.app.afterPick(); } }, 200);
  }

  setLoading(p, label) { const b = this.el.querySelector('.loadbar i'), l = this.el.querySelector('.loadlabel'); if (b) b.style.width = Math.round(p * 100) + '%'; if (l) l.textContent = label + '  ' + Math.round(p * 100) + '%'; }

  loading(a) {
    return `<div class="screen loading"><div class="box"><div class="logo">BREACH<span>LINE</span></div><div class="logo-sub">${esc(a.title || 'TACTICAL BREACH OPERATIONS')}</div>
      <div class="loadbar"><i></i></div><div class="loadlabel">INITIALISING</div><div class="tip">${TIPS[(Math.random() * TIPS.length) | 0]}</div></div></div>`;
  }

  modal(title, inner, back) { return `<div class="screen center veil full"><div class="modal"><h2>${title}</h2>${inner}<div class="row" style="margin-top:16px">${back ? '<button class="btn" data-a="back">BACK</button>' : ''}</div></div></div>`; }

  // ------------------------------------------------------------ main menu shell
  main(s) {
    const st = this.app.settings.data;
    const items = MENU.map(([k, l, d]) => `<div class="mi ${s === k ? 'sel' : ''}" data-a="go:${k}">${l}<small>${d}</small></div>`).join('');
    let pane = '';
    if (s === 'play') pane = this.play(); else if (s === 'quick') pane = this.quick(); else if (s === 'range') pane = this.range(); else if (s === 'mp') pane = this.mp();
    else if (s === 'operators') pane = this.operators(); else if (s === 'loadouts') pane = `<h2>LOAD<span>OUTS</span></h2><div class="lead">Every operator keeps their own weapon choice. Attachments are saved per weapon and change its handling.</div>` + this.loadouts(false);
    else if (s === 'settings') pane = `<h2>SETT<span>INGS</span></h2>` + this.settings(); else if (s === 'stats') pane = this.stats();
    const veil = s === 'operators' || s === 'loadouts' ? 'veil' : 'veil';
    return `<div class="screen ${veil}"><div class="menu-left"><div class="logo">BREACH<br><span>LINE</span></div><div class="logo-sub">TACTICAL BREACH OPERATIONS</div>
      <div class="menu-items">${items}<div style="height:14px"></div><div class="mi sm ${s === 'stats' ? 'sel' : ''}" data-a="go:stats">SERVICE RECORD</div><div class="mi sm" data-a="benchmark">PERFORMANCE BENCHMARK</div></div>
      <div class="menu-foot">${esc(st.playerName)} &nbsp;//&nbsp; ${st.stats.matches} MATCHES &nbsp;//&nbsp; ${st.stats.wins} WINS<br>BUILD 1.0 &nbsp;//&nbsp; ORIGINAL GAME, ORIGINAL ASSETS</div></div>
      <div class="pane">${pane}</div></div>`;
  }

  play() {
    const m = this.app.settings.data.match, p = this.app.settings.data.prefs;
    return `<h2>UP<span>LINK</span></h2><div class="lead">Round-based 5v5 against bots. Attackers plant an intrusion spike on the relay core; defenders fortify the room and stop them. One life per round, sides swap every two rounds.</div>
      <div class="card"><h3>MATCH RULES</h3>
      ${row('Bot difficulty', seg('pref.difficulty', Object.keys(DIFFICULTY).map(k => [k, DIFFICULTY[k].label]), p.difficulty))}
      ${row('Rounds to win', seg('match.rounds', [2, 3, 4, 5], m.rounds))}
      ${row('Round time', seg('match.roundTime', [[120, '2:00'], [180, '3:00'], [240, '4:00']], m.roundTime))}
      ${row('Preparation phase', seg('match.prepTime', [[15, '15 S'], [30, '30 S'], [45, '45 S']], m.prepTime))}
      ${row('Map', seg('match.map', MAP_IDS.map(k => [k, SIM_MAPS[k].name]), mapId(m.map)))}<div class="note">${esc(SIM_MAPS[mapId(m.map)].blurb)}</div></div>
      <div class="card"><h3>YOUR OPERATORS</h3><div class="note" style="margin-bottom:8px">You can change operator at the start of every round.</div>
      ${row('Attacking', seg('pref.attacker', ATTACKERS.map(k => [k, OPERATORS[k].name]), p.attacker))}${row('Defending', seg('pref.defender', DEFENDERS.map(k => [k, OPERATORS[k].name]), p.defender))}</div>
      <button class="btn primary" data-a="start:match">DEPLOY</button>`;
  }

  quick() {
    const q = this.app.settings.data.quick, op = OPERATORS[q.operator] || OPERATORS.cinder;
    if (!op.primaries.includes(q.weapon)) q.weapon = op.primaries[0];
    return `<h2>QUICK <span>PLAY</span></h2><div class="lead">Straight into the action phase. No operator select, no preparation, no waiting.</div>
      <div class="card"><h3>SKIRMISH</h3>
      ${row('Map', seg('quick.map', [...MAP_IDS.map(k => [k, SIM_MAPS[k].name]), ['range', 'KILLHOUSE (TRAINING)']], q.map === 'range' ? 'range' : mapId(q.map)))}
      ${row('Operator', seg('quick.operator', Object.keys(OPERATORS).map(k => [k, OPERATORS[k].name]), q.operator))}
      ${row('Starting weapon', seg('quick.weapon', op.primaries.map(k => [k, WEAPONS[k].name]), q.weapon))}
      ${row('Enemies', slider('quick.enemies', 1, 5, 1, q.enemies))}
      ${row('Teammates', slider('quick.teammates', 0, 4, 1, q.teammates))}
      ${row('Difficulty', seg('quick.difficulty', Object.keys(DIFFICULTY).map(k => [k, DIFFICULTY[k].label]), q.difficulty))}
      ${row('Respawns', seg('quick.respawn', [[1, 'ON'], [0, 'OFF (ONE LIFE)']], q.respawn ? 1 : 0))}
      ${row('Round duration', seg('quick.roundTime', [[120, '2:00'], [240, '4:00'], [480, '8:00']], q.roundTime))}</div>
      <div class="note" style="margin-bottom:14px">You play ${op.team === 0 ? 'as an ATTACKER: plant the spike or eliminate the defenders.' : 'as a DEFENDER: hold the relay core until time runs out.'}</div>
      <button class="btn primary" data-a="start:quick">START NOW</button>`;
  }

  range() {
    return `<h2>SHOOTING <span>RANGE</span></h2><div class="lead">The Killhouse training facility. Same gunplay, movement, destruction and damage model as a live match. Everything is unlimited and resettable.</div>
      <div class="card"><h3>TRAINING FACILITY</h3><div class="kv"><b>WEAPON RANGE</b>Five lanes, adjustable distance, moving targets, recoil board, live accuracy / damage / DPS readout.</div>
      <div class="kv"><b>AIM ARENA</b>Flick, tracking, target switch, reaction and 60 second speed drills with personal bests.</div>
      <div class="kv"><b>DESTRUCTION LAB</b>Soft walls, reinforced walls, floors, hatches, windows, barricades and doors with one-button reset.</div>
      <div class="kv"><b>COMBAT ARENA</b>A plywood killhouse with configurable enemy count, difficulty and behaviour.</div>
      <div style="margin-top:12px"><button class="btn primary" data-a="start:range">ENTER FACILITY</button></div></div>
      <div class="card"><h3>PRACTICE ON HIGHPOINT RESIDENCE</h3><div class="note" style="margin-bottom:10px">Training rules inside the competitive map: unlimited gadgets, instant respawn, enemies from the training settings.</div>
      <div class="row"><button class="btn" data-a="start:roam">FREE ROAM / DESTRUCTION</button><button class="btn" data-a="start:clear">CLEAR THE HOUSE</button><button class="btn" data-a="start:hunt">HUNTED (AGGRESSIVE BOTS)</button></div></div>
      <div class="card"><h3>TRAINING SETTINGS</h3>${this.trainingPanel(true)}</div>`;
  }

  trainingPanel(menu) {
    const t = this.app.settings.data.training;
    const tog = (k, l) => row(l, seg('train.' + k, [[1, 'ON'], [0, 'OFF']], t[k] ? 1 : 0));
    let h = tog('infiniteHealth', 'Infinite health') + tog('infiniteAmmo', 'Infinite ammunition') + tog('noReload', 'No reload required') + tog('enemyMove', 'Enemy movement')
      + row('Enemy count', slider('train.bots', 1, 8, 1, t.bots)) + row('Enemy difficulty', seg('train.botDifficulty', Object.keys(DIFFICULTY).map(k => [k, DIFFICULTY[k].label]), t.botDifficulty))
      + row('Target distance', slider('train.targetDist', 5, 35, 5, t.targetDist, v => v + ' M')) + row('Target speed', slider('train.targetSpeed', 0.5, 4, 0.5, t.targetSpeed, v => (+v).toFixed(1) + ' M/S'));
    if (!menu) h += `<div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn" data-a="tr:resetEnv">RESET ENVIRONMENT</button><button class="btn" data-a="tr:resetStats">RESET STATISTICS</button><button class="btn" data-a="tr:resetTargets">RESET TARGETS</button><button class="btn" data-a="tr:loadout">CHANGE OPERATOR / WEAPON</button><button class="btn" data-a="tr:bots">DEPLOY ENEMIES</button><button class="btn" data-a="tr:clear">CLEAR ENEMIES</button></div>`;
    return h;
  }

  mp() {
    const st = this.app.settings.data, net = this.app.net;
    const stat = net && net.status ? net.status : 'OFFLINE';
    return `<h2>MULTI<span>PLAYER</span></h2><div class="lead">Private lobbies for up to ten players (5v5). Bots fill empty slots. Requires the BREACHLINE server (npm run server), see README for hosting.</div>
      <div class="card"><h3>IDENTITY</h3>${row('Callsign', `<input type="text" data-i="mp.name" maxlength="14" value="${esc(st.playerName)}">`)}
      ${row('Server address', `<input type="text" data-i="mp.server" style="width:320px" placeholder="ws://localhost:8080" value="${esc(st.mp.server || '')}">`)}<div class="note">Leave blank to use the server this page was loaded from.</div>
      ${row('Connection', seg('mp:transport', [['auto', 'AUTO'], ['ws', 'WEBSOCKET'], ['http', 'HTTPS ONLY']], st.mp.transport || 'auto'))}<div class="note">AUTO switches to plain HTTPS requests when the network blocks WebSockets (school and office filters). HTTPS ONLY skips the check.</div></div>
      <div class="card"><h3>LOBBY</h3><div class="row"><button class="btn primary" data-a="mp:create">CREATE LOBBY</button></div>
      ${row('Join with code', `<input type="text" data-i="mp.code" maxlength="6" style="width:120px;text-transform:uppercase" value="${esc(this.mpCode || '')}"><button class="btn" data-a="mp:join">JOIN</button>`)}
      <div class="note">STATUS: ${esc(stat)}${net && net.connected && net.transport ? ' (' + esc(net.transport) + ')' : ''}</div></div>`;
  }

  lobby() {
    const net = this.app.net, L = net.lobby; if (!L) return this.modal('LOBBY', '<div class="note">Connecting...</div>', true);
    const me = net.id;
    const team = (t) => `<div class="card" style="flex:1;margin:0"><h3>${t === 0 ? 'TEAM ALPHA' : 'TEAM BRAVO'}</h3>${L.players.filter(p => p.side === t).map(p => `<div class="row" style="min-height:24px"><span style="flex:1">${esc(p.name)}${p.id === me ? ' (YOU)' : ''}${p.host ? ' ★' : ''}</span><span class="val">${p.ping | 0} MS</span><span class="val" style="color:${p.ready ? 'var(--green)' : 'var(--dim)'}">${p.ready ? 'READY' : 'NOT READY'}</span></div>`).join('') || '<div class="note">Bots will fill this team.</div>'}</div>`;
    const url = location.origin + location.pathname + '?join=' + L.code + (this.app.settings.data.mp.server ? '&server=' + encodeURIComponent(this.app.settings.data.mp.server) : '');
    const mine = L.players.find(p => p.id === me) || {};
    return `<div class="screen center veil full"><div class="modal" style="width:860px"><h2>LOBBY <span style="color:var(--amber);font-family:var(--mono)">${L.code}</span></h2>
      <div class="note" style="margin-bottom:10px">Share this link: <span style="color:#fff;user-select:all;-webkit-user-select:all">${esc(url)}</span> <button class="btn" data-a="mp:copy">COPY</button></div>
      <div class="split">${team(0)}${team(1)}</div>
      <div class="card" style="margin-top:12px"><h3>SETTINGS ${L.host === me ? '' : '(HOST ONLY)'}</h3>${row('Map', seg('mp:map', MAP_IDS.map(k => [k, SIM_MAPS[k].name]), mapId(L.cfg.map)))}${row('Bot difficulty', seg('mp:diff', Object.keys(DIFFICULTY).map(k => [k, DIFFICULTY[k].label]), L.cfg.difficulty))}${row('Rounds to win', seg('mp:rounds', [2, 3, 4], L.cfg.winRounds))}${row('Fill with bots', seg('mp:bots', [[1, 'ON'], [0, 'OFF']], L.cfg.bots ? 1 : 0))}</div>
      <div class="row" style="margin-top:12px"><button class="btn" data-a="mp:switch">SWITCH TEAM</button><button class="btn ${mine.ready ? 'danger' : ''}" data-a="mp:ready">${mine.ready ? 'UNREADY' : 'READY'}</button>
      ${L.host === me ? '<button class="btn primary" data-a="mp:start">START MATCH</button>' : '<span class="note">Waiting for the host to start...</span>'}<span style="flex:1"></span><button class="btn danger" data-a="mp:leave">LEAVE</button></div></div></div>`;
  }

  operators() {
    const sel = this.tab.opSel, o = OPERATORS[sel], ab = ABILITIES[o.ability], gd = GADGETS[o.gadget];
    const card = (k) => { const p = OPERATORS[k]; return `<div class="op ${k === sel ? 'on' : ''}" style="--c:${p.accent}" data-a="op:${k}"><em>${p.team === 0 ? 'ATK' : 'DEF'}</em><b>${p.name}</b><small>${p.role}</small></div>`; };
    const bar = (n) => [1, 2, 3].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('');
    const pr = this.app.settings.data.prefs;
    return `<h2>OPERA<span>TORS</span></h2><div class="split"><div style="flex:0 0 auto"><div class="note" style="margin-bottom:6px;letter-spacing:.2em">ATTACKERS</div><div class="ops">${ATTACKERS.map(card).join('')}</div><div class="note" style="margin-bottom:6px;letter-spacing:.2em">DEFENDERS</div><div class="ops">${DEFENDERS.map(card).join('')}</div>
      <div class="card opdetail"><h1 style="color:${o.accent}">${o.name}</h1><div class="role">${o.role} &nbsp;//&nbsp; ${o.origin}</div><div class="kv">${o.bio}</div>
      <div class="bars"><div class="bar">ARMOR<br>${bar(o.armor)}</div><div class="bar">SPEED<br>${bar(o.speed)}</div></div>
      <div class="kv"><b>ABILITY: ${ab.name} ×${ab.uses}</b>${ab.desc}</div><div class="kv"><b>GADGET: ${gd.name} ×${gd.uses}</b>${gd.desc}</div>
      <div class="kv"><b>PRIMARY WEAPONS</b>${o.primaries.map(w => WEAPONS[w].name).join(' &nbsp;/&nbsp; ')}</div><div class="kv"><b>SIDEARMS</b>${o.secondaries.map(w => WEAPONS[w].name).join(' &nbsp;/&nbsp; ')}</div>
      <div class="kv"><b>STRENGTHS</b>${o.strengths}</div><div class="kv"><b>WEAKNESSES</b>${o.weaknesses}</div>
      <div class="row" style="margin-top:10px"><button class="btn ${pr[o.team === 0 ? 'attacker' : 'defender'] === sel ? 'primary' : ''}" style="font-size:14px;padding:7px 22px" data-a="opset:${sel}">${pr[o.team === 0 ? 'attacker' : 'defender'] === sel ? 'PREFERRED ' + (o.team === 0 ? 'ATTACKER' : 'DEFENDER') : 'SET AS PREFERRED'}</button><button class="btn" data-a="opload:${sel}">EDIT LOADOUT</button></div></div></div><div></div></div>`;
  }

  statBars(wid, att) {
    const s = weaponStats(wid, att), b = weaponStats(wid, { sight: 'iron', barrel: 'none', grip: 'none', under: 'none' }), d = s.def;
    const line = (name, v, base, max, txt, invert) => { const p = Math.min(100, v / max * 100), pb = Math.min(100, base / max * 100); const better = invert ? v < base - 1e-6 : v > base + 1e-6, worse = invert ? v > base + 1e-6 : v < base - 1e-6;
      return `<div class="stat"><span>${name}</span><div><i style="width:${Math.min(p, pb)}%"></i>${better || worse ? `<i class="${(invert ? !better : better) ? 'd' : 'w'}" style="left:${Math.min(p, pb)}%;width:${Math.abs(p - pb)}%;${''}"></i>` : ''}</div><em style="color:${better ? 'var(--green)' : worse ? 'var(--red)' : '#fff'}">${txt}</em></div>`; };
    const ctl = (x) => 100 - Math.min(95, x * 20);
    return line('Damage', s.dmg * d.pellets, b.dmg * d.pellets, 160, Math.round(s.dmg) + (d.pellets > 1 ? '×' + d.pellets : ''))
      + line('Fire rate', d.rpm, d.rpm, 1100, d.rpm + '')
      + line('Recoil ctl V', ctl(s.recoilV), ctl(b.recoilV), 100, Math.round(ctl(s.recoilV)) + '')
      + line('Recoil ctl H', 100 - Math.min(95, s.recoilH * 90), 100 - Math.min(95, b.recoilH * 90), 100, Math.round(100 - Math.min(95, s.recoilH * 90)) + '')
      + line('Hip accuracy', 100 - s.spreadHip * 18, 100 - b.spreadHip * 18, 100, Math.round(100 - s.spreadHip * 18) + '')
      + line('Aim speed', 0.6 - s.adsTime, 0.6 - b.adsTime, 0.5, Math.round(s.adsTime * 1000) + 'ms')
      + line('Range', s.range0, b.range0, 45, Math.round(s.range0) + 'm')
      + line('Zoom', s.zoom, b.zoom, 4, s.zoom.toFixed(2) + 'x')
      + line('Magazine', d.mag, d.mag, 35, d.mag + '') + (s.silent ? '<div class="note" style="color:var(--green)">SUPPRESSED: quiet shots, no tracers</div>' : '') + (s.laser ? '<div class="note" style="color:var(--amber)">LASER: beam visible to enemies</div>' : '');
  }

  loadouts(inGame) {
    const S = this.app.settings, tr = inGame && this.app.game && this.app.game.training;
    let opId = this.tab.loadOp || (tr ? tr.player.opId : S.data.prefs.attacker); this.tab.loadOp = opId;
    const o = OPERATORS[opId], lo = S.loadout(opId), slot = this.tab.loadSlot;
    const wid = slot === 0 ? lo.primary : lo.secondary, att = S.att(wid), w = WEAPONS[wid];
    const ops = `<div class="tabs">${Object.keys(OPERATORS).map(k => `<button data-a="lop:${k}" class="${k === opId ? 'on' : ''}" style="${k === opId ? 'border-color:' + OPERATORS[k].accent : ''}">${OPERATORS[k].name}</button>`).join('')}</div>`;
    const wl = (list, s, cur) => `<div class="wlist">${list.map(k => `<div class="wbtn ${k === cur ? 'on' : ''}" data-a="lw:${s}:${k}"><b>${WEAPONS[k].name}</b><small>${WEAPON_CLASSES[WEAPONS[k].cls]}</small></div>`).join('')}</div>`;
    const attRow = (type, label) => { const al = allowedAtt(wid, type); if (al.length < 2) return ''; return row(label, seg('la:' + type, al.map(k => [k, ATTACHMENTS[type][k].name]), att[type])) + `<div class="note" style="margin:-4px 0 6px 234px">${ATTACHMENTS[type][att[type]].desc}</div>`; };
    return `${ops}<div class="split"><div style="flex:1.25"><div class="card"><h3>${o.name} // PRIMARY</h3>${wl(o.primaries, 0, lo.primary)}<h3 style="margin-top:14px">SIDEARM</h3>${wl(o.secondaries, 1, lo.secondary)}
      <div class="note" style="margin-top:10px">ABILITY: ${ABILITIES[o.ability].name} &nbsp;//&nbsp; GADGET: ${GADGETS[o.gadget].name}</div></div>
      <div class="card"><h3>ATTACHMENTS // ${w.name}</h3><div class="tabs" style="margin-bottom:6px"><button data-a="lslot:0" class="${slot === 0 ? 'on' : ''}">PRIMARY</button><button data-a="lslot:1" class="${slot === 1 ? 'on' : ''}">SIDEARM</button></div>
      ${attRow('sight', 'Optic')}${attRow('barrel', 'Muzzle')}${attRow('grip', 'Grip')}${attRow('under', 'Rail')}</div></div>
      <div><div class="card"><h3>${w.name}</h3><div class="note" style="margin-bottom:8px">${WEAPON_CLASSES[w.cls]} &nbsp;//&nbsp; ${w.modes.join(' / ').toUpperCase()}<br>${w.desc}</div>${this.statBars(wid, att)}</div></div></div>`;
  }

  settings() {
    const S = this.app.settings, d = S.data, t = this.tab.settings, g = d.graphics;
    const tabs = `<div class="tabs">${['graphics', 'audio', 'controls', 'keys', 'crosshair'].map(k => `<button data-a="stab:${k}" class="${k === t ? 'on' : ''}">${k === 'keys' ? 'KEY BINDINGS' : k}</button>`).join('')}</div>`;
    let h = '';
    const onoff = (a, v) => seg(a, [[1, 'ON'], [0, 'OFF']], v ? 1 : 0);
    if (t === 'graphics') {
      h = `<div class="card"><h3>QUALITY</h3>${row('Preset', seg('g.preset', Object.keys(PRESETS).map(k => [k, PRESETS[k].label]), g.preset))}
        ${row('Render resolution', slider('g.renderScale', 0.5, 1, 0.05, g.renderScale, v => Math.round(v * 100) + '%'))}
        ${row('Max pixel ratio', seg('g.maxDpr', [[1, '1.0'], [1.25, '1.25'], [1.5, '1.5'], [2, '2.0']], g.maxDpr))}
        ${row('Dynamic resolution', onoff('g.dynRes', g.dynRes))}${row('Target frame rate', seg('g.targetFps', [30, 60, 90, 120], g.targetFps))}
        ${row('Shadow quality', seg('g.shadows', [[0, 'OFF'], [1024, 'LOW'], [2048, 'HIGH'], [4096, 'ULTRA']], g.shadows))}
        ${row('Ambient occlusion', seg('g.ao', [[0, 'OFF'], [1, 'LOW'], [2, 'MEDIUM'], [3, 'HIGH']], g.ao))}
        ${row('Bloom', onoff('g.bloom', g.bloom))}${row('Vignette / film grade', onoff('g.post', g.post))}
        ${row('Anti-aliasing', seg('g.aa', [['none', 'OFF'], ['fxaa', 'FXAA'], ['smaa', 'SMAA']], g.aa))}
        ${row('Texture quality', seg('g.texture', [[0.5, 'LOW'], [1, 'HIGH']], g.texture >= 1 ? 1 : 0.5))}
        ${row('Particle quality', seg('g.particles', [[0.35, 'LOW'], [0.8, 'MEDIUM'], [1, 'HIGH'], [1.3, 'ULTRA']], g.particles))}
        <div class="note">Texture and particle quality apply the next time a map loads.</div></div>
        <div class="card"><h3>VIEW</h3>${row('Field of view', slider('g.fov', 60, 100, 1, g.fov, v => v + '°'))}${row('Camera bob', onoff('g.bob', g.bob))}${row('Performance overlay (F3)', onoff('perf', d.perfOverlay))}
        <div class="row"><button class="btn" data-a="benchmark">RUN BENCHMARK</button></div></div>`;
    } else if (t === 'audio') {
      const sl = (k, l) => row(l, slider('a.' + k, 0, 1, 0.01, d.audio[k], v => Math.round(v * 100) + '%'));
      h = `<div class="card"><h3>VOLUME</h3>${sl('master', 'Master volume')}${sl('music', 'Music')}${sl('sfx', 'Sound effects')}${sl('ui', 'Interface')}<div class="row"><button class="btn" data-a="atest">TEST SOUND</button></div></div>`;
    } else if (t === 'controls') {
      const c = d.controls;
      h = `<div class="card"><h3>MOUSE</h3>${row('Sensitivity', slider('c.sens', 0.1, 4, 0.05, c.sens, v => (+v).toFixed(2)))}${row('Aiming sensitivity', slider('c.adsSens', 0.1, 2, 0.05, c.adsSens, v => (+v).toFixed(2) + 'x'))}${row('Invert Y axis', onoff('c.invertY', c.invertY))}</div>
        <div class="card"><h3>BEHAVIOUR</h3>${row('Crouch', seg('c.toggleCrouch', [[1, 'TOGGLE'], [0, 'HOLD']], c.toggleCrouch ? 1 : 0))}${row('Lean', seg('c.toggleLean', [[1, 'TOGGLE'], [0, 'HOLD']], c.toggleLean ? 1 : 0))}${row('Aim down sights', seg('c.toggleAds', [[1, 'TOGGLE'], [0, 'HOLD']], c.toggleAds ? 1 : 0))}</div>`;
    } else if (t === 'keys') {
      h = `<div class="card"><h3>KEY BINDINGS</h3><div class="note" style="margin-bottom:8px">Click a binding, then press a key or mouse button. ESC cancels.</div><div class="binds">${Object.keys(BIND_LABELS).map(k => `<div class="bind"><span>${BIND_LABELS[k]}</span><button data-a="bind:${k}">${(d.binds[k] || []).map(codeLabel).join(' / ') || '-'}</button></div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn danger" data-a="bindreset">RESET TO DEFAULTS</button></div></div>`;
    } else if (t === 'crosshair') {
      const c = d.crosshair;
      h = `<div class="card"><h3>CROSSHAIR</h3>${row('Style', seg('x.style', [['cross', 'CROSS'], ['circle', 'CIRCLE'], ['dot', 'DOT']], c.style))}${row('Colour', `<input type="color" data-i="x.color" value="${c.color}">`)}
        ${row('Size', slider('x.size', 2, 16, 1, c.size))}${row('Gap', slider('x.gap', 0, 14, 1, c.gap))}${row('Thickness', slider('x.thickness', 1, 5, 1, c.thickness))}${row('Opacity', slider('x.opacity', 0.2, 1, 0.05, c.opacity, v => Math.round(v * 100) + '%'))}
        ${row('Centre dot', onoff('x.dot', c.dot))}${row('Dynamic spread', onoff('x.dynamic', c.dynamic))}${row('Outline', onoff('x.outline', c.outline))}
        <canvas id="xprev" width="128" height="128" style="background:linear-gradient(135deg,#3a4a55,#8a9aa5);border:1px solid var(--line)"></canvas></div>`;
    }
    setTimeout(() => this.crossPreview(), 0);
    return tabs + h;
  }

  crossPreview() {
    const cv = this.el.querySelector('#xprev'); if (!cv) return;
    const c = this.app.settings.data.crosshair, x = cv.getContext('2d'), m = 64, t = c.thickness, s = c.size, gap = c.gap;
    x.clearRect(0, 0, 128, 128);
    const bar = (ax, ay, w, h) => { if (c.outline) { x.fillStyle = 'rgba(0,0,0,0.7)'; x.fillRect(ax - 1, ay - 1, w + 2, h + 2); } x.fillStyle = c.color; x.fillRect(ax, ay, w, h); };
    x.globalAlpha = c.opacity;
    if (c.style === 'cross') { bar(m - t / 2, m - gap - s, t, s); bar(m - t / 2, m + gap, t, s); bar(m - gap - s, m - t / 2, s, t); bar(m + gap, m - t / 2, s, t); }
    if (c.style === 'circle') { x.lineWidth = t; x.strokeStyle = c.color; x.beginPath(); x.arc(m, m, gap + s * 0.6, 0, 6.283); x.stroke(); }
    if (c.dot || c.style === 'dot') bar(m - Math.max(1, t / 2), m - Math.max(1, t / 2), Math.max(2, t), Math.max(2, t));
  }

  stats() {
    const s = this.app.settings.data.stats;
    const acc = s.shots ? (100 * s.hits / s.shots).toFixed(1) + '%' : '-', kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : String(s.kills);
    const box = (v, l) => `<div class="statbox"><b>${v}</b><small>${l}</small></div>`;
    const hrs = Math.floor(s.playtime / 3600), mins = Math.floor((s.playtime % 3600) / 60);
    const fav = Object.entries(s.weaponKills).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const tr = Object.entries(s.training).sort();
    const nice = (k) => k.replace('aim_', '').replace(/_/g, ' / ').toUpperCase();
    return `<h2>SERVICE <span>RECORD</span></h2><div class="lead">Stored locally in this browser. No account required.</div>
      <div class="statgrid">${box(s.matches, 'MATCHES')}${box(s.wins, 'WINS')}${box(s.losses, 'LOSSES')}${box(s.matches ? Math.round(100 * s.wins / s.matches) + '%' : '-', 'WIN RATE')}
      ${box(s.kills, 'ELIMINATIONS')}${box(s.deaths, 'DEATHS')}${box(kd, 'K/D RATIO')}${box(s.headshots, 'HEADSHOTS')}
      ${box(acc, 'ACCURACY')}${box(s.shots, 'SHOTS FIRED')}${box(s.roundsWon + ' / ' + s.rounds, 'ROUNDS WON')}${box(hrs + 'h ' + mins + 'm', 'PLAYTIME')}</div>
      <div class="split" style="margin-top:14px;max-width:860px"><div class="card"><h3>FAVOURITE WEAPONS</h3>${fav.length ? `<table class="t"><tr><th>WEAPON</th><th>ELIMINATIONS</th><th>SHOTS</th></tr>${fav.map(([k, v]) => `<tr><td>${WEAPONS[k] ? WEAPONS[k].name : k}</td><td>${v}</td><td>${s.weaponShots[k] || 0}</td></tr>`).join('')}</table>` : '<div class="note">No eliminations recorded yet.</div>'}</div>
      <div class="card"><h3>TRAINING RECORDS</h3>${tr.length ? `<table class="t"><tr><th>DRILL</th><th>BEST</th><th>LAST</th><th>RUNS</th></tr>${tr.map(([k, v]) => `<tr><td>${nice(k)}</td><td>${v.score}</td><td>${v.last}</td><td>${v.plays}</td></tr>`).join('')}</table>` : '<div class="note">Complete an aim drill in the training facility.</div>'}
      ${s.bestBenchmark ? `<div class="note" style="margin-top:8px">LAST BENCHMARK: ${s.bestBenchmark.avg} FPS AVG / ${s.bestBenchmark.low1} FPS 1% LOW (${s.bestBenchmark.preset}, ${s.bestBenchmark.res})</div>` : ''}</div></div>
      <div class="row"><button class="btn danger" data-a="statreset">RESET STATISTICS</button></div>`;
  }

  pause() {
    const g = this.app.game, tr = g && g.training, mpGame = g && g.net;
    return `<div class="screen center veil full"><div class="modal" style="min-width:360px"><h2>PAUSED</h2><div class="col">
      <button class="btn" data-a="resume">RESUME</button>
      ${tr ? '<button class="btn" data-a="pause:training">TRAINING SETTINGS</button><button class="btn" data-a="pause:loadout">OPERATOR / LOADOUT</button><button class="btn" data-a="tr:resetEnv">RESET ENVIRONMENT</button>' : ''}
      <button class="btn" data-a="pause:settings">SETTINGS</button>
      ${!mpGame ? '<button class="btn" data-a="restart">RESTART</button>' : ''}
      <button class="btn danger" data-a="quit">QUIT TO MAIN MENU</button></div>
      <div class="note" style="margin-top:14px">${mpGame ? 'The match continues while this menu is open.' : 'Simulation paused.'}</div></div></div>`;
  }

  pick() {
    const g = this.app.game, m = g.match, p = g.local, role = p.team, st = this.app.settings.data;
    const list = role === 0 ? ATTACKERS : DEFENDERS, cur = st.prefs[role === 0 ? 'attacker' : 'defender'];
    const o = OPERATORS[cur], lo = this.app.settings.loadout(cur);
    const card = (k) => { const q = OPERATORS[k]; return `<div class="op ${k === cur ? 'on' : ''}" style="--c:${q.accent}" data-a="pickop:${k}"><b>${q.name}</b><small>${q.role}</small><div class="note" style="margin-top:4px">${ABILITIES[q.ability].name}</div></div>`; };
    const grp = m.prefs.get(p.id).group;
    return `<div class="screen center veil full"><div class="modal" style="width:860px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">ROUND ${m.round} // <span style="color:${role === 0 ? 'var(--amber)' : 'var(--cyan)'}">${role === 0 ? 'ATTACK' : 'DEFEND'}</span></h2><div class="pick-timer">${Math.ceil(m.timer)}s</div></div>
      <div class="note" style="margin:4px 0 12px;letter-spacing:.14em">${role === 0 ? 'LOCATE THE RELAY CORE AND PLANT THE INTRUSION SPIKE' : 'RELAY CORE LOCATION: <b style="color:#fff">' + m.site.name + '</b>. FORTIFY THE ROOM.'} &nbsp;//&nbsp; SCORE ${m.score[p.side || 0]} : ${m.score[1 - (p.side || 0)]}</div>
      <div class="ops" style="grid-template-columns:repeat(3,1fr)">${list.map(card).join('')}</div>
      <div class="split"><div class="card" style="margin:0"><h3>${o.name}</h3><div class="kv">${o.bio}</div><div class="kv"><b>${ABILITIES[o.ability].name}</b>${ABILITIES[o.ability].desc}</div><div class="kv"><b>${GADGETS[o.gadget].name}</b>${GADGETS[o.gadget].desc}</div></div>
      <div class="card" style="margin:0"><h3>LOADOUT</h3>${row('Primary', seg('pickw:0', o.primaries.map(k => [k, WEAPONS[k].name]), lo.primary))}${row('Sidearm', seg('pickw:1', o.secondaries.map(k => [k, WEAPONS[k].name]), lo.secondary))}
      <div class="note">Attachments: ${Object.values(lo.attP).filter(v => v !== 'none').map(v => v.toUpperCase()).join(', ') || 'none'} (edit under LOADOUTS)</div>
      ${role === 0 ? `<h3 style="margin-top:12px">INSERTION POINT</h3>${seg('pickg', (g.sim.map.attackerGroups || []).map((n, i) => [i, n]), grp)}` : ''}</div></div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn primary" data-a="pickready">READY</button></div></div></div>`;
  }

  results(a) {
    const g = this.app.game, m = g.match;
    const title = a.draw ? 'DRAW' : a.won ? 'VICTORY' : 'DEFEAT';
    const t = a.totals || {};
    const acc = t.shots ? Math.round(100 * Math.min(1, t.hits / t.shots)) + '%' : '-';
    return `<div class="screen center veil full"><div class="result-title ${a.won ? 'win' : a.draw ? '' : 'lose'}">${title}</div>
      <div style="font-family:var(--mono);font-size:40px;margin:6px 0 14px">${a.score[g.local.side || 0]} : ${a.score[1 - (g.local.side || 0)]}</div>
      <div class="modal" style="width:min(940px,94vw)"><div class="split"><div style="flex:1.6">${scoreboardHTML(g).replace('sb-head', 'sb-head" style="display:none')}</div>
      <div><div class="card"><h3>YOUR MATCH</h3><div class="kv"><b>ELIMINATIONS</b>${t.kills || 0}</div><div class="kv"><b>DEATHS</b>${t.deaths || 0}</div><div class="kv"><b>HEADSHOTS</b>${t.headshots || 0}</div><div class="kv"><b>ACCURACY</b>${acc}</div></div>
      <div class="card"><h3>ROUNDS</h3>${(a.history || []).map(h => `<div class="note" style="color:${h.side === (g.local.side || 0) ? 'var(--green)' : 'var(--red)'}">R${h.round} ${h.site} // ${h.reason}</div>`).join('')}</div></div></div>
      <div class="row" style="justify-content:center;margin-top:10px">${g.net ? '<span class="note">RETURNING TO THE LOBBY...</span>' : '<button class="btn primary" data-a="restart">PLAY AGAIN</button>'}<button class="btn" data-a="quit">${g.net ? 'LEAVE' : 'MAIN MENU'}</button></div></div></div>`;
  }

  bench(a) {
    if (!a.result) return `<div class="screen" style="align-items:flex-start;justify-content:center"><div class="toast" style="top:20px;bottom:auto">BENCHMARK RUNNING  //  ${a.left || ''}</div></div>`;
    const r = a.result;
    return `<div class="screen center veil full"><div class="modal" style="width:640px"><h2>BENCHMARK <span style="color:var(--amber)">RESULT</span></h2>
      <div class="statgrid" style="grid-template-columns:repeat(3,1fr)"><div class="statbox"><b>${r.avg}</b><small>AVERAGE FPS</small></div><div class="statbox"><b>${r.low1}</b><small>1% LOW FPS</small></div><div class="statbox"><b>${r.min}</b><small>MINIMUM FPS</small></div>
      <div class="statbox"><b>${r.frameAvg}</b><small>AVG FRAME MS</small></div><div class="statbox"><b>${r.frameMax}</b><small>WORST FRAME MS</small></div><div class="statbox"><b>${r.frames}</b><small>FRAMES</small></div>
      <div class="statbox"><b>${r.calls}</b><small>AVG DRAW CALLS</small></div><div class="statbox"><b>${r.tris}</b><small>AVG TRIANGLES</small></div><div class="statbox"><b>${r.particles}</b><small>PEAK PARTICLES</small></div></div>
      <div class="note" style="margin-top:12px">PRESET ${r.preset.toUpperCase()} &nbsp;//&nbsp; ${r.res} &nbsp;//&nbsp; ${r.seconds}s scripted 5v5 firefight with destruction &nbsp;//&nbsp; ${esc(r.gpu)}</div>
      <div class="note">Measured on this device, in this browser, right now. ${r.scaleMin < 1 ? 'Dynamic resolution dropped to ' + Math.round(r.scaleMin * 100) + '%.' : ''}</div>
      <div class="row" style="margin-top:14px"><button class="btn primary" data-a="quit">DONE</button><button class="btn" data-a="benchmark">RUN AGAIN</button></div></div></div>`;
  }

  // ------------------------------------------------------------ events
  onInput(e) {
    const t = e.target, k = t.dataset.i; if (!k) return;
    const S = this.app.settings, d = S.data, [grp, key] = k.split('.');
    let v = t.type === 'range' ? +t.value : t.value;
    const out = this.el.querySelector(`[data-v="${k}"]`);
    if (grp === 'g') { d.graphics[key] = v; if (key !== 'fov') d.graphics.preset = 'custom'; S.changed('graphics'); if (out) out.textContent = key === 'fov' ? v + '°' : Math.round(v * 100) + '%'; }
    else if (grp === 'a') { d.audio[key] = v; S.changed('audio'); if (out) out.textContent = Math.round(v * 100) + '%'; }
    else if (grp === 'c') { d.controls[key] = v; S.changed('controls'); if (out) out.textContent = key === 'adsSens' ? v.toFixed(2) + 'x' : v.toFixed(2); }
    else if (grp === 'x') { d.crosshair[key] = v; S.changed('crosshair'); if (out) out.textContent = key === 'opacity' ? Math.round(v * 100) + '%' : v; this.crossPreview(); }
    else if (grp === 'quick') { d.quick[key] = v; S.save(); if (out) out.textContent = v; }
    else if (grp === 'train') { d.training[key] = v; S.save(); if (out) out.textContent = key === 'targetDist' ? v + ' M' : key === 'targetSpeed' ? v.toFixed(1) + ' M/S' : v; this.app.trainingChanged(); }
    else if (grp === 'mp') { if (key === 'name') { d.playerName = v.trim().slice(0, 14) || 'OPERATOR'; S.save(); } else if (key === 'server') { d.mp.server = v.trim(); S.save(); } else if (key === 'code') this.mpCode = v.toUpperCase(); }
  }

  async onClick(e) {
    const t = e.target.closest('[data-a]'); if (!t) return;
    const app = this.app, S = app.settings, d = S.data;
    const parts = t.dataset.a.split(':'), act = parts[0], arg = parts[1], arg2 = parts[2];
    app.audio.init(); app.audio.ui(act === 'back' || act === 'quit' ? 'back' : act.startsWith('start') || act === 'pickready' ? 'confirm' : 'click');
    const num = (v) => (isNaN(+v) || v === '' ? v : +v);
    switch (act) {
      case 'go': this.show(arg); break;
      case 'start': app.launch(arg); break;
      case 'resume': app.resume(); break;
      case 'quit': app.toMenu(); break;
      case 'restart': app.restart(); break;
      case 'back': app.backFromOverlay(); break;
      case 'benchmark': app.runBenchmark(); break;
      case 'pref.difficulty': d.prefs.difficulty = arg; S.save(); this.render(); break;
      case 'pref.attacker': d.prefs.attacker = arg; S.save(); this.render(); break;
      case 'pref.defender': d.prefs.defender = arg; S.save(); this.render(); break;
      case 'stab': this.tab.settings = arg; this.render(); break;
      case 'perf': d.perfOverlay = arg === '1'; S.changed('perf'); this.render(); break;
      case 'atest': app.audio.shot('ar_mid', { own: true }); break;
      case 'bindreset': S.resetBinds(); this.render(); break;
      case 'statreset': S.resetStats(); this.render(); break;
      case 'bind': {
        t.textContent = 'PRESS A KEY'; t.classList.add('wait');
        const code = await app.input.captureNext();
        if (code) { for (const k in d.binds) d.binds[k] = d.binds[k].filter(c => c !== code || k === 'spectateNext' || arg === 'spectateNext'); d.binds[arg] = [code]; S.changed('binds'); }
        this.render(); break;
      }
      case 'op': this.tab.opSel = arg; this.render(); app.showcase('operator', arg); break;
      case 'opset': d.prefs[OPERATORS[arg].team === 0 ? 'attacker' : 'defender'] = arg; S.save(); this.render(); break;
      case 'opload': this.tab.loadOp = arg; this.show('loadouts'); break;
      case 'lop': this.tab.loadOp = arg; this.tab.loadSlot = 0; this.render(); app.loadoutChanged(arg); break;
      case 'lslot': this.tab.loadSlot = +arg; this.render(); app.loadoutChanged(this.tab.loadOp); break;
      case 'lw': S.setWeapon(this.tab.loadOp, +arg, arg2); this.tab.loadSlot = +arg; this.render(); app.loadoutChanged(this.tab.loadOp); break;
      case 'la': { const lo = S.loadout(this.tab.loadOp); S.setAtt(this.tab.loadSlot === 0 ? lo.primary : lo.secondary, arg, arg2); this.render(); app.loadoutChanged(this.tab.loadOp); break; }
      case 'pickop': d.prefs[OPERATORS[arg].team === 0 ? 'attacker' : 'defender'] = arg; S.save(); this.render(); break;
      case 'pickw': { const role = app.game.local.team, op = d.prefs[role === 0 ? 'attacker' : 'defender']; S.setWeapon(op, +arg, arg2); this.render(); break; }
      case 'pickg': app.game.match.setSpawnGroup(app.game.local, +arg); this.render(); break;
      case 'pickready': app.pickReady(); break;
      case 'pause': if (arg === 'training') this.show('training'); else if (arg === 'loadout') { this.tab.loadOp = null; this.show('gloadout'); } else this.show('gsettings'); break;
      case 'tr': app.trainingAction(arg); break;
      case 'mp': app.mpAction(arg, arg2 !== undefined ? arg2 : null, this.mpCode); break;
      default: {
        // generic "group.key:value" setters
        const [grp, key] = act.split('.');
        if (grp === 'g') {
          if (key === 'preset') S.applyPreset(arg);
          else { d.graphics[key] = key === 'aa' ? arg : (arg === '1' && ['dynRes', 'bloom', 'post', 'bob'].includes(key) ? true : arg === '0' && ['dynRes', 'bloom', 'post', 'bob'].includes(key) ? false : num(arg)); if (!['fov', 'bob', 'targetFps'].includes(key)) d.graphics.preset = 'custom'; S.changed('graphics'); }
        } else if (grp === 'c') { d.controls[key] = arg === '1'; S.changed('controls'); }
        else if (grp === 'x') { d.crosshair[key] = ['style'].includes(key) ? arg : arg === '1'; S.changed('crosshair'); }
        else if (grp === 'match') { d.match[key] = key === 'map' ? mapId(arg) : +arg; S.save(); }
        else if (grp === 'quick') { d.quick[key] = key === 'respawn' ? arg === '1' : num(arg); if (key === 'operator') d.quick.weapon = OPERATORS[arg].primaries[0]; S.save(); }
        else if (grp === 'train') { d.training[key] = ['botDifficulty'].includes(key) ? arg : arg === '1'; S.save(); app.trainingChanged(); }
        this.render();
      }
    }
  }
}
