// The bot races every stage with the player's two sticks: node tools/dev/sim-all.mjs [toy] [skill] [id ...]
import { Run, TICK } from '../../src/sim/run.js';
import { STAGES } from '../../src/data/stages.js';
const [toy = 'trike', skill = '0.9', ...ids] = process.argv.slice(2);
for (const stage of STAGES.filter((s) => !ids.length || ids.includes(s.id))) {
  const run = new Run({ stage, toy, bot: true, show: true, skill: +skill, rivals: 0 }); let hits = [], falls = 0, n = 0, slide = 0, air = 0, sum = 0; const t0 = performance.now(), tricks = {};
  while (run.phase !== 'done' && n++ < 200 / TICK) { run.step(); const k = run.me; slide += k.drifting; air += k.air; sum++; for (const e of run.log) { if (e.type === 'hit') hits.push(Math.round(k.s)); if (e.type === 'fall') falls++; if (e.type === 'trick') tricks[e.id] = (tricks[e.id] ?? 0) + 1; } run.log.length = 0; }
  const k = run.me, st = run.score.stats; console.log(`${String(stage.n + 1).padStart(2)} ${stage.id.padEnd(10)} ${(k.done || run.time).toFixed(1).padStart(6)} s${run.phase === 'done' ? '' : ' STUCK at ' + k.s.toFixed(0)}  avg ${((stage.road().length / run.time) * 3.6).toFixed(0).padStart(3)} top ${(st.top * 3.6).toFixed(0).padStart(3)} km/h  slide ${((slide / sum) * 100).toFixed(0).padStart(2)}% air ${((air / sum) * 100).toFixed(0).padStart(2)}%  pts ${String(run.result.points).padStart(6)} x${st.mult} clips ${st.clip}/${run.clips.length} hits [${hits}] falls ${falls} ${JSON.stringify(tricks)} ${(performance.now() - t0).toFixed(0)}ms`);
}
