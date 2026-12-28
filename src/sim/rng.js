/** Small seeded generator (mulberry32): the same seed always builds the same mountain. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

/** Smooth value noise in two dimensions, -1..1, and a fractal sum of it. */
const H = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ s; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = H(xi, yi, s), b = H(xi + 1, yi, s), c = H(xi, yi + 1, s), d = H(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct, s = 0) { let a = 0.5, r = 0; for (let i = 0; i < oct; i++) { r += a * noise2(x, y, s + i * 101); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return r; }
/** Sharp crests, for mountains. */
export function ridged(x, y, oct, s = 0) { let a = 0.55, r = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise2(x, y, s + i * 101)); n *= n * w; w = Math.min(1, n * 1.8); r += n * a; x = x * 2.05 + 31.7; y = y * 2.05 + 11.3; a *= 0.5; } return r; }

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
