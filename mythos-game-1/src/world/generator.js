// Procedural deck layout generator.
//
// A deck is a tile grid (TILE metres per tile). Rooms are placed by rejection
// sampling, then joined by A*-carved corridors along a minimum spanning tree
// (plus a few loop edges), so every room is reachable by construction. Leaf
// rooms get exactly one entrance, which makes them safe to lock: the key for a
// leaf is always placed in the always-reachable trunk. A flood fill verifies
// the result and the generator retries with a derived seed on any failure.

import { RNG, hashSeed } from '../core/rng.js';
import { DECKS, T_SOLID, T_ROOM, T_CORR, T_TUNNEL, H_ROOM, H_CORRIDOR, H_TUNNEL, ROOM_HEIGHT } from '../core/config.js';

const MARGIN = 2;        // hull tiles kept solid around the deck
const ROOM_GAP = 3;      // solid tiles between rooms so corridors can pass
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateDeck(seed, deckIndex) {
  const cfg = DECKS[deckIndex];
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = new RNG(hashSeed(seed, deckIndex * 7919 + 13, attempt));
    const layout = tryGenerate(rng, cfg);
    if (layout && validate(layout)) {
      layout.seed = seed; layout.deck = deckIndex; layout.attempt = attempt; layout.cfg = cfg;
      layout.rngSeed = hashSeed(seed, deckIndex, attempt, 99);
      return layout;
    }
  }
  throw new Error(`Deck generation failed for seed ${seed} deck ${deckIndex}`);
}

function tryGenerate(rng, cfg) {
  const [W, H] = cfg.size;
  const L = {
    W, H, tiles: new Uint8Array(W * H), roomId: new Int16Array(W * H).fill(-1),
    height: new Float32Array(W * H), rooms: [], doors: [], vents: [], windows: [],
    doorAt: new Map(), tunnelAxis: new Map(),
  };
  const idx = (x, y) => y * W + x;
  const flow = rng.int(0, 3);
  const along = (r) => {
    const cx = (r.x + r.w / 2) / W, cy = (r.y + r.h / 2) / H;
    return [cx, 1 - cx, cy, 1 - cy][flow];
  };

  // ---- 1. rooms -----------------------------------------------------------
  const specs = cfg.rooms.map((s, i) => ({ ...s, order: i }));
  const prio = (s) => (s.center ? 0 : s.role ? 1 : s.edge ? 2 : 3);
  specs.sort((a, b) => prio(a) - prio(b) || (b.w[1] * b.h[1]) - (a.w[1] * a.h[1]));

  for (const spec of specs) {
    let placed = null;
    for (let t = 0; t < 400 && !placed; t++) {
      let w = rng.int(spec.w[0], spec.w[1]), h = rng.int(spec.h[0], spec.h[1]);
      if (rng.chance(0.5) && !spec.center) [w, h] = [h, w];
      let x = rng.int(MARGIN, W - MARGIN - w), y = rng.int(MARGIN, H - MARGIN - h);
      if (spec.center) {
        x = Math.floor((W - w) / 2) + rng.int(-2, 2); y = Math.floor((H - h) / 2) + rng.int(-2, 2);
      } else if (spec.edge) {
        const side = rng.int(0, 3);
        if (side === 0) x = MARGIN; else if (side === 1) x = W - MARGIN - w;
        else if (side === 2) y = MARGIN; else y = H - MARGIN - h;
      }
      const r = { x, y, w, h };
      if (spec.role === 'start' && along(r) > 0.3) continue;
      if (spec.role === 'exit' && along(r) < 0.7) continue;
      let ok = true;
      for (const o of L.rooms) {
        if (x < o.x + o.w + ROOM_GAP && x + w + ROOM_GAP > o.x && y < o.y + o.h + ROOM_GAP && y + h + ROOM_GAP > o.y) { ok = false; break; }
      }
      if (ok) placed = r;
    }
    if (!placed) return null;
    const room = {
      id: L.rooms.length, key: spec.key || null, type: spec.type, role: spec.role || null,
      x: placed.x, y: placed.y, w: placed.w, h: placed.h,
      leaf: !!spec.leaf, lock: spec.lock || null, tunnelOnly: !!spec.tunnel, edge: !!spec.edge,
      height: ROOM_HEIGHT[spec.type] || H_ROOM, doors: [], vents: [], windowSides: [], order: spec.order,
    };
    room.cx = room.x + room.w / 2; room.cy = room.y + room.h / 2;
    L.rooms.push(room);
    for (let j = room.y; j < room.y + room.h; j++) for (let i = room.x; i < room.x + room.w; i++) {
      L.tiles[idx(i, j)] = T_ROOM; L.roomId[idx(i, j)] = room.id; L.height[idx(i, j)] = room.height;
    }
  }

  // Window sides: a room flush with the hull line can have glazing on that side
  // because nothing can ever be generated beyond the line.
  for (const r of L.rooms) {
    if (r.type === 'elevator' || r.type === 'cache') continue;
    const always = r.edge || r.type === 'arena';
    if (r.x === MARGIN && (always || rng.chance(0.5))) r.windowSides.push('W');
    if (r.x + r.w === W - MARGIN && (always || rng.chance(0.5))) r.windowSides.push('E');
    if (r.y === MARGIN && (always || rng.chance(0.5))) r.windowSides.push('N');
    if (r.y + r.h === H - MARGIN && (always || rng.chance(0.5))) r.windowSides.push('S');
  }

  // Tiles within the 8-neighbourhood of a room may not be carved (except the
  // explicit entrance tile) so corridors never run open along a room wall.
  const nearRoom = new Uint8Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (L.tiles[idx(i, j)] === T_ROOM) continue;
    for (let dj = -1; dj <= 1 && !nearRoom[idx(i, j)]; dj++) for (let di = -1; di <= 1; di++) {
      if (L.tiles[idx(i + di, j + dj)] === T_ROOM) { nearRoom[idx(i, j)] = 1; break; }
    }
  }
  const inBounds = (x, y) => x >= MARGIN && y >= MARGIN && x < W - MARGIN && y < H - MARGIN;

  // Entrance candidates: tiles just outside a room edge, never at corners.
  function entrances(room, target, forTunnel) {
    const out = [];
    const push = (x, y, axis, side) => {
      if (!inBounds(x, y) || room.windowSides.includes(side)) return;
      const t = L.tiles[idx(x, y)];
      const existing = L.doorAt.get(idx(x, y));
      if (forTunnel) { if (t !== T_SOLID) return; }
      else if (existing) { if (existing.room !== room.id) return; }
      else if (t !== T_SOLID) return;
      // keep entrances apart
      for (const [dx, dy] of DIRS) {
        const k = idx(x + dx, y + dy);
        if (L.doorAt.has(k) && !(existing)) return;
        if (L.tiles[k] === T_TUNNEL) return;
      }
      const d = Math.abs(x + 0.5 - target.cx) + Math.abs(y + 0.5 - target.cy);
      out.push({ x, y, axis, side, score: d + rng.range(0, 2.5) - (existing ? 1.5 : 0) });
    };
    const x0 = room.w >= 3 ? 1 : 0, y0 = room.h >= 3 ? 1 : 0;
    for (let i = x0; i < room.w - x0; i++) { push(room.x + i, room.y - 1, 'z', 'N'); push(room.x + i, room.y + room.h, 'z', 'S'); }
    for (let j = y0; j < room.h - y0; j++) { push(room.x - 1, room.y + j, 'x', 'W'); push(room.x + room.w, room.y + j, 'x', 'E'); }
    out.sort((a, b) => a.score - b.score);
    return out;
  }

  function astar(sx, sy, tx, ty, tunnel, maxLen) {
    const open = [], g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), dirOf = new Int8Array(W * H).fill(-1);
    const sk = idx(sx, sy), tk = idx(tx, ty);
    g[sk] = 0; open.push([0, sk]);
    const passable = (x, y, k) => {
      if (k === tk || k === sk) return true;
      if (!inBounds(x, y) || nearRoom[k]) return false;
      const t = L.tiles[k];
      if (t === T_ROOM || t === T_TUNNEL) return false;
      if (tunnel) {
        if (t !== T_SOLID) return false;
        for (const [dx, dy] of DIRS) { const tt = L.tiles[idx(x + dx, y + dy)]; if (tt === T_CORR || tt === T_TUNNEL) return false; }
      } else {
        for (const [dx, dy] of DIRS) if (L.tiles[idx(x + dx, y + dy)] === T_TUNNEL) return false;
      }
      return true;
    };
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, k] = open.splice(bi, 1)[0];
      if (k === tk) break;
      const x = k % W, y = (k / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nk = idx(nx, ny);
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !passable(nx, ny, nk)) continue;
        const step = (L.tiles[nk] === T_CORR ? 0.35 : 1) + (dirOf[k] !== -1 && dirOf[k] !== d ? 0.7 : 0);
        const ng = g[k] + step;
        if (ng < g[nk]) {
          g[nk] = ng; from[nk] = k; dirOf[nk] = d;
          open.push([ng + (Math.abs(nx - tx) + Math.abs(ny - ty)) * 0.35, nk]);
        }
      }
    }
    if (g[tk] === Infinity) return null;
    const path = [];
    for (let k = tk; k !== -1; k = from[k]) path.push(k);
    path.reverse();
    if (maxLen && path.length > maxLen) return null;
    return path;
  }

  function connect(a, b, tunnel) {
    const ea = entrances(a, b, tunnel).slice(0, 4), eb = entrances(b, a, tunnel).slice(0, 4);
    for (const A of ea) for (const B of eb) {
      if (A.x === B.x && A.y === B.y) continue;
      const path = astar(A.x, A.y, B.x, B.y, tunnel, tunnel ? 16 : 0);
      if (!path || path.length < 2) continue;
      if (tunnel) {
        for (let n = 0; n < path.length; n++) {
          const k = path[n]; L.tiles[k] = T_TUNNEL; L.height[k] = H_TUNNEL;
          const p = path[Math.max(0, n - 1)], q = path[Math.min(path.length - 1, n + 1)];
          const dx = Math.abs((q % W) - (p % W)), dy = Math.abs(((q / W) | 0) - ((p / W) | 0));
          L.tunnelAxis.set(k, dx && dy ? 'c' : dx ? 'x' : 'z');
        }
        L.tunnelAxis.set(path[0], A.axis); L.tunnelAxis.set(path[path.length - 1], B.axis);
        const va = { x: A.x, y: A.y, axis: A.axis, side: A.side, room: a.id }, vb = { x: B.x, y: B.y, axis: B.axis, side: B.side, room: b.id };
        L.vents.push(va, vb); a.vents.push(va); b.vents.push(vb);
      } else {
        for (const k of path) if (L.tiles[k] === T_SOLID) { L.tiles[k] = T_CORR; L.height[k] = H_CORRIDOR; }
        for (const [E, room] of [[A, a], [B, b]]) {
          const k = idx(E.x, E.y);
          if (!L.doorAt.has(k)) {
            const door = { id: L.doors.length, x: E.x, y: E.y, axis: E.axis, side: E.side, room: room.id, lock: null, kind: 'door' };
            L.doors.push(door); L.doorAt.set(k, door); room.doors.push(door);
          }
        }
      }
      return true;
    }
    return false;
  }

  // ---- 2. connectivity ----------------------------------------------------
  const byKey = {};
  for (const r of L.rooms) if (r.key) byKey[r.key] = r;
  const dist = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
  L.edges = [];
  if (cfg.links) {
    for (const [ka, kb] of cfg.links) {
      if (!connect(byKey[ka], byKey[kb], false)) return null;
      L.edges.push([byKey[ka].id, byKey[kb].id]);
    }
  } else {
    const trunk = L.rooms.filter((r) => !r.leaf);
    const inTree = new Set([trunk[0].id]);
    while (inTree.size < trunk.length) {
      let best = null;
      for (const a of trunk) if (inTree.has(a.id)) for (const b of trunk) if (!inTree.has(b.id)) {
        const d = dist(a, b); if (!best || d < best.d) best = { a, b, d };
      }
      if (!connect(best.a, best.b, false)) return null;
      inTree.add(best.b.id); L.edges.push([best.a.id, best.b.id]);
    }
    // loop edges make the deck feel less like a tree and give flanking routes
    const cand = [];
    for (let i = 0; i < trunk.length; i++) for (let j = i + 1; j < trunk.length; j++) {
      if (!L.edges.some(([a, b]) => (a === trunk[i].id && b === trunk[j].id) || (a === trunk[j].id && b === trunk[i].id))) cand.push([trunk[i], trunk[j], dist(trunk[i], trunk[j])]);
    }
    cand.sort((a, b) => a[2] - b[2]);
    let extra = Math.max(2, Math.round(trunk.length * 0.3));
    for (const [a, b] of cand) { if (extra <= 0) break; if (rng.chance(0.7) && connect(a, b, false)) { L.edges.push([a.id, b.id]); extra--; } }
    // leaves
    for (const leaf of L.rooms.filter((r) => r.leaf)) {
      const near = trunk.slice().sort((a, b) => dist(a, leaf) - dist(b, leaf));
      let done = false;
      if (leaf.tunnelOnly) {
        for (const t of near.slice(0, 4)) if (connect(t, leaf, true)) { done = true; L.edges.push([t.id, leaf.id]); break; }
        if (!done) leaf.tunnelOnly = false;
      }
      if (!done) for (const t of near.slice(0, 5)) if (connect(t, leaf, false)) { done = true; L.edges.push([t.id, leaf.id]); break; }
      if (!done) return null;
    }
    // bonus crawlways between trunk rooms: shortcuts and stealth routes
    let tunnels = cfg.extraTunnels || 0;
    const pairs = rng.shuffle(cand.slice(0, 12));
    for (const [a, b] of pairs) { if (tunnels <= 0) break; if (connect(a, b, true)) tunnels--; }
  }

  // Locks on leaf doors
  for (const r of L.rooms) if (r.leaf && r.lock) for (const d of r.doors) d.lock = r.lock;
  // Some trunk doorways are open arches for variety
  for (const d of L.doors) if (!d.lock && rng.chance(0.22)) d.kind = 'arch';

  // ---- 3. windows ----------------------------------------------------------
  for (const r of L.rooms) for (const side of r.windowSides) {
    const horizontal = side === 'N' || side === 'S';
    const n = horizontal ? r.w : r.h;
    for (let i = 0; i < n; i++) {
      const tx = horizontal ? r.x + i : (side === 'W' ? r.x : r.x + r.w - 1);
      const ty = horizontal ? (side === 'N' ? r.y : r.y + r.h - 1) : r.y + i;
      L.windows.push({ x: tx, y: ty, side, room: r.id });
    }
  }

  L.start = L.rooms.find((r) => r.role === 'start');
  L.exit = L.rooms.find((r) => r.role === 'exit');
  // room depth from the start (tile BFS) drives difficulty placement
  const depth = tileBfs(L, Math.floor(L.start.cx), Math.floor(L.start.cy));
  let maxD = 1;
  for (const r of L.rooms) { r.depth = depth[idx(Math.floor(r.cx), Math.floor(r.cy))]; if (r.depth > maxD && r.depth < 1e8) maxD = r.depth; }
  for (const r of L.rooms) r.depthN = Math.min(1, r.depth / maxD);
  return L;
}

export function tileBfs(L, sx, sy) {
  const { W, H } = L, d = new Int32Array(W * H).fill(1e9), q = [sy * W + sx];
  d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = ny * W + nx;
      if (L.tiles[nk] !== T_SOLID && d[nk] > d[k] + 1) { d[nk] = d[k] + 1; q.push(nk); }
    }
  }
  return d;
}

// Every room must be reachable from the start, and the trunk must be reachable
// without passing a locked door or a crawlway.
function validate(L) {
  const { W } = L;
  const all = tileBfs(L, Math.floor(L.start.cx), Math.floor(L.start.cy));
  for (const r of L.rooms) if (all[Math.floor(r.cy) * W + Math.floor(r.cx)] >= 1e9) return false;
  const saved = L.tiles.slice();
  for (const d of L.doors) if (d.lock) L.tiles[d.y * W + d.x] = T_SOLID;
  for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === T_TUNNEL) L.tiles[k] = T_SOLID;
  const trunk = tileBfs(L, Math.floor(L.start.cx), Math.floor(L.start.cy));
  L.tiles.set(saved);
  for (const r of L.rooms) {
    const reach = trunk[Math.floor(r.cy) * W + Math.floor(r.cx)] < 1e9;
    if (!r.leaf && !reach) return false;
    if (r.leaf && r.lock && reach) return false;       // lock must actually gate the room
  }
  return true;
}
