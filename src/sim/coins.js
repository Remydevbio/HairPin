import { rng, hash, clamp, lerp } from './rng.js';
import { newFrame, newSpot, F_AIR, F_LIP, F_CALM } from './road.js';
import { PACE } from '../data/pace.js';
import { lift } from './ramps.js';

const FALL = 14, STEP = 2.7;                    // gravity as in kart.js; metres between two coins of a row
export const BIG = 5, HIGH = 0.62;              // what a big coin counts; how high coins hover

/** Speed of an ordinary player at `s`, from the times stored for the rivals. */
export function usualSpeed(stage, road, s) { const P = PACE[stage.id]; if (!P) return 20; const n = P.line.length - 1, x = clamp((s - 8) / (road.n - 86), 0, 1) * 1000; let i = 0; while (i < n - 1 && P.line[i + 1] < x) i++; const j = Math.min(n, i + 2), h = Math.max(0, i - 1); return clamp((((P.line[j] - P.line[h]) / 1000) * (road.n - 86)) / (((j - h) / n) * P.time), 12, 38); }

/** Where somebody flies who leaves the road at `s` (or a ramp `high` metres above it) with speed V, and `up` m/s more than the slope gives: [s, d, height, time], every tenth of a second. */
export function flight(road, s, d, V, up = 0, high = 0) {
  const f = newFrame(), q = newSpot(), at = [0, 0, 0], out = []; road.at(s, f); road.spot(f, d, q); const p = q.p.map((x, i) => x + q.N[i] * high), v = f.T.map((t, i) => t * V + q.N[i] * up); let from = s + 0.5;
  for (let t = 0.05; t < 4; t += 0.05) { v[1] -= FALL * 0.05; for (let i = 0; i < 3; i++) p[i] += v[i] * 0.05; road.find(p, from, at); from = Math.max(from, at[0]); if (at[2] <= 0) break; if (Math.round(t * 20) % 2 === 0) out.push([from, at[1], at[2], t]); } return out;
}

/**
 * Coins of a stage, always in the same places: rows inside and outside of bends, waves on straights, arcs behind jumps, and a few big ones where it takes some nerve.
 * { id, s, d, h (height over the road), v (what it counts), got }
 */
export function makeCoins(road, stage, things = []) {
  if (stage.school) return []; const r = rng(hash(stage.id + 'coins')), last = road.n - 92, groups = [], near = (a, b, m = 12) => a < 48 || b > last || groups.some((g) => a < g.b + m && b > g.a - m), ground = (s) => !road.has(s, F_AIR | F_LIP | F_CALM), at = (s) => road.hw[clamp(Math.round(s), 0, road.n - 1)];
  const rim = (s, gap) => { const i = clamp(Math.round(s), 0, road.n - 1); return road.curl[i] > 0.02 ? Math.min(road.hw[i] - gap, road.flat[i] + 1 / road.curl[i] * 0.75) : road.hw[i] - gap; }, add = (list, hard = 0) => { list = list.filter(([s, , h]) => h || ground(s)); if (list.length < 3) return false; const a = Math.min(...list.map((c) => c[0])), b = Math.max(...list.map((c) => c[0])); if (near(a, b)) return false; groups.push({ a, b, list, hard }); return true; };
  // jumps first: an arc along the flight of an ordinary player, the big one at its top
  for (let i = 1; i < road.n; i++) if (road.has(i, F_LIP) && !road.has(i - 1, F_LIP)) { const way = flight(road, i, 0, usualSpeed(stage, road, i)), n = way.length; if (n < 5) continue; const pick = (n > 8 ? [0.18, 0.38, 0.58, 0.78] : [0.25, 0.5, 0.75]).map((u) => way[Math.round(u * (n - 1))]), top = way.reduce((a, b) => (b[2] > a[2] ? b : a)); add(pick.map(([s, d, h]) => [s, d, h + HIGH, Math.abs(s - top[0]) < 2.5 && n > 8 ? BIG : 1]), 9); }
  for (const q of road.ramps ?? []) { const V = usualSpeed(stage, road, q.s), way = flight(road, q.s + q.len, q.d, V * 0.95, lift(V, q), q.h), n = way.length, top = way.reduce((a, b) => (b[2] > a[2] ? b : a)); if (n > 4) add([0.22, 0.42, 0.62, 0.82].map((u) => way[Math.round(u * (n - 1))]).map(([s, d, h]) => [s, d, h + HIGH, Math.abs(s - top[0]) < 2 ? BIG : 1]), 9); }
  for (const c of road.corners) {
    if (c.angle < 0.5) continue; const row = (from, n, side) => Array.from({ length: n }, (_, i) => { const s = from + i * STEP, u = i / (n - 1); return [s, side(s, u), 0, 1]; }), x = r(), tight = c.angle > 1.7;
    if (road.curl[c.apex] > 0.02) { // in a pipe the bend carries you up the outer wall: along that way, the last one higher up
      const V = usualSpeed(stage, road, c.apex), l = row(c.apex - STEP * 2, 5, (s, u) => { const i = clamp(Math.round(s), 0, road.n - 1); return -c.dir * Math.min(rim(s, 1.1), road.flat[i] * 0.8 + (Math.atan((V * V * Math.abs(road.k[c.apex])) / FALL) / road.curl[i]) * lerp(0.6, 1, u)); }); if (c.angle > 0.9) l[4][3] = BIG; add(l, 2);
    } else if (x < 0.4) { const l = row(c.apex - STEP * 2, 5, (s) => c.dir * rim(s, 1.15)); if (tight) { l[4][3] = BIG; l[4][1] = c.dir * rim(l[4][0], 0.8); } add(l, tight ? 3 : 1); } // along the inside
    else if (x < 0.72) { const l = row(c.b - 5, 4, (s) => -c.dir * rim(s, 1.1)); if (tight || c.radius < 22) { l[3][3] = BIG; l[3][1] = -c.dir * rim(l[3][0], 0.85); } add(l, 2); } // out to the wall
    else add(row(c.a - 4, 5, (s, u) => c.dir * lerp(-0.62, 0.72, u) * at(s)), 1); // from the outside in
  }
  // what is still empty: rows close to the edge and waves
  for (let s = 52; s < last; s += 9) { const n = r() < 0.5 ? 5 : 6, side = r() < 0.5 ? -1 : 1, wave = r() < 0.45, l = Array.from({ length: n }, (_, i) => { const q = s + i * STEP; return [q, wave ? side * Math.sin((i / (n - 1)) * Math.PI * 2 - Math.PI / 2) * at(q) * 0.55 : side * rim(q, 1.2), 0, 1]; }); if (!near(s, s + n * STEP, 22)) add(l, 0); }
  // thin out to about one coin every 30 metres, jumps always stay
  const most = clamp(Math.round(road.length / 30), 26, 60); let sum = groups.reduce((a, g) => a + g.list.length, 0); while (sum > most) { const soft = groups.filter((g) => g.hard < 9), least = Math.min(...soft.map((g) => g.hard)), of = soft.filter((g) => g.hard <= least + 1); if (!of.length) break; const g = of[Math.floor(r() * of.length)]; sum -= g.list.length; groups.splice(groups.indexOf(g), 1); }
  const out = groups.flatMap((g) => g.list).sort((a, b) => a[0] - b[0]).map(([s, d, h, v], id) => ({ id, s, d, h: h || HIGH, v, got: 0 }));
  // nobody has to drive into a parked car for a coin
  for (const c of out) for (const t of things) if (t.solid && c.h < t.h + 0.6 && Math.abs(c.s - t.s) < (t.long ?? t.r) + 1.4 && Math.abs(c.d - t.d) < t.r + 1.1) c.d = clamp(t.d + t.way * (t.r + 1.35), -at(c.s) + 0.8, at(c.s) - 0.8);
  return out;
}
/** Does the kart touch the coin? A little generous, as in every good arcade. */
export function touches(k, c) {
  const n = Math.abs(Math.sin(k.beta)), { wide, long } = k.toy; return Math.abs(k.s - c.s) < lerp(long, wide, n) / 2 + 0.35 && Math.abs(k.d - c.d) < lerp(wide, long, n) / 2 + 0.4 && k.h < c.h + 0.5 && k.h + 1.5 > c.h - 0.35;
}
