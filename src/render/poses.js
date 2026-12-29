/**
 * Where the rider's body goes. A pose is a set of targets in the vehicle's space (x to the rider's left, y up, z ahead, metres):
 *   hips; hip, chest, head: turns [forward, left, right side down] in radians; handL/R with the way the hand points; footL/R (ankles),
 *   toeL/R: slope of the sole, twistL/R: foot turned to the left; kneeL/R, elbowL/R: which way they bend.
 *   gripL/R: 1 a fist round a bar (the hand target is the middle of the bar), 0 open (the target is the middle of the palm);
 *   faceL/R: where the palm looks (all zero: as the arm has it); freeL/R: 1 lets the foot hang from the shin instead of using toe and twist,
 *   with the toes pointed by pointL/R; ballL/R: toes bent up.
 */
import { clamp, smooth } from '../sim/rng.js';
import { BACK as HOME } from '../sim/strike.js';
export const newPose = () => ({ hips: [0, 0, 0], hip: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], palmL: [0, 0, 1], palmR: [0, 0, 1], footL: [0, 0, 0], footR: [0, 0, 0], toeL: 0, toeR: 0, twistL: 0, twistR: 0, faceL: [0, 0, 0], faceR: [0, 0, 0], gripL: 1, gripR: 1, freeL: 0, freeR: 0, pointL: 0.3, pointR: 0.3, ballL: 0, ballR: 0, kneeL: [0.32, 1, 0.12], kneeR: [-0.32, 1, 0.12], elbowL: [0.75, -0.62, -0.35], elbowR: [-0.75, -0.62, -0.35] });
/** Moves pose `p` a share `w` of the way to the targets in `t`. */
export function blend(p, t, w) { if (w <= 0) return; for (const k in t) { const a = t[k]; if (typeof a === 'number') p[k] += (a - p[k]) * w; else for (let i = 0; i < 3; i++) p[k][i] += (a[i] - p[k][i]) * w; } }
/** The same on both sides: give the left one. */
const both = (o) => { const r = {}; for (const [k, v] of Object.entries(o)) { r[k + 'L'] = v; r[k + 'R'] = typeof v === 'number' ? v : [-v[0], v[1], v[2]]; } return r; };
const BACK = -2.75, sin = Math.sin;

/** Height of the ankle above the ground for a boot whose sole has slope `a`: heel or toes touch. */
const sole = (a) => 0.086 * Math.cos(a) + Math.max(0.075 * sin(a), -0.17 * sin(a));
/** An open hand, held flat with the palm down, on both sides. */
const FLAT = both({ grip: 0.08, face: [0, -1, 0] });
/** Feet that hang from the shins with pointed toes. */
const POINT = both({ free: 1, point: 1 });

/** One stunt per vehicle, as a function of time (and of the kart) so that nothing stands still. */
const STUNTS = {
  trike: (t) => ({ hips: [0, 0.67, -0.64], hip: [1.5, 0, 0], chest: [1.26, 0, 0], head: [0.25, 0, 0], ...POINT, ...both({ knee: [0.15, -1, 0.1], elbow: [0.9, -0.25, -0.1] }), footL: [0.13, 0.76 + sin(t * 11) * 0.045, -1.42], footR: [-0.13, 0.76 - sin(t * 11) * 0.045, -1.42] }),
  kart: (t) => { const s = sin(t * 3.1); return { hips: [0.02, 0.86 + sin(t * 5) * 0.02, -0.17], hip: [0.18, 1.05, s * 0.05], chest: [0.34, 0.85, s * 0.1], head: [0.05, 0.12, 0], handR: [-0.3, 1.2 + s * 0.09, 0.4], handL: [0.3, 1.34 - s * 0.09, -0.7], palmR: [-0.25, 0.12, 1], palmL: [0.3, 0.15, -1], ...FLAT, elbowR: [-0.7, -0.7, 0], elbowL: [0.6, -0.8, -0.2], footR: [-0.02, 0.245, 0.02], footL: [-0.05, 0.675, -0.4], toeL: 0, toeR: 0, twistL: 1.25, twistR: 0.95, kneeL: [1, 0.4, 0], kneeR: [0.9, 0.5, 0.25] }; },
  soapbox: (t) => ({ hips: [0, 0.29, 0.14], hip: [-1.2, 0, 0], chest: [-0.7, 0, 0], head: [-0.35, 0, 0], ...both({ hand: [0.21, 0.47, 0.02], palm: [-1, -0.2, 0.3], elbow: [0.6, 0.1, -0.8], knee: [0.2, 0.2, 1], free: 1 }), footL: [0.11, 1.06, 0.1 + sin(t * 6) * 0.14], footR: [-0.11, 1.06, 0.1 - sin(t * 6) * 0.14], pointL: 0.4 + sin(t * 9) * 0.5, pointR: 0.4 - sin(t * 9) * 0.5 }),
  cart: (t) => ({ hips: [0.03, 0.95, -0.88], hip: [0.5, 0, 0], chest: [0.62, 0, 0], head: [-0.05, 0, 0], ...both({ hand: [0.2, 0.937, -0.557], palm: [0, -0.3, 1], face: [0, -1, -0.3], elbow: [0.9, -0.3, -0.2] }), footL: [0.08, 0.265, -0.5], toeL: 0.05, kneeL: [0.25, 0.3, 1], footR: [-0.14, 0.66 + sin(t * 4) * 0.07, -1.5], freeR: 1, pointR: 1, kneeR: [-0.1, -1, 0.5] }),
  chair: (t) => { const s = sin(t * 2.6); return { hips: [0.05, 0.8, -0.12], hip: [1.5, 0, s * 0.1], chest: [1.28, 0, s * 0.16], head: [0.1, 0, 0], handL: [0.3, 1.0 + s * 0.09, 0.86], handR: [-0.3, 1.0 - s * 0.09, 0.86], ...FLAT, ...POINT, ...both({ palm: [0.12, 0.1, 1], elbow: [0.9, -0.3, 0], knee: [0.15, -1, 0.1] }), footL: [0.15, 0.96 - s * 0.06, -0.86], footR: [-0.15, 0.96 + s * 0.06, -0.86] }; },
  tub: (t) => ({ hips: [0, 0.38, -0.2], hip: [-0.5, 0, 0], chest: [-0.28 + sin(t * 13) * 0.03, 0.1, 0.1], head: [0.1, 0.1, 0], handR: [-0.17 + sin(t * 13) * 0.03, 1.04 + sin(t * 13) * 0.1, -0.5], palmR: [0.35, -0.75, -0.55], gripR: 0.7, faceR: [0, 0, 0], elbowR: [-0.7, 0.9, 0.3], handL: [0.41, 0.63, -0.02], palmL: [0.8, -0.3, 0.55], footL: [0.12, 0.8, 0.46], footR: [-0.11, 0.82, 0.48], freeL: 1, freeR: 1, pointL: 0.35 + sin(t * 5) * 0.35, pointR: 0.35 - sin(t * 5) * 0.35, kneeL: [0.3, 1, 0], kneeR: [-0.3, 1, 0] }),
  // standing sideways on the deck, left foot ahead: carves from side to side, and every few seconds ducks low as if under a breaking wave
  luge: (t, k) => {
    const c = sin(t * 2.1), st = clamp((k.steerV ?? 0) * 1.4, -1, 1), u = t % 5.2, low = smooth(1.5, 2.1, u) * smooth(3.7, 3.1, u), lean = c * 0.05 + st * 0.1;
    return { hips: [0.07 + lean * 0.8, 0.79 + Math.abs(c) * 0.02 - low * 0.17, -0.03 - low * 0.04], hip: [0.3 + low * 0.25, -1.0, -lean * 1.2], chest: [0.4 + low * 0.35, -0.58 + c * 0.1, -lean * 2.4], head: [0.1 + low * 0.1, -0.12, -lean], ...FLAT,
      handL: [0.52 + lean, 1.2 - c * 0.08 - low * 0.34, 0.44], handR: [-0.62 + lean, 1.34 + c * 0.1 - low * 0.1, -0.34], palmL: [0.75, 0.02 - low * 0.2, 0.65], palmR: [-0.9, 0.15, -0.4], elbowL: [0.3, -0.9, -0.2], elbowR: [-0.2, -0.9, -0.3],
      footL: [0.03, 0.228, 0.3], footR: [0.03, 0.27, -0.36], toeL: 0, toeR: 0, twistL: -1.05, twistR: -1.4, kneeL: [-0.9, 0.6, 0.45], kneeR: [-0.95, 0.5, 0.1] };
  },
  sofa: (t) => ({ hips: [-0.14, 1.02, -0.36], hip: [0, 3.14, 1.45], chest: [0, 3.14, 0.92], head: [0.05, 3.0 + sin(t * 1.7) * 0.2, 0.25], handR: [0.47, 1.36, -0.4], palmR: [0.05, 1, 0], gripR: 0.3, faceR: [-1, 0.2, 0], elbowR: [0.6, -1, 0], handL: [-0.2, 1.21, -0.48], palmL: [-1, -0.25, -0.2], gripL: 0.15, faceL: [0, -1, 0], elbowL: [0.2, 0.6, -1], footR: [-0.92, 0.96, -0.36], footL: [-0.64, 0.97 + Math.max(0, sin(t * 2.6)) * 0.02, -0.5], toeL: -0.4, toeR: -0.2, twistL: -2.2, twistR: -1.9, kneeR: [0, 0.2, -1], kneeL: [0.1, 1, -0.6] }),
  // on the hands, holding the two handles; the legs open and close and catch every wobble
  donut: (t, k) => {
    const st = clamp((k.steerV ?? 0) * 1.4, -1, 1), a = sin(t * 2.3) * 0.05 + sin(t * 3.7) * 0.025 + st * 0.12, b = sin(t * 1.7) * 0.05, split = 0.2 + 0.5 * smooth(-0.5, 0.8, sin(t * 1.25 - 0.9)), wide = 0.08 + 0.34 * smooth(0.2, 0.9, sin(t * 1.25 + 1.9)), up = 1.42 + sin(t * 4.6) * 0.012, x = a * 0.5, z = 0.03 + b * 0.5, leg = (side, f) => { const l = 0.74 - (side < 0 ? 0.13 * (split - 0.2) : 0); return [x + side * (0.09 + l * Math.sin(wide)) + a * 1.6, up + l * Math.cos(wide) * Math.cos(f), z + l * Math.sin(f) + b]; };
    return { hips: [x, up, z], hip: [Math.PI + 0.1 + b, 0, a * 0.8], chest: [Math.PI - 0.08 + b * 0.5, 0, a * 0.4], head: [Math.PI - 0.62, sin(t * 1.1) * 0.25, 0], ...POINT, footL: leg(1, split), footR: leg(-1, -split * 1.1), kneeL: [0.25, 0, -1], kneeR: [-0.25, 0, -1], elbowL: [0.8, 0.1, -0.6], elbowR: [-0.8, 0.1, -0.6] };
  },
  skate: (t) => { const s = sin(t * 3.4) * 0.09; return { hips: [0.05 + s * 0.3, 1.2, -0.36], hip: [0.08, 0, s * 0.6], chest: [0.12, 0, s], head: [0, 0, 0], handL: [0.66, 1.68 - s * 1.2, -0.28], handR: [-0.6, 1.68 + s * 1.2, -0.28], palmL: [1, 0.15, 0.1], palmR: [-1, 0.15, 0.1], ...FLAT, elbowL: [0.2, -1, -0.2], elbowR: [-0.2, -1, -0.2], footL: [0.05, 0.47, -0.4], toeL: 0, kneeL: [0.1, 0, 1], footR: [0.0, 0.87, -0.36], toeR: -0.9, kneeR: [-0.7, 0.3, 1] }; },
};
/** On the way into a stunt: face down over the tube, before the legs go up. */
const VIA = { donut: { hips: [0, 0.86, -0.2], hip: [1.75, 0, 0], chest: [1.55, 0, 0], head: [1.0, 0, 0], ...POINT, ...both({ foot: [0.13, 1.2, -0.84], knee: [0.15, -1, -0.2], elbow: [0.9, 0.2, -0.5] }) } };
/** How much higher the camera goes, so that the road stays in sight. */
export const TALL = { kart: 0.5, skate: 0.8, cart: 0.35, sofa: 0.35, soapbox: 0.1, trike: 0.25, chair: 0.2, donut: 1.1, tub: 0.1, luge: 0.75 };

/**
 * For a bend to the left, mirrored for the other side.
 * hips, foot: seat at the edge and boot on the road; toe: slope of that boot; lean: further forward; air: the inside arm balances freely; hold: where the outside hand goes.
 * low, roll: hips and tilt while hanging off; keep: what the outside hand hangs on to then; rest, step: the outside and the inside boot; prop, lift: outside hand and height of the hips for a kick.
 */
const SIDE = {
  trike: { hips: [0.05, 0.3, -0.17], foot: [0.52, 0.36], low: [0.09, 0.29, -0.1] },
  kart: { hips: [0.08, 0.27, -0.13], foot: [0.66, 0.26], low: [0.18, 0.27, -0.1] },
  soapbox: { hips: [0.23, 0.55, -0.2], foot: [0.66, 0.2], lean: 0.5, air: true, low: [0.3, 0.53, -0.16], roll: 0.85, keep: [0.2, 0.47, 0.06], prop: [-0.2, 0.47, -0.06], step: [0.1, 0.44, 0.2] },
  cart: { hips: [0.29, 0.97, -0.1], foot: [0.48, 0.02], toe: -0.5, lean: 0.12, air: true, hold: [0.09, 0.866, 0.5], low: [0.33, 0.95, -0.06], roll: 0.8, keep: [0.27, 0.875, 0.06], prop: [-0.27, 0.875, -0.02] },
  chair: { hips: [0.06, 0.64, -0.04], foot: [0.48, 0.42], low: [0.17, 0.69, 0], keep: [0.3, 0.72, 0.15], lift: 0.8, prop: [-0.3, 0.72, 0.02] },
  tub: { hips: [0.37, 0.71, -0.12], foot: [0.68, 0.22], lean: 0.12, air: true, hold: [0.42, 0.63, 0.09], low: [0.4, 0.7, -0.12], roll: 0.82, keep: [0.41, 0.63, 0.04], prop: [-0.2, 0.62, -0.5] },
  luge: { hips: [0.05, 0.25, -0.1], foot: [0.42, 0.62], low: [0.1, 0.25, -0.08], keep: [-0.18, 0.17, -0.1] },
  sofa: { hips: [0.62, 0.71, 0.14], foot: [0.97, 0.48], lean: 0.1, air: true, hold: [0.24, 0.71, 0.42], low: [0.66, 0.76, 0.12], roll: 0.8, keep: [0.6, 0.61, 0.26], prop: [0.24, 0.52, -0.02], rest: [0.27, 0.32, 0.66] },
  donut: { hips: [0.3, 0.45, -0.08], foot: [0.8, 0.4], air: true, both: true, low: [0.26, 0.41, -0.08], keep: [0.42, 0.385, 0.04] },
  skate: { hips: [0.28, 0.85, -0.28], foot: [0.5, 0.04], air: true, hold: [0.12, 1.045, -0.03], low: [0.28, 0.85, -0.22], roll: 0.8, keep: [0.17, 1.045, -0.03], prop: [-0.17, 1.045, -0.03], rest: [0.1, 0.65, 0.32], step: [0.21, 0.6, 0.24] },
};
/** Where the boot (or, hanging off, the hand of the low ones) touches the road: [to the inside, ahead]. */
export const touchDown = (id, hand) => { const { foot, hips } = SIDE[id]; return hand ? (LOW.has(id) ? [foot[0] + 0.16, hips[2] + 0.3] : null) : foot; };
const LOW = new Set(['trike', 'kart', 'luge', 'donut']);
/** Where legs have to clear a high edge. */
const RIM = { cart: 0.34, tub: 0.27, soapbox: 0.24, skate: 0.12 };
/** What the hands keep hold of while the rider is dragged behind (left hand). */
const TOW = { trike: [0.13, 0.25, -0.5], kart: [0.2, 0.26, -0.61], soapbox: [0.07, 0.38, -0.98], cart: [0.26, 0.4, -0.42], chair: [0.17, 0.5, -0.23], tub: [0.29, 0.3, -0.56], luge: [0.1, 0.26, -0.92], sofa: [0.3, 0.24, -0.47], donut: [0.2, 0.28, -0.56], skate: [0.16, 0.26, -0.78] };
/** Feet that push the road away: nearest and furthest point, hips for it. */
const SHOVE = { chair: [0.42, 0.78, 0.06], sofa: [0.6, 0.86, 0.24] };
const mir = (v, d) => [v[0] * d, v[1], v[2]];
/** The inside arm out in the air, for balance. */
const balance = (I, d, h, t) => ({ ['hand' + I]: [h[0] * d + d * 0.66, h[1] + 0.44 + sin(t * 4.3) * 0.05, h[2] + 0.06], ['palm' + I]: [d, 0.05, 0.25], ['face' + I]: [0, -1, 0], ['grip' + I]: 0.1, ['elbow' + I]: [d * 0.2, -1, -0.4] });

/** Adds what the rider does on the ground to the seated pose. `k` is the kart, `s` keeps a little memory between pictures. */
export function moveRider(p, id, how, k, s, t, wide) {
  const S = SIDE[id], d = -(k.inside ?? 1), I = d > 0 ? 'L' : 'R', O = d > 0 ? 'R' : 'L', foot = k.foot ?? 0, hang = k.hang ?? 0, dig = k.dig ?? 0, V = k.speed, chat = smooth(5, 20, V) * 0.012;
  // leaning back against the brake or at the end of a push
  const back = Math.max(0, -(k.rock ?? 0)) * (1 - foot) * (['chair', 'tub', 'sofa', 'soapbox'].includes(id) ? 0.4 : 1); if (back > 0.01) { p.chest[0] -= 0.34 * back; p.hip[0] -= 0.16 * back; p.hips[2] -= 0.05 * back; }
  if (foot > 0.01) {
    const w = smooth(0, 0.75, foot), toe = (S.toe ?? 0) * (1 - dig) + dig * 0.75; blend(p, { hips: [S.hips[0] * d, S.hips[1], S.hips[2] - dig * 0.05], ['foot' + I]: [S.foot[0] * d, sole(toe) + 0.012 + sin(t * 61) * chat, S.foot[1] + dig * 0.12], ['toe' + I]: toe, ['twist' + I]: d * 0.12, ['knee' + I]: [d * 0.55, 1, 0.1], chest: [p.chest[0] + (S.lean ?? 0) - dig * 0.2, p.chest[1], p.chest[2] - d * 0.16] }, w);
    if (S.air) blend(p, balance(I, d, S.hips, t), w); if (S.both) blend(p, balance(O, -d, [-S.hips[0], S.hips[1], S.hips[2]], t), w); if (S.hold) blend(p, { ['hand' + O]: mir(S.hold, d) }, w); if (S.rest) blend(p, { ['foot' + O]: mir(S.rest, d) }, w);
  }
  if (hang > 0.01) {
    const w = smooth(0, 0.8, hang), low = LOW.has(id); blend(p, { hips: mir(S.low, d), hip: [p.hip[0], p.hip[1] + d * 0.15, -d * 0.35], chest: [Math.max(p.chest[0], id === 'luge' ? -1.1 : 0.32), d * 0.2, -d * (S.roll ?? 0.98)], head: [0.1, p.head[1], -d * 0.35], ['hand' + I]: low ? [d * (S.foot[0] + 0.12), 0.035 + sin(t * 57) * chat, S.hips[2] + 0.3] : [d * (S.low[0] + 0.5), 0.12 + sin(t * 3.3) * 0.03, S.low[2] + 0.3], ['palm' + I]: [d * 0.4, low ? -0.12 : -0.7, 0.8], ['face' + I]: low ? [0, -1, 0] : [0, 0, 0], ['grip' + I]: low ? 0 : 0.2, ['elbow' + I]: [d, 0.5, -0.5], ['knee' + I]: [d * (low ? 0.9 : 0.3), 0.8, 0] }, w);
    if (S.keep) blend(p, { ['hand' + O]: mir(S.keep, d) }, w); if (S.step) blend(p, { ['foot' + I]: mir(S.step, d) }, w); if (S.rest) blend(p, { ['foot' + O]: mir(S.rest, d) }, w);
  }
  // spinning: curled up or legs out
  const ball = k.ball ?? 0, curl = (k.curl ?? 0) * (1 - ball) + ball, near = { kart: 0.13, sofa: 0.24 }[id] ?? 0.36; if (curl > 0.02) blend(p, { chest: [p.hip[0] + 0.62, p.chest[1], p.chest[2]], head: [0.5, 0, 0], ...both({ foot: [0.09, p.hips[1] + 0.1, p.hips[2] + near], free: 1, point: 0.5 }) }, smooth(0, 0.7, curl)); else if (curl < -0.02) { const up = RIM[id] ?? 0; blend(p, { hips: [0, p.hips[1] + up, p.hips[2]], ...both({ foot: [0.54, p.hips[1] + 0.14 + up, p.hips[2] + 0.52], free: 0.7, point: 0.4 }), chest: [p.hip[0] - (up ? 0.1 : 0.3), 0, 0] }, smooth(0, 0.7, -curl)); }
  if (ball > 0.01) p.head[0] += ((k.flipTo || k.flip) > 0 ? -0.85 : 0.1) * ball; // looks for the ground
  _push(p, id, how, k, s, wide);
  const w = smooth(0, 1, k.stunt ?? 0); if (w > 0) { const via = VIA[id]; if (via) blend(p, via, smooth(0, 0.5, k.stunt)); blend(p, STUNTS[id](t, k), via ? smooth(0.35, 1, k.stunt) : w); }
  _strike(p, k, S); _stagger(p, k, id === 'tub' || id === 'soapbox' || id === 'cart' ? 0.5 : 1);
  const b = k.bail ?? 0; if (b > 0) { // dragged behind, holding on, then up again
    const r = smooth(0, 0.5, b) * smooth(1.5, 1.32, b), j = sin(t * 23) * 0.03, T = TOW[id], z = T[2] - 0.92; blend(p, { hips: [sin(t * 9) * 0.1, 0.17 + Math.abs(j), z], hip: [1.5, 0, sin(t * 7) * 0.3], chest: [1.3, 0, sin(t * 7) * 0.2], head: [0.1, 0, 0], ...POINT, ...both({ hand: T, palm: [0, 0.1, 1], face: [0, -1, 0], elbow: [1, -0.1, -0.1], knee: [0.4, -1, 0] }), footL: [0.22, 0.17 + Math.max(0, j) * 3, z - 0.76], footR: [-0.2, 0.17 - Math.min(0, j) * 3, z - 0.74] }, r);
  }
}
/** Kick or punch to one side: wind up, out, back on the seat. The leg goes over the edge of the vehicle, not through it. */
function _strike(p, k, S) {
  const u = k.hitT ?? 9, at = k.hitAt ?? 0.12; if (u > at + HOME) return; const d = -k.hitSide * (Math.cos(k.beta ?? 0) < 0 ? -1 : 1), I = d > 0 ? 'L' : 'R', w = smooth(0, at * 0.6, u) * (1 - smooth(at + 0.12, at + HOME, u)), out = smooth(at * 0.62, at, u) * (1 - 0.5 * smooth(at + 0.1, at + HOME, u)), h = p.hips, z = h[2];
  if (k.hitKind === 'punch') blend(p, { chest: [p.chest[0] + 0.12, d * (0.95 * out - 0.35), -d * 0.32 * out], hip: [p.hip[0], d * 0.3 * out, p.hip[2]], ['hand' + I]: [d * (0.3 + 0.62 * out), h[1] + 0.5 + 0.1 * out, z + 0.12 + 0.16 * out], ['palm' + I]: [d, 0.05, 0.25], ['face' + I]: [0, -1, 0], ['grip' + I]: 1, ['elbow' + I]: [d * 0.3, -0.7, -0.8], head: [0.05, d * 0.9, 0] }, w);
  else { const O = d > 0 ? 'R' : 'L', x = d * (S.hips[0] * 0.8 + 0.04), y = S.lift ?? Math.max(h[1] + 0.05, S.hips[1] + 0.03); if (S.air) blend(p, balance(I, d, [S.hips[0] * 0.7, y, z], 0), w); if (S.prop) blend(p, { ['hand' + O]: mir(S.prop, d) }, w); if (S.rest) blend(p, { ['foot' + O]: mir(S.rest, d) }, w); blend(p, { hips: [x, y, z], hip: [p.hip[0] - 0.12, d * 0.45, d * 0.24], chest: [p.chest[0] - 0.14, d * 0.35, d * 0.42 * (0.4 + 0.6 * out)], ['foot' + I]: [x + d * (0.24 + 0.54 * out), y + 0.2 - 0.12 * out, z + 0.34 - 0.04 * out], ['toe' + I]: 1.1, ['twist' + I]: d * 1.1, ['free' + I]: 0, ['knee' + I]: [d * 0.35, 1, 0.25], head: [0.05, d * 0.85, 0] }, w); }
}
/** Knocked sideways, then back up. */
function _stagger(p, k, far) { const u = k.struckT ?? 9; if (u > 0.9) return; const d = -k.struckSide * (Math.cos(k.beta ?? 0) < 0 ? -1 : 1), w = smooth(0, 0.07, u) * (1 - smooth(0.25, 0.9, u)), I = d > 0 ? 'L' : 'R', O = d > 0 ? 'R' : 'L'; p.chest[2] -= d * 0.75 * w * far; p.hip[2] -= d * 0.3 * w * far; p.hips[0] += d * 0.07 * w * far; p.head[2] -= d * 0.45 * w; blend(p, { ['hand' + O]: [-d * 0.5, p.hips[1] + 0.75, p.hips[2] + 0.2], ['palm' + O]: [-d * 0.6, 0.8, 0.2], ['face' + O]: [0, 0, 0], ['grip' + O]: 0.1, ['elbow' + I]: [d, 0.9, -0.5] }, w * 0.8); }
/** Hands or feet that push the road away. */
function _push(p, id, how, k, s, wide) {
  const u = k.rowT ?? 9; if (u < (s.rowT ?? 9)) s.oar = -(s.oar ?? 1); s.rowT = u; if (how === 'rock' || u > 1.25 || k.air) return; const w = smooth(1.25, 0.95, u) * (1 - (k.foot ?? 0)) * (1 - (k.hang ?? 0)), stroke = smooth(0, 0.3, u), again = smooth(0.32, 0.72, u), z = 1 - stroke + again, up = sin(Math.PI * clamp((u - 0.3) / 0.45, 0, 1)) * 0.16, h = p.hips;
  if (id === 'donut') { const d = s.oar, I = d > 0 ? 'L' : 'R'; blend(p, { hips: [d * 0.13, h[1] + 0.05, h[2]], chest: [0.3, d * 0.2, -d * 0.74], head: [0.1, 0, -d * 0.2], ['hand' + I]: [d * 0.66, 0.08 + up, h[2] + 0.04 + z * 0.24], ['palm' + I]: [d * 0.3, -0.5, 0.6], ['face' + I]: [0, -1, -0.5], ['grip' + I]: 0.05, ['elbow' + I]: [d, 0.5, -0.5] }, w); blend(p, balance(d > 0 ? 'R' : 'L', -d, h, 0), w); }
  else if (how === 'row') blend(p, both({ hand: [wide / 2 + 0.13, 0.035 + up, h[2] - 0.62 + z * 0.46], palm: [0.25, -0.35, 0.8], face: [0, -1, -0.2], grip: 0.05, elbow: [1, 0.3, -0.5] }), w);
  else if (how === 'kick') { const [a, b, seat] = SHOVE[id], toe = -0.45 + z * 0.6; blend(p, { hips: [0, h[1], seat], ...both({ foot: [Math.min(0.24, wide / 2), sole(toe) + up, a + z * (b - a)], toe }) }, w); }
  else { const toe = -0.5 + z * 0.6; blend(p, { hips: [-0.26, h[1] + 0.14, h[2] + 0.04], footR: [-wide / 2 - 0.09, sole(toe) + up, h[2] - 0.3 + z * 0.62], toeR: toe }, w); }
}
