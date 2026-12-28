import { F_LIP } from '../sim/road.js';
/** Short lessons on the second and third stage: one move at a time, only where it can be used, and gone after a few seconds or once it worked. */
const WHO = { touch: { against: 'Left thumb the other way', up: 'Right thumb straight up and hold', push: 'Left thumb up, then flick it back', down: 'Left thumb down', lean: 'Left thumb up', flip: 'In the air, left thumb up, then quickly down: a backflip' }, pad: { against: 'Left stick the other way', up: 'Right stick straight up and hold', push: 'Left stick up, then flick it back', down: 'Left stick down', lean: 'Left stick up', flip: 'In the air, left stick up, then quickly down: a backflip' }, keys: { against: 'A or D the other way', up: 'Hold the up arrow', push: 'Hold W, then tap S', down: 'Hold S', lean: 'Hold W', flip: 'In the air, W and quickly S: a backflip' } };
const calm = (k, run, d) => !k.drifting && !k.air && d > 55 && k.V > 10;
/** The next ramp or edge you are about to fly from. */
const jump = (k, run) => { if (k.air) return true; const r = run.road.ramps.find((q) => q.s > k.s && q.s < k.s + 45); if (r) return r; for (let u = 2; u < 40; u += 1) if (run.road.has(k.s + u, F_LIP)) return true; return false; };
const FLIP = { when: (k, run) => !k.drifting && !k.flipTo && !!jump(k, run), say: (w, k, d, run) => { const r = jump(k, run); return r.w && Math.abs(r.d - k.d) > r.w ? `A ramp, on the ${r.d > k.d ? 'right' : 'left'}` : w.flip; }, done: (k, run) => run.score.stats.flip > 0 };
const SETS = {
  1: [FLIP, { when: (k) => k.drifting, say: (w) => `Turning in too much? ${w.against}: the slide runs straight`, done: (k, run, m) => (m.t += k.against > 0.45 ? m.dt : 0) > 0.4 }, { when: (k, run, d) => k.stunting || calm(k, run, d), say: (w, k, d) => (k.stunting && d < 50 ? 'Let go before the bend' : `${w.up}: ${k.toy.stunt.name}`), done: (k, run) => run.score.stats.stunt > 0 }, { when: calm, say: (w) => `${w.push}: a push. About once a second.`, done: (k, run) => run.score.stats.push > 2 }],
  2: [FLIP, { when: (k) => k.drifting, say: (w) => `${w.down} in a slide: foot out, turns tighter`, done: (k, run, m) => (m.t += k.foot > 0.5 ? m.dt : 0) > 0.5 }, { when: (k) => k.drifting, say: (w) => `${w.lean} in a slide: hang off, leaves faster`, done: (k, run, m) => (m.t += k.hang > 0.5 ? m.dt : 0) > 0.5 }],
};
export function lesson(n) {
  if (!SETS[n]) return null; const left = SETS[n].map((q) => ({ ...q, shown: 0, m: { t: 0, dt: 0 } })); let q = null, hold = 0;
  return (k, run, d, device, dt) => {
    if (run.phase !== 'go' || run.time < 1.4) return ''; for (let i = left.length - 1; i >= 0; i--) { const x = left[i]; x.m.dt = dt; if (x.done(k, run, x.m) || x.shown > 14) { left.splice(i, 1); if (x === q) { q = null; hold = 0; } } }
    if (!hold) q = left.find((x) => x.when(k, run, d)) ?? null; if (!q) return ''; hold = q.when(k, run, d) ? 0.7 : Math.max(0, hold - dt); if (!hold) return ''; q.shown += dt; return q.say(WHO[device] ?? WHO.keys, k, d, run);
  };
}
