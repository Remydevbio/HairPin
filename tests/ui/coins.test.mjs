import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './kit.mjs';
test('coins: picked up on the road, shown while driving, paid at the finish', async () => {
  const g = await open('phone', { save: { v: 1, stages: {}, coins: 40, set: { quality: 'low' } } }), { p } = g; try {
    assert.match(await p.locator('.count').innerText(), /40/); await p.evaluate(() => { game.start('meadow', { seed: 5 }); }); await g.ready(); await p.waitForFunction(() => game.view.run.phase === 'go');
    await p.evaluate(() => { const { run } = game.view, c = run.coins[0]; run.me.reset(c.s - 4, c.d, 16); }); await p.waitForFunction(() => game.view.run.purse > 0, null, { timeout: 5000 }); await p.waitForTimeout(120); assert.equal(await p.locator('.purse b').innerText(), String(await p.evaluate(() => game.view.run.purse))); assert.equal(await p.evaluate(() => game.save.data.coins), 40, 'nothing is paid before the finish');
    await p.evaluate(() => { const { run } = game.view; run.me.reset(run.end - 12, 0, 20); }); await p.waitForFunction(() => game.state === 'done', null, { timeout: 15000 }); const n = await p.evaluate(() => game.view.run.purse); assert.equal(await p.evaluate(() => game.save.data.coins), 40 + n); assert.match(await p.locator('.got').innerText(), new RegExp(`\\+${n}[^]*${40 + n} in all`)); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
