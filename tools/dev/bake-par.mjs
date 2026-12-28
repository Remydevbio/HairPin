// Works out the target time (from somebody with two thumbs and ordinary reactions) and points (from good drivers) of every stage and writes src/data/par.json, and how that descent unfolds (for the rivals) into src/data/pace.js.
// node tools/dev/bake-par.mjs         all stages, several at a time
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { STAGES } from '../../src/data/stages.js';
import { Run, START } from '../../src/sim/run.js';
import { goalState } from '../../src/data/goals.js';
import { novice } from './novice.mjs';
import { descend } from './thumbs.mjs';
const HERE = fileURLToPath(import.meta.url), STEPS = 24;
/** Points differ wildly from run to run: the middle one of all runs, and what is typical around it. */
const typical = (a) => { a.sort((x, y) => x - y); const q = a.slice(Math.floor(a.length / 4), Math.ceil((a.length * 3) / 4)); return Math.exp(q.reduce((s, x) => s + Math.log(Math.max(500, x)), 0) / q.length); };
function bake(stage) {
  const times = [], points = []; let best = null;
  for (const skill of [0.7, 0.75, 0.8, 0.85, 0.9, 0.95]) for (const show of [true, false]) {
    let lost = 0; const run = new Run({ stage, toy: 'trike', rivals: 0, skill, bot: true, show, seed: 3 }); for (let i = 0; i < 120 * 170 && !run.me.done; i++) { run.step(); for (const e of run.log) if (e.type === 'lost') lost += e.points; run.log.length = 0; } if (!run.me.done) throw new Error('not finished: ' + stage.id);
    const r = run.result, g = goalState(stage.goal, r.stats, true); times.push(r.time); points.push(r.points + lost); if (!best || (stage.goal[0] === 'nofall' ? g.have < best.have : g.have > best.have)) best = g;
  }
  const lines = [], usual = [1, 2, 3, 4].map((seed) => { const way = [], run = descend(stage, { seed }, (r) => { if (r.time > 0) way.push(r.me.s); }); if (!run.me.done) throw new Error('thumbs did not finish: ' + stage.id); lines.push(Array.from({ length: STEPS + 1 }, (_, i) => ((way[Math.min(way.length - 1, Math.round((i / STEPS) * (way.length - 1)))] - START) / (run.end - START)) * 1000)); return run.me.done; }), line = lines[0].map((_, i) => Math.round(lines.reduce((a, l) => a + l[i], 0) / lines.length)), drive = usual.reduce((a, b) => a + b) / usual.length;
  const n = novice(stage), t = Math.min(...times, n.me.done), par = { time: Math.round(drive * (1.16 - 0.11 * stage.hard) * 2) / 2, points: Math.max(1500, Math.round((typical(points) * (0.4 + 0.3 * stage.skill)) / 500) * 500) };
  return { id: stage.id, par, line, drive: Math.round(drive * 10) / 10, say: `${stage.id.padEnd(11)} ${JSON.stringify(par).padEnd(32)} thumbs ${drive.toFixed(1)} s, bot ${t.toFixed(1)} s, points ${points.join(' ')} | goal ${stage.goal[0]} ${stage.goal[1]}, bot ${best.have} | beginner ${n.me.done.toFixed(1)} s, ${n.result.points} points, ${n.score.stats.hits} hits` };
}
if (process.argv[2]) console.log(JSON.stringify(bake(STAGES.find((s) => s.id === process.argv[2]))));
else {
  const todo = STAGES.map((s) => s.id), got = new Map(), one = async () => { while (todo.length) { const id = todo.shift(), text = await new Promise((done, fail) => { const c = spawn(process.execPath, [HERE, id], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => (s += d)); c.on('close', (code) => (code ? fail(new Error(id)) : done(s))); }); got.set(id, JSON.parse(text)); } };
  await Promise.all(Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 2)) }, one)); const all = STAGES.map((s) => got.get(s.id)); for (const r of all) console.log(r.say);
  writeFileSync(new URL('../../src/data/par.json', import.meta.url), JSON.stringify(Object.fromEntries(all.map((r) => [r.id, r.par]))));
  writeFileSync(new URL('../../src/data/pace.js', import.meta.url), `// Made by \`npm run bake\`. time: seconds an ordinary player needs; line: how far down the road (thousandths) a driver is after each 24th of the time.\nexport const PACE = {\n${all.map((r) => `  ${r.id}: { time: ${r.drive}, line: [${r.line}] },`).join('\n')}\n};\n`);
}
