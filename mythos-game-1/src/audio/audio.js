// Fully procedural audio: every sound effect, the station ambience and the
// adaptive score are synthesized at runtime with the Web Audio API.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export class AudioEngine {
  constructor(settings) {
    this.settings = settings; this.ctx = null; this.ready = false; this.last = {}; this.loops = new Map();
    this.musicMode = 'none'; this.intensity = 0; this.step = 0; this.nextStep = 0; this.bar = 0; this.ambT = 4; this.listener = { x: 0, y: 0, z: 0 };
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.ratio.value = 5; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.sfx = c.createGain(); this.music = c.createGain(); this.amb = c.createGain();
    this.sfx.connect(this.master); this.music.connect(this.master); this.amb.connect(this.master);
    // generated impulse response: long metallic hall
    const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (1 + 0.5 * Math.sin(i * 0.013 * (ch + 1))); } }
    this.reverb = c.createConvolver(); this.reverb.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.34; this.reverb.connect(this.wet); this.wet.connect(this.master);
    this.sfx.connect(this.reverb);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // music bus with feedback delay
    this.delay = c.createDelay(1); this.delay.delayTime.value = 0.36; this.fb = c.createGain(); this.fb.gain.value = 0.36; this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.music);
    this.musicDry = c.createGain(); this.musicDry.connect(this.music); this.musicDry.connect(this.delay); this.musicDry.connect(this.reverb);
    this.combatBus = c.createGain(); this.combatBus.gain.value = 0; this.combatBus.connect(this.music);
    this.buildAmbience();
    this.ready = true; this.applyVolumes();
  }
  applyVolumes() {
    if (!this.ready) return; const s = this.settings.data;
    this.master.gain.value = s.volMaster; this.sfx.gain.value = s.volSfx; this.music.gain.value = s.volMusic * 0.8; this.amb.gain.value = s.volSfx * 0.75;
  }
  suspend(v) { if (this.ctx) v ? this.ctx.suspend() : this.ctx.resume(); }

  // ---- primitives -----------------------------------------------------------
  out(pos, vol) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol;
    if (pos) {
      const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 2.2; p.maxDistance = 60; p.rolloffFactor = 1.5;
      p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1.2; p.positionZ.value = pos.z; g.connect(p); p.connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }
  tone(dest, o) {
    const c = this.ctx, t = c.currentTime + (o.t || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + o.dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + o.dur); osc.connect(f); node = f; }
    node.connect(g); g.connect(dest); osc.start(t); osc.stop(t + o.dur + 0.05);
  }
  noise(dest, o) {
    const c = this.ctx, t = c.currentTime + (o.t || 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = o.rate || 1;
    f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f0, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur); f.Q.value = o.q ?? 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(dest); src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
  }

  // ---- sound effects ----------------------------------------------------------
  play(name, o = {}) {
    if (!this.ready || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime; if (this.last[name] && now - this.last[name] < (GAP[name] || 0.03)) return;
    if (o.pos) { const dx = o.pos.x - this.listener.x, dz = o.pos.z - this.listener.z; if (dx * dx + dz * dz > 55 * 55) return; }
    this.last[name] = now;
    const fn = SFX[name]; if (!fn) return;
    const d = this.out(o.pos, (o.vol ?? 1) * (TRIM[name] || 1)), p = (o.pitch ?? 1) * rnd(0.96, 1.04);
    fn(this, d, p, o);
  }
  // persistent positional hum (drones, machinery); returns a handle
  loop(key, pos, kind) {
    if (!this.ready) return null;
    let h = this.loops.get(key);
    if (!h) {
      const c = this.ctx, g = c.createGain(), p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 1.6; p.rolloffFactor = 1.8; p.maxDistance = 40;
      const nodes = [];
      const mk = (type, f, v) => { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(g); o.start(); nodes.push(o); return o; };
      if (kind === 'drone') { mk('sawtooth', 142, 0.05); mk('square', 71.5, 0.035); const l = mk('sine', 9, 0); const lg = c.createGain(); lg.gain.value = 0.04; l.connect(lg); lg.connect(g.gain); }
      else if (kind === 'enforcer') { mk('sawtooth', 48, 0.09); mk('square', 96.7, 0.02); }
      else if (kind === 'boss') { mk('sawtooth', 36, 0.2); mk('sawtooth', 54.3, 0.12); mk('square', 27.2, 0.1); }
      else if (kind === 'reactor') { mk('sawtooth', 60, 0.12); mk('sine', 120.5, 0.1); mk('sine', 30, 0.14); }
      else { mk('sawtooth', 100, 0.04); mk('sine', 50, 0.06); }
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'drone' ? 900 : 420;
      g.gain.value = 0; g.connect(f); f.connect(p); p.connect(this.sfx);
      g.gain.linearRampToValueAtTime(1, c.currentTime + 0.4);
      h = { g, p, nodes }; this.loops.set(key, h);
    }
    h.p.positionX.value = pos.x; h.p.positionY.value = pos.y ?? 1.2; h.p.positionZ.value = pos.z;
    return h;
  }
  stopLoop(key) {
    const h = this.loops.get(key); if (!h) return; this.loops.delete(key);
    const t = this.ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + 0.3);
    setTimeout(() => { for (const n of h.nodes) { try { n.stop(); } catch (e) { /* already stopped */ } } h.p.disconnect(); }, 400);
  }
  stopAllLoops() { for (const k of [...this.loops.keys()]) this.stopLoop(k); }

  setListener(cam, fwd, up) {
    if (!this.ready) return; const l = this.ctx.listener; this.listener = cam;
    if (l.positionX) { l.positionX.value = cam.x; l.positionY.value = cam.y; l.positionZ.value = cam.z; l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; }
    else { l.setPosition(cam.x, cam.y, cam.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
  }

  // ---- ambience ------------------------------------------------------------------
  buildAmbience() {
    const c = this.ctx; this.ambGain = c.createGain(); this.ambGain.gain.value = 0; this.ambGain.connect(this.amb); this.ambGain.connect(this.reverb);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.connect(this.ambGain); this.ambLp = lp;
    this.ambOsc = [55, 55.37, 82.6].map((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i < 2 ? 'sawtooth' : 'sine'; o.frequency.value = f; g.gain.value = i < 2 ? 0.16 : 0.1; o.connect(g); g.connect(lp); o.start(); return o; });
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.4; const ng = c.createGain(); ng.gain.value = 0.05;
    n.connect(bp); bp.connect(ng); ng.connect(this.ambGain); n.start(); this.ambAir = bp;
    this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(this.ambGain);
    for (const f of [100, 200.6, 50]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = f === 100 ? 0.05 : 0.02; o.connect(g); g.connect(this.hum); o.start(); }
  }
  setAmbience(on, power = 1, base = 55) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    this.ambGain.gain.linearRampToValueAtTime(on ? 0.55 : 0, t + 1.2); this.hum.gain.linearRampToValueAtTime(on ? power : 0, t + 2);
    this.ambOsc[0].frequency.linearRampToValueAtTime(base, t + 2); this.ambOsc[1].frequency.linearRampToValueAtTime(base * 1.007, t + 2); this.ambOsc[2].frequency.linearRampToValueAtTime(base * 1.5, t + 2);
    this.ambOn = on;
  }

  // ---- adaptive score ----------------------------------------------------------------
  setMusic(mode) { if (mode === this.musicMode) return; this.musicMode = mode; if (this.ready) this.nextStep = Math.max(this.nextStep, this.ctx.currentTime + 0.05); }
  setIntensity(v) { this.intensityTarget = v; }
  pad(freqs, dur, vol) {
    const c = this.ctx, t = this.nextStep;
    for (const f of freqs) for (const det of [-5, 6]) {
      const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(820, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(240, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(lp); lp.connect(g); g.connect(this.musicDry); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  pluck(f, vol, t, dest = this.musicDry, type = 'triangle', dur = 0.5) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  bass(f, vol, t, dur) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(120, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(this.combatBus); o.start(t); o.stop(t + dur + 0.05);
  }
  drum(kind, vol, t) {
    const c = this.ctx;
    if (kind === 'kick') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g); g.connect(this.combatBus); o.start(t); o.stop(t + 0.25); }
    else { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 7000 : 1800; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'hat' ? 0.04 : 0.14)); s.connect(f); f.connect(g); g.connect(this.combatBus); s.start(t, Math.random()); s.stop(t + 0.2); }
  }
  update(dt) {
    if (!this.ready || this.ctx.state !== 'running') return;
    const c = this.ctx, now = c.currentTime;
    this.intensity += ((this.intensityTarget || 0) - this.intensity) * Math.min(1, dt * (this.intensityTarget > this.intensity ? 2.5 : 0.5));
    this.combatBus.gain.setTargetAtTime(this.musicMode === 'none' || this.musicMode === 'menu' ? 0 : clamp(this.intensity, 0, 1) * 0.9, now, 0.2);
    // distant structural groans
    if (this.ambOn) {
      this.ambT -= dt;
      if (this.ambT <= 0) {
        this.ambT = rnd(7, 19); const g = c.createGain(); g.gain.value = rnd(0.2, 0.5); const pan = c.createStereoPanner(); pan.pan.value = rnd(-0.9, 0.9); g.connect(pan); pan.connect(this.amb); pan.connect(this.reverb);
        const k = Math.random();
        if (k < 0.45) { const f = rnd(48, 110); this.tone(g, { type: 'sawtooth', f0: f, f1: f * rnd(0.6, 1.5), dur: rnd(1.6, 3.2), vol: 0.22, a: 0.6, lp: 320 }); this.noise(g, { f0: f * 4, f1: f * 2.5, dur: 2, vol: 0.12, q: 9, a: 0.5 }); }
        else if (k < 0.8) { for (let i = 0; i < 3; i++) this.noise(g, { f0: rnd(900, 2600), dur: 0.5, vol: 0.2, q: 22, t: i * rnd(0.12, 0.4) }); }
        else this.tone(g, { type: 'sine', f0: rnd(500, 900), f1: rnd(200, 400), dur: 2.4, vol: 0.05, a: 0.8 });
      }
    }
    if (this.musicMode === 'none') return;
    const bpm = this.musicMode === 'boss' ? 138 : this.musicMode === 'menu' ? 72 : 122, sixteenth = 60 / bpm / 4;
    if (this.nextStep < now) this.nextStep = now + 0.05;
    while (this.nextStep < now + 0.2) {
      const s = this.step % 16, t = this.nextStep, A = 110;
      const prog = this.musicMode === 'boss' ? [[0, 3, 6], [1, 4, 8], [0, 3, 7], [-1, 3, 6]] : [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -1, 2]];
      const chord = prog[this.bar % 4], hz = (semi) => A * Math.pow(2, semi / 12);
      if (s === 0 && this.bar % 2 === 0) this.pad(chord.map((n) => hz(n)), sixteenth * 34, this.musicMode === 'menu' ? 0.035 : 0.022);
      if (this.musicMode === 'menu' || this.musicMode === 'explore') {
        if ((s % 4 === 0 && Math.random() < 0.55) || (this.musicMode === 'menu' && s % 2 === 0 && Math.random() < 0.3)) { const n = chord[Math.floor(Math.random() * 3)] + 12 * (1 + Math.floor(Math.random() * 2)); this.pluck(hz(n), this.musicMode === 'menu' ? 0.05 : 0.028, t, this.musicDry, 'sine', 1.2); }
      }
      if (this.musicMode !== 'menu') {
        const boss = this.musicMode === 'boss';
        if (s % 2 === 0 || (boss && s % 4 === 3)) this.bass(hz(chord[0] - 24) * (s === 14 ? 1.5 : 1), 0.3, t, sixteenth * 1.6);
        if (s % 4 === 0 || (boss && s === 10)) this.drum('kick', 0.7, t);
        if (s % 8 === 4) this.drum('snare', 0.22, t);
        if (s % 2 === 1) this.drum('hat', 0.07, t);
        if (boss && s % 8 === 6) this.pluck(hz(chord[2] + 12), 0.05, t, this.combatBus, 'square', 0.2);
      }
      this.step++; if (this.step % 16 === 0) this.bar++; this.nextStep += sixteenth;
    }
  }
}

const GAP = { step: 0.12, spark: 0.2, robotHit: 0.05, pickup: 0.06, laser: 0.04, uiHover: 0.04, crawlerStep: 0.07, heartbeat: 0.5, steam: 1 };

// Mix trims from offline loudness measurements: foley and UI sit well under
// gunfire, and the loudest transients are pulled back from clipping.
const TRIM = {
  pump: 3.2, railCharge: 1.9, railFire: 0.7, shotgun: 0.88, empty: 2.5, reloadOut: 2.5, reloadIn: 2.3, shell: 2.8, slide: 3, swap: 4, step: 3.4, jump: 4.5,
  shieldUp: 2.2, pickup: 1.6, pickupKey: 1.6, heal: 1.5, unlock: 2.4, deny: 1.8, uiHover: 1.8, uiClick: 1.7, terminal: 2.8, puzzleOk: 1.9, puzzleFail: 1.5, tick: 1.9,
  alarm: 1.9, alert: 2, search: 2.2, laser: 1.5, robotHit: 1.5, weakHit: 1.7, robotDie: 0.78, explosion: 0.68, melee: 1.5, crawlerStep: 4, voice: 2.4, objective: 1.9,
  valve: 2, bossRoar: 0.78, container: 1.4,
};

export const SFX = {
  pistol(a, d, p) { a.noise(d, { f0: 2400 * p, f1: 500, dur: 0.14, vol: 0.5, q: 0.8 }); a.tone(d, { type: 'square', f0: 620 * p, f1: 110, dur: 0.1, vol: 0.28 }); a.tone(d, { f0: 150, f1: 48, dur: 0.14, vol: 0.5 }); },
  shotgun(a, d, p) { a.noise(d, { type: 'lowpass', f0: 3800, f1: 260, dur: 0.38, vol: 0.9 }); a.tone(d, { f0: 120 * p, f1: 34, dur: 0.3, vol: 0.8 }); a.noise(d, { f0: 900, f1: 300, dur: 0.2, vol: 0.4, q: 2 }); },
  pump(a, d) { a.noise(d, { f0: 1500, dur: 0.06, vol: 0.3, q: 3 }); a.noise(d, { f0: 900, dur: 0.07, vol: 0.34, q: 3, t: 0.13 }); a.tone(d, { type: 'triangle', f0: 260, f1: 180, dur: 0.05, vol: 0.1, t: 0.13 }); },
  rifle(a, d, p) { a.noise(d, { f0: 2900 * p, f1: 800, dur: 0.09, vol: 0.5, q: 1 }); a.tone(d, { type: 'sawtooth', f0: 340 * p, f1: 90, dur: 0.07, vol: 0.26 }); a.tone(d, { f0: 130, f1: 55, dur: 0.09, vol: 0.4 }); },
  railCharge(a, d) { a.tone(d, { type: 'sawtooth', f0: 110, f1: 1900, dur: 0.72, vol: 0.14, a: 0.3, lp: 600, lp1: 5000 }); a.tone(d, { f0: 220, f1: 3800, dur: 0.72, vol: 0.08, a: 0.4 }); },
  railFire(a, d) { a.noise(d, { type: 'highpass', f0: 600, f1: 5000, dur: 0.5, vol: 0.5 }); a.tone(d, { type: 'sawtooth', f0: 2400, f1: 50, dur: 0.5, vol: 0.4 }); a.tone(d, { f0: 95, f1: 26, dur: 0.7, vol: 0.9 }); a.noise(d, { type: 'lowpass', f0: 900, f1: 100, dur: 0.6, vol: 0.6 }); },
  empty(a, d) { a.noise(d, { f0: 2600, dur: 0.03, vol: 0.25, q: 5 }); a.tone(d, { type: 'square', f0: 900, dur: 0.02, vol: 0.06 }); },
  reloadOut(a, d) { a.noise(d, { f0: 1100, f1: 500, dur: 0.09, vol: 0.3, q: 2 }); a.tone(d, { type: 'triangle', f0: 320, f1: 160, dur: 0.07, vol: 0.12 }); },
  reloadIn(a, d) { a.noise(d, { f0: 1700, dur: 0.05, vol: 0.34, q: 3 }); a.tone(d, { type: 'triangle', f0: 420, f1: 300, dur: 0.06, vol: 0.16, t: 0.02 }); a.noise(d, { f0: 800, dur: 0.05, vol: 0.2, q: 2, t: 0.05 }); },
  shell(a, d) { a.noise(d, { f0: 1900, dur: 0.045, vol: 0.28, q: 4 }); a.tone(d, { type: 'triangle', f0: 520, f1: 400, dur: 0.05, vol: 0.1 }); },
  slide(a, d) { a.noise(d, { f0: 2200, f1: 1200, dur: 0.06, vol: 0.3, q: 2 }); a.noise(d, { f0: 1400, dur: 0.05, vol: 0.3, q: 3, t: 0.09 }); },
  swap(a, d) { a.noise(d, { f0: 700, f1: 1600, dur: 0.12, vol: 0.14, q: 1 }); a.noise(d, { f0: 2000, dur: 0.03, vol: 0.2, q: 4, t: 0.12 }); },
  step(a, d, p) { a.noise(d, { type: 'lowpass', f0: 420 * p, f1: 120, dur: 0.09, vol: 0.34 }); a.tone(d, { type: 'triangle', f0: rnd(700, 1300), dur: 0.035, vol: 0.022 }); a.noise(d, { f0: 2400, dur: 0.02, vol: 0.05, q: 3 }); },
  jump(a, d) { a.noise(d, { type: 'lowpass', f0: 600, f1: 200, dur: 0.12, vol: 0.2 }); },
  land(a, d) { a.noise(d, { type: 'lowpass', f0: 700, f1: 80, dur: 0.2, vol: 0.55 }); a.tone(d, { f0: 90, f1: 40, dur: 0.16, vol: 0.4 }); a.tone(d, { type: 'triangle', f0: 800, dur: 0.05, vol: 0.03 }); },
  hurt(a, d) { a.tone(d, { f0: 180, f1: 60, dur: 0.2, vol: 0.6 }); a.noise(d, { type: 'lowpass', f0: 1400, f1: 200, dur: 0.18, vol: 0.5 }); },
  shieldHit(a, d) { a.tone(d, { type: 'sawtooth', f0: 1800, f1: 400, dur: 0.14, vol: 0.2 }); a.noise(d, { type: 'highpass', f0: 3000, dur: 0.1, vol: 0.25 }); },
  shieldBreak(a, d) { for (let i = 0; i < 5; i++) a.tone(d, { type: 'triangle', f0: 2800 - i * 420, f1: 300, dur: 0.22, vol: 0.14, t: i * 0.035 }); a.noise(d, { type: 'highpass', f0: 2000, f1: 6000, dur: 0.3, vol: 0.3 }); },
  shieldUp(a, d) { a.tone(d, { f0: 300, f1: 1200, dur: 0.5, vol: 0.1, a: 0.2 }); a.tone(d, { type: 'triangle', f0: 600, f1: 2400, dur: 0.5, vol: 0.05, a: 0.3 }); },
  pickup(a, d, p) { a.tone(d, { type: 'triangle', f0: 880 * p, dur: 0.07, vol: 0.2 }); a.tone(d, { type: 'triangle', f0: 1320 * p, dur: 0.1, vol: 0.2, t: 0.06 }); },
  pickupKey(a, d) { [660, 880, 1100, 1320].forEach((f, i) => a.tone(d, { type: 'triangle', f0: f, dur: 0.16, vol: 0.2, t: i * 0.07 })); },
  heal(a, d) { a.tone(d, { f0: 420, f1: 840, dur: 0.4, vol: 0.2, a: 0.1 }); a.tone(d, { f0: 630, f1: 1260, dur: 0.5, vol: 0.12, a: 0.2, t: 0.1 }); a.noise(d, { type: 'highpass', f0: 4000, dur: 0.3, vol: 0.06 }); },
  doorOpen(a, d) { a.noise(d, { type: 'highpass', f0: 1200, f1: 4200, dur: 0.38, vol: 0.2 }); a.tone(d, { type: 'sawtooth', f0: 70, f1: 150, dur: 0.4, vol: 0.14, lp: 500 }); a.noise(d, { type: 'lowpass', f0: 300, dur: 0.06, vol: 0.4, t: 0.36 }); },
  doorClose(a, d) { a.noise(d, { type: 'highpass', f0: 3800, f1: 1000, dur: 0.42, vol: 0.18 }); a.tone(d, { type: 'sawtooth', f0: 140, f1: 60, dur: 0.44, vol: 0.14, lp: 500 }); a.noise(d, { type: 'lowpass', f0: 240, dur: 0.1, vol: 0.6, t: 0.42 }); a.tone(d, { f0: 70, f1: 40, dur: 0.14, vol: 0.4, t: 0.42 }); },
  unlock(a, d) { [700, 1050, 1400].forEach((f, i) => a.tone(d, { type: 'square', f0: f, dur: 0.07, vol: 0.09, t: i * 0.08 })); a.noise(d, { f0: 500, dur: 0.1, vol: 0.4, q: 2, t: 0.26 }); },
  deny(a, d) { a.tone(d, { type: 'square', f0: 150, dur: 0.11, vol: 0.14 }); a.tone(d, { type: 'square', f0: 120, dur: 0.16, vol: 0.14, t: 0.14 }); },
  uiHover(a, d) { a.tone(d, { type: 'triangle', f0: 1500, dur: 0.03, vol: 0.04 }); },
  uiClick(a, d) { a.tone(d, { type: 'triangle', f0: 900, f1: 1400, dur: 0.06, vol: 0.12 }); a.noise(d, { f0: 3000, dur: 0.02, vol: 0.06, q: 2 }); },
  terminal(a, d) { for (let i = 0; i < 4; i++) a.tone(d, { type: 'square', f0: rnd(900, 2000), dur: 0.04, vol: 0.05, t: i * 0.05 }); },
  puzzleOk(a, d) { [523, 659, 784, 1047].forEach((f, i) => a.tone(d, { type: 'triangle', f0: f, dur: 0.3, vol: 0.16, t: i * 0.09 })); },
  puzzleFail(a, d) { a.tone(d, { type: 'sawtooth', f0: 220, f1: 110, dur: 0.4, vol: 0.2, lp: 900 }); },
  tick(a, d, p) { a.tone(d, { type: 'square', f0: 1200 * p, dur: 0.03, vol: 0.07 }); },
  container(a, d) { a.noise(d, { type: 'highpass', f0: 1500, f1: 4000, dur: 0.25, vol: 0.16 }); a.noise(d, { f0: 600, dur: 0.08, vol: 0.4, q: 2 }); a.tone(d, { type: 'triangle', f0: 240, f1: 330, dur: 0.2, vol: 0.12, t: 0.1 }); },
  insert(a, d) { a.noise(d, { f0: 900, dur: 0.09, vol: 0.5, q: 2 }); a.tone(d, { f0: 110, f1: 220, dur: 0.6, vol: 0.3, a: 0.2, t: 0.1 }); a.tone(d, { type: 'triangle', f0: 880, dur: 0.12, vol: 0.14, t: 0.5 }); },
  valve(a, d) { for (let i = 0; i < 7; i++) a.noise(d, { f0: rnd(1500, 2400), dur: 0.07, vol: 0.2, q: 9, t: i * 0.24 }); a.noise(d, { type: 'highpass', f0: 2500, dur: 1.7, vol: 0.07, a: 0.5 }); },
  pumpStart(a, d) { a.tone(d, { type: 'sawtooth', f0: 30, f1: 90, dur: 1.5, vol: 0.4, a: 0.5, lp: 400 }); a.noise(d, { type: 'lowpass', f0: 200, f1: 700, dur: 1.4, vol: 0.3, a: 0.4 }); },
  powerUp(a, d) { a.tone(d, { type: 'sawtooth', f0: 28, f1: 220, dur: 3.2, vol: 0.5, a: 1.4, lp: 200, lp1: 2400 }); a.tone(d, { f0: 55, f1: 440, dur: 3.2, vol: 0.3, a: 1.6 }); a.noise(d, { type: 'lowpass', f0: 100, f1: 3000, dur: 3, vol: 0.3, a: 1.5 }); [220, 277, 330, 440].forEach((f, i) => a.tone(d, { type: 'triangle', f0: f, dur: 1.6, vol: 0.12, a: 0.3, t: 2.6 + i * 0.06 })); },
  powerDown(a, d) { a.tone(d, { type: 'sawtooth', f0: 240, f1: 24, dur: 2.2, vol: 0.5, lp: 1800, lp1: 120 }); },
  alarm(a, d) { a.tone(d, { type: 'square', f0: 620, f1: 880, dur: 0.42, vol: 0.12, lp: 1800, a: 0.05 }); a.tone(d, { type: 'square', f0: 880, f1: 620, dur: 0.42, vol: 0.12, lp: 1800, a: 0.05, t: 0.45 }); },
  elevator(a, d) { a.tone(d, { type: 'sawtooth', f0: 40, f1: 110, dur: 4.2, vol: 0.5, a: 1, lp: 500 }); a.noise(d, { type: 'lowpass', f0: 160, f1: 900, dur: 4, vol: 0.4, a: 1 }); a.tone(d, { type: 'triangle', f0: 880, dur: 0.2, vol: 0.14, t: 0.02 }); },
  alert(a, d, p) { a.tone(d, { type: 'square', f0: 500 * p, f1: 1500 * p, dur: 0.14, vol: 0.15, lp: 3000 }); a.tone(d, { type: 'square', f0: 1500 * p, f1: 900 * p, dur: 0.12, vol: 0.15, lp: 3000, t: 0.15 }); },
  search(a, d, p) { a.tone(d, { type: 'square', f0: 700 * p, f1: 500 * p, dur: 0.2, vol: 0.09, lp: 2000 }); },
  laser(a, d, p) { a.tone(d, { type: 'sawtooth', f0: 1500 * p, f1: 260, dur: 0.16, vol: 0.22 }); a.noise(d, { type: 'highpass', f0: 2600, dur: 0.07, vol: 0.14 }); },
  heavyLaser(a, d, p) { a.tone(d, { type: 'sawtooth', f0: 700 * p, f1: 120, dur: 0.2, vol: 0.3 }); a.tone(d, { f0: 160, f1: 60, dur: 0.16, vol: 0.4 }); a.noise(d, { f0: 1800, f1: 600, dur: 0.1, vol: 0.2 }); },
  robotHit(a, d, p) { a.tone(d, { type: 'triangle', f0: rnd(380, 620) * p, f1: 200, dur: 0.07, vol: 0.2 }); a.noise(d, { f0: 3400, dur: 0.04, vol: 0.24, q: 3 }); },
  weakHit(a, d) { a.tone(d, { type: 'triangle', f0: 1700, f1: 900, dur: 0.09, vol: 0.2 }); a.noise(d, { f0: 5000, dur: 0.05, vol: 0.2, q: 2 }); },
  robotDie(a, d, p) { a.noise(d, { type: 'lowpass', f0: 2600, f1: 140, dur: 0.6, vol: 0.8 }); a.tone(d, { type: 'sawtooth', f0: 900 * p, f1: 40, dur: 0.6, vol: 0.2 }); a.tone(d, { f0: 100, f1: 30, dur: 0.4, vol: 0.7 }); },
  explosion(a, d) { a.noise(d, { type: 'lowpass', f0: 3200, f1: 60, dur: 1.2, vol: 1.2 }); a.tone(d, { f0: 110, f1: 22, dur: 0.9, vol: 1.1 }); a.noise(d, { f0: 700, f1: 200, dur: 0.5, vol: 0.5, q: 0.6 }); },
  melee(a, d) { a.noise(d, { f0: 3600, f1: 700, dur: 0.12, vol: 0.4, q: 1.4 }); a.tone(d, { type: 'sawtooth', f0: 320, f1: 90, dur: 0.1, vol: 0.2 }); },
  crawlerStep(a, d, p) { a.noise(d, { f0: 3200 * p, dur: 0.025, vol: 0.14, q: 6 }); },
  stomp(a, d) { a.noise(d, { type: 'lowpass', f0: 300, f1: 60, dur: 0.22, vol: 0.9 }); a.tone(d, { f0: 70, f1: 34, dur: 0.2, vol: 0.7 }); a.noise(d, { f0: 2000, dur: 0.04, vol: 0.1, q: 4 }); },
  spark(a, d) { for (let i = 0; i < 5; i++) a.noise(d, { type: 'highpass', f0: rnd(3000, 7000), dur: rnd(0.015, 0.05), vol: rnd(0.15, 0.45), t: i * rnd(0.02, 0.07) }); },
  steam(a, d) { a.noise(d, { type: 'highpass', f0: 3200, f1: 5200, dur: 2.2, vol: 0.14, a: 0.3 }); },
  bossRoar(a, d) { a.tone(d, { type: 'sawtooth', f0: 80, f1: 34, dur: 2.2, vol: 0.8, a: 0.3, lp: 900, lp1: 200 }); a.tone(d, { type: 'square', f0: 121, f1: 51, dur: 2.2, vol: 0.4, a: 0.3, lp: 700 }); a.noise(d, { f0: 300, f1: 90, dur: 2, vol: 0.5, q: 2, a: 0.4 }); },
  bossCharge(a, d) { a.tone(d, { type: 'sawtooth', f0: 60, f1: 900, dur: 1.3, vol: 0.3, a: 0.8, lp: 3000 }); a.noise(d, { type: 'highpass', f0: 800, f1: 6000, dur: 1.3, vol: 0.18, a: 0.9 }); },
  bossBeam(a, d) { a.tone(d, { type: 'sawtooth', f0: 220, f1: 180, dur: 1.4, vol: 0.4, lp: 2400 }); a.tone(d, { type: 'square', f0: 443, f1: 360, dur: 1.4, vol: 0.14 }); a.noise(d, { type: 'highpass', f0: 2000, dur: 1.4, vol: 0.2 }); },
  shock(a, d) { a.tone(d, { f0: 300, f1: 40, dur: 0.6, vol: 0.7 }); a.noise(d, { type: 'lowpass', f0: 2400, f1: 200, dur: 0.6, vol: 0.5 }); },
  heartbeat(a, d) { a.tone(d, { f0: 64, f1: 40, dur: 0.14, vol: 0.5 }); a.tone(d, { f0: 58, f1: 36, dur: 0.16, vol: 0.4, t: 0.2 }); },
  voice(a, d) { for (let i = 0; i < 7; i++) { const f = rnd(90, 170); a.tone(d, { type: 'sawtooth', f0: f, f1: f * rnd(0.8, 1.25), dur: rnd(0.07, 0.15), vol: 0.14, t: i * 0.11, lp: rnd(500, 1600), a: 0.02 }); } },
  objective(a, d) { [392, 523, 659].forEach((f, i) => a.tone(d, { type: 'triangle', f0: f, dur: 0.5, vol: 0.14, t: i * 0.12, a: 0.02 })); },
  launch(a, d) { a.noise(d, { type: 'lowpass', f0: 200, f1: 4200, dur: 3.4, vol: 1.0, a: 0.6 }); a.tone(d, { type: 'sawtooth', f0: 40, f1: 300, dur: 3.4, vol: 0.5, a: 0.8, lp: 2000 }); },
};
