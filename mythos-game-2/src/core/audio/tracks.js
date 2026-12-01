// Long-form procedural audio: music beds and ambience loops. Each track is a
// Web Audio graph rendered once through an OfflineAudioContext (off the main
// thread), then folded into a seamless stereo loop.
import { mulberry } from './dsp.js';

function noiseBuffer(ctx, sec, rnd) {
  const b = ctx.createBuffer(1, Math.ceil(sec * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return b;
}
function impulse(ctx, sec, tau, rnd, lpTau = 0) {
  const n = Math.ceil(sec * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate; const w = rnd() * 2 - 1;
      const a = lpTau > 0 ? Math.min(1, 0.08 + Math.exp(-t / lpTau)) : 1; lp += (w - lp) * a;
      d[i] = lp * Math.exp(-t / tau) * Math.min(1, t / 0.004);
    }
  }
  return b;
}
function smoothCurve(points, rnd, lo, hi, pow = 1) {
  const c = new Float32Array(points); let v = rnd();
  for (let i = 0; i < points; i++) { v += (rnd() - 0.5) * 0.5; v = Math.max(0, Math.min(1, v)); c[i] = v; }
  // two smoothing passes
  for (let p = 0; p < 2; p++) for (let i = 1; i < points - 1; i++) c[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4;
  for (let i = 0; i < points; i++) c[i] = lo + (hi - lo) * Math.pow(c[i], pow);
  return c;
}

class G {
  constructor(ctx, seed) { this.ctx = ctx; this.rnd = mulberry(seed); this.noise = noiseBuffer(ctx, 3, this.rnd); }
  gain(v, dest) { const g = this.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  pan(p, dest) { const n = this.ctx.createStereoPanner(); n.pan.value = p; n.connect(dest); return n; }
  filter(type, f, q, dest) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (dest) n.connect(dest); return n; }
  osc(type, f, t0, t1, dest, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dest); o.start(Math.max(0, t0)); o.stop(t1); return o; }
  noiseSrc(dest, t0 = 0, t1) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(dest); s.start(Math.max(0, t0), this.rnd() * 2); if (t1 !== undefined) s.stop(t1); return s; }
  // attack / hold / release gain envelope
  ahr(dest, t0, a, hold, r, peak) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, Math.max(0, t0)); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.setValueAtTime(peak, t0 + a + hold); g.gain.linearRampToValueAtTime(0, t0 + a + hold + r); g.connect(dest); return g; }
  // percussive exponential envelope
  perc(dest, t0, peak, tau, a = 0.002) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, Math.max(0, t0)); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.setTargetAtTime(0, t0 + a, tau); g.connect(dest); return g; }
  pad(dest, f, t0, dur, o = {}) {
    const a = o.a ?? 1.6, r = o.r ?? 2.4, end = t0 + dur + r + 0.05;
    const p = this.pan(o.pan ?? 0, dest), e = this.ahr(p, t0, a, Math.max(0, dur - a), r, o.g ?? 0.08);
    const lp = this.filter('lowpass', o.c0 ?? 450, 0.8, e);
    lp.frequency.setValueAtTime(o.c0 ?? 450, t0); lp.frequency.linearRampToValueAtTime(o.c1 ?? 1100, t0 + dur * 0.55); lp.frequency.linearRampToValueAtTime(o.c0 ?? 450, t0 + dur + r);
    this.osc('sawtooth', f, t0, end, lp, -7); this.osc('sawtooth', f, t0, end, lp, 8);
    const sub = this.gain(0.5, lp); this.osc('triangle', f / 2, t0, end, sub);
  }
  boom(dest, t, f0, f1, tau, g) { const e = this.perc(dest, t, g, tau, 0.004); const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + tau * 1.5); o.connect(e); o.start(t); o.stop(t + tau * 8); }
  pluck(dest, t, f, g, c0 = 1800, tau = 0.16) { const e = this.perc(dest, t, g, tau); const lp = this.filter('lowpass', c0, 1.2, e); lp.frequency.setValueAtTime(c0, t); lp.frequency.setTargetAtTime(280, t, tau * 0.6); this.osc('sawtooth', f, t, t + tau * 7, lp, -5); this.osc('square', f, t, t + tau * 7, this.gain(0.4, lp), 6); }
  hit(dest, t, type, f, q, tau, g) { const e = this.perc(dest, t, g, tau, 0.001); const fl = this.filter(type, f, q, e); this.noiseSrc(fl, t, t + tau * 8); }
  bell(dest, t, f, tau, g, pan = 0) { const p = this.pan(pan, dest); for (const [m, a, k] of [[1, 1, 1], [2.01, 0.35, 0.6], [3.02, 0.15, 0.4]]) { const e = this.perc(p, t, g * a, tau * k, 0.003); this.osc('sine', f * m, t, t + tau * k * 7, e); } }
}

// name -> { L (loop seconds), tail, mode, peak, build(g, master, L) }
const TRACKS = {
  // --- menu: slow D-minor progression, breathing pads, heartbeat, distant pulse
  music_menu: {
    L: 26.6667, tail: 6, mode: 'add', peak: 0.72, seed: 7,
    build(g, out, L) {
      const ctx = g.ctx, beat = L / 32, bar = beat * 4;
      const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 3.0, 0.8, g.rnd, 0.5); rev.connect(g.gain(0.55, out));
      const bus = g.gain(1, out); bus.connect(rev);
      const chords = [
        { bass: 73.42, n: [146.83, 174.61, 220, 329.63] },    // Dm9
        { bass: 58.27, n: [116.54, 146.83, 174.61, 220] },    // Bbmaj7
        { bass: 49.0, n: [98, 116.54, 146.83, 196] },         // Gm
        { bass: 55.0, n: [110, 146.83, 164.81, 220] },        // Asus4
      ];
      chords.forEach((c, i) => {
        const t0 = i * 2 * bar, dur = 2 * bar;
        c.n.forEach((f, k) => g.pad(bus, f, t0, dur, { pan: (k - 1.5) * 0.4, g: 0.05, c0: 380 + i * 30, c1: 900 + (i === 3 ? 500 : 0) }));
        if (i === 3) g.pad(bus, 138.59, t0 + bar, bar, { pan: 0.2, g: 0.04, a: 1.2, r: 1.6, c0: 500, c1: 1300 }); // resolve to A major
        const be = g.ahr(bus, t0, 0.7, dur - 1.2, 1.6, 0.26); g.osc('sine', c.bass, t0, t0 + dur + 2.5, be); g.osc('sine', c.bass * 2, t0, t0 + dur + 2.5, g.gain(0.25, be));
        g.boom(bus, t0, 68, 36, 0.22, 0.5); g.boom(bus, t0 + beat * 0.75, 62, 36, 0.18, 0.3);
        g.boom(bus, t0 + bar, 66, 36, 0.2, 0.28);
      });
      // pulse with a dotted-eighth echo, enters on bar 3
      const pb = g.gain(1, bus), dl = ctx.createDelay(1.5); dl.delayTime.value = beat * 0.75; const fb = g.gain(0.38, dl); dl.connect(fb); pb.connect(dl); dl.connect(g.pan(0.35, bus));
      const acc = [1, 0.35, 0.6, 0.35, 0.8, 0.35, 0.55, 0.45];
      for (let s = 16; s < 64; s++) {
        const t = s * beat / 2, c = chords[Math.floor(s / 16) % 4];
        const fade = Math.min(1, (s - 15) / 10);
        g.pluck(g.pan(-0.2, pb), t, c.n[(s % 8 === 5) ? 2 : 0] * (s % 16 === 14 ? 1.5 : 1), 0.055 * acc[s % 8] * fade, 1500 + (s % 4) * 200, 0.12);
      }
      // high tension line over the second half
      const trem = g.gain(0.5, bus), lfo = ctx.createOscillator(); lfo.frequency.value = 5.25; const ld = g.gain(0.35, trem.gain); lfo.connect(ld); lfo.start(0); lfo.stop(L + 6);
      [[4, 659.25], [5, 698.46], [6, 587.33], [7, 554.37]].forEach(([b, f]) => { const e = g.ahr(g.pan(0.3, trem), b * bar, 1.4, bar - 1.6, 1.8, 0.032); g.osc('sine', f, b * bar, (b + 1) * bar + 2, e); g.osc('sine', f * 2.003, b * bar, (b + 1) * bar + 2, g.gain(0.3, e)); });
      g.bell(bus, 0.02, 587.33, 1.1, 0.07, -0.3); g.bell(bus, 4 * bar + 0.02, 880, 1.0, 0.05, 0.4); g.bell(bus, 6 * bar + beat * 2, 440, 1.2, 0.05, -0.4);
      // riser into the loop point
      const re = ctx.createGain(); re.gain.setValueAtTime(0, 7 * bar); re.gain.linearRampToValueAtTime(0.05, L - 0.02); re.gain.linearRampToValueAtTime(0, L); re.connect(bus);
      const rf = g.filter('bandpass', 700, 1.5, re); rf.frequency.setValueAtTime(700, 7 * bar); rf.frequency.exponentialRampToValueAtTime(4200, L); g.noiseSrc(rf, 7 * bar, L + 0.01);
    },
  },
  // --- action: restrained low drone, sparse low percussion, ticking hats
  music_action: {
    L: 19.2, tail: 3.5, mode: 'add', peak: 0.55, seed: 19,
    build(g, out, L) {
      const ctx = g.ctx, beat = L / 32, bar = beat * 4, q = (f) => Math.round(f * L) / L;
      const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 2.4, 0.5, g.rnd, 0.3); rev.connect(g.gain(0.4, out));
      const bus = g.gain(1, out); bus.connect(rev);
      // drone (integer cycles per loop so it wraps cleanly)
      const dl = g.filter('lowpass', 150, 1.1, g.gain(0.3, out));
      const lfo = ctx.createOscillator(); lfo.frequency.value = 2 / L; const ld = g.gain(45, dl.frequency); lfo.connect(ld); lfo.start(0); lfo.stop(L + 4);
      for (const f of [q(36.71), q(36.71) + 2 / L, q(73.42), q(73.42) - 3 / L]) g.osc('sawtooth', f, 0, L + 4, dl);
      g.osc('sine', q(55.06), 0, L + 4, g.gain(0.12, out));
      for (let b = 0; b < 8; b++) {
        const t0 = b * bar, st = beat / 4;
        for (const s of (b % 2 ? [0, 3, 6, 10, 14] : [0, 6, 10])) g.boom(bus, t0 + s * st, s === 0 ? 82 : 70, 40, 0.11, s === 0 ? 0.42 : 0.24);
        for (let s = 0; s < 16; s++) { const a = s % 4 === 0 ? 0.045 : s % 2 === 0 ? 0.028 : 0.014; g.hit(g.pan(s % 2 ? 0.3 : -0.3, bus), t0 + s * st, 'highpass', 7200, 0.7, 0.014, a * (b >= 2 ? 1 : 0.5)); }
        if (b >= 2) for (const s of [4, 12]) g.hit(bus, t0 + s * st, 'bandpass', 1750, 1.6, 0.035, 0.07);
        if (b % 4 === 3) { // swell into the next downbeat
          const e = ctx.createGain(); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(0.07, t0 + bar - 0.03); e.gain.linearRampToValueAtTime(0, t0 + bar + 0.05); e.connect(bus);
          const lp = g.filter('lowpass', 300, 1, e); lp.frequency.setValueAtTime(300, t0); lp.frequency.exponentialRampToValueAtTime(1800, t0 + bar);
          g.osc('sawtooth', 73.42, t0, t0 + bar + 0.1, lp, -6); g.osc('sawtooth', 110, t0, t0 + bar + 0.1, lp, 7);
        }
      }
      g.bell(bus, 0.01, 293.66, 0.8, 0.05, 0.3); g.bell(bus, 4 * bar, 349.23, 0.8, 0.04, -0.3);
    },
  },
  // --- outdoor bed: wind, gusts, leaves, far traffic rumble, birds
  amb_villa_out: {
    L: 20, tail: 2, mode: 'xfade', peak: 0.5, seed: 31,
    build(g, out, L) {
      const ctx = g.ctx, T = L + 2, pts = 96;
      for (const [pan, lp, seed] of [[-0.6, 430, 1], [0.6, 540, 2]]) { void seed; const e = g.gain(0, g.pan(pan, out)); e.gain.setValueCurveAtTime(smoothCurve(pts, g.rnd, 0.12, 0.55, 1.4), 0, T); g.noiseSrc(g.filter('lowpass', lp, 0.6, e)); }
      const gust = g.gain(0, g.pan(0.15, out)); gust.gain.setValueCurveAtTime(smoothCurve(pts, g.rnd, 0, 0.16, 3), 0, T); const gf = g.filter('bandpass', 900, 3.2, gust); gf.frequency.setValueCurveAtTime(smoothCurve(pts, g.rnd, 650, 1300), 0, T); g.noiseSrc(gf);
      const lv = g.gain(0, g.pan(-0.25, out)); lv.gain.setValueCurveAtTime(smoothCurve(pts, g.rnd, 0.004, 0.05, 2.2), 0, T); g.noiseSrc(g.filter('highpass', 3600, 0.7, lv));
      g.noiseSrc(g.filter('lowpass', 105, 0.7, g.gain(0.55, out)));
      // birds
      const echo = ctx.createDelay(0.5); echo.delayTime.value = 0.19; echo.connect(g.gain(0.25, out));
      const birds = g.gain(1, out); birds.connect(echo);
      for (let k = 0; k < 11; k++) {
        const t0 = 2.3 + g.rnd() * 17, pan = g.rnd() * 1.6 - 0.8, vol = 0.04 + g.rnd() * 0.07, dst = g.pan(pan, birds);
        if (g.rnd() < 0.65) {
          const n = 2 + Math.floor(g.rnd() * 4), f0 = 2800 + g.rnd() * 2200, up = g.rnd() < 0.5;
          for (let i = 0; i < n; i++) {
            const t = t0 + i * (0.09 + g.rnd() * 0.07), len = 0.05 + g.rnd() * 0.05;
            const e = g.perc(dst, t, vol, len * 0.5, 0.008); const o = ctx.createOscillator();
            o.frequency.setValueAtTime(f0 * (up ? 0.8 : 1.25), t); o.frequency.exponentialRampToValueAtTime(f0 * (up ? 1.25 : 0.8), t + len); o.connect(e); o.start(t); o.stop(t + len * 4);
          }
        } else {
          const f0 = 1700 + g.rnd() * 900;
          for (let i = 0; i < 2; i++) { const t = t0 + i * 0.32; const e = g.ahr(dst, t, 0.03, 0.14, 0.08, vol * 0.8); const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0 * (i ? 0.84 : 1), t); o.frequency.linearRampToValueAtTime(f0 * (i ? 0.8 : 1.06), t + 0.25); o.connect(e); o.start(t); o.stop(t + 0.3); }
        }
      }
    },
  },
  // --- indoor room tone
  amb_villa_in: {
    L: 10, tail: 1.5, mode: 'xfade', peak: 0.22, seed: 43,
    build(g, out, L) {
      const T = L + 1.5;
      g.noiseSrc(g.filter('lowpass', 170, 0.7, g.gain(0.7, g.pan(-0.3, out)))); g.noiseSrc(g.filter('lowpass', 210, 0.7, g.gain(0.6, g.pan(0.3, out))));
      const v = g.gain(0, out); v.gain.setValueCurveAtTime(smoothCurve(48, g.rnd, 0.1, 0.2), 0, T); g.noiseSrc(g.filter('bandpass', 420, 0.6, v));
      g.osc('sine', 60, 0, T, g.gain(0.035, out)); g.osc('sine', 120, 0, T, g.gain(0.02, out)); g.osc('sine', 180, 0, T, g.gain(0.008, out));
    },
  },
  // --- training facility: ventilation and fluorescent buzz
  amb_range: {
    L: 10, tail: 1.5, mode: 'xfade', peak: 0.3, seed: 57,
    build(g, out, L) {
      const ctx = g.ctx, T = L + 1.5;
      g.noiseSrc(g.filter('lowpass', 900, 0.6, g.gain(0.3, g.pan(-0.4, out)))); g.noiseSrc(g.filter('lowpass', 800, 0.6, g.gain(0.3, g.pan(0.4, out))));
      g.noiseSrc(g.filter('bandpass', 240, 1.2, g.gain(0.6, out)));
      const am = g.gain(0.7, out), lfo = ctx.createOscillator(); lfo.frequency.value = 0.5; lfo.connect(g.gain(0.25, am.gain)); lfo.start(0); lfo.stop(T);
      g.osc('sine', 87, 0, T, g.gain(0.1, am)); g.osc('sine', 174, 0, T, g.gain(0.05, am)); g.osc('sine', 261, 0, T, g.gain(0.02, am));
      g.osc('sawtooth', 120, 0, T, g.filter('highpass', 1600, 0.7, g.filter('lowpass', 5200, 0.7, g.gain(0.012, out))));
    },
  },
};

export function trackNames() { return Object.keys(TRACKS); }

// Render a track to a seamless stereo AudioBuffer. Resolves null if offline rendering is unavailable.
export async function renderTrack(name, sampleRate = 44100) {
  const def = TRACKS[name];
  const OAC = typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : (typeof webkitOfflineAudioContext !== 'undefined' ? webkitOfflineAudioContext : null); // eslint-disable-line no-undef
  if (!def || !OAC) return null;
  const sr = sampleRate, Ln = Math.round(def.L * sr), total = Ln + Math.round(def.tail * sr);
  const ctx = new OAC(2, total, sr);
  const out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
  def.build(new G(ctx, def.seed), out, def.L);
  const r = await ctx.startRendering();
  const buf = new AudioBuffer({ numberOfChannels: 2, length: Ln, sampleRate: sr });
  let peak = 0;
  const chans = [];
  for (let c = 0; c < 2; c++) {
    const src = r.getChannelData(c), dst = new Float32Array(Ln);
    dst.set(src.subarray(0, Ln));
    const X = total - Ln;
    if (def.mode === 'add') { for (let i = 0; i < X; i++) dst[i % Ln] += src[Ln + i]; }
    else { for (let i = 0; i < X; i++) { const t = i / X; dst[i] = src[i] * Math.sqrt(t) + src[Ln + i] * Math.sqrt(1 - t); } }
    for (let i = 0; i < Ln; i++) { const a = Math.abs(dst[i]); if (a > peak) peak = a; }
    chans.push(dst);
  }
  const k = peak > 1e-6 ? def.peak / peak : 1;
  for (let c = 0; c < 2; c++) { const d = chans[c]; for (let i = 0; i < Ln; i++) d[i] *= k; buf.copyToChannel(d, c); }
  return buf;
}
