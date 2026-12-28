import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, behind, stageOf } from '../src/data/stages.js';
import { openBefore } from '../src/data/unlock.js';
import { Save, clean } from '../src/game/save.js';
const fresh = (raw) => { const m = new Map(raw ? [['hairpin-save-1', JSON.stringify(raw)]] : []); return new Save({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }); }, run = (place = 0) => ({ time: 60, points: 100, place }), open = (s) => STAGES.filter((q) => s.isOpen(q)).map((q) => q.id);
/** Drives every open stage in turn until nothing new opens. */
const career = (stars, place) => { const s = fresh(); for (let more = true; more; ) { more = false; for (const q of STAGES) if (s.isOpen(q) && !s.data.stages[q.id]) { s.record(q.id, run(place(q)), stars(q), null); more = true; } } return s; };

test('a new player starts with three stages', () => assert.deepEqual(open(fresh()), ['meadow', 'coast', 'hillstreet']));
test('stars alone are not enough for the stages that ask for a place', () => { const gates = STAGES.filter((q) => q.top); assert.equal(gates.length, 14); for (const q of gates) { assert.ok(stageOf(q.top.id).n < q.n, `${q.id} asks for a stage that comes later`); assert.equal(behind(stageOf(q.top.id)), q); } const s = career(() => [true, true, true], () => 5); for (const q of gates) assert.ok(!s.isOpen(q), q.id); assert.ok(STAGES.filter((q) => !q.top).every((q) => s.isOpen(q)), 'the others need no place'); });
test('two stars a stage and good places open everything', () => assert.equal(open(career(() => [true, true, false], (q) => (q.id === 'finale' ? 1 : 3))).length, 40));
test('the last stage wants a win', () => { const s = career(() => [true, true, true], () => 3); assert.ok(!s.isOpen(STAGES[39])); assert.equal(open(s).length, 39); s.record('finale', run(1), [true, true, true], null); assert.ok(s.isOpen(STAGES[39])); });
test('one star a stage does not reach the end', () => { const n = open(career(() => [true, false, false], () => 1)).length; assert.ok(n >= 5 && n < 20, `${n} open`); });
test('driving alone neither counts as a place nor takes one away', () => { const s = fresh(), hair = STAGES[5]; for (const q of STAGES.slice(0, 5)) s.record(q.id, run(0), [true, true, true], null); assert.ok(s.stars >= hair.need && !s.isOpen(hair)); s.record(hair.top.id, run(4), [true, true, true], null); assert.ok(!s.isOpen(hair)); s.record(hair.top.id, run(2), [true, true, true], null); assert.ok(s.isOpen(hair)); s.record(hair.top.id, run(0), [true, true, true], null); s.record(hair.top.id, run(8), [true, true, true], null); assert.equal(s.of(hair.top.id).place, 2); assert.ok(s.isOpen(hair)); });
test('what an older save had open stays open, for good', () => {
  const old = { v: 1, stages: { meadow: { stars: [true, true, true], time: 50, points: 5, place: 1 }, coast: { stars: [true, true, true], time: 50, points: 5, place: 1 }, hillstreet: { stars: [true, true, false], time: 50, points: 5, place: 1 } }, set: {} };
  assert.deepEqual(openBefore(8), ['splash', 'hairpins', 'maple', 'garage']); const s = fresh(old); for (const id of ['splash', 'hairpins', 'maple', 'garage']) assert.ok(s.isOpen(stageOf(id)), id); assert.ok(!s.isOpen(stageOf('oldtown'))); assert.equal(s.of('meadow').place, 0, 'a place among four does not count'); const again = clean(JSON.parse(JSON.stringify(s.data))); assert.deepEqual(again.open, s.data.open); s.record('meadow', run(1), [false, false, false], null); assert.equal(clean(JSON.parse(JSON.stringify(s.data))).stages.meadow.place, 1, 'new places are kept'); });
test('a damaged list of open stages is harmless', () => { for (const bad of [5, 'x', {}, [null, 7, {}]]) assert.deepEqual(clean({ open: bad, stages: {} }).open, []); });
