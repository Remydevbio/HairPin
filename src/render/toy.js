import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { screenCoordinate, attribute, uniform, vec2, vec3, vec4, float, mix, smoothstep, step, abs, fract, max, uv, texture, normalMap, positionGeometry, positionLocal, normalLocal, normalView, positionViewDirection, dot, clamp, time, sin, min, normalize, dFdx, dFdy, transformNormalToView, faceDirection } from 'three/tsl';
import { loadTex, dropTex, phys, sharp, vnoise } from './lib.js';
import RIGS from '../data/rigs.json';
import { clamp as cl, smooth, wrapPi } from '../sim/rng.js';
import { newPose, moveRider } from './poses.js';
import { Rider } from './rider.js';
import { wareOf } from '../data/shop.js';
import { placesOf, boardsOf, setSpots, lay } from './decals.js';
import { Tail, WAYS } from './tail.js';
import { WINGS, foldSkirt, fitPack } from './fit.js';

const files = new Map(), gltf = (n) => files.get(n) ?? files.set(n, new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models/${n}.glb`)).get(n);
/** Two paints per vehicle; suits follow them. */
export const LIVERIES = [['#e8420c', '#f6f1e4'], ['#1464c8', '#f4c20d'], ['#16a37a', '#11261f'], ['#f2b705', '#1a1a1c'], ['#c2185b', '#f5e9ef'], ['#6d3fd1', '#c9f031'], ['#f4f1ea', '#d61f26'], ['#101318', '#ff7a1a'], ['#7fd0e8', '#153a5b'], ['#3a5a2a', '#e9d8a6']];

/** All pieces of one moving part in a single mesh. What a corner is made of travels with it: tone (colour, paint 1 / second paint 2 / shoe 3), pbr (roughness, metal, glow, 1 cloth / 2 leather / 3 rubber), mark (place in the picture, 1 race number / 2 sticker / 3 cloth in the wind with how much it moves, open sky). */
function weld(node, id) {
  const pos = [], nor = [], col = [], pbr = [], mark = [], idx = [], at = node.position.clone(); node.traverse((m) => {
    if (!m.isMesh) return; const { position: P, normal: N, uv: U, _ao: O } = m.geometry.attributes, o = pos.length / 3, M = m.material, c = M.color, e = M.emissiveIntensity * Math.max(M.emissive.r, M.emissive.g, M.emissive.b), [a, b] = M.name.split('_'), type = a === 'plate' ? 1 : a === 'sticker' ? 2 : M.name.endsWith('_flow') ? 3 : 0, kind = { paint: 1, paint2: 2, shoe: 3 }[type % 3 ? b : a] ?? 0, made = b === 'cloth' ? 1 : b === 'leather' ? 2 : /rubber|sleeve/.test(a) ? 3 : 0;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b, kind); pbr.push(M.roughness, M.metalness, e, made); mark.push(type ? U.getX(i) : 0, type ? U.getY(i) : 0, type, O ? O.getX(i) : 1); } for (const i of m.geometry.index.array) idx.push(i + o);
  });
  const spot = lay({ pos, nor, col, pbr, mark }, idx, id ? placesOf(id, node.name) : [], at), g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['tone', col, 4], ['pbr', pbr, 4], ['mark', mark, 4], ['spot', spot, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(idx); g.computeBoundingSphere(); g.userData.shared = true; return { g, at };
}
const parts = new Map(); const loadParts = async (id) => { if (!parts.has(id)) { const { scene } = await gltf(id), r = {}; for (const n of [...scene.children]) r[n.name] = weld(n, id.startsWith('toy_') ? id.slice(4) : ''); parts.set(id, r); } return parts.get(id); };

/** Holes in a fine pattern: a cheap way to look through something solid. */
const sieve = (k) => fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189).fract().lessThan(k);
/** The one material of a vehicle: glossy paint, metal, cloth, leather and rubber, with dirt from the road and in the corners. */
async function paintMaterial(u, dirt, number, both) {
  const [weave, grain, wear, stick] = await Promise.all([loadTex('prop_weave'), loadTex('prop_grain'), loadTex('prop_wear'), loadTex('prop_stickers', { srgb: true, model: true, wrap: false })]), m = phys(), tone = attribute('tone', 'vec4'), q = attribute('pbr', 'vec4'), mark = attribute('mark', 'vec4'), k = tone.w, p = positionGeometry, one = step(0.5, k), two = step(1.5, k), shoe = step(2.5, k), is = (v, n) => step(n - 0.5, v).mul(step(v, n + 0.5));
  // pictures laid on from the side that faces the surface; their size on the screen comes from the place, so no seams
  const N = normalLocal, a = abs(N), ax = step(a.y, a.x).mul(step(a.z, a.x)), ay = ax.oneMinus().mul(step(a.z, a.y)), az = ax.add(ay).oneMinus(), pick = (v) => v.zy.mul(ax).add(v.xz.mul(ay)).add(v.xy.mul(az)), at = pick(p), gx = pick(dFdx(p)), gy = pick(dFdy(p)), lay = (t, s) => texture(t, at.mul(s)).grad(gx.mul(s), gy.mul(s));
  const cloth = is(q.w, 1), hide = is(q.w, 2), soft = cloth.add(hide), W = lay(weave, 15), G = lay(grain, 9), R = lay(wear, 2.2), low = smoothstep(0.75, 0.05, p.y), scratch = R.r.mul(R.g).mul(low.mul(0.75).add(0.25)).mul(min(u.dirt.mul(1.6), 1)), sky = mark.w;
  const s = p.z.sub(p.y.sub(0.4).mul(-0.5)), band = max(smoothstep(0.04, 0.035, abs(s.sub(0.02))), smoothstep(0.04, 0.035, abs(s.add(0.11)))).mul(step(p.y, 0.63)), toe = max(band, smoothstep(0.6, 0.605, p.z)).mul(shoe); // the skate's stripes and toe cap
  let c = mix(tone.rgb, u.a, one); c = mix(c, u.b, two.mul(shoe.oneMinus())); c = mix(c, mix(u.a, u.b, toe), shoe);
  const nt = texture(numberTex(number), vec2(mark.x, mark.y.oneMinus())), digit = nt.r.mul(is(mark.z, 1)), st = texture(stick, mark.xy); let glued = st.a.mul(is(mark.z, 2)); (u.digits ??= []).push(nt); c = mix(c, vec3(0.012, 0.012, 0.014), digit); 
  if (u.fit) { // the player's own stickers; what the factory put there makes room
    const sp = attribute('spot', 'vec3'), sel = (list) => list.reduce((sum, v, i) => sum.add(v.mul(is(sp.z, i + 1))), vec4(0)), cell = sel(u.cell), fit = sel(u.fit.map((f) => vec4(f, 0))), q2 = sp.xy.sub(0.5).mul(fit.xy).add(0.5), inside = step(0, q2.x).mul(step(q2.x, 1)).mul(step(0, q2.y)).mul(step(q2.y, 1)).mul(fit.z), scale = fit.xy.mul(cell.zw), own = texture(await loadTex('own_stickers', { srgb: true, model: true, wrap: false }), vec2(cell.x.add(q2.x.mul(cell.z)), cell.y.add(q2.y.oneMinus().mul(cell.w)))).grad(dFdx(sp.xy).mul(scale), dFdy(sp.xy).mul(scale)); glued = glued.mul(fit.z.oneMinus()); c = mix(mix(c, st.rgb, glued), own.rgb, own.a.mul(inside));
  } else c = mix(c, st.rgb, glued);
  const thread = mix(float(1), W.b.mul(0.62).add(0.5), cloth).mul(mix(float(1), G.b.mul(0.4).add(0.7), hide)), metal = q.y, bare = one.mul(soft.oneMinus()).mul(shoe.oneMinus());
  c = c.mul(thread).mul(R.g.sub(0.5).mul(0.12).add(1)); c = mix(c, c.mul(0.45).add(0.1), scratch.mul(0.5).mul(metal.oneMinus())); c = c.mul(smoothstep(0, 0.75, sky).mul(0.55).add(0.45));
  const road = smoothstep(0.46, 0.02, p.y).mul(R.g.mul(1.1).add(0.05)), crack = sky.oneMinus().pow(1.4).mul(R.g.mul(0.8).add(0.35)), grime = clamp(road.mul(0.62).add(crack.mul(0.5)).mul(u.dirt), 0, 0.85); m.colorNode = mix(c, vec3(...dirt), grime);
  m.roughnessNode = clamp(mix(q.x, 0.86, max(grime, soft.mul(0.7))).add(R.g.sub(0.5).mul(mix(0.1, 0.24, metal))).add(scratch.mul(0.25)).sub(R.b.sub(0.5).mul(0.06)), 0.05, 1); m.metalnessNode = metal.mul(grime.mul(0.9).oneMinus()); m.specularIntensityNode = mix(float(1), float(0.45), cloth);
  m.clearcoatNode = max(bare, is(mark.z, 1).mul(0.6)).mul(grime.mul(1.1).oneMinus()).mul(scratch.mul(0.7).oneMinus()).mul(u.gloss).clamp(0, 1); m.clearcoatRoughnessNode = R.g.mul(0.1).add(0.04).add(grime.mul(0.4));
  const d = W.xy.sub(0.5).mul(cloth.mul(0.9)).add(G.xy.sub(0.5).mul(hide.mul(0.7))), n = normalize(N.add(vec3(0, d.y, d.x).mul(ax)).add(vec3(d.x, 0, d.y).mul(ay)).add(vec3(d.x, d.y, 0).mul(az))), nv = transformNormalToView(n); m.normalNode = both ? nv.mul(faceDirection) : nv; m.aoNode = sky;
  if (u.wind) m.positionNode = positionLocal.add(vec3(sin(u.flap.add(p.z.mul(-15))).mul(0.55), sin(u.flap.mul(1.31).add(p.z.mul(-12)).add(p.x.mul(18))).mul(0.6), sin(u.flap.add(p.y.mul(8)).add(p.x.mul(3))).mul(0.8)).mul(is(mark.z, 3).mul(mark.x).mul(u.wind)));
  m.emissiveNode = c.mul(q.z).mul(u.lamp); m.maskNode = sieve(u.fade); return sharp(m);
}
/** Race numbers: white strokes on nothing, one small picture per number. */
const numbers = new Map(); function numberTex(n) { if (!numbers.has(n)) { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 192); x.font = 'italic 900 176px Overpass, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#00f'; x.lineWidth = 26; x.strokeText(n, 124, 108, 236); x.fillStyle = '#f00'; x.fillText(n, 124, 108, 236); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; numbers.set(n, t); } return numbers.get(n); }
/** Leather, gloves, boots and helmet in one: the picture holds how much of each colour a spot has; what is left is black. `_kind`: 0.2 leather, 1 lacquer.
 * A suit from the shop (u.own 1) brings its own colours, and in the fourth channel what it is made of: 1 cloth, 0.75 leather, 0.45 gloss, 0.1 metal. */
const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
async function suitMaterial(u, number) {
  const [ids, nrm] = await Promise.all([loadTex('rider_m', { model: true }), loadTex('rider_n', { model: true })]), m = phys(), i = texture(ids, uv()).rgb, n = texture(nrm, uv()), kind = attribute('_kind', 'float'), q = attribute('_num', 'vec2'), black = clamp(i.r.add(i.g).add(i.b).oneMinus(), 0, 1), hard = smoothstep(0.7, 0.9, kind), grain = vnoise(uv().mul(700)), dust = vnoise(uv().mul(26));
  const nt = texture(numberTex(number), vec2(q.x.mul(-0.5).add(0.5), q.y.mul(0.5).add(0.5))), on = step(abs(q.x), 1).mul(step(abs(q.y), 1)), digit = nt.r.mul(on), rim = nt.b.mul(on).mul(digit.oneMinus()); (u.digits ??= []).push(nt);
  const S = (u.costume = texture(blank, uv())), own = u.own, race = own.oneMinus(), made = S.a, metal = smoothstep(0.35, 0.15, made).mul(own), gloss = smoothstep(0.25, 0.42, made).mul(smoothstep(0.65, 0.5, made)).mul(own), cloth = smoothstep(0.8, 0.95, made).mul(own);
  let c = u.a.mul(i.r).add(u.b.mul(i.g)).add(u.pants.mul(i.b)).add(vec3(0.0125, 0.0125, 0.0145).mul(black)); c = mix(c, S.rgb, own); c = mix(c, vec3(0.012, 0.012, 0.014), rim.mul(race)); c = mix(c, mix(u.b, u.ink, own), digit.mul(mix(float(1), u.num, own))); m.colorNode = c.mul(n.b.mul(0.7).add(0.3)).mul(mix(grain.mul(0.14).add(dust.mul(0.12)).add(0.87), float(1), hard));
  const visor = black.mul(hard), r0 = mix(mix(float(0.54), float(0.68), black).add(grain.sub(0.5).mul(0.16)).sub(kind.mul(0.1)), mix(float(0.3), float(0.07), visor), hard), r1 = mix(mix(mix(float(0.27), float(0.24), smoothstep(0.2, 0.4, made)), float(0.55), smoothstep(0.5, 0.7, made)), float(0.88), cloth).add(grain.sub(0.5).mul(0.1)); m.roughnessNode = mix(r0, mix(r1, float(0.07), visor), own); m.metalnessNode = metal.mul(visor.oneMinus());
  m.normalNode = normalMap(vec3(mix(n.xy, vec2(0.5), cloth.mul(0.35)), 1), vec2(1)); m.clearcoatNode = mix(hard.mul(0.9), max(gloss.mul(0.85), visor), own); m.clearcoatRoughness = 0.05; m.specularIntensityNode = mix(mix(float(0.75), float(1), hard), mix(float(1), float(0.4), cloth), own); m.emissiveNode = S.rgb.mul(smoothstep(0.35, 0.6, S.g)).mul(own).mul(u.shine); m.maskNode = sieve(u.fade); return sharp(m);
}

/** How the left hand holds on: where the hand points, where the palm faces, how closed it is. */
const BAR = [[-0.05, -0.32, 1], [0, -1, -0.3], 1], WHEEL = [[-0.12, -0.35, 1], [-1, 0, 0], 1], HOLD = { trike: BAR, kart: WHEEL, soapbox: WHEEL, cart: BAR, chair: [[0, -0.12, 1], [0, -1, 0], 0.62], tub: [[0.8, -0.3, 0.55], [-0.25, -1, 0], 0.8], luge: BAR, sofa: WHEEL, donut: [[0.4, -0.9, 0.15], [-0.9, -0.4, 0], 1], skate: BAR };
const V = (a) => new THREE.Vector3(...(a ?? [0, 0, 0]));
const a1 = V(), a2 = V(), a2v = V(), qt = new THREE.Quaternion();

/** How a cape lies at rest: its angle to clear the back of the vehicle, how far down it bends over the edge, and the angle behind. Measured on the models. */
const CAPE = { trike: [0.68, 0.3, 0.06], kart: [0.92, 0.22, 0.06], soapbox: [1.2, 0.44, 0.96], cart: [0.62, 0.66, 0.06], chair: [1.5, 0.22, 0.1], tub: [1.62, 0.32, 0.26], luge: [1.42, 0.8, 1.42], sofa: [1.02, 0.33, 0.24], donut: [0.42, 0.5, 0.1], skate: [0.4, 0.6, 0.1] };
/** Bends cloth that hangs from its hinge: from `at` metres on it turns by `by`. */
function fold(e, at, by) {
  const P = e.base.attributes.position.array, N = e.base.attributes.normal.array, { position: p, normal: n } = e.mesh.geometry.attributes, q = p.array, m = n.array; e.by = by;
  for (let i = 0; i < P.length; i += 3) { const a = by * smooth(at - 0.06, at + 0.06, -P[i + 1]), c = Math.cos(a), s = Math.sin(a), y = P[i + 1] + at, z = P[i + 2]; q[i + 1] = y * c - z * s - at; q[i + 2] = y * s + z * c; m[i + 1] = N[i + 1] * c - N[i + 2] * s; m[i + 2] = N[i + 1] * s + N[i + 2] * c; } p.needsUpdate = n.needsUpdate = true;
}
/** Vehicle with rider. `root` sits on the road; `body` is what leans on it. */
export class Toy {
  static async make(spec, livery = 0, o = {}) {
    const t = new Toy(), rig = (t.rig = RIGS[spec.id]), P = await loadParts('toy_' + spec.id), [a, b] = LIVERIES[livery % LIVERIES.length], u = (t.u = { a: uniform(new THREE.Color(a)), b: uniform(new THREE.Color(b)), pants: uniform(new THREE.Color(b).lerp(new THREE.Color('#15161a'), 0.94)), fade: uniform(1), dirt: uniform(o.dirt ?? 0.6), gloss: uniform(1), lamp: uniform(1), own: uniform(0), num: uniform(0), ink: uniform(new THREE.Color(0)), shine: uniform(0), digits: [], cell: [0, 1, 2, 3].map(() => uniform(new THREE.Vector4())), fit: [0, 1, 2, 3].map(() => uniform(new THREE.Vector3(1, 1, 0))) }); t.spec = spec; t.root = new THREE.Group(); t.body = new THREE.Group(); t.root.add(t.body); t.number = o.number ?? 7; const tub = spec.id === 'tub', mat = (t.mat = await paintMaterial(u, o.mud ?? [0.13, 0.11, 0.085], t.number, tub)); t.parts = {}; if (tub) mat.side = THREE.DoubleSide; // a thin shell, seen from both sides
    for (const n in P) { const m = new THREE.Mesh(P[n].g, mat); m.position.copy(P[n].at); m.castShadow = m.receiveShadow = true; t.parts[n] = m; m.userData.at = P[n].at; m.userData.r = Math.max(0.03, P[n].at.y); t.body.add(m); }
    if (t.parts.steer && t.parts.wF) { t.parts.wF.position.sub(t.parts.steer.position); t.parts.steer.add(t.parts.wF); }
    const trike = spec.id === 'trike'; t.axis = V(rig.wheel ? [0, Math.cos(0.8), -Math.sin(0.8)] : trike ? [0, 0.88, -0.47] : [0, 1, 0]).normalize(); t.suit = await suitMaterial(u, t.number); t.rider = new Rider((await gltf('rider')).scene, t.suit); t.body.add(t.rider.root); t.s = { steer: 0, roll: 0, pitch: 0, lat: 0, latV: 0, dive: 0, bob: 0, bobV: 0, yaw: 0, look: 0, tuck: 0, spin: 0, wave: 0 }; t.a = { grip: { L: V(rig.gripL), R: V(rig.gripR) }, ankle: { L: V(rig.footL), R: V(rig.footR) }, dir: { L: V(), R: V() }, face: { L: V(), R: V() }, shut: { L: 1, R: 1 }, hips: V(rig.hips) }; t.p = newPose(); t.zero = newPose(); if (o.wear) await t.dress(o.wear); t.update(0.016, null); return t;
  }
  /** The player's number, and stickers on the bodywork: { number, back, side, front }. */
  mark(m = {}) {
    if (m.number !== undefined) for (const n of this.u.digits) n.value = numberTex(m.number); setSpots(this.u, this.spec.id, m);
    for (const part in this.parts) for (const b of (this.boards ??= {})[part] ??= boardsOf(this.spec.id, part, this.parts[part].userData.at)) { if (m[b.spot] && !b.mesh) { b.mesh = new THREE.Mesh(b.g, this.mat); b.mesh.castShadow = b.mesh.receiveShadow = true; this.parts[part].add(b.mesh); } if (b.mesh) b.mesh.visible = !!m[b.spot]; }
  }
  /** Puts on what was bought in the shop. The race helmet makes room for most hats. */
  async dress({ hat = '', suit = '' }) {
    const jobs = []; if ((this.has ??= {}).hat !== hat) { this.has.hat = hat; jobs.push(this._hat(wareOf('hat', hat), hat)); } if (this.has.suit !== suit) { this.has.suit = suit; jobs.push(this._suit(wareOf('suit', suit), suit)); } await Promise.all(jobs);
  }
  _cloth() { return (this.cloth ??= paintMaterial((this.w = { ...this.u, digits: null, fit: null, dirt: uniform(0), lamp: uniform(1), wind: uniform(0.01), flap: uniform(0) }), [0, 0, 0], this.number, false)); }
  _piece(p, mat) { const m = new THREE.Mesh(p.g, mat); m.position.copy(p.at); m.castShadow = m.receiveShadow = true; return m; }
  async _hat(o, id) {
    const [P, mat] = o ? await Promise.all([loadParts(o.key), this._cloth()]) : []; if (this.has.hat !== id) return; const { rider } = this; rider.hat.clear(); rider.helmet(!o || o.over); this.worn = o; this.top = null; if (!o) return;
    this.top = new THREE.Group(); rider.hat.add(this.top); for (const n in P) { const m = this._piece(P[n], mat); if (n === 'spin') this.whirl = m; this.top.add(m); }
  }
  /** Colours from a picture; capes, shells and tails hang on the bone they are named after. `_fly`: hangs down and lifts in the wind; `_tail`: bends round the seat; `_wingL`, `_wingR`: turn at their root; `_pack`: makes room for a backrest. */
  async _suit(o, id) {
    const [tex, P, mat] = o ? await Promise.all([loadTex(o.key, { srgb: true, model: true }), o.parts && loadParts(o.key), o.parts && this._cloth()]) : []; if (this.has.suit !== id) return; const { u, rider } = this, old = this.clad; this.clad = o; u.costume.value = tex ?? blank; u.own.value = o ? 1 : 0; u.num.value = o?.ink ? 1 : 0; if (o?.ink) u.ink.value.set(o.ink); u.shine.value = o?.glow ?? 0; if (old && this.solo) dropTex(old.key);
    this._strip(); this.extra = Object.entries(P ?? {}).map(([n, p]) => {
      const [bone, kind = ''] = n.split('_'); if (kind === 'tail') { const tail = new Tail(p, mat, WAYS[this.spec.id], this.rig.hips); rider.root.add(tail.root); return { g: tail.root, bone, kind, tail }; }
      const g = new THREE.Group(), skirt = id === 'ballet' && bone === 'hips', spikes = id === 'dino' && bone === 'chest', soft = skirt || spikes || kind === 'fly' || kind === 'pack', free = kind === 'fly' || kind.startsWith('wing'), mesh = this._piece({ g: soft ? p.g.clone() : p.g, at: free ? V() : p.at }, mat); if (soft) mesh.geometry.userData = {}; g.add(mesh); rider.root.add(g); return { g, bone, mesh, kind: skirt ? 'skirt' : spikes ? 'spikes' : kind, soft, at: p.at, base: p.g, by: kind === 'fly' ? 0 : -1, suit: id };
    });
  }
  _strip() { for (const e of this.extra ?? []) { e.g.removeFromParent(); if (e.soft) e.mesh.geometry.dispose(); e.tail?.dispose(); } this.extra = null; }
  colors(livery) { const [a, b] = LIVERIES[livery % LIVERIES.length]; this.u.a.value.set(a); this.u.b.value.set(b); this.u.pants.value.set(b).lerp(new THREE.Color('#15161a'), 0.94); }
  /** k: kart from the simulation (or null for a parked one), rough: how much the ground shakes it. */
  update(dt, k, { rough = 0, cheer = 0 } = {}) {
    const { s, rig, parts, spec } = this, e = (r) => 1 - Math.exp(-r * dt), beta = k ? wrapPi(k.beta) : 0, V0 = k ? k.speed : 0, ab = Math.abs(beta), slide = Math.sin(cl(beta, -1.57, 1.57)), st = k ? k.steerV : 0, against = k?.against ?? 0, front = ab < 1.9 ? beta : 0; this.t = (this.t ?? 0) + dt;
    s.steer += (cl(front, -0.62, 0.62) * (0.7 + 0.45 * against) * smooth(2, 8, V0) - st * 0.3 * (1 - smooth(0.2, 0.8, ab)) - s.steer) * e(12); s.spin += (V0 * Math.cos(beta) * dt);
    const lat = cl(-slide * 0.9 * (1 - 0.6 * against) + st * 0.55 * (1 - Math.abs(slide)), -1, 1) * smooth(3, 13, V0); s.latV += ((lat - s.lat) * 90 - s.latV * 13) * dt; s.lat += s.latV * dt; const thrust = k?.boostT > 0 ? 1 : 0; s.dive += ((k ? k.brake : 0) * 0.5 - thrust * 0.35 - s.dive) * e(6); s.tuck += ((k ? k.tuck : 0) - s.tuck) * e(7);
    const load = k ? (k.air ? 0.2 : cl(k.load, 0.4, 2.2)) : 1; s.bobV += ((1 - load) * 0.05 * 160 - s.bob * 160 - s.bobV * 15) * dt; s.bob = cl(s.bob + s.bobV * dt, -0.07, 0.09); const jit = rough * smooth(3, 22, V0), j1 = Math.sin(this.t * 97) * jit, j2 = Math.sin(this.t * 71 + 1) * jit; if (k?.wob > 0) s.latV += Math.sin(this.t * 40) * k.wob * 26 * dt;
    // the frame leans out of the bend on its tyres
    const heavy = 1 / Math.sqrt(spec.weight), soft = spec.id === 'donut' ? 0.6 : 1; this.body.rotation.set(s.dive * 0.035 * heavy + j2 * 0.004, 0, s.lat * -0.05 * heavy * soft + j1 * 0.006); if (spec.id === 'luge' && k?.stunt > 0) this.body.rotation.z -= smooth(0, 1, k.stunt) * (Math.sin(this.t * 2.1) * 0.018 + st * 0.05); this.body.position.y = Math.max(-0.02, s.bob * -0.12) + Math.abs(j1) * 0.006; if (spec.id === 'donut' || spec.id === 'chair') this.body.position.y += Math.abs(j2) * 0.008;
    for (const n in parts) { const p = parts[n]; if (n[0] === 'w') p.rotation.set((s.spin / p.userData.r) % 6.2832, n[1] === 'F' && n !== 'wF' ? cl(s.steer, -0.5, 0.5) : 0, 0, 'YXZ'); else if (n[0] === 'c') { const shake = Math.sin(this.t * 38 + p.position.x * 20) * 0.09 * jit; p.rotation.y += wrapPi((V0 > 0.6 ? beta : 0) + shake - p.rotation.y) * e(18); } }
    const turn = cl(s.steer * (rig.turn ?? 0) * 1.6, -(rig.wheel ? 1.25 : 0.62), rig.wheel ? 1.25 : 0.62); if (parts.steer) parts.steer.quaternion.setFromAxisAngle(this.axis, turn);
    const A = this.a, lean = rig.lean + s.tuck * (rig.lean < -0.6 ? -0.12 : 0.42) - s.dive * 0.22, side = s.lat, luge = spec.id === 'luge'; s.look += (cl(beta * 0.75 - st * 0.3, -1.05, 1.05) - s.look) * e(9); s.yaw += (cl(beta * 0.28, -0.3, 0.3) - s.yaw) * e(7);
    A.hips.fromArray(rig.hips); A.hips.x += side * -0.035; A.hips.y += Math.max(-0.012, s.bob * 0.55) + 0.004 * j1; for (const sd of 'LR') { const g = A.grip[sd].fromArray(rig['grip' + sd]), sg = sd === 'L' ? 1 : -1; if (rig.hands === 'steer' && parts.steer) g.sub(parts.steer.position).applyQuaternion(parts.steer.quaternion).add(parts.steer.position); const f = A.ankle[sd].fromArray(rig['foot' + sd]); if (rig.feet === 'steer') f.sub(parts.steer.position).applyQuaternion(parts.steer.quaternion).add(parts.steer.position); if (spec.id === 'chair') { f.x += side * 0.1; f.y += Math.sin(this.t * 3 + sg) * 0.015 + Math.max(0, s.bob); } const [hd, hf, hg] = HOLD[spec.id]; A.dir[sd].set(sg * hd[0], hd[1], hd[2]).normalize(); A.face[sd].set(sg * hf[0], hf[1], hf[2]); A.shut[sd] = hg; if (rig.hands === 'steer' && parts.steer) { qt.identity().slerp(parts.steer.quaternion, rig.wheel ? 0.7 : 1); A.dir[sd].applyQuaternion(qt); A.face[sd].applyQuaternion(qt); } if (cheer > 0 && (sd === 'R' || cheer > 1)) { const c = Math.min(1, cheer); g.lerp(a1.set(sg * 0.42, rig.hips[1] + (luge ? 0.66 : 1.02) + Math.sin(this.t * 9) * 0.05, rig.hips[2] + (luge ? -0.34 : 0.12)), c); A.dir[sd].lerp(a2.set(sg * 0.2, 1, 0.1), c).normalize(); A.face[sd].multiplyScalar(1 - c); } }
    const p = this.p, roll = side * 0.34 * (luge ? 0.25 : 1) + j1 * 0.01, toe = rig.toe ?? 0.45, z = this.zero; for (const n in z) { if (typeof z[n] === 'number') p[n] = z[n]; else for (let i = 0; i < 3; i++) p[n][i] = z[n][i]; }
    A.hips.toArray(p.hips); p.hip[0] = lean * 0.72; p.hip[1] = s.yaw * 0.4; p.hip[2] = roll * 0.5; p.chest[0] = lean * 1.12; p.chest[1] = s.yaw; p.chest[2] = roll; p.head[0] = cl(lean * 0.35 + s.tuck * 0.12, -0.32, 0.4) + j2 * 0.012; p.head[1] = s.look; p.head[2] = roll * -0.35; for (const sd of 'LR') { A.grip[sd].toArray(p['hand' + sd]); A.dir[sd].toArray(p['palm' + sd]); A.face[sd].toArray(p['face' + sd]); p['grip' + sd] = A.shut[sd]; A.ankle[sd].toArray(p['foot' + sd]); p['toe' + sd] = toe; if (spec.id === 'kart') p['knee' + sd][0] *= 2.6; if (spec.id === 'trike') p['knee' + sd][0] *= 1.6; if (spec.id === 'cart' || spec.id === 'soapbox') p['elbow' + sd][1] = spec.id === 'cart' ? 0.1 : 0.5; }
    if (k) moveRider(p, spec.id, spec.how, k, s, this.t, spec.wide); if (spec.id === 'chair') parts.body.rotation.y = smooth(0, 0.7, k?.stunt ?? 0) * Math.PI / 2; this.rider.pose(p); this._wear(dt, V0, jit, beta, k?.stunt ?? 0, k?.bail ?? 0);
  }
  /** Hats wobble a little, cloth flies, propellers spin. A rider who sits down sits on coat tails and belt ends. */
  _wear(dt, V0, jit, beta, stunt, bail) {
    if (!this.top && !this.extra?.length) return; const { s, w, worn } = this, { D, J } = this.rider, k = worn?.loose ?? 0, [a0, edge, a2] = CAPE[this.spec.id], fast = 0.12 + 1.22 * smooth(2, 17, V0), out = smooth(0.2, 0.8, stunt), up = Math.max(a0, fast) * (1 - out) + Math.max(fast, 1.5) * out; s.bend = (s.bend ?? a2 - a0) + ((a2 - a0) * (1 - smooth(1, 8, V0)) * (1 - out) - (s.bend ?? a2 - a0)) * (1 - Math.exp(-5 * dt)); s.fly = (s.fly ?? up) + (up - (s.fly ?? up)) * (1 - Math.exp(-4 * dt)); s.out = (s.out ?? 0) + (cl(beta, -1.3, 1.3) * smooth(3, 10, V0) - (s.out ?? 0)) * (1 - Math.exp(-7 * dt));
    // clear of the seat: 0 in it, 1 in the air or beside it. What had to make room for the seat then takes its own shape
    const id = this.spec.id, loose = Math.max(WAYS[id].seated ? 0 : smooth(0.15, 0.85, stunt), smooth(0, 0.5, bail)), lie = this.rig.lean * 1.12 - 2 * Math.atan2(D.chest.x, D.chest.w), spread = Math.max(loose, smooth(0.1, 0.3, J.hips.distanceTo(a2v.fromArray(this.rig.hips))) * (WAYS[id].seated ? 1 - out : 1));
    for (const e of this.extra ?? []) {
      if (e.tail) { e.tail.update(dt, this.rider, { t: this.t, V0, out: s.out, loose }); continue; } e.g.position.copy(J[e.bone]);
      if (e.kind === 'fly') { if (e.bone === 'hips') { e.g.scale.y = Math.max(0.01, loose); e.g.visible = loose > 0.02; } else { if (id === 'soapbox') e.g.scale.y = 1 - 0.99 * out; if (Math.abs(e.by - s.bend) > 0.004) fold(e, edge, s.bend); } e.g.position.add(a1.copy(e.at).applyQuaternion(D[e.bone])); e.g.rotation.set(s.fly + Math.sin(this.t * 7) * 0.03 * smooth(2, 12, V0), -s.out, 0, 'YXZ'); continue; }
      e.g.quaternion.copy(D[e.bone]); if (e.kind.startsWith('wing')) { const side = e.kind === 'wingL' ? 1 : -1, [turn, lift] = WINGS[id], k = 1 - loose; e.g.position.add(a1.copy(e.at).applyQuaternion(D[e.bone])); e.g.rotateY(-side * turn * k); e.g.rotateZ(side * (lift * k + Math.sin(this.t * 34) * 0.035 * smooth(4, 16, V0))); }
      else if (e.soft) { const k = Math.round((1 - spread) * (e.kind === 'spikes' ? smooth(0.03, 0.2, lie) : 1) * 20) / 20; if (k !== e.by) { e.by = k; if (e.kind === 'skirt') foldSkirt(e, id, k); else fitPack(e, e.suit, id, k); } }
    } w.flap.value = (w.flap.value + dt * (3 + Math.min(V0, 30) * 0.75)) % 628.3; w.wind.value = 0.012 + 0.035 * smooth(1, 16, V0); if (!this.top) return; this.top.rotation.set(cl(s.bobV * -0.05, -0.1, 0.1) * k + Math.sin(this.t * 31) * 0.012 * jit * k, 0, cl(s.latV * 0.035, -0.12, 0.12) * k); if (worn.spin) this.whirl.rotation.y = (this.whirl.rotation.y + dt * (worn.spin[0] + worn.spin[1] * V0) * 6.283) % 6.283;
  }
  dispose() { this._strip(); for (const k in this.boards ?? {}) for (const b of this.boards[k]) b.g.dispose(); this.mat.dispose(); this.suit.dispose(); this.cloth?.then((m) => m.dispose()); }
}
export { dot, fract, time, sin, normalLocal, normalView, positionViewDirection };
