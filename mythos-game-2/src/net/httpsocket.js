// WebSocket-shaped connection that only uses ordinary HTTP(S) requests, for networks
// whose filter refuses the WebSocket upgrade (school and office proxies).
//
//   server -> client   one long streamed response (text/event-stream). If the proxy holds
//                      streamed responses back, long polling is used instead.
//   client -> server   small numbered POST batches, one in flight at a time (keeps order).
//
// Offers the parts of the WebSocket interface the game uses: readyState, send(string),
// close(), onopen / onmessage / onclose / onerror. onmessage receives { data: object }.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MODE_KEY = 'breachline.httpmode';
const POST_GAP = 33;      // ms between upstream batches
const FIRST_BYTE = 3500;  // ms to wait for the stream to start before trying long polling
let stalls = 0;
const STALL = 8000;       // ms without any byte (the server sends a keep-alive every second)

export class HttpSocket {
  constructor(base) {
    this.base = base.replace(/\/+$/, ''); this.readyState = 0; this.sid = null; this.mode = null; this.label = 'HTTPS';
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    this.out = []; this.busy = false; this.timer = 0; this.lastPost = 0; this.upN = 0; this.lastRx = 0; this.ac = null; this.watch = 0;
    let pref = null; try { pref = sessionStorage.getItem(MODE_KEY); } catch (e) { /* storage blocked */ }
    this._start(pref === 'poll' ? 'poll' : 'stream');
  }

  async _session() {
    const r = await fetch(this.base + '/net/open', { method: 'POST', cache: 'no-store' });
    if (!r.ok) throw new Error('open ' + r.status);
    this.sid = (await r.json()).sid; this.upN = 0;
  }

  async _start(mode) {
    try { await this._session(); } catch (e) { this._fail(); return; }
    if (this.readyState === 3) return;
    if (mode === 'stream') this._stream(); else this._poll();
  }

  _opened(mode) {
    if (this.readyState !== 0) return;
    this.mode = mode; this.label = mode === 'stream' ? 'HTTPS STREAM' : 'HTTPS POLLING';
    try { sessionStorage.setItem(MODE_KEY, mode); } catch (e) { /* storage blocked */ }
    this.readyState = 1; this.lastRx = performance.now();
    // a stream that goes silent is dead. One stall can be a network blip; a second one means the proxy
    // is holding the stream back, so later connections in this tab use long polling.
    this.watch = setInterval(() => {
      if (this.mode !== 'stream' || performance.now() - this.lastRx < STALL) return;
      if (++stalls >= 2) { try { sessionStorage.setItem(MODE_KEY, 'poll'); } catch (e) { /* storage blocked */ } }
      this._close();
    }, 1000);
    if (this.onopen) this.onopen();
  }

  _deliver(obj) { if (obj && obj.t !== 'hi' && this.readyState === 1 && this.onmessage) this.onmessage({ data: obj }); }

  // ---- downstream, preferred: one streamed response
  async _stream() {
    const ac = this.ac = new AbortController(); let got = false;
    const t = setTimeout(() => { if (!got) ac.abort(); }, FIRST_BYTE);
    try {
      const r = await fetch(`${this.base}/net/stream?sid=${this.sid}`, { signal: ac.signal, cache: 'no-store' });
      if (!r.ok || !r.body) throw new Error('stream ' + r.status);
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        this.lastRx = performance.now();
        if (!got) { got = true; clearTimeout(t); this._opened('stream'); }
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (line.charCodeAt(0) !== 100 || !line.startsWith('data: ')) continue; // comments, keep-alives, blank separators
          let m; try { m = JSON.parse(line.slice(6)); } catch (e) { continue; }
          this._deliver(m);
        }
      }
    } catch (e) { /* aborted, refused or dropped */ }
    clearTimeout(t);
    if (this.readyState === 3) return;
    if (!got) { // nothing came through: the proxy is holding the response back, so poll instead (on a fresh session)
      try { await this._session(); } catch (e) { this._fail(); return; }
      if (this.readyState !== 3) this._poll();
    } else this._close();
  }

  // ---- downstream, fallback: long polling with a one-batch replay if a reply is lost
  async _poll() {
    let a = 0, fails = 0;
    while (this.readyState !== 3) {
      const ac = this.ac = new AbortController(), t = setTimeout(() => ac.abort(), 25000);
      try {
        const r = await fetch(`${this.base}/net/poll?sid=${this.sid}&a=${a}`, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(t);
        if (r.status === 410 || r.status === 404) break;
        if (!r.ok) throw new Error('poll ' + r.status);
        const j = await r.json(); fails = 0; this.lastRx = performance.now();
        if (this.readyState === 0) this._opened('poll');
        if (j.n > a) { a = j.n; for (const m of j.m) this._deliver(m); }
      } catch (e) {
        clearTimeout(t);
        if (this.readyState === 3) return;
        if (++fails > 3) break;
        await sleep(250 * fails);
      }
    }
    if (this.readyState === 0) this._fail(); else this._close();
  }

  // ---- upstream
  send(str) { if (this.readyState !== 1) return; this.out.push(str); if (this.out.length > 2000) this.out.splice(0, this.out.length - 2000); this._kick(); }
  _kick() {
    if (this.busy || this.timer || !this.out.length || this.readyState !== 1) return;
    const wait = POST_GAP - (performance.now() - this.lastPost);
    if (wait > 1) this.timer = setTimeout(() => { this.timer = 0; this._post(); }, wait); else this._post();
  }
  async _post() {
    if (this.busy || !this.out.length || this.readyState !== 1) return;
    this.busy = true; this.lastPost = performance.now();
    const body = '[' + this.out.splice(0, 300).join(',') + ']', n = ++this.upN;
    for (let tries = 0; ; tries++) {
      let st = 0;
      // sent as text/plain so a server on another origin needs no CORS preflight per batch
      try { st = (await fetch(`${this.base}/net/send?sid=${this.sid}&n=${n}`, { method: 'POST', body, cache: 'no-store' })).status; } catch (e) { st = 0; }
      if (this.readyState !== 1) return;
      if (st >= 200 && st < 300) break;
      if (st === 410 || st === 404 || tries >= 3) { this._close(); return; }
      await sleep(200 * (tries + 1));
      if (this.readyState !== 1) return;
    }
    this.busy = false; this._kick();
  }

  // ---- shutdown
  close() {
    if (this.readyState === 3) return;
    if (this.sid) { const u = `${this.base}/net/close?sid=${this.sid}`; try { if (!navigator.sendBeacon || !navigator.sendBeacon(u)) fetch(u, { method: 'POST', keepalive: true }).catch(() => { }); } catch (e) { /* ignore */ } }
    this._close();
  }
  _fail() { if (this.readyState === 3) return; if (this.onerror) this.onerror(); this._close(); }
  _close() {
    if (this.readyState === 3) return;
    this.readyState = 3; clearInterval(this.watch); clearTimeout(this.timer);
    try { if (this.ac) this.ac.abort(); } catch (e) { /* ignore */ }
    if (this.onclose) this.onclose();
  }
}
