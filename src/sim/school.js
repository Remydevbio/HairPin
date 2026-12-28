import { LESSONS, spansOf } from '../data/school.js';
import { clamp } from './rng.js';

const AHEAD = 20, WAIT = 0.9; // metres the coach keeps in front; seconds from a mistake to the next try
/** Rides beside the player on a straight, for the kick. */
class Beside {
  constructor(run) { this.run = run; }
  drive(inp) { const { me, karts } = this.run, k = karts[1], side = (this.side ??= me.d > 0 ? -1 : 1), room = k.f.hw - 1, gap = (me.toy.wide + k.toy.wide) / 2 + 0.95; if (Math.abs(me.d + side * gap) > room) this.side = -side; const want = clamp(me.d + this.side * gap, -room, room); inp.steer = clamp((want - k.d) * 0.35 - k.chi * 5, -1, 1); inp.dx = inp.dy = inp.lean = 0; inp.boost = false; return inp; }
}

/**
 * Runs the lessons on top of a normal run with one other kart, the coach. Tells through `run.say`:
 *   lesson { i, tries, jump } a lesson begins (or needs its card again; jump: the karts were moved), passed { i }, again { i, why } back to the start of it.
 */
export class School {
  constructor(run, first = 0) { this.run = run; this.spans = spansOf(); this.bot = run.bots[1]; this.beside = new Beside(run); this.heardNow = []; run.karts[1].name = 'Coach'; run.phase = 'go'; run.tick = Math.round(3.4 * 120); run.time = 0; this.enter(first, true); }
  get lesson() { return LESSONS[this.i]; }
  /** What to do right now, in words. */
  live() {
    const { run, m } = this, { me, road } = run, l = this.lesson; if (this.ok || !l.live) return ''; const end = this.spans[this.i][1], i = road.corners.findIndex((c) => c.b > me.s + 1 && c.a < end), c = road.corners[i], next = road.corners[i + 1];
    return l.live({ k: me, m, run, d: c ? c.a - me.s : 999, e: c ? c.b - me.s : 999, to: c?.dir > 0 ? 'right' : 'left', tight: !!c && c.radius < 22, more: !!c && !!next && next.a < end && next.a - c.b < 20 });
  }
  /** Starts lesson `i`; `jump`: put the karts there, otherwise the player rolls into it. */
  enter(i, jump) { this.i = i; this.tries = 0; this._fresh(); if (jump) this._put(); else { const { me } = this.run, V = this.lesson.V; me.V = clamp(me.V, V * 0.75, V * 1.2); me.boostT = 0; } this.run.say('lesson', { i, tries: 0, jump: !!jump }); }
  _fresh() { this.m = {}; this.progress = 0; this.ok = false; this.okT = 0; this.failT = 0; this.why = ''; this.said = 0; this.heardNow.length = 0; if (this.lesson.flow) this.run.score.flow = this.lesson.flow; this.beside.side = undefined; this.run.bots[1] = this.lesson.coach === 'beside' ? this.beside : this.bot; }
  _put() {
    const { run } = this, [a, b] = this.spans[this.i], V = this.lesson.V ?? 15, sc = run.score, o = run.karts[1], far = this.lesson.coach === 'beside' ? 0 : AHEAD; run.me.reset(a + 1, 0, V); o.reset(a + 1 + far, far ? 0 : 2.4, V); o.done = 0; Object.assign(sc, { chain: 0, mult: 1, timer: 0, same: 0, slide: 0, backT: 0, backed: false });
    for (const c of run.clips) if (c.s > a - 8 && c.s < b + 8) { c.hit = 0; c.gone = false; } run.say('back');
  }
  /** The same lesson again, from its start. */
  again(why = '') { this.tries++; this._fresh(); this.why = why; this._put(); this.run.say('again', { i: this.i, why }); if (this.tries % 3 === 0) this.run.say('lesson', { i: this.i, tries: this.tries, jump: true }); }
  skip() { if (this.i < LESSONS.length - 1) this.enter(this.i + 1, true); }
  heard(type, data) { this.heardNow.push({ type, ...data }); }
  step(dt) {
    const { run, m } = this, { me } = run, l = this.lesson, [a, b] = this.spans[this.i]; this.said += dt; const heard = this.heardNow; if (me.done || run.phase !== 'go') { heard.length = 0; return; }
    if (this.failT > 0) { if ((this.failT -= dt) <= 0) this.again(this.why); heard.length = 0; return; }
    if (!this.ok) { const p = l.step({ k: me, sc: run.score, heard, m, dt, way: clamp((me.s - a) / (b - a - 2), 0, 1), fail: (why) => { this.why = why; this.failT = WAIT; } }); this.progress = clamp(p || 0, 0, 1); } heard.length = 0;
    if (!this.ok && !this.failT && this.progress >= 1 && (!l.whole || me.s >= b)) { this.ok = true; run.say('passed', { i: this.i }); }
    if (me.s >= b && !this.failT) { if (!this.ok) this.again(m.miss ?? l.miss ?? ''); else if (this.i < LESSONS.length - 1) this.enter(this.i + 1, false); }
    if (this.ok && !l.whole && (this.okT += dt) > 1.7 && b - me.s > 25 && this.i < LESSONS.length - 1) this.enter(this.i + 1, true);
    this._coach(dt);
  }
  /** Keeps the coach where the lesson wants it. */
  _coach(dt) {
    const { run, bot } = this, { me } = run, o = run.karts[1], kind = this.lesson.coach; if (o.fall || o.air || o.done) return;
    if (kind === 'beside') { if (o.slowT <= 0) o.V = Math.max(4, o.V + clamp((me.s + 0.3 - o.s) * 2.5 + (me.V - o.V) * 3, -9, 11) * dt); return; }
    const off = me.s + AHEAD - o.s; if (off > 40) { o.reset(me.s + AHEAD, 0, me.V); return; } if (o.V > 6) o.V += clamp(off / 8, -1, 1) * 6 * dt;
    if (kind === 'flip') { bot.show = true; bot.wait = 9; } else if (kind === 'spin' || kind === 'stunt') { bot.show = true; bot.turn = kind === 'spin'; if (bot.wait > 2.4) bot.wait = 2.4; } else bot.show = false;
  }
}
