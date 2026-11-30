// Numeric verification harness for the procedural audio engine (dev only).
// Open /tools/audio-test.html or run `node tools/audio-test.mjs`.
import { AudioEngine } from '../core/audio.js';
import { stats } from '../core/audio/dsp.js';
import { variations } from '../core/audio/sounds.js';

const lines = [];
const log = (s) => { lines.push(s); console.log('[t] ' + s); document.getElementById('out').textContent = lines.join('\n'); };
const f2 = (v, n = 3) => v.toFixed(n);
const problems = [];

async function run() {
  const a = new AudioEngine();
  // 1. everything must be a safe no-op before init
  a.setVolumes({ master: 0.5 }); a.setListener(0, 1, 0, 0, 0, -1, 0, 1, 0); a.setEnvironment({ indoor: 1 }); a.setDeaf(0.5); a.setDeaf(0);
  a.play('explosion', { x: 1, y: 1, z: 1 }); a.shot('ar_mid', { own: true }); a.step('wood', 1, { x: 0, y: 0, z: 0 }); a.impact('dust', {});
  a.loop('drone', {}).stop(); a.ui('click'); a.music('menu'); a.music(null); a.ambience('villa'); a.ambience(null); a.stinger('roundStart');
  log('pre-init calls: ok');

  const t0 = performance.now();
  const ok = await a.init({ noPrewarm: true });
  log(`init ok=${ok} state=${a.ctx && a.ctx.state} sr=${a.sr} initMs=${f2(a.initMs, 1)} (wall ${f2(performance.now() - t0, 1)})`);
  const sr = a.sr;

  // 2. every one-shot / loop recipe
  const names = a.soundNames();
  let renderMs = 0, count = 0, worst = ['', 0];
  const rows = {};
  for (const n of names) {
    const nv = variations(n);
    let agg = null;
    for (let v = 0; v < nv; v++) {
      const t = performance.now(); const x = a.renderRaw(n, v); const ms = performance.now() - t; renderMs += ms; count++;
      if (ms > worst[1]) worst = [n, ms];
      const s = stats(x, sr);
      if (s.nan) problems.push(n + ' NaN'); if (s.peak > 1.0001) problems.push(n + ' clips ' + f2(s.peak)); if (s.peak < 0.05 || s.rms < 0.002) problems.push(n + ' near-silent peak=' + f2(s.peak) + ' rms=' + f2(s.rms, 4));
      if (!agg) agg = s;
    }
    rows[n] = agg;
  }
  log(`one-shots+loops: ${names.length} names, ${count} buffers, synth total ${f2(renderMs, 0)} ms, slowest ${worst[0]} ${f2(worst[1], 1)} ms`);
  const fmt = (n) => { const s = rows[n]; return `${n.padEnd(20)} peak ${f2(s.peak, 2)} rms ${f2(s.rms)} dur ${f2(s.dur, 2)}s active ${f2(s.active, 2)}s bright ${String(Math.round(s.bright)).padStart(5)}Hz`; };
  const groups = { WEAPONS: n => n.startsWith('shot'), STEPS: n => n.startsWith('step_'), IMPACTS: n => n.startsWith('imp_'), LOOPS: n => n.startsWith('loop_'), UI: n => n.startsWith('ui_'), STINGERS: n => n.startsWith('st_') };
  const used = new Set();
  for (const [g, f] of Object.entries(groups)) { log('--- ' + g); for (const n of names) if (f(n)) { used.add(n); log(fmt(n)); } }
  log('--- ONE-SHOTS'); for (const n of names) if (!used.has(n)) log(fmt(n));

  // 3. weapons must be distinguishable from each other
  const keys = names.filter(n => n.startsWith('shot_') && !n.endsWith('_s'));
  let minD = Infinity, minPair = '';
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const p = rows[keys[i]], q = rows[keys[j]];
    const d = Math.hypot(Math.log2(p.bright / q.bright) * 2, Math.log2(p.active / q.active) * 2, Math.log2(p.rms / q.rms) * 2);
    if (d < minD) { minD = d; minPair = keys[i] + ' vs ' + keys[j]; }
  }
  log(`weapon distinctness: closest pair ${minPair} distance ${f2(minD, 2)} (feature space: log2 brightness / length / rms)`);
  if (minD < 0.12) problems.push('weapons too similar: ' + minPair);
  for (const k of keys) { const s = rows[k + '_s']; if (s && !(s.bright < rows[k].bright)) problems.push(k + ' suppressed not darker'); }

  // 4. music + ambience beds
  for (const n of a.trackNames()) {
    const t = performance.now(); const b = await a.renderTrack(n); const ms = performance.now() - t;
    if (!b) { problems.push(n + ' did not render'); continue; }
    const L = b.getChannelData(0), R = b.getChannelData(1), sL = stats(L, sr), sR = stats(R, sr);
    // loop seam: jump across the wrap vs. typical sample-to-sample step
    let step = 0; for (let i = 1; i < 4000; i++) step += Math.abs(L[i] - L[i - 1]); step /= 4000;
    const seam = Math.abs(L[0] - L[L.length - 1]);
    // level in 8 equal windows (checks it is not silent anywhere)
    const w = []; const wn = Math.floor(L.length / 8); for (let k = 0; k < 8; k++) { let e = 0; for (let i = k * wn; i < (k + 1) * wn; i++) e += L[i] * L[i]; w.push(Math.sqrt(e / wn)); }
    log(`${n.padEnd(16)} ${f2(b.duration, 2)}s render ${f2(ms, 0)}ms peak L ${f2(sL.peak, 2)} R ${f2(sR.peak, 2)} rms L ${f2(sL.rms)} R ${f2(sR.rms)} bright ${Math.round(sL.bright)}Hz seam ${f2(seam, 4)} (avg step ${f2(step, 4)}) windows ${w.map(v => f2(v, 3)).join(' ')}`);
    if (sL.nan || sR.nan) problems.push(n + ' NaN'); if (sL.peak > 1.0001 || sR.peak > 1.0001) problems.push(n + ' clips'); if (sL.rms < 0.002) problems.push(n + ' silent');
    if (Math.min(...w) < 0.0015) problems.push(n + ' has a silent section'); if (seam > Math.max(0.02, step * 12)) problems.push(n + ' loop seam ' + f2(seam, 4));
  }

  // 5. live burst through the real graph
  a.setVolumes({ master: 0.8, music: 0.5, sfx: 0.9, ui: 0.7 });
  a.setListener(0, 1.6, 0, 0, 0, -1, 0, 1, 0);
  a.music('menu'); a.ambience('villa'); a.setEnvironment({ indoor: 0.7 });
  const wk = ['ar_mid', 'ar_heavy', 'ar_light', 'smg_fast', 'smg_heavy', 'sg_pump', 'sg_semi', 'dmr', 'pistol', 'revolver', 'mpistol', 'launcher', 'bogus_gun'];
  const os = ['reload_magout', 'reload_magin', 'reload_bolt', 'glass_break', 'explosion', 'flash', 'hitmarker', 'headshot', 'wood_break', 'not_a_sound', 'not_a_sound', 'drywall_break', 'scan', 'casing'];
  const sf = ['concrete', 'wood', 'metal', 'tile', 'carpet', 'grass', 'gravel', 'lava'], im = ['dust', 'drywall', 'wood', 'spark', 'glass', 'fabric', 'dirt', 'blood', 'plasma'];
  let calls = 0;
  for (let i = 0; i < 70; i++) {
    const p = { x: Math.sin(i) * (3 + i), y: 1 + (i % 3), z: Math.cos(i * 1.7) * (3 + i * 2), occlusion: (i % 5) / 5 };
    switch (i % 5) {
      case 0: a.shot(wk[i % wk.length], { ...p, silent: i % 7 === 0 }); break;
      case 1: a.shot(wk[(i * 3) % wk.length], { own: true, silent: i % 11 === 0 }); break;
      case 2: a.play(os[i % os.length], i % 4 ? p : undefined); break;
      case 3: a.step(sf[i % sf.length], (i % 10) / 10, p); break;
      default: a.impact(im[i % im.length], p);
    }
    calls++;
  }
  for (const n of ['hover', 'click', 'back', 'confirm', 'error', 'tick', 'equip', 'nope']) a.ui(n);
  for (const n of ['roundStart', 'prep', 'roundWin', 'roundLose', 'matchWin', 'matchLose', 'plant', 'defuse', 'lastTen', 'eliminated', 'nope']) a.stinger(n);
  const hs = ['drone', 'thermal', 'jammer', 'alarm', 'scanner_hum', 'nope'].map((n, i) => a.loop(n, i % 2 ? { x: 2, y: 1, z: -3 } : {}));
  hs[0].set({ x: 4, y: 0.2, z: 1, vol: 0.8, pitch: 1.3, occlusion: 0.5 });
  a.setDeaf(1);
  const d0 = a.debug();
  log(`burst: ${calls} calls -> voices ${d0.voices}/${d0.chains} chains, stolen ${d0.stolen}, dropped ${d0.dropped}, loops ${d0.loops}, ctx ${d0.state}`);
  if (d0.chains > 32) problems.push('voice cap exceeded: ' + d0.chains);
  await new Promise(r => setTimeout(r, 900));
  a.setDeaf(0); for (const h of hs) h.stop(); hs[0].set({ vol: 1 });
  a.setEnvironment({ indoor: 0 }); a.music('action'); a.ambience('range');
  await new Promise(r => setTimeout(r, 2600));
  const d1 = a.debug();
  log(`after 3.5s: voices ${d1.voices}, loops ${d1.loops}, music ${d1.music}, ambience ${d1.ambience}, ctx time ${f2(a.ctx.currentTime, 2)}s`);
  a.music(null); a.ambience(null);
  // 6. prewarm cost when spread over idle slices
  const b = new AudioEngine(); const tp = performance.now(); await b.init(); 
  // measure main-thread stalls while the worker pre-renders everything
  let maxGap = 0, lastT = performance.now(); const gi = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - lastT - 10); lastT = n; }, 10);
  await new Promise(r => { const iv = setInterval(() => { if (b.prewarmed) { clearInterval(iv); r(); } }, 25); setTimeout(() => { clearInterval(iv); r(); }, 12000); });
  clearInterval(gi);
  log(`second engine: init ${f2(b.initMs, 1)} ms, prewarm (${b._worker === null ? 'worker' : 'main-thread slices'}) of ${b.buffers.size} sounds done after ${f2(performance.now() - tp, 0)} ms wall, worst main-thread stall ${f2(maxGap, 0)} ms`);
  if (!b.prewarmed) problems.push('prewarm did not finish');
  const tm = performance.now(); const mb = await b._track('music_menu'); log(`menu music ready ${f2(performance.now() - tp, 0)} ms after init (awaited ${f2(performance.now() - tm, 0)} ms more), sr ${mb && mb.sampleRate}`);
  log(problems.length ? 'PROBLEMS: ' + problems.join('; ') : 'ALL CHECKS PASSED');
  window.__report = lines; window.__problems = problems;
}
run().catch(e => { console.error(e); log('HARNESS ERROR ' + (e && e.stack || e)); window.__err = String(e); }).finally(() => { window.__ready = true; });
