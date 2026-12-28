// Coins: where they lie, who can take them, and what a run pays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, stageOf } from '../src/data/stages.js';
import { Run } from '../src/sim/run.js';
import { touches, BIG } from '../src/sim/coins.js';
import { Save, clean } from '../src/game/save.js';
import { descend } from '../tools/dev/thumbs.mjs';
const worth = (l) => l.reduce((a, c) => a + c.v, 0), key = (l) => l.map((c) => [c.s.toFixed(2), c.h.toFixed(2), c.v].join()).join(' '), store = (raw) => { const m = new Map(raw ? [['hairpin-save-1', JSON.stringify(raw)]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('every stage has coins on the road, some of them big, and none in a parked car', () => {
  for (const s of STAGES) {
    const run = new Run({ stage: s, seed: 3 }), { road, coins } = run; assert.ok(coins.length >= 24 && coins.length <= 66, `${s.id}: ${coins.length}`); assert.ok(worth(coins) >= 36 && worth(coins) <= 110, `${s.id}: worth ${worth(coins)}`); assert.ok(coins.some((c) => c.v === BIG), s.id);
    for (const c of coins) { assert.ok(c.s > 40 && c.s < run.end, `${s.id} ${c.s}`); assert.ok(Math.abs(c.d) < road.hw[Math.round(c.s)] - 0.5, `${s.id} at ${c.s | 0}: ${c.d}`); assert.ok(c.h > 0.4 && c.h < 9, `${s.id} height ${c.h}`); for (const t of run.things) if (t.solid && c.h < t.h) assert.ok(Math.abs(c.s - t.s) > t.r || Math.abs(c.d - t.d) > t.r + 0.5, `${s.id}: coin in a ${t.kind}`); }
  }
});
test('they lie in the same places every time', () => { for (const s of STAGES.slice(0, 40)) assert.equal(key(new Run({ stage: s, seed: 1 }).coins), key(new Run({ stage: s, seed: 99 }).coins), s.id); });
test('the driving school has none', () => assert.equal(new Run({ stage: stageOf('school') }).coins.length, 0));
test('driving through a coin takes it once, flying over it does not, and rivals leave them', () => {
  const run = new Run({ stage: STAGES[0], rivals: 1 }), k = run.me, c = run.coins[0]; while (run.phase === 'count') run.step(); run.karts[1].reset(c.s - 3, c.d, 15); for (let i = 0; i < 60; i++) run.step(); assert.equal(c.got, 0, 'a rival drove through');
  k.reset(c.s - 1.2, c.d, 12); run.log.length = 0; for (let i = 0; i < 25; i++) run.step(); assert.ok(c.got > 0); assert.equal(run.purse, worth(run.coins.filter((q) => q.got))); const took = run.log.filter((e) => e.type === 'coin').length; assert.equal(took, run.coins.filter((q) => q.got).length);
  assert.ok(!touches({ s: 10, d: 0, h: 3, beta: 0, toy: k.toy }, { s: 10, d: 0, h: 0.6 })); assert.ok(touches({ s: 10, d: 0, h: 0, beta: 0, toy: k.toy }, { s: 10.5, d: 0.6, h: 0.6 })); assert.equal(run.result.coins, run.purse);
});
test('they change nothing about the drive', () => { const s = STAGES[7], a = descend(s, { seed: 4 }), b = new Run({ stage: s }); assert.ok(b.coins.length); const saved = a.me.done; const again = descend(s, { seed: 4 }, (r) => { for (const c of r.coins) c.got = 1; }); assert.equal(again.me.done, saved); });
test('without looking for them you get some, never all', () => { let sum = 0, all = 0; for (const id of ['meadow', 'hillstreet', 'maple', 'icerun', 'neon', 'lantern']) { const run = descend(stageOf(id), { seed: 2 }); sum += run.purse; all += worth(run.coins); } assert.ok(sum / all > 0.05 && sum / all < 0.5, `${sum} of ${all}`); });
test('coins are kept, and a damaged purse is mended', () => {
  const s = new Save(store()); assert.equal(s.data.coins, 0); s.earn(23); s.earn(0); s.earn(-5); assert.equal(s.data.coins, 23); assert.equal(new Save(s.store).data.coins, 23);
  for (const [raw, want] of [[-4, 0], ['x', 0], [12.7, 12], [NaN, 0], [1e12, 1e6]]) assert.equal(clean({ coins: raw }).coins, want, String(raw)); assert.equal(clean({ stages: {} }).coins, 0, 'older saves start with an empty purse');
});
