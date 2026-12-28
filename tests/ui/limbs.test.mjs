// The rider's arms and legs: never through the vehicle, hands on what they hold, boots on the road and not in it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { open } from './kit.mjs'; import { limbs } from './limbs.mjs';
/** Out of sight inside the soapbox's nose, or pressed into something soft. */
const HIDDEN = new Set(['soapbox/shin', 'soapbox/foot', 'soapbox/thigh', 'trike/thigh', 'chair/push1']), LYING = new Set(['soapbox/stunt', 'soapbox/brake', 'soapbox/hurt']);
test('every move on every vehicle', { timeout: 60000 }, async () => {
  const g = await open('desktop'); try {
    const bad = (await limbs(g.p)).filter(({ toy, move, what, at, n }) => what === 'through' ? n > 2 && !HIDDEN.has(`${toy}/${at.slice(0, -1)}`) && !HIDDEN.has(`${toy}/${move}`) && !LYING.has(`${toy}/${move}`) : what === 'reach' ? n > 0.115 : n > 0.03);
    assert.deepEqual(bad, []); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
