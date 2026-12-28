import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './kit.mjs';
/** Puts the player 7 metres before the first ramp and waits for the take-off. */
const before = (p) => p.evaluate(() => { const { run } = game.view, q = run.road.ramps[0]; run.time = 0; run.phase = 'go'; run.tick = 408; run.me.reset(q.s - 7, q.d, 24); game.view.cam.first = true; }), said = (p) => p.evaluate(() => { window.flips = []; const old = game.view.onevent; game.view.onevent = (e) => { if (e.type === 'flip' || e.type === 'bail') window.flips.push(e); old(e); }; }), flying = (p) => p.waitForFunction(() => game.view.run.me.air, null, { polling: 8, timeout: 9000 }), landed = (p) => p.waitForFunction(() => window.flips.length > 0, null, { timeout: 5000 });
test('phone: thumb up and down on the left is a backflip, down and up a front flip', async () => {
  const g = await open('phone', { save: { v: 1, stages: {}, set: { quality: 'low' } } }), { p, finger } = g; try {
    await p.evaluate(() => { game.opts.rivals = 0; game.start('fjord', { seed: 5 }); }); await g.ready(); await said(p); const [w, h] = g.size, x = w * 0.2, y = h * 0.6;
    for (const [way, key] of [[1, 'back'], [-1, 'front']]) { await p.evaluate(() => { window.flips.length = 0; }); await before(p); await finger.down(1, x, y); await flying(p); await finger.move(1, x, y - way * 70); await p.waitForTimeout(70); await finger.move(1, x, y - way * 20); await finger.move(1, x, y + way * 60); await p.waitForTimeout(60); await finger.up(1); await landed(p); const [e] = await p.evaluate(() => window.flips); assert.equal(e.type, 'flip'); assert.equal(e[key], 1, key); }
    assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
test('keyboard: W, S and E together make a backflip with a 360', async () => {
  const g = await open('desktop', { save: { v: 1, stages: {}, toy: 'kart', set: { quality: 'low' } } }), { p } = g; try {
    await p.evaluate(() => { game.opts.rivals = 0; game.start('fjord', { seed: 5 }); }); await g.ready(); await said(p); await before(p); await p.keyboard.down('w'); await flying(p); await p.keyboard.up('w'); await p.keyboard.down('s'); await p.keyboard.press('e'); await p.waitForTimeout(80); await p.keyboard.up('s'); await landed(p); const [e] = await p.evaluate(() => window.flips); assert.equal(e.type, 'flip'); assert.equal(e.back, 1); assert.equal(e.deg, 360); assert.match(await p.locator('.hud .big').innerText(), /backflip 360/i); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
