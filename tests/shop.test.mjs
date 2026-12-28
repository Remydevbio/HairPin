// The shop: what is on the shelves, what it costs, and that only coins from the road open it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { HATS, SUITS, SHELVES, wareOf, shelfOf } from '../src/data/shop.js';
import { Save, clean } from '../src/game/save.js';
import { TOYS } from '../src/data/toys.js';
import { WAYS } from '../src/render/tail.js';
const at = (p) => new URL('../public/assets/' + p, import.meta.url), all = SHELVES.flatMap((s) => s.goods), store = (raw) => { const m = new Map(raw ? [['hairpin-save-1', JSON.stringify(raw)]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('twenty different hats, each with a name, a line, a model and a picture', () => {
  assert.equal(HATS.length, 20); for (const k of ['key', 'name', 'note']) assert.equal(new Set(all.map((o) => o[k])).size, all.length, k); for (const s of SHELVES) for (const o of [s.own, ...s.goods]) assert.ok(existsSync(at(`shop/${o.key}.webp`)), 'picture of ' + o.name);
  for (const o of HATS) { assert.ok(statSync(at(`models/${o.key}.glb`)).size < 330e3, o.name); const b = readFileSync(at(`models/${o.key}.glb`)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); assert.ok(j.nodes.some((n) => n.name === 'hat'), o.name); assert.equal(j.nodes.some((n) => n.name === 'spin'), !!o.spin, o.name + ' turns'); for (const m of j.meshes) for (const p of m.primitives) assert.ok('_AO' in p.attributes && 'NORMAL' in p.attributes, o.name); }
});
test('eighteen suits, each with its colours, and with the parts that stick out where it says so', () => {
  assert.equal(SUITS.length, 18); const bones = JSON.parse(readFileSync(new URL('../src/data/rider.json', import.meta.url))).joints;
  for (const o of SUITS) {
    const f = readFileSync(at(`tex/${o.key}.webp`)); assert.ok(f.length < 340e3, o.name); assert.equal(f.toString('latin1', 8, 12), 'WEBP'); assert.ok(f.includes('ALPH'), o.name + ' says what it is made of'); assert.equal(existsSync(at(`models/${o.key}.glb`)), !!o.parts, o.name); if (!o.parts) continue;
    const b = readFileSync(at(`models/${o.key}.glb`)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); assert.ok(b.length < 340e3, o.name); assert.ok(j.nodes.length > 0); for (const n of j.nodes) { const [bone, fly] = n.name.split('_'); assert.match(bone, /^(chest|hips|(arm|fore|shin|foot)[LR])$/, o.name); assert.ok(fly === undefined || (/^(fly|tail|pack|wing[LR])$/.test(fly) && /chest|hips/.test(bone)), n.name); assert.ok(bones[bone], bone); }
  }
});
test('what sticks out of a suit knows its way round every seat', () => {
  const folds = JSON.parse(readFileSync(new URL('../src/data/folds.json', import.meta.url))), ids = TOYS.map((t) => t.id).sort(); for (const [name, table] of Object.entries({ WAYS, folds })) assert.deepEqual(Object.keys(table).sort(), ids, name);
  for (const id of ids) { const w = WAYS[id]; assert.ok(w.over >= 1 && w.over < w.at.length, id); for (const p of w.at) assert.ok(p.length === 3 && p.every(Number.isFinite), id); assert.ok(w.at.at(-1)[2] < -0.4, id + ': a tail ends behind the rider'); const [deg, wide] = folds[id]; assert.equal(deg.length, 32); assert.equal(wide.length, 32); assert.ok(deg.every((d) => d >= -20 && d <= 110) && wide.every((p) => p > 0 && p <= 100), id); }
});
test('nothing is given away, and the dear things are far away', () => {
  for (const s of SHELVES) { assert.equal(s.own.price, 0); assert.equal(s.own.id, ''); s.goods.forEach((o, i) => assert.ok(o.price >= 60 && (!i || o.price >= s.goods[i - 1].price), o.name)); } assert.ok(Math.min(...all.map((o) => o.price)) / 28 > 2, 'a good run must not pay for anything alone'); assert.ok(all.reduce((a, o) => a + o.price, 0) / 28 > 150, 'the whole shop takes long');
});
test('buying takes the coins once and puts the thing on; without coins nothing happens', () => {
  const s = new Save(store({ v: 1, coins: 100 })), cap = wareOf('hat', 'cap'), cone = wareOf('hat', 'cone'); assert.equal(s.has(cap), false); assert.equal(s.wear(cap), false); assert.equal(s.data.wear.hat, '');
  assert.equal(s.buy(cap), true); assert.equal(s.data.coins, 40); assert.equal(s.data.wear.hat, 'cap'); assert.equal(s.buy(cap), true); assert.equal(s.data.coins, 40, 'paid twice'); assert.equal(s.buy(cone), false); assert.deepEqual([s.data.coins, s.data.owned, s.data.wear.hat], [40, ['hat_cap'], 'cap']);
  assert.equal(s.wear(shelfOf('hat').own), true); assert.equal(s.data.wear.hat, ''); const again = new Save(s.store); assert.deepEqual([again.data.coins, again.data.owned], [40, ['hat_cap']]);
});
test('hat and suit are worn together and changed one by one', () => {
  const s = new Save(store({ v: 1, coins: 200 })); assert.equal(s.buy(wareOf('hat', 'cap')), true); assert.equal(s.buy(wareOf('suit', 'pyjamas')), true); assert.deepEqual([s.data.coins, s.data.wear], [40, { hat: 'cap', suit: 'pyjamas' }]); assert.equal(s.wear(shelfOf('hat').own), true); assert.deepEqual(new Save(s.store).data.wear, { hat: '', suit: 'pyjamas' }); assert.equal(clean({ owned: ['suit_cow'], wear: { hat: 'cow', suit: 'cow' } }).wear.hat, ''); assert.equal(clean({ owned: ['hat_cap'], wear: { suit: 'cap' } }).wear.suit, '');
});
test('a damaged or edited save cannot wear what it does not own', () => {
  assert.deepEqual(clean({ owned: ['hat_cap', 'hat_cap', 'hat_nothing', 7, null], wear: { hat: 'crown' } }).owned, ['hat_cap']); assert.equal(clean({ owned: ['hat_cap'], wear: { hat: 'crown' } }).wear.hat, ''); assert.equal(clean({ owned: ['hat_cap'], wear: { hat: 'cap' } }).wear.hat, 'cap'); for (const bad of [null, 5, 'x', [], { hat: {} }]) assert.equal(clean({ owned: bad, wear: bad }).wear.hat, '');
});
