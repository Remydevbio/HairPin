// The full screen button: stage menu, pause menu, F key, and what the player reads when the browser says no.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { open } from './kit.mjs';
const label = (p, sel, want) => p.waitForFunction(([s, w]) => { const b = document.querySelector(s); return (b?.getAttribute('aria-label') ?? b?.textContent) === w; }, [sel, want], { timeout: 2000 }); // the event comes one frame after the switch
const SAVE = { v: 1, stages: {}, set: { quality: 'low' } }, on = (p, want) => p.waitForFunction((w) => !!document.fullscreenElement === w, want, { timeout: 4000 });
test('on a phone: from the stage menu and from the pause menu', async () => {
  const g = await open('phone', { save: SAVE }), { p } = g; try {
    const corner = p.locator('.tools .full'); assert.equal(await corner.getAttribute('aria-label'), 'Full screen'); await corner.tap(); await on(p, true); await label(p, '.tools .full', 'Leave full screen'); await corner.tap(); await on(p, false);
    await p.tap('button.main'); await g.ready(); await p.tap('.stop'); const b = p.locator('.pause .full'); assert.equal(await b.textContent(), 'Full screen'); await b.tap(); await on(p, true); await label(p, '.pause .full', 'Leave full screen');
    await p.locator('text=Go on').tap(); assert.equal(await p.evaluate(() => game.state), 'run'); assert.ok(await p.evaluate(() => !!document.fullscreenElement)); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
test('F switches while driving; leaving any other way pauses', async () => {
  const g = await open('desktop', { save: SAVE }), { p } = g; try {
    await p.evaluate(() => { game.start('meadow'); }); await g.ready(); await p.keyboard.press('KeyF'); await on(p, true); await p.keyboard.press('KeyF'); await on(p, false); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => game.state), 'run');
    await p.keyboard.press('KeyF'); await on(p, true); await p.waitForTimeout(400); await p.evaluate(() => document.exitFullscreen()); await on(p, false); await p.waitForFunction(() => game.state === 'pause', null, { timeout: 2000 });
  } finally { await g.close(); }
});
test('a page that may not go full screen says so and returns to the same menu', async () => {
  const g = await open('desktop', { save: SAVE }), { p } = g; try {
    await p.evaluate(() => { Object.defineProperty(document, 'fullscreenEnabled', { value: false }); Object.defineProperty(document, 'webkitFullscreenEnabled', { value: false }); game.home(); }); await p.click('.tools .full'); assert.match(await p.textContent('.notice p'), /does not offer it/); await p.locator('text=OK').click(); assert.equal(await p.evaluate(() => game.screens.name), 'home'); assert.equal(await p.locator('.card').count(), 40);
  } finally { await g.close(); }
});
