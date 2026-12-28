import { lerp, wrapPi } from './rng.js';
const HZ = 15;
/** Keeps where one kart went, 15 times a second, small enough for browser storage. */
export class Recorder { constructor(toy) { this.toy = toy; this.a = []; this.t = 0; } step(run) { const k = run.me; if (run.time < this.t) return; this.t += 1 / HZ; this.a.push(Math.round(k.s * 50), Math.round(k.d * 100), Math.round(k.h * 50), Math.round(wrapPi(k.heading) * 200)); } pack(time) { let o = [0, 0, 0, 0], out = []; for (let i = 0; i < this.a.length; i++) { out.push(this.a[i] - o[i % 4]); o[i % 4] = this.a[i]; } return { v: 1, toy: this.toy, time, d: out.map((n) => n.toString(36)).join(' ') }; } }
export class Ghost {
  constructor(g) { this.toy = g.toy; this.time = g.time; const o = [0, 0, 0, 0]; this.a = g.d.split(' ').map((x, i) => (o[i % 4] += parseInt(x, 36))); this.n = this.a.length / 4; if (!Number.isFinite(this.a.at(-1)) || this.n < 2) throw new Error('bad ghost'); }
  at(t, out = {}) { const x = Math.max(0, Math.min(this.n - 1.001, t * HZ)), i = Math.floor(x) * 4, u = x % 1, a = this.a; out.s = lerp(a[i], a[i + 4], u) / 50; out.d = lerp(a[i + 1], a[i + 5], u) / 100; out.h = lerp(a[i + 2], a[i + 6], u) / 50; out.yaw = a[i + 3] / 200 + wrapPi((a[i + 7] - a[i + 3]) / 200) * u; return out; }
  /** Seconds the ghost needed to reach this distance. */
  when(s) { let lo = 0, hi = this.n - 1; const q = s * 50; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.a[m * 4] < q) lo = m; else hi = m; } const a = this.a[lo * 4], b = this.a[hi * 4]; return (lo + (b > a ? Math.min(1, (q - a) / (b - a)) : 0)) / HZ; }
}
