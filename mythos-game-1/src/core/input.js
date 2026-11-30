// Keyboard / mouse state with per-frame edge detection and pointer lock.

export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.down = new Set(); this.pressed = new Set(); this.released = new Set();
    this.mouse = { dx: 0, dy: 0, wheel: 0, left: false, right: false, leftPressed: false, rightPressed: false };
    this.locked = false; this.enabled = true; this.onLockChange = null;
    // ?debug lets automated tests drive the game without real pointer lock
    this.debug = new URLSearchParams(location.search).has('debug');
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || (this.locked && ['Space', 'ArrowUp', 'ArrowDown', 'F1', 'Slash', 'Quote'].includes(e.code))) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.down.delete(e.code); this.released.add(e.code); });
    addEventListener('blur', () => { this.down.clear(); this.mouse.left = this.mouse.right = false; });
    addEventListener('mousemove', (e) => { if (this.locked || this.debug) { this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; } });
    addEventListener('mousedown', (e) => {
      if (!this.locked && !this.debug) return;
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; } else if (e.button === 2) { this.mouse.right = true; this.mouse.rightPressed = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; else if (e.button === 2) this.mouse.right = false; });
    addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) { this.down.clear(); this.mouse.left = this.mouse.right = false; }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }
  lock() {
    if (this.debug) { this.locked = true; return; }
    if (document.pointerLockElement !== this.canvas) { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); }
  }
  unlock() { if (this.debug) { this.locked = false; return; } if (document.pointerLockElement) document.exitPointerLock(); }
  key(code) { return this.down.has(code); }
  hit(code) { return this.pressed.has(code); }
  endFrame() { this.pressed.clear(); this.released.clear(); this.mouse.dx = this.mouse.dy = 0; this.mouse.wheel = 0; this.mouse.leftPressed = this.mouse.rightPressed = false; }
}
