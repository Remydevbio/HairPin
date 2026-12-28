import { Kart, newInput, TICK, PEAK } from './kart.js';
import { Bot, planLine } from './bot.js';
import { sit } from './body.js';
import { strike, moveStrike, target, temper, daze } from './strike.js';
import { Score } from './score.js';
import { School } from './school.js';
import { makeCoins, touches } from './coins.js';
import { makeRamps } from './ramps.js';
import { rng, hash, clamp, lerp, smooth, wrapPi } from './rng.js';
import { F_AIR, F_LIP, F_CALM } from './road.js';
import { TOYS, toyOf } from '../data/toys.js';
import { RIVALS } from '../data/stages.js';
import { PACE } from '../data/pace.js';

export const START = 8, COUNT = 3.4, ROW = 3.6;      // you start in the last row, everybody else stands in pairs ahead of you
/** The start line stands just ahead of the first row. */
export const gateAt = (karts) => (karts > 1 ? START + Math.floor((karts - 1) / 2) * ROW + 4 : 13);
/** r: size, solid: stops you, else it flies. h: how tall (you can jump over it). */
export const THINGS = { cone: { r: 0.28, h: 0.7 }, barrel: { r: 0.42, h: 0.95 }, box: { r: 0.4, h: 0.6 }, bin: { r: 0.35, h: 0.95 }, bale: { r: 0.62, h: 0.75 }, jersey: { r: 0.85, h: 0.85, solid: true }, car: { r: 1.15, long: 2.2, h: 1.5, solid: true }, rock: { r: 0.75, h: 0.9, solid: true }, snowman: { r: 0.55, h: 1.5 } };

/** One descent: karts, bends to clip, things in the way, clock and points. No drawing, no DOM: the same inputs always give the same run. */
export class Run {
  constructor({ stage, toy = 'trike', rivals = RIVALS, seed = 1, skill = null, assist = 0.25, drift = 1, level = 1, bot = false, show = false, lesson = 0 }) {
    this.stage = stage; const road = (this.road = stage.road()); road.verge = stage.verge ?? 'grass'; road.ramps ??= makeRamps(road, stage); this.seed = seed; this.time = -COUNT; this.tick = 0; this.phase = 'count'; this.end = road.n - 78; const r = rng(hash(stage.id) ^ seed);
    const pick = TOYS.filter((t) => t.id !== toy), names = NAMES.slice(); const base = skill ?? stage.skill ?? 0.7;
    this.karts = []; this.bots = []; const mood = rng(hash(stage.id + 'mood') ^ (seed * 7919));
    for (let i = 0; i <= rivals; i++) {
      const spec = i ? pick.splice(Math.floor(r() * pick.length), 1)[0] : toyOf(toy), k = new Kart(road, spec, i), slot = i ? rivals - i + 1 : 0, row = Math.floor(slot / 2), w = road.hw[START];
      k.reset(START + row * ROW, rivals ? (slot % 2 ? 1 : -1) * Math.min(1.5, w * 0.4) : 0); k.name = i ? names.splice(Math.floor(r() * names.length), 1)[0] : 'You'; k.assist = i ? 0.25 : assist; if (!i && !bot) k.feel(drift); k.done = 0; k.place = i ? i : rivals + 1; k.passed = -99; k.puff = 2 + i * 0.4; this.karts.push(k);
      if (i || bot) { const b = new Bot(k, i ? clamp(base + 0.04 - ((i - 1) * 0.36) / Math.max(1, rivals - 1), 0.15, 1) : skill ?? 0.9, i, this); b.show = i ? r() < 0.5 : show; b.shift = i ? (r() - 0.5) * 1.4 : 0; this.bots[i] = b; }
      if (i) { k.rank = rankOf(stage, i, rivals, level); k.anger = mood() < 0.55 ? 0 : clamp((stage.hard ?? 0.5) * 1.5 - 0.3 + (level - 1) * 0.5, 0, 1) * (level ? 1 : 0); }
    }
    this.inputs = this.karts.map(newInput); this.me = this.karts[0]; this.score = new Score(this, this.me); this.clips = makeClips(road, stage); this.things = placeThings(road, stage, r); this.coins = makeCoins(road, stage, this.things); this.purse = 0; this.log = []; this.jumped = null; this.near = 0; this._ti = 0; this.bumped = []; this.pace = PACE[stage.id]; if (stage.school) this.school = new School(this, lesson);
  }
  say(type, data = {}) { this.log.push({ type, ...data }); this.school?.heard(type, data); if (type === 'strike' && !data.by) this.score.struck(data); }
  /** Rivals steer round solid things and ramps. Those who like to show off take the ramp. */
  dodge(k) {
    const ahead = 9 + k.V * 0.9; for (const t of this.things) { if (!t.solid || t.gone || t.s < k.s - 1 || t.s > k.s + ahead) continue; const need = t.r + 0.95; if (Math.abs(k.d - t.d) < need + 0.4 || Math.sign(k.d - t.d) !== t.way) return t.d + t.way * (need + 0.6); }
    for (const r of this.road.ramps) { if (r.s < k.s - r.len || r.s > k.s + ahead * 1.4) continue; if (this.bots[k.slot]?.show) return r.d; const way = -Math.sign(r.d) || 1, need = r.w + k.toy.wide / 2 + 0.35; if ((k.d - r.d) * way < need + 0.3) return r.d + way * (need + 0.4); } return 0;
  }
  /**
   * Every rival has a finishing time in mind (`rank`, as a share of the time an ordinary player needs) and is helped along or held back a little to keep to it, whatever it sits on.
   * Somebody far behind or ahead of the player gives in by a fifth: races stay close.
   */
  _pace(k, inp) {
    const P = this.pace; if (!P || k.air || k.fall || k.stun) return; const { me } = this, u = clamp(this.time / (P.time * k.rank), 0, 1) * (P.line.length - 1), i = Math.min(P.line.length - 2, Math.floor(u)); let s = START + (lerp(P.line[i], P.line[i + 1], u - i) / 1000) * (this.end - START); if (!me.done) s += clamp((me.s - s) * 0.2, -18, 18);
    const off = clamp((s - k.s) / 14, -1.5, 1), bot = this.bots[k.slot], { clear } = bot; bot.hurry = clamp((s - k.s - 6) / 20, 0, 1); if (off > 0 ? inp.lean > -0.15 && !(k.slowT > 0) : k.V > 9) k.V += off * (clear || off < -0.5 ? 4.4 : 2.4) * TICK;
    if (off > 0.35 && clear && k.boostT <= 0 && this.time > k.puff) { k.boost(0.7, 11); k.puff = this.time + 2.2; } // they boost on straights, as you do
  }
  /** Rivals pull out to pass somebody slower instead of driving into the back of them. `d`: where the driver wants to be. */
  pass(k, d) {
    let near = 99, who = null; for (const o of this.karts) { if (o === k || o.fall) continue; const ds = o.s - k.s; if (ds < 0.6 || ds > 3 + Math.max(0, k.V - o.V) * 1.6 + k.V * 0.12 || ds > near || Math.abs(o.d - d) > 1.35 || Math.abs(o.h - k.h) > 1) continue; near = ds; who = o; }
    if (!who) return d; const room = k.f.hw - 0.75, gap = (k.toy.wide + who.toy.wide) / 2 + 0.5; let side = Math.sign(k.d - who.d) || (k.slot % 2 ? 1 : -1); if ((who.d + side * gap) * side > room) side = -side; return clamp(who.d + side * gap, -room, room);
  }
  /** One tick. Only `inputs[0]` comes from outside. */
  step() {
    this.time = ++this.tick * TICK - COUNT; const { karts, inputs, me } = this;
    if (this.phase === 'count') {
      if (inputs[0].boost && this.jumped === null) this.jumped = this.time; inputs[0].boost = false;
      if (this.time < 0) return; this.phase = 'go';
      for (const k of karts) { let V = 11 + (k.slot ? 1.5 : 0); if (k === me && this.jumped !== null && this.jumped > -0.32) { V = 15; k.boost(0.6, 12); this.say('launch', { good: true }); } k.V = V; }
    }
    for (const k of karts) {
      const i = k.slot, inp = inputs[i]; if (this.bots[i]) this.bots[i].drive(inp, TICK); if (k.done) { inp.lean = -0.55; inp.dx = 0; inp.dy = k.stunting && this.time - k.done < 1.1 ? 1 : 0; inp.steer = clamp(-k.d * 0.15, -0.4, 0.4); inp.boost = false; k.V = Math.min(k.V, Math.sqrt(Math.max(0, 24 * (this.road.n - 9 - k.s)))); if (k.V < 3) { k.V = Math.max(0, k.V - TICK * 4); k.w = 0; if (k.s > this.road.n - 8) k.V = 0; } }
      if (k === me && inp.boost) this.useFlow(); inp.boost = false;
      if (k.slot && !k.done) this._pace(k, inp);
      if (inp.kick && k === me && !k.done && this.phase === 'go') { if (strike(k, karts)) this.say('swing', { kind: k.hitKind }); } inp.kick = false; if (k.slot && !k.done) { temper(k, this, TICK); daze(k, inp); }
      if (!(k.done && k.V === 0)) k.step(inp); moveStrike(k, this, TICK);
      this._slip(k); this._things(k);
      if (!k.done && k.s >= this.end && !k.fall) { k.done = this.time; this.say(k === me ? 'finish' : 'rival', { slot: i, place: karts.filter((o) => o.done).length }); if (k === me) { this.phase = 'done'; if (k.stunting) this.score.sit(k.stuntT); this.score.close(true); } }
    }
    this.mark = me.done || me.restT > 0.3 ? null : target(me, karts); this._bump(); const order = karts.slice().sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.s - a.s)); order.forEach((k, i) => { k.was = k.place; k.place = i + 1; }); if (!me.done && !this.school && this.time > 2 && me.place < me.was) for (const o of karts) if (o !== me && o.was < me.was && o.place > me.place && this.time - o.passed > 10) { o.passed = this.time; this.score.add('pass'); }
    if (!me.done) { this._clips(); this._coins(); } this.score.step(TICK, me.events); for (const k of karts) { if (k === me) continue; for (const e of k.events) if ((e.type === 'hit' || e.type === 'fall') && k.struckT < 1.6 && k.struckBy === me) { k.struckBy = null; this.score.add('shove'); } k.events.length = 0; }
    this.school?.step(TICK);
  }
  useFlow() { const k = this.me; if (k.stun || k.fall || this.score.flow < 0.33) { this.say('empty'); return; } this.score.flow -= 0.33; this.score.bank(0.5); k.boost(1.05, 15); this.say('flow'); }
  _slip(k) {
    if (k.air || k.V < 12) { k.slipT = 0; return; } let on = false; for (const o of this.karts) { if (o === k) continue; const ds = o.s - k.s; if (ds > 1.6 && ds < 15 && Math.abs(o.d - k.d) < 1.25 && o.V > 10) on = true; }
    k.slipT = on ? Math.min(2.5, k.slipT + TICK) : Math.max(0, k.slipT - TICK * 3); if (k.slipT > 0.35) k.V += k.toy.drag * k.V * k.V * 0.4 * TICK; if (k === this.me) { if (k.slipT > 1.4 && !this.slipped) { this.slipped = true; this.score.add('slip'); } if (k.slipT === 0) this.slipped = false; }
  }
  _things(k) {
    const reach = k.toy.wide * 0.5 + 0.12; for (const t of this.things) {
      if (t.gone || Math.abs(t.s - k.s) > 4) { if (t.near && k === this.me && k.s > t.s + 1) { if (t.near < 0.75 && t.solid && !t.touched && k.V > 13) this.score.add('close'); t.near = 0; } continue; }
      if (k.h > t.h || k.fall) continue; const long = t.long ?? t.r, ds = Math.max(0, Math.abs(k.s - t.s) - (long - t.r)), dd = k.d - t.d, gap = Math.hypot(ds, dd) - t.r - reach; if (k === this.me && t.solid) t.near = Math.min(t.near || 9, Math.max(0.001, gap)); if (gap > 0) continue;
      if (!t.solid) { t.gone = this.time || 0.001; k.V *= t.r > 0.5 ? 0.95 : 0.985; this.say('knock', { kind: t.kind, id: t.id, by: k.slot, V: k.V, side: Math.sign(-dd) || 1, F: k.F.slice() }); if (k === this.me) this.score.count('knock'); continue; }
      t.touched = true; const front = ds > Math.abs(dd) * 0.6 && Math.abs(dd) < t.r * 0.8, vd = k.V * Math.sin(k.chi), hard = front ? k.V * 0.6 : Math.abs(vd) + 1; const side = Math.sign(dd) || 1; k.d = t.d + side * (t.r + reach + 0.02);
      if (front) { k.V *= 0.45; k.chi = side * 0.25; k.stun = 0.35; k.wob = 0.4; } else { const V = k.V; k.chi = Math.max(0, k.chi * side) * side + side * 0.04; k.V = V * 0.96; } if (hard > 3) k.emit('hit', { hard, side: -side });
    }
  }
  _bump() {
    const ks = this.karts; for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j]; if (a.fall || b.fall || Math.abs(a.s - b.s) > 2.4 || Math.abs(a.h - b.h) > 1) continue; const ds = b.s - a.s, dd = b.d - a.d, min = (a.toy.wide + b.toy.wide) / 2 + 0.25, D = Math.hypot(ds * 0.75, dd); if (D >= min || D === 0) continue;
      const over = min - D, wa = b.toy.weight / (a.toy.weight + b.toy.weight), sd = Math.sign(dd) || 1, sf = Math.abs(dd) < 0.35; if (!a.air) a.d -= sd * over * wa; if (!b.air) b.d += sd * over * (1 - wa);
      const va = a.V * Math.sin(a.chi), vb = b.V * Math.sin(b.chi), rel = (va - vb) * sd; if (rel > 0) { a.chi -= clamp((rel * wa * sd * 1.2) / Math.max(6, a.V), -0.3, 0.3); b.chi += clamp((rel * (1 - wa) * sd * 1.2) / Math.max(6, b.V), -0.3, 0.3); }
      if (sf) { const back = ds > 0 ? a : b, front = ds > 0 ? b : a, dv = back.V - front.V; if (dv > 0) { back.V -= dv * 0.55; front.V += dv * 0.45; } }
      const pair = i * 16 + j; if (this.tick - (this.bumped[pair] ?? -99) > 40) { this.bumped[pair] = this.tick; this.say('bump', { a: i, b: j }); sit(a, false); sit(b, false); }
    }
  }
  _clips() {
    const k = this.me; for (const c of this.clips) { if (c.hit || c.gone) continue; if (k.s > c.s + (c.len ?? 0) + 1) { c.gone = true; this.score.miss?.(c); continue; } if (k.s < c.s - 0.5) continue; if (k.drifting && !k.air && Math.abs(k.d - c.d) < c.r) { c.hit = this.time; this.score.add(c.tail ? 'tail' : 'clip'); this.say('clip', { id: c.id, tail: c.tail }); } }
  }
  /** Coins are for the player only. They count when the finish is reached. */
  _coins() { const k = this.me; if (k.fall || this.phase !== 'go') return; for (const c of this.coins) if (!c.got && touches(k, c)) { c.got = this.time; this.purse += c.v; this.say('coin', { id: c.id, v: c.v, n: this.purse }); } }
  /** Progress down the road, 0..1. */
  get done() { return clamp((this.me.s - START) / (this.end - START), 0, 1); }
  get result() { return { time: this.me.done, place: this.me.place, points: Math.round(this.score.total), best: Math.round(this.score.bestChain), coins: this.purse, stats: { ...this.score.stats } }; }
}

/** Points to clip: the inside of every real bend, and the outside wall where a long one ends. */
export function makeClips(road, stage) {
  const r = []; for (const c of road.corners) {
    if (c.angle < 0.8 || c.radius > 75 || road.curl[c.apex] > 0.02 || road.has(c.apex, F_AIR | F_CALM) || c.b > road.n - 40) continue;
    r.push({ id: r.length, s: c.apex, d: c.dir * (road.hw[c.apex] - 0.75), r: 1.65, dir: c.dir, tail: false });
    if (c.angle > 1.9 && !stage.noTail) r.push({ id: r.length, s: c.b - 7, len: 13, d: -c.dir * (road.hw[c.b] - 0.9), r: 1.5, dir: -c.dir, tail: true });
  } return r;
}
function placeThings(road, stage, r) {
  const out = []; for (const [kind, share, where = 'edge'] of stage.things ?? []) {
    const spec = THINGS[kind]; let n = Math.round((share * road.length) / 100); for (let tries = 0; n > 0 && tries < 900; tries++) {
      const s = 70 + r() * (road.length - 150), i = Math.round(s), hw = road.hw[i], sharp = Math.abs(road.k[i]) > 0.022, side = r() < 0.5 ? -1 : 1; if (road.has(s, F_AIR | F_LIP | F_CALM) || road.curl[i] > 0.02) continue; if (spec.solid && (sharp || Math.abs(road.k[Math.min(road.n - 1, i + 22)]) > 0.03 || Math.abs(road.k[Math.max(0, i - 14)]) > 0.02)) continue;
      const d = where === 'edge' ? side * (hw - spec.r - 0.15 - r() * 0.7) : side * r() * (hw - spec.r - 0.6); const free = Math.max(hw - (d + spec.r), hw + d - spec.r); if (free < 3.3) continue;
      if (out.some((t) => Math.abs(t.s - s) < (spec.solid || t.solid ? 26 : 3) + (spec.long ?? 0))) continue; const group = kind === 'cone' && r() < 0.5 ? 4 : kind === 'box' && r() < 0.5 ? 3 : 1;
      for (let g = 0; g < group; g++) out.push({ id: out.length, kind, s: s + g * 2.2, d: d * (1 - g * 0.03), r: spec.r, long: spec.long, h: spec.h, solid: !!spec.solid, way: -Math.sign(d) || 1, yaw: spec.long ? (r() - 0.5) * 0.12 : r() * 6.28, seed: r(), gone: 0, near: 0 }); n -= group;
    }
  }
  for (const q of road.ramps) for (let i = out.length - 1; i >= 0; i--) { const t = out[i]; if (t.s > q.s - 12 && t.s < q.s + q.len + 46 && Math.abs(t.d - q.d) < q.w + t.r + 1) out.splice(i, 1); } out.forEach((t, i) => { t.id = i; }); // run-up and landing stay free
  const last = road.n - 5; if (road.curl[last] < 0.02) for (let d = -road.hw[last] + 0.7; d < road.hw[last] - 0.4; d += 1.35) out.push({ id: out.length, kind: 'bale', s: last, d, r: THINGS.bale.r, h: THINGS.bale.h, solid: false, way: 1, yaw: 1.57, seed: r(), gone: 0, near: 0 }); // the road ends at a row of straw
  return out;
}
/** Finishing time of rival i (1 is the fastest) as a share of the target: with the best three you reach about the target time early in the game, later you have to beat it. */
export const rankOf = (stage, i, rivals = RIVALS, level = 1) => { const hard = stage.hard ?? 0.5; return (lerp(1.01, 0.95, hard) + ((i - 1) * lerp(0.25, 0.2, hard)) / Math.max(1, rivals - 1)) * [1.08, 1, 0.94][level]; };
const NAMES = ['Mika', 'Juno', 'Tavi', 'Rosa', 'Kenji', 'Odile', 'Bram', 'Suki', 'Nilo', 'Petra', 'Zeke', 'Ama'];
export { TICK, planLine, PEAK, lerp, smooth, wrapPi };
