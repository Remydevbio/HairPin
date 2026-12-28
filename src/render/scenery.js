import { THREE, loadMat, loadGLB, loadTex, std, toView, bump, texture, vec2, vec3, float, mix, smoothstep, vnoise, positionWorld } from './lib.js';
import { uv, normalWorldGeometry, normalMap, attribute, fract, step, positionLocal, max, abs } from 'three/tsl';
import { Land } from '../sim/land.js';
import { rng, hash, ridged } from '../sim/rng.js';
import { groundMaterial, groundMesh, mountains, water } from './terrain.js';
import { buildRoad, place } from './roadMesh.js';
import { plant, sow, swap, tufts } from './plants.js';
import { buildSky } from './sky.js';
import { KITS } from './kits/index.js';

/** Material of a scanned prop, using its own picture coordinates. */
export async function propMaterial(key, { tint = [1, 1, 1], snow = 0, gain = 1, metal = 0, rough = 1 } = {}) {
  const [c, n] = await Promise.all([loadTex(`prop_${key}_c`, { srgb: true, model: true }), loadTex(`prop_${key}_n`, { model: true })]), m = std(), t = texture(c, uv()).rgb, x = texture(n, uv()); let col = t.mul(vec3(...tint)).mul(gain); if (snow) col = mix(col, vec3(0.8, 0.86, 0.95), smoothstep(0.35, 0.75, normalWorldGeometry.y).mul(snow)); m.colorNode = col; m.normalNode = normalMap(vec3(x.x, x.y, 1)); m.roughnessNode = x.z.mul(rough); m.metalness = metal; return m;
}
export async function props(key, part, list, group, o = {}) { if (!list.length) return; const [g, m] = await Promise.all([loadGLB('prop_' + key), propMaterial(key, o)]); place(g[part ?? key], m, list, group, o); }

const M = (x, y, z, yaw, s, sy = s, tilt = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.7, 'YXZ')), new THREE.Vector3(s, sy, s));

/** Builds everything that does not move. Returns what the run view needs every frame. */
export async function buildScene(engine, stage, look, onstep = () => {}) {
  const scene = new THREE.Scene(), road = stage.road(), group = new THREE.Group(), q = engine.q, r = rng(hash(stage.id + 'scenery')), ticks = [], sets = []; scene.add(group);
  const sky = await buildSky(engine, scene, look); onstep(0.12); const tarmac = await buildRoad(road, look, engine); group.add(tarmac); onstep(0.3);
  let land = null; if (look.land) {
    land = new Land(road, look.land, hash(stage.id) % 1000); const G = { ...look.ground }; if (G.snow === 'zone') { let i = 0; while (i < road.n - 1 && road.zone[i + 1] === 0) i++; G.snow = road.P[i * 3 + 1] + 4; } const mat = await groundMaterial(G); group.add(groundMesh(land, mat, { reach: Math.min(q.reach, look.land.view ?? 620) })); if (look.land.sea != null) { const b = land.box; group.add(water(look, land.sea, 9000, [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2])); }
    if (look.mountains) group.add(mountains(land, { ...look.mountains, open: look.mountains.open === 'valley' ? Math.atan2(land.D[1], land.D[0]) : look.mountains.open }, (x, z) => ridged(x, z, 5, 77 + hash(stage.id) % 50), sky.haze)); onstep(0.45);
  }
  const ctx = { scene, group, road, land, look, stage, engine, sky, r, ticks, sets, keep: [], wet: [], M, props, place }; for (const k of look.kit ?? []) { const [id, o] = [].concat(k); await KITS[id](ctx, o); } onstep(0.6);
  if (land) {
    const kinds = sow(road, land, look.plants ?? [], { density: q.trees, seed: stage.id, near: q.trees < 0.6 ? 16 : 30, keep: ctx.keep }); for (const k in kinds) if (kinds[k].length) sets.push(await plant(k, kinds[k], group, { look: look.plant?.[k] ?? look.foliage, sun: sky.dir, engine })); onstep(0.78);
    if (look.tufts) { const T = look.tufts, l = [], n = Math.round((road.length / 100) * T.n * q.grass), o = {}; for (let c = 0; c < n; c++) { const i = Math.floor(r() * road.n), p = i * 3, side = r() < 0.5 ? -1 : 1; if (T.z && !T.z.includes(road.zone[i])) continue; const off = road.hw[i] + 0.35 + (T.out ?? 0) + r() * r() * (T.wide ?? 11), h = Math.hypot(road.R[p], road.R[p + 2]) || 1, x = road.P[p] + (road.R[p] / h) * side * off, z = road.P[p + 2] + (road.R[p + 2] / h) * side * off; land.at(x, z, o); if (o.edge < -0.75 && o.edge > -50 && land.at(x, z, o).d < road.hw[i] + 0.3) continue; if (land.sea != null && o.h < land.sea + 1) continue; if (road.surf[i] === 3 && !T.city) continue; l.push({ x, y: o.h - 0.03, z, yaw: r() * 6.28, row: T.rows[Math.floor(r() * T.rows.length)], col: Math.floor(r() * 4), s: T.s[0] + r() * (T.s[1] - T.s[0]) }); } if (l.length) ticks.push({ far: await tufts(l, group, { look, engine }) }); }
    for (const [kind, share, lo, hi, a, b] of look.rocks ?? []) { const parts = kind === 'rocks' ? ['rock1', 'rock2', 'rock3', 'rock4'] : [kind], bins = parts.map(() => []), n = Math.round((road.length / 100) * share * q.trees), o = {}; for (let c = 0; c < n; c++) { const i = Math.floor(r() * road.n), p = i * 3, side = r() < 0.5 ? -1 : 1, s = lo + r() * r() * (hi - lo), off = road.hw[i] + 1 + a + s + r() * r() * (b - a), h = Math.hypot(road.R[p], road.R[p + 2]) || 1, x = road.P[p] + (road.R[p] / h) * side * off, z = road.P[p + 2] + (road.R[p + 2] / h) * side * off; land.at(x, z, o); if (o.edge < s * 1.6 + 0.3 || (land.sea != null && o.h < land.sea - 1)) continue; bins[Math.floor(r() * parts.length)].push(M(x, o.h - 0.22 * s, z, r() * 6.28, s, s * (0.8 + r() * 0.5), (r() - 0.5) * 0.4)); } for (let i = 0; i < parts.length; i++) await props(kind, parts[i], bins[i], group, look.rock ?? {}); }
    if (look.cliffs) { const bins = { cliffA: [], cliffB: [], cliffC: [] }, names = look.cliffKinds ?? ['cliffA', 'cliffB', 'cliffC'], o = {}; for (let s = 20; s < road.length - 20; s += 7 / look.cliffs) for (const side of [-1, 1]) { const i = Math.round(s), p = i * 3, h = Math.hypot(road.R[p], road.R[p + 2]) || 1, at = (d) => land.at(road.P[p] + (road.R[p] / h) * side * d, road.P[p + 2] + (road.R[p + 2] / h) * side * d, o), E = road.hw[i] + (side < 0 ? road.shL[i] : road.shR[i]), y0 = road.P[p + 1]; if (road.flags[i] & 8 || at(E + 9).edge < 5) continue; const rise = o.h - y0; if (rise < 3.2 || r() < 0.25) continue; const d = E + 4.2 + r() * 1.5, k = names[Math.floor(r() * names.length)], sc = Math.min(1.5, 0.5 + rise * 0.07) * (k === 'cliffB' ? 0.62 : 0.95), x = road.P[p] + (road.R[p] / h) * side * d, z = road.P[p + 2] + (road.R[p + 2] / h) * side * d; if (land.at(x, z, o).edge < 2.6) continue; bins[k].push(M(x, Math.min(o.h, y0 + 1) - 1.3 * sc, z, Math.atan2(-road.R[p] * side, -road.R[p + 2] * side) + (r() - 0.5) * 0.7 + (k === 'cliffB' ? Math.PI : 0), sc)); } for (const k in bins) await props(k, k, bins[k], group, look.rock ?? {}); }
  }
  if (look.wet) scene.traverse((o) => { if (o.isMesh && (o.parent === tarmac || o.userData.ground)) o.renderOrder = -3; }); let lamp = null; if (look.headlight) { lamp = new THREE.SpotLight('#fff0d8', 24, 85, 0.6, 0.75, 0.62); scene.add(lamp, lamp.target); }
  // small things are skipped once they would only be a few pixels tall
  const small = [], m4 = new THREE.Matrix4(); group.traverse((o) => { if (!o.isInstancedMesh || !o.castShadow || !o.count || o.userData.swap) return; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); o.getMatrixAt(0, m4); if (!o.boundingSphere) o.computeBoundingSphere(); small.push({ o, c: o.boundingSphere.center, d: o.boundingSphere.radius + Math.max(70, o.geometry.boundingSphere.radius * m4.getMaxScaleOnAxis() * (engine.level === 'high' ? 330 : 210)) }); }); let tick = 0;
  onstep(0.92); return { ctx, lamp, scene, group, road, land, sky, ticks, update(dt, eye, t) { if (tick++ % 5 === 0) for (const e of small) e.o.visible = e.c.distanceTo(eye) < e.d; swap(sets, eye, engine.level === 'high' ? 95 : engine.level === 'medium' ? 62 : 38); for (const k of ticks) { k.far?.(eye); k.step?.(dt, t, eye); } } };
}
export { positionWorld, positionLocal, fract, step, attribute, vnoise, max, abs, bump, toView, vec2, float };
