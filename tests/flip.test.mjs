// Flips: the gesture, landing, falling, names and points, and the wooden ramps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoadBuilder, F_LIP } from '../src/sim/road.js';
import { Kart, newInput } from '../src/sim/kart.js';
import { BIG, SMALL } from '../src/sim/ramps.js';
import { flight, usualSpeed } from '../src/sim/coins.js';
import { flipName } from '../src/sim/score.js';
import { Run } from '../src/sim/run.js';
import { STAGES, stageOf } from '../src/data/stages.js';
import { TOYS, toyOf } from '../src/data/toys.js';
const road = (ramps) => Object.assign(new RoadBuilder().set({ grade: 8, hw: 8, bank: 0 }).go(500).build(), { ramps });
/** Drives over a ramp 40 metres ahead; `f(input, seconds in the air or -1, kart)` moves the thumbs. */
function jump(f, { toy = 'trike', V = 24, size = BIG, d = 0, seconds = 4, assist = 0.25 } = {}) { const k = new Kart(road([{ s: 60, d: 0, ...size }]), toyOf(toy), 0), i = newInput(), ev = []; k.assist = assist; k.reset(20, d, V); let top = 0; for (let n = 0; n < seconds * 120; n++) { f(i, k.air ? k.airT : -1, k); k.step(i); top = Math.max(top, k.h); ev.push(...k.events.splice(0)); } return { k, ev, top, of: (t) => ev.filter((e) => e.type === t) }; }
/** Strokes from one end of the left stick to the other, starting `from` seconds after the take-off. */
const strokes = (dir, n = 1, from = 0.05) => (i, t) => { const u = Math.floor((t - from) / 0.1); i.lean = t < 0 || u < 0 || u > 2 * n - 1 ? 0 : u % 2 ? -dir : dir; };

for (const t of TOYS) test(`${t.id}: up and down is a backflip, down and up a front flip, both land on the wheels`, () => {
  for (const [dir, key] of [[1, 'back'], [-1, 'front']]) { const { k, of } = jump(strokes(dir), { toy: t.id }), f = of('flip'); assert.equal(of('launch')[0].ramp, true); assert.equal(f.length, 1, key); assert.equal(f[0][key], 1); assert.equal(f[0].back + f[0].front, 1); assert.equal(f[0].rough, false); assert.equal(f[0].deg, 0); assert.equal(of('bail').length, 0); assert.ok(Math.abs(k.flip) < 0.01 && k.V > 12); }
});
test('the vehicle turns one way only, all the way round', () => { let turned = 0, last = 0; jump((i, t, k) => { strokes(1)(i, t); const step = Math.atan2(Math.sin(k.flip - last), Math.cos(k.flip - last)); if (k.air) assert.ok(step > -1e-6, 'never back'); turned += k.air ? step : 0; last = k.flip; }); assert.ok(Math.abs(turned - Math.PI * 2) < 0.1, String(turned)); });
test('twice in one jump is a double, a small ramp has room for one', () => { const two = jump(strokes(1, 2), { V: 27 }); assert.equal(two.of('flip')[0]?.back, 2); assert.equal(two.of('bail').length, 0); assert.equal(jump(strokes(-1), { size: SMALL, V: 22 }).of('flip')[0]?.front, 1); });
test('with a circle of the right stick it is a flip with a 360', () => { for (const way of [1, -1]) { const { of, k } = jump((i, t) => { strokes(1)(i, t); const u = (t - 0.05) / 0.6; i.dx = u > 0 && u < 1 ? Math.sin(u * 2 * Math.PI) * way : 0; i.dy = u > 0 && u < 1 ? Math.cos(u * 2 * Math.PI) : 0; }, { toy: 'kart', V: 26 }), f = of('flip')[0]; assert.equal(f?.back, 1); assert.equal(f.deg, 360); assert.equal(of('spin').length, 1); assert.ok(Math.abs(k.beta) < 0.2 && k.bail === 0); } });
test('a stroke just before the edge counts, one long before does not', () => { const at = (m) => jump((i, t, k) => { const u = k.s - (64.2 - m); i.lean = u > -3 && u < 0 ? 1 : u >= 0 && u < 1.5 ? -1 : 0; }).of('flip').length; assert.equal(at(2), 1); assert.equal(at(14), 0); });
test('leaning or braking alone turns nothing over, and on the road the stroke is a push', () => { for (const lean of [1, -1, 0]) assert.equal(jump((i) => { i.lean = lean; }).of('flipping').length, 0); const { of } = jump((i, t, k) => { const u = k.s - 24; i.lean = u > 0 && u < 6 ? 1 : u >= 6 && u < 9 ? -1 : 0; }); assert.equal(of('push').length, 1); assert.equal(of('flipping').length, 0); });
test('begun too late, it ends on the head: the rider falls and loses speed', () => { const air = jump(() => {}).of('land')[0].t, { of } = jump(strokes(1, 1, air - 0.52), { assist: 0 }); assert.equal(of('flip').length, 0); assert.equal(of('bail').length, 1); assert.equal(of('hit')[0].bail, true); const last = jump(strokes(1, 1, air - 0.3)); assert.equal(last.of('flipping').length, 0, 'with no time at all nothing begins'); assert.equal(last.of('bail').length, 0); });
test('steering help makes room for a flip on a short jump', () => { const V = 15, size = SMALL, air = jump(() => {}, { V, size }).of('land')[0].t; assert.ok(air > 0.5 && air < 0.95, String(air)); const from = air - 0.72, how = (assist) => jump(strokes(1, 1, from), { V, size, assist }), rough = (r) => Math.abs(r.of('flip')[0]?.rough ? 1 : 0) + r.of('bail').length; assert.ok(rough(how(0.5)) <= rough(how(0))); assert.equal(how(0.5).of('flip')[0]?.rough, false); });
test('names', () => { assert.equal(flipName(1, 0), 'Backflip'); assert.equal(flipName(0, 1, 180), 'Front flip 180'); assert.equal(flipName(2, 0, 360), 'Double backflip 360'); assert.equal(flipName(0, 3), 'Triple front flip'); assert.equal(flipName(1, 1), 'Backflip, front flip'); });
test('points: more for two, more with a turn, little when crooked; a fall loses the chain', () => {
  const run = new Run({ stage: STAGES[0], rivals: 0 }), sc = run.score, pay = (e) => { sc.chain = 0; sc.flip({ back: 0, front: 0, deg: 0, rough: false, ...e }); return sc.chain; }, one = pay({ back: 1 }); assert.ok(pay({ back: 2 }) > one * 2); assert.ok(pay({ back: 1, deg: 360 }) > one * 1.5); assert.ok(pay({ front: 1 }) > one); assert.ok(pay({ back: 1, rough: true }) < one / 2); assert.equal(sc.stats.flip, 6);
  sc.chain = 900; sc.mult = 2; sc.step(1 / 120, [{ type: 'hit', hard: 9.4, side: 0, bail: true }]); assert.equal(sc.chain, 0);
});
test('ramps: only where there is no real jump, clear of parked things, and everybody lands on the road', () => {
  let n = 0; const none = []; for (const s of STAGES) {
    const run = new Run({ stage: s, seed: 8 }), { road: r } = run, lips = [...Array(r.n).keys()].filter((i) => i && r.has(i, F_LIP) && !r.has(i - 1, F_LIP)), big = lips.some((i) => flight(r, i, 0, usualSpeed(s, r, i)).length > 7); if (big) { assert.equal(r.ramps.length, 0, s.id); continue; } if (!r.ramps.length && !lips.length) none.push(s.id); n += r.ramps.length;
    for (const q of r.ramps) { assert.ok(Math.abs(q.d) + q.w < r.hw[q.s], s.id); assert.ok(2 * r.hw[q.s] - 2 * q.w > 3.4, `${s.id}: room to pass`); for (const t of run.things) assert.ok(t.s < q.s - 8 || t.s > q.s + 40 || Math.abs(t.d - q.d) > q.w + t.r, `${s.id}: ${t.kind} on the ramp`); assert.ok(run.coins.some((c) => c.h > 1.2 && c.s > q.s && c.s < q.s + 45), `${s.id}: coins in the air`); }
    for (const q of r.ramps) for (const f of [0.75, 1, 1.2]) { const k = new Kart(r, toyOf('trike'), 0), i = newInput(); k.reset(q.s - 6, q.d, usualSpeed(s, r, q.s) * f); let air = 0; for (let t = 0; t < 500; t++) { i.steer = Math.max(-1, Math.min(1, (q.d * 0.8 - k.d) * 0.3 - k.chi * 3)); k.step(i); if (k.air) air++; else if (air) break; } assert.ok(air > 40, `${s.id}: ${air} ticks in the air`); assert.equal(k.fall, 0, s.id); assert.ok(!k.events.some((e) => e.type === 'fall' || e.type === 'hit'), `${s.id} at ${q.s} x${f}`); }
  } assert.ok(n >= 25, `${n} ramps`); assert.deepEqual(none, ['splash', 'garage', 'icerun', 'neonslide', 'mine', 'tea', 'glacier'], 'three have crests that throw you up, four are too twisty or closed in');
});
test('ramps are always in the same place, and coming from the side you slide along them', () => {
  const a = new Run({ stage: stageOf('fjord'), seed: 1 }).road.ramps, b = stageOf('fjord').road(); assert.equal(a.length, 3); assert.ok(b); const k = new Kart(road([{ s: 60, d: 0, ...BIG }]), toyOf('trike'), 0), i = newInput(); k.reset(50, 2.4, 20); for (let t = 0; t < 120; t++) { i.steer = k.s < 66 ? -0.8 : 0; k.step(i); assert.equal(k.air, false); if (k.s > 60.4 && k.s < 64) assert.ok(k.d > BIG.w, `inside at ${k.s.toFixed(1)}: ${k.d.toFixed(2)}`); }
});
test('rivals who like to show off flip too, and hardly ever fall', () => { let flips = 0, falls = 0; for (const id of ['bigair', 'fjord', 'rooftops']) { const run = new Run({ stage: stageOf(id), seed: 4, bot: true, skill: 0.9 }), was = run.karts.map(() => 0); while (!run.me.done && run.time < 150) { run.step(); run.log.length = 0; for (const k of run.karts) { if (!k.slot) continue; if (k.flipTo && !was[k.slot]) flips++; was[k.slot] = k.flipTo; if (k.bail > 1.495) falls++; } } } assert.ok(flips > 8, `${flips} flips`); assert.ok(falls <= flips / 8, `${falls} falls`); });
