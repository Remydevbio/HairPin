// Pictures of the running game without a window. CHROME=<browser> node tools/dev/shot.mjs <out prefix> "<query>" <game second,...> [webgl] [phone] ["js:code to run first"]
import { chromium } from 'playwright-core';
const [out, query, times, ...f] = process.argv.slice(2), js = f.find((x) => x.startsWith('js:'))?.slice(3), phone = f.includes('phone'), port = process.env.PORT ?? 5277;
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--disable-vulkan-surface', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const c = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } }), p = await c.newPage(), errs = new Map(), note = (k) => errs.set(k, (errs.get(k) ?? 0) + 1);
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note(m.text().slice(0, 700)); }); p.on('pageerror', (e) => note('PAGE ' + (e.stack ?? e).slice(0, 700)));
await p.goto(`http://localhost:${port}/?${query}${f.includes('webgl') ? '&webgl' : ''}`); await p.waitForFunction(() => window.game && !window.game.busy, null, { timeout: 40000 }).catch((e) => note('LOAD ' + e.message.slice(0, 80)));
if (js) await p.evaluate(js).catch((e) => note('JS ' + e.message)); let t = 0;
for (const s of times.split(',').map(Number)) {
  await p.evaluate(async (d) => { const g = window.game; if (!g?.view) return; g.paused = true; g.skip(Math.max(0, d - 0.5)); g.fixed = 1 / 60; g.paused = false; const n = g.frames; while (g.frames < n + 30) await new Promise((r) => setTimeout(r, 10)); }, s - t).catch((e) => note('SKIP ' + e.message)); t = s;
  // WebGPU canvases are not composited in headless mode: copy the frame into an <img> below the interface
  await p.evaluate(() => new Promise((done) => { const g = window.game; if (!g?.engine || g.still) return done(); const r = g.engine.render; g.engine.render = function (dt) { r.call(this, dt); g.engine.render = r; g.paused = true; const c = document.getElementById('view'), u = c.toDataURL('image/jpeg', 0.93); let i = document.getElementById('grab'); if (!i) { i = new Image(); i.id = 'grab'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; c.after(i); } i.src = u; i.decode().then(done, done); }; }));
  await p.screenshot({ path: `${out}-${s}.png` }).catch((e) => note('SHOT ' + e.message)); await p.evaluate(() => { window.game.paused = false; document.getElementById('grab')?.remove(); });
}
console.log(out, JSON.stringify(await p.evaluate(async () => { const g = window.game; if (!g) return 'no game'; delete g.fixed; const a = g.frames, t0 = performance.now(); await new Promise((r) => setTimeout(r, 1200)); const i = g.engine.renderer.info; return { gpu: g.engine.backend, level: g.engine.level, fps: Math.round(((g.frames - a) / (performance.now() - t0)) * 1000), draws: i.render.drawCalls, tris: i.render.triangles, load: Math.round(g.loadMs) }; })));
for (const [k, n] of errs) console.log(`  [${n}x]`, k); await b.close();
