/** h('button.big', { onclick }, 'Drive') builds an element. */
export function h(tag, props, ...kids) {
  if (typeof props !== 'object' || props === null || props instanceof Node || Array.isArray(props)) { kids.unshift(props); props = {}; }
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c !== undefined && c !== null && c !== false) e.append(c); return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, props = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; }
export const num = (n) => Math.round(n).toLocaleString('en-US');
/** Writes only when something changed, so the browser has nothing to lay out in most frames. */
export const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v; } };
export const flag = (e, name, on) => { const k = '_' + name; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(name, !!on); } };
export const attr = (e, name, v) => { const k = '$' + name; if (e[k] !== v) { e[k] = v; e.setAttribute(name, v); } };
export const css = (e, name, v) => { const k = '%' + name; if (e[k] !== v) { e[k] = v; e.style.setProperty(name, v); } };

const STAR = 'M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.2L12 18l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z';
export const cup = (on) => svg('svg', { viewBox: '0 0 24 24', class: `star cup${on ? ' on' : ''}`, 'aria-hidden': 'true' }, svg('path', { d: 'M7 3h10v2h4v2.6a4.6 4.6 0 0 1-4.3 4.6A5.2 5.2 0 0 1 13.4 15v2.6H17V21H7v-3.4h3.6V15a5.2 5.2 0 0 1-3.3-2.8A4.6 4.6 0 0 1 3 7.6V5h4z' }));
export const tick = () => svg('svg', { viewBox: '0 0 24 24', class: 'tick', 'aria-hidden': 'true' }, svg('path', { d: 'M4 13l5.5 5.5L20 7' }));
export const star = (on) => svg('svg', { viewBox: '0 0 24 24', class: on ? 'star on' : 'star', 'aria-hidden': 'true' }, svg('path', { d: STAR }));

/** The money of the game. */
export const coin = () => svg('svg', { viewBox: '0 0 24 24', class: 'coin', 'aria-hidden': 'true' }, svg('circle', { cx: 12, cy: 12, r: 10.5 }), svg('path', { d: 'M8.6 17V11a3.4 3.4 0 0 1 6.8 0v2.4M15.4 17.4l-3-3.9h6z' }));

/** Arrow that turns the way the road does, for the bend signs. */
export function bendPath(angle, dir) {
  const a = Math.min(angle, 5.2), r = a > 2.2 ? 9 : 13, pts = [[0, 26], [0, 6]]; let x = 0, y = 6, t = 0; const n = 24; for (let i = 0; i < n; i++) { t += a / n; x += Math.sin(t - a / n / 2) * r * (a / n); y -= Math.cos(t - a / n / 2) * r * (a / n); pts.push([x, y]); } const out = a > 2.2 ? 11 : 8; x += Math.sin(a) * out; y -= Math.cos(a) * out; pts.push([x, y]);
  const w = 7, tip = [x + Math.sin(a) * w, y - Math.cos(a) * w], nx = Math.cos(a) * w * 0.95, ny = Math.sin(a) * w * 0.95, all = [...pts, tip, [x + nx, y + ny], [x - nx, y - ny]], lo = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))], hi = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))], k = Math.min(1.25, 34 / Math.max(hi[0] - lo[0], hi[1] - lo[1])), cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  const f = (p) => `${((p[0] - cx) * k * dir + 24).toFixed(1)} ${((p[1] - cy) * k + 24).toFixed(1)}`; return { line: 'M' + pts.map(f).join('L'), head: `M${f(tip)}L${f([x + nx, y + ny])}L${f([x - nx, y - ny])}Z` };
}
/** The road seen from above, as on a map. */
export function planPath(road, size = 100, pad = 6) {
  const P = [], st = Math.max(2, Math.round(road.n / 260)); for (let i = 0; i < road.n; i += st) P.push([road.P[i * 3], road.P[i * 3 + 2]]); const a = Math.atan2(P.at(-1)[1] - P[0][1], P.at(-1)[0] - P[0][0]), c = Math.cos(Math.PI / 2 - a), s = Math.sin(Math.PI / 2 - a), Q = P.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  const X = Q.map((p) => p[0]), Y = Q.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), k = (size - pad * 2) / Math.max(x1 - x0, y1 - y0), at = ([x, y]) => [(x - (x0 + x1) / 2) * k + size / 2, (y - (y0 + y1) / 2) * k + size / 2]; return { d: 'M' + Q.map((p) => at(p).map((v) => v.toFixed(1)).join(' ')).join('L'), start: at(Q[0]), end: at(Q.at(-1)) };
}
