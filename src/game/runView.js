import * as THREE from 'three/webgpu';
import { Run, TICK } from '../sim/run.js';
import { buildScene } from '../render/scenery.js';
import { lookOf } from '../data/looks.js';
import { Cam } from '../render/cam.js';
import { dispose, isTouch } from '../render/engine.js';
import { Toy } from '../render/toy.js';
import { Trail, Air, Clips } from '../render/fx.js';
import { Things, gates } from '../render/things.js';
import { Coins } from '../render/coins.js';
import { drawRamps } from '../render/ramps.js';
import { lerp, smooth, wrapPi } from '../sim/rng.js';
import { COUNT } from '../sim/run.js';
import { newFrame, newSpot } from '../sim/road.js';
import { toyOf } from '../data/toys.js';
import { STICKERS } from '../data/shop.js';

const V = () => new THREE.Vector3();
const PIVOT = 0.55, SIDE = new THREE.Vector3(1, 0, 0), OFF = V(), TURN = new THREE.Quaternion();
const NUMBERS = [7, 23, 46, 88, 12, 5, 64, 31];
/** Rivals have a number of their own, and most have a sticker or two. */
function rivalMarks(i, { marks, livery = 0, seed = 1 }) { const pick = (k) => { const n = (i * 7 + livery * 3 + k * 5 + seed) % (STICKERS.length + 9); return STICKERS[n]?.id ?? ''; }; return { number: NUMBERS[i % 8] === marks?.number ? NUMBERS[0] : NUMBERS[i % 8], back: pick(0), side: pick(1), front: pick(2) }; }
/** Shows one run: steps the simulation, smooths it to the screen's pace and draws it. */
export class RunView {
  constructor(engine, opts) { this.engine = engine; this.opts = opts; this.run = new Run(opts); this.cam = new Cam(); this.acc = 0; this.t = 0; this.shake = opts.shake ?? 1; this.cam.mode = opts.view ?? 0; }
  async load(onstep) {
    const { engine, run } = this, look = (this.look = lookOf(run.stage.look)); this.world = await buildScene(engine, run.stage, look, onstep); const { scene } = this.world;
    this.karts = await Promise.all(run.karts.map(async (k, i) => { const toy = await Toy.make(k.toy, i ? 1 + ((this.opts.livery ?? 0) + i) % 9 : this.opts.livery ?? 0, { mud: look.mud, number: i ? NUMBERS[i % 8] : this.opts.marks?.number ?? 7, wear: i ? null : this.opts.wear }), g = toy.root; toy.mark(i ? rivalMarks(i, this.opts) : this.opts.marks); scene.add(g); return { g, toy, p: V(), up: V(), f: V(), a: null, b: null }; }));
    const { sky } = this.world, L = look.fxLight ?? ['r', 'g', 'b'].map((c) => Math.min(1.5, sky.haze[c] * 0.75 + sky.sun.color[c] * sky.sun.intensity * 0.11)); this.trail = new Trail(scene, engine, run, L, look); this.air = new Air(scene, engine, look.air ?? 'motes', L); this.clips = new Clips(scene, run, look.night, look.snowy || look.sky.key === 'finale'); this.things = await Things.make(scene, run, look); this.coins = new Coins(scene, run, look); await gates(scene, run, look); await drawRamps(scene, run, look);
    if (this.opts.ghost) { const t = await Toy.make(toyOf(this.opts.ghost.toy), 8, { mud: look.mud, wear: this.opts.wear }); t.mark(this.opts.marks); t.u.fade.value = 0.34; t.root.traverse((o) => { o.castShadow = false; }); scene.add(t.root); this.ghost = { toy: t, f: newFrame(), q: newSpot(), o: {}, k: { beta: 0, speed: 0, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0 } }; }
    for (const [i, v] of this.karts.entries()) v.a = v.b = this._snap(run.karts[i]); engine.use(scene, this.cam.cam, look.grade); onstep?.(1);
  }
  _snap(k) { return { p: k.p.slice(), N: k.N.slice(), F: k.F.slice(), flip: k.flip, h: k.h }; }
  /** Turns the drawn vehicle over, round a point between seat and wheels. What would dip into the road is lifted out of it. */
  _flip(v, u) { const a = v.a.flip + wrapPi(v.b.flip - v.a.flip) * u; if (Math.abs(a) < 1e-3) return; const c = Math.cos(a), s = Math.abs(Math.sin(a)), low = Math.max(PIVOT * c + 0.62 * s, 0.95 * -c + 0.3 * s) - PIVOT; v.g.quaternion.multiply(TURN.setFromAxisAngle(SIDE, -a)); v.g.position.addScaledVector(v.up, PIVOT + Math.max(0, low - lerp(v.a.h, v.b.h, u))).sub(OFF.set(0, PIVOT, 0).applyQuaternion(v.g.quaternion)); }
  frame(dt, input) {
    const { run, engine } = this; dt = Math.min(dt, 0.1); this.t += dt; this.acc += dt; if (input) Object.assign(run.inputs[0], input);
    while (this.acc >= TICK) { this.acc -= TICK; this.karts.forEach((v, i) => { v.a = this._snap(run.karts[i]); }); run.step(); this.karts.forEach((v, i) => { v.b = this._snap(run.karts[i]); }); for (const e of run.log) this.event(e); run.log.length = 0; }
    const u = this.acc / TICK; for (const v of this.karts) { v.p.set(...v.a.p.map((x, i) => lerp(x, v.b.p[i], u))); v.up.set(...v.a.N.map((x, i) => lerp(x, v.b.N[i], u))).normalize(); v.f.set(...v.a.F.map((x, i) => lerp(x, v.b.F[i], u))).normalize(); const x = V().crossVectors(v.up, v.f).normalize(), z = V().crossVectors(x, v.up); v.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, v.up, z)); v.g.position.copy(v.p); this._flip(v, u); }
    this.karts.forEach((v, i) => { const step = this._near(v, i, dt); if (step >= 0) v.toy.update(step, run.karts[i], { rough: run.karts[i].air ? 0 : run.karts[i].surf?.rough ?? 0.12, cheer: run.karts[i].done && !i ? 1 : 0 }); }); const me = this.karts[0]; this.cam.update(dt, run.me, { p: me.p, up: me.up }, { rough: run.me.air ? 0 : run.me.surf?.rough ?? 0.1, boost: (this.push = lerp(this.push ?? 0, run.me.boostT > 0 ? 1 : 0, 1 - Math.exp(-7 * dt))), calm: this.shake }); this._orbit(dt, me); if (this.ghost) this._ghost(dt); this._see(dt); if (dt > 0) this.karts.forEach((v, i) => this.trail.kart(i, run.karts[i], v, dt)); this.trail.update(dt); this.things.update(dt); this.coins.update(dt, this.cam.cam.position); this.clips.update(dt); this.air.update(dt, this.cam.cam, this.push); engine.u.punch.value = this.push * 0.05 + Math.max(0, run.me.speed - 24) * 0.0011; this.world.sky.follow(me.p, this.cam.dir); (this.world.ctx.ahead ??= V()).copy(me.p).addScaledVector(this.cam.dir, 9); const { lamp } = this.world; if (lamp) { lamp.position.copy(me.p).addScaledVector(me.up, 0.95).addScaledVector(me.f, 0.5); lamp.target.position.copy(me.p).addScaledVector(me.f, 0.55 * 16).addScaledVector(this.cam.dir, 7).addScaledVector(me.up, -0.4); lamp.target.updateMatrixWorld(); } this.world.update(dt, this.cam.cam.position, this.t); engine.render(dt);
  }
  /** Rivals out of sight are not drawn, distant ones move their arms and legs less often and throw no shadow. Gives the time to move a rider on by, or -1 for not now. */
  _near(v, i, dt) {
    if (!i || dt === 0) return dt; const c = this.cam.cam.position, d = v.p.distanceTo(c), ahead = V().subVectors(v.p, c).dot(this.cam.dir), show = ahead > -5 && d < 190, close = d < 34; v.g.visible = show;
    if (v.close !== close) { v.close = close; v.g.traverse((o) => { if (o.isMesh) o.castShadow = close; }); } const far = d > (this.engine.level === 'low' ? 4 : isTouch ? 7 : 11) + (v.far ? -0.6 : 0.6); if (v.far !== far) { v.far = far; v.toy.rider.level(far ? 1 : 0); } v.wait = (v.wait ?? 0) + dt; if (!show || (d > 45 && (this.n = (this.n ?? 0) + 1) % 3)) return -1; const all = Math.min(0.1, v.wait); v.wait = 0; return all;
  }
  /** The camera walks round you before the start and after the finish. */
  _orbit(dt, me) {
    const { run, cam } = this; let a = 0; if (this.opts.orbit !== false) { if (run.phase === 'count') a = (1 - smooth(0.1, 2.3, run.time + COUNT)) * 2.5; else if (run.me.done) a = smooth(0.4, 3.4, run.time - run.me.done) * 2.7; } if (a < 0.01) return;
    const c = cam.cam.position, d = V().subVectors(c, me.p), near = lerp(1, 0.78, Math.min(1, a)), up = me.up; d.applyAxisAngle(up, a).multiplyScalar(near); c.copy(me.p).add(d); const { land } = this.world; if (land) c.y = Math.max(c.y, land.h(c.x, c.z) + 0.45); cam.cam.lookAt(V().copy(me.p).addScaledVector(up, lerp(1.1, 0.62, Math.min(1, a)))); this.engine.cut ||= dt === 0;
  }
  /** Your best descent, driven again next to you. */
  _ghost(dt) {
    const g = this.ghost, { run } = this, G = this.opts.ghost, t = Math.max(0, run.time), o = G.at(t, g.o), r = run.road; g.toy.root.visible = t < G.time + 1.5; r.at(o.s, g.f); r.spot(g.f, o.d, g.q); const N = V().set(...g.q.N), T = V().set(...g.f.T), B = V().set(...g.q.B), F = T.multiplyScalar(Math.cos(o.yaw)).addScaledVector(B, Math.sin(o.yaw)).normalize(), X = V().crossVectors(N, F).normalize(); g.toy.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, N, V().crossVectors(X, N))); g.toy.root.position.set(...g.q.p).addScaledVector(N, o.h);
    g.k.speed = dt > 0 ? Math.abs(o.s - (g.s ?? o.s)) / dt : g.k.speed; g.s = o.s; g.toy.update(dt, g.k); const near = g.toy.root.position.distanceTo(this.cam.cam.position); g.toy.u.fade.value = 0.34 * smooth(1.2, 5, near);
  }
  /** Draws every single thing once behind the loading screen, so that no shader has to be built while driving. */
  warm() { const off = []; this.world.scene.traverse((o) => { if (o.frustumCulled && (o.isMesh || o.isPoints)) { o.frustumCulled = false; off.push(o); } }); for (const v of this.karts) v.toy.rider.level(2); this.frame(0); for (const o of off) o.frustumCulled = true; for (const v of this.karts) { v.far = false; v.toy.rider.level(0); } this.frame(0); }
  /** Rivals between the camera and you turn see-through. */
  _see(dt) { const over = this.run.me.done > 0, c = this.cam.cam.position, me = this.karts[0].p, a = V().subVectors(me, c), L = a.length(); a.normalize(); for (let i = 1; i < this.karts.length; i++) { const v = this.karts[i], d = V().subVectors(v.p, c), t = d.dot(a), off = d.addScaledVector(a, -t).length(), hide = !over && t < L - 0.4 && t > -1 && off < 1.5 + (t < 1.5 ? 0.6 : 0) ? (t < 2.6 ? 0 : 0.35) : 1; v.toy.u.fade.value += (hide - v.toy.u.fade.value) * Math.min(1, dt * 9); } }
  /** What the simulation reports, turned into things to see. */
  event(e) {
    const { run, trail } = this, me = this.karts[0], k = run.me;
    if (e.type === 'clip') this.clips.hit(e.id); else if (e.type === 'coin') trail.glitter(this.coins.take(e.id).p, me.f, k.speed, e.v); else if (e.type === 'knock') { this.things.knock(e); if (!e.by) this.cam.kick(0.25); } else if (e.type === 'land') { trail.burst(me, k, 8 + e.t * 10); this.cam.kick(Math.min(0.9, e.thump * 0.07)); } else if (e.type === 'hit') { this.cam.kick(Math.min(1.1, 0.3 + e.hard * 0.06)); trail.burst(me, k, 6, 'dust'); } else if (e.type === 'flow' || (e.type === 'exit' && e.tier > 1)) this.cam.kick(0.3); else if (e.type === 'bump') { if (!e.a) this.cam.kick(0.3); } else if (e.type === 'strike') { const v = this.karts[e.on]; trail.burst(v, run.karts[e.on], 9, 'dust'); if (!e.by || !e.on) this.cam.kick(e.on ? 0.34 : 0.6); } else if (e.type === 'finish') trail.confetti(me.p); else if (e.type === 'back') { this.cam.first = true; this.engine.cut = true; }
    this.onevent?.(e);
  }
  dispose() { dispose(this.world.scene); this.world.sky.dispose(); }
}
