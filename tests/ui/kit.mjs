import { chromium } from 'playwright-core';
/** Opens the game in a hidden browser. kind: desktop, phone (sideways) or upright. Needs CHROME and a running server (PORT). */
export async function open(kind = 'desktop', { query = '', save, pad = false } = {}) {
  const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--disable-vulkan-surface', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const size = { desktop: [1280, 720], phone: [844, 390], upright: [390, 844] }[kind], touch = kind !== 'desktop', c = await b.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch }), p = await c.newPage(), errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); p.on('pageerror', (e) => errors.push((e.stack ?? String(e)).slice(0, 400)));
  if (save) await p.addInitScript((s) => { if (!localStorage.getItem('hairpin-save-1')) localStorage.setItem('hairpin-save-1', JSON.stringify(s)); }, save);
  if (pad) await p.addInitScript(() => { const g = (window.fakePad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); navigator.getGamepads = () => [g]; });
  await p.goto(`http://localhost:${process.env.PORT ?? 5277}/${query}`); await p.waitForFunction(() => window.game?.frame && !window.game.busy, null, { timeout: 30000 });
  const cdp = await c.newCDPSession(p), at = new Map(), send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...at].map(([id, [x, y]]) => ({ id, x, y })) });
  const ready = () => p.waitForFunction(() => window.game.state === 'run' && !window.game.busy, null, { timeout: 30000 });
  return { p, errors, ready, close: () => b.close(), size,
    finger: { down: (id, x, y) => { at.set(id, [x, y]); return send('touchStart'); }, move: (id, x, y) => { at.set(id, [x, y]); return send('touchMove'); }, up: async (id) => { if (!at.delete(id)) return; await send(at.size ? 'touchMove' : 'touchEnd'); } },
    /** Lets the machine drive the player's kart and jumps ahead. */
    autopilot: (seconds) => p.evaluate(async (s) => { const { run } = window.game.view, { Bot } = await import('/src/sim/bot.js'); run.bots[0] = new Bot(run.me, 0.9, 0, run); window.game.skip(s); }, seconds),
    /** WebGPU canvases are missing from headless screenshots: puts a copy of the frame behind the interface first. */
    async photo(path) { await p.evaluate(() => new Promise((done) => { const g = window.game; if (g.still) return done(); const r = g.engine.render; if (g.state === 'pause' || g.state === 'card') g.redraw = true; g.engine.render = function (dt) { r.call(this, dt); g.engine.render = r; g.paused = true; const c = document.getElementById('view'), u = c.toDataURL('image/jpeg', 0.9), i = new Image(); i.id = 'grab'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; c.after(i); i.src = u; i.decode().then(done, done); }; })); await p.screenshot({ path }); await p.evaluate(() => { window.game.paused = false; document.getElementById('grab')?.remove(); }); },
  };
}
export const RICH = { v: 1, stages: Object.fromEntries(['meadow', 'coast', 'hillstreet', 'splash', 'hairpins', 'maple', 'garage', 'oldtown'].map((id, i) => [id, { stars: [true, i % 2 === 0, i % 3 === 0], time: 58.2 + i, points: 3100 * (i + 1), place: 1 + (i % 3), ghost: null }])), toy: 'kart', livery: 1, last: 'maple', set: {} };
