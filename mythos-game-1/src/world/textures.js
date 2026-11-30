// Procedural PBR texture synthesis. Every surface in the station is painted
// here at load time: albedo + height (converted to a normal map) + roughness.
// No image assets are shipped with the game.

import * as THREE from 'three';
import { RNG } from '../core/rng.js';

function canvas(size, h = size) {
  const c = document.createElement('canvas'); c.width = size; c.height = h; return c;
}

// Tileable value-noise FBM field, returned as Float32Array in [0,1].
function fbmField(size, seed, basePeriod = 4, octaves = 5) {
  const out = new Float32Array(size * size);
  const hash = (x, y, s) => {
    let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  let amp = 0.5, period = basePeriod, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cell = size / period;
    for (let y = 0; y < size; y++) {
      const fy = y / cell, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x / cell, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const a = hash(x0 % period, y0 % period, seed + o), b = hash((x0 + 1) % period, y0 % period, seed + o);
        const c = hash(x0 % period, (y0 + 1) % period, seed + o), d = hash((x0 + 1) % period, (y0 + 1) % period, seed + o);
        out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amp; amp *= 0.5; period *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function fillFromField(ctx, size, fn) {
  const img = ctx.createImageData(size, size), d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = fn(i);
    if (typeof v === 'number') { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
    else { d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; }
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function heightToNormal(hc, strength) {
  const size = hc.width, src = hc.getContext('2d').getImageData(0, 0, size, size).data;
  const out = canvas(size), ctx = out.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  const H = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * size + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function finish(set, renderer, normalStrength) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mk = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mk(set.color, true), normalMap: mk(heightToNormal(set.height, normalStrength), false), roughnessMap: mk(set.rough, false) };
}

// A painter gets three synced 2D contexts and a helper that draws the same
// primitive into albedo / height / roughness with different shades.
function makeSet(size, seed, paint) {
  const color = canvas(size), height = canvas(size), rough = canvas(size);
  const C = color.getContext('2d'), Hc = height.getContext('2d'), R = rough.getContext('2d');
  const rng = new RNG(seed);
  const g = (v) => { const n = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${n},${n},${n})`; };
  const api = {
    size, rng, C, H: Hc, R, g,
    // rect in all channels; null skips a channel. Wraps are ignored (painters stay in bounds).
    rect(x, y, w, h, c, hgt, r, alpha = 1) {
      if (c != null) { C.globalAlpha = alpha; C.fillStyle = typeof c === 'string' ? c : g(c); C.fillRect(x, y, w, h); C.globalAlpha = 1; }
      if (hgt != null) { Hc.fillStyle = g(hgt); Hc.fillRect(x, y, w, h); }
      if (r != null) { R.globalAlpha = alpha; R.fillStyle = g(r); R.fillRect(x, y, w, h); R.globalAlpha = 1; }
    },
    circle(x, y, rad, c, hgt, r) {
      for (const [ctx, v] of [[C, c], [Hc, hgt], [R, r]]) {
        if (v == null) continue; ctx.fillStyle = typeof v === 'string' ? v : g(v); ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
      }
    },
    // groove: recessed seam with a soft highlight edge
    seam(x, y, w, h) {
      api.rect(x, y, w, h, 0.09, 0.12, 0.85);
      C.globalAlpha = 0.25; C.fillStyle = '#fff';
      if (w > h) C.fillRect(x, y + h, w, 1); else C.fillRect(x + w, y, 1, h);
      C.globalAlpha = 1;
    },
    scratches(n, len, alpha) {
      for (let i = 0; i < n; i++) {
        const x = rng.range(0, size), y = rng.range(0, size), a = rng.range(0, 6.28), l = rng.range(len * 0.3, len);
        for (const [ctx, col] of [[C, `rgba(235,240,245,${alpha})`], [R, `rgba(40,40,40,${alpha * 1.6})`]]) {
          ctx.strokeStyle = col; ctx.lineWidth = rng.range(0.5, 1.4); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
        }
      }
    },
    grime(n, rad, alpha) {
      for (let i = 0; i < n; i++) {
        const x = rng.range(0, size), y = rng.range(0, size), r = rng.range(rad * 0.4, rad);
        for (const [ctx, col] of [[C, '20,16,12'], [R, '255,255,255']]) {
          const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, `rgba(${col},${alpha})`); gr.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
    },
  };
  paint(api);
  return { color, height, rough };
}

function baseMetal(a, tone, contrast, seed) {
  const { size } = a, n = fbmField(size, seed, 4, 5), fine = fbmField(size, seed + 7, 32, 3);
  fillFromField(a.C, size, (i) => (tone + (n[i] - 0.5) * contrast + (fine[i] - 0.5) * contrast * 0.6) * 255);
  fillFromField(a.H, size, (i) => 128 + (fine[i] - 0.5) * 14);
  fillFromField(a.R, size, (i) => (0.5 + (n[i] - 0.5) * 0.5 + (fine[i] - 0.5) * 0.25) * 255);
}

export function buildTextures(renderer) {
  const S = 512, tex = {};

  // --- wall panels: one repeat = 3 m x 3 m ---------------------------------
  tex.wall = finish(makeSet(S, 11, (a) => {
    baseMetal(a, 0.6, 0.12, 3);
    const rows = [[0, 150], [150, 210], [360, 152]];
    rows.forEach(([y, h], ri) => {
      const cols = ri === 1 ? 1 : ri === 0 ? 2 : 3, cw = S / cols;
      for (let c = 0; c < cols; c++) {
        const x = c * cw, shade = 0.52 + a.rng.range(-0.07, 0.09);
        a.rect(x + 3, y + 3, cw - 6, h - 6, shade, 0.56 + a.rng.range(-0.04, 0.04), 0.42 + a.rng.range(0, 0.25), 0.55);
        a.seam(x, y, 3, h); a.seam(x, y, cw, 3);
        for (const [bx, by] of [[x + 12, y + 12], [x + cw - 12, y + 12], [x + 12, y + h - 12], [x + cw - 12, y + h - 12]]) a.circle(bx, by, 3.2, 0.36, 0.78, 0.3);
        if (ri === 1) {
          // recessed service inset with louvres
          a.rect(x + 60, y + 40, 150, 120, 0.4, 0.38, 0.7);
          for (let l = 0; l < 9; l++) a.rect(x + 68, y + 50 + l * 12, 134, 5, 0.2, 0.22, 0.8);
          a.rect(x + 300, y + 60, 150, 6, 0.75, 0.62, 0.35); a.rect(x + 300, y + 76, 90, 6, 0.3, 0.6, 0.4);
          a.rect(x + 300, y + 130, 60, 34, 0.33, 0.46, 0.6);
        }
        if (ri === 2 && c === 1) { for (let s = 0; s < 6; s++) a.rect(x + 30 + s * 18, y + 60, 8, 40, 0.24, 0.3, 0.8); }
      }
    });
    // rain-like drip streaks and wear
    for (let i = 0; i < 26; i++) {
      const x = a.rng.range(0, S), y = a.rng.pick([150, 360, 0]) + 4, l = a.rng.range(30, 130);
      const gr = a.C.createLinearGradient(0, y, 0, y + l);
      gr.addColorStop(0, 'rgba(18,14,10,0.34)'); gr.addColorStop(1, 'rgba(18,14,10,0)');
      a.C.fillStyle = gr; a.C.fillRect(x, y, a.rng.range(2, 7), l);
    }
    a.scratches(70, 46, 0.1); a.grime(16, 90, 0.16);
  }), renderer, 2.2);

  // --- floor plating: one repeat = 3 m x 3 m (2x2 plates) -------------------
  tex.floor = finish(makeSet(S, 23, (a) => {
    baseMetal(a, 0.5, 0.14, 9);
    const P = S / 2;
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
      const x = px * P, y = py * P, tread = (px + py) % 2 === 0;
      a.rect(x + 4, y + 4, P - 8, P - 8, 0.46 + a.rng.range(-0.05, 0.05), 0.55, 0.5, 0.5);
      if (tread) {
        for (let ty = 0; ty < 12; ty++) for (let tx = 0; tx < 12; tx++) {
          const cx = x + 22 + tx * 19 + (ty % 2) * 9, cy = y + 22 + ty * 19;
          if (cx > x + P - 16) continue;
          a.C.save(); a.H.save(); a.C.translate(cx, cy); a.H.translate(cx, cy);
          const rot = (tx + ty) % 2 ? 0.78 : -0.78; a.C.rotate(rot); a.H.rotate(rot);
          a.C.fillStyle = a.g(0.58); a.C.fillRect(-6, -1.6, 12, 3.2); a.H.fillStyle = a.g(0.82); a.H.fillRect(-6, -1.6, 12, 3.2);
          a.C.restore(); a.H.restore();
        }
      } else {
        a.rect(x + 28, y + 28, P - 56, P - 56, 0.42, 0.5, 0.36, 0.7);
        a.seam(x + 28, y + 28, P - 56, 2); a.seam(x + 28, y + P - 30, P - 56, 2); a.seam(x + 28, y + 28, 2, P - 56); a.seam(x + P - 30, y + 28, 2, P - 56);
      }
      a.seam(x, y, P, 4); a.seam(x, y, 4, P);
      for (const [bx, by] of [[x + 14, y + 14], [x + P - 14, y + 14], [x + 14, y + P - 14], [x + P - 14, y + P - 14]]) a.circle(bx, by, 4, 0.3, 0.8, 0.3);
    }
    a.scratches(160, 70, 0.12); a.grime(22, 110, 0.22);
  }), renderer, 2.6);

  // --- ceiling: dark acoustic panels ----------------------------------------
  tex.ceil = finish(makeSet(S, 31, (a) => {
    baseMetal(a, 0.34, 0.08, 15);
    const P = S / 4;
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      const x = px * P, y = py * P;
      a.seam(x, y, P, 3); a.seam(x, y, 3, P);
      if ((px + py) % 3 === 0) for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) a.circle(x + 20 + i * 14.5, y + 20 + j * 14.5, 3, 0.1, 0.15, 0.9);
      else if ((px * 3 + py) % 4 === 1) for (let l = 0; l < 6; l++) a.rect(x + 16, y + 20 + l * 15, P - 32, 6, 0.14, 0.2, 0.85);
    }
    a.grime(10, 120, 0.2);
  }), renderer, 2.0);

  // --- generic painted hull metal for props (tinted by vertex colour) -------
  tex.hull = finish(makeSet(256, 41, (a) => {
    baseMetal(a, 0.72, 0.1, 21);
    a.seam(0, 0, 256, 2); a.seam(0, 0, 2, 256); a.seam(0, 128, 256, 2);
    for (const [bx, by] of [[10, 10], [246, 10], [10, 118], [246, 118], [10, 138], [246, 138], [10, 246], [246, 246]]) a.circle(bx, by, 2.6, 0.45, 0.8, 0.3);
    a.scratches(60, 40, 0.14); a.grime(8, 70, 0.14);
    // chipped edges
    for (let i = 0; i < 40; i++) a.rect(a.rng.range(0, 256), a.rng.pick([2, 126, 130, 250]) + a.rng.range(-2, 2), a.rng.range(3, 16), a.rng.range(1, 3), 0.86, null, 0.25, 0.7);
  }), renderer, 1.8);

  // --- open grating -----------------------------------------------------------
  tex.grate = finish(makeSet(256, 53, (a) => {
    baseMetal(a, 0.3, 0.08, 33);
    a.rect(0, 0, 256, 256, 0.05, 0.05, 0.9);
    const n = 8, p = 256 / n;
    for (let i = 0; i < n; i++) {
      a.rect(i * p, 0, 7, 256, 0.42, 0.8, 0.4); a.rect(0, i * p, 256, 5, 0.36, 0.65, 0.45);
    }
    a.rect(0, 0, 256, 10, 0.5, 0.9, 0.4); a.rect(0, 0, 10, 256, 0.5, 0.9, 0.4);
    a.scratches(40, 30, 0.12);
  }), renderer, 3.2);

  // --- hazard stripes ---------------------------------------------------------
  tex.hazard = finish(makeSet(256, 61, (a) => {
    baseMetal(a, 0.6, 0.06, 39);
    a.C.fillStyle = '#c99a1c'; a.C.fillRect(0, 0, 256, 256);
    a.C.fillStyle = '#16140f';
    for (let i = -4; i < 8; i++) { a.C.beginPath(); a.C.moveTo(i * 64, 0); a.C.lineTo(i * 64 + 32, 0); a.C.lineTo(i * 64 + 32 + 256, 256); a.C.lineTo(i * 64 + 256, 256); a.C.fill(); }
    a.scratches(80, 50, 0.18); a.grime(10, 70, 0.3);
  }), renderer, 1.2);

  return tex;
}

// ---------------------------------------------------------------------------
// Soft radial sprite used by particles and glows.
export function makeSpriteTexture(kind = 'soft') {
  const c = canvas(64), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (kind === 'soft') { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  else if (kind === 'spark') { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { g.addColorStop(0, 'rgba(255,255,255,0.7)'); g.addColorStop(0.6, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  if (kind === 'smoke') {
    // break up the disc so smoke puffs are not perfect circles
    const rng = new RNG(5);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) { const x = rng.range(4, 60), y = rng.range(4, 60), r = rng.range(3, 9); const gg = ctx.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, 'rgba(0,0,0,0.35)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gg; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------------------
// Sign atlas: room labels and wayfinding text baked into one texture.
export class SignAtlas {
  constructor(cols = 4, rows = 16) {
    this.cols = cols; this.rows = rows; this.canvas = canvas(1024); this.ctx = this.canvas.getContext('2d');
    this.count = 0; this.cache = new Map();
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
  }
  // returns uv rect [u0, v0, u1, v1]
  label(text, sub = '') {
    const key = text + '|' + sub;
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.count >= this.cols * this.rows) return this.cache.values().next().value;
    const cw = 1024 / this.cols, ch = 1024 / this.rows, cx = (this.count % this.cols) * cw, cy = Math.floor(this.count / this.cols) * ch;
    const c = this.ctx; this.count++;
    c.save(); c.translate(cx, cy);
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(6, 8, 5, ch - 16);
    c.fillStyle = '#fff'; c.textBaseline = 'middle';
    let fs = 30; c.font = `700 ${fs}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
    while (c.measureText(text).width > cw - 34 && fs > 12) { fs -= 2; c.font = `700 ${fs}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`; }
    c.fillText(text, 20, sub ? ch * 0.38 : ch * 0.52);
    if (sub) { c.globalAlpha = 0.7; c.font = '500 13px "Segoe UI", Arial, sans-serif'; c.fillText(sub, 21, ch * 0.76); }
    c.restore();
    const uv = [cx / 1024, 1 - (cy + ch) / 1024, (cx + cw) / 1024, 1 - cy / 1024];
    this.cache.set(key, uv); this.texture.needsUpdate = true;
    return uv;
  }
}

// ---------------------------------------------------------------------------
// Animated monitor feeds shared by every decorative screen on a deck.
export class ScreenFeeds {
  constructor(accent = '#39d5ff') {
    this.accent = accent; this.feeds = []; this.t = 0; this.next = 0;
    for (const kind of ['code', 'wave', 'alert', 'schematic']) {
      const c = canvas(256, 160), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.feeds.push({ kind, c, ctx: c.getContext('2d'), tex, lines: [], phase: Math.random() * 10 });
    }
    for (const f of this.feeds) this.draw(f);
  }
  texture(i) { return this.feeds[i % this.feeds.length].tex; }
  update(dt) {
    this.t += dt; this.acc = (this.acc || 0) + dt;
    if (this.acc < 0.09) return;
    this.acc = 0; const f = this.feeds[this.next++ % this.feeds.length]; this.draw(f);
  }
  draw(f) {
    const { ctx: c } = f, W = 256, H = 160, t = this.t;
    c.fillStyle = '#02070a'; c.fillRect(0, 0, W, H);
    c.strokeStyle = this.accent; c.fillStyle = this.accent; c.lineWidth = 1.5; c.font = '11px monospace'; c.textBaseline = 'top';
    if (f.kind === 'code') {
      if (f.lines.length > 11) f.lines.shift();
      let s = ''; const n = 6 + Math.floor(Math.random() * 22);
      for (let i = 0; i < n; i++) s += '0123456789ABCDEF:. '[Math.floor(Math.random() * 19)];
      f.lines.push(s);
      f.lines.forEach((l, i) => { c.globalAlpha = 0.35 + 0.65 * (i / f.lines.length); c.fillText(l, 8, 8 + i * 12.5); });
      c.globalAlpha = 1;
    } else if (f.kind === 'wave') {
      c.globalAlpha = 0.25; for (let x = 0; x < W; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y < H; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.globalAlpha = 1; c.beginPath();
      for (let x = 0; x <= W; x += 3) { const y = H / 2 + Math.sin(x * 0.05 + t * 4) * 28 * Math.sin(x * 0.011 + t) + Math.sin(x * 0.21 + t * 9) * 6; x ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.fillText('SIG ' + (40 + Math.sin(t) * 12).toFixed(2) + ' kHz', 8, 8);
    } else if (f.kind === 'alert') {
      const on = Math.floor(t * 2) % 2 === 0; c.fillStyle = on ? '#ff3020' : '#5a1008'; c.strokeStyle = c.fillStyle;
      c.beginPath(); c.moveTo(128, 22); c.lineTo(176, 104); c.lineTo(80, 104); c.closePath(); c.lineWidth = 6; c.stroke();
      c.fillRect(124, 48, 8, 30); c.fillRect(124, 86, 8, 8);
      c.font = '700 15px monospace'; c.textAlign = 'center'; c.fillText('ECHO OVERRIDE ACTIVE', 128, 122); c.textAlign = 'left';
    } else {
      c.globalAlpha = 0.8; c.beginPath(); c.arc(128, 80, 52, 0, 6.283); c.stroke(); c.beginPath(); c.arc(128, 80, 30, t, t + 4.4); c.stroke();
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + t * 0.3; c.beginPath(); c.moveTo(128 + Math.cos(a) * 30, 80 + Math.sin(a) * 30); c.lineTo(128 + Math.cos(a) * 66, 80 + Math.sin(a) * 66); c.stroke(); c.fillRect(128 + Math.cos(a) * 66 - 3, 80 + Math.sin(a) * 66 - 3, 6, 6); }
      c.globalAlpha = 1; c.fillText('MERIDIAN STN // STRUCT', 8, 8);
    }
    // scanline pass
    c.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
    f.tex.needsUpdate = true;
  }
}
