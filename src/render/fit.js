import FOLDS from '../data/folds.json';
import { smooth } from '../sim/rng.js';

/** How the wings of the bee make room in each seat: turned forwards, lifted (radians). */
export const WINGS = { trike: [0.1, 0.12], kart: [0.15, 0.15], soapbox: [0.62, 0.62], cart: [0, 0], chair: [0.85, 0.1], tub: [0.8, 0.5], luge: [0.95, -0.1], sofa: [0.3, 0.3], donut: [0, 0], skate: [0, 0] };
/** What is carried on the back, where a backrest is in the way: how far it hangs behind it (metres), and how flat it gets. */
const PACKS = { santa: { trike: [0, 0.62], kart: [0, 0.6], chair: [0.15, 0.9], sofa: [0, 0.75], tub: [0, 0.8] }, astro: { trike: [0, 0.8], kart: [0, 0.8], chair: [0, 0.6] }, dino: { trike: [0, 0.3], kart: [0, 0.15], chair: [0, 0.1], sofa: [0, 0.3], tub: [0, 0.3], luge: [0, 0.2], soapbox: [0, 0.3] } };
const HEM = 0.15, WAIST = 0.115, BACK = 0.1, rad = Math.PI / 180;

/** Bends every point and its normal: `f(x, y, z)` returns the new place and how far the normal turns up in the direction (dx, dz). */
function reshape(e, f) {
  const P = e.base.attributes.position.array, M = e.base.attributes.normal.array, { position, normal } = e.mesh.geometry.attributes, p = position.array, m = normal.array;
  for (let i = 0; i < P.length; i += 3) { const [x, y, z, a, dx, dz] = f(P[i], P[i + 1], P[i + 2]); p[i] = x; p[i + 1] = y; p[i + 2] = z; const c = Math.cos(a), s = Math.sin(a), out = M[i] * dx + M[i + 2] * dz, ny = M[i + 1], o = out * c - ny * s; m[i] = M[i] + (o - out) * dx; m[i + 1] = out * s + ny * c; m[i + 2] = M[i + 2] + (o - out) * dz; } position.needsUpdate = normal.needsUpdate = true;
}
/** Folds a skirt up round the waist and draws it in, in every direction as far as the seat asks for (tools/dev/folds.mjs). k: 1 in the seat, 0 spread out. */
export function foldSkirt(e, toy, k) {
  const [F, W] = FOLDS[toy], n = F.length; reshape(e, (x, y, z) => { const r = Math.hypot(x, z) || 1e-6, dx = x / r, dz = z / r, q0 = r - HEM; if (q0 <= 0) return [x, y, z, 0, dx, dz]; const u = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * n, i = Math.floor(u), mid = (l) => l[i % n] + (l[(i + 1) % n] - l[i % n]) * (u - i), w = 1 + (mid(W) / 100 - 1) * k, q = q0 * w, a = mid(F) * rad * k * smooth(0, 0.03, q0), c = Math.cos(a), s = Math.sin(a), h = Math.max(y - WAIST, -0.07 - 0.2 * (1 - k)) * w, R = HEM + q * c - h * s; return [R * dx, WAIST + q * s + h * c, R * dz, a, dx, dz]; });
}
/** Presses a load (or spikes) against the back, or hangs it behind the backrest; its straps stretch. */
export function fitPack(e, suit, toy, k) {
  const [push, flat] = PACKS[suit]?.[toy] ?? [0, 1]; reshape(e, (x, y, z) => { const q = -BACK - z; return [x, y, q > 0 ? -BACK - k * push * smooth(0, 0.05, q) - q * (1 + (flat - 1) * k) : z, 0, 0, 1]; });
}
