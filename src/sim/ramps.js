import { flight, usualSpeed } from './coins.js';
import { F_AIR, F_LIP, F_CALM, F_TUNNEL } from './road.js';

/** Two sizes of wooden ramp, a curve from flat to 18 degrees. len, h (at the end), w (half the width): metres; up: the most it throws you upwards, m/s; run, land: how much calm road it needs before and behind. */
export const BIG = { len: 4.2, h: 0.7, w: 1.15, up: 8.2, run: 22, land: 60 }, SMALL = { len: 3.3, h: 0.55, w: 1.1, up: 5.7, run: 12, land: 36 };
/** How fast upwards somebody with speed V leaves it. */
export const lift = (V, r) => Math.min(r.up, V * Math.sin(Math.atan((2 * r.h) / r.len)));

/** Up to three ramps for a road without a real jump, at the side of its calm stretches, always in the same places. Nobody has to use them. */
export function makeRamps(road, stage) {
  if (stage.ramps) return stage.ramps(); if (stage.low) return []; // under a low ceiling
  const { n } = road, U = (i) => usualSpeed(stage, road, i), out = [];
  for (let i = 1; i < n; i++) if (road.has(i, F_LIP) && !road.has(i - 1, F_LIP) && flight(road, i, 0, U(i)).length > 7) return [];
  for (const size of [BIG, SMALL]) {
    const spots = [], { run, land, len, w, h } = size, most = size === BIG ? 0.017 : 0.024; for (let s = 90; s < n - 175; s += 3) {
      let bad = false, bend = 0; for (let i = s - run; i < s + land && !bad; i++) { const far = i > s + land * 0.66, k = Math.abs(road.k[i]); bad = road.has(i, F_AIR | F_LIP | F_CALM | F_TUNNEL) || road.curl[i] > 0.02 || k > most * (far ? 1.8 : 1) || road.hw[i] < 3; bend = Math.max(bend, k * (far ? 0.5 : 1)); } if (bad) continue; const V0 = U(s);
      // whoever takes it, a little slower or faster than usual, comes down on the road
      for (const side of [-1, 1]) { const d = side * (road.hw[s] - w - 0.45); if ([0.6, 0.8, 1, 1.2, 1.35].every((q) => { const V = V0 * q, way = flight(road, s + len, d, V * 0.95, lift(V, size), h), end = way.at(-1); return end && way.length > 3 && Math.abs(end[1]) < road.hw[Math.min(n - 1, Math.round(end[0]))] - 0.75 && Math.abs(road.k[Math.min(n - 1, Math.round(end[0]) + 8)]) < 0.045; })) spots.push({ s, d, v: bend * 40 - Math.min(1, (V0 - 14) / 10) }); }
    }
    for (const q of spots.sort((a, b) => a.v - b.v || a.s - b.s)) if (out.length < 3 && out.every((r) => Math.abs(r.s - q.s) > 210)) out.push({ s: q.s, d: q.d, ...size });
  } return out.sort((a, b) => a.s - b.s);
}
