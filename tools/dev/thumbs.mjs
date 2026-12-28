import { Run } from '../../src/sim/run.js';
const cl = (x, a, b) => Math.max(a, Math.min(b, x));
/**
 * Somebody with two thumbs on glass: sees a bend `late` ticks late, brakes when it is `look` metres away, holds the drift stick at `push`, aims with a wobble and boosts on straights.
 * Returns a function that fills `run.inputs[0]`; call it before every step.
 */
export function thumbs(run, { push = 1, late = 34, look = 36, wobble = 0.35, boost = true, seed = 1 } = {}) {
  const { road } = run, k = run.me, q = Array.from({ length: late }, () => [0, 0, 0]), ph = seed * 1.7; let dx = 0, sx = 0, chi = 0, on = 0, n = 0;
  return () => {
    const V = k.V, L = 0.65, at = (u) => Math.min(road.n - 1, Math.max(0, Math.round(k.s + u))), g = k.surf?.grip ?? 1; let kk = 0; for (const u of [0.25, 0.5, 0.75, 1]) kk += road.k[at(V * L * u)] / 4;
    const tube = road.curl[at(V * 0.4)] > 0.02, aP = V * (k.chi - chi) * 120 + V * V * road.k[at(0)]; chi = k.chi; const soon = V * V * road.k[at(V * 0.32)], want = !tube && V > 9 && Math.abs(soon) > (on ? 6 : 9) * g ? Math.sign(soon) : 0; on = want;
    const tgt = cl(Math.sign(kk) * Math.min(1.5, Math.abs(kk) * 60), -1.5, 1.5), e = tgt - (k.d + V * Math.sin(k.chi) * L + 0.5 * (aP - V * V * kk) * L * L); let slow = 0; for (let u = 4; u < look; u += 4) { const j = at(u); if (road.curl[j] < 0.02 && V * V > (21 * g) / Math.max(0.004, Math.abs(road.k[j])) + 9 * u) slow = -0.9; }
    q.push([cl(e / 2.6, -1, 1), want * push, slow]); const [s, d, lean] = q.shift(); sx += cl(s - sx, -0.07, 0.07); dx += cl(d - dx, -0.07, 0.07); const t = n++ / 120, raw = Math.abs(dx) < 0.1 ? 0 : (Math.sign(dx) * (Math.abs(dx) - 0.1)) / 0.9;
    Object.assign(run.inputs[0], { steer: cl(Math.sign(sx) * Math.abs(sx) ** 1.35 + wobble * Math.sin(t * 2.1 + ph) * Math.sin(t * 0.7 + ph * 2), -1, 1), dx: raw, dy: 0, lean: k.drifting ? 0 : lean, boost: boost && run.score.flow > 0.7 && !slow && Math.abs(kk) < 0.004 });
  };
}
/** One descent alone. `each` is called after every step. */
export function descend(stage, o = {}, each) { const run = new Run({ stage, toy: o.toy ?? 'trike', rivals: o.rivals ?? 0, level: o.level ?? 1, seed: o.seed ?? 1, drift: 0.25, assist: 0.25 }), f = thumbs(run, o); run.hits = 0; for (let i = 0; i < 120 * 200 && !run.me.done; i++) { f(); run.step(); each?.(run); for (const e of run.log) if (e.type === 'hit') run.hits++; run.log.length = 0; } return run; }
