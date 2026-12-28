import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './kit.mjs';
test('number and stickers: press digits, try, buy, and see them in the race', async () => {
  const g = await open('upright', { save: { v: 1, stages: {}, coins: 100, toy: 'cart', set: { quality: 'low' } } }), { p } = g; try {
    const on = () => p.evaluate(() => { const t = game.garageView?.toy ?? game.view.karts[0].toy; return t.u.fit.map((f) => f.value.z).join('') + ' ' + Object.values(t.boards).flat().filter((b) => b.mesh?.visible).length; });
    await p.locator('button:has-text("Garage")').first().tap(); await p.waitForFunction(() => game.garageView?.toy); await p.locator('button:has-text("Number, stickers")').tap(); for (const d of ['4', '2']) await p.locator(`.digits button:text-is("${d}")`).tap(); assert.equal(await p.locator('.spec h1').innerText(), 'Number 42'); assert.equal(await p.evaluate(() => game.save.data.marks.number), 42); assert.equal(await on(), '0000 0');
    await p.locator('.shelves button:has-text("Sides")').tap(); await p.locator('.wares button:has-text("Crown")').tap(); await p.waitForFunction(() => game.garageView.toy.u.fit[1].value.z === 1); assert.equal(await on(), '0101 2', 'both sides, on boards'); assert.ok(await p.locator('.spec .main').isDisabled()); assert.equal(await p.evaluate(() => game.save.data.marks.side), '');
    await p.locator('.wares button:has-text("Skull")').tap(); await p.locator('.spec .main').tap(); assert.deepEqual(await p.evaluate(() => [game.save.data.coins, game.save.data.marks]), [20, { number: 42, back: '', side: 'skull', front: '' }]); await p.locator('.shelves button:has-text("Front")').tap(); await p.locator('.wares button:has-text("Heart")').tap(); assert.equal(await p.evaluate(() => game.save.data.marks.front), 'heart', 'free ones go on at once');
    await p.locator('text=Done').tap(); await p.evaluate(() => { game.start('meadow', { seed: 5 }); }); await g.ready(); assert.equal(await on(), '0111 1', 'the trolley is still locked, so it is the trike, with one board in front'); assert.ok(await p.evaluate(() => { const a = game.view.karts.map((k) => k.toy.u.digits[0].value); return new Set(a).size === 8; }), 'eight different numbers'); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
