// Background synthesis: renders every one-shot off the main thread so gameplay
// never hitches on first use. Falls back to main-thread slices if unavailable.
import { renderSound, variations } from './sounds.js';

self.onmessage = (e) => {
  const { sr, names } = e.data;
  for (const name of names) {
    const arrs = [];
    const n = variations(name);
    for (let v = 0; v < n; v++) { const x = renderSound(name, v, sr); if (x) arrs.push(x); }
    self.postMessage({ name, arrs }, arrs.map(a => a.buffer));
  }
  self.postMessage({ done: true });
};
