// Draws the plan of every stage and reports roads that come too close: node tools/dev/plot.mjs out.svg [id ...]
import { writeFileSync } from 'node:fs';
import { STAGES } from '../../src/data/stages.js';
import { SCHOOL } from '../../src/data/school.js';
import { closest, tightest } from '../../src/sim/road.js';
const [out, ...ids] = process.argv.slice(2), list = [...STAGES, SCHOOL].filter((s) => !ids.length || ids.includes(s.id)), W = 300, cols = 5; let svg = '';
list.forEach((s, i) => {
  const r = s.road(), { P, n } = r; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let j = 0; j < n; j++) { a = Math.min(a, P[j * 3]); b = Math.max(b, P[j * 3]); c = Math.min(c, P[j * 3 + 2]); d = Math.max(d, P[j * 3 + 2]); }
  const k = (W - 40) / Math.max(b - a, d - c), x = (i % cols) * W + 20, y = Math.floor(i / cols) * W + 30; let p = ''; for (let j = 0; j < n; j += 2) p += `${j ? 'L' : 'M'}${(x + (P[j * 3] - a) * k).toFixed(1)} ${(y + (P[j * 3 + 2] - c) * k).toFixed(1)}`;
  const q = closest(r, 70), curl = Math.max(...r.curl); svg += `<path d="${p}" fill="none" stroke="#e33" stroke-width="${Math.max(1, 10 * k)}"/><circle cx="${x + (P[0] - a) * k}" cy="${y + (P[2] - c) * k}" r="4" fill="#0a0"/><text x="${x}" y="${y - 12}" font-size="13">${s.school ? '' : s.n + 1} ${s.name} ${r.length} m, -${r.drop.toFixed(0)} m</text>`;
  console.log(s.id.padEnd(11), String(r.length).padStart(5), 'm  drop', r.drop.toFixed(0).padStart(4), ' bends', String(r.corners.length).padStart(3), ' closest', q[0].toFixed(0).padStart(3), 'm at', q[1], q[2], 'dy', q[3].toFixed(1), tightest(r)[0] < 3 ? `  <-- TOO CLOSE at ${tightest(r).slice(1, 3)}` : '', curl ? 'pipe' : '');
});
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="${W * cols}" height="${W * Math.ceil(list.length / cols)}"><rect width="100%" height="100%" fill="#fff"/>${svg}</svg>`);
