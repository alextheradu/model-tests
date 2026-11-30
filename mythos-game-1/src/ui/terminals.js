// Terminal overlays: data logs, the fabricator shop, the armory keypad and the
// three objective minigames (power routing, security override, reactor ignition).

import { WEAPONS, AMMO_MAX, AMMO_LABEL } from '../core/config.js';
import { RNG } from '../core/rng.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content; };

// ---------------------------------------------------------------------------
export function logTerminal(card, game, close, title, body) {
  card.style.setProperty('--tcol', '#7fd8ff');
  card.append(h(`<h2>${title}</h2><div class="sub">MERIDIAN STATION ARCHIVE // RECOVERED ENTRY</div><div class="body"></div><div class="tfoot"><span>ESC TO CLOSE</span><button>CLOSE</button></div>`));
  const out = card.querySelector('.body'); let i = 0, alive = true;
  const tick = () => { if (!alive) return; i = Math.min(body.length, i + 3); out.textContent = body.slice(0, i) + (i < body.length ? '▌' : ''); if (i % 9 === 0) game.audio.play('tick', { vol: 0.25, pitch: 1.6 }); if (i < body.length) setTimeout(tick, 16); };
  tick(); card.querySelector('button').onclick = close; out.onclick = () => { i = body.length; out.textContent = body; };
  return () => { alive = false; };
}

// ---------------------------------------------------------------------------
export function fabricator(card, game, close) {
  card.style.setProperty('--tcol', '#3dffa0');
  const p = game.player, inv = p.inv;
  const ammo = [['cells', 18, 4], ['shells', 6, 5], ['rounds', 30, 6], ['slugs', 3, 9]];
  const ups = [['damage', 'WEAPON CALIBRATION', '+15% damage per level', [25, 40, 60]], ['armor', 'ARMOR PLATING', '-12% damage taken per level', [25, 40, 60]], ['shield', 'SHIELD CAPACITOR', '+25 max shield per level', [20, 35, 50]], ['stamina', 'SERVO BOOST', '+30 stamina per level', [15, 25, 40]]];
  const render = () => {
    card.innerHTML = '';
    card.append(h(`<h2>FABRICATOR</h2><div class="sub">MATTER STOCK ONLINE // SCRAP AVAILABLE: <b style="color:#3dffa0">${inv.scrap}</b></div><div class="shop"></div><div class="tfoot"><span>ESC TO CLOSE</span><button class="x">CLOSE</button></div>`));
    const shop = card.querySelector('.shop'), add = (name, sub, cost, ok, buy) => {
      const el = h(`<div class="it"><div class="n">${name}<small>${sub}</small></div><button ${ok && inv.scrap >= cost ? '' : 'disabled'}>${cost == null ? 'MAX' : cost + ' SCRAP'}</button></div>`).firstElementChild;
      el.querySelector('button').onclick = () => { if (inv.scrap < cost) return; inv.scrap -= cost; buy(); game.audio.play('insert', { vol: 0.6 }); render(); };
      shop.append(el);
    };
    shop.append(h('<h3>SUPPLIES</h3>'));
    for (const [type, n, cost] of ammo) {
      const owned = Object.keys(inv.weapons).some((w) => WEAPONS[w].ammo === type); if (!owned) continue;
      add(`${AMMO_LABEL[type]} ×${n}`, `carrying ${inv.ammo[type]} / ${AMMO_MAX[type]}`, cost, inv.ammo[type] < AMMO_MAX[type], () => p.addAmmo(type, n));
    }
    add('MEDKIT', `carrying ${inv.medkits} / 4`, 10, inv.medkits < 4, () => inv.medkits++);
    add('SHIELD RECHARGE', 'restores shield to full', 5, p.shield < p.maxShield + inv.upgrades.shield * 25, () => { p.shield = p.maxShield + inv.upgrades.shield * 25; });
    shop.append(h('<h3>SUIT &amp; WEAPON UPGRADES</h3>'));
    for (const [key, name, sub, costs] of ups) { const lv = inv.upgrades[key]; add(`${name}  ${'■'.repeat(lv)}${'□'.repeat(3 - lv)}`, sub, lv < 3 ? costs[lv] : null, lv < 3, () => { inv.upgrades[key]++; if (key === 'shield') p.shield += 25; game.audio.play('puzzleOk', { vol: 0.5 }); }); }
    card.querySelector('.x').onclick = close;
  };
  render();
}

// ---------------------------------------------------------------------------
export function keypad(card, game, close, code, onDone) {
  card.style.setProperty('--tcol', '#ffb030');
  const notes = Object.values(game.player.inv.notes).join('  //  ') || 'No code fragments recovered yet. Search the lab terminals.';
  card.append(h(`<h2>ARMORY KEYPAD</h2><div class="sub">4-DIGIT ACCESS CODE</div><div class="kdisp">____</div><div class="keypad"></div><div class="note">${notes}</div><div class="tfoot"><span>ESC TO CLOSE</span><button class="x">CLOSE</button></div>`));
  const disp = card.querySelector('.kdisp'), pad = card.querySelector('.keypad'); let entry = '', locked = false;
  const show = () => { disp.textContent = entry.padEnd(4, '_'); };
  const press = (k) => {
    if (locked) return;
    if (k === 'C') entry = ''; else if (k === '⏎') {
      if (entry === code) { locked = true; disp.classList.add('ok'); game.audio.play('puzzleOk'); setTimeout(() => { close(); onDone(); }, 600); }
      else { disp.classList.add('err'); game.audio.play('deny'); locked = true; setTimeout(() => { disp.classList.remove('err'); entry = ''; locked = false; show(); }, 600); }
    } else if (entry.length < 4) { entry += k; game.audio.play('tick'); }
    show();
  };
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⏎']) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => press(k); pad.append(b); }
  const key = (e) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Enter') press('⏎'); else if (e.key === 'Backspace') press('C'); };
  addEventListener('keydown', key); card.querySelector('.x').onclick = close;
  return () => removeEventListener('keydown', key);
}

// ---------------------------------------------------------------------------
// Power routing: rotate conduit tiles until the bus runs from source to sink.
export function circuit(card, game, close, seed, onDone) {
  card.style.setProperty('--tcol', '#ffb030');
  const N = 5, CS = 76, PAD = 46, rng = new RNG(seed ^ 0x51ed), opp = (d) => (d + 2) % 4, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const rot = (m, r) => { for (let i = 0; i < r; i++) m = ((m << 1) & 15) | (m >> 3); return m; };
  const sr = rng.int(0, N - 1), tr = rng.int(0, N - 1), mask = new Uint8Array(N * N);
  // self-avoiding random walk from the source cell to the sink cell
  const path = []; const seen = new Uint8Array(N * N);
  const walk = (x, y) => {
    seen[y * N + x] = 1; path.push([x, y]);
    if (x === N - 1 && y === tr && path.length >= 8) return true;
    for (const d of rng.shuffle([0, 1, 2, 3])) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seen[ny * N + nx]) continue; if (walk(nx, ny)) return true; }
    seen[y * N + x] = 0; path.pop(); return false;
  };
  if (!walk(0, sr)) { path.length = 0; for (let x = 0; x < N; x++) path.push([x, sr]); }
  const endRow = path[path.length - 1][1];
  path.forEach(([x, y], i) => {
    let m = 0; const link = (a, b) => { for (let d = 0; d < 4; d++) if (a[0] + DX[d] === b[0] && a[1] + DY[d] === b[1]) m |= 1 << d; };
    if (i === 0) m |= 8; else link(path[i], path[i - 1]);
    if (i === path.length - 1) m |= 2; else link(path[i], path[i + 1]);
    mask[y * N + x] = m;
  });
  for (let k = 0; k < N * N; k++) if (!mask[k]) mask[k] = rng.pick([5, 3, 3, 7, 5, 6, 11]);
  const r = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) r[k] = rng.int(0, 3);
  const cur = (k) => rot(mask[k], r[k]);
  const flow = () => {
    const lit = new Uint8Array(N * N), q = []; if (cur(sr * N) & 8) { lit[sr * N] = 1; q.push(sr * N); }
    let solved = false;
    for (let i = 0; i < q.length; i++) {
      const k = q[i], x = k % N, y = (k / N) | 0, m = cur(k);
      if (x === N - 1 && y === endRow && (m & 2)) solved = true;
      for (let d = 0; d < 4; d++) { if (!(m & (1 << d))) continue; const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const nk = ny * N + nx; if (lit[nk] || !(cur(nk) & (1 << opp(d)))) continue; lit[nk] = 1; q.push(nk); }
    }
    return { lit, solved };
  };
  if (flow().solved) r[sr * N] = (r[sr * N] + 1) % 4;
  card.append(h(`<h2>AUXILIARY POWER ROUTING</h2><div class="sub">ROTATE CONDUITS TO CONNECT THE GENERATOR BUS (LEFT) TO THE DECK GRID (RIGHT)</div><canvas width="${N * CS + PAD * 2}" height="${N * CS + 20}"></canvas><div class="tfoot"><span>CLICK A TILE TO ROTATE // ESC TO CLOSE</span><button class="x">CLOSE</button></div>`));
  const cv = card.querySelector('canvas'), c = cv.getContext('2d'); let done = false, t = 0, alive = true;
  const draw = () => {
    const { lit, solved } = flow(); c.clearRect(0, 0, cv.width, cv.height);
    const seg = (x0, y0, x1, y1, on) => { c.strokeStyle = on ? '#ffb030' : '#33464f'; c.lineWidth = 12; c.shadowColor = '#ffb030'; c.shadowBlur = on ? 14 + 6 * Math.sin(t * 6) : 0; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.shadowBlur = 0; };
    seg(6, 10 + sr * CS + CS / 2, PAD, 10 + sr * CS + CS / 2, true); seg(PAD + N * CS, 10 + endRow * CS + CS / 2, cv.width - 6, 10 + endRow * CS + CS / 2, solved);
    c.fillStyle = '#ffb030'; c.font = '700 10px sans-serif'; c.fillText('GEN', 6, 10 + sr * CS + CS / 2 - 12); c.fillStyle = solved ? '#3dffa0' : '#5a6b74'; c.fillText('GRID', cv.width - 34, 10 + endRow * CS + CS / 2 - 12);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, m = cur(k), px = PAD + x * CS, py = 10 + y * CS, cx = px + CS / 2, cy = py + CS / 2, on = !!lit[k];
      c.fillStyle = on ? 'rgba(255,176,48,0.08)' : 'rgba(255,255,255,0.03)'; c.fillRect(px + 2, py + 2, CS - 4, CS - 4); c.strokeStyle = 'rgba(160,215,240,0.18)'; c.lineWidth = 1; c.strokeRect(px + 2.5, py + 2.5, CS - 5, CS - 5);
      for (let d = 0; d < 4; d++) if (m & (1 << d)) seg(cx, cy, cx + DX[d] * CS / 2, cy + DY[d] * CS / 2, on);
      c.fillStyle = on ? '#ffd890' : '#4a5d66'; c.beginPath(); c.arc(cx, cy, 8, 0, 6.283); c.fill();
    }
    return solved;
  };
  const loop = () => { if (!alive) return; t += 0.016; draw(); requestAnimationFrame(loop); };
  loop();
  cv.onclick = (e) => {
    if (done) return; const b = cv.getBoundingClientRect(), sx = cv.width / b.width, x = Math.floor(((e.clientX - b.left) * sx - PAD) / CS), y = Math.floor(((e.clientY - b.top) * sx - 10) / CS);
    if (x < 0 || y < 0 || x >= N || y >= N) return; r[y * N + x] = (r[y * N + x] + 1) % 4; game.audio.play('tick', { pitch: 0.8 + Math.random() * 0.4 });
    if (flow().solved) { done = true; game.audio.play('puzzleOk'); setTimeout(() => { close(); onDone(); }, 900); }
  };
  card.querySelector('.x').onclick = close;
  // exposed for automated tests
  card._solve = () => { for (let k = 0; k < N * N; k++) r[k] = 0; done = true; close(); onDone(); };
  return () => { alive = false; };
}

// ---------------------------------------------------------------------------
// Security override: match the carrier wave on three encryption layers.
export function hack(card, game, close, seed, onDone) {
  card.style.setProperty('--tcol', '#ff5a4a');
  card.append(h(`<h2>SECURITY OVERRIDE</h2><div class="sub">MATCH THE CARRIER WAVE TO BREAK EACH ENCRYPTION LAYER  <b class="layer"></b></div><canvas width="640" height="220"></canvas>
    <div class="sliders"><span>AMPLITUDE</span><input type="range" min="0.2" max="1" step="0.01" value="0.5"><span>FREQUENCY</span><input type="range" min="1" max="6" step="0.02" value="2"><span>PHASE</span><input type="range" min="0" max="6.283" step="0.02" value="0"></div>
    <div class="lockbar"><i></i></div><div class="tfoot"><span>HOLD THE MATCH UNTIL THE LOCK BAR FILLS // ESC TO CLOSE</span><button class="x">CLOSE</button></div>`));
  const cv = card.querySelector('canvas'), c = cv.getContext('2d'), sl = [...card.querySelectorAll('input')], bar = card.querySelector('.lockbar i'), layerEl = card.querySelector('.layer');
  let layer = 0, lock = 0, t = 0, alive = true, target = null, last = performance.now();
  const next = () => { target = { a: 0.35 + Math.random() * 0.6, f: 1.2 + Math.random() * 4.4, p: Math.random() * 6.283 }; lock = 0; layerEl.textContent = `LAYER ${layer + 1} / 3`; };
  next();
  const loop = (now) => {
    if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const a = +sl[0].value, f = +sl[1].value, p = +sl[2].value, wob = layer === 2 ? Math.sin(t * 1.3) * 0.35 : 0;
    c.fillStyle = '#03080b'; c.fillRect(0, 0, 640, 220); c.strokeStyle = 'rgba(160,215,240,0.1)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= 640; x += 40) { c.moveTo(x, 0); c.lineTo(x, 220); } for (let y = 20; y < 220; y += 45) { c.moveTo(0, y); c.lineTo(640, y); } c.stroke();
    let err = 0; const wave = (A, F, P, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let x = 0; x <= 640; x += 4) { const y = 110 - A * 92 * Math.sin((x / 640) * 6.283 * F + P + t * 2); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); };
    for (let x = 0; x <= 640; x += 16) { const u = (x / 640) * 6.283; err += Math.pow(target.a * Math.sin(u * target.f + target.p + wob) - a * Math.sin(u * f + p), 2); }
    err = Math.sqrt(err / 41);
    c.shadowBlur = 10; c.shadowColor = '#ff5a4a'; wave(target.a, target.f, target.p + wob, 'rgba(255,90,74,0.9)', 3); c.shadowColor = '#39d5ff'; wave(a, f, p, err < 0.16 ? '#3dffa0' : '#39d5ff', 2); c.shadowBlur = 0;
    c.fillStyle = '#8fa6b3'; c.font = '11px monospace'; c.fillText(`SIGNAL DELTA ${(err * 100).toFixed(0).padStart(3, '0')}`, 12, 18);
    if (err < 0.16) { lock += dt / 1.1; if (Math.random() < 0.3) game.audio.play('tick', { vol: 0.3, pitch: 1 + lock }); } else lock = Math.max(0, lock - dt * 1.5);
    bar.style.width = Math.min(100, lock * 100) + '%';
    if (lock >= 1) { layer++; game.audio.play('unlock'); if (layer >= 3) { alive = false; game.audio.play('puzzleOk'); setTimeout(() => { close(); onDone(); }, 500); return; } next(); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  card.querySelector('.x').onclick = close;
  card._solve = () => { alive = false; close(); onDone(); };
  return () => { alive = false; };
}

// ---------------------------------------------------------------------------
// Reactor ignition: lock three control rings by stopping the sweep inside the
// stable band. Each ring is faster with a narrower band.
export function calibrate(card, game, close, onDone) {
  card.style.setProperty('--tcol', '#ff9a3c');
  card.append(h(`<h2>REACTOR IGNITION SEQUENCE</h2><div class="sub">PRESS <b>SPACE</b> OR CLICK WHEN THE SWEEP IS INSIDE THE STABLE BAND</div><canvas width="420" height="420"></canvas><div class="tfoot"><span class="st">CONTAINMENT RING 1 / 3</span><button class="x">ABORT</button></div>`));
  const cv = card.querySelector('canvas'), c = cv.getContext('2d'), st = card.querySelector('.st');
  const rings = [{ r: 170, w: 1.0, speed: 1.9 }, { r: 125, w: 0.72, speed: -2.7 }, { r: 80, w: 0.5, speed: 3.6 }].map((o) => ({ ...o, a0: Math.random() * 6.283, locked: false }));
  let i = 0, ang = 0, alive = true, last = performance.now(), flash = 0, done = false;
  const inside = (R) => { let d = (ang - R.a0) % 6.283; if (d < 0) d += 6.283; return d < R.w; };
  const fire = () => {
    if (done) return; const R = rings[i];
    if (inside(R)) { R.locked = true; game.audio.play('unlock'); i++; ang = Math.random() * 6.283; if (i >= 3) { done = true; game.audio.play('puzzleOk'); setTimeout(() => { alive = false; close(); onDone(); }, 900); } else st.textContent = `CONTAINMENT RING ${i + 1} / 3`; }
    else { flash = 1; game.audio.play('puzzleFail'); R.a0 = Math.random() * 6.283; game.director.onPuzzleFail(); }
  };
  const loop = (now) => {
    if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; flash = Math.max(0, flash - dt * 3);
    if (!done) ang = (ang + rings[Math.min(2, i)].speed * dt + 6.283) % 6.283;
    c.fillStyle = flash > 0 ? `rgba(120,10,0,${flash * 0.6})` : '#03080b'; c.fillRect(0, 0, 420, 420); if (flash > 0) { c.fillStyle = '#03080b'; c.globalAlpha = 1 - flash * 0.6; c.fillRect(0, 0, 420, 420); c.globalAlpha = 1; }
    rings.forEach((R, n) => {
      c.lineWidth = 16; c.strokeStyle = R.locked ? 'rgba(61,255,160,0.5)' : 'rgba(255,255,255,0.08)'; c.beginPath(); c.arc(210, 210, R.r, 0, 6.283); c.stroke();
      if (!R.locked) { c.strokeStyle = n === i ? '#ff9a3c' : 'rgba(255,154,60,0.25)'; c.shadowColor = '#ff9a3c'; c.shadowBlur = n === i ? 14 : 0; c.beginPath(); c.arc(210, 210, R.r, R.a0, R.a0 + R.w); c.stroke(); c.shadowBlur = 0; }
      if (n === i && !done) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(210 + Math.cos(ang) * (R.r - 14), 210 + Math.sin(ang) * (R.r - 14)); c.lineTo(210 + Math.cos(ang) * (R.r + 14), 210 + Math.sin(ang) * (R.r + 14)); c.stroke(); }
    });
    const lockedN = rings.filter((R) => R.locked).length; const g = c.createRadialGradient(210, 210, 0, 210, 210, 46); g.addColorStop(0, `rgba(255,${150 + lockedN * 30},${60 + lockedN * 50},${0.3 + lockedN * 0.23})`); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(210, 210, 46 + Math.sin(now * 0.006) * 3, 0, 6.283); c.fill();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const key = (e) => { if (e.code === 'Space') { e.preventDefault(); fire(); } };
  addEventListener('keydown', key); cv.onclick = fire; card.querySelector('.x').onclick = close;
  card._solve = () => { done = true; alive = false; close(); onDone(); };
  return () => { alive = false; removeEventListener('keydown', key); };
}
