// Performance overlay (FPS, frame-time graph, renderer counters, memory) and the
// automated benchmark recorder.
export class PerfOverlay {
  constructor(root) {
    const e = this.el = document.createElement('div'); e.className = 'perf'; root.appendChild(e);
    this.text = document.createElement('div'); e.appendChild(this.text);
    this.cv = document.createElement('canvas'); this.cv.width = 240; this.cv.height = 60; e.appendChild(this.cv);
    this.x = this.cv.getContext('2d');
    this.buf = new Float32Array(240); this.i = 0; this.n = 0; this.acc = 0; this.frames = 0; this.fps = 0; this.avg = 0; this.avgN = 0; this.avgSum = 0; this.t = 0; this.on = false; this.worst = 0;
  }
  setVisible(v) { this.on = v; this.el.classList.toggle('on', v); }
  frame(ms, app) {
    this.buf[this.i] = ms; this.i = (this.i + 1) % 240; if (this.n < 240) this.n++;
    this.acc += ms; this.frames++; if (ms > this.worst) this.worst = ms;
    if (this.acc >= 500) {
      this.fps = this.frames * 1000 / this.acc; this.avgSum += this.fps; this.avgN++; this.avg = this.avgSum / this.avgN;
      if (this.avgN > 240) { this.avgSum = this.avg * 60; this.avgN = 60; }
      this.acc = 0; this.frames = 0;
      if (this.on) this.draw(app);
      this.worst = 0;
    }
  }
  draw(app) {
    const s = app.engine.stats, g = app.game, mem = performance.memory;
    const net = app.net && app.net.connected ? `\nPING   ${app.net.ping | 0} ms   ${app.net.transport || ''}` : '';
    this.text.innerHTML = `FPS    <b>${this.fps.toFixed(0)}</b>   AVG ${this.avg.toFixed(0)}\nFRAME  ${(1000 / Math.max(1, this.fps)).toFixed(1)} ms   WORST ${this.worst.toFixed(1)}\nDRAW   ${s.calls}   TRIS ${(s.tris / 1000).toFixed(0)}k\nRES    ${s.w}x${s.h} (${Math.round(app.engine.dynScale * 100)}%)\nOBJ    ${g && g.sim ? g.sim.soldiers.length + g.sim.entities.length : 0}   PART ${g && g.fx ? g.fx.activeParticles : 0}\nCPU    sim ${g && g.prof ? g.prof.sim.toFixed(2) : 0}  view ${g && g.prof ? g.prof.view.toFixed(2) : 0}  draw ${g && g.prof ? g.prof.render.toFixed(2) : 0} ms\nGEO    ${s.geoms}   TEX ${s.textures}${mem ? `\nHEAP   ${(mem.usedJSHeapSize / 1048576).toFixed(0)} / ${(mem.totalJSHeapSize / 1048576).toFixed(0)} MB` : ''}${net}`;
    const x = this.x, W = 240, H = 60; x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(125,255,168,0.35)'; x.beginPath(); x.moveTo(0, H - 16.7 * 1.5); x.lineTo(W, H - 16.7 * 1.5); x.stroke();
    x.strokeStyle = 'rgba(255,179,71,0.3)'; x.beginPath(); x.moveTo(0, H - 33.3 * 1.5); x.lineTo(W, H - 33.3 * 1.5); x.stroke();
    for (let k = 0; k < this.n; k++) { const v = this.buf[(this.i - this.n + k + 240) % 240]; x.fillStyle = v > 34 ? '#ff5a4a' : v > 18 ? '#ffb347' : '#7dffa8'; const h = Math.min(H, v * 1.5); x.fillRect(k, H - h, 1, h); }
  }
}

export class Benchmark {
  constructor(seconds = 40, warm = 4) { this.seconds = seconds; this.warm = warm; this.t = 0; this.ms = []; this.calls = 0; this.tris = 0; this.n = 0; this.particles = 0; this.scaleMin = 1; this.done = false; this.onDone = null; }
  sample(ms, game) {
    if (this.done || ms === undefined) return;
    this.t += ms / 1000;
    if (this.t < this.warm) return;
    this.ms.push(ms); const s = game.engine.stats; this.calls += s.calls; this.tris += s.tris; this.n++;
    this.particles = Math.max(this.particles, game.fx.activeParticles); this.scaleMin = Math.min(this.scaleMin, game.engine.dynScale);
    if (this.t >= this.warm + this.seconds) { this.done = true; if (this.onDone) this.onDone(this.result(game)); }
  }
  get left() { return Math.max(0, Math.ceil(this.warm + this.seconds - this.t)); }
  result(game) {
    const a = this.ms.slice().sort((p, q) => p - q), n = a.length || 1;
    const sum = a.reduce((p, q) => p + q, 0), avgMs = sum / n;
    const worst1 = a.slice(Math.floor(n * 0.99)); const low1 = worst1.reduce((p, q) => p + q, 0) / (worst1.length || 1);
    let gpu = 'unknown GPU';
    try { const gl = game.engine.gl, ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); } catch (e) { /* ignore */ }
    return {
      avg: Math.round(1000 / avgMs), low1: Math.round(1000 / low1), min: Math.round(1000 / a[n - 1]), frameAvg: avgMs.toFixed(1), frameMax: a[n - 1].toFixed(1), frames: n,
      calls: Math.round(this.calls / Math.max(1, this.n)), tris: Math.round(this.tris / Math.max(1, this.n) / 1000) + 'k', particles: this.particles, scaleMin: this.scaleMin,
      preset: game.settings.g.preset, res: game.engine.stats.w + 'x' + game.engine.stats.h, seconds: this.seconds, gpu,
    };
  }
}
