/** Where a player's own stickers go. A sticker is thrown onto the bodywork from outside, so it follows every curve; nothing in the models changes. */
import * as THREE from 'three/webgpu';
import { stickerOf } from '../data/shop.js';
/** Per vehicle and spot: size (width, height in metres) and places [x, y, z, direction it faces, part]. x to the rider's left, z ahead. `both`: the same on the other side. `board`: there is nothing to stick to, so a small board carries it. */
const S = (w, h, at, face, o = {}) => ({ w, h, at, face, ...o }), OUT = [1, 0, 0];
export const PLACES = {
  trike: { back: S(0.24, 0.2, [0, 0.415, -0.42], [0, 0.25, -1]), side: S(0.17, 0.17, [0.2, 0.37, -0.29], OUT, { both: true, deep: 0.1 }), front: S(0.2, 0.12, [0, 0.6, 0.4], [0, 0.34, 1], { board: true, part: 'steer' }) },
  kart: { back: S(0.26, 0.2, [0, 0.39, -0.42], [0, 0.25, -1]), side: S(0.36, 0.115, [0.47, 0.125, 0], OUT, { both: true }), front: S(0.42, 0.11, [0, 0.125, 0.75], [0, 0.25, 1]) },
  soapbox: { back: S(0.26, 0.22, [0.15, 0.42, -0.72], [0.75, 0.6, -0.35], { both: true, deep: 0.16 }), side: S(0.56, 0.2, [0.22, 0.3, 0.2], OUT, { both: true }), front: S(0.26, 0.22, [0, 0.42, 0.62], [0, 1, 0.45], { deep: 0.14 }) },
  cart: { back: S(0.3, 0.17, [0, 0.72, -0.43], [0, 0, -1], { board: true }), side: S(0.36, 0.2, [0.292, 0.7, 0.05], [1, -0.12, 0], { both: true, board: true }), front: S(0.345, 0.175, [0, 0.7, 0.53], [0, -0.1, 1]) },
  chair: { back: S(0.3, 0.19, [0, 0.735, -0.31], [0, 0.1, -1]), side: S(0.22, 0.15, [0.315, 0.6, 0.02], OUT, { both: true, board: true }), front: S(0.24, 0.13, [0, 0.385, 0.27], [0, 0, 1], { board: true }) },
  tub: { back: S(0.46, 0.19, [0, 0.46, -0.73], [0, -0.3, -1]), side: S(0.34, 0.2, [0.38, 0.44, 0.24], [1, -0.2, 0], { both: true }), front: S(0.15, 0.15, [0.24, 0.46, 0.72], [0.3, -0.2, 1], { both: true, deep: 0.2 }) },
  luge: { back: S(0.24, 0.12, [0, 0.26, -0.86], [0, 0.9, -0.6]), side: S(0.26, 0.11, [0.15, 0.185, 0.9], [1, 0.25, 0], { both: true }), front: S(0.24, 0.17, [0, 0.24, 1.0], [0, 1, 0.35]) },
  sofa: { back: S(0.7, 0.18, [0, 0.36, -0.49], [0, 0, -1]), side: S(0.5, 0.26, [0.76, 0.42, -0.02], OUT, { both: true }), front: S(0.26, 0.22, [0.42, 0.63, 0.12], [0, 0.25, 1], { both: true, deep: 0.16 }) },
  donut: { back: S(0.46, 0.14, [0, 0.225, -0.59], [0, 0.5, -1]), side: S(0.4, 0.14, [0.59, 0.225, 0], [1, 0.5, 0], { both: true }), front: S(0.28, 0.14, [0.3, 0.225, 0.51], [0.6, 0.5, 0.95], { both: true }) },
  skate: { back: S(0.36, 0.11, [0, 0.7, -0.6], [0, 0, -1], { deep: 0.2 }), side: S(0.3, 0.26, [0.27, 0.52, -0.42], OUT, { both: true }), front: S(0.3, 0.2, [0, 0.44, 0.74], [0, 0.8, 1], { deep: 0.16 }) },
};
/** Every place a sticker lies on: number of the spot (1 back, 2 left, 3 front, 4 right), middle, and which way is right, up and out. */
const NUM = { back: 1, side: 2, front: 3 };
export function placesOf(id, part = 'body') {
  const r = []; for (const [spot, q] of Object.entries(PLACES[id] ?? {})) if ((q.part ?? 'body') === part) for (const s of q.both ? [1, -1] : [1]) { const out = new THREE.Vector3(q.face[0] * s, q.face[1], q.face[2]).normalize(), up = new THREE.Vector3(0, Math.abs(out.y) > 0.95 ? 0 : 1, Math.abs(out.y) > 0.95 ? -1 : 0), right = up.clone().cross(out).normalize(); up.crossVectors(out, right); r.push({ n: spot === 'side' && s < 0 ? 4 : NUM[spot], q, at: new THREE.Vector3(q.at[0] * s, q.at[1], q.at[2]), out, up, right, deep: q.deep ?? 0.075 }); } return r;
}
/** Marks the faces under each place. data: plain arrays of one part (position, normal, mark, ...), corners that belong to two worlds are doubled. Returns the new attribute: place on the sticker, and its spot. */
export function lay(data, idx, places, at) {
  const { pos, nor, mark } = data, n0 = pos.length / 3, spot = new Array(n0 * 3).fill(0), a = new THREE.Vector3(), m = new THREE.Vector3(); if (!places.length) return spot;
  const copy = (i) => { for (const k in data) { const v = data[k], w = k === 'pos' || k === 'nor' ? 3 : 4; for (let j = 0; j < w; j++) v.push(v[i * w + j]); } spot.push(0, 0, 0); return pos.length / 3 - 1; }, made = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const f = [idx[t], idx[t + 1], idx[t + 2]]; if (mark[f[0] * 4 + 2] === 1) continue; const glued = mark[f[0] * 4 + 2] === 2;
    for (const [j, p] of places.entries()) {
      if (p.q.board) continue; m.set(0, 0, 0); for (const i of f) m.add(a.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2])); if (m.normalize().dot(p.out) < 0.3) continue;
      const st = f.map((i) => { a.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).add(at).sub(p.at); return [a.dot(p.right) / p.q.w + 0.5, a.dot(p.up) / p.q.h + 0.5, a.dot(p.out)]; }), over = glued ? 0.3 : 0; if (st.every((q) => Math.abs(q[2]) > p.deep)) continue;
      if ([0, 1].some((k) => st.every((q) => q[k] < -over) || st.every((q) => q[k] > 1 + over))) continue;
      f.forEach((i, c) => { const key = i * 16 + j; let v = made.get(key); if (v === undefined) { v = copy(i); made.set(key, v); spot[v * 3] = st[c][0]; spot[v * 3 + 1] = st[c][1]; spot[v * 3 + 2] = p.n; } idx[t + c] = v; }); break;
    }
  }
  return spot;
}
/** Small white boards for the places where a vehicle has no surface. They only show while a sticker is on them. */
export function boardsOf(id, part, at) {
  return placesOf(id, part).filter((p) => p.q.board).map((p) => {
    const w = p.q.w + 0.024, h = p.q.h + 0.024, g = new THREE.BoxGeometry(w, h, 0.009), n = g.attributes.position.count, tone = [], pbr = [], mark = [], spot = []; g.applyMatrix4(new THREE.Matrix4().makeBasis(p.right, p.up, p.out).setPosition(p.at.clone().sub(at))); const P = g.attributes.position, a = new THREE.Vector3();
    for (let i = 0; i < n; i++) { a.fromBufferAttribute(P, i).add(at).sub(p.at); const face = i >= 16 && i < 20; tone.push(0.9, 0.88, 0.82, 0); pbr.push(0.32, 0, 0, 0); mark.push(0, 0, 0, 1); spot.push(a.dot(p.right) / p.q.w + 0.5, a.dot(p.up) / p.q.h + 0.5, face ? p.n : 0); }
    g.deleteAttribute('uv'); for (const [k, v, s] of [['tone', tone, 4], ['pbr', pbr, 4], ['mark', mark, 4], ['spot', spot, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return { g, spot: ['', 'back', 'side', 'front', 'side'][p.n] };
  });
}
/** What the material has to know: where the sticker is on the sheet (cell) and how it fits into its place (fit). marks: { back, side, front } with the names of stickers. */
export function setSpots(u, id, marks = {}) {
  for (const spot in NUM) { const o = stickerOf(marks[spot]), q = PLACES[id]?.[spot]; for (const n of spot === 'side' ? [2, 4] : [NUM[spot]]) { const c = u.cell[n - 1].value, f = u.fit[n - 1].value; if (!o || !q) { f.set(1, 1, 0); continue; } const k = o.cell[2] / o.cell[3], w = Math.min(q.w, q.h * k); c.set(o.cell[0] / 16, o.cell[1] / 8, o.cell[2] / 16, o.cell[3] / 8); f.set((q.w / w) * (o.way && n === 2 ? -1 : 1), q.h / (w / k), 1); } }
}
