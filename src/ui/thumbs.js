import { h } from './dom.js';
/** Plays what the hands do, again and again: two sticks, or the keys. `show` comes from src/data/school.js. */
const play = (e, frames, d) => { e.animate?.(frames.map(([t, f]) => ({ offset: Math.min(1, t / d), ...f })), { duration: d * 1000, iterations: Infinity }); return e; };
const at = (x, y) => ({ transform: `translate(${(x * 62).toFixed(0)}%, ${(-y * 62).toFixed(0)}%)` });
function stick(name, path, d) { const knob = h('i.knob'), pts = path ?? []; if (pts.length) play(knob, [[0, at(0, 0)], ...pts.map(([t, x, y]) => [t, at(x, y)]), [d, at(0, 0)]], d); return h(`div.ts${pts.length ? '' : '.idle'}`, h('div.ring', knob), h('span', name)); }
function tap(name, t, d) { const knob = h('i.knob'); play(knob, [[0, { opacity: 0, transform: 'scale(1.5)' }], [t, { opacity: 0, transform: 'scale(1.5)' }], [t + 0.12, { opacity: 1, transform: 'scale(1)' }], [t + 0.3, { opacity: 1, transform: 'scale(1)' }], [t + 0.5, { opacity: 0, transform: 'scale(1.3)' }], [d, { opacity: 0, transform: 'scale(1.5)' }]], d); return h('div.ts', h('div.ring.flat', knob), h('span', name)); }
/** One key; `on`: [from, to] seconds in which it is held. */
function key(cap, on, d, wide) { const e = h(`kbd${wide ? '.wide' : ''}`, cap); if (on.length) { const up = { background: '#0f1012', color: '#f4f2ea' }, down = { background: '#f7b500', color: '#17130a' }, f = [[0, up]]; for (const [a, b] of on) f.push([Math.max(0, a - 0.01), up], [a, down], [b, down], [b + 0.01, up]); f.push([d, up]); play(e, f, d); } return e; }
/** When a stick path is on one side of its axis. */
function held(path, axis, sign) { const on = []; let from = null; for (const [t, ...p] of path ?? []) { const is = p[axis] * sign > 0.3; if (is && from === null) from = t; else if (!is && from !== null) { on.push([from, t]); from = null; } } return on; }
export function thumbsShow(show, device) {
  const { d, L, R, tap: t, key: k } = show;
  if (device === 'keys') { const pad = (names, path) => h('div.keys', names.map((n, i) => key(n, held(path, i % 2 ? 0 : 1, [1, -1, -1, 1][i]), d))), one = t ? [t[3], t[1], t[1] + 0.25] : k; return h('div.show.keyset', { 'aria-hidden': 'true' }, (L || !one) && pad(['W', 'A', 'S', 'D'], L), one ? h('div.one', key(one[0], [[one[1], one[2]]], d, true)) : pad(['↑', '←', '↓', '→'], R)); }
  if (t) return h('div.show', { 'aria-hidden': 'true' }, device === 'pad' ? h('div.one', key(t[2], [[t[1], t[1] + 0.25]], d)) : t[0] === 'L' ? [tap('Left side', t[1], d), stick('Right side', null, d)] : [stick('Left side', null, d), tap('Right side', t[1], d)]);
  return h('div.show', { 'aria-hidden': 'true' }, stick('Left', L, d), stick('Right', R, d));
}
