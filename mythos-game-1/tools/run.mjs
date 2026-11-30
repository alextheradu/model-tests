// Dev harness: boots the game headless, runs a script of steps, saves screenshots.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
// BASE_URL=http://host:port runs the tests against an already running deployment
// (for example the Docker container) instead of spawning a local server.
const PORT = 8100 + (process.pid % 800);
const BASE = process.env.BASE_URL || `http://localhost:${PORT}`;
const srv = process.env.BASE_URL ? null : spawn('node', ['server.js', PORT], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { errors.push(m.text()); console.log('[' + m.type() + ']', m.text().slice(0, 400)); } });
page.on('pageerror', (e) => { errors.push(String(e)); console.log('[pageerror]', String(e.stack || e).slice(0, 900)); });
export const shot = (name) => page.screenshot({ path: `tools/shots/${name}.png` });
export const sleep = (ms) => page.waitForTimeout(ms);
export { page, errors };
export async function boot(q = 'debug') {
  await page.goto(`${BASE}/?${q}`);
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 120000 });
}
export async function done() { await browser.close(); if (srv) srv.kill(); }
