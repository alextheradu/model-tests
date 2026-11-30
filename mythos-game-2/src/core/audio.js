// Procedural spatial audio engine. Every sound in the game is synthesised at
// runtime: one-shots are rendered lazily to AudioBuffers from sample-level
// recipes (src/core/audio/sounds.js), music and ambience beds are rendered once
// through an OfflineAudioContext (src/core/audio/tracks.js).
//
// Signal flow:
//   voice (source -> lowpass -> gain -> [panner]) -> sfxBus -> deaf filter -> sfx volume -> master
//   voice gain -> send -> room / open-air convolvers (crossfaded by setEnvironment) -> sfxBus
//   ambience -> sfxBus,  music -> music volume -> master,  ui -> ui volume -> master
//   master -> limiter -> destination
import { Dsp, mulberry } from './audio/dsp.js';
import { SHOT, recipeFor, variations, allNames, renderSound } from './audio/sounds.js';
import { renderTrack, trackNames } from './audio/tracks.js';

const MAX_POS = 20, MAX_FLAT = 12, HRTF_VOICES = 10; // 32 voices total
const MUSIC_SR = 32000; // music beds are dark; rendering them at 32 kHz is ~30% cheaper

// Per-sound mix defaults. vol: base gain, ref/roll: panner refDistance / rolloff,
// send: reverb send, prio: steal priority, max: cull distance (m).
const HANDLING = { vol: 0.55, ref: 1.2, roll: 1.8, send: 0.08, prio: 1, max: 22 };
const BODY = { vol: 0.6, ref: 1.5, roll: 1.6, send: 0.1, prio: 1, max: 28 };
const DESTR = { vol: 0.95, ref: 3.5, roll: 1.1, send: 0.3, prio: 2, max: 90 };
const BLAST = { vol: 1.0, ref: 9, roll: 0.8, send: 0.55, prio: 3, max: 200 };
const GADGET = { vol: 0.6, ref: 1.8, roll: 1.5, send: 0.12, prio: 1, max: 32 };
const FEEDBACK = { vol: 0.6, ref: 1.5, roll: 1.5, send: 0, prio: 3, max: 40 };
const META = {
  reload_magout: HANDLING, reload_magin: HANDLING, reload_bolt: HANDLING, reload_shell: HANDLING, pump: { ...HANDLING, vol: 0.65 }, dry: { ...HANDLING, vol: 0.5 }, switch: HANDLING, casing: { ...HANDLING, vol: 0.4, max: 14 }, zoom: { ...HANDLING, vol: 0.3 },
  melee_swing: BODY, melee_hit: { ...BODY, vol: 0.8, ref: 2 }, throw: BODY, vault: BODY, land: { ...BODY, vol: 0.75, ref: 2 }, jump: { ...BODY, vol: 0.45 },
  glass_break: { ...DESTR, ref: 4 }, drywall_break: DESTR, wood_break: DESTR, barricade_break: { ...DESTR, ref: 4.5 }, door_break: { ...DESTR, ref: 4.5 },
  barricade_build: { ...DESTR, vol: 0.7, ref: 2.6, roll: 1.2 }, reinforce: { ...DESTR, vol: 0.75, ref: 3, roll: 1.1 }, door_open: { ...BODY, vol: 0.55 }, door_close: { ...BODY, vol: 0.7, ref: 2 },
  explosion: BLAST, flash: { ...BLAST, ref: 7 }, grenade_bounce: { ...GADGET, vol: 0.7, ref: 2.2 }, pin_pull: { ...GADGET, vol: 0.45 },
  drone_deploy: GADGET, drone_jump: GADGET, gadget_break: { ...GADGET, vol: 0.8, ref: 2.5 }, scan: { ...GADGET, vol: 0.7, ref: 3 }, jam: GADGET, place_charge: GADGET, thermal_ignite: { ...GADGET, vol: 0.8, ref: 3 }, beep: { ...GADGET, vol: 0.5 }, cam_switch: { ...GADGET, vol: 0.5 }, mark: { ...GADGET, vol: 0.5 }, panel: { ...GADGET, vol: 0.5 }, plant_tick: { ...GADGET, vol: 0.6, ref: 2.5 }, defuse_tick: { ...GADGET, vol: 0.6, ref: 2.5 },
  hitmarker: FEEDBACK, headshot: { ...FEEDBACK, vol: 0.7 }, kill: FEEDBACK, hurt: { ...FEEDBACK, vol: 0.75 }, death: { ...FEEDBACK, vol: 0.8 }, heartbeat: { ...FEEDBACK, vol: 0.7 },
};
const STEP_META = { vol: 0.5, ref: 1.5, roll: 1.6, send: 0.06, prio: 0, max: 19 };
const IMPACT_META = { vol: 0.6, ref: 1.6, roll: 1.4, send: 0.1, prio: 0, max: 45 };
const LOOP_META = { drone: { vol: 0.35, ref: 1.4, roll: 1.6 }, thermal: { vol: 0.7, ref: 2.5, roll: 1.2 }, jammer: { vol: 0.3, ref: 1.2, roll: 1.8 }, alarm: { vol: 0.5, ref: 3, roll: 1.1 }, scanner_hum: { vol: 0.3, ref: 1.2, roll: 1.8 } };

const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const occCut = (occ) => 20000 * Math.pow(0.025, clamp01(occ)); // 20 kHz -> 500 Hz

export class AudioEngine {
  constructor() {
    this.ctx = null; this.ok = false; this._initP = null;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.9, ui: 0.7 };
    this.lx = 0; this.ly = 0; this.lz = 0;
    this.indoor = 0; this.deaf = 0;
    this.buffers = new Map();        // name -> AudioBuffer[] (variations)
    this._lastVar = new Map();
    this._warned = new Set();
    this.pos = []; this.flat = [];   // voice chains
    this.loops = new Set();
    this._tracks = new Map();        // name -> Promise<AudioBuffer|null>
    this._music = null; this._musicName = null; this._amb = []; this._ambName = null;
    this._rng = mulberry(1234567);
        this.initMs = 0; this.stolen = 0; this.dropped = 0;
  }

  // ------------------------------------------------------------------ setup
  async init(opts = {}) {
    if (this.ok) { this._tryResume(); return true; }
    if (this._initP) return this._initP;
    this._initP = this._init(opts).catch((e) => { console.warn('[audio] init failed', e); this.ok = false; return false; });
    return this._initP;
  }

  async _init(opts) {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
    let ctx = opts.ctx || null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (!AC) return false;
      ctx = new AC({ latencyHint: 'interactive' });
    }
    this.ctx = ctx; this.sr = ctx.sampleRate;
    const g = (v, dest) => { const n = ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; };
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -9; this.limiter.knee.value = 6; this.limiter.ratio.value = 8; this.limiter.attack.value = 0.002; this.limiter.release.value = 0.16;
    this.limiter.connect(ctx.destination);
    this.master = g(this.vol.master, this.limiter);
    this.musicBus = g(this.vol.music, this.master);
    this.uiBus = g(this.vol.ui, this.master);
    this.sfxVol = g(this.vol.sfx, this.master);
    this.deafLP = ctx.createBiquadFilter(); this.deafLP.type = 'lowpass'; this.deafLP.frequency.value = 20000; this.deafLP.Q.value = 0.5; this.deafLP.connect(this.sfxVol);
    this.sfxBus = g(1, this.deafLP);
    this.ambBus = g(0.6, this.sfxBus);
    // reverbs
    this.reverbIn = g(1);
    this.roomConv = ctx.createConvolver(); this.roomConv.buffer = this._impulse('room'); this.roomGain = g(0, this.sfxBus); this.roomConv.connect(this.roomGain);
    this.airConv = ctx.createConvolver(); this.airConv.buffer = this._impulse('air'); this.airGain = g(1, this.sfxBus); this.airConv.connect(this.airGain);
    this.reverbIn.connect(this.roomConv); this.reverbIn.connect(this.airConv);
    // flashbang ring (silent until setDeaf)
    this.ringGain = g(0, this.master); this._ring = null;
    this.ok = true;
    this.setEnvironment({ indoor: this.indoor });
    this._tryResume();
    this.initMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    if (!opts.noPrewarm) { this._prewarm(); this._track('music_menu'); }
    return true;
  }

  // Browsers keep the context suspended until a user gesture; never block on it.
  _tryResume() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'suspended' || !ctx.resume) return;
    const p = ctx.resume(); if (p && p.catch) p.catch(() => { });
    if (this._gesture || typeof window === 'undefined') return;
    const h = () => { if (ctx.state === 'suspended') { const q = ctx.resume(); if (q && q.catch) q.catch(() => { }); } else { window.removeEventListener('pointerdown', h, true); window.removeEventListener('keydown', h, true); this._gesture = null; } };
    this._gesture = h; window.addEventListener('pointerdown', h, true); window.addEventListener('keydown', h, true);
  }

  // Generated impulse responses: tight interior vs. open-air slap-back.
  _impulse(kind) {
    const sr = this.sr, room = kind === 'room', sec = room ? 0.75 : 2.3, n = Math.ceil(sec * sr), r = mulberry(room ? 91 : 173);
    const b = this.ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      if (room) {
        for (let i = 0; i < n; i++) { const t = i / sr; lp += ((r() * 2 - 1) - lp) * Math.min(1, 0.25 + Math.exp(-t / 0.12)); d[i] = lp * Math.exp(-t / 0.13) * Math.min(1, t / 0.002) * 0.9; }
        for (const [at, a] of [[0.011, 0.5], [0.019, -0.4], [0.031, 0.35], [0.047, -0.25]]) { const k = Math.floor((at + c * 0.003) * sr); for (let i = 0; i < 40; i++) d[k + i] += a * (1 - i / 40) * (r() * 2 - 1); }
      } else {
        for (let i = 0; i < n; i++) { const t = i / sr; lp += ((r() * 2 - 1) - lp) * Math.min(1, 0.04 + 0.5 * Math.exp(-t / 0.25)); d[i] = lp * Math.exp(-t / 0.55) * Math.min(1, t / 0.06) * 0.55; }
        for (const [at, a] of [[0.085, 0.5], [0.165, 0.38], [0.255, 0.28], [0.41, 0.2], [0.63, 0.12]]) {
          const k = Math.floor((at * (1 + c * 0.07)) * sr), len = Math.floor(0.012 * sr); let l2 = 0;
          for (let i = 0; i < len && k + i < n; i++) { l2 += ((r() * 2 - 1) - l2) * 0.25; d[k + i] += a * l2 * 2.5 * Math.sin(Math.PI * i / len); }
        }
      }
    }
    return b;
  }

  // Pre-render every one-shot in a Web Worker so first use never hitches the
  // frame. If workers are unavailable, fall back to short main-thread slices.
  _prewarm() {
    const pri = (n) => n.startsWith('ui_') ? 0 : n.startsWith('shot') ? 1 : n.startsWith('step_') || n.startsWith('imp_') ? 2 : n.startsWith('st_') ? 4 : 3;
    const names = allNames().filter(n => !n.startsWith('loop_')).sort((a, b) => pri(a) - pri(b));
    this.prewarmed = false;
    try {
      const w = this._worker = new Worker(new URL('./audio/worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => {
        const m = e.data;
        if (m.done) { this.prewarmed = true; w.terminate(); this._worker = null; return; }
        if (!this.ok || this.buffers.has(m.name) || !m.arrs.length) return;
        this.buffers.set(m.name, m.arrs.map((x) => { const b = this.ctx.createBuffer(1, x.length, this.sr); b.copyToChannel(x, 0); return b; }));
      };
      w.onerror = () => { try { w.terminate(); } catch (e) { /* ignore */ } this._worker = null; this._prewarmSlices(names); };
      w.postMessage({ sr: this.sr, names });
    } catch (e) { this._prewarmSlices(names); }
  }

  _prewarmSlices(names) {
    let i = 0;
    const slice = () => {
      if (!this.ok) return;
      const t = performance.now();
      while (i < names.length && performance.now() - t < 4) { this._buffer(names[i++]); }
      if (i < names.length) setTimeout(slice, 40); else this.prewarmed = true;
    };
    if (typeof setTimeout !== 'undefined') setTimeout(slice, 60);
  }

  // Raw synthesis (also used by the test harness). Returns Float32Array or null.
  renderRaw(name, variation = 0) { return renderSound(name, variation, this.sr || 44100); }

  _buffer(name) {
    let list = this.buffers.get(name);
    if (!list) {
      if (!recipeFor(name)) { if (!this._warned.has(name)) { this._warned.add(name); console.warn('[audio] unknown sound: ' + name); } this.buffers.set(name, []); return null; }
      list = [];
      const n = variations(name);
      for (let v = 0; v < n; v++) { const x = this.renderRaw(name, v); const b = this.ctx.createBuffer(1, x.length, this.sr); b.copyToChannel(x, 0); list.push(b); }
      this.buffers.set(name, list);
    }
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    let k = Math.floor(this._rng() * list.length); if (k === this._lastVar.get(name)) k = (k + 1) % list.length;
    this._lastVar.set(name, k);
    return list[k];
  }

  // ------------------------------------------------------------------ mixer state
  setVolumes(v = {}) {
    for (const k of ['master', 'music', 'sfx', 'ui']) if (typeof v[k] === 'number' && v[k] === v[k]) this.vol[k] = clamp01(v[k]);
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.03); this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.03);
    this.sfxVol.gain.setTargetAtTime(this.vol.sfx * (1 - 0.45 * this.deaf), t, 0.03); this.uiBus.gain.setTargetAtTime(this.vol.ui, t, 0.03);
  }

  setListener(x, y, z, fx, fy, fz, ux = 0, uy = 1, uz = 0) {
    this.lx = x; this.ly = y; this.lz = z;
    if (!this.ok) return;
    const L = this.ctx.listener;
    if (L.positionX) { // plain value writes: called every frame, so avoid growing automation timelines
      L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z;
      L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
      L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz;
    } else if (L.setPosition) { L.setPosition(x, y, z); L.setOrientation(fx, fy, fz, ux, uy, uz); }
  }

  setEnvironment(o = {}) {
    if (typeof o.indoor === 'number') this.indoor = clamp01(o.indoor);
    if (!this.ok) return;
    if (this._envApplied !== undefined && Math.abs(this._envApplied - this.indoor) < 0.01) return; // per-frame calls are cheap
    this._envApplied = this.indoor;
    const t = this.ctx.currentTime, k = this.indoor;
    this.roomGain.gain.setTargetAtTime(0.9 * k, t, 0.2); this.airGain.gain.setTargetAtTime(0.8 * (1 - k), t, 0.2);
    this._applyAmbMix();
  }

  setDeaf(amount) {
    this.deaf = clamp01(amount || 0);
    if (!this.ok) return;
    if (this._deafApplied !== undefined && Math.abs(this._deafApplied - this.deaf) < 0.004 && this.deaf > 0.001) return;
    this._deafApplied = this.deaf;
    const ctx = this.ctx, t = ctx.currentTime, a = this.deaf;
    this.deafLP.frequency.setTargetAtTime(20000 * Math.pow(0.02, a), t, 0.05);
    this.sfxVol.gain.setTargetAtTime(this.vol.sfx * (1 - 0.45 * a), t, 0.05);
    if (a > 0.01 && !this._ring) {
      this._ring = [];
      for (const [f, g] of [[3150, 1], [3162, 0.7], [6310, 0.25]]) { const o = ctx.createOscillator(); o.frequency.value = f; const gn = ctx.createGain(); gn.gain.value = g; o.connect(gn); gn.connect(this.ringGain); o.start(); this._ring.push(o, gn); }
    }
    this.ringGain.gain.setTargetAtTime(Math.pow(a, 1.4) * 0.09 * this.vol.sfx, t, 0.06);
    if (a <= 0.001 && this._ring) {
      const nodes = this._ring; this._ring = null;
      setTimeout(() => { for (const n of nodes) { try { if (n.stop) n.stop(); n.disconnect(); } catch (e) { /* ignore */ } } }, 600);
    }
  }

  // ------------------------------------------------------------------ voices
  _makeChain(positional, hrtf) {
    const ctx = this.ctx;
    const c = { filter: ctx.createBiquadFilter(), gain: ctx.createGain(), send: ctx.createGain(), panner: null, src: null, busy: false, t0: 0, end: 0, prio: 0, hrtf };
    c.filter.type = 'lowpass'; c.filter.Q.value = 0.5;
    c.filter.connect(c.gain); c.gain.connect(c.send); c.send.connect(this.reverbIn);
    if (positional) {
      const p = c.panner = ctx.createPanner();
      p.panningModel = hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.maxDistance = 10000;
      c.gain.connect(p); p.connect(this.sfxBus);
    } else c.gain.connect(this.sfxBus);
    return c;
  }

  _alloc(positional, prio) {
    const pool = positional ? this.pos : this.flat, max = positional ? MAX_POS : MAX_FLAT, now = this.ctx.currentTime;
    let free = null;
    for (let i = 0; i < pool.length; i++) { const c = pool[i]; if (c.busy && c.end <= now) this._release(c); if (!c.busy) { free = c; break; } }
    if (!free && pool.length < max) { free = this._makeChain(positional, positional && pool.length < HRTF_VOICES); pool.push(free); }
    if (!free) {
      // steal: lowest priority, then oldest
      let v = null;
      for (let i = 0; i < pool.length; i++) { const c = pool[i]; if (!v || c.prio < v.prio || (c.prio === v.prio && c.t0 < v.t0)) v = c; }
      if (!v || v.prio > prio) { this.dropped++; return null; }
      this._release(v); this.stolen++; free = v;
    }
    return free;
  }

  _release(c) {
    const s = c.src; c.src = null; c.busy = false;
    if (s) { s.onended = null; try { s.stop(); } catch (e) { /* not started */ } try { s.disconnect(); } catch (e) { /* ignore */ } }
  }

  _setPannerPos(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }

  _dist(o) { const dx = o.x - this.lx, dy = (o.y ?? this.ly) - this.ly, dz = o.z - this.lz; return Math.sqrt(dx * dx + dy * dy + dz * dz); }

  // Core one-shot. meta = mix defaults; o = caller options (+ internal: when, cutMul, flat, bus).
  _play(name, meta, o) {
    if (!this.ok) return;
    const positional = o.x !== undefined && o.z !== undefined && !o.flat;
    let d = 0;
    if (positional) { d = this._dist(o); if (d > (o.max ?? meta.max ?? 1e9)) return; }
    const buf = this._buffer(name); if (!buf) return;
    const ctx = this.ctx, prio = o.prio ?? meta.prio ?? 1;
    const c = this._alloc(positional, prio); if (!c) return;
    const occ = clamp01(o.occlusion || 0), pitch = Math.max(0.25, Math.min(4, o.pitch || 1));
    const t = ctx.currentTime + (o.when || 0);
    const vol = meta.vol * (o.vol ?? 1) * (1 - 0.55 * occ);
    const ref = o.ref ?? meta.ref ?? 1.5, roll = o.roll ?? meta.roll ?? 1.5;
    c.filter.frequency.cancelScheduledValues(0); c.filter.frequency.value = Math.max(350, occCut(occ) * (o.cutMul ?? 1));
    c.gain.gain.cancelScheduledValues(0); c.gain.gain.value = vol;
    let att = 1;
    if (positional) { c.panner.refDistance = ref; c.panner.rolloffFactor = roll; this._setPannerPos(c.panner, o.x, o.y ?? this.ly, o.z); att = ref / (ref + roll * Math.max(0, d - ref)); }
    c.send.gain.value = (o.send ?? meta.send ?? 0) * att * (1 - 0.4 * occ);
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = pitch;
    src.connect(c.filter);
    c.src = src; c.busy = true; c.t0 = t; c.prio = prio; c.end = t + buf.duration / pitch + 0.05;
    src.onended = () => { if (c.src === src) { c.src = null; c.busy = false; } try { src.disconnect(); } catch (e) { /* ignore */ } };
    src.start(t);
  }

  // ------------------------------------------------------------------ public one-shots
  play(name, opts) {
    if (!this.ok || !name) return;
    const meta = META[name] || (name.startsWith('st_') ? FEEDBACK : name.startsWith('ui_') ? null : GADGET);
    if (!meta) { this.ui(name.slice(3)); return; }
    this._play(name, meta, opts || {});
  }

  shot(key, opts) {
    if (!this.ok) return;
    const o = opts || {}, p = SHOT[key] || SHOT.ar_mid;
    const sup = !!o.silent && !p.launcher;
    const name = 'shot_' + (SHOT[key] ? key : 'ar_mid') + (sup ? '_s' : '');
    const pitch = (o.pitch || 1) * (0.97 + Math.random() * 0.06);
    const lvl = p.level * (sup ? 0.5 : 1) * (o.vol ?? 1);
    if (o.own || o.x === undefined) {
      this._play(name, { vol: 1, send: sup ? 0.12 : 0.3, prio: 3 }, { vol: lvl, pitch, flat: true });
      return;
    }
    const d = this._dist(o);
    if (d > (sup ? 45 : 260)) return;
    const delay = Math.min(0.4, d / 343);
    const occ = o.occlusion || 0;
    this._play(name, { vol: 1.25, ref: sup ? 2.2 : 7, roll: sup ? 1.5 : 1, send: sup ? 0.15 : 0.5, prio: 2 }, { x: o.x, y: o.y, z: o.z, vol: lvl, pitch, occlusion: occ, cutMul: Math.exp(-d / 40), when: delay });
    if (!sup && d > 16) this._play('shotfar_' + p.cls, { vol: 1, ref: 16, roll: 0.7, send: 0.5, prio: 1 }, { x: o.x, y: o.y, z: o.z, vol: lvl * Math.min(1, (d - 16) / 26), pitch, occlusion: occ * 0.5, when: delay + 0.035 });
  }

  step(surface, loud = 0.6, opts) {
    if (!this.ok) return;
    const o = opts || {}, l = clamp01(loud);
    const name = 'step_' + (recipeFor('step_' + surface) ? surface : 'concrete');
    this._play(name, STEP_META, { x: o.x, y: o.y, z: o.z, occlusion: o.occlusion, vol: (0.25 + 0.95 * l) * (o.vol ?? 1), pitch: (o.pitch || 1) * (0.93 + Math.random() * 0.14) * (0.94 + 0.1 * l), max: 6 + 14 * l });
  }

  impact(fx, opts) {
    if (!this.ok) return;
    const o = opts || {};
    const name = 'imp_' + (recipeFor('imp_' + fx) ? fx : 'dust');
    this._play(name, IMPACT_META, { x: o.x, y: o.y, z: o.z, occlusion: o.occlusion, vol: o.vol ?? 1, pitch: (o.pitch || 1) * (0.9 + Math.random() * 0.2) });
  }

  ui(name) {
    if (!this.ok) return;
    const buf = this._buffer('ui_' + name); if (!buf) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = buf; src.connect(this.uiBus);
    src.onended = () => { try { src.disconnect(); } catch (e) { /* ignore */ } };
    src.start();
  }

  stinger(name) {
    if (!this.ok) return;
    const buf = this._buffer('st_' + name); if (!buf) return;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0.85;
    src.buffer = buf; src.connect(g); g.connect(this.sfxVol); // bypasses the flashbang filter
    const s2 = ctx.createGain(); s2.gain.value = 0.25; g.connect(s2); s2.connect(this.reverbIn);
    src.onended = () => { try { src.disconnect(); g.disconnect(); s2.disconnect(); } catch (e) { /* ignore */ } };
    src.start();
  }

  // ------------------------------------------------------------------ loops
  loop(name, opts) {
    const dead = { set() { }, stop() { } };
    if (!this.ok) return dead;
    const buf = this._buffer('loop_' + name); if (!buf) return dead;
    const ctx = this.ctx, meta = LOOP_META[name] || { vol: 0.4, ref: 1.5, roll: 1.5 }, eng = this;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 20000; filter.Q.value = 0.5;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filter); filter.connect(gain);
    let panner = null;
    const h = {
      alive: true,
      set(o = {}) {
        if (!h.alive) return;
        const t = ctx.currentTime;
        if (o.x !== undefined && o.z !== undefined) {
          if (!panner) { panner = ctx.createPanner(); panner.panningModel = 'equalpower'; panner.distanceModel = 'inverse'; panner.refDistance = meta.ref; panner.rolloffFactor = meta.roll; panner.maxDistance = 10000; gain.disconnect(); gain.connect(panner); panner.connect(eng.sfxBus); eng._setPannerPos(panner, o.x, o.y ?? eng.ly, o.z); }
          else eng._setPannerPos(panner, o.x, o.y ?? eng.ly, o.z);
        }
        let ch = false;
        if (o.occlusion !== undefined) { const v = clamp01(o.occlusion); if (Math.abs(v - h.occ) > 0.01 || h.first) { h.occ = v; ch = true; } }
        if (o.vol !== undefined && (Math.abs(o.vol - h.vol) > 0.005 || h.first)) { h.vol = o.vol; ch = true; }
        if (ch) { gain.gain.setTargetAtTime(meta.vol * h.vol * (1 - 0.55 * h.occ), t, 0.05); filter.frequency.setTargetAtTime(occCut(h.occ), t, 0.05); }
        if (o.pitch !== undefined) { const pr = Math.max(0.25, Math.min(4, o.pitch)); if (Math.abs(pr - h.pitch) > 0.004 || h.first) { h.pitch = pr; src.playbackRate.setTargetAtTime(pr, t, 0.05); } }
        h.first = false;
      },
      stop() {
        if (!h.alive) return; h.alive = false; eng.loops.delete(h);
        const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.03);
        try { src.stop(t + 0.2); } catch (e) { /* ignore */ }
        src.onended = () => { try { src.disconnect(); filter.disconnect(); gain.disconnect(); if (panner) panner.disconnect(); } catch (e) { /* ignore */ } };
      },
      vol: 1, occ: 0, pitch: 1, first: true,
    };
    const o = opts || {};
    if (o.x === undefined || o.z === undefined) gain.connect(this.sfxBus);
    h.set({ vol: o.vol ?? 1, occlusion: o.occlusion ?? 0, pitch: o.pitch ?? 1, x: o.x, y: o.y, z: o.z });
    src.start();
    this.loops.add(h);
    return h;
  }

  // ------------------------------------------------------------------ music + ambience
  _track(name) {
    let p = this._tracks.get(name);
    if (!p) { p = renderTrack(name, name.startsWith('music_') ? Math.min(this.sr, MUSIC_SR) : this.sr).catch((e) => { console.warn('[audio] track render failed', name, e); return null; }); this._tracks.set(name, p); }
    return p;
  }

  _startBed(buffer, dest, vol, fade) {
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = buffer; src.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + fade);
    src.connect(g); g.connect(dest); src.start();
    return { src, gain: g, vol, stop(f = 1.5) { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, f / 4); try { src.stop(n + f + 0.1); } catch (e) { /* ignore */ } src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (e) { /* ignore */ } }; } };
  }

  music(name) {
    name = name || null;
    if (name === this._musicName) return;
    this._musicName = name;
    if (!this.ok) return;
    if (this._music) { this._music.stop(1.8); this._music = null; }
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
    if (!name) return;
    this._track('music_' + name).then((buf) => {
      if (!buf || this._musicName !== name || !this.ok) return;
      this._music = this._startBed(buf, this.musicBus, name === 'menu' ? 0.9 : 0.75, 2.5);
      // evolving layer: sparse random bell tones (menu) / low hits (action) on top of the bed
      const scale = [293.66, 349.23, 440, 523.25, 587.33, 698.46, 880];
      let next = this.ctx.currentTime + 5 + Math.random() * 6;
      this._musicTimer = setInterval(() => {
        if (!this.ok || this._musicName !== name) return;
        const now = this.ctx.currentTime;
        if (now < next) return;
        next = now + (name === 'menu' ? 5 + Math.random() * 9 : 9 + Math.random() * 12);
        this._musicAccent(name === 'menu' ? scale[Math.floor(Math.random() * scale.length)] : 0);
      }, 400);
    });
  }

  _musicAccent(f) {
    const ctx = this.ctx, t = ctx.currentTime + 0.05, out = ctx.createGain(); out.gain.value = 1; out.connect(this.musicBus);
    const send = ctx.createGain(); send.gain.value = 0.5; out.connect(send); send.connect(this.airConv);
    const nodes = [out, send]; let endT = t + 4;
    if (f > 0) {
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(out); nodes.push(pan); }
      for (const [m, a, tau] of [[1, 0.05, 0.9], [2.01, 0.018, 0.5], [0.5, 0.025, 1.2]]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.02); g.gain.setTargetAtTime(0, t + 0.02, tau);
        o.connect(g); g.connect(pan || out); o.start(t); o.stop(t + 5); nodes.push(o, g);
      }
      endT = t + 5.2;
    } else {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(64, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.01); g.gain.setTargetAtTime(0, t + 0.01, 0.35); o.connect(g); g.connect(out); o.start(t); o.stop(t + 3); nodes.push(o, g); endT = t + 3.2;
    }
    setTimeout(() => { for (const n of nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } } }, (endT - ctx.currentTime) * 1000 + 300);
  }

  ambience(name) {
    name = name || null;
    if (name === this._ambName) return;
    this._ambName = name;
    if (!this.ok) return;
    for (const a of this._amb) a.bed.stop(1.5);
    this._amb = [];
    if (!name) return;
    const layers = name === 'villa' ? [['amb_villa_out', 'out'], ['amb_villa_in', 'in']] : name === 'range' ? [['amb_range', 'fixed']] : [];
    for (const [track, role] of layers) {
      this._track(track).then((buf) => {
        if (!buf || this._ambName !== name || !this.ok) return;
        const ctx = this.ctx, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.5; lp.connect(this.ambBus);
        const mix = ctx.createGain(); mix.gain.value = role === 'fixed' ? 1 : 0; mix.connect(lp);
        const bed = this._startBed(buf, mix, 1, 2);
        const stop = bed.stop; bed.stop = (f) => { stop(f); setTimeout(() => { try { mix.disconnect(); lp.disconnect(); } catch (e) { /* ignore */ } }, 2500); };
        this._amb.push({ role, bed, mix, lp });
        this._applyAmbMix();
      });
    }
  }

  _applyAmbMix() {
    if (!this.ok) return;
    const t = this.ctx.currentTime, k = this.indoor;
    for (const a of this._amb) {
      if (a.role === 'out') { a.mix.gain.setTargetAtTime(1 - 0.72 * k, t, 0.3); a.lp.frequency.setTargetAtTime(20000 * Math.pow(0.045, k), t, 0.3); }
      else if (a.role === 'in') a.mix.gain.setTargetAtTime(k, t, 0.3);
    }
  }

  // ------------------------------------------------------------------ diagnostics
  debug() {
    let active = 0; const now = this.ok ? this.ctx.currentTime : 0;
    for (const c of this.pos) if (c.busy && c.end > now) active++;
    for (const c of this.flat) if (c.busy && c.end > now) active++;
    return { ok: this.ok, state: this.ctx ? this.ctx.state : 'none', sampleRate: this.sr, initMs: this.initMs, voices: active, chains: this.pos.length + this.flat.length, loops: this.loops.size, buffers: this.buffers.size, stolen: this.stolen, dropped: this.dropped, music: this._musicName, ambience: this._ambName };
  }
  soundNames() { return allNames(); }
  trackNames() { return trackNames(); }
  renderTrack(name) { return renderTrack(name, name.startsWith('music_') ? Math.min(this.sr || 44100, MUSIC_SR) : (this.sr || 44100)); }
}
