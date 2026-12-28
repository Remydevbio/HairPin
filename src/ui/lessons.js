/** Short lessons on the second and third stage: one move at a time, only where it can be used, and gone after a few seconds or once it worked. */
const WHO = { touch: { against: 'Left thumb the other way', up: 'Right thumb straight up and hold', push: 'Left thumb up, then flick it back', down: 'Left thumb down', lean: 'Left thumb up' }, pad: { against: 'Left stick the other way', up: 'Right stick straight up and hold', push: 'Left stick up, then flick it back', down: 'Left stick down', lean: 'Left stick up' }, keys: { against: 'A or D the other way', up: 'Hold the up arrow', push: 'Hold W, then tap S', down: 'Hold S', lean: 'Hold W' } };
const calm = (k, run, d) => !k.drifting && !k.air && d > 55 && k.V > 10;
const SETS = {
  1: [{ when: (k) => k.drifting, say: (w) => `Turning in too much? ${w.against}: the slide runs straight`, done: (k, run, m) => (m.t += k.against > 0.45 ? m.dt : 0) > 0.4 }, { when: (k, run, d) => k.stunting || calm(k, run, d), say: (w, k, d) => (k.stunting && d < 50 ? 'Let go before the bend' : `${w.up}: ${k.toy.stunt.name}`), done: (k, run) => run.score.stats.stunt > 0 }, { when: calm, say: (w) => `${w.push}: a push. About once a second.`, done: (k, run) => run.score.stats.push > 2 }],
  2: [{ when: (k) => k.drifting, say: (w) => `${w.down} in a slide: foot out, turns tighter`, done: (k, run, m) => (m.t += k.foot > 0.5 ? m.dt : 0) > 0.5 }, { when: (k) => k.drifting, say: (w) => `${w.lean} in a slide: hang off, leaves faster`, done: (k, run, m) => (m.t += k.hang > 0.5 ? m.dt : 0) > 0.5 }],
};
export function lesson(n) {
  const set = SETS[n]; if (!set) return null; let i = 0, shown = 0, hold = 0; const m = { t: 0, dt: 0 };
  return (k, run, d, device, dt) => { const q = set[i]; m.dt = dt; if (!q || run.phase !== 'go' || run.time < 1.4) return ''; if (q.done(k, run, m) || shown > 14) { i++; shown = hold = m.t = 0; return ''; } hold = q.when(k, run, d) ? 0.7 : Math.max(0, hold - dt); if (!hold) return ''; shown += dt; return q.say(WHO[device] ?? WHO.keys, k, d); };
}
