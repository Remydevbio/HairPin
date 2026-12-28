// The rider's moves on every vehicle: CHROME=<browser> node tools/dev/poses.mjs <out folder> '{"stunt":1}' <name> [yaw,yaw] [vehicle ...]
import { open } from '../../tests/ui/kit.mjs';
const [out, state, name, yaws = '0.9,2.75', ...only] = process.argv.slice(2), g = await open('desktop'), { p } = g; try {
  await p.evaluate(() => { game.garage(); }); await p.waitForFunction(() => game.garageView?.toy); await p.evaluate(() => { document.querySelector('.spec').style.display = document.querySelector('.toys').style.display = document.querySelector('header').style.display = 'none'; });
  const ids = (await p.evaluate(async () => (await import('/src/data/toys.js')).TOYS.map((t) => t.id))).filter((x) => !only.length || only.includes(x)); for (const id of ids) for (const [i, yaw] of yaws.split(',').entries()) {
    await p.evaluate(async ([id, st, yaw]) => { const { toyOf } = await import('/src/data/toys.js'), v = game.garageView; v.demo = false; await v.show(toyOf(id), 0); v.spin = 0; v.yaw = yaw; v.k = { beta: 0, speed: 12, steerV: 0, brake: 0, tuck: 0, load: 1, air: false, boostT: 0, wob: 0, ...JSON.parse(st) }; await new Promise((r) => setTimeout(r, 350)); }, [id, state, +yaw]); await g.photo(`${out}/${name}-${String(await p.evaluate(async (id) => (await import('/src/data/toys.js')).TOYS.findIndex((t) => t.id === id), id)).padStart(2, '0')}${id}-${i}.png`);
  } console.log(name, g.errors.slice(0, 3).join('\n') || 'no errors');
} finally { await g.close(); }
