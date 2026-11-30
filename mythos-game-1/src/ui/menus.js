// Screen controller: main menu, pause, settings, controls, inventory, map,
// death / victory, loading, and the terminal overlay host.

import { WEAPONS, WEAPON_ORDER, AMMO_LABEL, DECKS } from '../core/config.js';
import { SaveGame } from '../core/save.js';
import * as T from './terminals.js';

const $ = (s) => document.querySelector(s);
const SCREENS = ['menu', 'pause', 'settings', 'controls', 'mapscreen', 'inventory', 'terminal', 'death', 'victory'];

export class UI {
  constructor(game) {
    this.game = game; this.back = 'menu'; this.termCleanup = null; this.overlay = null;
    const click = (id, fn) => { const el = $(id); el.addEventListener('click', () => { game.audio.init(); game.audio.play('uiClick'); fn(); }); };
    document.addEventListener('mouseover', (e) => { if (e.target.tagName === 'BUTTON' && !e.target.disabled) game.audio.play('uiHover'); });
    click('#btn-new', () => { const v = $('#seed').value.trim(); let seed = Math.floor(Math.random() * 1e9); if (v) { seed = /^\d+$/.test(v) ? Number(v) : [...v].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7); } game.newGame(seed); });
    click('#btn-continue', () => game.continueGame());
    click('#btn-settings', () => this.openSettings('menu')); click('#btn-psettings', () => this.openSettings('pause'));
    click('#btn-controls', () => { this.back = 'menu'; this.show('controls'); }); click('#btn-pcontrols', () => { this.back = 'pause'; this.show('controls'); });
    click('#btn-sback', () => this.show(this.back)); click('#btn-cback', () => this.show(this.back));
    click('#btn-resume', () => game.resume()); click('#btn-save', () => { const ok = game.saveNow(); $('#pause-info').textContent = ok ? 'Game saved. You can continue from the main menu.' : 'Could not write to local storage.'; });
    click('#btn-quit', () => { game.saveNow(); game.quitToMenu(); });
    click('#btn-retry', () => game.retry()); click('#btn-dmenu', () => game.quitToMenu()); click('#btn-vmenu', () => game.quitToMenu());
    $('#seed').addEventListener('keydown', (e) => e.stopPropagation());
    this.bindSettings();
    addEventListener('keydown', (e) => {
      if ((e.code === 'Tab' && this.overlay === 'inventory') || (e.code === 'KeyM' && this.overlay === 'map')) { e.preventDefault(); game.closeOverlay(); return; }
      if (e.code !== 'Escape') return;
      if (this.overlay === 'terminal') this.closeTerminal(); else if (this.overlay === 'inventory' || this.overlay === 'map') game.closeOverlay();
      else if (this.current === 'settings' || this.current === 'controls') this.show(this.back);
      else if (this.current === 'pause') game.resume();
      else if (game.state === 'playing') game.pause();
    });
  }
  show(name) { this.current = name; for (const s of SCREENS) $('#' + s).classList.toggle('hidden', s !== name); if (name === 'menu') this.refreshMenu(); }
  hideAll() { this.current = null; for (const s of SCREENS) $('#' + s).classList.add('hidden'); }
  loading(msg, frac) { const l = $('#loading'); if (msg == null) { l.classList.add('hidden'); return; } l.classList.remove('hidden'); l.querySelector('.lmsg').textContent = msg; l.querySelector('.lbar i').style.width = Math.round(frac * 100) + '%'; }
  fade(v, color = '#000', fast = false) { const f = $('#fade'); f.style.background = color; f.style.transitionDuration = fast ? '0.12s' : '0.6s'; f.style.opacity = v; }
  // opening title card; resolves when finished or skipped
  intro(lines) {
    return new Promise((resolve) => {
      const el = $('#intro'), ps = [...el.querySelectorAll('p')]; let done = false; const timers = [];
      const finish = () => { if (done) return; done = true; timers.forEach(clearTimeout); removeEventListener('keydown', finish); removeEventListener('mousedown', finish); el.classList.add('hidden'); ps.forEach((p) => p.classList.remove('on')); resolve(); };
      el.classList.remove('hidden'); ps.forEach((p, i) => { p.textContent = lines[i] || ''; timers.push(setTimeout(() => { p.classList.add('on'); this.game.audio.play('tick', { vol: 0.5, pitch: 0.6 }); }, 400 + i * 1300)); });
      timers.push(setTimeout(finish, 5600)); addEventListener('keydown', finish); setTimeout(() => { if (!done) addEventListener('mousedown', finish); }, 300);
    });
  }
  letterbox(v) { $('#letterbox').classList.toggle('hidden', !v); }
  clickToLock(v) { $('#clicktolock').classList.toggle('hidden', !v); }
  refreshMenu() {
    const s = SaveGame.load(), b = $('#btn-continue');
    b.classList.toggle('hidden', !s);
    if (s) { const d = DECKS[s.deck] || DECKS[0], mins = Math.floor((s.player?.stats?.time || 0) / 60); b.querySelector('small').textContent = `${d.code} // ${d.name} // ${mins} MIN // SEED ${s.seed}`; }
  }

  // ---- settings ----------------------------------------------------------------
  bindSettings() {
    const S = this.game.settings, gfx = new Set(['scale', 'shadows', 'bloom', 'ao', 'aa', 'particles', 'adaptive']);
    this.syncSettings = () => {
      for (const el of document.querySelectorAll('#settings input')) { const k = el.id.slice(2); if (el.type === 'checkbox') el.checked = !!S.data[k]; else { el.value = S.data[k]; const o = el.parentElement.querySelector('output'); if (o) o.textContent = k === 'fov' ? S.data[k] : Number(S.data[k]).toFixed(2).replace(/\.?0+$/, ''); } }
      for (const seg of document.querySelectorAll('#settings .seg')) { const k = seg.id.slice(2); for (const b of seg.children) b.classList.toggle('on', String(S.data[k]) === b.dataset.v); }
    };
    for (const el of document.querySelectorAll('#settings input')) {
      const k = el.id.slice(2);
      el.addEventListener('input', () => { S.set(k, el.type === 'checkbox' ? el.checked : parseFloat(el.value), gfx.has(k)); this.syncSettings(); });
    }
    for (const seg of document.querySelectorAll('#settings .seg')) for (const b of seg.children) b.addEventListener('click', () => { const k = seg.id.slice(2); if (k === 'preset') S.applyPreset(b.dataset.v); else S.set(k, Number(b.dataset.v), true); this.syncSettings(); });
    this.syncSettings();
  }
  openSettings(back) { this.back = back; this.syncSettings(); this.show('settings'); }

  // ---- overlays ------------------------------------------------------------------
  openTerminal(build) {
    const g = this.game; if (!g.openOverlay('terminal')) return;
    const card = $('#term-card'); card.innerHTML = ''; card.style.removeProperty('--tcol'); this.overlay = 'terminal'; this.show('terminal'); g.audio.play('terminal');
    this.termCleanup = build(card, () => this.closeTerminal()) || null;
  }
  closeTerminal() { if (this.overlay !== 'terminal') return; if (this.termCleanup) this.termCleanup(); this.termCleanup = null; this.game.closeOverlay(); }
  openLog(title, body) { this.openTerminal((card, close) => T.logTerminal(card, this.game, close, title, body)); }
  openFabricator() { this.openTerminal((card, close) => T.fabricator(card, this.game, close)); }
  openKeypad(code, done) { this.openTerminal((card, close) => T.keypad(card, this.game, close, code, done)); }
  openCircuit(seed, done) { this.openTerminal((card, close) => T.circuit(card, this.game, close, seed, done)); }
  openHack(seed, done) { this.openTerminal((card, close) => T.hack(card, this.game, close, seed, done)); }
  openCalibrate(done) { this.openTerminal((card, close) => T.calibrate(card, this.game, close, done)); }

  openMap() { const g = this.game; if (!g.openOverlay('map')) return; this.overlay = 'map'; this.show('mapscreen'); $('#map-title').textContent = `${g.world.cfg.code} // ${g.world.cfg.name}`; g.hud.map.open = true; g.hud.map.drawBig(); }
  openInventory() {
    const g = this.game; if (!g.openOverlay('inventory')) return; this.overlay = 'inventory'; this.show('inventory');
    const p = g.player, inv = p.inv, st = p.stats, acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0, lv = (n) => '■'.repeat(n) + '□'.repeat(3 - n);
    const weapons = WEAPON_ORDER.map((k) => { const d = WEAPONS[k], own = inv.weapons[k]; return `<div class="wrow ${own ? '' : 'no'} ${k === p.weapons.current ? 'cur' : ''}"><span class="slot">${d.slot}</span><span class="wn">${own ? d.name : 'NOT FOUND'}</span><span class="wa">${own ? `${inv.mags[k]} / ${inv.ammo[d.ammo]}  ${AMMO_LABEL[d.ammo]}` : ''}</span></div>`; }).join('');
    const notes = Object.values(inv.notes).map((n) => `<div class="note">${n}</div>`).join('') || '<div class="hint">No notes recorded.</div>';
    $('#inv-card').innerHTML = `<h2>INVENTORY</h2><div class="invgrid"><section><h3>WEAPONS</h3>${weapons}<h3>NOTES</h3>${notes}</section><section><h3>SUPPLIES</h3>
      <div class="kv"><span>Medkits</span><b>${inv.medkits} / 4</b></div><div class="kv"><span>Scrap</span><b>${inv.scrap}</b></div><div class="kv"><span>Power cells</span><b>${inv.cells}</b></div>
      <div class="kv"><span>Keycards</span><b>${['red', 'blue'].filter((k) => inv.keys[k]).map((k) => k.toUpperCase()).join(', ') || 'NONE'}</b></div>
      <h3>UPGRADES</h3><div class="kv"><span>Weapon calibration</span><b>${lv(inv.upgrades.damage)}</b></div><div class="kv"><span>Armor plating</span><b>${lv(inv.upgrades.armor)}</b></div><div class="kv"><span>Shield capacitor</span><b>${lv(inv.upgrades.shield)}</b></div><div class="kv"><span>Servo boost</span><b>${lv(inv.upgrades.stamina)}</b></div>
      <h3>RUN</h3><div class="kv"><span>Seed</span><b>${g.run.seed}</b></div><div class="kv"><span>Time</span><b>${fmtTime(st.time)}</b></div><div class="kv"><span>Robots destroyed</span><b>${st.kills}</b></div><div class="kv"><span>Accuracy</span><b>${acc}%</b></div></section></div><div class="hint">TAB or ESC to close</div>`;
  }
  closeOverlayScreens() { this.overlay = null; this.game.hud.map.open = false; this.hideAll(); }

  stats(el, p) {
    const st = p.stats, acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0;
    $(el).innerHTML = [[fmtTime(st.time), 'TIME'], [st.kills, 'ROBOTS DESTROYED'], [acc + '%', 'ACCURACY'], [st.scrap, 'SCRAP SALVAGED'], [Math.round(st.damageTaken), 'DAMAGE TAKEN'], [this.game.run.seed, 'SEED']].map(([v, l]) => `<div>${v}<small>${l}</small></div>`).join('');
  }
  showDeath() { this.stats('#death-stats', this.game.player); this.show('death'); }
  showVictory() { this.stats('#victory-stats', this.game.player); this.show('victory'); }
}
export function fmtTime(s) { s = Math.floor(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
