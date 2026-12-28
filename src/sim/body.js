import { clamp, smooth, wrapPi } from './rng.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
export const BEAT = [0.5, 0.85, 1.5];             // seconds between two pushes: too soon for any gain, full gain, out of rhythm again
export const BAIL = 1.5;                          // seconds the rider is dragged along after falling off

/**
 * What the rider does. The right thumb moves the vehicle, the left thumb moves the rider:
 *   in a slide     down: a foot on the road (tighter, a little slower), all the way down digs the heel in (brakes); up: hang off (faster out, wider);
 *   in a 360       up: curl up (spins faster); down: legs out (spins slower);
 *   on a straight  up, then a quick pull back: a push; down and held: brake.
 * And the right thumb straight up on a straight: the stunt of the vehicle, for as long as it is held.
 */
export const newBody = () => ({ foot: 0, dig: 0, hang: 0, inside: 1, whirl: 0, curl: 0, rock: 0, fwd: 0, since: 9, rowT: 9, rowV: 0, beat: 0, grace: 0, upT: 0, stunting: false, stunt: 0, stuntT: 0, bail: 0 });

/** Moves the body for one tick and says how much of the left thumb is brake and how much is tuck. */
export function moveBody(k, inp, dt, live) {
  const lean = clamp(inp.lean, -1, 1) * live, b = wrapPi(k.beta), ab = Math.abs(b), near = Math.round(k.beta / TAU) * TAU, ease = 1 - Math.exp(-dt * 12), on = !k.air && !k.fall;
  k.bail = Math.max(0, k.bail - dt); k.grace = Math.max(0, k.grace - dt); k.rowT += dt; k.rock += (lean - k.rock) * (1 - Math.exp(-dt * 16));
  // turning all the way round, or on the way to it
  const round = Math.abs(k.w) > 4.5 && (ab > 100 * DEG || Math.abs(k.want - near) > 100 * DEG); k.whirl += ((round ? 1 : 0) - k.whirl) * (1 - Math.exp(-dt * 14)); k.curl += (lean * k.whirl - k.curl) * ease;
  // a slide: the inside foot, or the whole body to the inside
  const slide = on ? smooth(8 * DEG, 15 * DEG, ab) * (1 - smooth(95 * DEG, 125 * DEG, ab)) * smooth(5, 10, k.V) * (1 - k.whirl) : 0; if (slide > 0.3) k.inside = Math.sign(b);
  k.foot += (Math.max(0, -lean) * slide - k.foot) * ease; k.hang += (Math.max(0, lean) * slide - k.hang) * ease; k.dig += (smooth(0.7, 1, -lean) * slide - k.dig) * ease;
  _stunt(k, inp, dt, ab, on, live);
  _push(k, lean, slide, on, dt);
  return { tuck: Math.max(0, lean), brake: k.grace > 0 ? 0 : Math.max(0, -lean) * (1 - 0.92 * slide) * (1 - k.whirl) };
}

function _stunt(k, inp, dt, ab, on, live) {
  const up = live && inp.dy > 0.55 && Math.abs(inp.dx) < inp.dy * 0.75; k.upT = up ? k.upT + dt : 0;
  if (!k.stunting) { if (k.upT > 0.14 && on && k.bail === 0 && k.V > 9 && ab < 11 * DEG && Math.abs(k.w) < 2.5 && !k.off) { k.stunting = true; k.stuntT = 0; k.emit('stunt'); } }
  else { k.stuntT += dt; if (!up) sit(k, true); else if (k.off || ab > 30 * DEG) sit(k, false); }
  k.stunt = clamp(k.stunt + clamp((k.stunting ? 1 : 0) - k.stunt, -dt * 4.2, dt * 3.4), 0, 1);
}
/** Back on the seat. `clean`: because the player let go, not because something shook the rider. */
export function sit(k, clean) { if (!k.stunting) return; k.stunting = false; k.emit('sit', { t: k.stuntT, clean }); }
/** Hit something in the middle of a stunt: off the seat, holding on with both hands. */
export function fallOff(k) { if (!(k.stunting || k.stunt > 0.35)) return false; k.stunting = false; k.stunt = 0; k.bail = BAIL; k.V *= 0.78; k.emit('bail'); return true; }
/** Came down on the side or on the head. */
export function crash(k) { k.stunting = false; k.stunt = 0; k.bail = BAIL; k.V *= 0.6; k.charge = 0; k.emit('bail'); k.emit('hit', { hard: 9.4, side: 0, bail: true }); }

/** Forward long enough, then back fast. In rhythm every push is a little stronger; hurried ones give nothing. */
function _push(k, lean, slide, on, dt) {
  if (lean > 0.4) { k.fwd += dt; k.since = 0; } else { k.since += dt; if (k.since > 0.26) k.fwd = 0; }
  if (k.rowV > 0) { const a = Math.min(k.rowV, dt * 4.5); k.rowV -= a; if (on) k.V += a; }
  if (k.rowT > BEAT[2]) k.beat = 0;
  if (!(lean < -0.35 && k.fwd > 0.14)) return; k.fwd = 0; const wait = k.rowT; k.rowT = 0;
  if (!on || slide > 0.3 || k.whirl > 0.3 || k.stunt > 0.1 || k.off || wait < BEAT[0]) { k.beat = 0; return; }
  k.beat = wait > 0.62 && wait < BEAT[2] ? Math.min(3, k.beat + 1) : 0; k.grace = 0.3;
  k.rowV = (0.66 + 0.12 * k.beat) * smooth(BEAT[0], BEAT[1], wait) * (k.toy.push ?? 1) * Math.max(0.25, 1 - k.V / 45); k.emit('push', { beat: k.beat, V: k.rowV });
}
