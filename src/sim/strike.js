import { clamp, wrapPi } from './rng.js';
import { fallOff } from './body.js';

/** Seconds: from the start of a strike to the blow, until the leg is back, until the next one. A rival lifts the leg well before, so that you can get away. */
export const BLOW = 0.12, WARN = 0.42, BACK = 0.34, REST = 0.85;
const REACH = 1.45, CLOSE = 0.55, SORE = 2.4, MERCY = 6, DAZE = 0.5;
export const newStrike = () => ({ hitT: 9, hitAt: BLOW, hitKind: 'kick', hitSide: 1, hitDone: true, hitOn: null, restT: 0, slowT: 0, struckT: 9, struckSide: 1, struckBy: null, besideT: 0 });

/** Free space between two karts side by side, or a big number when a leg cannot reach across. */
export function between(a, b) {
  if (a === b || b.fall || a.fall || Math.abs(a.h - b.h) > 0.8) return 99; const ds = b.s - a.s, long = (a.toy.long + b.toy.long) / 4 + 0.75; if (ds < -long || ds > long + 0.5) return 99; return Math.max(0, Math.abs(b.d - a.d) - (a.toy.wide + b.toy.wide) / 2);
}
/** The rival a strike would hit right now. */
export function target(k, karts) { let best = null, gap = REACH; for (const o of karts) { const g = between(k, o); if (g < gap && !(o.done && o.V < 3)) { gap = g; best = o; } } return best; }

/** Kick or punch towards the nearest rival; into the air when there is none. Gives false while the last one is not over. */
export function strike(k, karts, { warn = false } = {}) {
  if (k.restT > 0 || k.stun > 0 || k.bail > 0 || k.fall || k.stunting) return false; const o = target(k, karts), side = o ? Math.sign(o.d - k.d) || 1 : Math.sign(k.steerV) || 1;
  Object.assign(k, { hitT: 0, hitAt: warn ? WARN : BLOW, hitKind: o && between(k, o) < CLOSE ? 'punch' : 'kick', hitSide: side, hitDone: false, hitOn: o, restT: (warn ? WARN : BLOW) + (o ? REST : BACK) }); return true;
}
/** One tick for one kart. Tells `run` about blows that land. */
export function moveStrike(k, run, dt) {
  k.restT = Math.max(0, k.restT - dt); k.slowT = Math.max(0, k.slowT - dt); k.hitT += dt; k.struckT += dt; if (k.hitDone || k.hitT < k.hitAt) return; k.hitDone = true;
  const o = k.hitOn && between(k, k.hitOn) < REACH + 0.25 && Math.sign(k.hitOn.d - k.d || k.hitSide) === k.hitSide ? k.hitOn : null; if (!o) { run.say('miss', { by: k.slot }); return; }
  const me = o === run.me, f = clamp(Math.sqrt(k.toy.weight / o.toy.weight), 0.72, 1.25) * (k.hitKind === 'punch' ? 0.9 : 1), side = k.hitSide;
  o.struckT = 0; o.struckSide = side; o.struckBy = k; o.slowT = me ? 0 : SORE; const fell = fallOff(o); o.V *= 1 - (me ? 0.11 : 0.26) * f; if (!o.air) o.chi = wrapPi(o.chi + side * (me ? 0.05 : 0.19) * f); o.wob = Math.max(o.wob, me ? 0.25 : 0.5); if (!me) o.charge = 0; k.chi -= side * 0.02;
  run.say('strike', { by: k.slot, on: o.slot, kind: k.hitKind, side, fell });
}
/** A rival that was struck cannot steer for a moment: next to a wall that is enough. */
export const daze = (k, inp) => { if (k.struckT < DAZE) { inp.steer = k.struckSide * 0.7; inp.dx = 0; inp.lean = 0; } };
/** Rivals with a temper kick back once you have ridden beside them for a moment: rarely, never twice in a row, and never on the first stages or when they are set to easy. */
export function temper(k, run, dt) {
  const { me } = run, near = between(k, me) < REACH - 0.2 && !me.done && !me.stun && !me.air; k.besideT = near ? k.besideT + dt : Math.max(0, k.besideT - dt * 2); if (!(k.anger > 0) || k.besideT < 1.5 - k.anger || run.time < (run.peace ?? 0) || run.time < 8 || k.V < 12) return;
  if (strike(k, [k, me], { warn: true })) { k.restT = 9 - 4 * k.anger; k.besideT = 0; run.peace = run.time + MERCY; run.say('threat', { by: k.slot, side: k.hitSide }); }
}
