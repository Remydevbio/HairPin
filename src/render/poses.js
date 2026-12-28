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

/** One stunt per vehicle, as a function of time so that nothing stands still. */
const STUNTS = {
  trike: (t) => ({ hips: [0, 0.66, -0.66], hip: [1.52, 0, 0], chest: [1.3, 0, 0], head: [0.3, 0, 0], ...both({ foot: [0.12, 0.72, -1.45], toe: BACK, knee: [0.15, -1, 0.1], palm: [0.1, 0, 1], elbow: [0.8, -0.4, 0] }), footL: [0.13, 0.72 + sin(t * 11) * 0.035, -1.45], footR: [-0.13, 0.72 - sin(t * 11) * 0.035, -1.45] }),
  kart: (t) => ({ hips: [0.02, 0.8 + sin(t * 5) * 0.02, -0.08], hip: [0.1, 1.15, sin(t * 3.1) * 0.05], chest: [0.28, 1.0, sin(t * 3.1) * 0.12], head: [0.05, 0.12, 0], handR: [-0.22, 1.2 + sin(t * 3.1) * 0.08, 0.5], handL: [0.2, 1.34 - sin(t * 3.1) * 0.08, -0.62], palmR: [0, 0.1, 1], palmL: [0.2, 0.2, -1], elbowR: [-0.5, -0.8, 0], elbowL: [0.4, -0.9, -0.2], footR: [-0.02, 0.22, 0.12], footL: [0, 0.23, -0.34], toeL: 0.02, toeR: 0.02, twistL: 1.25, twistR: 0.95, kneeL: [0.9, 0.5, -0.3], kneeR: [0.8, 0.5, 0.4] }),
  soapbox: (t) => ({ hips: [0, 0.2, 0.16], hip: [-1.42, 0, 0], chest: [-1.5, 0, 0], head: [-1.1, 0, 0], ...both({ hand: [0.07, 0.27, 0.02], palm: [0, 0, 1], elbow: [0.15, -1, -0.2], knee: [0.2, 0.2, 1] }), footL: [0.1, 1.0, 0.1 + sin(t * 6) * 0.12], footR: [-0.1, 1.0, 0.1 - sin(t * 6) * 0.12], toeL: 1.75 + sin(t * 9) * 0.3, toeR: 1.75 - sin(t * 9) * 0.3 }),
  cart: (t) => ({ hips: [0.03, 0.94, -0.84], hip: [0.5, 0, 0], chest: [0.62, 0, 0], head: [0, 0, 0], ...both({ hand: [0.2, 0.98, -0.55], palm: [0, -0.3, 1], elbow: [0.9, -0.3, -0.2] }), footL: [0.08, 0.25, -0.54], toeL: 0.1, kneeL: [0.25, 0.3, 1], footR: [-0.14, 0.66 + sin(t * 4) * 0.07, -1.5], toeR: BACK + 0.5, kneeR: [-0.1, -1, 0.5] }),
  chair: (t) => ({ hips: [0, 0.82, -0.12], hip: [1.5, 0, sin(t * 2.6) * 0.1], chest: [1.28, 0, sin(t * 2.6) * 0.16], head: [0.1, 0, 0], handL: [0.34, 0.98 + sin(t * 2.6) * 0.1, 0.72], handR: [-0.34, 0.98 - sin(t * 2.6) * 0.1, 0.72], ...both({ palm: [0.3, 0.12, 1], elbow: [0.7, -0.6, 0], toe: BACK, knee: [0.15, -1, 0.1] }), footL: [0.17, 0.92 - sin(t * 2.6) * 0.06, -0.9], footR: [-0.17, 0.92 + sin(t * 2.6) * 0.06, -0.9] }),
  tub: (t) => ({ hips: [0, 0.38, -0.2], hip: [-0.5, 0, 0], chest: [-0.28 + sin(t * 13) * 0.03, 0.1, 0.1], head: [0.02, 0.1, 0], handR: [-0.2 + sin(t * 13) * 0.03, 1.02 + sin(t * 13) * 0.1, -0.44], palmR: [0.25, -0.55, -0.8], elbowR: [-0.7, 0.9, 0.3], handL: [0.44, 0.66, -0.12], palmL: [0.3, -0.2, 1], footL: [0.1, 0.78, 0.5], footR: [-0.09, 0.8, 0.52], toeL: 1.15 + sin(t * 5) * 0.2, toeR: 1.15 - sin(t * 5) * 0.2, kneeL: [0.3, 1, 0], kneeR: [-0.3, 1, 0] }),
  luge: () => ({ hips: [0, 0.27, -0.1], hip: [-1.3, 0, 0], chest: [-1.42, 0, 0], head: [-0.75, 0, 0], handL: [-0.13, 0.5, -0.5], handR: [0.13, 0.46, -0.48], palmL: [-0.8, 0.1, -0.7], palmR: [0.8, 0.1, -0.7], elbowL: [0.7, -0.5, 0.8], elbowR: [-0.7, -0.5, 0.8], footL: [-0.02, 0.36, 0.74], footR: [0.02, 0.28, 0.76], toeL: 1.5, toeR: 1.5 }),
  sofa: (t) => ({ hips: [-0.14, 1.04, -0.36], hip: [0, 3.14, 1.45], chest: [0, 3.14, 0.92], head: [0.05, 3.0 + sin(t * 1.7) * 0.2, 0.25], handR: [0.5, 1.38, -0.4], palmR: [0.05, 1, 0], elbowR: [0.6, -1, 0], handL: [-0.22, 1.22, -0.5], palmL: [-1, -0.25, -0.2], elbowL: [0.2, 0.6, -1], footR: [-0.92, 1.0, -0.36], footL: [-0.66, 1.0 + Math.max(0, sin(t * 2.6)) * 0.02, -0.5], toeL: -0.5, toeR: -0.2, twistL: -2.2, twistR: -1.9, kneeR: [0, 0.2, -1], kneeL: [0.1, 1, -0.6] }),
  donut: (t) => ({ hips: [0, 0.46, -0.24], hip: [1.45, 0, sin(t * 5) * 0.06], chest: [1.2, 0, 0], head: [0.15, 0, 0], ...both({ toe: BACK, knee: [0.15, -1, 0.1], palm: [0.5, 0.1, -1], elbow: [0.7, 0.7, 0.2] }), handL: [0.56, 0.52 + sin(t * 9) * 0.09, -0.24], handR: [-0.56, 0.52 + sin(t * 9) * 0.09, -0.24], footL: [0.15, 0.56 + sin(t * 10) * 0.05, -1.02], footR: [-0.15, 0.56 - sin(t * 10) * 0.05, -1.02] }),
  skate: (t) => { const s = sin(t * 3.4) * 0.09; return { hips: [0.05 + s * 0.3, 1.36, -0.36], hip: [0.08, 0, s * 0.6], chest: [0.12, 0, s], head: [0, 0, 0], handL: [0.68, 1.86 - s * 1.2, -0.3], handR: [-0.62, 1.86 + s * 1.2, -0.3], palmL: [1, 0.15, 0.1], palmR: [-1, 0.15, 0.1], elbowL: [0.2, -1, -0.2], elbowR: [-0.2, -1, -0.2], footL: [0.05, 0.58, -0.4], toeL: 0, kneeL: [0.1, 0, 1], footR: [-0.02, 1.02, -0.42], toeR: -0.9, kneeR: [-0.7, 0.3, 1] }; },
};
/** How much higher the camera goes, so that the road stays in sight. */
export const TALL = { kart: 0.45, skate: 0.95, cart: 0.35, sofa: 0.35, soapbox: 0.1, trike: 0.25, chair: 0.2, donut: 0.1, tub: 0.1, luge: 0.05 };

/** Seat at the edge and foot on the road, for a bend to the left; mirrored for the other side. */
const OUT = {
  trike: [[0.05, 0.3, -0.17], [0.52, 0.09, 0.36]], kart: [[0.08, 0.26, -0.13], [0.66, 0.09, 0.26]], soapbox: [[0.24, 0.5, -0.2], [0.68, 0.09, 0.22]], cart: [[0.27, 0.93, -0.1], [0.52, 0.12, 0.12]], chair: [[0.06, 0.6, -0.04], [0.48, 0.09, 0.42]],
  tub: [[0.28, 0.66, -0.16], [0.68, 0.09, 0.24]], luge: [[0.05, 0.24, -0.1], [0.42, 0.09, 0.62]], sofa: [[0.52, 0.58, 0.06], [0.98, 0.09, 0.42]], donut: [[0.1, 0.28, -0.1], [0.62, 0.09, 0.58]], skate: [[0.27, 0.86, -0.3], [0.46, 0.12, -0.06]],
};
/** Where the boot (or, hanging off, the hand of the low ones) touches the road: [to the inside, ahead]. */
export const touchDown = (id, hand) => (hand ? (LOW.has(id) ? [Math.abs(OUT[id][1][0]) + 0.16, OUT[id][0][2] + 0.3] : null) : [OUT[id][1][0], OUT[id][1][2]]);
const LOW = new Set(['trike', 'kart', 'luge', 'donut']);
/** Where legs have to clear a high edge. */
const RIM = { cart: 0.26, tub: 0.2, soapbox: 0.12 };
/** Adds what the rider does on the ground to the seated pose. `k` is the kart, `s` keeps a little memory between pictures. */
export function moveRider(p, id, how, k, s, t, wide, long) {
  const [seat, out] = OUT[id], d = -(k.inside ?? 1), I = d > 0 ? 'L' : 'R', O = d > 0 ? 'R' : 'L', foot = k.foot ?? 0, hang = k.hang ?? 0, dig = k.dig ?? 0, V = k.speed, chat = smooth(5, 20, V) * 0.012;
  // leaning back against the brake or at the end of a push
  const back = Math.max(0, -(k.rock ?? 0)) * (1 - foot); if (back > 0.01) { p.chest[0] -= 0.34 * back; p.hip[0] -= 0.16 * back; p.hips[2] -= 0.05 * back; }
  if (foot > 0.01) blend(p, { hips: [seat[0] * d, seat[1], seat[2] - dig * 0.05], ['foot' + I]: [out[0] * d, out[1] + sin(t * 61) * chat, out[2] + dig * 0.12], ['toe' + I]: dig * 0.75, ['knee' + I]: [d * 0.55, 1, 0.1], chest: [p.chest[0] - dig * 0.2, p.chest[1], p.chest[2] - d * 0.16] }, smooth(0, 0.75, foot));
  if (hang > 0.01) blend(p, { hips: [(seat[0] + 0.12) * d, seat[1] - 0.01, seat[2] + 0.02], hip: [p.hip[0], p.hip[1] + d * 0.15, -d * 0.35], chest: [Math.max(p.chest[0], id === 'luge' ? -1.1 : 0.32), d * 0.2, -d * 0.98], head: [0.1, p.head[1], -d * 0.35], ['hand' + I]: [d * (Math.abs(out[0]) + 0.16), 0.08 + sin(t * 57) * chat, seat[2] + 0.3], ['palm' + I]: [d * 0.35, -0.5, 0.6], ['elbow' + I]: [d, 0.5, -0.5], ['knee' + I]: [d * 0.9, 0.7, 0] }, smooth(0, 0.8, hang));
  // spinning: curled up or legs out
  const curl = k.curl ?? 0; if (curl > 0.02) blend(p, { chest: [p.hip[0] + 0.62, p.chest[1], p.chest[2]], head: [0.5, 0, 0], footL: [0.09, p.hips[1] + 0.1, p.hips[2] + 0.36], footR: [-0.09, p.hips[1] + 0.1, p.hips[2] + 0.36] }, smooth(0, 0.7, curl)); else if (curl < -0.02) blend(p, { hips: [0, p.hips[1] + (RIM[id] ?? 0), p.hips[2]], footL: [0.56, p.hips[1] + 0.12 + (RIM[id] ?? 0) * 1.4, p.hips[2] + 0.5], footR: [-0.56, p.hips[1] + 0.12 + (RIM[id] ?? 0) * 1.4, p.hips[2] + 0.5], chest: [p.hip[0] - 0.3, 0, 0] }, smooth(0, 0.7, -curl));
  _push(p, how, k, wide);
  const w = smooth(0, 1, k.stunt ?? 0); if (w > 0) blend(p, STUNTS[id](t), w);
  _strike(p, k, wide, seat); _stagger(p, k);
  const b = k.bail ?? 0; if (b > 0) { // dragged behind, holding on, then up again
    const z = -long / 2, r = smooth(0, 0.5, b) * smooth(1.5, 1.32, b), j = sin(t * 23) * 0.03; blend(p, { hips: [sin(t * 9) * 0.1, 0.17 + Math.abs(j), z - 0.86], hip: [1.5, 0, sin(t * 7) * 0.3], chest: [1.3, 0, sin(t * 7) * 0.2], head: [0.1, 0, 0], ...both({ hand: [0.15, 0.34, z + 0.02], palm: [0, 0.2, 1], toe: BACK, knee: [0.4, -1, 0] }), footL: [0.24, 0.14 + Math.max(0, j) * 3, z - 1.62], footR: [-0.2, 0.14 - Math.min(0, j) * 3, z - 1.6] }, r);
  }
}
/** Kick or punch to one side: wind up, out, back on the seat. */
function _strike(p, k, wide, seat) {
  const u = k.hitT ?? 9, at = k.hitAt ?? 0.12; if (u > at + HOME) return; const d = -k.hitSide * (Math.cos(k.beta ?? 0) < 0 ? -1 : 1), I = d > 0 ? 'L' : 'R', O = d > 0 ? 'R' : 'L', w = smooth(0, at * 0.6, u) * (1 - smooth(at + 0.12, at + HOME, u)), out = smooth(at * 0.62, at, u) * (1 - 0.5 * smooth(at + 0.1, at + HOME, u)), h = p.hips, hx = Math.abs(h[0]) + wide * 0.18, y = h[1], z = h[2];
  if (k.hitKind === 'punch') blend(p, { chest: [p.chest[0] + 0.12, d * (0.95 * out - 0.35), -d * 0.32 * out], hip: [p.hip[0], d * 0.3 * out, p.hip[2]], ['hand' + I]: [d * (0.3 + 0.72 * out), y + 0.5 + 0.1 * out, z + 0.12 + 0.16 * out], ['palm' + I]: [d, 0.05, 0.25], ['elbow' + I]: [d * 0.3, -0.7, -0.8], head: [0.05, d * 0.9, 0] }, w);
  else blend(p, { hips: [d * hx * 0.55, y + 0.05, z], hip: [p.hip[0] - 0.12, d * 0.45, d * 0.24], chest: [p.chest[0] - 0.14, d * 0.35, d * 0.42 * (0.4 + 0.6 * out)], ['foot' + I]: [d * (0.34 + (wide * 0.32 + 0.62) * out), Math.max(0.3, y * 0.9) + 0.22 * (1 - out) + 0.12, z + 0.3 + 0.08 * out], ['toe' + I]: 1.1, ['twist' + I]: d * 1.1, ['knee' + I]: [d * 0.35, 1, 0.25], head: [0.05, d * 0.85, 0] }, w);
}
/** Knocked sideways, then back up. */
function _stagger(p, k) { const u = k.struckT ?? 9; if (u > 0.9) return; const d = -k.struckSide * (Math.cos(k.beta ?? 0) < 0 ? -1 : 1), w = smooth(0, 0.07, u) * (1 - smooth(0.25, 0.9, u)), I = d > 0 ? 'L' : 'R'; p.chest[2] -= d * 0.75 * w; p.hip[2] -= d * 0.3 * w; p.hips[0] += d * 0.07 * w; p.head[2] -= d * 0.45 * w; blend(p, { ['hand' + (I === 'L' ? 'R' : 'L')]: [-d * 0.5, p.hips[1] + 0.75, p.hips[2] + 0.2] }, w * 0.8); }
/** Hands or feet that push the road away. */
function _push(p, how, k, wide) {
  const u = k.rowT ?? 9; if (how === 'rock' || u > 1.25 || k.air) return; const w = smooth(1.25, 0.95, u) * (1 - (k.foot ?? 0)) * (1 - (k.hang ?? 0)), stroke = smooth(0, 0.3, u), again = smooth(0.32, 0.72, u), z = 1 - stroke + again, up = sin(Math.PI * clamp((u - 0.3) / 0.45, 0, 1)) * 0.16, y = 0.09 + up, h = p.hips;
  if (how === 'row') blend(p, { handL: [wide / 2 + 0.16, 0.07 + up, h[2] - 0.38 + z * 0.62], handR: [-wide / 2 - 0.16, 0.07 + up, h[2] - 0.38 + z * 0.62], palmL: [0.1, -0.7, 0.5], palmR: [-0.1, -0.7, 0.5] }, w);
  else if (how === 'kick') { const x = Math.min(0.24, wide / 2), zz = Math.max(h[2] + 0.2, 0.22) + z * 0.42; blend(p, { footL: [x, y, zz], footR: [-x, y, zz], toeL: 0.1, toeR: 0.1 }, w); }
  else blend(p, { hips: [-0.2, h[1] + 0.12, h[2]], footR: [-wide / 2 - 0.08, y + 0.02, h[2] - 0.45 + z * 0.72], toeR: -0.2 }, w);
}
