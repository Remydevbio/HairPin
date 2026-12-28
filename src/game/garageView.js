import * as THREE from 'three/webgpu';
import { positionWorld, positionWorldDirection, vec3, vec4, mix, smoothstep, length } from 'three/tsl';
import { buildSky } from '../render/sky.js';
import { loadMat } from '../render/lib.js';
import { texture } from 'three/tsl';
import { Toy } from '../render/toy.js';
import { dispose } from '../render/engine.js';

/** One toy on a workshop floor. Drag to turn it. */
export class GarageView {
  constructor(engine) { this.engine = engine; this.cam = new THREE.PerspectiveCamera(30, 1.8, 0.1, 200); this.yaw = 0.7; this.spin = 0.35; this.t = 0; this.demo = true; this.scene = new THREE.Scene(); this.toys = new Map(); this.side = 0; }
  async load() {
    const { scene } = this; this.sky = await buildSky(this.engine, scene, { sky: { key: 'evening', az: 130, el: 48, power: 3.2, env: 0.75, sun: [1, 0.93, 0.84] }, haze: { density: 0 } }); const cam = this.sky.sun.shadow.camera; cam.left = cam.bottom = -3.2; cam.right = cam.top = 3.2; cam.updateProjectionMatrix(); this.sky.sun.shadow.normalBias = 0.02; const c = await loadMat('concrete'), m = new THREE.MeshStandardNodeMaterial(), p = positionWorld.xz, far = smoothstep(2.2, 8.5, length(p)); m.colorNode = texture(c.c, p.div(2.6)).rgb.mul(mix(vec3(0.5, 0.49, 0.47), vec3(0.012, 0.013, 0.015), far)); m.roughnessNode = texture(c.n, p.div(2.6)).b.mul(0.55).add(0.18); m.envMapIntensity = 0.5; m.transparent = true; m.opacityNode = smoothstep(9, 2.6, length(p)); const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), m); f.receiveShadow = true; scene.add(f); scene.fogNode = null;
    scene.backgroundNode = vec4(mix(vec3(0.02, 0.021, 0.024), vec3(0.05, 0.052, 0.057), smoothstep(-0.3, 0.45, positionWorldDirection.y)), 1); this.stand = new THREE.Group(); scene.add(this.stand); this.engine.use(scene, this.cam, { bloom: 0.12, exposure: 1.05 });
  }
  async show(spec, livery) { if (this.want !== spec.id) this.seat = 0; this.want = spec.id; let t = this.toys.get(spec.id); if (!t) { t = await Toy.make(spec, livery, { dirt: 0.15 }); this.toys.set(spec.id, t); } t.colors(livery); if (this.want !== spec.id || this.gone) return; this.toy = t; this.stand.clear(); this.stand.add(t.root); }
  /** Now and then the rider shows the stunt of the vehicle. */
  _show(dt) { const u = (this.seat = (this.seat ?? 0) + dt) % 7; this.k = { beta: 0, speed: 0, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, stunt: Math.min(1, Math.max(0, (u - 1.4) * 2.6), Math.max(0, (5.6 - u) * 2.6)) }; }
  drag(dx) { this.yaw += dx * 0.01; this.spin = 0; }
  frame(dt) {
    this.t += dt; this.yaw += this.spin * dt; this.stand.rotation.y = this.yaw; if (this.demo) this._show(dt); this.toy?.update(dt, this.k ?? null); const a = this.engine.aspect, d = a < 1 ? 8.6 : 6.6; this.cam.position.set(0, 1.75, d); this.cam.lookAt(0, a < 1 ? 0.35 : 0.52, 0); const w = this.engine.w, he = this.engine.h; if (a < 1) this.cam.setViewOffset(w, he, 0, he * 0.13, w, he); else this.cam.setViewOffset(w, he, -w * (he < 480 ? 0.25 : 0.17), he * 0.04, w, he); this.engine.u.punch.value = 0; this.sky.follow(this.stand.position, new THREE.Vector3()); this.engine.render(dt);
  }
  dispose() { this.gone = true; dispose(this.scene); this.sky.dispose(); }
}
