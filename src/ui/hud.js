import { h, svg, num, put, flag, attr, css, bendPath, coin } from './dom.js';
import { clock, goalState } from '../data/goals.js';
import { stickFor } from '../sim/kart.js';
import { REST } from '../input/input.js';
import { F_LIP } from '../sim/road.js';
import { GRACE, flipName } from '../sim/score.js';
import { wrapPi, clamp } from '../sim/rng.js';
import { lesson } from './lessons.js';
import { LESSONS, words } from '../data/school.js';
import { between } from '../sim/strike.js';
const DEG = 180 / Math.PI, R = 62, on = (a, r = R) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`, arc = (a, b, r = R) => `M${on(a, r)}A${r} ${r} 0 ${Math.abs(b - a) > Math.PI ? 1 : 0} ${b > a ? 1 : 0} ${on(b, r)}`;
export const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const END = 1.5, LIGHTS = [-2.4, -1.6, -0.8];

/** Everything written over the picture while driving. */
export class Hud {
  constructor(input) {
    this.input = input; const p = (d, c) => svg('path', { d, class: c }), g = (this.g = {});
    g.zone = p('', 'zone'); g.needle = svg('g', { class: 'needle' }, svg('path', { d: `M0 ${-R - 9}L5 ${-R + 9}L-5 ${-R + 9}Z` })); g.charge = [0, 1, 2].map((i) => p(arc(-END + i * 1.02 + 0.02, -END + (i + 1) * 1.02 - 0.07, R + 13), 'load l' + i)); for (const c of g.charge) c.setAttribute('pathLength', 100);
    g.dial = svg('svg', { viewBox: '-84 -84 168 92', class: 'dial', 'aria-hidden': 'true' }, p(arc(-END, END), 'track'), ...[-60, -30, 0, 30, 60].map((d) => p(`M${on(d / DEG, R - 5)}L${on(d / DEG, R + 5)}`, 'tick')), ...[0, 1, 2].map((i) => p(arc(-END + i * 1.02 + 0.02, -END + (i + 1) * 1.02 - 0.07, R + 13), 'load base')), ...g.charge, g.zone, g.needle);
    g.speed = h('b', '0'); g.flow = [0, 1, 2].map(() => h('i')); g.state = h('div.state'); g.gauge = h('div.gauge', g.state, g.dial, h('div.speed', g.speed, h('span', 'km/h')), h('div.flow', { 'aria-label': 'Boost' }, g.flow));
    g.of = h('small'); g.place = h('b.place'); g.time = h('b.time'); g.par = h('span.par'); g.goal = h('div.goalline'); g.taskNo = h('small'); g.taskName = h('b'); g.taskBar = h('i'); g.task = h('div.task', g.taskNo, g.taskName, h('div.bar', g.taskBar)); g.left = h('div.hud-left', g.task, h('div.row', h('span', g.place, g.of), g.time), g.par, g.goal);
    g.signLine = svg('path', { class: 'line' }); g.signHead = svg('path', { class: 'head' }); g.sign = h('div.sign', svg('svg', { viewBox: '0 0 48 48' }, g.signLine, g.signHead)); g.dist = h('span.dist'); g.dots = PLACE.map((_, i) => i).map((i) => h('i' + (i ? '' : '.me'))); g.road = h('div.progress', g.dots.slice().reverse()); g.top = h('div.hud-top', h('div.pace', g.sign, g.dist), g.road);
    g.total = h('span.total'); g.purse = h('b', '0'); g.coins = h('span.purse', coin(), g.purse); g.points = h('b'); g.mult = h('em'); g.fuse = h('i'); g.chain = h('div.chain', h('div', g.points, g.mult), h('div.fuse', g.fuse)); g.words = h('div.words'); g.right = h('div.hud-right', h('div.sums', g.coins, g.total), g.chain, g.words);
    g.lights = h('div.lights', h('i'), h('i'), h('i')); g.big = h('div.big'); g.hint = h('div.hint'); g.kick = h('div.kick', h('i'), g.kickText = h('b', 'Kick'), g.kickKey = h('small')); g.dark = h('div.dark');
    g.L = this._stick('L'); g.R = this._stick('R'); g.mark = h('i.mark'); g.R.append(g.mark); g.zones = h('div.zones', h('div', h('b', 'Steer'), h('span', 'left thumb')), h('div', h('b', 'Drift'), h('span', 'right thumb')));
    this.el = h('div.hud', { hidden: true }, g.dark, g.left, g.top, g.right, g.gauge, g.lights, g.big, g.kick, g.hint, g.zones, g.L, g.R);
  }
  _stick(k) { return h('div.stick.' + k, h('i.knob')); }
  begin(run, { par, ghost, teach = -1 }) {
    this.run = run; this.par = par; this.ghost = ghost; this.teach = teach === 0 ? 0 : -1; this.lesson = lesson(teach); this.row = 0; this.lit = -1; this.taught = 0; this.said = 0; const { g } = this; g.words.replaceChildren(); g.big.replaceChildren(); g.hint.textContent = ''; flag(g.hint, 'show', false); g.dark.style.opacity = 0; flag(g.lights, 'gone', false); flag(g.lights, 'go', false); g.dots.forEach((d, i) => (d.hidden = i >= run.karts.length)); flag(g.place, 'none', run.karts.length < 2); flag(g.of, 'none', run.karts.length < 2);
    const { road } = run; this.marks = road.corners.filter((c) => c.angle > 0.6).map((c) => ({ s: c.a, e: c.apex + (c.b - c.apex) * 0.3, dir: c.dir, angle: c.angle, hard: c.angle > 2.3 || c.radius < 17 ? 2 : c.radius < 28 || c.angle > 1.5 ? 1 : 0 })); for (let i = 1; i < road.n; i++) if (road.has(i, F_LIP) && !road.has(i - 1, F_LIP)) this.marks.push({ s: i, e: i, jump: true, hard: 1 }); this.marks.sort((a, b) => a.s - b.s); this.shown = null; this.el.hidden = false; flag(this.el, 'schooling', !!run.school); if (run.school) { this.lit = 9; flag(g.lights, 'gone', true); }
  }
  end() { this.el.hidden = true; }
  /** Clears the words for a card. */
  hush() { const { g } = this; flag(g.hint, 'show', false); g.big.replaceChildren(); g.words.replaceChildren(); flag(g.kick, 'on', false); for (const s of ['L', 'R']) flag(g[s], 'on', false); }
  update(dt) {
    const { g, run, input } = this, k = run.me, sc = run.score, live = run.phase === 'go', t = Math.max(0, run.time);
    put(g.speed, String(Math.round(k.speed * 3.6))); put(g.time, clock(k.done || t)); put(g.place, PLACE[k.place - 1]); put(g.of, `/${run.karts.length}`); put(g.total, num(sc.total)); put(g.purse, String(run.purse)); if (this.purseT > 0 && (this.purseT -= dt) <= 0) flag(g.coins, 'got', false);
    if (this.ghost && live) { const d = t - this.ghost.when(k.s); put(g.par, `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} s to your best`); flag(g.par, 'good', d < 0); } else { put(g.par, `Target ${clock(this.par.time)}`); flag(g.par, 'late', t > this.par.time); }
    const gs = goalState(run.stage.goal, sc.stats, false); put(g.goal, run.stage.goal[0] === 'nofall' ? (gs.broken ? 'Clean run lost' : 'Clean so far') : `${run.stage.goal[2]}: ${Math.floor(gs.have)}/${gs.need}`); flag(g.goal, 'good', gs.ok); flag(g.goal, 'late', gs.broken);
    // dial: where the nose points, where it should, and the slingshot loading
    const b = wrapPi(k.beta), nd = Math.abs(b) > END ? Math.sign(b) * END : b; attr(g.needle, 'transform', `rotate(${(nd * DEG).toFixed(1)})`); flag(g.dial, 'hit', k.match > 0.55); flag(g.dial, 'full', k.charge > 0.98); const id = k.ideal; attr(g.zone, 'd', id && live ? arc(clamp(id - 0.17, -END, END), clamp(id + 0.17, -END, END)) : ''); [0.24, 0.6, 0.98].forEach((hi, i) => { const lo = [0, 0.24, 0.6][i]; attr(g.charge[i], 'stroke-dasharray', `${(clamp((k.charge - lo) / (hi - lo), 0, 1) * 100).toFixed(0)} 200`); });
    g.flow.forEach((e, i) => { const f = clamp(sc.flow * 3.03 - i, 0, 1); css(e, '--f', f.toFixed(2)); flag(e, 'on', f >= 1); }); this.row = Math.max(0, this.row - dt); put(g.state, k.bail > 0 ? 'Hold on' : k.stunting ? `${k.toy.stunt.name} ${k.stuntT.toFixed(1)}` : this.row ? this.beat > 2 ? 'In rhythm' : 'Push' : k.back ? 'Backwards' : k.dig > 0.5 ? 'Heel in' : k.foot > 0.5 ? 'Foot out' : k.hang > 0.5 ? 'Hang off' : k.slipT > 0.35 ? 'Slipstream' : k.off && !k.air ? 'Off the road' : k.air ? (k.flipTo ? (k.flipTo > 0 ? 'Backflip' : 'Front flip') : 'Air') : '');
    // a rival within reach: which side, and what to press
    const q = live && k.bail <= 0 ? run.mark : null; flag(g.kick, 'on', !!q); if (q) { flag(g.kick, 'right', q.d > k.d); put(g.kickText, between(k, q) < 0.55 ? 'Punch' : 'Kick'); put(g.kickKey, input.device === 'touch' ? 'tap left' : input.device === 'pad' ? 'B' : 'X'); }
    // chain
    const pts = Math.round(sc.chain * sc.mult); put(g.points, num(pts)); put(g.mult, `×${sc.mult % 1 ? sc.mult.toFixed(sc.mult * 2 % 1 ? 2 : 1) : sc.mult}`); flag(g.chain, 'on', pts > 20); css(g.fuse, 'transform', `scaleX(${clamp(sc.timer / GRACE, 0, 1).toFixed(2)})`);
    // road ahead
    const m = this.marks.find((q) => q.e > k.s); flag(g.state, 'warn', k.bail > 0 || (k.stunting && !!m && m.s - k.s < k.speed * 1.2)); if (m !== this.shown) { this.shown = m; if (m) { const q = m.jump ? { line: 'M8 34L24 24L30 17', head: 'M37 11L33 24L24 14Z' } : bendPath(m.angle, m.dir); attr(g.signLine, 'd', q.line); attr(g.signHead, 'd', q.head); g.sign.dataset.hard = m.hard; } } const d = m ? m.s - k.s : 999; flag(g.top, 'near', m && d < 150 && !k.done); put(g.dist, d > 4 ? `${Math.round(d / 5) * 5} m` : 'now');
    run.karts.forEach((o, i) => css(g.dots[i], 'left', `${(clamp((o.s - 8) / (run.end - 8), 0, 1) * 100).toFixed(1)}%`));
    // start lamps
    flag(this.el, 'counting', run.phase === 'count');
    if (run.phase === 'count') { const n = LIGHTS.filter((x) => run.time > x).length; if (n !== this.lit) { this.lit = n; [...g.lights.children].forEach((e, i) => e.classList.toggle('on', i < n)); if (n) this.oncount?.(false); } } else if (this.lit !== 9) { this.lit = 9; flag(g.lights, 'go', true); this.oncount?.(true); setTimeout(() => flag(g.lights, 'gone', true), 700); }
    // sticks under the thumbs
    const touch = input.device === 'touch', r = input.radius; for (const s of ['L', 'R']) { const q = input.sticks[s], e = g[s]; flag(e, 'on', !!q); if (!q) continue; css(e, '--r', `${r}px`); css(e, 'transform', `translate(${q.x0}px,${q.y0}px)`); const x = q.x - q.x0, y = q.y - q.y0, z = Math.min(1, r / (Math.hypot(x, y) || 1)); css(e.firstChild, 'transform', `translate(${x * z}px,${y * z}px)`); } flag(g.mark, 'on', touch && !!id && live); if (id) { const x = stickFor(id, k.thumb); css(g.mark, 'transform', `translateX(${((Math.sign(x) * REST + x * (1 - REST)) * r).toFixed(0)}px)`); } flag(g.zones, 'on', touch && run.phase === 'count');
    this._coach(dt);
  }
  /** Teaches the stick on the first descent, one thing at a time, when it matters. */
  _coach(dt) {
    const { g, run, input } = this, k = run.me; if (run.school) { const c = run.school, bad = c.failT > 0 || (c.tries && c.said < 3), text = k.done ? '' : bad ? c.why : words(c.live(), input.device); put(g.taskNo, `Lesson ${c.i + 1} of ${LESSONS.length}`); put(g.taskName, c.lesson.name); css(g.taskBar, 'transform', `scaleX(${(c.ok ? 1 : c.progress).toFixed(2)})`); flag(g.task, 'ok', c.ok); if (text) put(g.hint, text); flag(g.hint, 'bad', bad && !!text); flag(g.hint, 'show', !!text); return; } if (this.lesson) { const say = this.lesson(k, run, this.shown ? this.shown.s - k.s : 999, input.device, dt); if (say) put(g.hint, say); flag(g.hint, 'show', !!say); return; } if (this.teach < 0) return; const pad = input.device !== 'keys', drift = pad ? 'Push the right stick' : 'Hold the arrow key', m = this.shown, d = m ? m.s - k.s : 999; let text = '';
    if (run.phase === 'count') text = pad ? 'Left stick steers. Right stick swings the tail.' : 'A and D steer. The arrow keys swing the tail.'; else if (run.phase !== 'go') text = ''; else if (this.teach === 0) { text = d < 45 ? `${drift} towards the bend` : 'Gravity does the driving. Steer into the first bend.'; if (k.drifting && k.driftT > 0.35) this.teach = 1; } else if (this.teach === 1) { text = k.drifting ? 'Keep the needle in the yellow zone' : `${drift} towards the bend`; if (k.charge > 0.26) this.teach = 2; } else if (this.teach === 2) { text = k.drifting ? 'Now let go: the slide shoots you forward' : 'Slide again, then let go on the way out'; if (this.fired) { this.teach = 3; this.taught = 0; } } else if (this.teach === 3) { this.taught += dt; text = this.taught < 5 ? (input.device === 'touch' ? 'Tap the right side to boost' : input.device === 'pad' ? 'Press A or R2 to boost' : 'Press Space to boost') : this.taught < 11 ? (input.device === 'keys' ? 'On a straight: press E for a 360' : 'On a straight: draw a circle with the right stick for a 360') : ''; if (this.taught > 11) this.teach = -1; }
    if (text) put(g.hint, text); flag(g.hint, 'show', !!text);
  }
  word(text, sub = '', cls = '') { const w = h('div.word' + (cls ? '.' + cls : ''), h('b', text), sub && h('span', sub)); this.g.words.prepend(w); while (this.g.words.children.length > 4) this.g.words.lastChild.remove(); setTimeout(() => w.remove(), 1900); }
  shout(text, cls = '') { const w = h('div' + (cls ? '.' + cls : ''), text); this.g.big.replaceChildren(w); setTimeout(() => w.remove(), 1300); }
  event(e) {
    if (e.type === 'passed') { this.shout('Got it', 'max'); return; } if (e.type === 'finish' && this.run.school) { this.shout('School is out', 'max'); return; }
    if (e.type === 'coin') { this.purseT = 0.16; flag(this.g.coins, 'got', true); } else if (e.type === 'push') { this.row = 0.5; this.beat = e.beat; } else if (e.type === 'bail') this.shout('Fell off', 'red'); else if (e.type === 'flip') { if (e.rough) this.word('Rough landing', '', 'lost'); else if (e.back + e.front > 1 || e.deg >= 360) this.shout(flipName(e.back, e.front, e.deg), 'max'); } else if (e.type === 'trick') this.word(e.name, `+${num(e.points)}`, ['flip', 'airspin', 'perfect', 'spin', 'tail', 'stunt', 'kick', 'punch', 'shove'].includes(e.id) ? 'hot' : ''); else if (e.type === 'bank') { if (e.points > 400) this.word('Banked', num(e.points), 'bank'); } else if (e.type === 'lost') this.word('Chain broken', `−${num(e.points)}`, 'lost'); else if (e.type === 'exit') { this.fired = true; if (e.tier > 1) this.shout(e.tier === 3 ? 'Full slingshot' : 'Slingshot', e.tier === 3 ? 'max' : ''); } else if (e.type === 'saved') { if (e.flow > 0.06) this.word('Boost saved', `+${Math.round(e.flow * 100)}%`, 'save'); } else if (e.type === 'launch' && e.good) this.shout('Perfect start', 'max'); else if (e.type === 'strike' && !e.on) this.shout(`${this.run.karts[e.by].name} ${e.kind === 'punch' ? 'punched' : 'kicked'} you`, 'red'); else if (e.type === 'threat') this.word(`${this.run.karts[e.by].name} lifts a leg`, e.side > 0 ? 'on the left' : 'on the right', 'lost'); else if (e.type === 'finish') this.shout(this.run.karts.length > 1 ? PLACE[e.place - 1] : 'Down', 'max'); else if (e.type === 'fall') this._dark(1, 700); else if (e.type === 'back') this._dark(0, 350); else if (e.type === 'empty') { this.g.gauge.classList.remove('nope'); void this.g.gauge.offsetWidth; this.g.gauge.classList.add('nope'); }
  }
  _dark(v, ms) { const d = this.g.dark; d.style.transition = `opacity ${ms}ms ${v ? '.35s' : '0s'}`; d.style.opacity = v; }
}
