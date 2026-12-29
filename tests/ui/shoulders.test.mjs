// The rider's back, neck and shoulders: no bulge under the neck, and shoulders that stay up whatever the arms do.
import test from 'node:test'; import assert from 'node:assert/strict'; import { open } from './kit.mjs'; import { MOVES } from './limbs.mjs';
test('the back runs smoothly into the neck, and the shoulders do not sag', { timeout: 60000 }, async () => {
  const g = await open('desktop'); try {
    const { back, low } = await g.p.evaluate(async (MOVES) => {
      const { THREE } = await import('/src/render/lib.js'), { TOYS } = await import('/src/data/toys.js'), { Toy } = await import('/src/render/toy.js'), REST = (await import('/src/data/rider.json')).default.joints, low = [], v = new THREE.Vector3(); let back = null;
      for (const spec of TOYS) {
        const t = await Toy.make(spec, 0), { rider: r } = t; if (!back) { // how far the middle of the back stands out: at the shoulder blades and under the neck (heights above the hips)
          const P = r.mesh.geometry.attributes.position, out = (a, b) => { let z = 0; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (Math.abs(v.x) < 0.03 && v.y > a && v.y < b) z = Math.min(z, v.z); } return -z; }; back = { blades: out(0.28, 0.36), neck: out(0.43, 0.49), nape: out(0.52, 0.56) };
        }
        for (const [move, m] of Object.entries(MOVES)) {
          const k = { beta: 0, speed: 12, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, inside: 1, ...m }; for (let i = 0; i < 60; i++) t.update(0.015, k, { cheer: k.cheer ?? 0 });
          for (const s of 'LR') { const y = v.subVectors(r.J['arm' + s], r.J.chest).applyQuaternion(r.D.chest.clone().invert()).y - (REST['arm' + s][1] - REST.chest[1]); if (y < -0.036) low.push(`${spec.id} ${move} ${s} ${(y * 100).toFixed(1)} cm`); }
        } t.dispose();
      } return { back, low };
    }, MOVES);
    assert.ok(back.blades > 0.08 && back.neck < back.blades + 0.002 && back.nape < back.neck - 0.02, JSON.stringify(back)); assert.deepEqual(low, []); assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
});
