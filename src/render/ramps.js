import { THREE, loadMat, std, texture, vec2, vec3, mix, smoothstep, vnoise } from './lib.js';
import { attribute, step, fract, abs, max } from 'three/tsl';
import { newFrame, newSpot } from '../sim/road.js';

const ROWS = 10, OVER = 0.05;                    // pieces along the curve; how far the deck stands out over the sides
/** Wooden ramps: boards on top with painted arrows, closed sides, a pennant on each side of the end. */
export async function drawRamps(scene, run, look) {
  const { road } = run; if (!road.ramps.length) return null; const pos = [], q = [], f = newFrame(), sp = newSpot(), wood = await loadMat('planks');
  // q: metres across, metres along or up, what it is: 0 deck, 1 side, 2 pennant, 3 pole; and the length of the ramp
  const quad = (a, b, c, d, qa, qb, qc, qd, kind, len) => { for (const [p, t] of [[a, qa], [b, qb], [c, qc], [a, qa], [c, qc], [d, qd]]) { pos.push(...p); q.push(t[0], t[1], kind, len); } };
  for (const r of road.ramps) {
    const at = (u, x, y) => { road.at(r.s + r.len * u, f); road.spot(f, r.d + x, sp); return [0, 1, 2].map((i) => sp.p[i] + sp.N[i] * y); }, top = (u) => r.h * u * u + 0.02, W = r.w + OVER;
    for (let i = 0; i < ROWS; i++) { const a = i / ROWS, b = (i + 1) / ROWS, za = a * r.len, zb = b * r.len; quad(at(a, -W, top(a)), at(a, W, top(a)), at(b, W, top(b)), at(b, -W, top(b)), [-W, za], [W, za], [W, zb], [-W, zb], 0, r.len); for (const s of [-1, 1]) { const x = s * r.w, e = s * W, A = [at(a, x, -0.05), at(b, x, -0.05), at(b, x, top(b)), at(a, x, top(a))], t = [[za, 0], [zb, 0], [zb, top(b)], [za, top(a)]], E = [at(a, e, top(a) - 0.05), at(b, e, top(b) - 0.05), at(b, e, top(b)), at(a, e, top(a))], v = [[za, 9], [zb, 9], [zb, 9], [za, 9]]; if (s < 0) { A.reverse(); t.reverse(); E.reverse(); v.reverse(); } quad(...A, ...t, 1, r.len); quad(...E, ...v, 1, r.len); } }
    quad(at(1, r.w, -0.05), at(1, -r.w, -0.05), at(1, -r.w, top(1)), at(1, r.w, top(1)), [r.w, 0], [-r.w, 0], [-r.w, top(1)], [r.w, top(1)], 1, r.len); // the end
    for (const s of [-1, 1]) { const x = s * (r.w + 0.13), H = 1.55, P = 0.014, L = 0.34 / r.len; for (const [dx, dz] of [[P, 0], [0, P / r.len]]) { const a = at(0.97 - dz, x - dx, 0), b = at(0.97 + dz, x + dx, 0), c = at(0.97 + dz, x + dx, H), d = at(0.97 - dz, x - dx, H); quad(a, b, c, d, [0, 0], [0, 0], [0, H], [0, H], 3, r.len); quad(b, a, d, c, [0, 0], [0, 0], [0, H], [0, H], 3, r.len); } const a = at(0.97, x, H - 0.26), b = at(0.97 - L, x + s * 0.1, H - 0.13), c = at(0.97, x, H); quad(a, b, c, c, [0, 0], [1, 0.5], [0, 1], [0, 1], 2, r.len); quad(b, a, c, c, [1, 0.5], [0, 0], [0, 1], [0, 1], 2, r.len); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.computeVertexNormals();
  const m = std({ roughness: 0.78 }), a = attribute('q', 'vec4'), deck = step(a.z, 0.5), side = step(abs(a.z.sub(1)), 0.5), flag = step(abs(a.z.sub(2)), 0.5), board = texture(wood.c, mix(vec2(a.y.div(1.6), a.x.div(1.6)), a.xy.div(1.6), side)).rgb.mul(vec3(1.5, 1.28, 1.02));
  const worn = smoothstep(0.16, 0.42, vnoise(a.xy.mul(vec2(3.1, 9))).mul(0.6).add(vnoise(a.xy.mul(23)).mul(0.4))), arrow = step(0.5, fract(a.y.div(1.05).add(abs(a.x).mul(0.62)))).mul(step(abs(a.x), 0.52)).mul(step(0.35, a.y)), edge = step(a.w.mul(0).add(0.95), abs(a.x)), dash = step(0.5, fract(a.y.mul(1.7))), sash = step(0.5, fract(a.x.add(a.y).mul(2.4)));
  const paint = mix(vec3(0.95, 0.5, 0.005), mix(vec3(0.72, 0.03, 0.02), vec3(0.82), dash), edge), covered = max(arrow, edge).mul(worn).mul(deck), panel = mix(vec3(0.9, 0.47, 0.005), vec3(0.03), sash).mul(worn.mul(0.35).add(0.65)), rag = vec3(0.95, 0.16, 0.01), bare = board.mul(vnoise(vec2(a.y.mul(5.2).floor(), 3)).mul(0.35).add(0.75));
  m.colorNode = mix(mix(mix(bare, paint, covered), panel, side), mix(vec3(0.75), rag, flag), step(1.5, a.z)); m.emissiveNode = mix(paint.mul(covered), panel.mul(side), side).add(rag.mul(flag)).mul(look.night ? 0.3 : 0.03);
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
