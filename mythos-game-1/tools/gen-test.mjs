import { generateDeck } from '../src/world/generator.js';
const seed = Number(process.argv[2] || 1234);
let maxAttempt = 0, t0 = Date.now();
for (let s = 0; s < 60; s++) for (let d = 0; d < 4; d++) { const L = generateDeck(seed + s, d); maxAttempt = Math.max(maxAttempt, L.attempt); }
console.log('240 decks ok, worst attempt', maxAttempt, 'ms', Date.now() - t0);
for (const d of [0, 3]) {
  const L = generateDeck(seed, d);
  const ch = ' #.+~';
  let out = '';
  for (let y = 0; y < L.H; y++) { for (let x = 0; x < L.W; x++) {
    const k = y * L.W + x; let c = [' ', '.', '+', '~'][L.tiles[k]];
    if (L.doorAt.has(k)) c = L.doorAt.get(k).lock ? 'L' : (L.doorAt.get(k).kind === 'arch' ? 'a' : 'D');
    if (L.roomId[k] >= 0 && x === Math.floor(L.rooms[L.roomId[k]].cx) && y === Math.floor(L.rooms[L.roomId[k]].cy)) c = L.rooms[L.roomId[k]].type[0].toUpperCase();
    out += c; } out += '\n'; }
  console.log(out); console.log(L.rooms.map(r => `${r.type}:${r.doors.length}d${r.vents.length}v w=${r.windowSides.join('')} depth=${r.depth}`).join(' | '));
}
