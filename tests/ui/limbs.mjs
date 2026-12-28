/** Everything the rider does, as numbers of a kart. */
export const MOVES = { seat: {}, left: { steerV: 1, beta: 0 }, slide: { beta: 0.7, against: 0 }, foot: { beta: 0.6, foot: 1, inside: 1 }, dig: { beta: 0.6, foot: 1, dig: 1, inside: 1 }, hang: { beta: 0.6, hang: 1, inside: 1 }, curl: { beta: 2, curl: 1, whirl: 1 }, legs: { beta: 2, curl: -1, whirl: 1 }, tuck: { tuck: 1, rock: 1 }, brake: { brake: 1, rock: -1 }, push1: { rowT: 0.02 }, push2: { rowT: 0.3 }, push3: { rowT: 0.55 }, stunt: { stunt: 1 }, kick: { hitT: 0.2, hitAt: 0.18, hitSide: 1, hitKind: 'kick' }, punch: { hitT: 0.14, hitAt: 0.12, hitSide: 1, hitKind: 'punch' }, hurt: { struckT: 0.16, struckSide: 1 }, bail: { bail: 1 }, cheer: { cheer: 2 } };
/** Only for pictures: the vehicle alone. */
export const EMPTY = { empty: 1 };
/**
 * Puts the rider through every move on every vehicle and looks for limbs that go through it: a line along each limb must not cross the vehicle's surface.
 * Returns a list of { toy, move, what, at, n }: `through` a limb crossing (n: how many of the moments), `reach` a hand that misses what it holds (metres), `under` a boot below the road (metres).
 */
export const limbs = (p, toys = null, moves = MOVES) => p.evaluate(async ({ toys, moves }) => {
  const { THREE } = await import('/src/render/lib.js'), { TOYS } = await import('/src/data/toys.js'), { Toy } = await import('/src/render/toy.js'), { touchDown } = await import('/src/render/poses.js'), out = new Map(), ray = new THREE.Raycaster(), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3();
  const add = (toy, move, what, at, n) => { const key = [toy, move, what, at].join(), o = out.get(key); if (!o) out.set(key, { toy, move, what, at, n }); else o.n = what === 'through' ? o.n + n : Math.max(o.n, n); };
  for (const spec of TOYS) {
    if (toys && !toys.includes(spec.id)) continue; const t = await Toy.make(spec, 0), parts = []; t.body.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) { const m = new THREE.Mesh(o.geometry, mat); m.matrixAutoUpdate = false; parts.push([o, m]); } });
    for (const [move, kart] of Object.entries(moves)) for (const side of kart.inside || kart.hitSide || kart.struckSide ? [1, -1] : [1]) for (const at of [0.3, 0.55, 0.9, 1.35]) {
      const k = { beta: 0, speed: 12, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, inside: 1, ...kart }; if (side < 0) { k.beta *= -1; for (const n of ['inside', 'hitSide', 'struckSide']) if (kart[n]) k[n] *= -1; } t.t = at - 0.4; for (let i = 0; i < 40; i++) t.update(0.01, k, { cheer: k.cheer ?? 0 });
      t.root.updateMatrixWorld(true); for (const [o, m] of parts) m.matrixWorld.copy(o.matrixWorld); const { J, D } = t.rider, W = t.body.matrixWorld, seg = (name, x, y, skip = 0, stop = 1) => { a.copy(x).lerp(y, skip).applyMatrix4(W); b.copy(x).lerp(y, stop).applyMatrix4(W); d.subVectors(b, a); const L = d.length(); ray.set(a, d.normalize()); ray.far = L; const hits = []; for (const [, m] of parts) m.raycast(ray, hits); if (hits.length) { hits.sort((x, y) => x.distance - y.distance); const q = hits[0].point; add(spec.id, move, 'through', name, 1); const e = out.get([spec.id, move, 'through', name].join()); e.spot ??= q.toArray().map((c) => Math.round(c * 100)); } };
      for (const s of 'LR') { seg('thigh' + s, J['thigh' + s], J['shin' + s], 0.3); seg('shin' + s, J['shin' + s], J['foot' + s]); v.copy(t.rider.sole[s]).applyQuaternion(D['foot' + s]).multiplyScalar(0.15).add(J['foot' + s]); seg('foot' + s, J['foot' + s], v); seg('arm' + s, J['arm' + s], J['fore' + s]); seg('fore' + s, J['fore' + s], J['hand' + s], 0, 0.9);
        d.copy(t.rider.hold(s)).sub(v.fromArray(t.p['hand' + s])); const loose = (v.y > t.p.hips[1] + 0.34 && v.distanceTo(t.a.grip[s]) > 0.12) || (move === 'hang' && !touchDown(spec.id, true) && s === (side > 0 ? 'R' : 'L')); if (d.length() > 0.035 && !loose) add(spec.id, move, 'reach', 'hand' + s, +d.length().toFixed(3)); for (const q of t.rider.soles(s)) { v.copy(q).applyMatrix4(W); if (v.y < -0.02) add(spec.id, move, 'under', 'foot' + s, +(-v.y).toFixed(3)); } }
      seg('back', J.hips, J.chest, 0.4); seg('neck', J.chest, J.head); v.set(0, 0.22, 0.02).applyQuaternion(D.head).add(J.head); seg('head', J.head, v);
    }
    t.dispose();
  }
  return [...out.values()];
}, { toys, moves });
