// One-shot + loop sound recipes. Each recipe is a function (d: Dsp) => Float32Array.
// Nothing here touches the Web Audio API, so recipes can be measured in tests
// and rendered inside a Web Worker.
import { Dsp } from './dsp.js';

// ---------------------------------------------------------------- weapons
// level: playback gain; cls: far-tail family
export const SHOT = {
  ar_mid:    { cls: 'rifle', level: 0.9, dur: 0.95, crackHP: 3600, crackTau: 0.006, crack: 0.9, bodyF: 900, bodyQ: 0.8, bodyTau: 0.05, body: 1.0, th0: 150, th1: 55, thTau: 0.06, thump: 0.9, tailLP: 2600, tailTau: 0.24, tail: 0.5, mechF: 2300, drive: 1.6 },
  ar_heavy:  { cls: 'rifle', level: 1.0, dur: 1.15, crackHP: 2500, crackTau: 0.008, crack: 0.85, bodyF: 600, bodyQ: 0.7, bodyTau: 0.075, body: 1.1, th0: 120, th1: 44, thTau: 0.09, thump: 1.15, tailLP: 2100, tailTau: 0.33, tail: 0.55, mechF: 1800, drive: 2.0 },
  ar_light:  { cls: 'rifle', level: 0.85, dur: 0.8, crackHP: 4600, crackTau: 0.0045, crack: 1.0, bodyF: 1350, bodyQ: 0.9, bodyTau: 0.036, body: 0.95, th0: 195, th1: 72, thTau: 0.04, thump: 0.7, tailLP: 3200, tailTau: 0.19, tail: 0.45, mechF: 2900, drive: 1.5 },
  smg_fast:  { cls: 'sub', level: 0.75, dur: 0.6, crackHP: 3000, crackTau: 0.004, crack: 0.55, bodyF: 1550, bodyQ: 1.0, bodyTau: 0.026, body: 1.0, th0: 230, th1: 95, thTau: 0.027, thump: 0.6, tailLP: 3500, tailTau: 0.13, tail: 0.35, mechF: 3200, mech: 0.18, drive: 1.3 },
  smg_heavy: { cls: 'sub', level: 0.82, dur: 0.75, crackHP: 2400, crackTau: 0.005, crack: 0.5, bodyF: 720, bodyQ: 0.8, bodyTau: 0.045, body: 1.1, th0: 145, th1: 60, thTau: 0.055, thump: 0.95, tailLP: 2200, tailTau: 0.18, tail: 0.4, mechF: 2000, mech: 0.16, drive: 1.6 },
  sg_pump:   { cls: 'shotgun', level: 1.0, dur: 1.5, crackHP: 2000, crackTau: 0.009, crack: 0.7, bodyF: 360, bodyQ: 0.6, bodyTau: 0.11, body: 1.3, th0: 96, th1: 34, thTau: 0.14, thump: 1.3, tailLP: 1800, tailTau: 0.46, tail: 0.7, mechF: 1500, mech: 0.05, drive: 2.4, blast: 0.9 },
  sg_semi:   { cls: 'shotgun', level: 0.97, dur: 1.25, crackHP: 2300, crackTau: 0.008, crack: 0.75, bodyF: 470, bodyQ: 0.65, bodyTau: 0.085, body: 1.2, th0: 112, th1: 40, thTau: 0.1, thump: 1.15, tailLP: 2000, tailTau: 0.36, tail: 0.6, mechF: 1700, mech: 0.14, drive: 2.1, blast: 0.7 },
  dmr:       { cls: 'rifle', level: 1.0, dur: 1.6, crackHP: 4000, crackTau: 0.007, crack: 1.2, bodyF: 800, bodyQ: 0.75, bodyTau: 0.07, body: 1.0, th0: 132, th1: 45, thTau: 0.1, thump: 1.0, tailLP: 2400, tailTau: 0.52, tail: 0.7, mechF: 2100, mechDelay: 0.05, drive: 1.9 },
  pistol:    { cls: 'pistol', level: 0.74, dur: 0.6, crackHP: 3500, crackTau: 0.004, crack: 0.7, bodyF: 1750, bodyQ: 1.0, bodyTau: 0.03, body: 1.0, th0: 245, th1: 100, thTau: 0.03, thump: 0.55, tailLP: 3200, tailTau: 0.15, tail: 0.38, mechF: 3600, mech: 0.2, drive: 1.3 },
  revolver:  { cls: 'pistol', level: 0.98, dur: 1.3, crackHP: 2800, crackTau: 0.007, crack: 0.9, bodyF: 610, bodyQ: 0.7, bodyTau: 0.08, body: 1.2, th0: 122, th1: 40, thTau: 0.11, thump: 1.15, tailLP: 2100, tailTau: 0.42, tail: 0.65, mechF: 1300, mech: 0.03, drive: 2.2 },
  mpistol:   { cls: 'pistol', level: 0.68, dur: 0.45, crackHP: 4200, crackTau: 0.003, crack: 0.75, bodyF: 2150, bodyQ: 1.1, bodyTau: 0.02, body: 0.95, th0: 285, th1: 125, thTau: 0.02, thump: 0.4, tailLP: 3800, tailTau: 0.1, tail: 0.3, mechF: 4100, mech: 0.22, drive: 1.2 },
  launcher:  { cls: 'shotgun', level: 0.9, dur: 0.9, launcher: true },
};

function genShot(d, p, sup) {
  if (p.launcher) return genLauncher(d);
  const dur = p.dur * (sup ? 0.55 : 1);
  const out = d.buf(dur);
  if (!sup) { const c = d.filt(d.white(0.06), 'hp', p.crackHP * d.j(), 0.7); d.env(c, 0.0003, p.crackTau); d.add(out, c, 0, p.crack); }
  // muzzle blast body
  const b = d.filt(d.white(p.bodyTau * 7), 'bp', p.bodyF * d.j(), p.bodyQ); d.env(b, 0.0008, p.bodyTau); d.add(out, b, 0, p.body * 1.6);
  // low thump with pitch drop
  const t = d.sine(p.thTau * 7, p.th0 * d.j(), p.th1, p.thTau * 0.5); d.env(t, 0.0015, p.thTau); d.add(out, t, 0, p.thump);
  // mid punch: noise with a collapsing low-pass
  const m = d.filt(d.white(0.14), 'lp', 6000, 0.7, 500, 0.03); d.env(m, 0.0004, 0.022); d.add(out, m, 0, 0.8);
  if (p.blast) { const bl = d.filt(d.white(0.3), 'lp', 2400, 0.6, 300, 0.07); d.env(bl, 0.001, 0.05); d.add(out, bl, 0, p.blast); }
  // reverberant tail
  const tl = d.filt(d.white(dur), 'lp', p.tailLP * 1.6, 0.6, p.tailLP * 0.3, p.tailTau * 0.6);
  const wb = d.wobble(dur, 38); for (let i = 0; i < tl.length; i++) tl[i] *= 0.7 + 0.3 * wb[i];
  d.env(tl, 0.004, p.tailTau * (sup ? 0.4 : 1)); d.add(out, tl, 0.004, p.tail * (sup ? 0.5 : 1));
  // action cycling
  const k = d.partials(0.07, [p.mechF, p.mechF * 1.52, p.mechF * 2.71], [0.012, 0.009, 0.006], [1, 0.6, 0.4]);
  d.add(out, k, p.mechDelay ?? 0.03, (p.mech ?? 0.12) * (sup ? 1.5 : 1));
  let o = out;
  if (sup) {
    const cut = Math.max(1100, Math.min(1900, p.bodyF * 1.15));
    o = d.filt(out, 'lp', cut, 0.6);
    const pf = d.filt(d.white(0.2), 'bp', cut * 0.6 * d.j(), 0.9); d.env(pf, 0.001, 0.032); d.add(o, pf, 0, 1.2);
    const hs = d.filt(d.white(0.08), 'bp', cut * 1.5, 0.8); d.env(hs, 0.0006, 0.012); d.add(o, hs, 0, 0.22);
    const k2 = d.partials(0.07, [p.mechF * 0.7, p.mechF * 1.06], [0.012, 0.008], [1, 0.5]); d.add(o, k2, p.mechDelay ?? 0.03, 0.1);
  }
  d.clip(o, (p.drive || 1.5) * (sup ? 0.6 : 1));
  d.norm(o, sup ? 0.55 : 0.93);
  return d.fade(o, 0, 0.04);
}

function genLauncher(d) {
  const out = d.buf(0.9);
  const t = d.sine(0.6, 230 * d.j(), 58, 0.05); d.env(t, 0.003, 0.085); d.add(out, t, 0, 1.2);
  const pf = d.filt(d.white(0.4), 'lp', 1500, 0.7, 250, 0.06); d.env(pf, 0.002, 0.07); d.add(out, pf, 0, 1.0);
  const tube = d.filt(d.white(0.6), 'bp', 320 * d.j(), 7); d.env(tube, 0.002, 0.13); d.add(out, tube, 0, 1.4);
  const k = d.partials(0.08, [1400, 2250, 3600], [0.02, 0.014, 0.01], [1, 0.6, 0.3]); d.add(out, k, 0.012, 0.25);
  d.clip(out, 1.6); d.norm(out, 0.9); return d.fade(out, 0, 0.05);
}

// Distant report: boomy, dark, long.
const FAR = { rifle: [95, 1100, 0.55], sub: [130, 1300, 0.35], shotgun: [70, 800, 0.7], pistol: [120, 1200, 0.4] };
function genFar(d, cls) {
  const [f, lp, tau] = FAR[cls];
  const dur = tau * 3.2, out = d.buf(dur);
  const t = d.sine(tau * 2, f * d.j(), f * 0.45, tau * 0.3); d.env(t, 0.004, tau * 0.35); d.add(out, t, 0, 1);
  const n = d.filt(d.white(dur), 'lp', lp, 0.6, lp * 0.25, tau * 0.5);
  const wb = d.wobble(dur, 20); for (let i = 0; i < n.length; i++) n[i] *= 0.6 + 0.4 * wb[i];
  d.env(n, 0.01, tau); d.add(out, n, 0, 1.3);
  // slap-back echo
  const e = d.filt(d.white(tau * 2), 'bp', lp * 0.6, 0.7); d.env(e, 0.02, tau * 0.4); d.add(out, e, 0.12 + d.r() * 0.08, 0.45);
  d.clip(out, 1.3); d.norm(out, 0.85); return d.fade(out, 0.002, 0.1);
}

// ---------------------------------------------------------------- building blocks
const GR = 1; // debris grain level (calibrated in tools/audio-test)
const click = (d, f, tau = 0.004, g = 1) => { const c = d.filt(d.white(Math.max(0.02, tau * 8)), 'hp', f, 0.7); d.env(c, 0.0003, tau); return d.gain(c, g); };
const nz = (d, sec, type, f, q, attack, tau, f1) => { const x = d.filt(d.white(sec), type, f, q, f1 ?? f, f1 ? tau : 0); return d.env(x, attack, tau); };
const thud = (d, f0, f1, tau, g = 1) => { const t = d.sine(tau * 7, f0, f1, tau * 0.5); d.env(t, 0.002, tau); return d.gain(t, g); };
const done = (d, x, peak = 0.85, fo = 0.02, drive = 0) => { if (drive) d.clip(x, drive); d.norm(x, peak); return d.fade(x, 0, fo); };
const clack = (d, out, at, g = 1, f = 2100) => {
  d.add(out, click(d, 2200, 0.005), at, 0.8 * g);
  d.add(out, d.partials(0.08, [f * d.j(), f * 1.58, f * 2.47], [0.018, 0.012, 0.008], [1, 0.6, 0.35]), at, 0.5 * g);
  d.add(out, thud(d, 210, 120, 0.02), at, 0.5 * g);
};
const rustle = (d, sec, g = 1) => { const x = d.grains(sec, { count: Math.round(sec * 90), fLo: 900, fHi: 4500, q: 1.5, tauLo: 0.004, tauHi: 0.02, bias: 1 }); d.bell(x, 0.4); return d.gain(x, g * 1.6); };
const whoosh = (d, sec, f0, f1, f2) => {
  const n = d.white(sec), a = d.filt(n, 'bp', f0, 1.4, f1, 0), b = d.filt(n, 'bp', f1, 1.4, f2, 0);
  const x = d.buf(sec); for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] = t < 0.5 ? a[i] : b[i]; }
  return d.bell(x, 0.45);
};
const beep = (d, f, sec, wave = 'sine') => { const x = wave === 'sine' ? d.sine(sec, f) : d.filt(d.osc(sec, wave, f), 'lp', f * 4, 0.7); return d.fade(x, 0.004, Math.min(0.02, sec * 0.4)); };
const bell = (d, f, tau, g = 1) => d.gain(d.partials(tau * 6, [f, f * 2.0, f * 3.01, f * 4.2], [tau, tau * 0.6, tau * 0.4, tau * 0.25], [1, 0.4, 0.2, 0.1]), g);
// Sustained synth note: two detuned saws through a gliding low-pass.
const note = (d, f, sec, o = {}) => {
  const a = d.osc(sec, o.wave || 'saw', f * (1 + (o.det ?? 0.004))), b = d.osc(sec, o.wave || 'saw', f * (1 - (o.det ?? 0.004)));
  for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * 0.5;
  const x = d.filt(a, 'lp', o.lp0 ?? 2400, 0.9, o.lp1 ?? 700, o.lpTau ?? sec * 0.4);
  const at = o.a ?? 0.02, rl = o.r ?? 0.25, sr = d.sr, n = x.length;
  for (let i = 0; i < n; i++) { const t = i / sr, te = (n - i) / sr; x[i] *= Math.min(1, t / at) * Math.min(1, te / rl); }
  return d.gain(x, o.g ?? 1);
};

// ---------------------------------------------------------------- one-shots
export const RECIPES = {
  // --- weapon handling
  reload_magout(d) { const o = d.buf(0.22); const s = nz(d, 0.1, 'bp', 2600, 1.2, 0.03, 0.03); d.add(o, s, 0, 0.5); clack(d, o, 0.07, 1, 1900); return done(d, o, 0.7); },
  reload_magin(d) { const o = d.buf(0.26); d.add(o, nz(d, 0.08, 'bp', 1300, 1.5, 0.03, 0.02), 0, 0.5); clack(d, o, 0.07, 1.1, 1500); d.add(o, thud(d, 170, 90, 0.03), 0.07, 0.9); return done(d, o, 0.8); },
  reload_bolt(d) { const o = d.buf(0.36); d.add(o, nz(d, 0.1, 'bp', 1900, 1.3, 0.04, 0.02), 0, 0.45); clack(d, o, 0.05, 0.9, 2300); clack(d, o, 0.17, 1.2, 1900); return done(d, o, 0.85); },
  reload_shell(d) { const o = d.buf(0.2); d.add(o, nz(d, 0.1, 'bp', 950, 3, 0.002, 0.02), 0, 1); d.add(o, click(d, 3200, 0.004), 0, 0.7); d.add(o, click(d, 2600, 0.003), 0.06, 0.5); d.add(o, thud(d, 240, 150, 0.015), 0.06, 0.5); return done(d, o, 0.65); },
  pump(d) {
    const o = d.buf(0.42);
    for (const [at, f] of [[0, 1500], [0.17, 1900]]) { const s = d.filt(d.white(0.09), 'bp', f, 1.3); d.bell(s, 0.6); d.add(o, s, at, 0.9); clack(d, o, at + 0.075, 1, f * 1.1); }
    return done(d, o, 0.85);
  },
  dry(d) { const o = d.buf(0.09); d.add(o, d.partials(0.08, [2400, 3850, 5600], [0.008, 0.006, 0.004], [1, 0.6, 0.3]), 0, 1); d.add(o, click(d, 3000, 0.002), 0, 0.6); return done(d, o, 0.5); },
  switch(d) { const o = d.buf(0.32); d.add(o, rustle(d, 0.26, 0.5), 0, 1); clack(d, o, 0.22, 0.5, 2600); return done(d, o, 0.55); },
  casing(d) {
    const o = d.buf(0.42); const f = 4200 * d.j(0.12);
    for (const [at, g] of [[0, 1], [0.09 + d.r() * 0.03, 0.55], [0.16 + d.r() * 0.04, 0.3], [0.21 + d.r() * 0.04, 0.15]])
      d.add(o, d.partials(0.2, [f, f * 1.47, f * 1.91, f * 2.36], [0.03, 0.022, 0.016, 0.012], [1, 0.7, 0.5, 0.3]), at, g);
    return done(d, o, 0.5);
  },
  zoom(d) { const o = d.buf(0.12); d.add(o, d.bell(d.filt(d.white(0.1), 'bp', 2100, 1.2), 0.4), 0, 1); return done(d, o, 0.25); },
  // --- body
  melee_swing(d) { return done(d, whoosh(d, 0.24, 500, 2600, 700), 0.6, 0.03); },
  melee_hit(d) { const o = d.buf(0.3); d.add(o, thud(d, 125, 50, 0.05), 0, 1.2); d.add(o, nz(d, 0.15, 'lp', 1600, 0.7, 0.001, 0.03), 0, 0.9); d.add(o, click(d, 2500, 0.006), 0, 0.5); return done(d, o, 0.85, 0.02, 1.4); },
  throw(d) { const o = d.buf(0.3); d.add(o, whoosh(d, 0.2, 400, 1800, 600), 0, 0.8); d.add(o, rustle(d, 0.2, 0.3), 0.02, 1); return done(d, o, 0.5, 0.03); },
  vault(d) { const o = d.buf(0.6); d.add(o, rustle(d, 0.5, 0.6), 0, 1); d.add(o, thud(d, 140, 70, 0.03), 0.08, 0.7); d.add(o, nz(d, 0.1, 'lp', 900, 0.7, 0.002, 0.025), 0.08, 0.6); d.add(o, thud(d, 110, 55, 0.04), 0.42, 0.9); d.add(o, nz(d, 0.1, 'lp', 700, 0.7, 0.002, 0.03), 0.42, 0.7); return done(d, o, 0.7); },
  land(d) { const o = d.buf(0.4); d.add(o, thud(d, 105, 45, 0.06), 0, 1.3); d.add(o, nz(d, 0.2, 'lp', 500, 0.7, 0.002, 0.05), 0, 1); d.add(o, thud(d, 95, 45, 0.05), 0.05, 0.8); d.add(o, d.gain(d.grains(0.25, { count: 14, fLo: 2000, fHi: 5500, q: 4, tauLo: 0.004, tauHi: 0.015 }), 0.3), 0.01, 1); return done(d, o, 0.85, 0.03, 1.3); },
  jump(d) { const o = d.buf(0.25); d.add(o, nz(d, 0.12, 'bp', 1400, 0.9, 0.01, 0.03), 0, 0.8); d.add(o, d.gain(d.grains(0.2, { count: 9, fLo: 2000, fHi: 5000, q: 4, tauLo: 0.004, tauHi: 0.012 }), 0.35), 0, 1); d.add(o, thud(d, 130, 80, 0.02), 0, 0.5); return done(d, o, 0.45); },
  // --- destruction
  glass_break(d) {
    const o = d.buf(1.3);
    d.add(o, nz(d, 0.4, 'hp', 2600, 0.7, 0.0006, 0.07), 0, 1.2); d.add(o, click(d, 4000, 0.004), 0, 1);
    d.add(o, d.grains(1.25, { count: 90, fLo: 2800, fHi: 11000, tauLo: 0.012, tauHi: 0.07, bias: 2.2, tonal: true }), 0.01, 0.55);
    d.add(o, d.grains(1.0, { count: 60, fLo: 3500, fHi: 9000, q: 6, tauLo: 0.003, tauHi: 0.012, bias: 1.8 }), 0.02, 0.6);
    return done(d, o, 0.9, 0.05, 1.3);
  },
  drywall_break(d) {
    const o = d.buf(0.8);
    d.add(o, nz(d, 0.4, 'lp', 1300, 0.7, 0.001, 0.07, 400), 0, 1.3); d.add(o, thud(d, 115, 58, 0.06), 0, 1);
    d.add(o, d.grains(0.7, { count: 70, fLo: 500, fHi: 2800, q: 2, tauLo: 0.006, tauHi: 0.03, bias: 1.9 }), 0.02, GR * 0.4);
    return done(d, o, 0.85, 0.05, 1.2);
  },
  wood_break(d) {
    const o = d.buf(0.6);
    d.add(o, nz(d, 0.12, 'bp', 1800, 2, 0.0006, 0.02), 0, 1.4); d.add(o, d.partials(0.3, [320 * d.j(), 512, 870], [0.05, 0.04, 0.025], [1, 0.7, 0.4]), 0, 0.9);
    d.add(o, thud(d, 145, 70, 0.04), 0, 0.9);
    d.add(o, d.grains(0.5, { count: 40, fLo: 1000, fHi: 4500, q: 3.5, tauLo: 0.003, tauHi: 0.018, bias: 2 }), 0.01, GR * 0.5);
    return done(d, o, 0.85, 0.04, 1.2);
  },
  barricade_break(d) {
    const o = d.buf(1.0);
    d.add(o, nz(d, 0.2, 'bp', 1500, 1.6, 0.0006, 0.03), 0, 1.5); d.add(o, thud(d, 120, 50, 0.08), 0, 1.4);
    d.add(o, d.partials(0.4, [260 * d.j(), 410, 690, 1040], [0.07, 0.05, 0.035, 0.02], [1, 0.8, 0.5, 0.3]), 0, 1); d.add(o, d.partials(0.3, [300 * d.j(), 470, 820], [0.05, 0.04, 0.03], [1, 0.7, 0.4]), 0.09, 0.7);
    d.add(o, d.grains(0.9, { count: 90, fLo: 800, fHi: 5000, q: 3.5, tauLo: 0.003, tauHi: 0.02, bias: 1.8 }), 0.01, GR * 0.5);
    return done(d, o, 0.9, 0.05, 1.3);
  },
  barricade_build(d) {
    const o = d.buf(1.0);
    for (const at of [0, 0.3, 0.58]) { const f = 380 * d.j(0.08); d.add(o, d.partials(0.25, [f, f * 1.63, f * 2.5], [0.045, 0.03, 0.02], [1, 0.7, 0.4]), at, 1); d.add(o, nz(d, 0.05, 'bp', 2600, 1.5, 0.0005, 0.007), at, 0.9); d.add(o, thud(d, 150, 90, 0.025), at, 0.6); }
    const cr = d.sine(0.25, 240, 330, 0.2); for (let i = 0; i < cr.length; i++) cr[i] *= 0.5 + 0.5 * Math.sin(i / d.sr * 2 * Math.PI * 43); d.add(o, d.bell(d.filt(cr, 'bp', 600, 2), 0.5), 0.72, 0.25);
    return done(d, o, 0.8, 0.04);
  },
  reinforce(d) {
    const o = d.buf(1.9);
    // drill motor: saw glide with AM, then ratchet, then a steel clank
    const m = d.osc(1.05, 'saw', 190, 340, 0.4); const sr = d.sr;
    for (let i = 0; i < m.length; i++) { const t = i / sr; m[i] *= (0.6 + 0.4 * Math.sin(2 * Math.PI * 57 * t)) * Math.min(1, t / 0.06) * Math.min(1, (1.05 - t) / 0.08); }
    d.add(o, d.filt(m, 'bp', 1700, 1.2), 0, 1.0); d.add(o, d.bell(d.filt(d.white(1.05), 'hp', 3800, 0.7), 0.5, 0.3), 0, 0.12);
    for (let k = 0; k < 9; k++) { const at = 1.08 + k * (0.05 - k * 0.002); d.add(o, click(d, 2600, 0.003), at, 0.8); d.add(o, d.partials(0.03, [1900, 3100], [0.006, 0.004], [1, 0.5]), at, 0.5); }
    d.add(o, d.partials(0.5, [610 * d.j(), 1460, 2310, 3720], [0.13, 0.09, 0.06, 0.04], [1, 0.8, 0.5, 0.3]), 1.5, 1.1); d.add(o, thud(d, 120, 55, 0.06), 1.5, 1.2); d.add(o, click(d, 1800, 0.006), 1.5, 0.9);
    return done(d, o, 0.85, 0.05, 1.3);
  },
  door_open(d) {
    const o = d.buf(0.6); clack(d, o, 0, 0.6, 1700);
    const cr = d.sine(0.4, 520, 720, 0.25), sr = d.sr; for (let i = 0; i < cr.length; i++) cr[i] *= 0.5 + 0.5 * Math.sin(2 * Math.PI * (31 + 12 * i / cr.length) * i / sr);
    d.add(o, d.bell(d.filt(cr, 'bp', 900, 2.5), 0.4), 0.08, 0.3); d.add(o, d.bell(d.filt(d.white(0.4), 'lp', 500, 0.7), 0.3), 0.05, 0.25);
    return done(d, o, 0.55, 0.04);
  },
  door_close(d) { const o = d.buf(0.45); d.add(o, thud(d, 92, 52, 0.07), 0, 1.3); d.add(o, nz(d, 0.25, 'lp', 650, 0.7, 0.002, 0.05), 0, 1); d.add(o, d.partials(0.2, [290, 470], [0.04, 0.03], [1, 0.6]), 0, 0.5); clack(d, o, 0.035, 0.6, 1600); return done(d, o, 0.75, 0.04, 1.2); },
  door_break(d) {
    const o = d.buf(1.1);
    d.add(o, thud(d, 100, 40, 0.1), 0, 1.6); d.add(o, nz(d, 0.25, 'bp', 1300, 1.3, 0.0006, 0.035), 0, 1.5);
    d.add(o, d.partials(0.5, [220 * d.j(), 350, 600, 980], [0.08, 0.06, 0.04, 0.025], [1, 0.8, 0.5, 0.3]), 0, 1);
    d.add(o, d.grains(1.0, { count: 80, fLo: 700, fHi: 4500, q: 3, tauLo: 0.003, tauHi: 0.022, bias: 1.7 }), 0.01, GR * 0.5);
    d.add(o, d.partials(0.4, [1850, 2950, 4400], [0.1, 0.07, 0.05], [1, 0.6, 0.3]), 0.06, 0.25);
    return done(d, o, 0.92, 0.05, 1.3);
  },
  explosion(d) {
    const o = d.buf(2.6);
    d.add(o, click(d, 1500, 0.01), 0, 1.5);
    const s = d.sine(1.6, 95 * d.j(), 27, 0.3); d.env(s, 0.003, 0.4); d.add(o, s, 0, 2.2);
    const b = d.filt(d.white(1.6), 'lp', 3600, 0.6, 180, 0.22); d.env(b, 0.002, 0.42); d.add(o, b, 0, 2.2);
    const r = d.filt(d.white(2.6), 'lp', 190, 0.7); const wb = d.wobble(2.6, 14); for (let i = 0; i < r.length; i++) r[i] *= 0.5 + 0.5 * wb[i]; d.env(r, 0.05, 0.6); d.add(o, r, 0, 2.2);
    const m = d.filt(d.white(1.2), 'bp', 700, 0.6, 250, 0.3); d.env(m, 0.004, 0.3); d.add(o, m, 0.01, 1.2);
    d.add(o, d.grains(1.9, { count: 70, fLo: 600, fHi: 5000, q: 3, tauLo: 0.004, tauHi: 0.03, bias: 0.9, t0: 0.25, t1: 1.9 }), 0, 0.35);
    return done(d, o, 0.97, 0.3, 2.0);
  },
  flash(d) {
    const o = d.buf(1.0);
    d.add(o, click(d, 3000, 0.008), 0, 1.5); d.add(o, nz(d, 0.3, 'bp', 1250, 0.7, 0.0005, 0.05), 0, 1.6); d.add(o, thud(d, 160, 60, 0.05), 0, 0.9);
    d.add(o, d.partials(1.0, [4150, 6300, 7900], [0.28, 0.2, 0.14], [1, 0.6, 0.35]), 0.01, 0.3);
    d.add(o, nz(d, 0.8, 'lp', 2600, 0.6, 0.003, 0.2, 500), 0.005, 0.5);
    return done(d, o, 0.95, 0.08, 2.0);
  },
  grenade_bounce(d) { const o = d.buf(0.25); const f = 900 * d.j(0.12); d.add(o, d.partials(0.25, [f, f * 1.83, f * 3.0, f * 4.78], [0.04, 0.03, 0.02, 0.012], [1, 0.7, 0.4, 0.25]), 0, 1); d.add(o, thud(d, 185, 110, 0.02), 0, 0.8); d.add(o, click(d, 2500, 0.003), 0, 0.5); return done(d, o, 0.6); },
  pin_pull(d) { const o = d.buf(0.3); d.add(o, click(d, 3500, 0.003), 0, 0.8); d.add(o, d.partials(0.28, [5200 * d.j(), 7400, 9100], [0.05, 0.04, 0.025], [1, 0.6, 0.3]), 0.02, 0.8); d.add(o, nz(d, 0.05, 'bp', 2600, 2, 0.01, 0.01), 0, 0.4); return done(d, o, 0.4); },
  // --- gadgets
  drone_deploy(d) {
    const o = d.buf(0.7); const sw = d.osc(0.2, 'saw', 300, 950, 0.08); d.add(o, d.bell(d.filt(sw, 'bp', 1400, 1.5), 0.6), 0, 0.5);
    d.add(o, beep(d, 1800, 0.07), 0.26, 0.6); d.add(o, beep(d, 2400, 0.1), 0.37, 0.6); d.add(o, thud(d, 160, 100, 0.02), 0.02, 0.6);
    return done(d, o, 0.55, 0.03);
  },
  drone_jump(d) { const o = d.buf(0.3); const s = d.sine(0.2, 300, 900, 0.06); d.env(s, 0.004, 0.06); d.add(o, s, 0, 0.8); d.add(o, d.bell(d.filt(d.osc(0.2, 'saw', 220, 420, 0.08), 'bp', 1500, 1.4), 0.3), 0, 0.5); d.add(o, click(d, 2400, 0.004), 0, 0.4); return done(d, o, 0.5, 0.03); },
  gadget_break(d) {
    const o = d.buf(0.6); const z = d.filt(d.white(0.35), 'bp', 2600, 0.8), sr = d.sr;
    for (let i = 0; i < z.length; i++) { const t = i / sr; z[i] *= (Math.sin(2 * Math.PI * 120 * t) > 0.2 ? 1 : 0.1) * Math.exp(-t / 0.09); }
    d.add(o, z, 0, 1.3); d.add(o, d.grains(0.5, { count: 30, fLo: 4000, fHi: 10000, q: 5, tauLo: 0.002, tauHi: 0.008, bias: 1.4 }), 0, 0.6);
    d.add(o, nz(d, 0.1, 'bp', 1100, 1.5, 0.0005, 0.02), 0, 1); d.add(o, thud(d, 200, 90, 0.02), 0, 0.6);
    return done(d, o, 0.75, 0.04, 1.3);
  },
  scan(d) {
    const o = d.buf(1.4); const p = d.sine(1.3, 1450, 880, 0.12); d.env(p, 0.004, 0.42); d.add(o, p, 0, 1);
    const p2 = d.sine(1.3, 2900, 1760, 0.12); d.env(p2, 0.004, 0.25); d.add(o, p2, 0, 0.25);
    d.add(o, thud(d, 90, 45, 0.12), 0, 0.9); const sw = d.filt(d.white(0.7), 'bp', 600, 2, 5000, 0); d.add(o, d.bell(sw, 0.15), 0, 0.25);
    return done(d, o, 0.7, 0.1);
  },
  jam(d) {
    const o = d.buf(0.5); const z = d.filt(d.white(0.45), 'bp', 1800, 0.9), sq = d.osc(0.45, 'square', 92), sr = d.sr;
    for (let i = 0; i < z.length; i++) { const t = i / sr; const gate = ((t * 23) % 1) < 0.62 ? 1 : 0; z[i] = (z[i] * 0.7 + sq[i] * 0.25) * gate * (0.5 + 0.5 * sq[i]); }
    d.add(o, d.filt(z, 'lp', 3500, 0.7), 0, 1); d.add(o, d.fade(d.sine(0.3, 420, 180, 0.15), 0.005, 0.1), 0.05, 0.3);
    return done(d, o, 0.6, 0.05);
  },
  place_charge(d) { const o = d.buf(0.45); d.add(o, thud(d, 150, 80, 0.03), 0, 1); d.add(o, nz(d, 0.1, 'lp', 1400, 0.7, 0.001, 0.02), 0, 0.9); d.add(o, rustle(d, 0.15, 0.3), 0, 1); d.add(o, beep(d, 2050, 0.06), 0.2, 0.45); d.add(o, beep(d, 2050, 0.06), 0.31, 0.45); return done(d, o, 0.65, 0.03); },
  thermal_ignite(d) {
    const o = d.buf(1.2); const h = d.filt(d.white(1.2), 'hp', 2200, 0.7), sr = d.sr; const wb = d.wobble(1.2, 60);
    for (let i = 0; i < h.length; i++) { const t = i / sr; h[i] *= Math.min(1, Math.pow(t / 0.5, 2)) * (0.6 + 0.4 * wb[i]); }
    d.add(o, h, 0, 0.9); d.add(o, d.grains(1.15, { count: 120, fLo: 2500, fHi: 9000, q: 5, tauLo: 0.001, tauHi: 0.006, bias: 0.6 }), 0, 0.5);
    const ro = d.filt(d.white(1.2), 'bp', 320, 0.8); for (let i = 0; i < ro.length; i++) ro[i] *= Math.min(1, i / sr / 0.7); d.add(o, ro, 0, 0.9);
    d.add(o, click(d, 3000, 0.004), 0, 0.8);
    return done(d, o, 0.75, 0.05);
  },
  beep(d) { return done(d, beep(d, 1900, 0.075), 0.4, 0.01); },
  cam_switch(d) { const o = d.buf(0.16); const s = d.filt(d.white(0.07), 'bp', 3000, 0.8); d.fade(s, 0.002, 0.02); d.add(o, s, 0, 0.7); d.add(o, beep(d, 1250, 0.05), 0.08, 0.7); return done(d, o, 0.4, 0.01); },
  mark(d) { const o = d.buf(0.22); d.add(o, beep(d, 1500, 0.06), 0, 1); d.add(o, beep(d, 2120, 0.09), 0.075, 1); d.add(o, d.partials(0.15, [4240], [0.04], [0.3]), 0.075, 1); return done(d, o, 0.45, 0.02); },
  panel(d) { const o = d.buf(0.2); d.add(o, click(d, 2000, 0.004), 0, 0.8); d.add(o, thud(d, 260, 180, 0.012), 0, 0.5); const c = d.sine(0.09, 1300, 1800, 0.04); d.fade(c, 0.004, 0.03); d.add(o, c, 0.03, 0.6); return done(d, o, 0.45, 0.02); },
  plant_tick(d) { const o = d.buf(0.16); d.add(o, click(d, 2600, 0.003), 0, 0.9); d.add(o, d.partials(0.05, [1700, 2900], [0.008, 0.005], [1, 0.5]), 0, 0.6); d.add(o, beep(d, 880, 0.05), 0.04, 0.6); return done(d, o, 0.45, 0.02); },
  defuse_tick(d) { const o = d.buf(0.16); d.add(o, click(d, 3200, 0.002), 0, 0.9); d.add(o, d.partials(0.04, [2300, 3700], [0.006, 0.004], [1, 0.5]), 0, 0.6); d.add(o, beep(d, 1320, 0.05), 0.04, 0.6); return done(d, o, 0.45, 0.02); },
  // --- feedback
  hitmarker(d) { const o = d.buf(0.09); d.add(o, nz(d, 0.05, 'bp', 2800, 1.6, 0.0004, 0.006), 0, 1); d.add(o, d.partials(0.08, [1900, 3300], [0.012, 0.008], [1, 0.5]), 0, 0.8); return done(d, o, 0.55, 0.01); },
  headshot(d) { const o = d.buf(0.4); d.add(o, nz(d, 0.05, 'bp', 2600, 1.4, 0.0004, 0.008), 0, 1.1); d.add(o, d.partials(0.38, [3100, 4650, 6200], [0.09, 0.06, 0.04], [1, 0.6, 0.3]), 0.004, 0.7); d.add(o, nz(d, 0.1, 'lp', 1200, 0.8, 0.001, 0.02), 0, 0.8); d.add(o, thud(d, 180, 80, 0.025), 0, 0.7); return done(d, o, 0.7, 0.03); },
  kill(d) { const o = d.buf(0.5); d.add(o, thud(d, 140, 60, 0.05), 0, 0.9); d.add(o, bell(d, 880, 0.09), 0.01, 0.6); d.add(o, bell(d, 1320, 0.14), 0.09, 0.6); return done(d, o, 0.6, 0.04); },
  hurt(d) { const o = d.buf(0.4); d.add(o, thud(d, 112, 58, 0.06), 0, 1.3); d.add(o, nz(d, 0.2, 'lp', 900, 0.7, 0.001, 0.04), 0, 1); d.add(o, d.partials(0.35, [3400], [0.1], [0.12]), 0.01, 1); return done(d, o, 0.8, 0.04, 1.4); },
  death(d) { const o = d.buf(1.2); const s = d.sine(1.1, 165, 38, 0.3); d.env(s, 0.005, 0.38); d.add(o, s, 0, 1.2); const n = d.filt(d.white(1.1), 'lp', 2200, 0.7, 150, 0.25); d.env(n, 0.004, 0.3); d.add(o, n, 0, 0.9); d.add(o, thud(d, 90, 40, 0.09), 0.02, 0.8); return done(d, o, 0.8, 0.15, 1.3); },
  heartbeat(d) { const o = d.buf(0.6); d.add(o, thud(d, 64, 38, 0.055), 0, 1.3); d.add(o, thud(d, 58, 36, 0.045), 0.22, 0.85); const x = d.filt(o, 'lp', 220, 0.7); return done(d, x, 0.8, 0.05); },
  // --- ui
  ui_hover(d) { const o = d.buf(0.05); d.add(o, d.env(d.sine(0.05, 2200), 0.002, 0.008), 0, 1); return done(d, o, 0.18, 0.01); },
  ui_click(d) { const o = d.buf(0.1); d.add(o, d.env(d.sine(0.1, 1250, 900, 0.03), 0.001, 0.018), 0, 1); d.add(o, click(d, 2500, 0.003), 0, 0.5); d.add(o, thud(d, 220, 140, 0.012), 0, 0.5); return done(d, o, 0.4, 0.01); },
  ui_back(d) { const o = d.buf(0.14); d.add(o, d.env(d.sine(0.14, 900, 520, 0.05), 0.002, 0.035), 0, 1); d.add(o, click(d, 2000, 0.003), 0, 0.3); return done(d, o, 0.35, 0.02); },
  ui_confirm(d) { const o = d.buf(0.32); d.add(o, bell(d, 990, 0.05), 0, 0.8); d.add(o, bell(d, 1485, 0.09), 0.08, 0.8); d.add(o, thud(d, 150, 90, 0.03), 0, 0.5); return done(d, o, 0.45, 0.03); },
  ui_error(d) { const o = d.buf(0.3); for (const at of [0, 0.12]) { const b = d.filt(d.osc(0.09, 'square', 155), 'lp', 900, 0.8); d.fade(b, 0.004, 0.02); d.add(o, b, at, 1); } return done(d, o, 0.4, 0.02); },
  ui_tick(d) { const o = d.buf(0.05); d.add(o, click(d, 3000, 0.002), 0, 1); d.add(o, d.partials(0.04, [2100], [0.005], [0.6]), 0, 1); return done(d, o, 0.3, 0.005); },
  ui_equip(d) { const o = d.buf(0.3); d.add(o, rustle(d, 0.18, 0.4), 0, 1); clack(d, o, 0.14, 0.8, 1700); return done(d, o, 0.45, 0.02); },
  // --- stingers (tonal centre D, matching the menu score)
  st_roundStart(d) {
    const o = d.buf(2.2); d.add(o, d.env(d.sine(1.6, 72, 36, 0.4), 0.004, 0.5), 0, 1.3);
    for (const f of [146.83, 220, 293.66]) d.add(o, note(d, f, 1.5, { lp0: 2600, lp1: 500, lpTau: 0.4, a: 0.015, r: 0.9, g: 0.4 }), 0, 1);
    d.add(o, nz(d, 1.2, 'hp', 5200, 0.7, 0.003, 0.35), 0, 0.2); d.add(o, bell(d, 587.33, 0.5), 0.02, 0.25);
    return done(d, o, 0.8, 0.3, 1.2);
  },
  st_prep(d) { const o = d.buf(2.0); d.add(o, note(d, 146.83, 1.8, { lp0: 900, lp1: 400, a: 0.4, r: 1.0, g: 0.5 }), 0, 1); d.add(o, bell(d, 440, 0.45), 0.1, 0.5); d.add(o, bell(d, 587.33, 0.6), 0.42, 0.5); return done(d, o, 0.6, 0.3); },
  st_roundWin(d) {
    const o = d.buf(2.2); const seq = [[0, [146.83, 220]], [0.16, [185, 293.66]], [0.32, [220, 293.66, 369.99, 440]]];
    for (const [at, fs] of seq) for (const f of fs) d.add(o, note(d, f, at === 0.32 ? 1.6 : 0.3, { lp0: 3400, lp1: 900, a: 0.012, r: at === 0.32 ? 1.1 : 0.12, g: 0.4 }), at, 1);
    d.add(o, d.env(d.sine(1.2, 74, 40, 0.3), 0.004, 0.4), 0.32, 1); d.add(o, bell(d, 880, 0.5), 0.33, 0.25);
    return done(d, o, 0.8, 0.3, 1.1);
  },
  st_roundLose(d) {
    const o = d.buf(2.4); const seq = [[0, [293.66, 174.61]], [0.24, [233.08, 146.83]], [0.5, [196, 116.54, 98]]];
    for (const [at, fs] of seq) for (const f of fs) d.add(o, note(d, f, at === 0.5 ? 1.7 : 0.4, { lp0: 1500, lp1: 350, a: 0.03, r: at === 0.5 ? 1.2 : 0.15, g: 0.45 }), at, 1);
    d.add(o, d.env(d.sine(1.6, 60, 30, 0.5), 0.004, 0.55), 0.5, 1.2);
    return done(d, o, 0.8, 0.4, 1.1);
  },
  st_matchWin(d) {
    const o = d.buf(4.0); const seq = [[0, [146.83, 220], 0.3], [0.2, [185, 293.66], 0.3], [0.4, [220, 369.99], 0.3], [0.6, [293.66, 440], 0.5], [1.1, [146.83, 220, 293.66, 369.99, 440, 587.33], 2.8]];
    for (const [at, fs, len] of seq) for (const f of fs) d.add(o, note(d, f, len, { lp0: 3800, lp1: 1000, lpTau: 0.8, a: 0.012, r: len > 1 ? 1.8 : 0.12, g: 0.35 }), at, 1);
    d.add(o, d.env(d.sine(1.6, 74, 37, 0.4), 0.004, 0.6), 1.1, 1.2); for (const [f, at] of [[880, 1.12], [1174.66, 1.3], [1480, 1.48], [1760, 1.66]]) d.add(o, bell(d, f, 0.5), at, 0.2);
    d.add(o, nz(d, 1.5, 'hp', 5000, 0.7, 0.004, 0.5), 1.1, 0.18);
    return done(d, o, 0.82, 0.5, 1.1);
  },
  st_matchLose(d) {
    const o = d.buf(4.0); d.add(o, note(d, 73.42, 3.8, { lp0: 500, lp1: 200, a: 0.3, r: 2.0, g: 0.8 }), 0, 1);
    const seq = [[0, 293.66], [0.5, 277.18], [1.0, 233.08], [1.5, 220], [2.0, 174.61]];
    for (const [at, f] of seq) d.add(o, note(d, f, 1.6, { lp0: 1300, lp1: 300, a: 0.06, r: 1.1, g: 0.35 }), at, 1);
    d.add(o, note(d, 155.56, 2.0, { lp0: 900, lp1: 250, a: 0.5, r: 1.2, g: 0.3 }), 2.0, 1); d.add(o, d.env(d.sine(2, 55, 28, 0.6), 0.004, 0.7), 2.0, 1.2);
    return done(d, o, 0.8, 0.8, 1.1);
  },
  st_plant(d) {
    const o = d.buf(1.4); for (const [at, f] of [[0, 880], [0.14, 1174.66]]) { const b = d.filt(d.osc(0.1, 'square', f), 'lp', 3200, 0.8); d.fade(b, 0.003, 0.02); d.add(o, b, at, 0.5); }
    d.add(o, d.env(d.sine(1.0, 85, 38, 0.3), 0.004, 0.35), 0.28, 1.3); d.add(o, note(d, 146.83, 1.0, { lp0: 1800, lp1: 400, a: 0.01, r: 0.7, g: 0.5 }), 0.28, 1);
    return done(d, o, 0.8, 0.2, 1.2);
  },
  st_defuse(d) { const o = d.buf(1.4); d.add(o, bell(d, 880, 0.3), 0, 0.6); d.add(o, bell(d, 1174.66, 0.45), 0.16, 0.6); const sw = d.filt(d.white(0.8), 'bp', 4500, 2, 400, 0); d.add(o, d.bell(sw, 0.1), 0.1, 0.25); d.add(o, d.env(d.sine(0.8, 80, 45, 0.3), 0.004, 0.25), 0.16, 0.8); return done(d, o, 0.7, 0.2); },
  st_lastTen(d) {
    const o = d.buf(1.6); for (const at of [0, 0.33, 0.66]) { d.add(o, click(d, 2600, 0.003), at, 0.8); d.add(o, d.partials(0.08, [1500, 2600], [0.015, 0.01], [1, 0.5]), at, 0.7); }
    const r = d.filt(d.osc(1.0, 'saw', 110, 440, 0.5), 'lp', 400, 1.2, 3000, 0); for (let i = 0; i < r.length; i++) r[i] *= Math.pow(i / r.length, 2); d.add(o, r, 0, 0.5);
    d.add(o, d.env(d.sine(0.5, 90, 45, 0.2), 0.003, 0.2), 1.0, 1.2); d.add(o, note(d, 146.83, 0.5, { lp0: 2400, lp1: 500, a: 0.01, r: 0.35, g: 0.5 }), 1.0, 1);
    return done(d, o, 0.75, 0.15, 1.1);
  },
  st_eliminated(d) { const o = d.buf(1.5); d.add(o, thud(d, 95, 40, 0.12), 0, 1.4); const s = d.filt(d.osc(1.2, 'saw', 300, 58, 0.3), 'lp', 1400, 0.9, 200, 0.4); d.env(s, 0.01, 0.45); d.add(o, s, 0, 0.8); d.add(o, nz(d, 0.6, 'lp', 800, 0.7, 0.003, 0.15), 0, 0.6); return done(d, o, 0.8, 0.3, 1.2); },
};

// ---------------------------------------------------------------- footsteps
export const STEP = {
  concrete(d) { const o = d.buf(0.2); d.add(o, nz(d, 0.12, 'lp', 420 * d.j(0.15), 0.8, 0.002, 0.024), 0, 1.4); d.add(o, nz(d, 0.08, 'bp', 1900 * d.j(0.2), 0.9, 0.001, 0.014), 0.002, 0.28); d.add(o, nz(d, 0.07, 'bp', 2600, 0.8, 0.004, 0.012), 0.05 + d.r() * 0.02, 0.1); return done(d, o, 0.6); },
  wood(d) { const o = d.buf(0.3); const f = 175 * d.j(0.12); d.add(o, nz(d, 0.25, 'bp', f, 4, 0.002, 0.06), 0, 1.6); d.add(o, d.partials(0.15, [f * 2.1, f * 3.4, f * 5.2], [0.03, 0.02, 0.012], [1, 0.6, 0.35]), 0, 0.35); d.add(o, nz(d, 0.05, 'bp', 950 * d.j(0.2), 5, 0.0008, 0.012), 0, 0.9); if (d.r() < 0.3) { const c = d.sine(0.12, 380 * d.j(0.2), 460, 0.1); d.add(o, d.bell(c, 0.4), 0.05, 0.06); } return done(d, o, 0.62); },
  metal(d) { const o = d.buf(0.45); const f = 410 * d.j(0.1); d.add(o, d.partials(0.45, [f, f * 1.58, f * 2.42, f * 3.71, f * 5.33], [0.13, 0.1, 0.08, 0.055, 0.035], [1, 0.8, 0.6, 0.4, 0.25]), 0, 0.5); d.add(o, nz(d, 0.1, 'lp', 600, 0.8, 0.002, 0.022), 0, 1.1); d.add(o, click(d, 2600, 0.003), 0, 0.5); return done(d, o, 0.62, 0.05); },
  tile(d) { const o = d.buf(0.16); d.add(o, nz(d, 0.05, 'bp', 3200 * d.j(0.15), 1.3, 0.0005, 0.007), 0, 1.2); d.add(o, nz(d, 0.1, 'lp', 520, 0.8, 0.002, 0.02), 0, 1.0); d.add(o, d.partials(0.06, [1700 * d.j(0.1)], [0.012], [0.4]), 0, 1); return done(d, o, 0.58); },
  carpet(d) { const o = d.buf(0.22); d.add(o, nz(d, 0.18, 'lp', 230 * d.j(0.15), 0.8, 0.004, 0.04), 0, 1.6); d.add(o, nz(d, 0.14, 'lp', 1300, 0.7, 0.01, 0.035), 0, 0.3); return done(d, o, 0.42, 0.03); },
  grass(d) { const o = d.buf(0.3); const s = d.filt(d.white(0.26), 'bp', 3600 * d.j(0.2), 0.7); const wb = d.wobble(0.26, 140); for (let i = 0; i < s.length; i++) s[i] *= wb[i]; d.add(o, d.bell(s, 0.25), 0, 1); d.add(o, nz(d, 0.12, 'lp', 260, 0.8, 0.004, 0.03), 0, 1.2); return done(d, o, 0.45, 0.04); },
  gravel(d) { const o = d.buf(0.3); d.add(o, d.grains(0.24, { count: 34, fLo: 1800, fHi: 6500, q: 3, tauLo: 0.003, tauHi: 0.012, bias: 1.5 }), 0, 1.0); d.add(o, nz(d, 0.1, 'lp', 380, 0.8, 0.003, 0.025), 0, 0.9); d.add(o, nz(d, 0.2, 'bp', 2600, 0.6, 0.005, 0.05), 0, 0.25); return done(d, o, 0.6, 0.04); },
};

// ---------------------------------------------------------------- bullet impacts
export const IMPACT = {
  dust(d) { const o = d.buf(0.3); d.add(o, nz(d, 0.08, 'bp', 2500 * d.j(0.2), 1.2, 0.0004, 0.01), 0, 1.4); d.add(o, nz(d, 0.1, 'lp', 800, 0.8, 0.001, 0.02), 0, 0.9); d.add(o, d.grains(0.28, { count: 12, fLo: 1500, fHi: 5000, q: 4, tauLo: 0.003, tauHi: 0.012, t0: 0.03, t1: 0.28 }), 0, 0.4); return done(d, o, 0.6, 0.03); },
  drywall(d) { const o = d.buf(0.26); d.add(o, nz(d, 0.12, 'bp', 620 * d.j(0.2), 1.3, 0.0006, 0.022), 0, 1.5); d.add(o, thud(d, 150, 85, 0.02), 0, 0.6); d.add(o, d.grains(0.24, { count: 14, fLo: 700, fHi: 3000, q: 2, tauLo: 0.004, tauHi: 0.02 }), 0.01, 0.4); return done(d, o, 0.55, 0.03); },
  wood(d) { const o = d.buf(0.25); const f = 520 * d.j(0.2); d.add(o, d.partials(0.15, [f, f * 1.7, f * 2.6], [0.025, 0.018, 0.01], [1, 0.6, 0.3]), 0, 1); d.add(o, click(d, 3000, 0.004), 0, 0.9); d.add(o, d.grains(0.2, { count: 8, fLo: 1500, fHi: 5000, q: 4, tauLo: 0.003, tauHi: 0.01 }), 0.01, 0.4); return done(d, o, 0.58, 0.03); },
  spark(d) { const o = d.buf(0.45); const f = 3100 * d.j(0.25); d.add(o, d.partials(0.45, [f, f * 1.41, f * 2.13, f * 2.94], [0.11, 0.08, 0.06, 0.04], [1, 0.7, 0.5, 0.3]), 0, 0.7); d.add(o, click(d, 4500, 0.003), 0, 1.2); const z = d.sine(0.12, 6500, 2200, 0.03); d.env(z, 0.001, 0.03); d.add(o, z, 0, 0.35); return done(d, o, 0.6, 0.05); },
  glass(d) { const o = d.buf(0.3); d.add(o, click(d, 5000, 0.003), 0, 1.2); d.add(o, d.grains(0.28, { count: 14, fLo: 4500, fHi: 11000, tauLo: 0.01, tauHi: 0.045, tonal: true, bias: 2 }), 0, 0.7); return done(d, o, 0.5, 0.04); },
  fabric(d) { const o = d.buf(0.18); d.add(o, nz(d, 0.14, 'lp', 850 * d.j(0.2), 0.8, 0.002, 0.03), 0, 1.4); d.add(o, nz(d, 0.1, 'bp', 2400, 0.7, 0.004, 0.025), 0, 0.3); return done(d, o, 0.4, 0.03); },
  dirt(d) { const o = d.buf(0.3); d.add(o, nz(d, 0.12, 'lp', 330 * d.j(0.2), 0.8, 0.002, 0.03), 0, 1.5); d.add(o, d.grains(0.28, { count: 16, fLo: 1500, fHi: 5500, q: 3, tauLo: 0.003, tauHi: 0.012, t0: 0.02, t1: 0.28, bias: 1 }), 0, 0.4); return done(d, o, 0.5, 0.04); },
  blood(d) { const o = d.buf(0.22); const n = d.white(0.2), a = d.filt(n, 'bp', 700 * d.j(0.2), 3, 1500, 0), b = d.filt(n, 'lp', 400, 0.8); for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.8 + b[i]; d.env(a, 0.003, 0.035); d.add(o, a, 0, 1); d.add(o, thud(d, 140, 70, 0.025), 0, 0.8); return done(d, o, 0.5, 0.03); },
};

// ---------------------------------------------------------------- loops (seamless)
export const LOOPS = {
  drone(d) { // electric motor whine, pitch follows speed via playbackRate
    const L = 1.0, sr = d.sr, o = d.buf(L);
    for (let i = 0; i < o.length; i++) { const t = i / sr; const am = 0.75 + 0.25 * Math.sin(2 * Math.PI * 37 * t); o[i] = (((t * 140) % 1) * 2 - 1) * 0.5 * am + Math.sin(2 * Math.PI * 280 * t) * 0.3 + Math.sin(2 * Math.PI * 843 * t) * 0.12 * am; }
    const x = d.filt(o, 'lp', 2600, 0.8);
    const g = d.seamless(d.filt(d.white(L + 0.2), 'bp', 2400, 2.5), L, 0.2); for (let i = 0; i < x.length; i++) x[i] += g[i] * 0.35 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 37 * i / sr));
    return d.norm(x, 0.5);
  },
  thermal(d) {
    const L = 2.0, X = 0.4, sec = L + X, sr = d.sr; const h = d.filt(d.white(sec), 'hp', 2400, 0.7), wb = d.wobble(sec, 45);
    for (let i = 0; i < h.length; i++) h[i] *= 0.55 + 0.45 * wb[i];
    d.add(h, d.grains(sec, { count: 420, fLo: 2500, fHi: 9500, q: 5, tauLo: 0.001, tauHi: 0.006, bias: 1 }), 0, 0.5);
    d.add(h, d.filt(d.white(sec), 'bp', 300, 0.8), 0, 1.4);
    return d.norm(d.seamless(h, L, X), 0.6);
  },
  jammer(d) {
    const L = 1.0, sr = d.sr, o = d.buf(L);
    for (let i = 0; i < o.length; i++) { const t = i / sr; o[i] = (((t * 60) % 1) * 2 - 1) * 0.6 + Math.sin(2 * Math.PI * 2400 * t + 3 * Math.sin(2 * Math.PI * 4 * t)) * 0.1 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 8 * t)); }
    return d.norm(d.filt(o, 'lp', 1500, 0.9), 0.4);
  },
  alarm(d) {
    const L = 1.0, sr = d.sr, o = d.buf(L);
    for (let i = 0; i < o.length; i++) { const t = i / sr; const seg = t < 0.26 ? 960 : (t >= 0.5 && t < 0.76) ? 770 : 0; if (seg) { const u = t < 0.26 ? t : t - 0.5; const e = Math.min(1, u / 0.008) * Math.min(1, (0.26 - u) / 0.02); o[i] = (Math.sin(2 * Math.PI * seg * t) > 0 ? 1 : -1) * e; } }
    return d.norm(d.filt(o, 'lp', 3200, 0.8), 0.5);
  },
  scanner_hum(d) {
    const L = 2.0, sr = d.sr, o = d.buf(L);
    for (let i = 0; i < o.length; i++) { const t = i / sr; const am = 0.6 + 0.4 * Math.sin(2 * Math.PI * 2 * t); o[i] = (Math.sin(2 * Math.PI * 110 * t) * 0.6 + Math.sin(2 * Math.PI * 220 * t) * 0.3) * am + Math.sin(2 * Math.PI * 1760 * t) * 0.05 * (1 - am); }
    return d.norm(o, 0.4);
  },
};

// Deterministic synthesis of one variation of a sound. Returns Float32Array or null.
export function renderSound(name, variation, sr) {
  const fn = recipeFor(name);
  if (!fn) return null;
  let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return fn(new Dsp(sr, (h ^ (variation * 7919 + 13)) | 0));
}

// Number of pre-rendered variations per family.
export function variations(name) {
  if (name.startsWith('shot_')) return 3;
  if (name.startsWith('shotfar_')) return 2;
  if (name.startsWith('step_')) return 4;
  if (name.startsWith('imp_')) return 3;
  if (name.startsWith('ui_') || name.startsWith('st_') || name.startsWith('loop_')) return 1;
  if (/casing|glass_break|drywall_break|wood_break|grenade_bounce|melee_hit|land/.test(name)) return 3;
  return 1;
}

// Resolve a buffer name to its recipe. Returns null for unknown names.
export function recipeFor(name) {
  if (name.startsWith('shot_')) { const sup = name.endsWith('_s'); const key = name.slice(5, sup ? -2 : undefined); const p = SHOT[key]; return p ? (d) => genShot(d, p, sup) : null; }
  if (name.startsWith('shotfar_')) { const c = name.slice(8); return FAR[c] ? (d) => genFar(d, c) : null; }
  if (name.startsWith('step_')) return STEP[name.slice(5)] || null;
  if (name.startsWith('imp_')) return IMPACT[name.slice(4)] || null;
  if (name.startsWith('loop_')) return LOOPS[name.slice(5)] || null;
  return RECIPES[name] || null;
}

export function allNames() {
  const out = [];
  for (const k of Object.keys(SHOT)) { out.push('shot_' + k); if (!SHOT[k].launcher) out.push('shot_' + k + '_s'); }
  for (const k of Object.keys(FAR)) out.push('shotfar_' + k);
  for (const k of Object.keys(STEP)) out.push('step_' + k);
  for (const k of Object.keys(IMPACT)) out.push('imp_' + k);
  for (const k of Object.keys(LOOPS)) out.push('loop_' + k);
  for (const k of Object.keys(RECIPES)) out.push(k);
  return out;
}
