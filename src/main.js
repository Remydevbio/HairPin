import '@fontsource/overpass/latin-400.css';
import '@fontsource/overpass/latin-700.css';
import '@fontsource/overpass/latin-900.css';
import './ui/style.css';
import { Engine } from './render/engine.js';
import { Game } from './game/game.js';
import { setTexLimit } from './render/lib.js';
import { clean } from './game/save.js';

const q = new URLSearchParams(location.search), root = document.getElementById('ui');
// ?stage=maple shows a stage with the machine driving, without menus (for pictures and tests): toy, rivals, q (quality), hud
const demo = q.get('stage'); if (demo) document.documentElement.classList.add('demo'); if (demo && !q.has('hud')) document.documentElement.classList.add('bare');
let saved = 'auto'; try { saved = clean(JSON.parse(localStorage.getItem('hairpin-save-1') ?? 'null')).set.quality; } catch { /* no storage here */ }
// The graphics device can die (driver reset, phone asleep). WebGPU restarts on WebGL 2. In the menus the page reloads quietly, at most every ten seconds.
// During a run everything stops and the player is told.
const GL = 'hairpin-webgl', AT = 'hairpin-lost', read = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* no storage here */ } return read(k) === v; };
const lost = (game, backend) => {
  if (backend === 'WebGPU' && write(GL, '1')) return location.reload();
  const busy = game?.state === 'run' || game?.state === 'pause', now = String(Date.now()); if (!busy && now - (read(AT) ?? 0) > 10000 && write(AT, now)) return location.reload();
  if (game) { if (game.state === 'run') game.pause(); game.paused = true; } if (document.getElementById('lost')) return;
  const b = Object.assign(document.createElement('div'), { id: 'lost' }), go = Object.assign(document.createElement('button'), { type: 'button', className: 'main', textContent: 'Reload', onclick: () => location.reload() });
  b.append(Object.assign(document.createElement('p'), { textContent: 'The graphics driver stopped. Your stars are saved.' }), go); document.body.append(b); go.focus();
};
try {
  const engine = new Engine(); engine.onlost = (backend) => lost(window.game, backend); await engine.init(document.getElementById('view'), q.get('q') ?? (demo ? 'high' : saved), q.has('webgl') || read(GL) === '1'); setTexLimit(engine.q.tex); await Promise.all(['400', '700', '900'].map((w) => document.fonts.load(`${w} 20px Overpass`))).catch(() => {});
  const game = (window.game = new Game(engine, root, demo ? { bot: true, toy: q.get('toy') ?? 'trike', rivals: +(q.get('rivals') ?? 7), run: { bot: true, show: true, orbit: false, seed: 1 } } : {}));
  if (demo) game.start(demo); else { game.home(); document.getElementById('boot')?.remove(); }
  if (demo) document.getElementById('boot')?.remove(); let last = performance.now(); engine.renderer.setAnimationLoop((t) => { const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; if (!game.paused) game.frame(game.fixed ?? dt); });
} catch (e) { console.error(e); const b = document.getElementById('boot'); if (b) b.textContent = 'This browser cannot show 3D graphics. Please update it, or turn on hardware acceleration.'; }
