// Runs the audio verification harness in headless Chromium and prints its report.
// usage: node tools/audio-test.mjs [baseUrl]   (dev server must be running)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:5173';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errs = [];
page.on('console', m => { const t = m.text(); if (t.startsWith('[t] ')) console.log(t.slice(4)); else if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + t.slice(0, 300)); });
page.on('pageerror', e => errs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 600)));
await page.goto(base + '/tools/audio-test.html', { waitUntil: 'load' });
await page.waitForFunction('window.__ready', null, { timeout: 180000 });
console.log('--- console warnings/errors (' + errs.length + ')'); console.log(errs.join('\n'));
const problems = await page.evaluate('window.__problems || ["harness did not finish"]');
await browser.close();
process.exit(problems.length ? 1 : 0);
