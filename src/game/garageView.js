import * as THREE from 'three/webgpu';
import { positionWorld, positionWorldDirection, vec3, vec4, mix, smoothstep, length } from 'three/tsl';
import { buildSky } from '../render/sky.js';
import { loadMat } from '../render/lib.js';
import { texture } from 'three/tsl';
import { Toy } from '../render/toy.js';
import { PLACES } from '../render/decals.js';
import { wrapPi } from '../sim/rng.js';
import { dispose } from '../render/engine.js';

const SPOT = { back: 1.3, side: 1.3, front: 1.3, number: 1.75 };
/** One toy on a workshop floor. Drag to turn it. `focus`: null for all of it, 'hat' or 'suit' to look at the rider (in the shop), 'back', 'side' or 'front' to look at a sticker, 'number' to see all plates go round. */
export class GarageView {
  constructor(engine) { this.engine = engine; this.cam = new THREE.PerspectiveCamera(30, 1.8, 0.1, 200); this.yaw = 0.7; this.spin = 0.35; this.t = 0; this.demo = true; this.scene = new THREE.Scene(); this.toys = new Map(); this.side = 0; this.focus = null; this.near = 0; this.joy = 0; this.at = new THREE.Vector3(); }
  async load() {
    const { scene } = this; this.sky = await buildSky(this.engine, scene, { sky: { key: 'evening', az: 130, el: 48, power: 3.2, env: 0.75, sun: [1, 0.93, 0.84] }, haze: { density: 0 } }); const cam = this.sky.sun.shadow.camera; cam.left = cam.bottom = -3.2; cam.right = cam.top = 3.2; cam.updateProjectionMatrix(); this.sky.sun.shadow.normalBias = 0.02; const c = await loadMat('concrete'), m = new THREE.MeshStandardNodeMaterial(), p = positionWorld.xz, far = smoothstep(2.2, 8.5, length(p)); m.colorNode = texture(c.c, p.div(2.6)).rgb.mul(mix(vec3(0.5, 0.49, 0.47), vec3(0.012, 0.013, 0.015), far)); m.roughnessNode = texture(c.n, p.div(2.6)).b.mul(0.55).add(0.18); m.envMapIntensity = 0.5; m.transparent = true; m.opacityNode = smoothstep(9, 2.6, length(p)); const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), m); f.receiveShadow = true; scene.add(f); scene.fogNode = null;
    scene.backgroundNode = vec4(mix(vec3(0.02, 0.021, 0.024), vec3(0.05, 0.052, 0.057), smoothstep(-0.3, 0.45, positionWorldDirection.y)), 1); this.stand = new THREE.Group(); scene.add(this.stand); this.engine.use(scene, this.cam, { bloom: 0.12, exposure: 1.05 });
  }
  async show(spec, livery, wear = {}, marks = {}) { if (this.want !== spec.id) this.seat = 0; this.want = spec.id; let t = this.toys.get(spec.id); if (!t) { t = await Toy.make(spec, livery, { dirt: 0.15 }); t.solo = true; this.toys.set(spec.id, t); } t.colors(livery); t.mark(marks); await t.dress(wear); if (this.want !== spec.id || this.gone) return; this.toy = t; this.stand.clear(); this.stand.add(t.root); }
  /** Turns the vehicle so that this way faces the viewer, and keeps it there. */
  turn(yaw) { this.goal = this.yaw + wrapPi(yaw - this.yaw); this.spin = 0; }
  /** Goes close to the place of a sticker. */
  look(spot, id) { this.focus = spot; if (spot === 'number') { this.place = new THREE.Vector3(0, 0.72, 0); this.goal = null; this.spin = 0.5; return; } const q = PLACES[id][spot]; this.place = new THREE.Vector3(...q.at); this.turn(-Math.atan2(q.face[0], q.face[2]) + (spot === 'side' ? 0.3 : 0.38)); }
  /** The rider is happy about something new. */
  cheer() { this.joy = 1.8; }
  /** Now and then the rider shows the stunt of the vehicle. */
  _show(dt) { const u = (this.seat = (this.seat ?? 0) + dt) % 7; this.k = { beta: 0, speed: 0, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, stunt: Math.min(1, Math.max(0, (u - 1.4) * 2.6), Math.max(0, (5.6 - u) * 2.6)) }; }
  drag(dx) { this.yaw += dx * 0.01; this.spin = 0; this.goal = null; }
  frame(dt) {
    this.t += dt; this.yaw += this.spin * dt; if (this.goal != null) this.yaw += (this.goal - this.yaw) * (1 - Math.exp(-6 * dt)); this.stand.rotation.y = this.yaw; if (this.focus) this.k = null; else if (this.demo) this._show(dt); this.joy = Math.max(0, this.joy - dt); this.toy?.update(dt, this.k ?? null, { cheer: 2 * Math.min(1, this.joy * 3, (1.8 - this.joy) * 6) }); const a = this.engine.aspect, hat = this.focus === 'hat', spot = this.focus in SPOT ? this.place : null, J = this.toy?.rider.J;
    // in the shop: close to the head or the back
    this.near += ((this.focus ? 1 : 0) - this.near) * (this.fresh === false ? 1 - Math.exp(-6 * dt) : 1); if (J) { const to = spot ?? (hat ? J.head : J.chest); this.seen ??= to.clone(); this.seen.lerp(to, this.fresh === false ? 1 - Math.exp(-6 * dt) : 1); const far = hat ? 1 : spot ? SPOT[this.focus] : a < 1 ? 1.75 : 1.5; this.zoom ??= far; this.zoom += (far - this.zoom) * (1 - Math.exp(-6 * dt)); this.fresh = false; } const n = this.near, d = THREE.MathUtils.lerp(a < 1 ? 8.6 : 6.6, (a < 1 ? 3.4 : 2.7) * (this.zoom ?? 1), n), y = (this.seen?.y ?? 1)+ 0.06, S = this.seen, c = Math.cos(this.yaw) * n, q = Math.sin(this.yaw) * n; if (S) this.at.set(S.x * c + S.z * q, 0, S.z * c - S.x * q); this.at.y = THREE.MathUtils.lerp(a < 1 ? 0.35 : 0.52, y, n); this.cam.position.set(this.at.x, THREE.MathUtils.lerp(1.75, y + 0.28, n), this.at.z + d); this.cam.lookAt(this.at); const w = this.engine.w, he = this.engine.h; if (a < 1) this.cam.setViewOffset(w, he, 0, he * 0.13, w, he); else this.cam.setViewOffset(w, he, -w * THREE.MathUtils.lerp(he < 480 ? 0.25 : 0.17, he < 480 ? 0.06 : 0.05, n), he * 0.04, w, he); this.engine.u.punch.value = 0; this.sky.follow(this.stand.position, new THREE.Vector3()); this.engine.render(dt);
  }
  dispose() { this.gone = true; dispose(this.scene); this.sky.dispose(); }
}
