import { clamp, wrapPi } from './rng.js';
import { crash } from './body.js';

const TAU = Math.PI * 2, G = 14, STEP = 1 / 60;    // gravity as in kart.js
export const TOP = 12.5, GAIN = 80;               // how fast a flip turns (rad/s) and how quickly it gets there (rad/s2): one takes 0.66 s, each further one 0.5 s
export const CLEAN = 0.65, ROUGH = 1.3;            // how far from upright a landing still counts, and from where on the rider falls
const WITHIN = 0.32, EARLY = 0.22, LATE = 0.36;   // seconds from one end of the stick to the other; how long before the take-off a flick still counts; with less air than this nothing begins

/**
 * Flips, with the left thumb: up and quickly down is a backflip, down and quickly up a front flip. Again in the air: one more turn.
 * They add to whatever the right thumb does, so a circle at the same time makes a flip with a 360.
 */
export const newFlip = () => ({ flip: 0, flipW: 0, flipTo: 0, flipTop: TOP, flipsB: 0, flipsF: 0, ball: 0, upAgo: 9, downAgo: 9, flick: 0, flickAgo: 9, flickAir: false });

/** Seconds until the kart comes down again. */
export function airLeft(k) {
  const { road } = k, p = k.p.slice(), v = k.v.slice(), at = [0, 0, 0]; let s = k.s; for (let t = STEP; t < 4; t += STEP) { v[1] -= G * STEP; for (let i = 0; i < 3; i++) p[i] += v[i] * STEP; road.find(p, s, at); s = Math.max(s, at[0]); if (at[2] <= 0 && t > 0.12) return t; } return 4;
}
/** Seconds for `a` radians at `top` speed, coming from speed `w` and stopping at the end. */
export const flipTime = (a, top = TOP, w = 0) => a / top + top / (2 * GAIN) + (top - Math.min(top, w)) ** 2 / (2 * top * GAIN);

/** One tick: reads the gesture and turns. `live`: 0 while the rider cannot act. */
export function moveFlip(k, inp, dt, live) {
  const lean = clamp(inp.lean, -1, 1) * live; k.upAgo = lean > 0.4 ? 0 : k.upAgo + dt; k.downAgo = lean < -0.35 ? 0 : k.downAgo + dt; k.flickAgo += dt;
  const dir = lean < -0.35 && k.upAgo < WITHIN ? 1 : lean > 0.4 && k.downAgo < WITHIN ? -1 : 0; if (dir) { k.flick = dir; k.flickAgo = 0; k.flickAir = k.air; if (dir > 0) k.upAgo = 9; else k.downAgo = 9; }
  if (k.flick && k.flickAgo > EARLY) k.flick = 0; if (k.flick && k.air && !k.fall) { _start(k, k.flick, !k.flickAir); k.flick = 0; }
  const rem = k.flipTo - k.flip; k.ball += ((k.air && Math.abs(rem) > 1.1 ? 1 : 0) - k.ball) * (1 - Math.exp(-dt * 13));
  if (!k.air) { k.flip -= k.flip * Math.min(1, dt * 13); return; } if (!rem && !k.flipW) return;
  const want = Math.sign(rem) * Math.min(k.flipTop, Math.sqrt(2 * GAIN * Math.abs(rem))); k.flipW += clamp(want - k.flipW, -GAIN * 1.2 * dt, GAIN * 1.2 * dt); k.flip += k.flipW * dt; if (Math.abs(k.flipTo - k.flip) < 0.04 && Math.abs(k.flipW) < 3) { k.flip = k.flipTo; k.flipW = 0; }
  const way = Math.sign(k.flipTo || k.flip); if (Math.abs(k.flip) >= TAU - 1e-9) { k.flip -= way * TAU; k.flipTo -= way * TAU; k[way > 0 ? 'flipsB' : 'flipsF']++; }
}
/** `sure`: begun on the ground, where the same stroke is a push: only if there is time for all of it. */
function _start(k, dir, sure) {
  const going = Math.abs(k.flipTo - k.flip) > 0.05; if (going && Math.sign(k.flipTo) !== dir) return; // only the thumb on its way back for another one
  const left = airLeft(k), a = Math.abs(k.flipTo + dir * TAU - k.flip), w = Math.abs(k.flipW), most = TOP * (1 + 0.6 * (k.assist ?? 0.25)); if (left < LATE || (sure && flipTime(a, most, w) > left + 0.03)) return;
  k.flipTo += dir * TAU; k.flipTop = flipTime(a, TOP, w) < left ? TOP : most; k.emit('flipping', { dir, more: going });
}
/** Wheels on the road again: upright enough? `turn`: how far the kart swung round in the air. */
export function landFlip(k, turn) {
  const f = k.flip, off = Math.abs(wrapPi(f)); if (Math.abs(f) > Math.PI) k[f > 0 ? 'flipsB' : 'flipsF']++; const { flipsB: back, flipsF: front } = k; Object.assign(k, { flip: wrapPi(f), flipTo: 0, flipW: 0, flipsB: 0, flipsF: 0, flick: 0 });
  if (off >= ROUGH) return crash(k); if (off > CLEAN) { k.wob = 0.45; k.V *= 0.93; } if (back + front === 0) return; const half = Math.round(turn / Math.PI); k.emit('flip', { back, front, deg: Math.abs(turn - half * Math.PI) < 0.7 ? half * 180 : 0, rough: off > CLEAN, stunt: k.stunting });
}
