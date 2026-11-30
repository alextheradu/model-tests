// Tiny offline DSP toolkit used to synthesise every one-shot sound as raw
// samples (no audio files anywhere in the game). All functions work on
// Float32Arrays at the engine sample rate.

export function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

export class Dsp {
  constructor(sr, seed = 1) { this.sr = sr; this.r = mulberry(seed); }
  n(sec) { return Math.max(1, Math.ceil(sec * this.sr)); }
  buf(sec) { return new Float32Array(this.n(sec)); }
  rnd(a, b) { return a + (b - a) * this.r(); }
  // +-pct jitter multiplier
  j(pct = 0.05) { return 1 + (this.r() - 0.5) * 2 * pct; }

  white(sec) { const x = this.buf(sec), r = this.r; for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; }

  // Zero-delay state variable filter. mode: lp | hp | bp | notch. The cutoff
  // can glide f -> f1: exponentially with time constant `tau`, or (tau = 0)
  // geometrically across the whole buffer.
  filt(x, mode, f, q = 0.707, f1 = f, tau = 0) {
    const sr = this.sr, n = x.length, out = new Float32Array(n);
    const k = 1 / q; let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
    const sweep = f1 !== f, ny = sr * 0.45;
    const m = mode === 'lp' ? 0 : mode === 'hp' ? 1 : mode === 'bp' ? 2 : 3;
    for (let i = 0; i < n; i++) {
      if (i === 0 || (sweep && (i & 15) === 0)) {
        let fc = f;
        if (sweep) fc = tau > 0 ? f1 + (f - f1) * Math.exp(-(i / sr) / tau) : f * Math.pow(f1 / f, i / n);
        fc = Math.min(ny, Math.max(12, fc));
        const g = Math.tan(Math.PI * fc / sr);
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
      }
      const v0 = x[i], v3 = v0 - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
      out[i] = m === 0 ? v2 : m === 1 ? v0 - k * v1 - v2 : m === 2 ? v1 * k : v0 - k * v1;
    }
    return out;
  }

  // In-place envelope: linear attack, optional hold, exponential decay.
  env(x, attack, tau, hold = 0) {
    const sr = this.sr, na = Math.max(1, attack * sr), nh = hold * sr, k = Math.exp(-1 / (sr * tau));
    let d = 1;
    for (let i = 0; i < x.length; i++) {
      if (i < na) x[i] *= i / na; else if (i >= na + nh) { x[i] *= d; d *= k; }
    }
    return x;
  }
  // In-place smooth bell (raised sine) envelope across the buffer, skewed by `peak` (0..1 position).
  bell(x, peak = 0.5, pow = 1) {
    const n = x.length;
    for (let i = 0; i < n; i++) { const t = i / n; const u = t < peak ? t / peak : 1 - (t - peak) / (1 - peak); x[i] *= Math.pow(Math.sin(u * Math.PI / 2), 2 * pow); }
    return x;
  }
  gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
  add(dst, src, at = 0, g = 1) {
    const o = Math.max(0, Math.round(at * this.sr)), n = Math.min(src.length, dst.length - o);
    for (let i = 0; i < n; i++) dst[o + i] += src[i] * g;
    return dst;
  }
  mul(x, y) { const n = Math.min(x.length, y.length); for (let i = 0; i < n; i++) x[i] *= y[i]; return x; }
  clip(x, drive = 1) { const k = 1 / Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k; return x; }
  peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }
  norm(x, target = 0.9) { const p = this.peak(x); if (p > 1e-9) this.gain(x, target / p); return x; }
  fade(x, tin, tout) {
    const ni = Math.min(x.length, Math.floor(tin * this.sr)), no = Math.min(x.length, Math.floor(tout * this.sr));
    for (let i = 0; i < ni; i++) x[i] *= i / ni;
    for (let i = 0; i < no; i++) x[x.length - 1 - i] *= i / no;
    return x;
  }
  dc(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length; for (let i = 0; i < x.length; i++) x[i] -= m; return x; }

  // Sine with exponential pitch glide f0 -> f1 (time constant ftau).
  sine(sec, f0, f1 = f0, ftau = 0.05, phase = 0) {
    const x = this.buf(sec), sr = this.sr; let ph = phase;
    if (f0 === f1) { const w = TAU * f0 / sr; for (let i = 0; i < x.length; i++) x[i] = Math.sin(ph + w * i); return x; }
    const k = Math.exp(-1 / (sr * ftau)); let e = 1;
    for (let i = 0; i < x.length; i++) { ph += TAU * (f1 + (f0 - f1) * e) / sr; e *= k; x[i] = Math.sin(ph); }
    return x;
  }
  // Naive oscillators (always low-passed afterwards). wave: saw | square | tri
  osc(sec, wave, f0, f1 = f0, ftau = 0.05) {
    const x = this.buf(sec), sr = this.sr; let ph = this.r();
    const k = f0 === f1 ? 1 : Math.exp(-1 / (sr * ftau)); let e = 1;
    for (let i = 0; i < x.length; i++) {
      const f = f1 + (f0 - f1) * e; e *= k;
      ph += f / sr; if (ph >= 1) ph -= 1;
      x[i] = wave === 'saw' ? ph * 2 - 1 : wave === 'square' ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
    }
    return x;
  }
  // Sum of exponentially decaying sine partials (metallic / bell tones).
  partials(sec, freqs, taus, gains) {
    const x = this.buf(sec), sr = this.sr;
    for (let p = 0; p < freqs.length; p++) {
      const f = freqs[p], tau = Array.isArray(taus) ? taus[p] : taus, g = gains ? gains[p] : 1 / (p + 1), ph0 = this.r() * TAU;
      const w = TAU * f / sr;
      for (let i = 0; i < x.length; i++) x[i] += Math.sin(ph0 + w * i) * Math.exp(-(i / sr) / tau) * g;
    }
    return x;
  }
  // Cloud of tiny filtered noise grains (debris, crumble, gravel, tinkles).
  // o: {count, fLo, fHi, q, tauLo, tauHi, t0, t1, bias (>1 = early heavy), tonal}
  grains(sec, o) {
    const x = this.buf(sec), sr = this.sr, r = this.r;
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? sec, bias = o.bias ?? 1.6;
    for (let k = 0; k < o.count; k++) {
      const at = t0 + (t1 - t0) * Math.pow(r(), bias);
      const f = o.fLo * Math.pow(o.fHi / o.fLo, r()), tau = o.tauLo + (o.tauHi - o.tauLo) * r();
      const g = (0.35 + 0.65 * r()) * (1 - 0.6 * (at - t0) / Math.max(1e-3, t1 - t0));
      const n = Math.min(x.length - Math.floor(at * sr), Math.ceil(tau * 6 * sr));
      if (n <= 0) continue;
      const o0 = Math.floor(at * sr);
      if (o.tonal) { const w = TAU * f / sr, ph = r() * TAU; for (let i = 0; i < n; i++) x[o0 + i] += Math.sin(ph + w * i) * Math.exp(-(i / sr) / tau) * g; }
      else {
        // one-pole band-limited burst: cheap resonator
        const w = TAU * f / sr, rr = Math.exp(-Math.PI * (f / (o.q || 3)) / sr); let y1 = 0, y2 = 0; const c = 2 * rr * Math.cos(w);
        for (let i = 0; i < n; i++) { const y = (r() * 2 - 1) * (1 - rr) * 3 + c * y1 - rr * rr * y2; y2 = y1; y1 = y; x[o0 + i] += y * Math.exp(-(i / sr) / tau) * g; }
      }
    }
    return this.norm(x, 1); // unit peak so callers can mix by ear-level gains
  }
  // Slow random modulation curve (0..1), used to roughen tails.
  wobble(sec, rate) {
    const x = this.buf(sec), sr = this.sr, step = Math.max(1, Math.floor(sr / rate)); let a = this.r(), b = this.r();
    for (let i = 0; i < x.length; i++) { const k = i % step; if (k === 0) { a = b; b = this.r(); } const t = k / step; x[i] = a + (b - a) * t * t * (3 - 2 * t); }
    return x;
  }
  // Make a buffer loop seamlessly: crossfade the extra tail (beyond loopSec) into the start.
  seamless(x, loopSec, xfSec) {
    const L = this.n(loopSec), X = Math.min(this.n(xfSec), x.length - L), out = new Float32Array(L);
    out.set(x.subarray(0, L));
    for (let i = 0; i < X; i++) { const t = i / X; out[i] = x[i] * Math.sqrt(t) + x[L + i] * Math.sqrt(1 - t); }
    return out;
  }
}

// Root-mean-square "frequency" estimate (Hz) - a cheap brightness measure.
export function brightness(x, sr) {
  let e = 0, d = 0;
  for (let i = 1; i < x.length; i++) { const dv = x[i] - x[i - 1]; d += dv * dv; e += x[i] * x[i]; }
  return e > 0 ? Math.asin(Math.min(1, Math.sqrt(d / e) / 2)) * sr / Math.PI : 0;
}
export function stats(x, sr) {
  let p = 0, s = 0, nan = false, last = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i]; if (v !== v) nan = true; const a = Math.abs(v); if (a > p) p = a; s += v * v; if (a > 0.003) last = i; }
  return { peak: p, rms: Math.sqrt(s / x.length), dur: x.length / sr, active: last / sr, bright: brightness(x, sr), nan };
}
