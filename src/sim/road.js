import { clamp, lerp, smooth } from './rng.js';

/** Everything you can roll on. grip: tyre hold, drag: extra rolling loss, rough: shaking, damp: how quickly the tail settles. */
export const SURF = {
  asphalt: { grip: 1, drag: 0, rough: 0.12, damp: 1, fx: 'smoke' }, wet: { grip: 0.84, drag: 0.05, rough: 0.1, damp: 0.82, fx: 'spray' }, concrete: { grip: 1.04, drag: 0, rough: 0.08, damp: 1, fx: 'smoke' },
  cobble: { grip: 0.93, drag: 0.12, rough: 0.6, damp: 0.9, fx: 'smoke' }, planks: { grip: 0.97, drag: 0, rough: 0.4, damp: 0.95, fx: 'smoke' }, gravel: { grip: 0.8, drag: 0.15, rough: 0.55, damp: 0.8, fx: 'dust' },
  snow: { grip: 0.72, drag: 0.1, rough: 0.25, damp: 0.74, fx: 'snow' }, ice: { grip: 0.58, drag: -0.05, rough: 0.05, damp: 0.6, fx: 'snow' }, slide: { grip: 0.7, drag: -0.05, rough: 0.03, damp: 0.72, fx: 'spray' },
  grass: { grip: 0.6, drag: 2.6, rough: 1, damp: 0.8, fx: 'dust' },
};
export const SURFS = Object.keys(SURF);
/** What stands at the edge. e: bounce, hurt: how much speed a knock costs, soft: brushing it never breaks a chain. */
export const EDGE = {
  drop: { solid: false }, rail: { solid: true, e: 0.28, hurt: 0.5 }, wall: { solid: true, e: 0.22, hurt: 0.6 }, stone: { solid: true, e: 0.18, hurt: 0.65 }, jersey: { solid: true, e: 0.25, hurt: 0.55 }, bank: { solid: true, e: 0.12, hurt: 0.35, soft: true }, tyres: { solid: true, e: 0.45, hurt: 0.35 }, lip: { solid: true, e: 0.1, hurt: 0.05, soft: true }, house: { solid: true, e: 0.2, hurt: 0.65 },
};
export const EDGES = Object.keys(EDGE);
export const F_LIP = 1, F_AIR = 2, F_TUNNEL = 4, F_BRIDGE = 8, F_FINISH = 16, F_CALM = 32;

const DEG = Math.PI / 180;

/** Describes a downhill road piece by piece. Settings given with `set` stay until changed. */
export class RoadBuilder {
  constructor(opts = {}) {
    this.k = []; this.grade = []; this.hw = []; this.bank = []; this.curl = []; this.flat = []; this.lift = []; this.surf = []; this.eL = []; this.eR = []; this.shL = []; this.shR = []; this.flags = []; this.zone = [];
    this.now = { grade: 7, hw: 5.2, bank: null, curl: 0, flat: 4, surf: 'asphalt', left: 'rail', right: 'rail', shL: 0.9, shR: 0.9, zone: 0, flags: 0, ...opts };
  }
  set(o) { Object.assign(this.now, o); return this; }
  _push(n, k, o) {
    const c = { ...this.now, ...o };
    for (let i = 0; i < n; i++) {
      this.k.push(k); this.grade.push(c.grade / 100); this.hw.push(c.hw); this.bank.push((c.bank == null ? clamp(k * 78, -6.5, 6.5) : c.bank * Math.sign(k)) * DEG);
      this.curl.push(c.curl); this.flat.push(c.flat); this.lift.push(0); this.surf.push(SURFS.indexOf(c.surf)); this.eL.push(EDGES.indexOf(c.left)); this.eR.push(EDGES.indexOf(c.right)); this.shL.push(c.shL); this.shR.push(c.shR); this.flags.push(c.flags); this.zone.push(c.zone);
    }
    return this;
  }
  /** Straight on for `len` metres. */
  go(len, o = {}) { return this._push(Math.round(len), 0, o); }
  R(deg, radius, o = {}) { return this._turn(deg, radius, 1, o); }
  L(deg, radius, o = {}) { return this._turn(deg, radius, -1, o); }
  _turn(deg, radius, dir, o) { const n = Math.max(4, Math.round(deg * DEG * radius)); return this._push(n, (dir * deg * DEG) / n, o); }
  /** Left-right-left ... without straights in between. */
  weave(count, deg, radius, o = {}) { let d = o.first ?? 1; this._turn(deg / 2, radius, d, o); for (let i = 1; i < count; i++) this._turn(deg, radius, (d = -d), o); return this._turn(deg / 2, radius, -d, o); }
  /** A kicker: the road rises to a lip and drops away behind it. */
  jump({ len = 12, h = 1.5, land = 26, ...o } = {}) {
    const a = this.k.length; this._push(len + land, 0, o);
    for (let i = 0; i < len; i++) { const t = (i + 1) / len; this.lift[a + i] = h * t * t * (1.6 - 0.6 * t); }
    this.flags[a + len - 1] |= F_LIP; for (let i = 0; i < land; i++) this.flags[a + len + i] |= F_AIR;
    return this;
  }
  /** Rolling waves: humps to pump over. */
  waves(n, len, h, o = {}) { const a = this.k.length; this._push(n * len, 0, o); for (let i = 0; i < n * len; i++) this.lift[a + i] = (h * (1 - Math.cos((i / len) * 2 * Math.PI))) / 2; return this; }
  /** A flat block with a sudden steep drop after it, like a street crossing. */
  crest(flatLen, dropLen, dropGrade, o = {}) {
    this._push(flatLen, 0, { ...o, grade: 1.5 }); const b = this.k.length, n = 9; for (let i = 0; i < n; i++) { const t = (i + 1) / n; this.lift[b - n + i] = 0.55 * t * t * (1.6 - 0.6 * t); }
    this.flags[b - 1] |= F_LIP; this._push(dropLen, 0, { ...o, grade: dropGrade }); for (let i = 0; i < Math.min(30, dropLen); i++) this.flags[b + i] |= F_AIR; return this;
  }
  build() { return new Road(this); }
}

function box(a, w) { // running mean, ends held
  const n = a.length, r = new Float64Array(n), h = Math.floor(w / 2); let s = 0; const g = (i) => a[clamp(i, 0, n - 1)];
  for (let i = -h; i <= h; i++) s += g(i); for (let i = 0; i < n; i++) { r[i] = s / (2 * h + 1); s += g(i + h + 1) - g(i - h); } return r;
}
const soft = (a, w) => box(box(a, w), w);

export const newFrame = () => ({ s: 0, i: 0, P: [0, 0, 0], T: [0, 0, -1], R: [1, 0, 0], U: [0, 1, 0], k: 0, kv: 0, hw: 5, curl: 0, flat: 4, shL: 1, shR: 1 });
export const newSpot = () => ({ p: [0, 0, 0], N: [0, 1, 0], B: [1, 0, 0], phi: 0, x: 0 });

/** The finished road, sampled every metre. s: distance from the top, d: metres right of the middle (measured along the surface). */
export class Road {
  constructor(b) {
    const n = (this.n = b.k.length); this.length = n - 1;
    this.k = soft(b.k, 7); this.hw = soft(b.hw, 17); this.bank = soft(b.bank, 13); this.curl = soft(b.curl, 21); this.flat = soft(b.flat, 21); this.shL = soft(b.shL, 11); this.shR = soft(b.shR, 11);
    const grade = soft(b.grade, 9);
    this.surf = Uint8Array.from(b.surf); this.eL = Uint8Array.from(b.eL); this.eR = Uint8Array.from(b.eR); this.flags = Uint8Array.from(b.flags); this.zone = Uint8Array.from(b.zone); this.lift = Float64Array.from(b.lift);
    const P = (this.P = new Float64Array(n * 3)), T = (this.T = new Float64Array(n * 3)), R = (this.R = new Float64Array(n * 3)), U = (this.U = new Float64Array(n * 3)); this.kv = new Float64Array(n);
    let th = 0, x = 0, y = 0, z = 0; const head = (this.head = new Float64Array(n));
    for (let i = 0; i < n; i++) {
      P[i * 3] = x; P[i * 3 + 1] = y + b.lift[i]; P[i * 3 + 2] = z; head[i] = th; const g = Math.atan(grade[i]), a = th + this.k[i] / 2;
      x += Math.sin(a) * Math.cos(g); y -= Math.sin(g); z -= Math.cos(a) * Math.cos(g); th += this.k[i];
    }
    for (let i = 0; i < n; i++) {
      let a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1); if (this.flags[i] & F_LIP) c = i; if (i && this.flags[i - 1] & F_LIP) a = i; // never look across a lip
      let tx = P[c * 3] - P[a * 3], ty = P[c * 3 + 1] - P[a * 3 + 1], tz = P[c * 3 + 2] - P[a * 3 + 2], l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
      const h = Math.hypot(tx, tz), rx = -tz / h, rz = tx / h, cb = Math.cos(this.bank[i]), sb = Math.sin(this.bank[i]); // level right, then lean into the bend
      let ux = -rz * ty, uy = rz * tx - rx * tz, uz = rx * ty; // right x forward
      const o = i * 3; T[o] = tx; T[o + 1] = ty; T[o + 2] = tz;
      R[o] = rx * cb - ux * sb; R[o + 1] = -uy * sb; R[o + 2] = rz * cb - uz * sb; U[o] = ux * cb + rx * sb; U[o + 1] = uy * cb; U[o + 2] = uz * cb + rz * sb;
    }
    const pitch = (i) => Math.asin(clamp(T[i * 3 + 1], -1, 1)); const kv = new Float64Array(n); for (let i = 1; i < n - 1; i++) if (!((this.flags[i - 1] | this.flags[i] | this.flags[i + 1]) & F_LIP)) kv[i] = (pitch(i + 1) - pitch(i - 1)) / 2; this.kv = box(kv, 5);
    this.corners = this._corners(); this.drop = P[1] - P[n * 3 - 2]; this._f = newFrame(); this._q = newSpot();
  }
  _corners() {
    const r = [], { k, n } = this; let i = 0;
    while (i < n) {
      if (Math.abs(k[i]) < 0.009) { i++; continue; }
      const dir = Math.sign(k[i]), a = i; let ang = 0, peak = 0; while (i < n && k[i] * dir > 0.006) { ang += Math.abs(k[i]); peak = Math.max(peak, Math.abs(k[i])); i++; }
      if (ang > 32 * DEG) r.push({ a, b: i, dir, angle: ang, radius: 1 / peak, apex: Math.round(a + (i - a) * 0.55) }); i++;
    }
    return r;
  }
  at(s, f = this._f) {
    const n = this.n, q = clamp(s, 0, n - 1.001), i = Math.floor(q), t = q - i; f.s = s; f.i = t > 0.5 ? i + 1 : i;
    const j = this.flags[i] & F_LIP ? i : i + 1, over = s - q, L = (a) => a[i] + (a[j] - a[i]) * t;
    for (let c = 0; c < 3; c++) { const o = i * 3 + c, m = j * 3 + c; f.T[c] = lerp(this.T[o], this.T[m], t); f.R[c] = lerp(this.R[o], this.R[m], t); f.U[c] = lerp(this.U[o], this.U[m], t); f.P[c] = i === j ? this.P[o] + this.T[o] * t : lerp(this.P[o], this.P[m], t); }
    if (over) for (let c = 0; c < 3; c++) f.P[c] += f.T[c] * over;
    f.k = over ? 0 : L(this.k); f.kv = over ? 0 : L(this.kv); f.hw = L(this.hw); f.curl = L(this.curl); f.flat = L(this.flat); f.shL = L(this.shL); f.shR = L(this.shR); return f;
  }
  /** Point on the surface: d metres across from a frame. phi: how far the surface has curled up there. */
  spot(f, d, out = this._q) {
    const a = Math.abs(d), sg = d < 0 ? -1 : 1; let x = a, y = 0, phi = 0;
    if (f.curl > 1e-4 && a > f.flat) { phi = Math.min(2.6, f.curl * (a - f.flat)); x = f.flat + Math.sin(phi) / f.curl; y = (1 - Math.cos(phi)) / f.curl; }
    const c = Math.cos(phi), s = Math.sin(phi) * sg; x *= sg; out.phi = phi * sg; out.x = x;
    for (let i = 0; i < 3; i++) { out.p[i] = f.P[i] + f.R[i] * x + f.U[i] * y; out.B[i] = f.R[i] * c + f.U[i] * s; out.N[i] = f.U[i] * c - f.R[i] * s; }
    return out;
  }
  /** World point -> [s, d, height over the surface], searching near a known s. */
  find(p, s, out = [0, 0, 0]) {
    const f = this._g ??= newFrame(); let x = 0, y = 0;
    for (let i = 0; i < 4; i++) { this.at(s, f); const a = p[0] - f.P[0], b = p[1] - f.P[1], c = p[2] - f.P[2], t = a * f.T[0] + b * f.T[1] + c * f.T[2]; x = a * f.R[0] + b * f.R[1] + c * f.R[2]; y = a * f.U[0] + b * f.U[1] + c * f.U[2]; const m = clamp(1 - f.k * x, 0.3, 3); if (Math.abs(t) < 0.005) break; s += clamp(t / m, -6, 6); }
    const sg = x < 0 ? -1 : 1, a = Math.abs(x); let d = x, h = y;
    if (f.curl > 1e-4 && a > f.flat) { const r = 1 / f.curl, ph = Math.atan2(a - f.flat, r - y); d = sg * (f.flat + (ph < 0 ? ph + 2 * Math.PI : ph) * r); h = r - Math.hypot(a - f.flat, r - y); }
    out[0] = s; out[1] = d; out[2] = h; return out;
  }
  has(s, flag) { return !!(this.flags[clamp(Math.round(s), 0, this.n - 1)] & flag); }
  surfAt(s, d) { const i = clamp(Math.round(s), 0, this.n - 1); return Math.abs(d) > this.hw[i] + 0.15 && !this.curl[i] ? SURF[this.verge ?? 'grass'] : SURF[SURFS[this.surf[i]]]; }
  edgeAt(s, side) { return EDGE[EDGES[(side < 0 ? this.eL : this.eR)[clamp(Math.round(s), 0, this.n - 1)]]]; }
  /** Room to the barrier on one side. */
  room(f, side) { return f.hw + (side < 0 ? f.shL : f.shR); }
}

/** Shortest distance on the map between parts of the road that are not neighbours, and where. */
export function closest(road, skip = 60) {
  let best = [1e9, 0, 0], { P, n } = road;
  for (let i = 0; i < n; i += 4) for (let j = i + skip; j < n; j += 4) { const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 2] - P[j * 3 + 2]); if (d < best[0]) best = [d, i, j, Math.abs(P[i * 3 + 1] - P[j * 3 + 1])]; }
  return best;
}
/** Least room for the ground between parts of the road that are not neighbours: the gap between their edges on the map. A bridge may pass over. */
export function tightest(road, skip = 44) {
  let best = [1e9, 0, 0, 0, 0]; const { P, n, flags } = road, half = (i) => road.hw[i] + Math.max(road.shL[i], road.shR[i]);
  for (let i = 0; i < n; i += 4) for (let j = i + skip; j < n; j += 4) { const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 2] - P[j * 3 + 2]); if (d > 90) continue; const dy = P[i * 3 + 1] - P[j * 3 + 1]; if (flags[i] & F_BRIDGE && dy > 4.4) continue; const v = d - half(i) - half(j); if (v < best[0]) best = [v, i, j, d, dy]; }
  return best;
}
export { smooth };
