import { clamp } from '../sim/rng.js';

export const REST = 0.1; // the right thumb may tremble this much
const dead = (x, y, d = 0.09) => { const m = Math.hypot(x, y); if (m < d) return [0, 0]; const k = Math.min(1, (m - d) / (1 - d)) / m; return [x * k, y * k]; };
const TAP = 210, SPIN = 0.55;

/**
 * Two floating sticks for thumbs, any gamepad, or a keyboard: all end up as the same two sticks.
 * Left: x steers, up leans forward, down brakes or puts a foot out, up and quickly back pushes, or in the air flips. Right: sideways slides, down turns you round, a circle spins you, straight up is the stunt, a quick tap boosts. A quick tap on the left kicks the rival beside you.
 */
export class Input {
  constructor(surface) {
    this.surface = surface; this.keys = new Set(); this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.sticks = { L: null, R: null }; this.boosts = 0; this.kicks = 0; this.k = { sx: 0, sy: 0, dx: 0, dy: 0, spin: 0, way: 1 }; this.active = false; this.size = 1; this.padDown = []; this.on = {}; this.out = { steer: 0, lean: 0, dx: 0, dy: 0, boost: false, kick: false };
    const s = surface; s.style.touchAction = 'none'; s.addEventListener('pointerdown', (e) => this._down(e)); s.addEventListener('pointermove', (e) => this._move(e)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(n, (e) => this._up(e)); s.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => this._key(e)); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
  }
  clear() { this.keys.clear(); this.sticks.L = this.sticks.R = null; this.boosts = this.kicks = 0; Object.assign(this.k, { sx: 0, sy: 0, dx: 0, dy: 0, spin: 0 }); }
  /** How far a thumb travels for full tilt, in CSS pixels. */
  get radius() { return clamp(Math.min(innerWidth, innerHeight) * 0.165, 50, 88) * this.size; }
  _use(d) { if (this.device !== d) { this.device = d; this.on.device?.(d); } }
  _down(e) {
    if (!this.active) return; if (e.pointerType === 'mouse') { if (this.device === 'touch') this._use('keys'); return; } e.preventDefault(); this._use('touch'); const side = e.clientX < innerWidth / 2 ? 'L' : 'R'; if (this.sticks[side]) return; try { this.surface.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    this.sticks[side] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
  }
  _move(e) {
    for (const side of ['L', 'R']) { const s = this.sticks[side]; if (s?.id !== e.pointerId) continue; s.x = e.clientX; s.y = e.clientY; const dx = s.x - s.x0, dy = s.y - s.y0, m = Math.hypot(dx, dy), lim = this.radius * (side === 'L' ? 1.15 : 1.4); s.far = Math.max(s.far, m); if (m > lim) { const k = 1 - lim / m; s.x0 += dx * k; s.y0 += dy * k; } } // the stick comes along when the thumb wanders off
  }
  _up(e) { for (const side of ['L', 'R']) { const s = this.sticks[side]; if (s?.id !== e.pointerId) continue; if (performance.now() - s.t < TAP && s.far < this.radius * 0.28) { if (side === 'R') this.boosts++; else this.kicks++; } this.sticks[side] = null; } }
  _key(e) {
    if (e.target?.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (!e.repeat) this.on.key?.(e.code, e); if (!this.active) return; if (/^(Arrow|Space|Key[WASDQEX]|Shift)/.test(e.code)) { e.preventDefault(); this._use('keys'); } if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space') this.boosts++; if (e.code === 'KeyX') this.kicks++; if ((e.code === 'KeyQ' || e.code === 'KeyE') && !this.k.spin) { this.k.spin = SPIN; this.k.way = e.code === 'KeyE' ? 1 : -1; }
  }
  _pad() { for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.axes.length >= 2) return p; return null; }
  /** Menu buttons of the gamepad, once per press. */
  poll() { const p = this._pad(), now = p ? p.buttons.map((b) => b.pressed || b.value > 0.5) : []; if (p) { const [x, y] = p.axes; now[20] = y < -0.6; now[21] = y > 0.6; now[22] = x < -0.6; now[23] = x > 0.6; } now.forEach((v, i) => { if (v && !this.padDown[i]) { if (this.active && [0, 5, 7].includes(i)) this.boosts++; if (this.active && [1, 4].includes(i)) this.kicks++; this.on.pad?.(i); } }); this.padDown = now; return p; }
  read(dt) {
    const o = this.out, p = this.poll(), { k, keys } = this; let sx = 0, sy = 0, dx = 0, dy = 0;
    // keyboard: keys push the sticks gradually, so a short press is a small slide
    const has = (...c) => c.some((x) => keys.has(x)), tx = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0), ax = (has('ArrowRight') ? 1 : 0) - (has('ArrowLeft') ? 1 : 0), fine = has('ShiftLeft', 'ShiftRight') ? 0.68 : 1; k.sx += clamp(tx - k.sx, -dt * 7, dt * 7); const goal = ax * fine; for (let left = dt; left > 1e-6; left -= 1 / 60) { const h = Math.min(left, 1 / 60), grow = Math.sign(goal) === Math.sign(k.dx) || !k.dx ? (Math.abs(k.dx) < 0.5 ? 7 : 1.25) : 12; k.dx += clamp(goal - k.dx, -h * (goal ? grow : 9), h * (goal ? grow : 9)); } /* in small steps, so that one long frame does not jump past the slow half */ k.dy += clamp((has('ArrowDown') ? -1 : has('ArrowUp') ? 1 : 0) - k.dy, -dt * 12, dt * 12);
    sx = k.sx; k.sy = has('KeyS') ? (k.sy > -0.7 ? -0.7 : Math.max(-1, k.sy - dt * 1.1)) : has('KeyW') ? 1 : 0; sy = k.sy; dx = k.dx; dy = k.dy; if (dy < -0.5) dx *= 0.35; if (k.spin > 0) { k.spin = Math.max(0, k.spin - dt * (sy > 0 ? 1.4 : sy < 0 ? 0.72 : 1)); const a = (1 - k.spin / SPIN) * 2 * Math.PI * k.way; dx = k.spin ? Math.sin(a) : 0; dy = k.spin ? Math.cos(a) : 0; if (!k.spin) k.dx = 0; }
    if (p) { const [lx, ly] = dead(p.axes[0], p.axes[1], 0.12), [rx, ry] = dead(p.axes[2] ?? 0, p.axes[3] ?? 0, 0.12), lt = p.buttons[6]?.value ?? 0; if (Math.hypot(lx, ly) + Math.hypot(rx, ry) + lt > 0.2) this._use('pad'); if (this.device === 'pad') { sx = lx; sy = Math.abs(ly) > 0.35 ? -ly : 0; if (lt > 0.1) sy = -lt; dx = rx; dy = -ry; } }
    const { L, R } = this.sticks, r = this.radius; if (L) { [sx, sy] = dead((L.x - L.x0) / r, (L.y0 - L.y) / r); if (Math.abs(sy) < 0.45) sy = 0; const f = this._flick(L, r, dt); if (f) sy = f < 0 ? Math.min(sy, f) : Math.max(sy, f); } if (R) [dx, dy] = dead((R.x - R.x0) / r, (R.y0 - R.y) / r, REST); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    o.steer = clamp(Math.sign(sx) * Math.abs(sx) ** 1.35, -1, 1); o.lean = clamp(sy, -1, 1); o.dx = dx; o.dy = dy; o.boost = this.boosts > 0; o.kick = this.kicks > 0; this.boosts = this.kicks = 0; return o;
  }
  /** A quick stroke back from a forward lean is a short pull, even if the thumb stops in the middle; the other way round, a short push. The stick itself stays where it is. */
  _flick(L, r, dt) {
    const y = (L.y0 - L.y) / r; L.pull = Math.max(0, (L.pull ?? 0) - dt); L.hi = Math.max(y, (L.hi ?? 0) - dt * 1.5); if (L.hi > 0.5 && y < 0.42 && y < L.hi - 0.55) { L.hi = y; L.pull = 0.05; L.push = 0; }
    L.push = Math.max(0, (L.push ?? 0) - dt); L.lo = Math.min(y, (L.lo ?? 0) + dt * 1.5); if (L.lo < -0.5 && y > -0.3 && y > L.lo + 0.7) { L.lo = y; L.push = 0.05; L.pull = 0; } return L.pull > 0 ? -0.6 : L.push > 0 ? 0.6 : 0;
  }
  rumble(strong, ms = 120) { try { this._pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(strong * 0.7, 0, 1) }); if (this.device === 'touch' && strong > 0.45) navigator.vibrate?.(Math.round(ms * 0.3)); } catch { /* no motor */ } }
}
