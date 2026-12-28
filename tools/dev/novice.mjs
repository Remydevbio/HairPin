import { Run } from '../../src/sim/run.js';
/** Somebody on their first evening: reacts a tenth of a second late, aims for the middle of the road, slows down for red signs, slides when plain steering is not enough, never boosts. */
export function novice(stage, { slide = true, late = 14, toy = 'trike' } = {}) {
  const run = new Run({ stage, toy, rivals: 0, seed: 2 }), { road } = run, q = Array.from({ length: late }, () => [0, 0, 0]), hold = slide ? 23 : 9.5; run.lost = 0;
  for (let i = 0; i < 120 * 220 && !run.me.done; i++) {
    const k = run.me, g = (k.surf?.grip ?? 1), at = Math.min(road.n - 1, Math.round(k.s + 1 + k.V * 0.27)), tube = road.curl[at] > 0.02, need = k.V * k.V * road.k[at] + Math.max(-9, Math.min(9, -k.d * 1.1 - k.chi * k.V * 0.9)), much = Math.abs(need), hard = much > 8 * g && !tube && k.V > 9;
    let slow = 0; for (let u = 4; u < 48; u += 4) { const j = Math.min(road.n - 1, Math.round(k.s + u)); if (road.curl[j] < 0.02 && k.V * k.V > (hold * g) / Math.max(0.004, Math.abs(road.k[j])) + 9 * u) slow = -0.9; }
    q.push([Math.max(-1, Math.min(1, need / 11)), slide && hard ? Math.sign(need) * Math.min(0.62, 0.16 + much / 48) : 0, slow]); const [steer, dx, lean] = q.shift(); Object.assign(run.inputs[0], { steer, dx, dy: 0, lean, boost: false }); run.step(); for (const e of run.log) if (e.type === 'lost') run.lost += e.points; run.log.length = 0;
  } return run;
}
