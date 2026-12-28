// Number and stickers: what there is, that each has its own place on the sheet, that every vehicle has room for them, and that the save keeps only what is paid for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { STICKERS, SPOTS, HATS, SUITS, stickerOf } from '../src/data/shop.js';
import { TOYS } from '../src/data/toys.js';
import { Save, clean } from '../src/game/save.js';
globalThis.self ??= globalThis; const { PLACES, placesOf, lay } = await import('../src/render/decals.js'), store = (raw) => { const m = new Map([['hairpin-save-1', JSON.stringify(raw)]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('twenty-four stickers, each in its own corner of the sheet; a few are free', () => {
  assert.equal(STICKERS.length, 24); assert.ok(existsSync(new URL('../public/assets/tex/own_stickers.webp', import.meta.url))); const taken = new Set(); for (const { id, cell: [x, y, w, h] } of STICKERS) { assert.ok(x + w <= 16 && y + h <= 8, id); for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { const k = i + ',' + j; assert.ok(!taken.has(k), id + ' lies on another one'); taken.add(k); } }
  const all = [...HATS, ...SUITS, ...STICKERS]; assert.equal(new Set(all.map((o) => o.key)).size, all.length); assert.equal(STICKERS.filter((o) => !o.price).length, 5); assert.ok(STICKERS.every((o) => !o.price || o.price >= 30));
});
test('every vehicle has a place for back, sides and front; left and right mirror each other', () => {
  for (const t of TOYS) { assert.deepEqual(Object.keys(PLACES[t.id]).sort(), SPOTS.map((s) => s.id).sort(), t.id); const all = [...placesOf(t.id), ...placesOf(t.id, 'steer')]; assert.deepEqual([...new Set(all.map((p) => p.n))].sort(), [1, 2, 3, 4], t.id); const [l, r] = [2, 4].map((n) => all.find((p) => p.n === n)); assert.ok(l.at.x > 0 && r.at.x === -l.at.x, t.id); for (const p of all) { assert.ok(Math.abs(p.right.dot(p.up)) < 1e-6 && Math.abs(p.right.dot(p.out)) < 1e-6); assert.ok(p.up.y > 0 || p.out.y > 0.9, t.id + ' upside down'); } assert.ok(l.right.z < 0 && r.right.z > 0, 'readable from outside'); }
});
test('faces under a place are marked and doubled, number plates and far walls are left alone', () => {
  const p = placesOf('sofa').filter((q) => q.n === 1), w = 0.5, wall = (z, kind) => ({ pos: [-w, 0, z, w, 0, z, w, 0.8, z, -w, 0.8, z], nor: [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1], mark: [0, 0, kind, 1, 0, 0, kind, 1, 0, 0, kind, 1, 0, 0, kind, 1] }), at = { x: 0, y: 0, z: 0 }, run = (d) => { const idx = [0, 2, 1, 0, 3, 2], spot = lay(d, idx, p, at); return { idx, spot, n: d.pos.length / 3 }; };
  const a = run(wall(-0.49, 0)); assert.equal(a.n, 8); assert.ok(a.idx.every((i) => i >= 4 && a.spot[i * 3 + 2] === 1)); const mid = [0, 1].map((k) => (a.spot[a.idx[0] * 3 + k] + a.spot[a.idx[1] * 3 + k]) / 2); assert.ok(Math.abs(mid[0] - 0.5) < 1e-6 && Math.abs(mid[1] - (0.5 + 0.04 / 0.18)) < 1e-6, 'the middle of the sticker is in the middle of its place');
  assert.equal(run(wall(-0.49, 1)).n, 4, 'number plate'); assert.equal(run(wall(0.2, 0)).n, 4, 'far wall');
});
test('the number wraps into 0 to 99; stickers have to be paid for, once', () => {
  const s = new Save(store({ v: 1, coins: 100 })), skull = stickerOf('skull'), star = stickerOf('star'); assert.equal(s.data.marks.number, 7); s.number(42); assert.equal(s.stick(star, 'back'), true); assert.equal(s.stick(skull, 'side'), false); assert.equal(s.pay(skull), true); assert.equal(s.data.coins, 20); assert.equal(s.stick(skull, 'side'), true); assert.equal(s.pay(skull), true); assert.equal(s.data.coins, 20); assert.equal(s.stick(skull, 'front'), true, 'one sticker for as many spots as you like'); assert.equal(s.stick(null, 'back'), true);
  assert.deepEqual(new Save(s.store).data.marks, { number: 42, back: '', side: 'skull', front: 'skull' }); for (const [raw, want] of [[{ number: 512, back: 'crown' }, [99, '']], [{ number: 'x', back: 'star' }, [7, 'star']], [null, [7, '']], [{ number: -3, back: { a: 1 } }, [0, '']]]) { const m = clean({ marks: raw }).marks; assert.deepEqual([m.number, m.back], want); }
});
