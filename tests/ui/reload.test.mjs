import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open } from './kit.mjs';
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')), SAVE = { v: 1, stages: { meadow: { stars: [true, true, false], time: 50.5, points: 4000, place: 2, ghost: null } }, set: { quality: 'low' } };
test('the settings show the version and reload the game without touching the progress', async () => {
  const g = await open('phone', { save: SAVE }), { p } = g; try {
    await p.tap('button:has-text("Settings")'); const row = p.locator('.version'); assert.ok((await row.innerText()).includes(version)); assert.doesNotMatch(await p.locator('.settings').innerText(), /run you are in/);
    const asked = new Map(); p.on('request', (r) => asked.set(new URL(r.url()).pathname, r.headers()['cache-control'])); await p.evaluate(() => { window.before = true; });
    // without a connection the game stays as it is
    await p.context().setOffline(true); await row.locator('button').tap(); await p.waitForFunction(() => /No connection/.test(document.querySelector('.settings').innerText)); assert.equal(await p.evaluate(() => window.before && !document.querySelector('.version button').disabled), true); await p.context().setOffline(false); g.errors.length = 0;
    asked.clear(); await row.locator('button').tap(); await p.waitForFunction(() => !window.before && window.game?.state === 'home' && !window.game.busy, null, { timeout: 30000 });
    assert.ok(asked.has('/')); assert.ok([...asked.keys()].some((k) => k.endsWith('.webp')), 'pictures were asked for again'); assert.deepEqual(await p.evaluate(() => [game.save.stars, game.save.of('meadow').time]), [2, 50.5]); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
test('leaving the settings calls the reload off, and a run is not lost without a word', async () => {
  const g = await open('desktop', { save: SAVE }), { p } = g; try {
    await p.evaluate(() => { window.before = true; game.start('meadow'); }); await g.ready(); await p.keyboard.press('Escape'); await p.locator('button:has-text("Settings")').click(); assert.match(await p.locator('.settings').innerText(), /The run you are in ends/);
    await p.route('**/*', async (r) => { await new Promise((f) => setTimeout(f, 300)); await r.continue().catch(() => {}); }); await p.locator('.version button').click(); await p.locator('button:has-text("Done")').click(); await p.waitForTimeout(2500); assert.deepEqual(await p.evaluate(() => [window.before, game.state]), [true, 'pause']); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
