import * as THREE from 'three/webgpu';
import { texture, uv, vec2, vec3, vec4, float, mix, smoothstep, sin, fract, floor, dot, positionWorld, cameraPosition, cameraViewMatrix, normalWorldGeometry, normalize, abs, Fn, length, mrt, output, max } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = import.meta.env.BASE_URL + 'assets/', cache = new Map();
const used = new Map(); let round = 0;
const memo = (k, f) => { used.set(k, round); if (!cache.has(k)) cache.set(k, f().catch((e) => { cache.delete(k); throw e; })); return cache.get(k); };
let limit = 1024; export const setTexLimit = (n) => { if (n !== limit) { limit = n; for (const k of cache.keys()) if (k[0] === 't') cache.delete(k); } };

/** Call before loading a stage: frees the pictures that the last two stages did not need. */
export const nextStage = () => { round++; for (const [k, n] of used) if (k[0] === 't' && n < round - 1 && !k.startsWith('ttexprop_') && !k.startsWith('ttexrider')) { cache.get(k)?.then((t) => t.dispose()); cache.delete(k); used.delete(k); } };

export const loadTex = (name, { srgb = false, dir = "tex", wrap = true, mips = true, model = false } = {}) => memo("t" + dir + name, async () => {
  const res = await fetch(`${BASE}${dir}/${name}.webp`); if (!res.ok) throw new Error('missing picture ' + name); const blob = await res.blob(); let bmp = await createImageBitmap(blob, { imageOrientation: model ? "from-image" : "flipY", premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (dir === 'tex' && bmp.width > limit) { const k = limit / bmp.width, b = await createImageBitmap(blob, { imageOrientation: model ? "from-image" : "flipY", premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: limit, resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' }); bmp.close(); bmp = b; }
  const t = new THREE.Texture(bmp); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; } t.needsUpdate = true; return t;
});
/** Frees a picture that is not needed any more (suits that were only tried on). */
export const dropTex = (name) => { const k = 'ttex' + name; cache.get(k)?.then((t) => t.dispose()); cache.delete(k); used.delete(k); };
/** A scanned material: { c: colour, n: normal xy + roughness }. */
export const loadMat = async (key) => { const [c, n] = await Promise.all([loadTex(key + '_c', { srgb: true }), loadTex(key + '_n')]); return { c, n }; };
export const loadGLB = (n) => memo('g' + n, async () => { const g = await new GLTFLoader().loadAsync(`${BASE}models/${n}.glb`); const r = {}; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { o.geometry.applyMatrix4(o.matrixWorld); o.geometry.userData.shared = true; r[o.name] = o.geometry; } }); r.scene = g.scene; r.gltf = g; return r; });

export const hash21 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
export const vnoise = /*@__PURE__*/ Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(hash21(i), hash21(i.add(vec2(1, 0))), u.x), mix(hash21(i.add(vec2(0, 1))), hash21(i.add(vec2(1, 1))), u.x), u.y); });

/** Normal map on a surface without tangents: t and b are the world directions of u and v. */
export const bump = (xy, t, b, k = 1, n = normalWorldGeometry) => normalize(n.add(t.mul(xy.x.mul(2).sub(1).mul(k))).add(b.mul(xy.y.mul(2).sub(1).mul(k))));
export const toView = (n) => cameraViewMatrix.transformDirection(n).normalize();

/** Scan projected from the side onto steep ground. Returns colour, normal and roughness. */
export function sideways(m, size, nrm = normalWorldGeometry) {
  const p = positionWorld.div(size), w = abs(nrm).pow(vec3(4)).toVar(), s = w.x.add(w.z).add(0.0001), a = w.x.div(s), ux = vec2(p.z, p.y), uz = vec2(p.x, p.y);
  const cx = texture(m.c, ux), cz = texture(m.c, uz), nx = texture(m.n, ux), nz = texture(m.n, uz), xy = mix(nz.xyz, nx.xyz, a);
  const n = normalize(nrm.add(mix(vec3(1, 0, 0), vec3(0, 0, 1), a).mul(xy.x.mul(2).sub(1).mul(1.3))).add(vec3(0, 1, 0).mul(xy.y.mul(2).sub(1).mul(1.3)))); return { c: mix(cz.rgb, cx.rgb, a), n, r: xy.z };
}
export function flat(m, size, k = 1, at = positionWorld.xz) { const st = at.div(size), n = texture(m.n, st); return { c: texture(m.c, st).rgb, n: bump(n.xy, vec3(1, 0, 0), vec3(0, 0, 1), k), r: n.z }; }

export const std = (o = {}) => new THREE.MeshStandardNodeMaterial(o);
export const phys = (o = {}) => new THREE.MeshPhysicalNodeMaterial(o);
/** Leaves the picture sharp where this material is drawn (karts, riders). */
export const sharp = (m) => { m.mrtNode = mrt({ output, still: float(1) }); return m; };
/** See-through things in front of a kart: what lies behind them stays as sharp as it was. */
export const through = (m) => { m.mrtNode = mrt({ output, still: vec4(0) }); return m; };
export { THREE, texture, uv, vec2, vec3, vec4, float, mix, smoothstep, length, positionWorld, cameraPosition, max };
