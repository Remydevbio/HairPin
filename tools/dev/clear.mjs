// Looks for anything solid across the road (ground, poles, trees, walls) in the real game: PORT=5277 CHROME=... node tools/dev/clear.mjs [part/of] [id ...]
import { open } from '../../tests/ui/kit.mjs';
import { scan } from '../../tests/ui/clear.mjs';
const [part, ...ids] = process.argv.slice(2), [k, of] = /^\d+\/\d+$/.test(part ?? '') ? part.split('/').map(Number) : (part && ids.unshift(part), [0, 1]), g = await open('desktop'), { p } = g;
const all = await p.evaluate(async () => [...(await import('/src/data/stages.js')).STAGES.map((s) => s.id), 'school']), list = (ids.length ? ids : all).filter((_, i) => i % of === k); let bad = 0;
for (const id of list) {
  const out = await scan(p, id);
  const names = Object.keys(out); bad += names.length; console.log(id.padEnd(11), names.length ? names.map((w) => `${w}: ${out[w].slice(0, 9).map(([a, b, d, h]) => `${a}-${b} (d ${d}, h ${h})`).join(', ')}${out[w].length > 9 ? ` +${out[w].length - 9}` : ''}`).join('\n            ') : 'clear');
}
console.log(g.errors.join('\n') || 'no errors'); await g.close(); process.exitCode = bad ? 1 : 0;
