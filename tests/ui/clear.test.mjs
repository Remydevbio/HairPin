import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../../src/data/stages.js';
import { open } from './kit.mjs';
import { scan } from './clear.mjs';

const ALL = ['school', ...STAGES.map((s) => s.id)], N = 3;
// browsers side by side share the stages
test('nothing solid stands on the road', { concurrency: N, timeout: 120000 }, (t) => Promise.all(Array.from({ length: N }, (_, k) => t.test(`part ${k + 1} of ${N}`, async () => {
  const g = await open('desktop'), bad = []; try { for (const id of ALL.filter((_, i) => i % N === k)) { const out = await scan(g.p, id); for (const w in out) bad.push(`${id}: ${w} at ${out[w].map(([a, b]) => `${a}-${b}`).join(', ')}`); } } finally { await g.close(); }
  assert.deepEqual(bad, []); assert.deepEqual(g.errors, []);
}))));
