import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { screenCoordinate, attribute, uniform, vec2, vec3, float, mix, smoothstep, step, abs, fract, max, uv, texture, normalMap, positionGeometry, normalLocal, normalView, positionViewDirection, dot, clamp, time, sin } from 'three/tsl';
import { loadTex, phys, sharp, vnoise } from './lib.js';
import RIGS from '../data/rigs.json';
import REST from '../data/rider.json';
import { clamp as cl, smooth, wrapPi } from '../sim/rng.js';
import { newPose, moveRider } from './poses.js';

const files = new Map(), gltf = (n) => files.get(n) ?? files.set(n, new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models/${n}.glb`)).get(n);
/** Two paints per vehicle; suits follow them. */
export const LIVERIES = [['#e8420c', '#f6f1e4'], ['#1464c8', '#f4c20d'], ['#16a37a', '#11261f'], ['#f2b705', '#1a1a1c'], ['#c2185b', '#f5e9ef'], ['#6d3fd1', '#c9f031'], ['#f4f1ea', '#d61f26'], ['#101318', '#ff7a1a'], ['#7fd0e8', '#153a5b'], ['#3a5a2a', '#e9d8a6']];

/** All pieces of one moving part in a single mesh; colour, roughness, shine and paint travel with the corners. */
function weld(node) {
  const pos = [], nor = [], col = [], pbr = [], idx = [], at = node.position.clone(); node.traverse((m) => { if (!m.isMesh) return; const g = m.geometry, o = pos.length / 3, M = m.material, c = M.color, e = M.emissiveIntensity * Math.max(M.emissive.r, M.emissive.g, M.emissive.b), kind = M.name === 'paint' ? 1 : M.name === 'paint2' ? 2 : M.name === 'shoe' ? 3 : 0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { col.push(c.r, c.g, c.b, kind); pbr.push(M.roughness, M.metalness, e, 0); } for (const i of g.index.array) idx.push(i + o); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('pbr', new THREE.Float32BufferAttribute(pbr, 4)); g.setIndex(idx); g.computeBoundingSphere(); g.userData.shared = true; return { g, at };
}
const parts = new Map(); const loadParts = async (id) => { if (!parts.has(id)) { const { scene } = await gltf('toy_' + id), r = {}; for (const n of [...scene.children]) r[n.name] = weld(n); parts.set(id, r); } return parts.get(id); };

/** Holes in a fine pattern: a cheap way to look through something solid. */
const sieve = (k) => fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189).fract().lessThan(k);
function paintMaterial(u, dirt) {
  const m = phys(), tone = attribute('tone', 'vec4'), q = attribute('pbr', 'vec4'), k = tone.w, p = positionGeometry, n1 = vnoise(p.xz.mul(9).add(p.y.mul(7))), n2 = vnoise(vec2(p.x.add(p.y).mul(60), p.z.sub(p.y).mul(60))), one = step(0.5, k), two = step(1.5, k), shoe = step(2.5, k);
  const s = p.z.sub(p.y.sub(0.4).mul(-0.5)), band = max(smoothstep(0.04, 0.035, abs(s.sub(0.02).add(0.0))), smoothstep(0.04, 0.035, abs(s.add(0.11)))).mul(step(p.y, 0.63)), toe = max(band, smoothstep(0.6, 0.605, p.z)).mul(shoe); // the skate's stripes and toe cap
  let c = mix(tone.rgb, u.a, one); c = mix(c, u.b, two.mul(shoe.oneMinus())); c = mix(c, mix(u.a, u.b, toe), shoe); const road = smoothstep(0.42, 0.02, p.y).mul(n1.mul(0.8).add(0.25)).mul(u.dirt); c = mix(c, vec3(...dirt), road.mul(0.55)); m.colorNode = c.mul(n1.mul(0.16).add(0.9));
  m.roughnessNode = clamp(mix(q.x, 0.75, road.mul(0.6)).add(n2.sub(0.5).mul(0.1)), 0.05, 1); m.metalnessNode = q.y.mul(road.mul(0.5).oneMinus()); m.clearcoatNode = one.mul(shoe.mul(0.6).oneMinus()).mul(road.mul(0.8).oneMinus()).mul(u.gloss); m.clearcoatRoughness = 0.09; m.emissiveNode = c.mul(q.z).mul(u.lamp); m.maskNode = sieve(u.fade); return sharp(m);
}
async function suitMaterial(u) {
  const [ids, nrm] = await Promise.all([loadTex('rider_m', { model: true }), loadTex('rider_n', { model: true })]), m = phys(), i = texture(ids, uv()).rgb, n = texture(nrm, uv()), shell = i.r.mul(i.g), visor = i.g.mul(i.b), jersey = i.r.mul(i.g.oneMinus()), pants = i.g.mul(i.r.oneMinus()).mul(i.b.oneMinus()), stripe = i.b.mul(i.g.oneMinus()), weave = vnoise(uv().mul(900));
  let c = vec3(0.018, 0.018, 0.02); c = mix(c, u.a, max(jersey, shell)); c = mix(c, u.pants, pants); c = mix(c, u.b, stripe); c = mix(c, vec3(0.01, 0.012, 0.018), visor); const hard = clamp(shell.add(visor), 0, 1); m.colorNode = c.mul(n.b.mul(0.75).add(0.25)).mul(mix(weave.mul(0.24).add(0.88), float(1), hard)); m.roughnessNode = mix(mix(float(0.8), float(0.3), hard), float(0.06), visor); m.normalNode = normalMap(vec3(n.xy, 1), vec2(1)); m.clearcoatNode = hard.mul(0.9); m.clearcoatRoughness = 0.05; m.sheenNode = u.a.mul(0.25).mul(hard.oneMinus()); m.sheenRoughness = 0.6; m.maskNode = sieve(u.fade); return sharp(m);
}

const V = (a) => new THREE.Vector3(...(a ?? [0, 0, 0])), Q = () => new THREE.Quaternion(), R = Object.fromEntries(Object.entries(REST).map(([k, v]) => [k, V(v)]));
const X = V([1, 0, 0]), a1 = V(), a2 = V(), a3 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const frame = (dir, pole, out) => { a1.copy(dir).normalize(); a2.copy(pole).addScaledVector(a1, -pole.dot(a1)).normalize(); a3.crossVectors(a1, a2); return out.makeBasis(a1, a2, a3); };
/** Where a joint between two bones goes, bent towards `pole`. */
function elbow(from, to, l1, l2, pole, out) { const d = a2.copy(to).sub(from), L = Math.min(d.length(), (l1 + l2) * 0.999), x = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); d.normalize(); a1.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); to.copy(from).addScaledVector(d, L); return out.copy(from).addScaledVector(d, x).addScaledVector(a1, h); }

/** A rider whose hands and feet stay on their anchors while the body leans, tucks and looks into the bend. */
class Rider {
  constructor(scene, material) {
    this.root = SkeletonUtils.clone(scene); this.root.updateMatrixWorld(true); this.bones = {}; this.root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) { this.mesh = o; o.material = material; o.castShadow = true; o.frustumCulled = false; } }); this.rest = {}; this.now = {}; for (const n in this.bones) { this.rest[n] = this.bones[n].getWorldQuaternion(Q()); this.now[n] = Q(); } this.hipsLift = this.bones.hips.getWorldPosition(V()).sub(R.hips);
    this.J = {}; for (const k in R) this.J[k] = V(); this.v = {};
    // the rest pose measured once: bone directions and which way joints bend
    this.f = {}; for (const s of 'LR') { const up = V().crossVectors(V().subVectors(R['fore' + s], R['arm' + s]), V().subVectors(R['hand' + s], R['fore' + s])), kn = V().crossVectors(V().subVectors(R['shin' + s], R['thigh' + s]), V().subVectors(R['foot' + s], R['shin' + s])); for (const [n, a, b, axis] of [['arm', 'arm', 'fore', up], ['fore', 'fore', 'hand', up], ['hand', 'hand', 'grip', up], ['thigh', 'thigh', 'shin', kn], ['shin', 'shin', 'foot', kn], ['foot', 'foot', 'toe', X]]) this.f[n + s] = frame(V().subVectors(R[b + s], R[a + s]), axis, new THREE.Matrix4()).clone().invert(); }
    this.l = { arm: R.armL.distanceTo(R.foreL), fore: R.foreL.distanceTo(R.handL), thigh: R.thighL.distanceTo(R.shinL), shin: R.shinL.distanceTo(R.footL), hand: R.handL.distanceTo(R.gripL) };
  }
  _aim(n, dir, axis) { this.now[n].setFromRotationMatrix(m2.multiplyMatrices(frame(dir, axis, m1), this.f[n])).multiply(this.rest[n]); }
  /** p: a pose as described in poses.js. */
  pose(p) {
    const { J, now, rest, l } = this, v = (n) => (this.v[n] ??= V()).fromArray(p[n]), hips = v('hips'), q = this._q ??= Q(), q2 = this._q2 ??= Q(), e = this._e ??= new THREE.Euler(0, 0, 0, 'YXZ'); q.setFromEuler(e.set(...p.hip)); now.hips.copy(q).multiply(rest.hips); J.hips.copy(hips); J.chest.copy(R.chest).applyQuaternion(q).add(hips); for (const s of 'LR') J['thigh' + s].copy(R['thigh' + s]).applyQuaternion(q).add(hips);
    q2.setFromEuler(e.set(...p.chest)); now.chest.copy(q2).multiply(rest.chest); for (const k of ['neck', 'armL', 'armR']) J[k].copy(R[k]).sub(R.chest).applyQuaternion(q2).add(J.chest); q.setFromEuler(e.set(...p.head)); now.head.copy(q).multiply(rest.head);
    for (const s of 'LR') {
      const palm = v('palm' + s).normalize(), h = J['hand' + s].copy(v('hand' + s)).addScaledVector(palm, -l.hand), el = elbow(J['arm' + s], h, l.arm, l.fore, v('elbow' + s), J['fore' + s]), ax = this._ax ??= V(), u = this._u ??= V(); ax.crossVectors(u.subVectors(el, J['arm' + s]), a3.subVectors(h, el)); this._aim('arm' + s, u, ax); this._aim('fore' + s, u.subVectors(h, el), ax); this._aim('hand' + s, palm, ax);
      const f = J['foot' + s].copy(v('foot' + s)), kn = elbow(J['thigh' + s], f, l.thigh, l.shin, v('knee' + s), J['shin' + s]); ax.crossVectors(u.subVectors(kn, J['thigh' + s]), a3.subVectors(f, kn)); this._aim('thigh' + s, u, ax); this._aim('shin' + s, u.subVectors(f, kn), ax); const toe = p['toe' + s], tw = p['twist' + s], c = Math.cos(toe); this._aim('foot' + s, u.set((s === 'L' ? 0.1 : -0.1) + Math.sin(tw) * c, Math.sin(toe), Math.cos(tw) * c), ax.set(Math.cos(tw), 0, -Math.sin(tw)));
    }
    const b = this.bones; b.hips.position.copy(hips).add(this.hipsLift).applyMatrix4(m1.copy(b.hips.parent.matrixWorld).premultiply(m2.copy(this.root.matrixWorld).invert()).invert()); const set = (n, p) => { b[n].quaternion.copy(q.copy(now[p] ?? this.base).invert()).multiply(now[n]); }; b.hips.quaternion.copy(now.hips); if (!this.base) { this.base = Q(); } set('hips', null); set('chest', 'hips'); set('head', 'chest'); for (const s of 'LR') { set('arm' + s, 'chest'); set('fore' + s, 'arm' + s); set('hand' + s, 'fore' + s); set('thigh' + s, 'hips'); set('shin' + s, 'thigh' + s); set('foot' + s, 'shin' + s); }
  }
}

/** Vehicle with rider. `root` sits on the road; `body` is what leans on it. */
export class Toy {
  static async make(spec, livery = 0, o = {}) {
    const t = new Toy(), rig = (t.rig = RIGS[spec.id]), P = await loadParts(spec.id), [a, b] = LIVERIES[livery % LIVERIES.length], u = (t.u = { a: uniform(new THREE.Color(a)), b: uniform(new THREE.Color(b)), pants: uniform(new THREE.Color(b).lerp(new THREE.Color('#15161a'), 0.82)), fade: uniform(1), dirt: uniform(o.dirt ?? 0.6), gloss: uniform(1), lamp: uniform(1) }); t.spec = spec; t.root = new THREE.Group(); t.body = new THREE.Group(); t.root.add(t.body); const mat = (t.mat = paintMaterial(u, o.mud ?? [0.13, 0.11, 0.085])); t.parts = {}; if (spec.id === 'tub') mat.side = THREE.DoubleSide; // a thin shell, seen from both sides
   
    for (const n in P) { const m = new THREE.Mesh(P[n].g, mat); m.position.copy(P[n].at); m.castShadow = m.receiveShadow = true; t.parts[n] = m; m.userData.r = Math.max(0.03, P[n].at.y); t.body.add(m); }
    if (t.parts.steer && t.parts.wF) { t.parts.wF.position.sub(t.parts.steer.position); t.parts.steer.add(t.parts.wF); }
    const trike = spec.id === 'trike'; t.axis = V(rig.wheel ? [0, Math.cos(0.8), -Math.sin(0.8)] : trike ? [0, 0.88, -0.47] : [0, 1, 0]).normalize(); t.suit = await suitMaterial(u); t.rider = new Rider((await gltf('rider')).scene, t.suit); t.body.add(t.rider.root); t.s = { steer: 0, roll: 0, pitch: 0, lat: 0, latV: 0, dive: 0, bob: 0, bobV: 0, yaw: 0, look: 0, tuck: 0, spin: 0, wave: 0 }; t.a = { grip: { L: V(rig.gripL), R: V(rig.gripR) }, ankle: { L: V(rig.footL), R: V(rig.footR) }, dir: { L: V(), R: V() }, hips: V(rig.hips) }; t.p = newPose(); t.zero = newPose(); t.update(0.016, null); return t;
  }
  colors(livery) { const [a, b] = LIVERIES[livery % LIVERIES.length]; this.u.a.value.set(a); this.u.b.value.set(b); this.u.pants.value.set(b).lerp(new THREE.Color('#15161a'), 0.82); }
  /** k: kart from the simulation (or null for a parked one), rough: how much the ground shakes it. */
  update(dt, k, { rough = 0, cheer = 0 } = {}) {
    const { s, rig, parts, spec } = this, e = (r) => 1 - Math.exp(-r * dt), beta = k ? wrapPi(k.beta) : 0, V0 = k ? k.speed : 0, ab = Math.abs(beta), slide = Math.sin(cl(beta, -1.57, 1.57)), st = k ? k.steerV : 0, against = k?.against ?? 0, front = ab < 1.9 ? beta : 0; this.t = (this.t ?? 0) + dt;
    s.steer += (cl(front, -0.62, 0.62) * (0.7 + 0.45 * against) * smooth(2, 8, V0) - st * 0.3 * (1 - smooth(0.2, 0.8, ab)) - s.steer) * e(12); s.spin += (V0 * Math.cos(beta) * dt);
    const lat = cl(-slide * 0.9 * (1 - 0.6 * against) + st * 0.55 * (1 - Math.abs(slide)), -1, 1) * smooth(3, 13, V0); s.latV += ((lat - s.lat) * 90 - s.latV * 13) * dt; s.lat += s.latV * dt; const thrust = k?.boostT > 0 ? 1 : 0; s.dive += ((k ? k.brake : 0) * 0.5 - thrust * 0.35 - s.dive) * e(6); s.tuck += ((k ? k.tuck : 0) - s.tuck) * e(7);
    const load = k ? (k.air ? 0.2 : cl(k.load, 0.4, 2.2)) : 1; s.bobV += ((1 - load) * 0.05 * 160 - s.bob * 160 - s.bobV * 15) * dt; s.bob = cl(s.bob + s.bobV * dt, -0.07, 0.09); const jit = rough * smooth(3, 22, V0), j1 = Math.sin(this.t * 97) * jit, j2 = Math.sin(this.t * 71 + 1) * jit; if (k?.wob > 0) s.latV += Math.sin(this.t * 40) * k.wob * 26 * dt;
    // the frame leans out of the bend on its tyres
    const heavy = 1 / Math.sqrt(spec.weight), soft = spec.id === 'donut' ? 0.6 : 1; this.body.rotation.set(s.dive * 0.035 * heavy + j2 * 0.004, 0, s.lat * -0.05 * heavy * soft + j1 * 0.006); this.body.position.y = Math.max(-0.02, s.bob * -0.12) + Math.abs(j1) * 0.006; if (spec.id === 'donut' || spec.id === 'chair') this.body.position.y += Math.abs(j2) * 0.008;
    for (const n in parts) { const p = parts[n]; if (n[0] === 'w') p.rotation.set((s.spin / p.userData.r) % 6.2832, n[1] === 'F' && n !== 'wF' ? cl(s.steer, -0.5, 0.5) : 0, 0, 'YXZ'); else if (n[0] === 'c') { const shake = Math.sin(this.t * 38 + p.position.x * 20) * 0.09 * jit; p.rotation.y += wrapPi((V0 > 0.6 ? beta : 0) + shake - p.rotation.y) * e(18); } }
    const turn = cl(s.steer * (rig.turn ?? 0) * 1.6, -(rig.wheel ? 1.25 : 0.62), rig.wheel ? 1.25 : 0.62); if (parts.steer) parts.steer.quaternion.setFromAxisAngle(this.axis, turn);
    const A = this.a, lean = rig.lean + s.tuck * (rig.lean < -0.6 ? -0.12 : 0.42) - s.dive * 0.22, side = s.lat, luge = spec.id === 'luge'; s.look += (cl(beta * 0.75 - st * 0.3, -1.05, 1.05) - s.look) * e(9); s.yaw += (cl(beta * 0.28, -0.3, 0.3) - s.yaw) * e(7);
    A.hips.fromArray(rig.hips); A.hips.x += side * -0.035; A.hips.y += Math.max(-0.012, s.bob * 0.55) + 0.004 * j1; for (const sd of 'LR') { const g = A.grip[sd].fromArray(rig['grip' + sd]), sg = sd === 'L' ? 1 : -1; if (rig.hands === 'steer' && parts.steer) g.sub(parts.steer.position).applyQuaternion(parts.steer.quaternion).add(parts.steer.position); const f = A.ankle[sd].fromArray(rig['foot' + sd]); if (rig.feet === 'steer') f.sub(parts.steer.position).applyQuaternion(parts.steer.quaternion).add(parts.steer.position); if (spec.id === 'chair') { f.x += side * 0.1; f.y += Math.sin(this.t * 3 + sg) * 0.015 + Math.max(0, s.bob); } A.dir[sd].set(sg * -0.1, luge ? -0.5 : rig.wheel ? 0.25 : -0.1, 1).normalize(); if (cheer > 0 && (sd === 'R' || cheer > 1)) { const c = Math.min(1, cheer); g.lerp(a1.set(sg * 0.42, rig.hips[1] + 1.02 + Math.sin(this.t * 9) * 0.05, rig.hips[2] + 0.12), c); A.dir[sd].lerp(a2.set(sg * 0.2, 1, 0.1), c).normalize(); } }
    const p = this.p, roll = side * 0.34 * (luge ? 0.25 : 1) + j1 * 0.01, toe = rig.toe ?? 0.45, z = this.zero; for (const n in z) { if (typeof z[n] === 'number') p[n] = z[n]; else for (let i = 0; i < 3; i++) p[n][i] = z[n][i]; }
    A.hips.toArray(p.hips); p.hip[0] = lean * 0.72; p.hip[1] = s.yaw * 0.4; p.hip[2] = roll * 0.5; p.chest[0] = lean * 1.12; p.chest[1] = s.yaw; p.chest[2] = roll; p.head[0] = cl(lean * 0.35 + s.tuck * 0.12, -0.32, 0.4) + j2 * 0.012; p.head[1] = s.look; p.head[2] = roll * -0.35; for (const sd of 'LR') { A.grip[sd].toArray(p['hand' + sd]); A.dir[sd].toArray(p['palm' + sd]); A.ankle[sd].toArray(p['foot' + sd]); p['toe' + sd] = toe; }
    if (k) moveRider(p, spec.id, spec.how, k, s, this.t, spec.wide, spec.long); if (spec.id === 'chair') parts.body.rotation.y = smooth(0, 0.7, k?.stunt ?? 0) * Math.PI / 2; this.rider.pose(p);
  }
  dispose() { this.mat.dispose(); this.suit.dispose(); }
}
export { dot, fract, time, sin, normalLocal, normalView, positionViewDirection };
