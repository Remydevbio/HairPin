import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './kit.mjs';
test('shop: try on, buy, wear in the race, keep after a reload', async () => {
  const g = await open('phone', { save: { v: 1, stages: {}, coins: 100, set: { quality: 'low' } } }), { p } = g; try {
    await p.locator('.tools button:has-text("Shop")').tap(); await p.waitForFunction(() => game.garageView?.toy); const worn = () => p.evaluate(() => { const t = game.garageView?.toy ?? game.view.karts[0].toy; return [t.has, t.rider.hat.children.length, t.rider.mesh.geometry.index.count < t.rider.mesh.userData.full.index.count]; });
    await p.locator('.wares button:has-text("Viking")').tap(); await p.waitForFunction(() => game.garageView.toy.rider.hat.children.length === 1); assert.deepEqual(await worn(), ['viking', 1, true], 'tried on, own helmet off'); assert.ok(await p.locator('.spec .main').isDisabled()); assert.match(await p.locator('.need').innerText(), /80 more coins/); assert.equal(await p.evaluate(() => game.save.data.wear.hat), '', 'trying on is not buying');
    await p.locator('.wares button:has-text("Rubber Duck")').tap(); await p.waitForFunction(() => game.garageView.toy.worn?.id === 'duck'); assert.deepEqual(await worn(), ['duck', 1, false], 'the duck sits on the helmet'); await p.locator('.spec .main').tap(); assert.deepEqual(await p.evaluate(() => [game.save.data.coins, game.save.data.wear.hat]), [10, 'duck']); assert.equal(await p.locator('.shop .count').innerText(), '10'); assert.ok(await p.locator('text=You are wearing this').isVisible());
    await p.locator('.wares button:has-text("Crown")').tap(); await p.locator('text=Done').tap(); await p.reload(); await p.waitForFunction(() => window.game?.frame && !game.busy); await p.evaluate(() => { game.start('meadow', { seed: 5 }); }); await g.ready(); assert.deepEqual(await worn(), ['duck', 1, false], 'the race shows what was bought, not what was tried'); assert.deepEqual(await p.evaluate(() => game.view.karts.slice(1).map((k) => k.toy.rider.hat.children.length)), [0, 0, 0, 0, 0, 0, 0]); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
test('shop: everything can be reached by key, also in the garage', async () => {
  const g = await open('desktop', { save: { v: 1, stages: {}, coins: 60, set: { quality: 'low' } } }), { p } = g; try {
    await p.evaluate(() => game.garage('shop')); await p.waitForFunction(() => game.garageView?.toy); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForFunction(() => game.garageView.toy.worn?.id === 'cap'); await p.locator('.spec .main').focus(); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => game.save.data.coins), 0); await p.locator('.shop .tools >> text=Garage').click(); assert.ok(await p.locator('.garage .toys').isVisible()); assert.equal(await p.evaluate(() => game.garageView.toy.has), 'cap'); await p.keyboard.press('Escape'); assert.ok(await p.locator('.home').isVisible()); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
