// What happens when the graphics device dies while the game is open.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { open } from './kit.mjs';
test('a lost WebGL context pauses the run and offers a reload', async () => {
  const g = await open('desktop', { query: '?webgl', save: { v: 1, stages: {}, set: { quality: 'low' } } }), { p } = g; try { await p.waitForTimeout(1500); await p.waitForFunction(() => window.game?.state === 'home'); /* a headless browser restarts its graphics process once at startup */ await p.evaluate(() => { game.start('meadow'); }); await p.waitForFunction(() => game.view?.run?.time > 0.2, null, { timeout: 30000 });
  await p.evaluate(() => { const c = document.getElementById('view'); c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); await p.waitForSelector('#lost button', { timeout: 5000 }); assert.equal(await p.evaluate(() => game.state), 'pause');
  await p.click('#lost button'); await p.waitForFunction(() => window.game?.state === 'home', null, { timeout: 15000 }); assert.equal(await p.locator('#lost').count(), 0); } finally { await g.close(); }
});
test('a lost WebGPU device restarts once on WebGL 2', async () => {
  const g = await open('desktop', { save: { v: 1, stages: {}, set: { quality: 'low' } } }), { p } = g; try { const loaded = p.waitForNavigation({ timeout: 15000 }); await p.evaluate(() => { setTimeout(() => game.engine.onlost('WebGPU'), 0); }); await loaded;
  await p.waitForFunction(() => window.game?.state === 'home', null, { timeout: 15000 }); assert.equal(await p.evaluate(() => game.engine.backend), 'WebGL 2'); } finally { await g.close(); }
});
test('a context lost in the menu reloads quietly, once', async () => {
  const g = await open('desktop', { query: '?webgl', save: { v: 1, stages: {}, set: { quality: 'low' } } }), { p } = g; try { await p.waitForTimeout(1500); await p.evaluate(() => { sessionStorage.removeItem('hairpin-lost'); window.old = true; }); const cut = () => p.evaluate(() => { setTimeout(() => document.getElementById('view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(), 0); });
  await cut(); await p.waitForFunction(() => !window.old && window.game?.state === 'home', null, { timeout: 15000 }); assert.equal(await p.locator('#lost').count(), 0); await cut(); await p.waitForSelector('#lost button', { timeout: 5000 }); } finally { await g.close(); }
});
