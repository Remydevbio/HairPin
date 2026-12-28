// Costumes with a tail: it leaves every seat over the edge, never through the vehicle or the rider, whatever the rider does.
import test from 'node:test'; import assert from 'node:assert/strict'; import { open } from './kit.mjs'; import { tails } from './tails.mjs';
/** Out of sight before the edge of the seat: loose cushions, the rubber round the cockpit, and a shell the rider is pressed against. */
const SOFT = /^(sofa|soapbox)\/|^trike\/brake$|^kart\/(dig|hang)$/;
test('tails in every move', { timeout: 90000, concurrency: true }, (t) => Promise.all([['trike', 'kart', 'soapbox'], ['cart', 'chair'], ['tub', 'luge'], ['sofa', 'donut', 'skate']].map((toys) => t.test(toys.join(', '), async () => {
  const g = await open('desktop'); try { assert.deepEqual((await tails(g.p, { toys })).filter((o) => o.what !== 'inside' || !SOFT.test(`${o.toy}/${o.move}`)), []); assert.deepEqual(g.errors, []); } finally { await g.close(); }
}))));
test('costumes keep their shape on every vehicle, and changing them leaves nothing behind', { timeout: 60000 }, async () => {
  const g = await open('desktop'); try {
    const { n, many } = await g.p.evaluate(async () => {
      const { TOYS } = await import('/src/data/toys.js'), { Toy } = await import('/src/render/toy.js'), many = [], t = await Toy.make(TOYS[0], 0), count = () => { let n = 0; t.root.traverse(() => n++); return n; }, out = []; out.push(count());
      for (const suit of ['cow', 'dino', 'bee', 'santa', 'ballet', 'astro', '']) { await t.dress({ suit }); for (let i = 0; i < 5; i++) t.update(0.016, null); out.push(count()); } for (let i = 0; i < 3; i++) { await t.dress({ suit: 'dino' }); await t.dress({ suit: '' }); } out.push(count()); t.dispose();
      for (const spec of TOYS) { const o = await Toy.make(spec, 0); for (const suit of ['bee', 'santa', 'ballet', 'astro']) { await o.dress({ suit }); for (const stunt of [0, 1, 0]) for (let i = 0; i < 3; i++) o.update(0.05, { beta: 0, speed: 15, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, inside: 1, stunt }); for (const e of o.extra) if (e.mesh && ![...e.mesh.geometry.attributes.position.array, ...e.g.quaternion.toArray()].every(Number.isFinite)) many.push(spec.id + ' ' + suit); } o.dispose(); }
      return { n: out, many };
    }); assert.deepEqual(many, [], 'costumes out of shape'); assert.ok(n[1] > n[0] + 20, 'the tail has bones'); assert.equal(n[7], n[0]); assert.equal(n[8], n[0]); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
