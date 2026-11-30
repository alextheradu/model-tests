// Entry point.
import { Game } from './game.js';

const canvas = document.getElementById('view');
const game = new Game(canvas);
window.__game = game;     // handy for debugging and the automated smoke test

game.init().catch((err) => {
  console.error(err);
  const box = document.querySelector('#loading .lmsg');
  if (box) { document.getElementById('loading').classList.remove('hidden'); box.textContent = 'STARTUP FAILED: ' + err.message; box.style.color = '#ff5a4a'; }
});
