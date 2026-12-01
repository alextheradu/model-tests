// Multiplayer integration test: two headless browser sessions join one lobby on a
// running server (npm run build && npm start) and play against each other + bots.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
//   node tools/mp-test.mjs [server url] [screenshot dir] [transport]
// transport: ws (default) | http (forced http, streamed) | poll (forced http, long polling) |
//            blocked (WebSocket upgrades fail, the client has to fall back by itself)
const MODE = process.argv[4] || 'ws';
const URL = (process.argv[2] || 'http://localhost:8080') + '/?synthetic=1&q=competitive&rs=0.35&dyn=0' + (MODE === 'http' || MODE === 'poll' ? '&net=http' : '');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const open = async (name) => { const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } }); const page = await ctx.newPage();
  if (MODE === 'poll') await ctx.addInitScript(() => { try { sessionStorage.setItem('breachline.httpmode', 'poll'); } catch (e) { /* ignore */ } });
  // a filter that refuses the upgrade: the socket errors and closes without ever opening
  if (MODE === 'blocked') await ctx.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 3; if (this.onerror) this.onerror(new Event('error')); if (this.onclose) this.onclose(new Event('close')); }, 300); } send() { } close() { } }; });
  page.on('pageerror', e => errs.push(name + ': ' + String(e).slice(0, 300))); page.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text().slice(0, 300)); }); await page.goto(URL); await page.waitForFunction('window.__ready', null, { timeout: 180000 }); return page; };
const wait = (p, fn, ms = 240000) => p.waitForFunction(fn, null, { timeout: ms, polling: 500 });
const log = (...a) => console.log(...a);
const [A, Bp] = await Promise.all([open('A'), open('B')]);
log('both clients booted');
await A.evaluate(() => { __app.settings.data.playerName = 'ALPHA'; __app.net.action('create'); });
await wait(A, '__app.net.lobby && __app.net.code');
const code = await A.evaluate('__app.net.code'); log('lobby code', code);
await Bp.evaluate((c) => { __app.settings.data.playerName = 'BRAVO'; __app.net.action('join', null, c); }, code);
await wait(Bp, '__app.net.lobby && __app.net.lobby.players.length === 2');
// team switching round trip
await Bp.evaluate(() => __app.net.action('switch'));
await wait(A, '__app.net.lobby.players.every(p => p.side === 0)');
await Bp.evaluate(() => __app.net.action('switch'));
await wait(A, '__app.net.lobby.players.some(p => p.side === 1)');
await A.evaluate(() => __app.net.action('ready')); await Bp.evaluate(() => __app.net.action('ready'));
await wait(A, '__app.net.lobby.players.every(p => p.ready)');
log('lobby', JSON.stringify(await A.evaluate('__app.net.lobby.players.map(p => [p.name, p.side, p.ready, p.ping|0])')));
await A.evaluate(() => __app.net.action('start'));
await Promise.all([wait(A, '__app.state === "game" && __app.game && __app.game.local', 240000), wait(Bp, '__app.state === "game" && __app.game && __app.game.local', 240000)]);
log('both in match; soldiers', await A.evaluate('__app.game.sim.soldiers.length'), 'phase', await A.evaluate('__app.game.match.phase'));
await A.evaluate(() => __app.pickReady()); await Bp.evaluate(() => __app.pickReady());
await wait(A, '__app.game.match.phase === "prep" || __app.game.match.phase === "action"', 60000);
log('phase after pick', await A.evaluate('__app.game.match.phase'), 'A team', await A.evaluate('__app.game.local.team'), 'B team', await Bp.evaluate('__app.game.local.team'));
// defender (whoever is team 1) walks and shoots during prep; verify the other client sees it
const [D, O] = (await A.evaluate('__app.game.local.team')) === 1 ? [A, Bp] : [Bp, A];
const did = await D.evaluate('__app.game.local.id');
const p0 = await O.evaluate((id) => { const s = __app.game.sim.soldierById(id); return [s.x, s.z, s.alive]; }, did);
await D.evaluate(() => { __app.input.press('KeyW'); });
await D.waitForTimeout(6000);
await D.evaluate(() => { __app.input.release('KeyW'); });
await D.waitForTimeout(1500);
const p1 = await O.evaluate((id) => { const s = __app.game.sim.soldierById(id); return [s.x, s.z]; }, did);
const own = await D.evaluate('[__app.game.local.x, __app.game.local.z]');
log('defender moved (seen by other client)', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(2), 'm; prediction error vs remote view', Math.hypot(own[0] - p1[0], own[1] - p1[1]).toFixed(2), 'm');
// shoot: destruction must replicate to the other client
const rem0 = await O.evaluate('__app.game.sim.world.surfaces.reduce((a, s) => a + (s.present && s.style !== "barricade" ? s.removed : 0), 0)');
await D.evaluate(() => { __app.game.controller.pitch = -0.05; __app.input.press('Mouse0'); });
await D.waitForTimeout(7000);
await D.evaluate(() => { __app.input.release('Mouse0'); });
await D.waitForTimeout(2000);
const rem1 = await O.evaluate('__app.game.sim.world.surfaces.reduce((a, s) => a + (s.present && s.style !== "barricade" ? s.removed : 0), 0)');
const remD = await D.evaluate('__app.game.sim.world.surfaces.reduce((a, s) => a + (s.present && s.style !== "barricade" ? s.removed : 0), 0)');
log('shots fired by defender', await D.evaluate('__app.game.local.shots'), 'ammo', await D.evaluate('__app.game.local.weapon.ammo'), '| destroyed texels: other client', rem1 - rem0, 'shooter', remD);
log('transport A', await A.evaluate('__app.net.transport'), '| B', await Bp.evaluate('__app.net.transport'), '| interpolation delay A', await A.evaluate('__app.net.interp.toFixed(3)'), 's');
log('ping A', await A.evaluate('Math.round(__app.net.ping)'), 'ms  ping B', await Bp.evaluate('Math.round(__app.net.ping)'), 'ms');
log('entities mirrored A/B', await A.evaluate('__app.game.sim.entities.length'), await Bp.evaluate('__app.game.sim.entities.length'), 'reinforced walls seen by A', await A.evaluate('__app.game.sim.world.surfaces.filter(s => s.reinforced).length'));
// disconnect / reconnect client B
// (a WebSocket closes asynchronously, so first wait for the drop to register, then for the reconnect)
await Bp.evaluate(() => { __app.net._drops = 0; const ws = __app.net.ws, oc = ws.onclose; ws.onclose = (e) => { __app.net._drops++; if (oc) oc(e); }; ws.close(); });
await Bp.waitForFunction('__app.net._drops > 0', null, { timeout: 30000, polling: 200 }).catch(() => {});
await Bp.waitForFunction('__app.net._drops > 0 && __app.net.connected', null, { timeout: 60000, polling: 500 }).catch(() => {});
log('B reconnected:', await Bp.evaluate('__app.net.connected'), 'over', await Bp.evaluate('__app.net.transport'), 'still in match:', await Bp.evaluate('__app.net.inMatch && !!__app.game.local'));
// destruction caused by anyone (bots included) must be identical on both clients
const carved = 'JSON.stringify(__app.game.sim.world.surfaces.filter(s => s.present && s.style !== "barricade" && s.removed > 0).map(s => [s.id, s.removed]))';
let ca = '[]', cb = '[]';
for (let i = 0; i < 40; i++) { await A.waitForTimeout(3000); ca = await A.evaluate(carved); cb = await Bp.evaluate(carved); if (ca !== '[]' && ca === cb) break; }
log('carved surfaces identical on both clients:', ca !== '[]' && ca === cb, '| surfaces with holes:', JSON.parse(ca).length);
log('match state A', JSON.stringify(await A.evaluate('({phase: __app.game.match.phase, timer: __app.game.match.timer|0, score: __app.game.match.score, alive: __app.game.sim.soldiers.filter(s => s.alive).length})')));
await A.screenshot({ path: (process.argv[3] || '/tmp') + '/mp-A.png' }); await Bp.screenshot({ path: (process.argv[3] || '/tmp') + '/mp-B.png' });
log('errors:', errs.length ? errs.slice(0, 8).join('\n') : 'none');
await browser.close();
