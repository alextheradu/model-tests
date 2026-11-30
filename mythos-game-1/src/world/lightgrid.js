// Baked irradiance grid.
//
// Dozens of real-time lights per deck would be far too slow in a forward
// renderer, so static lighting is flood-filled on the CPU into a low-res 2D
// texture (0.75 m texels). Light propagates along walkable space, so it bends
// softly around corners like bounce light and never leaks through walls.
// Every lit material samples the grid by world XZ in its fragment shader
// (see materials.js). Two grids are kept, "emergency power" and "main power",
// and blended with a uniform so restoring power is a smooth, deck-wide event.

import * as THREE from 'three';
import { TILE, LIGHT_SUB, T_SOLID } from '../core/config.js';

export class LightGrid {
  constructor(layout) {
    this.gw = layout.W * LIGHT_SUB; this.gh = layout.H * LIGHT_SUB; this.texel = TILE / LIGHT_SUB;
    const { gw, gh } = this;
    this.solid = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const tx = Math.floor(x / LIGHT_SUB), ty = Math.floor(y / LIGHT_SUB);
      this.solid[y * gw + x] = layout.tiles[ty * layout.W + tx] === T_SOLID ? 1 : 0;
    }
    // openness: fraction of open texels nearby, used as a cheap baked AO term
    this.open = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let n = 0, c = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; c++;
        if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && !this.solid[yy * gw + xx]) n++;
      }
      this.open[y * gw + x] = n / c;
    }
    this.dist = new Float32Array(gw * gh);
    this.stamp = new Int32Array(gw * gh); this.stampId = 0;
  }

  // lights: [{x, z, color: THREE.Color, intensity, radius}]
  bake(lights, ambient = [0.012, 0.014, 0.018]) {
    const { gw, gh, solid, texel } = this, data = new Float32Array(gw * gh * 3);
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    for (const L of lights) {
      const sx = Math.floor(L.x / texel), sy = Math.floor(L.z / texel);
      if (sx < 0 || sy < 0 || sx >= gw || sy >= gh) continue;
      let start = sy * gw + sx;
      if (solid[start]) {     // nudge sources embedded in a wall to the nearest open texel
        let found = -1;
        for (let r = 1; r <= 2 && found < 0; r++) for (let dy = -r; dy <= r && found < 0; dy++) for (let dx = -r; dx <= r; dx++) {
          const xx = sx + dx, yy = sy + dy;
          if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && !solid[yy * gw + xx]) { found = yy * gw + xx; break; }
        }
        if (found < 0) continue; start = found;
      }
      const R = L.radius / texel, id = ++this.stampId, dist = this.dist, stamp = this.stamp;
      const cr = L.color.r * L.intensity, cg = L.color.g * L.intensity, cb = L.color.b * L.intensity;
      // Dijkstra with a simple bucketed frontier (distances are small)
      let frontier = [start]; dist[start] = 0; stamp[start] = id;
      const visited = [start];
      while (frontier.length) {
        const next = [];
        for (const k of frontier) {
          const d = dist[k], x = k % gw, y = (k / gw) | 0;
          for (const [dx, dy, w] of NB) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const nk = ny * gw + nx;
            if (solid[nk]) continue;
            if (dx && dy && (solid[y * gw + nx] || solid[ny * gw + x])) continue;
            const nd = d + w;
            if (nd > R) continue;
            if (stamp[nk] !== id) { stamp[nk] = id; dist[nk] = nd; next.push(nk); visited.push(nk); }
            else if (nd < dist[nk] - 0.01) { dist[nk] = nd; next.push(nk); }
          }
        }
        frontier = next;
      }
      for (const k of visited) {
        const a = 1 - dist[k] / R, f = a * a * (0.35 + 0.65 * a);
        data[k * 3] += cr * f; data[k * 3 + 1] += cg * f; data[k * 3 + 2] += cb * f;
      }
    }
    // soften, apply openness AO, then dilate into walls so wall faces pick up light
    const tmp = new Float32Array(data.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x; if (solid[k]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const kk = yy * gw + xx; if (solid[kk]) continue;
        const w = dx === 0 && dy === 0 ? 2 : 1;
        r += data[kk * 3] * w; g += data[kk * 3 + 1] * w; b += data[kk * 3 + 2] * w; n += w;
      }
      const ao = 0.55 + 0.45 * Math.min(1, this.open[k] * 1.25);
      tmp[k * 3] = (r / n + ambient[0]) * ao; tmp[k * 3 + 1] = (g / n + ambient[1]) * ao; tmp[k * 3 + 2] = (b / n + ambient[2]) * ao;
    }
    let cur = tmp;
    const filled = new Uint8Array(gw * gh);
    for (let k = 0; k < gw * gh; k++) filled[k] = solid[k] ? 0 : 1;
    for (let it = 0; it < 2; it++) {
      const nxt = cur.slice(), nf = filled.slice();
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const k = y * gw + x; if (filled[k]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
          const kk = yy * gw + xx; if (!filled[kk]) continue;
          r += cur[kk * 3]; g += cur[kk * 3 + 1]; b += cur[kk * 3 + 2]; n++;
        }
        if (n) { nxt[k * 3] = r / n; nxt[k * 3 + 1] = g / n; nxt[k * 3 + 2] = b / n; nf[k] = 1; }
      }
      cur = nxt; filled.set(nf);
    }
    return cur;
  }

  toTexture(data, existing) {
    const { gw, gh } = this, n = gw * gh;
    const arr = existing ? existing.image.data : new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) {
      arr[i * 4] = THREE.DataUtils.toHalfFloat(Math.min(60, data[i * 3]));
      arr[i * 4 + 1] = THREE.DataUtils.toHalfFloat(Math.min(60, data[i * 3 + 1]));
      arr[i * 4 + 2] = THREE.DataUtils.toHalfFloat(Math.min(60, data[i * 3 + 2]));
      arr[i * 4 + 3] = 15360; // 1.0
    }
    if (existing) { existing.needsUpdate = true; return existing; }
    const tex = new THREE.DataTexture(arr, gw, gh, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    return tex;
  }

  // CPU luminance lookup (stealth visibility, exposure hints)
  luminance(dataA, dataB, mix, x, z) {
    const gx = Math.max(0, Math.min(this.gw - 1, Math.floor(x / this.texel))), gy = Math.max(0, Math.min(this.gh - 1, Math.floor(z / this.texel)));
    const k = (gy * this.gw + gx) * 3;
    const la = dataA[k] * 0.3 + dataA[k + 1] * 0.5 + dataA[k + 2] * 0.2, lb = dataB[k] * 0.3 + dataB[k + 1] * 0.5 + dataB[k + 2] * 0.2;
    return la + (lb - la) * mix;
  }
}
