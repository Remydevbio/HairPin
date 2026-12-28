import * as THREE from 'three/webgpu';
import { clamp as cl, smooth } from '../sim/rng.js';

/**
 * The way a tail takes out of every seat: points in metres from the rider's hips at rest (x to the rider's left, y up, z ahead). It comes up behind the back and over the edge of the seat; `over` is the point
 * on that edge. Before it the seat holds the tail, behind it wind and slides move it. `seated`: the stunt stays in the seat, so the tail does too. `side`: leaves beside the seat instead of behind. `leave`: a rider who climbs out to the side takes the tail along.
 */
export const WAYS = {
  trike: { over: 2, at: [[0, 0.14, -0.2], [0, 0.27, -0.265], [0, 0.345, -0.37], [0, 0.29, -0.5], [0, 0.24, -0.62]] },
  kart: { over: 2, at: [[0, 0.17, -0.2], [0, 0.33, -0.28], [0, 0.43, -0.39], [0, 0.4, -0.52], [0, 0.36, -0.64]] },
  soapbox: { over: 2, seated: true, leave: true, at: [[0.1, 0.16, -0.075], [0.135, 0.3, -0.07], [0.15, 0.4, -0.17], [0.17, 0.42, -0.34], [0.16, 0.45, -0.55]] },
  cart: { over: 2, at: [[0, 0.14, -0.17], [0, 0.31, -0.17], [0, 0.46, -0.27], [0, 0.5, -0.42], [0, 0.44, -0.56]] },
  chair: { over: 2, side: true, at: [[0.12, 0.0, -0.055], [0.22, 0.0, -0.045], [0.32, 0.0, -0.11], [0.35, 0.04, -0.27], [0.32, 0.15, -0.42]] },
  tub: { over: 2, seated: true, at: [[0, 0.17, -0.14], [0, 0.32, -0.26], [0, 0.56, -0.52], [0, 0.53, -0.68], [0, 0.44, -0.8]] },
  luge: { over: 2, at: [[0, -0.01, -0.2], [0, 0.01, -0.4], [0, 0.095, -0.58], [0, 0.12, -0.72], [0, 0.15, -0.9]] },
  sofa: { over: 2, at: [[0, 0.18, -0.13], [0, 0.37, -0.18], [0, 0.45, -0.28], [0, 0.36, -0.47], [0, 0.24, -0.57]] },
  donut: { over: 1, at: [[0, 0.13, -0.2], [0, 0.155, -0.33], [0, 0.13, -0.48], [0, 0.16, -0.62], [0, 0.24, -0.74]] },
  skate: { over: 1, at: [[0, 0.05, -0.18], [0, 0.065, -0.29], [0, -0.01, -0.43], [0, -0.05, -0.56], [0, 0.0, -0.7]] },
};
const N = 24, V = () => new THREE.Vector3(), list = (n) => Array.from({ length: n }, V), root = V(), back = V(), up = V(), aim = V(), ctl = list(9), fine = list(49), dir = list(N), T = V(), U = V(), B = V(), last = V(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), spine = new THREE.Line3();

/** The same tail with the numbers of the two bones that carry each point. Modelled straight back from its root. */
const ready = new WeakMap(); function boned(g) {
  if (ready.has(g)) return ready.get(g); const P = g.attributes.position, I = new Uint16Array(P.count * 4), W = new Float32Array(P.count * 4); let L = 0; for (let i = 0; i < P.count; i++) L = Math.max(L, -P.getZ(i));
  for (let i = 0; i < P.count; i++) { const s = cl((-P.getZ(i) / L) * N, 0, N), k = Math.min(N - 1, Math.floor(s)); I[i * 4] = k; I[i * 4 + 1] = k + 1; W[i * 4] = 1 - (s - k); W[i * 4 + 1] = s - k; }
  const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); o.setIndex(g.index); o.userData = { shared: true, L }; ready.set(g, o); return o;
}
/** A tail that bends along its length. Lives in the space of the rider's joints. */
export class Tail {
  constructor(part, mat, way, rest) {
    const g = boned(part.g); this.at = part.at; this.L = g.userData.L; this.way = way; this.rest = new THREE.Vector3(...rest); this.root = new THREE.Group(); this.bones = []; this.dir = null; this.line = list(N + 1); const inv = [];
    for (let i = 0; i <= N; i++) { const b = new THREE.Bone(); this.bones.push(b); this.root.add(b); inv.push(new THREE.Matrix4().makeTranslation(0, 0, (i / N) * this.L)); }
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.root.add(this.mesh);
  }
  /** J, D: joints of the rider. loose: 0 in the seat, 1 clear of it (stunts, falls). out: how far the wind comes from the side. */
  update(dt, { J, D }, { t, V0, out, loose }) {
    const { way, L, rest, line } = this, ds = L / N, fast = smooth(3, 17, V0); root.copy(this.at).applyQuaternion(D.hips).add(J.hips); back.set(0, 0, -1).applyQuaternion(D.hips); up.copy(Y).applyQuaternion(D.hips);
    // the way out of the seat, moved aside with the hips. Points the hips have risen above are skipped, and a back that leans on the tail makes it slip out at the side
    const n = way.at.length, sx = way.side ? 0 : J.hips.x - rest.x, rise = J.hips.y - rest.y; if (way.leave) loose = Math.max(loose, smooth(0.1, 0.2, Math.abs(sx))); ctl[0].copy(root); for (let i = 0; i < n; i++) ctl[i + 1].fromArray(way.at[i]).add(rest).setX(way.at[i][0] + rest.x + sx);
    for (let i = 0; i < way.over; i++) { const y = way.at[i][1], low = y > 0.1 ? -0.07 : 0.04, past = smooth(low, low + 0.1, rise - y); if (past > 0) ctl[i + 1].lerp(aim.copy(root).lerp(ctl[way.over + 1], (i + 1) / (way.over + 1)), past); }
    if (!way.side) { let push = 0, most = 0; spine.start.copy(J.hips); spine.end.set(0, 0.2, 0).applyQuaternion(D.chest).add(J.chest); for (let i = way.leave ? way.over + 1 : 2; i <= n; i++) { spine.closestPointToPoint(ctl[i], true, aim); T.subVectors(ctl[i], aim); const need = Math.sqrt(Math.max(0, 0.19 * 0.19 - T.y * T.y - T.z * T.z)) - T.x; push = Math.max(push * 0.8, need * smooth(0.165, 0.1, T.length())); if (push > 0) ctl[i].x += push; most = Math.max(most, push); } if (!way.leave) ctl[1].x += most * 0.7; }
    const steps = 6 * n; let edge = 0, sum = 0; for (let i = 0; i <= steps; i++) { const s = Math.min(n - 1, Math.floor(i / 6)), f = i / 6 - s, a = ctl[Math.max(0, s - 1)], b = ctl[s], c = ctl[s + 1], d = ctl[Math.min(n, s + 2)], p = fine[i]; for (const k of ['x', 'y', 'z']) p[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); if (i) sum += p.distanceTo(fine[i - 1]); if (i === 6 * (way.over + 1)) edge = sum / L; }
    for (let i = 0, k = 0, gone = 0; i < N; i++) { const want = (i + 0.5) * ds; while (k < steps - 1 && gone + fine[k].distanceTo(fine[k + 1]) < want) gone += fine[k].distanceTo(fine[++k]); dir[i].subVectors(fine[k + 1], fine[k]).normalize(); }
    // clear of the seat: straight out of the back, then with the wind, or down where the back faces the wind
    const against = smooth(0, 0.7, back.z); for (let i = 0; i < N; i++) {
      const s = (i + 0.5) / N, d = dir[i]; if (loose > 0) { aim.set(0, -0.55 + 0.75 * s + 0.25 * fast, -1).normalize(); if (against > 0) aim.lerp(T.copy(back).multiplyScalar(0.45).setY(-1), against).normalize(); aim.lerp(back, 1 - smooth(0, 0.5, s)).normalize(); d.lerp(aim, loose).normalize(); }
      const free = smooth(edge * (1 - loose), 1, s), trail = smooth(edge, edge + 0.4, s) * (1 - loose) * fast * 0.6; if (trail > 0) d.lerp(aim.set(0, 0.1, -1), trail).normalize(); d.applyAxisAngle(Y, -out * 0.75 * free + Math.sin(t * 2.6 - s * 3) * 0.16 * free + Math.sin(t * 13 - s * 7) * 0.05 * free * fast);
    }
    if (this.dir) for (let i = 0; i < N; i++) this.dir[i].lerp(dir[i], 1 - Math.exp(-dt * (22 - (14 * i) / N))).normalize(); else this.dir = dir.map((d) => d.clone());
    // bones along the line, turned with it but never twisted
    this.edge = edge * (1 - loose); line[0].copy(root); for (let i = 0; i < N; i++) line[i + 1].copy(line[i]).addScaledVector(this.dir[i], ds); last.copy(back); U.copy(up);
    for (let i = 0; i <= N; i++) { T.copy(this.dir[Math.min(i, N - 1)]); if (i) T.add(this.dir[i - 1]).normalize(); q.setFromUnitVectors(last, T); U.applyQuaternion(q).addScaledVector(T, -U.dot(T)).normalize(); B.crossVectors(T, U); last.copy(T); const b = this.bones[i]; b.position.copy(line[i]); b.quaternion.setFromRotationMatrix(m.makeBasis(B, U, aim.copy(T).negate())); }
  }
  dispose() { this.root.removeFromParent(); this.mesh.skeleton.dispose(); }
}
