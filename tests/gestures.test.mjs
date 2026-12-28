import test from 'node:test';
import assert from 'node:assert/strict';
import { RoadBuilder } from '../src/sim/road.js';
import { Kart, wantAngle, newInput, FULL, PEAK, bite, angleFor } from '../src/sim/kart.js';
import { TOYS, toyOf } from '../src/data/toys.js';
const DEG = Math.PI / 180, straight = () => new RoadBuilder().set({ grade: 8, hw: 60, bank: 0 }).go(900).build();
/** Drives a straight road at speed and hands the sticks to `f(seconds, input)`. */
function ride(toy, seconds, f, V = 24) { const k = new Kart(straight(), toyOf(toy), 0), inp = newInput(), ev = []; k.reset(20, 0, V); k.assist = 0; for (let i = 0; i < seconds * 120; i++) { f(i / 120, inp, k); k.step(inp); ev.push(...k.events.splice(0)); } return { k, ev }; }

test('the further the right stick goes, the bigger the slide', () => { let last = -1; for (let x = 0.15; x <= 1; x += 0.05) { const a = wantAngle(x, 0, 0); assert.ok(a > last, `x=${x}`); assert.ok(Math.abs(wantAngle(-x, 0, 0) + a) < 1e-9); last = a; } assert.ok(Math.abs(last - FULL) < 0.12); });
test('the pull of a slide grows up to its best angle, then fades', () => { for (let d = 1; d < 38; d++) assert.ok(bite(d * DEG) > bite((d - 1) * DEG)); assert.ok(bite(70 * DEG) < bite(PEAK)); for (const s of [0.2, 0.5, 0.9]) assert.ok(Math.abs(bite(angleFor(s)) - s) < 0.01); });
for (const t of TOYS) {
  test(`${t.id}: half a push holds a steady slide`, () => { const { k } = ride(t.id, 1.2, (s, i) => { i.dx = 0.55; i.steer = -0.8; }); const a = k.beta / DEG; assert.ok(a > 15 && a < 45, `angle ${a.toFixed(0)}`); });
  for (const way of [1, -1]) test(`${t.id}: a circle with the stick is one 360, ${way > 0 ? 'right' : 'left'}`, () => { const { k, ev } = ride(t.id, 2.6, (s, i) => { const u = s / 0.75; if (u < 1) { i.dx = Math.sin(u * 2 * Math.PI) * way; i.dy = Math.cos(u * 2 * Math.PI); } else i.dx = i.dy = 0; }); const spins = ev.filter((e) => e.type === 'spin'); assert.equal(spins.length, 1, 'spins'); assert.equal(spins[0].turns, 1); assert.ok(Math.abs(k.beta) < 0.15, `points down the road again (${(k.beta / DEG).toFixed(0)})`); });
  test(`${t.id}: stick down turns round, letting go turns back`, () => { let held = 0; const { k, ev } = ride(t.id, 3.4, (s, i, kart) => { i.dy = s > 0.3 && s < 2 ? -1 : 0; if (s > 1.4 && s < 1.41) held = Math.abs(kart.beta); }); assert.ok(held > 150 * DEG && held < 210 * DEG, `held ${(held / DEG).toFixed(0)}`); assert.ok(ev.some((e) => e.type === 'back180')); assert.ok(Math.abs(Math.sin(k.beta)) < 0.2 && Math.cos(k.beta) > 0, 'forward again'); });
}
test('two circles make a 720', () => { const { ev } = ride('kart', 3, (s, i) => { const u = s / 0.65; if (u < 2) { i.dx = Math.sin(u * 2 * Math.PI); i.dy = Math.cos(u * 2 * Math.PI); } else i.dx = i.dy = 0; }); assert.equal(Math.max(...ev.filter((e) => e.type === 'spin').map((e) => e.turns)), 2); });
test('stick at rest: the kart keeps straight', () => { const { k, ev } = ride('trike', 3, () => {}); assert.ok(Math.abs(k.d) < 0.3 && Math.abs(k.beta) < 0.02); assert.equal(ev.length, 0); });
