import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../src/data/stages.js';
import { SCHOOL } from '../src/data/school.js';
import { lookOf } from '../src/data/looks.js';
import { tightest } from '../src/sim/road.js';
import { Land } from '../src/sim/land.js';

const ROADS = [SCHOOL, ...STAGES];
test('no road runs over or under itself, except on bridges, so the ground has room between', () => { for (const s of ROADS) { const [v, i, j, d, dy] = tightest(s.road()); assert.ok(v > 3, `${s.id}: ${i} m and ${j} m are ${d.toFixed(1)} m apart on the map and ${dy.toFixed(1)} m in height`); } });
for (let k = 0; k < 4; k++) test(`the ground never comes through the road or a bridge, stages ${k + 1}/4`, () => {
  const o = {}; for (const s of ROADS.filter((_, i) => i % 4 === k)) { const look = lookOf(s.look), r = s.road(); if (!look.land) continue; const land = new Land(r, look.land, 5); for (let i = 2; i < r.n - 2; i += 2) for (const u of [-0.95, -0.5, 0, 0.5, 0.95]) { const q = i * 3, d = u * (r.curl[i] > 0.02 ? r.flat[i] : r.hw[i]); land.at(r.P[q] + r.R[q] * d, r.P[q + 2] + r.R[q + 2] * d, o); const up = o.h - r.P[q + 1] - r.R[q + 1] * d; assert.ok(up < 0.3, `${s.id}: ${up.toFixed(1)} m of ground over the road at ${i} m`); } }
});
