import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, normalGeometry, vec2, vec3, float, mix, smoothstep, abs, length, max, step } from 'three/tsl';
import { std } from './lib.js';
import { newFrame, newSpot } from '../sim/road.js';
import { BIG } from '../sim/coins.js';

const R = 0.37, FAR = 150, UP = 0.45;           // radius, how far away they are drawn, seconds a taken coin needs to vanish
/** One coin, standing: a disc with a raised rim. The arrow of the logo is stamped into both faces by the material. */
function disc() { const g = new THREE.LatheGeometry([[0.0001, -0.02], [R * 0.8, -0.02], [R * 0.84, -0.034], [R * 0.96, -0.034], [R, -0.022], [R, 0.022], [R * 0.96, 0.034], [R * 0.84, 0.034], [R * 0.8, 0.02], [0.0001, 0.02]].map((p) => new THREE.Vector2(...p)), 40).toNonIndexed(); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g; }
function gold(night) {
  const m = std({ metalness: 1 }), p = positionGeometry.xy.div(R), big = attribute('big', 'float').toVarying(), face = step(0.9, abs(normalGeometry.z)).mul(smoothstep(0.79, 0.77, length(p)));
  // the logo: up one side, round, down the other with an arrow head
  const seg = (q, a, b, w) => { const d = b.sub(a), h = q.sub(a).dot(d).div(d.dot(d)).clamp(0, 1); return smoothstep(w, w - 0.05, length(q.sub(a).sub(d.mul(h)))); }, arc = smoothstep(0.1, 0.05, abs(length(p.sub(vec2(0, 0.14))).sub(0.28))).mul(step(0.14, p.y)), tip = p.sub(vec2(0.28, -0.46)), head = smoothstep(0, 0.05, tip.y).mul(smoothstep(0, -0.05, abs(tip.x).sub(tip.y.mul(0.75)))).mul(smoothstep(0.36, 0.31, tip.y));
  const sign = max(max(seg(p, vec2(-0.28, -0.45), vec2(-0.28, 0.16), 0.1), arc), max(seg(p, vec2(0.28, -0.14), vec2(0.28, 0.16), 0.1), head)).mul(face), field = face.mul(sign.oneMinus()), red = field.mul(big), G = vec3(1, 0.54, 0.085);
  m.colorNode = mix(mix(G, G.mul(0.5), field), vec3(0.62, 0.012, 0.01), red); m.metalnessNode = red.oneMinus(); m.roughnessNode = mix(mix(float(0.24), float(0.42), field), float(0.16), red); m.emissiveNode = mix(G.mul(mix(float(0.3), float(0.1), field)), vec3(0.3, 0.005, 0.004), red).mul(night ? 1.5 : 1); return m;
}
const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), F = new THREE.Vector3(), Yax = new THREE.Vector3(0, 1, 0);

/** The coins of a run: they turn while they wait and jump up when they are taken. */
export class Coins {
  constructor(scene, run, look) {
    this.run = run; this.t = 0; const n = run.coins.length; if (!n) return; const { road } = run, f = newFrame(), q = newSpot(), g = disc(); g.setAttribute('big', new THREE.InstancedBufferAttribute(Float32Array.from(run.coins, (c) => (c.v >= BIG ? 1 : 0)), 1));
    this.at = run.coins.map((c) => { road.at(c.s, f); road.spot(f, c.d, q); Y.set(...q.N); F.set(...f.T); X.crossVectors(Y, F).normalize(); return { p: new THREE.Vector3(...q.p).addScaledVector(Y, c.h), n: Y.clone(), q: new THREE.Quaternion().setFromRotationMatrix(Mx.makeBasis(X, Y, F)), k: c.v >= BIG ? 1.6 : 1, gone: 0 }; });
    this.mesh = new THREE.InstancedMesh(g, gold(look.night), n); this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh); this.update(0, null);
  }
  /** Where coin `id` hangs, for sparks. */
  take(id) { const a = this.at[id]; a.gone = 1e-4; return a; }
  update(dt, eye) {
    if (!this.mesh) return; this.t += dt; this.at.forEach((a, i) => {
      let k = a.k, up = 0, spin = this.t * 3 + i * 0.35; if (a.gone) { a.gone += dt; const u = a.gone / UP; if (u >= 1) k = 0; else { up = 0.9 * (1 - (1 - u) ** 2); k *= 1 - u * u; spin += u * 9; } } else if (eye && eye.distanceTo(a.p) > FAR) k = 0;
      if (eye && k) k *= Math.min(1, Math.max(0, (eye.distanceTo(a.p) - 1.4) / 2.4)); // never right in front of the camera
      this.mesh.setMatrixAt(i, Mx.compose(P.copy(a.p).addScaledVector(a.n, up + (a.gone ? 0 : Math.sin(this.t * 2.2 + i) * 0.035)), Q.copy(a.q).multiply(Z.setFromAxisAngle(Yax, spin)), S.setScalar(Math.max(1e-4, k))));
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
