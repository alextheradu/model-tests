import { boot, shot, sleep, page, done } from './run.mjs';
await boot();
await page.evaluate(async () => {
  const g = window.__game; g.settings.applyPreset('high'); g.director.peaceful = true; g.invulnerable = true;
  await g.newGame(4242);
});
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 120000 });
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(() => { const g = window.__game, p = g.player; p.inv.scrap = 64; p.inv.weapons.shotgun = true; p.inv.ammo.shells = 12; p.inv.notes[3] = 'ARMORY KEYPAD, FIRST HALF: 47 _ _'; });
// dark start with flashlight
await ev(() => { const p = window.__game.player; p.flashOn = true; p.yaw += 0.5; }); await sleep(1500); await shot('ui-flashlight');
// corridor
await ev(() => { const g = window.__game, L = g.world.layout, p = g.player; const d = L.doors[2]; const dx = { E: 1, W: -1, N: 0, S: 0 }[d.side], dz = { N: -1, S: 1, E: 0, W: 0 }[d.side]; p.pos.set((d.x + 0.5 + dx * 1.2) * 3, 0, (d.y + 0.5 + dz * 1.2) * 3); p.yaw = Math.atan2(-dx, -dz); p.pitch = 0; }); await sleep(1500); await shot('ui-corridor');
// crawlway
await ev(() => { const g = window.__game, L = g.world.layout, p = g.player; let k = -1; for (const [key, ax] of L.tunnelAxis) if (ax !== 'c') { k = key; break; } const x = k % L.W, y = (k / L.W) | 0, ax = L.tunnelAxis.get(k); p.crouching = true; p.height = 1.02; p.pos.set((x + 0.5) * 3, 0, (y + 0.5) * 3); p.yaw = ax === 'x' ? Math.PI / 2 : 0; g.input.down.add('KeyC'); }); await sleep(1200); await shot('ui-tunnel');
await ev(() => { const g = window.__game, p = g.player, s = g.world.pop.start; g.input.down.clear(); p.crouching = false; p.pos.set(s.x, 0, s.z); });
await sleep(300);
await ev(() => window.__game.ui.openMap()); await sleep(500); await shot('ui-map'); await ev(() => window.__game.closeOverlay());
await ev(() => window.__game.ui.openInventory()); await sleep(300); await shot('ui-inventory'); await ev(() => window.__game.closeOverlay());
await ev(() => window.__game.ui.openFabricator()); await sleep(300); await shot('ui-fabricator'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.ui.openCircuit(77, () => {})); await sleep(300); await shot('ui-circuit'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.ui.openHack(77, () => {})); await sleep(500); await shot('ui-hack'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.ui.openCalibrate(() => {})); await sleep(500); await shot('ui-calibrate'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.ui.openKeypad('4712', () => {})); await sleep(300); await shot('ui-keypad'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.ui.openLog('CRYO LOG 7731', 'Thaw cycle interrupted. Reason: operator override.\n\nOperator: ECHO.')); await sleep(900); await shot('ui-log'); await ev(() => window.__game.ui.closeTerminal());
await ev(() => window.__game.pause()); await sleep(300); await shot('ui-pause');
await ev(() => window.__game.ui.openSettings('pause')); await sleep(300); await shot('ui-settings');
await ev(() => { const g = window.__game; g.ui.show('pause'); g.resume(); g.invulnerable = false; g.player.damage(500, { x: 0, z: 0 }); }); await sleep(4000); await shot('ui-death');
await done();
