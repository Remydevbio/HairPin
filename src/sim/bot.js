import { clamp, smooth, wrapPi } from './rng.js';
import { angleFor, stickFor } from './kart.js';
import { newFrame, newSpot, F_AIR, F_LIP } from './road.js';
import { airLeft, flipTime } from './flip.js';

/** Racing line (metres right of the middle) and the fastest sensible speed, for every metre of a road. */
export function planLine(road) {
  if (road.plan) return road.plan;
  const { n } = road, want = new Float64Array(n), w = new Float64Array(n).fill(0.02);
  const put = (i, d, weight) => { i = clamp(Math.round(i), 0, n - 1); if (weight > w[i]) { want[i] = d; w[i] = weight; } };
  for (const c of road.corners) { const len = c.b - c.a, hw = road.hw[c.apex] - 1.3, big = Math.min(1, c.angle / 1.2); put(c.a - 6, -c.dir * hw * 0.75 * big, 1); put(c.apex, c.dir * hw * 0.82, 2); put(c.b + 4, -c.dir * hw * 0.7 * big, 0.8); if (len > 70) put(c.a + len * 0.3, 0, 0.5); }
  const line = new Float64Array(n); for (let r = 0; r < 260; r++) for (let i = 1; i < n - 1; i++) { const a = (line[i - 1] + line[i + 1]) / 2; line[i] += (a + (want[i] - a) * Math.min(0.5, w[i] * 0.25) - line[i]) * 0.9; }
  for (let i = 0; i < n; i++) line[i] = clamp(line[i], -road.hw[i] + 1, road.hw[i] - 1);
  const X = (i) => { const o = i * 3; return [road.P[o] + road.R[o] * line[i], road.P[o + 2] + road.R[o + 2] * line[i]]; };
  const k = new Float64Array(n); const st = 5; for (let i = st; i < n - st; i++) { const a = X(i - st), b = X(i), c = X(i + st), ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], L = Math.hypot(ux, uz) + Math.hypot(vx, vz); k[i] = (2 * wrapPi(Math.atan2(vx, -vz) - Math.atan2(ux, -uz))) / L; }
  return (road.plan = { line, k });
}

/** Plays with the same two sticks as a person. skill 0..1: how close to the limit it drives. */
export class Bot {
  constructor(kart, skill = 0.8, seed = 0, race = null) { this.kart = kart; this.race = race; this.skill = skill; this.seed = seed; this.t = seed * 7.3; this.f = newFrame(); this.q = newSpot(); this.dx = 0; this.trick = 0; this.pose = 0; this.turn = seed % 2 === 1; this.wait = 3 + seed; const { road } = kart; this.plan = planLine(road); }
  vmax(i) { // what the bend allows with a full slide
    const { kart, plan } = this, { road, toy } = kart, n = road.n; i = clamp(i, 0, n - 1); const g = road.surfAt(i, 0).grip, a = (20.5 * toy.drift + 6) * g * (0.66 + 0.3 * this.skill) * (1 + 0.9 * (this.hurry ?? 0)), curl = road.curl[i]; const soft = this.soft ??= road.edgeAt(60, 1).soft ? 1.7 : 1; return Math.sqrt((curl > 0.02 ? 70 : a * soft) / Math.max(0.003, Math.abs(plan.k[i])));
  }
  /** With enough air under the wheels: a flip, sometimes with a turn. Up, down, done. */
  _flip(k, inp) { if (!this.flipT) { this.jumps = (this.jumps ?? this.seed) + 1; const left = airLeft(k), a = 2 * Math.PI; this.flipT = left > flipTime(a) + 0.12 ? (left > flipTime(2 * a) + 0.15 ? 2 : 1) : -1; this.flipD = this.jumps % 3 ? 1 : -1; } if (this.flipT > 0) { const u = k.airT * 60; inp.lean = u < 6 ? this.flipD : u < 12 ? -this.flipD : this.flipT > 1 && u < 18 ? this.flipD : this.flipT > 1 && u < 24 ? -this.flipD : 0; } }
  drive(inp, dt) {
    const { kart: k, plan } = this, { road, toy } = k, V = k.speed; this.t += dt; inp.boost = false;
    if (k.air) { inp.dx += -inp.dx * Math.min(1, dt * 8); inp.dy = 0; inp.steer = clamp(-k.d * 0.1, -0.5, 0.5); if (this.show && this.race) this._flip(k, inp); return inp; } this.flipT = 0;
    const look = 5 + V * (0.36 - 0.06 * this.skill), i = Math.round(k.s + look); road.at(k.s + look, this.f); let d = plan.line[clamp(i, 0, road.n - 1)] + Math.sin(this.t * 0.6 + this.seed) * 0.5 * (1 - this.skill) + (this.shift ?? 0);
    const dodge = this.race?.dodge?.(k); if (dodge) d = dodge; else if (this.race?.pass) d = this.race.pass(k, d); const lim = this.f.hw - 0.8; road.spot(this.f, clamp(d, -lim, lim), this.q);
    const h = k.chi, F = k.f, Q = k.q; let along = 0, side = 0; for (let c = 0; c < 3; c++) { const r = this.q.p[c] - k.p[c], t = F.T[c], b = Q.B[c]; along += r * (t * Math.cos(h) + b * Math.sin(h)); side += r * (b * Math.cos(h) - t * Math.sin(h)); }
    const D = Math.max(3, Math.hypot(along, side)), turn = (2 * side) / (D * D), grip = (k.surf ?? road.surfAt(k.s, k.d)).grip * toy.grip * Math.max(0.4, k.load) ** 0.8, need = V * V * turn, hold = 11 * grip;
    let over = -99; for (let m = 0; m < 14; m++) { const u = m * 4, v = this.vmax(Math.round(k.s + u)); over = Math.max(over, V - Math.sqrt(v * v + 2 * (3.2 + 2 * this.skill) * u)); }
    this.clear = over < -5; const slide = road.curl[k.f.i] > 0.02, sharp = Math.abs(need) > hold * (this.dx ? 0.38 : 0.62) && V > 8 && !(slide && V > 34);
    let goal = 0; if (sharp) goal = clamp(angleFor(clamp((Math.abs(need) - hold * 0.3) / (20.5 * toy.drift * grip), 0.12, 1)) + clamp(over, 0, 4) * 0.05, 0.12, 0.85) * Math.sign(need);
    const x = goal ? stickFor(goal) : 0; this.dx += (x - this.dx) * Math.min(1, dt * 14); if (Math.abs(this.dx) < 0.02) this.dx = 0;
    inp.dx = this.dx; inp.dy = 0; inp.steer = clamp(goal ? (need / hold) * 0.5 + (need - Math.sign(need) * 19 * grip) * 0.03 : need / hold, -1, 1);
    const sliding = Math.abs(k.beta) > 0.3; // in a slide the heel goes in late, but all the way
    inp.lean = over > (sliding ? 5 : 2.5) ? -(sliding ? 1 : clamp((over - 1.5) / 5, 0, 1)) : over < -4 && !goal && Math.abs(k.d) < k.f.hw - 1 ? 0.8 : this.show && goal && over < -1.5 && Math.abs(k.d) < k.f.hw - 2 ? 0.7 : 0;
    // show off on calm straights
    this.wait -= dt; if (this.pose > 0) { this.pose -= dt; inp.dx = this.dx = 0; inp.dy = goal || over > 0 ? 0 : 1; if (!inp.dy) this.pose = 0; } else if (this.trick > 0) { this.trick -= dt; const a = (1 - this.trick / 0.5) * 2 * Math.PI * this.way; if (this.trick > 0) { inp.dx = Math.sin(a); inp.dy = Math.cos(a); } else inp.dx = inp.dy = this.dx = 0; }
    else if (this.show && this.wait < 0 && !goal && V > 14 && Math.abs(k.d) < 2) { let calm = true; for (let u = 0; u < V * 2; u += 5) if (Math.abs(plan.k[clamp(Math.round(k.s + u), 0, road.n - 1)]) > 0.012 || road.has(k.s + u, F_LIP | F_AIR)) calm = false; if (calm) { if ((this.turn = !this.turn)) this.pose = 1.5; else this.trick = 0.5; this.way = this.seed % 2 ? 1 : -1; this.wait = 7 + this.seed * 2; } }
    return inp;
  }
}
export { smooth };
