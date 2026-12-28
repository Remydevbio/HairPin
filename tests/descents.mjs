/** The checks every stage has to pass. Four test files share the forty stages so that they run side by side. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../src/data/stages.js';
import { TOYS } from '../src/data/toys.js';
import { Run } from '../src/sim/run.js';
import { goalState } from '../src/data/goals.js';
import PAR from '../src/data/par.json' with { type: 'json' };
export const drive = (o, each) => { const run = new Run({ rivals: 0, skill: 0.85, bot: true, seed: 3, ...o }); for (let i = 0; i < 120 * 170 && !run.me.done; i++) { run.step(); each?.(run); run.log.length = 0; } return run; };

export const descents = (part, parts = 4) => STAGES.forEach((stage, n) => {
  if (n % parts !== part) return;
  test(`${stage.id}: sound road, reachable targets`, () => { const r = stage.road(); for (let i = 0; i < r.n; i++) { assert.ok(Number.isFinite(r.P[i * 3 + 1]) && r.hw[i] > 2.5, `metre ${i}`); } assert.ok(r.drop > 25 && r.length > 600); assert.ok(PAR[stage.id].time > 20 && PAR[stage.id].points > 0); goalState(stage.goal, new Run({ stage, rivals: 0 }).score.stats); });
  test(`${stage.id}: every toy gets down`, () => { for (const toy of [TOYS[n % 10], TOYS[(n + 5) % 10]]) { const run = drive({ stage, toy: toy.id }); assert.ok(run.me.done > 20 && run.me.done < 150, `${toy.id}: ${run.me.done}`); assert.ok(run.score.stats.falls <= 2, `${toy.id} fell ${run.score.stats.falls} times`); } });
  test(`${stage.id}: eight race to the end, a place in the first three is worth about the target time`, () => { const run = drive({ stage, rivals: 7, seed: 5 + n }); assert.ok(run.me.done); for (let i = 0; i < 120 * 60 && run.karts.some((k) => !k.done); i++) { run.step(); run.log.length = 0; } assert.ok(run.karts.every((k) => k.done), 'all arrive'); assert.deepEqual(run.karts.map((k) => k.place).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
    const t = run.karts.slice(1).map((k) => k.done / PAR[stage.id].time).sort((x, y) => x - y); assert.ok(t[0] > 0.78 && t[2] > 0.87 && t[2] < 1.04 && t[6] < 1.25 && t[6] - t[0] > 0.07, t.map((x) => x.toFixed(2)).join(' ')); });
});
