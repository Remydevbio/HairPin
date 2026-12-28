import { clamp, wrapPi } from './rng.js';

/** Tricks: words on screen, points, share of the flow bar, step of the multiplier. */
export const TRICKS = {
  link: ['Switchback', 150, 0.07, 0.5], clip: ['Apex', 220, 0.09, 0.5], tail: ['Tail to the wall', 280, 0.1, 0.5], perfect: ['Perfect bend', 350, 0.12, 0.5], long: ['Long slide', 300, 0.1, 0.5], back: ['Backwards', 200, 0.1, 0.5], shave: ['Wall brush', 160, 0.07, 0.25], close: ['Close call', 180, 0.08, 0.5],
  air: ['Air', 160, 0.07, 0.25], flip: ['Backflip', 480, 0.2, 1], airspin: ['Air spin', 420, 0.16, 1], slideland: ['Sideways landing', 260, 0.1, 0.5], pass: ['Overtake', 200, 0.08, 0.5], slip: ['Slipstream', 80, 0.05, 0], spin: ['360', 300, 0.13, 0.5], revert: ['180 out', 180, 0.07, 0.5],
  foot: ['Foot out', 140, 0.05, 0.25], hang: ['Hang off', 140, 0.05, 0.25], stunt: ['Stunt', 260, 0.1, 0.5], kick: ['Kick', 240, 0.12, 0.5], punch: ['Punch', 240, 0.12, 0.5], shove: ['Into the wall', 380, 0.14, 0.5],
};
const TIMES = ['', '', 'Double ', 'Triple ', 'Quadruple '], many = (n, name) => { const s = (TIMES[n] ?? `${n} × `) + name; return s[0].toUpperCase() + s.slice(1); };
/** What a flip is called: "Double backflip 360". */
export const flipName = (back, front, deg = 0) => (back && front ? `${many(back, 'backflip')}, ${many(front, 'front flip').toLowerCase()}` : back ? many(back, 'backflip') : many(front, 'front flip')) + (deg ? ` ${deg}` : '');
export const GRACE = 2.4, MAX_MULT = 8;

/** Points of the player. Tricks close together form a chain; a hard knock loses what is not banked yet. */
/** Seconds the tail takes to swing out: not held against a short slide. */
const SWING = 0.35;
export class Score {
  constructor(run, kart) { this.run = run; this.k = kart; this.total = 0; this.chain = 0; this.mult = 1; this.timer = 0; this.flow = 0.34; this.bestChain = 0; this.stats = { spin: 0, airspin: 0, flip: 0, clip: 0, link: 0, perfect: 0, hits: 0, slide: 0, back: 0, air: 0, knock: 0, mult: 1, top: 0, flows: 0, falls: 0, exit3: 0, turns: 0, shave: 0, stunt: 0, stuntT: 0, push: 0, strike: 0, beat: 0 }; this.same = 0; this.poseT = [0, 0]; this.slide = 0; this.backT = 0; this.shaveT = 0; this.shaveCool = 0; this.spinTurns = 0; }
  count(k, n = 1) { this.stats[k] = (this.stats[k] ?? 0) + n; }
  add(id, factor = 1, label) {
    const [name, pts, flow, step] = TRICKS[id]; const p = pts * factor * (this.k.toy.style ?? 1); this.chain += p; this.mult = Math.min(MAX_MULT, this.mult + step); this.stats.mult = Math.max(this.stats.mult, this.mult); this.timer = GRACE; this.flow = Math.min(1, this.flow + flow * Math.min(2, factor));
    if (id === 'clip' || id === 'tail') this.count('clip'); else if (id === 'link' || id === 'perfect' || id === 'shave') this.count(id); this.run.say('trick', { id, name: label ?? name, points: Math.round(p) });
  }
  /** A knock costs the open chain: half of it when it was light, all of it when it was not. */
  drop(hard = 9) { const keep = hard < 6.5 ? 0.5 : 0, all = this.chain * this.mult; if (all > 60) this.run.say('lost', { points: Math.round(all * (1 - keep)) }); this.total += all * keep; this.chain = 0; this.mult = 1; this.timer = 0; this.same = 0; }
  /** Puts the open chain into the pocket. Boosting does it early and keeps half of the multiplier. */
  bank(keep = 0) { const p = this.chain * this.mult; if (p > 0) { this.total += p; this.bestChain = Math.max(this.bestChain, p); this.run.say('bank', { points: Math.round(p), mult: this.mult }); } this.chain = 0; this.mult = 1 + (this.mult - 1) * keep; this.same = 0; }
  /** A stunt pays by its length; the same one again in one chain pays less each time. */
  sit(t, clean = true) { if (!clean || t < 0.7) return; this.count('stunt'); this.add('stunt', Math.min(2.6, 0.45 + t * 0.6) / (1 + 0.35 * this.same++), this.k.toy.stunt?.name); }
  /** A kick or punch that landed. The same rival again and again pays less. */
  struck({ on, kind, fell }) { const n = (this.victims ??= new Map()).get(on) ?? 0; this.victims.set(on, n + 1); this.count('strike'); this.stats.beat = this.victims.size; this.add(kind, (fell ? 1.6 : 1) / (1 + n * 0.5)); }
  /** A flip pays on landing: more for a second one, more with a turn, less when it came down crooked. */
  flip({ back, front, deg, rough }) { const n = back + front; this.count('flip', n); this.add('flip', (1 + (n - 1) * 1.2) * (1 + deg / 600) * (front ? 1.1 : 1) * (rough ? 0.4 : 1), flipName(back, front, deg)); }
  close() { this.bank(); }
  step(dt, events) {
    const k = this.k, { stats } = this; stats.top = Math.max(stats.top, k.speed);
    for (const e of events) {
      if (e.type === 'link') this.add('link'); else if (e.type === 'spin') { this.count('spin'); if (e.air) this.count('airspin'); stats.turns = Math.max(stats.turns, e.turns); this.add(e.air ? 'airspin' : 'spin', 1 + (e.turns - 1) * 0.75, `${e.air ? 'Air ' : ''}${e.turns * 360}`); }
      else if (e.type === 'exit') { if (e.tier === 3) this.count('exit3'); if (e.t > 0.9 && e.good / (e.t - SWING) > 0.66) this.add('perfect'); else if (e.t > 3) this.add('long'); this.run.say('exit', e); }
      else if (e.type === 'land') { if (e.t > 0.5) { this.count('air', e.t); this.add('air', Math.min(2.5, e.t / 0.8)); } if (e.t > 0.4 && e.slide > 0.35 && e.slide < 1.5) this.add('slideland'); this.run.say('land', e); }
      else if (e.type === 'flip') { this.flip(e); this.run.say('flip', e); } else if (e.type === 'saved') { this.flow = Math.min(1, this.flow + e.flow); this.run.say('saved', e); } else if (e.type === 'sit') this.sit(e.t, e.clean); else if (e.type === 'push') { this.count('push'); this.run.say('push', e); }
      else if (e.type === 'hit') { stats.hits++; this.slide = 0; this.drop(e.bail ? 9 : e.hard); this.run.say('hit', e); } else if (e.type === 'fall') { stats.falls++; stats.hits++; this.drop(); this.run.say('fall'); } else this.run.say(e.type, e);
    }
    events.length = 0; const b = Math.abs(wrapPi(k.beta));
    if (k.drifting && !k.air) { const pts = k.V * (0.6 + 2.6 * Math.sin(Math.min(b, 1.4))) * (0.35 + 0.65 * k.match) * dt * 3 * (k.toy.style ?? 1) * (1 + 0.2 * Math.max(k.foot, k.hang)); this.chain += pts; this.timer = Math.max(this.timer, GRACE * 0.7); this.slide += k.V * dt; stats.slide = Math.max(stats.slide, this.slide); this.flow = Math.min(1, this.flow + 0.022 * k.match * dt); this.loose = 0; } else if ((this.loose = (this.loose ?? 0) + dt) > 0.5) this.slide = 0;
    // the body: a foot or a shoulder out counts once per slide, a stunt for as long as it is held
    [k.foot, k.hang].forEach((v, i) => { if (!k.drifting) this.poseT[i] = 0; else if (v > 0.55 && k.V > 10 && this.poseT[i] >= 0 && (this.poseT[i] += dt) > 0.6) { this.poseT[i] = -1; this.add(i ? 'hang' : 'foot'); } });
    if (k.stunting && k.stunt > 0.6) { this.chain += k.V * (2 + 2 * Math.min(k.stuntT, 2)) * dt * (k.toy.style ?? 1); this.timer = Math.max(this.timer, GRACE * 0.7); this.flow = Math.min(1, this.flow + 0.11 * dt); stats.stuntT += dt; }
    if (k.back && !k.air) { this.backT += dt; stats.back += dt; this.chain += k.V * 4 * dt; this.timer = Math.max(this.timer, 1); if (this.backT > 0.5 && !this.backed) { this.backed = true; this.add('back'); } } else if (this.backed && b < 0.6) { this.backed = false; this.backT = 0; this.add('revert'); } else if (!k.back && b < 0.6) this.backT = 0;
    // tail a hand's breadth from the wall, without touching
    this.shaveCool -= dt; if (k.drifting && !k.air && !k.gapSoft && k.gap < 0.45 && k.gap > 0.01 && Math.sign(k.beta) !== k.gapSide && k.V > 12) { this.shaveT += dt; if (this.shaveT > 0.22 && this.shaveCool < 0) { this.shaveCool = 1.6; this.shaveT = 0; this.add('shave'); } } else this.shaveT = Math.max(0, this.shaveT - dt);
    if (this.timer > 0 && (this.timer -= dt) <= 0) this.bank();
  }
}
export { clamp };
