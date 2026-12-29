import * as THREE from 'three/webgpu';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import REST from '../data/rider.json';

/**
 * The rider's skeleton. A pose (see poses.js) says where hips, hands and feet go; arms and legs follow from that.
 * Every bone keeps `D`, its turn away from the rest pose. Helper bones (delt, elbow, knee, seat, ankle, belly, neck, twist) take half of the
 * turn between their neighbours, which keeps the limbs full where they bend. Wrists and ankles stop where real ones stop.
 */
const V = (a) => new THREE.Vector3(...(a ?? [0, 0, 0])), Q = () => new THREE.Quaternion(), M = () => new THREE.Matrix4(), { sin, cos, min, max } = Math, clamp = THREE.MathUtils.clamp;
const R = Object.fromEntries(Object.entries(REST.joints).map(([k, v]) => [k, V(v)])), len = (a, b) => R[a].distanceTo(R[b]), sub = (a, b) => R[a].clone().sub(R[b]);
const OFF = { belly: sub('belly', 'hips'), chest: sub('chest', 'belly') }, HEAD = { neck: sub('neck', 'chest'), head: sub('head', 'neck') }, HAND = {}, FINGERS = {}, SOLE = {}; for (const s of 'LR') { OFF['clav' + s] = sub('clav' + s, 'chest'); OFF['arm' + s] = sub('arm' + s, 'clav' + s); OFF['thigh' + s] = sub('thigh' + s, 'hips'); const h = REST.hands[s]; HAND[s] = { dir: V(h.dir), face: V(h.face), bar: V(h.bar).sub(R['hand' + s]), pad: V(h.pad).sub(R['hand' + s]), fore: sub('hand' + s, 'fore' + s).normalize() }; FINGERS[s] = Object.entries(h.fingers); SOLE[s] = { dir: V(R['sole' + s].toArray()), up: V(R['up' + s].toArray()) }; }
const a1 = V(), a2 = V(), a3 = V(), t1 = V(), t2 = V(), t3 = V(), u = V(), w = V(), ax = V(), wrist = V(), m1 = M(), m2 = M(), q1 = Q(), q2 = Q(), q3 = Q(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
/** Right-angled frame: x along `dir`, y as close to `pole` as that allows. */
const frame = (dir, pole, out) => { a1.copy(dir).normalize(); a2.copy(pole).addScaledVector(a1, -pole.dot(a1)).normalize(); a3.crossVectors(a1, a2); return out.makeBasis(a1, a2, a3); };
/** Where the joint between two bones goes, bent towards `pole`. Pulls `to` in if it is out of reach. */
function bend(from, to, l1, l2, pole, out) { const d = t2.copy(to).sub(from), L = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), x = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(max(0, l1 * l1 - x * x)); d.normalize(); t1.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); to.copy(from).addScaledVector(d, L); return out.copy(from).addScaledVector(d, x).addScaledVector(t1, h); }
/** Splits turn `q` into a twist about `axis` (returned as an angle) and leaves the rest in `swing`. */
function split(q, axis, swing) { const d = q.x * axis.x + q.y * axis.y + q.z * axis.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; swing.copy(q).multiply(q3.setFromAxisAngle(axis, -a)); return a; }
function limit(q, most) { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const a = 2 * Math.acos(min(1, q.w)); if (a > most) q3.identity(), q.slerp(q3, 1 - most / a); return a; }

/** The same body without its helmet, for hats: leaves out the faces that are lacquered and hang on the head alone. */
const bald = new WeakMap(); function bare(g, head) {
  if (!bald.has(g)) { const { _kind: K, skinIndex: B, skinWeight: W } = g.attributes, on = (i) => { if (K.getX(i) < 0.7) return false; let b = 0, w = -1; for (let j = 0; j < 4; j++) if (W.getComponent(i, j) > w) { w = W.getComponent(i, j); b = B.getComponent(i, j); } return b === head; }, src = g.index.array, idx = []; for (let i = 0; i < src.length; i += 3) if (!(on(src[i]) && on(src[i + 1]) && on(src[i + 2]))) idx.push(src[i], src[i + 1], src[i + 2]); const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(idx); n.boundingSphere = g.boundingSphere; n.boundingBox = g.boundingBox; n.userData.shared = true; bald.set(g, n); }
  return bald.get(g);
}
/** Middle of the helmet, from the joint of the head. */
const CROWN = V([0, 0.088, 0.02]);

export class Rider {
  constructor(scene, material) {
    this.root = SkeletonUtils.clone(scene); this.root.updateMatrixWorld(true); this.bones = {}; this.root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) { this[o.name === 'rider_far' ? 'light' : 'mesh'] = o; o.material = material; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } }); this.level(0);
    this.hat = new THREE.Group(); this.root.add(this.hat); this.rest = {}; this.D = {}; this.J = {}; this.at = {}; this.grip = { L: -1, R: -1 }; for (const n in this.bones) { this.rest[n] = this.bones[n].getWorldQuaternion(Q()); this.D[n] = Q(); } for (const k in R) this.J[k] = V();
    this.order = []; const walk = (b, p) => { if (!b.isBone) { b.children.forEach((c) => walk(c, null)); return; } if (!/^[imrpt]\d[LR]$/.test(b.name)) this.order.push([b.name, p]); b.children.forEach((c) => walk(c, b.name)); }; walk(this.root, null);
    // the rest pose measured once: which way arms and legs point and bend
    this.F = {}; for (const s of 'LR') { const el = V().crossVectors(sub('fore' + s, 'arm' + s), sub('hand' + s, 'fore' + s)), kn = V().crossVectors(sub('shin' + s, 'thigh' + s), sub('foot' + s, 'shin' + s)); for (const [n, a, b, x] of [['arm', 'arm', 'fore', el], ['fore', 'fore', 'hand', el], ['thigh', 'thigh', 'shin', kn], ['shin', 'shin', 'foot', kn]]) this.F[n + s] = frame(sub(b + s, a + s), x, M()).clone().invert(); this.F['hand' + s] = frame(HAND[s].dir, HAND[s].face, M()).clone().invert(); this.F['foot' + s] = frame(SOLE[s].dir, SOLE[s].up, M()).clone().invert(); }
    this.L = { arm: len('armL', 'foreL'), fore: len('foreL', 'handL'), thigh: len('thighL', 'shinL'), shin: len('shinL', 'footL') };
    this.fing = {}; for (const s of 'LR') this.fing[s] = FINGERS[s].map(([f, d]) => { const n = f + s, b = this.bones[n]; return { b, rest: b.quaternion.clone(), axis: V(d.axis).applyQuaternion(this.rest[n].clone().invert()).normalize(), open: d.open, fist: d.fist }; });
  }
  /** 0: the full model, 1: the light one for further away, 2: both (to prepare them behind the loading screen). */
  level(n) { this.mesh.visible = n !== 1; this.light.visible = n > 0; }
  /** Takes the built-in helmet off or puts it back on. */
  helmet(on) { for (const m of [this.mesh, this.light]) { m.userData.full ??= m.geometry; m.geometry = on ? m.userData.full : bare(m.userData.full, m.skeleton.bones.indexOf(this.bones.head)); } }
  _aim(n, dir, axis) { this.D[n].setFromRotationMatrix(m2.multiplyMatrices(frame(dir, axis, m1), this.F[n])); }
  _half(n, a, b) { this.D[n].copy(this.D[a]).slerp(this.D[b], 0.5); }
  _from(n, base, off, turn) { return this.J[n].copy(OFF[off ?? n]).applyQuaternion(turn).add(base); }
  _v(n, a) { return (this.at[n] ??= V()).fromArray(a); }
  _arm(p, s) {
    const { D, J, L } = this, n = (k) => k + s, H = HAND[s], tgt = this._v('hand' + s, p['hand' + s]), palm = this._v('palm' + s, p['palm' + s]).normalize(), face = this._v('face' + s, p['face' + s]), wf = min(1, face.length()), pole = this._v('el' + s, p['elbow' + s]), g = clamp(p['grip' + s], 0, 1), sh = J[n('arm')];
    // the shoulder follows the hand: up and ahead with a raised or stretched arm, but it hardly drops, except at full stretch
    this._from(n('clav'), J.chest, null, D.chest); sh.copy(t3.copy(OFF[n('arm')]).applyQuaternion(D.chest)).add(J[n('clav')]); u.copy(tgt).sub(sh); const far = u.length(), k = THREE.MathUtils.smoothstep(far, 0.3, 0.62), out = s === 'L' ? 1 : -1; u.normalize().applyQuaternion(q1.copy(D.chest).invert());
    w.copy(t3.copy(OFF[n('arm')])); w.x += out * 0.02 * max(0, u.x * out) * k; w.y += (u.y > 0 ? 0.085 : 0.014 + 0.02 * THREE.MathUtils.smoothstep(far, 0.56, 0.68)) * u.y * k; w.z += (u.z > 0 ? 0.065 : 0.035) * u.z * k; D[n('clav')].copy(D.chest).multiply(q1.setFromUnitVectors(t3.normalize(), w.normalize())); sh.copy(OFF[n('arm')]).applyQuaternion(D[n('clav')]).add(J[n('clav')]);
    const hold = this._c ??= V(), DH = D[n('hand')], DF = D[n('fore')]; hold.copy(H.pad).lerp(H.bar, g); wrist.copy(tgt).addScaledVector(palm, -0.09); let tw = 0;
    for (let i = 0; i < 3; i++) {
      const el = bend(sh, wrist, L.arm, L.fore, pole, J[n('fore')]); u.copy(el).sub(sh); w.copy(wrist).sub(el); ax.crossVectors(u, w); this._aim(n('arm'), u, ax); this._aim(n('fore'), w, ax); if (i === 2) break;
      // the hand: natural turn for this direction, or the palm towards `face`
      t3.copy(H.dir).applyQuaternion(DF); DH.setFromUnitVectors(t3, palm).multiply(DF); if (wf > 0.01) { q1.setFromRotationMatrix(m2.multiplyMatrices(frame(palm, face, m1), this.F[n('hand')])); DH.slerp(q1, wf); }
      q1.copy(DF).invert().multiply(DH); tw = clamp(split(q1, H.fore, q2), -1.5, 1.5); limit(q2, 1.25); DH.copy(DF).multiply(q2).multiply(q3.setFromAxisAngle(H.fore, tw)); wrist.copy(hold).applyQuaternion(DH).negate().add(tgt);
    }
    J[n('hand')].copy(wrist); this._half(n('delt'), n('clav'), n('arm')); this._half(n('elbow'), n('arm'), n('fore')); D[n('twist')].copy(DF).multiply(q3.setFromAxisAngle(H.fore, tw));
    if (Math.abs(this.grip[s] - g) > 0.004) { this.grip[s] = g; for (const f of this.fing[s]) f.b.quaternion.copy(f.rest).multiply(q3.setFromAxisAngle(f.axis, f.open + (f.fist - f.open) * g)); }
  }
  _leg(p, s) {
    const { D, J, L } = this, n = (k) => k + s, f = J[n('foot')].fromArray(p['foot' + s]), hip = this._from(n('thigh'), J.hips, null, D.hips), DF = D[n('foot')], DS = D[n('shin')], out = s === 'L' ? 1 : -1;
    const kn = bend(hip, f, L.thigh, L.shin, this._v('kn' + s, p['knee' + s]), J[n('shin')]); u.copy(kn).sub(hip); w.copy(f).sub(kn); ax.crossVectors(u, w); this._aim(n('thigh'), u, ax); this._aim(n('shin'), w, ax);
    // the sole at the given slope, or, with `free`, hanging from the shin with the toes pointed by `point`
    const a = p['toe' + s], tw = p['twist' + s] + out * 0.12, free = clamp(p['free' + s], 0, 1); u.set(sin(tw) * cos(a), sin(a), cos(tw) * cos(a)); ax.set(-sin(tw) * sin(a), cos(a), -cos(tw) * sin(a)); DF.setFromRotationMatrix(m2.multiplyMatrices(frame(u, ax, m1), this.F[n('foot')])); if (free > 0.01) { q1.setFromAxisAngle(a1.set(1, 0, 0), 0.9 * p['point' + s] - 0.12); q2.copy(DS).multiply(q1); DF.slerp(q2, free); }
    q1.copy(DS).invert().multiply(DF); let x = split(q1, a1.set(1, 0, 0), q2); limit(q2, 0.5); x = clamp(x, -0.58, 0.95); DF.copy(DS).multiply(q2).multiply(q3.setFromAxisAngle(a1.set(1, 0, 0), x));
    this._half(n('seat'), 'hips', n('thigh')); this._half(n('knee'), n('thigh'), n('shin')); this._half(n('ankle'), n('shin'), n('foot')); D[n('toes')].copy(DF).multiply(q3.setFromAxisAngle(a1.set(1, 0, 0), -p['ball' + s]));
  }
  /** For checks: the point a hand holds with, and heel and toe of a boot. */
  hold(s) { const H = HAND[s]; return H.pad.clone().lerp(H.bar, max(0, this.grip[s])).applyQuaternion(this.D['hand' + s]).add(this.J['hand' + s]); }
  soles(s) { return [[0.17, -0.084], [-0.075, -0.084]].map(([f, h]) => SOLE[s].dir.clone().multiplyScalar(f).addScaledVector(SOLE[s].up, h).applyQuaternion(this.D['foot' + s]).add(this.J['foot' + s])); }
  get sole() { return { L: SOLE.L.dir, R: SOLE.R.dir }; }
  /** Belly, chest, neck and head, from the turns of hips, chest and head. */
  _trunk() {
    const { D, J } = this; this._half('belly', 'hips', 'chest'); this._half('neck', 'chest', 'head'); this._from('belly', J.hips, null, D.hips); this._from('chest', J.belly, null, D.belly); J.head.copy(HEAD.neck).applyQuaternion(D.chest).add(J.chest).add(a1.copy(HEAD.head).applyQuaternion(D.neck)); this.hat.quaternion.copy(D.head); this.hat.position.copy(CROWN).applyQuaternion(D.head).add(J.head);
  }
  /** A hand that holds on but falls short: the chest leans and turns towards it. True if it had to. */
  _stretch(p) {
    const { D, J } = this; let any = false; for (const s of 'LR') {
      const g = THREE.MathUtils.smoothstep(p['grip' + s], 0.3, 0.6), H = HAND[s]; if (g === 0) continue; w.copy(H.pad).lerp(H.bar, clamp(p['grip' + s], 0, 1)).applyQuaternion(D['hand' + s]).add(J['hand' + s]); w.subVectors(this.at['hand' + s], w); if (w.length() < 0.003) continue;
      u.subVectors(J['arm' + s], J.chest); ax.crossVectors(u, w); const a = ax.length() / u.lengthSq(); if (a < 1e-4) continue; D.chest.premultiply(q1.setFromAxisAngle(ax.normalize(), min(0.22, a) * g)); any = true; } return any;
  }
  /** p: a pose as described in poses.js. */
  pose(p) {
    const { D, J, bones, rest } = this; J.hips.fromArray(p.hips); D.hips.setFromEuler(eu.set(...p.hip)); D.chest.setFromEuler(eu.set(...p.chest)); D.head.setFromEuler(eu.set(...p.head)); this._trunk(); for (const s of 'LR') { this._arm(p, s); this._leg(p, s); }
    for (let i = 0; i < 3 && this._stretch(p); i++) { this._trunk(); for (const s of 'LR') this._arm(p, s); }
    bones.hips.position.copy(J.hips); for (const [n, up] of this.order) { q1.copy(D[n]).multiply(rest[n]); if (up) bones[n].quaternion.copy(q2.copy(D[up]).multiply(rest[up]).invert()).multiply(q1); else bones[n].quaternion.copy(q1); }
  }
}
