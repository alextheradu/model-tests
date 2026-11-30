// Dev helper: load the game in headless Chromium, run optional JS, save screenshots.
// usage: node tools/shot.mjs <url> <out.png> [jsFile] [w] [h]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const [url, out, jsFile, w = '1280', h = '720'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning' || /bake|\[t\]/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 600)); });
page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 800)));
await page.goto(url, { waitUntil: 'load' });
try { await page.waitForFunction('window.__ready || window.__err', null, { timeout: 120000 }); } catch (e) { logs.push('TIMEOUT waiting for ready'); }
const err = await page.evaluate('window.__err || null'); if (err) logs.push('BOOT ERR: ' + err);
await page.waitForTimeout(600);
if (jsFile && fs.existsSync(jsFile)) {
  const src = fs.readFileSync(jsFile, 'utf8');
  // script is an async function body receiving (page helper via window.__shot) ; use `SHOT name` markers by returning array of steps
  const steps = src.split(/^\/\/ SHOT (.+)$/m);
  // steps: [code0, name1, code1, name2, code2...]
  let res = await page.evaluate(`(async()=>{${steps[0]}})()`).catch(e => logs.push('EVAL ERR: ' + e.message));
  if (res !== undefined && typeof res !== 'number') console.log('RESULT', JSON.stringify(res));
  for (let i = 1; i < steps.length; i += 2) {
    await page.waitForTimeout(400);
    await page.waitForTimeout(+(process.env.SHOT_WAIT || 1500));
    await page.screenshot({ path: out.replace(/\.png$/, '-' + steps[i].trim() + '.png'), timeout: 180000 });
    res = await page.evaluate(`(async()=>{${steps[i + 1]}})()`).catch(e => logs.push('EVAL ERR: ' + e.message));
    if (res !== undefined && res !== null) console.log('RESULT', JSON.stringify(res));
  }
}
await page.waitForTimeout(500);
await page.screenshot({ path: out, timeout: 180000 });
console.log(logs.slice(0, 40).join('\n'));
await browser.close();
