import { clamp, lerp, smooth, wrapPi } from './rng.js';
import { newFrame, newSpot, F_LIP } from './road.js';
import { newBody, moveBody, fallOff, sit } from './body.js';
import { newStrike } from './strike.js';
import { newFlip, moveFlip, landFlip } from './flip.js';
import { lift } from './ramps.js';

export const TICK = 1 / 120, G = 14;            // gravity is a little stronger than real, so jumps and slopes feel quick
const DEG = Math.PI / 180, TAU = Math.PI * 2;
export const PEAK = 38 * DEG, FULL = 74 * DEG;    // slip angle that turns hardest; slip angle at full stick
const PULL = 2.35;                               // the slope drags harder than it should: runs are short, speed is the point
const TURN = 20.5, HOLD = 11;                   // sideways pull of a perfect drift and of plain rolling, in m/s2
const OPPOSITE = 0.5, EARLY = 1.6, HELP = 2;    // steering against a slide cancels its pull, the first part of the way does most of it (EARLY), and this much plain steering is left on top: full lock goes a little to the other side; HELP: how firmly the steering help holds a slide to the road
const EASE = (aid) => Math.max(1.5, 8 - 12 * aid), SAVE = 0.022; // slingshot: slowing down (m/s2) that is still comfortable before the next bend, by steering help; what a m/s held back is worth in the boost bar
const SKIM = 1.2, DIG = 8;                      // what a foot on the road brakes: skimming, and with the heel dug in

/** How hard a slide turns, 0..1, by slip angle. Climbs to PEAK, fades beyond it: more angle is not always more turn. */
export function bite(a) { a = Math.abs(a); return a < PEAK ? Math.sin((a / PEAK) * Math.PI / 2) ** 0.92 : a < 90 * DEG ? lerp(1, 0.42, smooth(PEAK, 90 * DEG, a)) : 0.42 * (1 - smooth(90 * DEG, 172 * DEG, a)); }
/** How much a slide brakes, by slip angle. */
export const scrub = (a) => Math.sin(a) ** 2 * (Math.abs(a) > Math.PI / 2 ? 0.7 : 1);
/** The slip angle that turns with a given share of the full bite. */
export function angleFor(share) { let lo = 0, hi = PEAK; share = clamp(share, 0, 1); for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (bite(m) < share) lo = m; else hi = m; } return (lo + hi) / 2; }

/** Drift sensitivity 0..1 -> the angle of a full push, and how gently the first part of the push begins. */
export const feelOf = (s) => ({ reach: lerp(30 * DEG, FULL, s), ease: lerp(1.9, 1.3, s) });
const SHARP = feelOf(1), FROM = 0.08, SPAN = 0.88;
/** Stick position that asks for a given slip angle: the inverse of `wantAngle` for pushes to the side. */
export const stickFor = (angle, { reach, ease } = SHARP) => Math.sign(angle) * (FROM + SPAN * Math.min(1, Math.abs(angle) / reach) ** (1 / ease));

/**
 * Right stick -> wanted slip angle. One rule covers everything:
 *   push sideways: the further, the more angle, up to `reach` (74 degrees at the highest sensitivity);
 *   push down: the kart turns its back to the valley (180);
 *   draw a circle: the kart follows the thumb all the way round (360, 720, ...).
 * `last` is the previous answer, so the angle keeps counting instead of jumping back; `lean` picks the side for a straight push down.
 */
export function wantAngle(x, y, last, lean = 1, { reach, ease } = SHARP) {
  const m = Math.min(1, Math.hypot(x, y)); if (m < 0.13) return Math.round(last / TAU - Math.sign(last) * 0.02) * TAU;
  const a = Math.atan2(x, y), abs = Math.abs(a), sg = x < 0 ? -1 : 1, side = reach * clamp((Math.abs(x) - FROM) / SPAN, 0, 1) ** ease, back = smooth(116 * DEG, 146 * DEG, abs) * smooth(0.45, 0.72, m);
  let t = sg * lerp(side, abs, back); const turns = Math.round((last - t) / TAU); let r = t + turns * TAU;
  if (abs > 158 * DEG && Math.abs(last - Math.round(last / TAU) * TAU) < 0.5) r = Math.round(last / TAU) * TAU + (Math.abs(x) > 0.3 ? sg : lean) * lerp(side, abs, back); // straight down from neutral: roll towards the bend
  return r;
}

export const newInput = () => ({ steer: 0, lean: 0, dx: 0, dy: 0, boost: false, kick: false });

export class Kart {
  constructor(road, toy, slot = 0) {
    this.road = road; this.toy = toy; this.slot = slot; this.f = newFrame(); this.q = newSpot(); this.f2 = newFrame(); this.q2 = newSpot(); this.loc = [0, 0, 0]; this.events = []; this.feel(1); this.reset(6, 0);
  }
  reset(s, d, V = 0) {
    Object.assign(this, { s, d, V, chi: 0, beta: 0, w: 0, want: 0, air: false, airT: 0, h: 0, load: 1, stun: 0, fall: 0, boostT: 0, boostA: 0, sling: false, charge: 0, match: 0, drifting: false, driftT: 0, driftDir: 0, back: false, spun: 0, scrape: 0, off: false, steerV: 0, tuck: 0, brake: 0, ideal: 0, lastSide: 0, sideT: 9, wob: 0, slipT: 0, heldT: 0, squeal: 0, surf: null, up: null, nose: 0, ...newBody(), ...newStrike(), ...newFlip() });
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.N = [0, 1, 0]; this.F = [0, 0, -1]; this._place();
  }
  /** How the right stick answers the player's thumb: 0 calm, 1 sharp. */
  feel(s) { this.thumb = feelOf(s); }
  /** Steering against the slide, 0..1. Riding backwards there is nothing to steer against. */
  get against() { const b = wrapPi(this.beta), a = Math.abs(b); return (1 - (1 - clamp(-this.steerV * Math.sign(b), 0, 1)) ** EARLY) * smooth(6 * DEG, 20 * DEG, a) * (1 - smooth(90 * DEG, 150 * DEG, a)); }
  /** How much harder a slide pulls with a foot on the road, or less hard hanging off. */
  get lever() { return 1 + 0.16 * this.foot - 0.07 * this.hang; }
  emit(type, data = {}) { const bail = type === 'hit' && fallOff(this); if (type === 'touch' || type === 'fall') sit(this, false); this.events.push({ type, ...data, ...(bail && { bail }) }); }
  get heading() { return this.chi + this.beta; }
  get speed() { return this.air ? Math.hypot(...this.v) : this.V; }

  step(inp, dt = TICK) {
    const { road, toy } = this; this.airT = this.air ? this.airT + dt : 0; this.stun = Math.max(0, this.stun - dt); this.wob = Math.max(0, this.wob - dt); this.sideT += dt; this.scrape = 0;
    const live = this.stun > 0 || this.bail > 0.3 ? 0 : 1, rate = 1 - Math.exp(-dt * 11), { tuck, brake } = moveBody(this, inp, dt, live); moveFlip(this, inp, dt, live);
    this.steerV += (clamp(inp.steer, -1, 1) * (this.stun > 0 ? 0 : this.bail > 0 ? 0.55 : 1) - this.steerV) * rate; this.tuck += (tuck - this.tuck) * rate * 0.6; this.brake += (brake - this.brake) * rate;
    if (this.fall > 0) return this._falling(dt);
    this._yaw(inp, dt, live);
    if (this.air) this._fly(dt); else this._roll(dt);
    this._count();
    this._place();
  }

  /** Swing the tail towards the angle the stick asks for. */
  _yaw(inp, dt, live) {
    const { toy } = this, surf = this.surf ?? this.road.surfAt(this.s, this.d), lean = Math.sign(Math.abs(this.steerV) > 0.2 ? this.steerV : this.road.at(this.s + 14, this.f2).k || 1);
    this.want = live && !this.stunting ? wantAngle(inp.dx, inp.dy, this.want, lean, this.thumb) : Math.round(this.want / TAU) * TAU;
    let goal = this.want; if (!this.air && this.V < 7) goal = lerp(Math.round(goal / TAU) * TAU, goal, smooth(1.5, 7, this.V)); // hardly any speed, hardly any slide
    const flick = this.sideT < 0.55 && this.lastSide && Math.sign(goal) !== this.lastSide ? 1.4 : 1, k = 74 * toy.agility * flick * (1 - 0.7 * this.stunt), c = 2 * Math.sqrt(74 * toy.agility) * 0.8 * (this.air ? 1 : lerp(0.62, 1, surf.damp)) * toy.steady;
    let a = (goal - this.beta) * k - this.w * c; const spin = 1 + (this.curl > 0 ? 0.38 : 0.34) * this.curl, lim = 150 * toy.agility * spin; a = clamp(a, -lim, lim) * (this.air ? 0.8 : 1);
    if (this.wob > 0) a += Math.sin(this.wob * 38) * 26 * this.wob;
    this.w = clamp(this.w + a * dt, -toy.spin * spin, toy.spin * spin); this.beta += this.w * dt;
  }

  _roll(dt) {
    const { road, toy, f, q } = this; road.at(this.s, f); road.spot(f, this.d, q);
    const cphi = Math.cos(q.phi), kg = f.k * cphi, m = clamp(1 - f.k * q.x, 0.25, 4), cc = Math.cos(this.chi), sc = Math.sin(this.chi); let vs = this.V * cc, vd = this.V * sc; const sdot = vs / m;
    // how hard the ground pushes back: slope, dips, crests, and the curve of a slide wall
    const curved = f.curl > 1e-4 && Math.abs(this.d) > f.flat ? f.curl : 0;
    let load = G * q.N[1] + f.kv * vs * sdot * cphi + vd * vd * curved - f.k * vs * sdot * Math.sin(q.phi); this.load = clamp(load / G, 0, 3);
    if (load < -0.4 && this.V > 9 && !curved && !this.up) return this._launch(0);
    const surf = (this.surf = road.surfAt(this.s, this.d)); this.off = surf.drag > 1;
    const hold = surf.grip * toy.grip * this.load ** 0.8, b = wrapPi(this.beta), ab = Math.abs(b), V = this.V, slow = smooth(2, 9, V);
    // drift pull, less of it when steering the other way, plain steering, and a little help to follow the road
    const whirl = 1 - 0.8 * smooth(5, 8.5, Math.abs(this.w)) * (Math.abs(this.want - Math.round(this.beta / TAU) * TAU) > 100 * DEG ? 1 : 0);
    const against = this.against, pull = TURN * toy.drift * hold * bite(ab) * Math.sign(b) * whirl * slow * this.lever * (1 - against), tight = Math.min(V * V / 3.4, HOLD * hold), sliding = smooth(12 * DEG, 32 * DEG, ab);
    let steer = this.steerV * tight * (1 - 0.35 * this.tuck) * (1 - 0.6 * this.stunt) * lerp(lerp(1, 0.62, sliding), OPPOSITE, against); const bend = V * V * kg, aid = this.assist ?? 0.25; // in a slide it works both ways, and only as long as the player leaves the steering alone
    const over = smooth(-1, 5, (pull - bend) * Math.sign(pull)) * sliding; // how much the slide turns more than the road
    const help = clamp(bend * aid, -5, 5) * (1 - sliding * 0.6) * (1 - against) * (1 - over) + clamp((bend - pull) * aid * HELP, -4 - 12 * aid, 4 + 12 * aid) * sliding * (1 - Math.abs(this.steerV));
    const lat = pull + steer + help;
    this.squeal = clamp(Math.abs(this.steerV) * smooth(16, 26, V) * (1 - sliding) + sliding * smooth(5, 14, V), 0, 1);
    // along the way: the slope pulls, air and tyres hold back
    const drag = toy.drag * (1 - Math.max(0.34 * this.tuck, (toy.stunt?.aero ?? 0) * this.stunt)) * (1 + 0.1 * sliding) * V * V + 0.12 + surf.drag * Math.min(1, V / 8), rub = toy.scrub * 7.2 * scrub(b) * Math.min(1.4, hold) * (1 - 0.3 * this.hang) * lerp(1, 0.6, this.match) * lerp(1, 0.55, 1 - whirl) * Math.min(1, V / 6);
    let along = -drag - rub - (this.brake * 9 + this.foot * SKIM + this.dig * DIG + (this.bail > 0 ? 5 : 0)) * surf.grip - Math.abs(this.steerV) * (1 - sliding) * smooth(14, 30, V) * 0.9;
    if (this.boostT > 0) { if (this.sling && (this.brake > 0.25 || (this.drifting && this.driftT > 0.12) || (aid > 0 && V > this._pace(TURN * toy.drift * toy.grip * surf.grip, EASE(aid))))) this._hold(); else { this.boostT -= dt; along += this.boostA; } }
    if (V < 7 && this.brake < 0.1) along += (7 - V) * 0.9 * live(this); // kick along when nearly stopped
    const gs = -G * PULL * f.T[1], gd = -G * q.B[1];
    vs += (along * cc - lat * sc + gs) * dt + kg * sdot * vd * dt; vd += (along * sc + lat * cc + gd * (curved ? 1 : 0.55)) * dt - kg * sdot * vs * dt;
    const before = this.chi; this.V = Math.hypot(vs, vd); this.chi = this.V > 0.4 ? Math.atan2(vd, vs) : 0;
    if (this.V < 5) this.beta = lerp(this.beta - wrapPi(this.chi - before), this.beta, smooth(1, 5, this.V)) ;
    const s0 = this.s; this.s += sdot * dt; this.d += vd * dt; this._charge(dt, ab, b, kg, hold, surf);
    this._edges(vs, vd, dt); if (!this.up) this.nose *= 1 - Math.min(1, dt * 12); if (road.ramps?.length && !this.air && this._ramp(s0, dt)) return;
    if (road.has(s0, F_LIP) && Math.round(this.s) > Math.round(s0) && this.V > 6) return this._launch(1);
  }

  /** On a wooden ramp, or against the side of one. True when it ends and the kart flies. */
  _ramp(s0, dt) {
    let r = this.up; if (!r) for (const q of this.road.ramps) {
      if (this.s < q.s || this.s > q.s + q.len) continue; const off = this.d - q.d, side = Math.sign(off) || 1, need = q.w + this.toy.wide / 2 - Math.abs(off); if (s0 < q.s && Math.abs(off) < q.w + 0.3) { r = q; break; }
      if (need > 0) { this.d += side * Math.min(need, dt * 7); this.scrape = 0.3; this.scrapeSide = -side; const vn = -this.V * Math.sin(this.chi) * side; if (vn > 0) { if (vn > 1.2) this.emit('touch', { hard: vn, side: -side }); this.chi *= 0.2; } }
    }
    if (!r) return false; const u = Math.min(1, (this.s - r.s) / r.len); this.up = r; this.h = r.h * u * u; this.nose = Math.atan((2 * r.h * u) / r.len); if (u < 1 && Math.abs(this.d - r.d) < r.w + 0.45) return false; this._launch(0); return true;
  }
  /** The angle this bend wants at this speed, how close we are to it, and the slingshot it earns. */
  _charge(dt, ab, b, kg, hold, surf) {
    const { road, toy } = this, ahead = road.at(this.s + 4 + this.V * 0.22, this.f2), need = this.V * this.V * ahead.k * Math.cos(this.q.phi);
    this.ideal = Math.abs(need) < 3.5 * hold ? 0 : clamp(angleFor((Math.abs(need) - 2.5) / (TURN * toy.drift * hold * this.lever * (1 - 0.6 * this.against))), 14 * DEG, 52 * DEG) * Math.sign(need);
    const fast = smooth(6, 13, this.V), drifting = ab > 11 * DEG && ab < 118 * DEG && this.V > 6.5 && !this.off;
    const off = this.ideal ? Math.abs(b - this.ideal) : Math.abs(ab - 34 * DEG) + 9 * DEG, m = drifting ? clamp(1.25 - off / (17 * DEG), 0, 1) : 0; this.match += (m - this.match) * Math.min(1, dt * 9);
    if (drifting) {
      const dir = Math.sign(b);
      if (!this.drifting) { this.drifting = true; this.driftT = 0; this.driftDir = dir; this.good = 0; const link = this.sideT < 0.75 && this.lastSide === -dir && this.heldT > 0.35; if (link) this.emit('link'); else this.charge = 0; }
      else if (dir !== this.driftDir) { this.driftDir = dir; if (this.driftT > 0.35) this.emit('link'); this.driftT = 0; }
      this.driftT += dt; this.heldT = this.driftT; this.good += m * dt; this.lastSide = dir; this.sideT = 0;
      this.charge = Math.min(1, this.charge + (0.1 + 0.62 * m) * fast * smooth(9 * DEG, 24 * DEG, ab) * toy.charge * (1 + 0.3 * this.hang - 0.12 * this.foot) * dt * (this.ideal ? 1 : 0.55));
    } else if (this.drifting && ab <= 9 * DEG) this._exit();
    else if (this.drifting && ab >= 118 * DEG && this.driftT > 0) this.driftT = 0;
    if (!this.drifting && this.charge > 0 && this.sideT > 0.8) this.charge = Math.max(0, this.charge - dt * 2);
  }
  /** The speed from which the bends ahead can still be reached without braking hard; `turn`: what a full slide pulls here. */
  _pace(turn, ease) {
    const { road } = this; let v = 1e9; for (let u = 6; u < 76; u += 5) { const i = Math.min(road.n - 1, Math.round(this.s + u)); if (road.curl[i] > 0.02) continue; v = Math.min(v, (turn + 3) / Math.max(0.002, Math.abs(road.k[i]) * 0.85) + 2 * ease * u); } return Math.sqrt(v);
  }
  /** Ends a slingshot before the next bend. What is left of it goes into the boost bar. */
  _hold() { const left = this.boostT * this.boostA; this.boostT = 0; this.sling = false; if (left > 1) this.emit('saved', { flow: left * SAVE }); }
  /** Straight again: a drift that pointed down the road pays out as speed. */
  _exit() {
    this.drifting = false; const q = this.charge, ok = Math.abs(this.chi) < 0.2 + 0.1 * q, tier = q >= 0.98 ? 3 : q > 0.6 ? 2 : q > 0.24 ? 1 : 0;
    if (tier) { const own = this.boostT > 0 && !this.sling; this.boost(0.28 + q * 0.85, (8 + 3.4 * tier) * (ok ? 1 : 0.55)); this.sling = !own; this.emit('exit', { tier, clean: ok, t: this.driftT, good: this.good }); this.charge = 0; }
  }
  boost(t, a) { this.sling = false; this.boostT = Math.max(this.boostT, t); this.boostA = Math.max(a, this.boostT > 0 ? Math.min(this.boostA, 18) : 0, a); }

  _edges(vs, vd, dt) {
    const { road, toy } = this, side = this.d < 0 ? -1 : 1, room = road.room(road.at(this.s, this.f), side), edge = road.edgeAt(this.s, side), nose = Math.abs(Math.sin(this.beta)), half = lerp(toy.wide, toy.long, nose) / 2, over = Math.abs(this.d) + half - room;
    this.gap = -over; this.gapSide = side; this.gapSoft = !!edge.soft || !edge.solid; if (over <= 0) return;
    if (!edge.solid) { if (Math.abs(this.d) > room + 0.3) { this.air = true; this.minS = 0; this.fall = 1e-6; this._world(); this.emit('fall'); } return; }
    this.d = side * (room - half); const vn = vd * side; if (vn <= 0) return;
    const bounce = Math.max(edge.e, toy.bouncy ?? 0), hard = vn * (toy.bouncy ? 0.35 : 1); this.scrape = Math.min(1, 0.3 + vn / 5); this.scrapeSide = side;
    const chi0 = this.chi; vd = -side * vn * bounce; if (!edge.soft) vs *= 1 - Math.min(0.34, hard * hard * 0.0042 * edge.hurt / toy.weight ** 0.3); vs -= Math.sign(vs) * Math.min(Math.abs(vs), (edge.soft ? 0.8 : 2.6) * dt * (toy.bouncy ? 0.3 : 1));
    this.V = Math.hypot(vs, vd); this.chi = Math.atan2(vd, vs); this.beta -= wrapPi(this.chi - chi0) * 0.8;
    if (hard > 3.2 && !edge.soft) { this.wob = Math.min(0.5, hard * 0.045); this.w -= side * hard * 0.25; this.charge *= hard > 6 ? 0 : 0.5; if (hard > 9.5) this.stun = 0.55; this.emit('hit', { hard, side }); }
    else if (hard > 1.2) this.emit('touch', { hard, side });
  }

  _world() { // deck speeds -> a velocity in space
    const { f, q } = this; this.road.at(this.s, f); this.road.spot(f, this.d, q); const c = Math.cos(this.chi) * this.V, s = Math.sin(this.chi) * this.V;
    for (let i = 0; i < 3; i++) { this.p[i] = q.p[i]; this.v[i] = f.T[i] * c + q.B[i] * s; }
  }
  _launch(lip) { this.minS = 0; if (lip) { let i = Math.round(this.s); while (i > 0 && !this.road.has(i, F_LIP)) i--; this.s = i; this._world(); this.s = this.minS = i + 1; } else this._world(); const ramp = !!this.up; if (ramp) { const { T } = this.f, { N } = this.q, vT = this.V * Math.cos(this.chi), up = Math.min(lift(this.V, this.up), vT * Math.sin(this.nose)); for (let i = 0; i < 3; i++) { this.p[i] += N[i] * this.h; this.v[i] += N[i] * up - T[i] * vT * (1 - Math.cos(this.nose)); } this.up = null; } this.air = true; this.airT = 0; this.airFrom = this.beta; this.lip = lip; this.drifting = false; this.emit('launch', { lip, V: this.V, ramp }); }
  _fly(dt) {
    const { road, v, p } = this; v[1] -= G * dt; const V = Math.hypot(...v), k = 1 - this.toy.drag * 0.8 * V * dt; for (let i = 0; i < 3; i++) { v[i] *= k; p[i] += v[i] * dt; }
    road.find(p, this.s, this.loc); if (this.loc[0] < this.minS) { this.loc[0] = this.minS; this.loc[2] = Math.max(0.01, this.loc[2]); } this.s = this.loc[0]; this.d = this.loc[1]; this.h = this.loc[2]; road.at(this.s, this.f); road.spot(this.f, this.d, this.q);
    const { T } = this.f, { B, N } = this.q, dot = (a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]; let vs = dot(T), vd = dot(B); const vn = dot(N);
    // thumbs still matter in the air, just a little
    this.nose *= 1 - Math.min(1, dt * 2.4); const push = this.steerV * 4 * dt; for (let i = 0; i < 3; i++) v[i] += B[i] * push; this.chi = Math.atan2(vd, vs);
    const side = this.d < 0 ? -1 : 1, edge = road.edgeAt(this.s, side), room = road.room(this.f, side) - this.toy.wide / 2;
    if (this.h < 1.4 && edge.solid && Math.abs(this.d) > room && vd * side > 0) { for (let i = 0; i < 3; i++) { p[i] -= B[i] * side * (Math.abs(this.d) - room); v[i] -= B[i] * vd * 1.2; } this.emit('touch', { hard: vd * side, side }); }
    if (this.h > 0 || (vn > 0 && this.h > -0.3)) return; if (this.h < -2.5 && Math.abs(this.d) > room + 1) { this.fall = 1e-6; this.emit('fall'); return; }
    this.air = false; this.h = 0; this.V = Math.hypot(vs, vd); this.chi = Math.atan2(vd, vs); const thump = -vn; if (thump > 9) this.V *= 0.94; if (thump > 12) fallOff(this);
    const turn = Math.abs(this.beta - this.airFrom); this.emit('land', { t: this.airT, thump, turn, slide: Math.abs(wrapPi(this.beta)) }); this.sideT = 9; landFlip(this, turn);
  }
  _falling(dt) { this.fall += dt; const { v, p } = this; v[1] -= G * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; this.beta += this.w * dt; if (this.fall > 1.1) this.respawn(); }
  respawn() { let s = Math.max(4, this.s - 14); while (s > 4 && (this.road.has(s, F_LIP) || this.road.flags[Math.round(s)] & 2)) s -= 4; this.reset(s, 0, 9); this.emit('back'); }

  /** Whole turns and rides backwards. */
  _count() {
    const turns = Math.trunc((Math.abs(this.beta) + 0.6) / TAU); if (turns > this.spun) { this.spun = turns; this.emit('spin', { turns, air: this.air }); }
    const n = Math.round(this.beta / TAU); if (n && Math.abs(this.beta - n * TAU) < FULL + 0.1 && Math.round(this.want / TAU) === n && Math.abs(this.want - n * TAU) < FULL + 0.1 && Math.abs(this.w) < 3) { this.beta -= n * TAU; this.want -= n * TAU; this.spun = 0; if (this.air) this.airFrom -= n * TAU; }
    const back = Math.abs(wrapPi(this.beta)) > 142 * DEG && Math.abs(this.w) < 4 && this.V > 5; if (back !== this.back) { this.back = back; if (back) this.emit('back180'); }
  }
  /** Pose in space, for drawing and for distances between karts. */
  _place() {
    const { road, f, q, p, N, F } = this; if (!this.air) { road.at(this.s, f); road.spot(f, this.d, q); for (let i = 0; i < 3; i++) p[i] = q.p[i] + (this.up ? q.N[i] * this.h : 0); }
    const h = this.chi + this.beta, c = Math.cos(h), s = Math.sin(h), cn = Math.cos(this.nose), sn = Math.sin(this.nose); for (let i = 0; i < 3; i++) { const T = f.T[i] * cn + q.N[i] * sn; N[i] = q.N[i] * cn - f.T[i] * sn; F[i] = T * c + q.B[i] * s; }
  }
}
const live = (k) => (k.stun > 0 ? 0 : 1);
