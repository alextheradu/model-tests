// Keyboard / mouse input with rebindable actions and pointer lock.
export function codeLabel(c) {
  if (!c) return '-';
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  const m = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'MOUSE 4', Mouse4: 'MOUSE 5', WheelUp: 'WHEEL UP', WheelDown: 'WHEEL DOWN', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL', AltLeft: 'L-ALT', AltRight: 'R-ALT', Space: 'SPACE', Escape: 'ESC', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Backquote: '`', CapsLock: 'CAPS' };
  return m[c] || c.toUpperCase();
}

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings;
    this.down = new Set(); this.pressed = new Set(); this.released = new Set();
    this.dx = 0; this.dy = 0; this.locked = false; this.enabled = true; this.capture = null; this.synthetic = false;
    this.onLockChange = null;
    const kd = (e) => {
      if (this.capture) { e.preventDefault(); if (e.code !== 'Escape') this.capture(e.code); else this.capture(null); this.capture = null; return; }
      if (e.repeat) { if (this.locked) e.preventDefault(); return; }
      this.down.add(e.code); this.pressed.add(e.code);
      if (this.locked && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Alt') || e.code.startsWith('F') && e.code.length <= 3 && e.code !== 'F5' && e.code !== 'F11' && e.code !== 'F12' || (e.ctrlKey && ['KeyS', 'KeyD', 'KeyW', 'KeyR'].includes(e.code)))) e.preventDefault();
      if (e.code === 'Tab' || e.code === 'F3') e.preventDefault();
    };
    const ku = (e) => { this.down.delete(e.code); this.released.add(e.code); };
    const md = (e) => {
      const c = 'Mouse' + e.button;
      if (this.capture) { e.preventDefault(); this.capture(c); this.capture = null; return; }
      if (!this.locked && !this.synthetic) return;
      this.down.add(c); this.pressed.add(c);
    };
    const mu = (e) => { const c = 'Mouse' + e.button; this.down.delete(c); this.released.add(c); };
    const mm = (e) => { if (this.locked) { this.dx += e.movementX || 0; this.dy += e.movementY || 0; } };
    const wh = (e) => {
      const c = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
      if (this.capture) { this.capture(c); this.capture = null; return; }
      if (this.locked) { this.pressed.add(c); e.preventDefault(); }
    };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu); window.addEventListener('mousemove', mm);
    window.addEventListener('wheel', wh, { passive: false });
    window.addEventListener('contextmenu', (e) => { if (this.locked || e.target === canvas) e.preventDefault(); });
    window.addEventListener('blur', () => { this.down.clear(); });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.down.clear();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { if (this.onLockChange) this.onLockChange(false, true); });
  }

  lock() {
    if (this.synthetic) { this.locked = true; if (this.onLockChange) this.onLockChange(true); return; }
    try { const p = this.canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { this.canvas.requestPointerLock(); } catch (e) { /* ignore */ } }); } catch (e) { try { this.canvas.requestPointerLock(); } catch (e2) { /* ignore */ } }
  }
  unlock() { if (this.synthetic) { this.locked = false; this.down.clear(); if (this.onLockChange) this.onLockChange(false); return; } if (document.pointerLockElement) document.exitPointerLock(); }

  held(action) { const b = this.settings.data.binds[action]; if (!b) return false; for (let i = 0; i < b.length; i++) if (this.down.has(b[i])) return true; return false; }
  hit(action) { const b = this.settings.data.binds[action]; if (!b) return false; for (let i = 0; i < b.length; i++) if (this.pressed.has(b[i])) return true; return false; }
  up(action) { const b = this.settings.data.binds[action]; if (!b) return false; for (let i = 0; i < b.length; i++) if (this.released.has(b[i])) return true; return false; }
  label(action) { const b = this.settings.data.binds[action]; return b && b.length ? codeLabel(b[0]) : '-'; }
  endFrame() { this.pressed.clear(); this.released.clear(); this.dx = 0; this.dy = 0; }

  // Wait for the next key / button press (used by the key binding screen).
  captureNext() { return new Promise((res) => { this.capture = res; }); }

  // --- automation hooks (tests / benchmark): inject input without real devices
  press(code) { this.down.add(code); this.pressed.add(code); }
  release(code) { this.down.delete(code); this.released.add(code); }
  move(dx, dy) { this.dx += dx; this.dy += dy; }
}
