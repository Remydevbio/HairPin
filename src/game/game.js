import { full } from '../ui/full.js';
import { RunView } from './runView.js';
import { GarageView } from './garageView.js';
import { Save } from './save.js';
import { Input } from '../input/input.js';
import { Sound } from '../audio/audio.js';
import { Hud } from '../ui/hud.js';
import { Screens } from '../ui/screens.js';
import { h, flag } from '../ui/dom.js';
import { STAGES, stageOf, behind } from '../data/stages.js';
import { TOYS, toyOf } from '../data/toys.js';
import { VIEWS } from '../render/cam.js';
import { nextStage, setTexLimit } from '../render/lib.js';
import { starsOf } from '../data/goals.js';
import { LESSONS } from '../data/school.js';
import { Recorder, Ghost } from '../sim/ghost.js';
import { F_TUNNEL } from '../sim/road.js';
import PAR from '../data/par.json';

/** Ties everything together: which screen is up, which run is on, what is saved. */
export class Game {
  constructor(engine, root, opts = {}) {
    this.engine = engine; this.opts = opts; this.save = new Save(opts.store); this.sound = new Sound(); this.pad = h('div.pad'); this.input = new Input(this.pad); this.hud = new Hud(this.input); this.screens = new Screens(this); this.state = 'home'; this.frames = 0; this.busy = false; this.paused = false; this.loadMs = 0; this.heat = 0;
    this.stop = h('button.stop', { type: 'button', 'aria-label': 'Pause', onclick: () => this.pause() }); root.append(this.pad, this.hud.el, this.stop, this.screens.el); this.hud.oncount = (go) => this.sound.count(go);
    this.input.on.key = (c, e) => this._key(c, e); this.input.on.pad = (i) => this._pad(i); this.input.on.device = (d) => { document.documentElement.dataset.device = d; }; document.documentElement.dataset.device = this.input.device; for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => this.sound.wake(), { passive: true });
    full.watch((own) => { this.screens.fullChanged(); if (!full.on && !own && this.state === 'run') this.pause(); }); // Escape or the back gesture: stop the run too
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'run') this.pause(); this.sound.ctx?.suspend(); } else if (this.sound.ctx) this.sound.wake(); }); for (const k of ['sound', 'music', 'stick']) this.apply(k); engine.onquality = () => setTexLimit(engine.q.tex);
  }
  /** Nothing moves on the canvas: menus over a still picture. */
  get still() { return !this.view && !this.garageView; }
  apply(k) { const s = this.save.data.set; if (k === 'sound' || k === 'music') { this.sound.vol = s.sound; this.sound.music = s.music; this.sound.levels(); } else if (k === 'stick') this.input.size = s.stick; else if (k === 'quality') { this.engine.setQuality(s.quality); this.redraw = true; } else if (this.view) { if (k === 'view') this.view.cam.mode = s.view; if (k === 'shake') this.view.shake = s.shake; if (k === 'assist') this.view.run.me.assist = s.assist; if (k === 'drift') this.view.run.me.feel(s.drift); this.redraw = true; } }
  _state(s) { this.state = s; this.input.active = s === 'run'; if (s !== 'run') this.input.clear(); flag(this.stop, 'on', s === 'run'); document.documentElement.dataset.state = s; }
  _drop() { this.view?.dispose(); this.view = null; this.garageView?.dispose(); this.garageView = null; this.engine.scene = null; this.hud.end(); this.sound.quiet(); }
  home() { this._drop(); this._state('home'); this.screens.pick = null; this.screens.home(); }
  async garage(page = 'garage') { if (this.garageView) return this.screens[page](this.garageView); this._drop(); this._state('garage'); const v = new GarageView(this.engine); this.busy = true; await v.load(); this.busy = false; if (this.state !== 'garage') return v.dispose(); this.garageView = v; this.screens[page](v); }

  async start(id, o = {}) {
    if (this.busy) return; this.busy = true; const s = stageOf(id), d = this.save.data, mine = this.save.of(s.id); this._drop(); this._state('load'); this.screens.loading(s); await new Promise((r) => setTimeout(r, 30)); const t0 = performance.now(); let ghost = null; if (!s.school && d.mode === 'ghost' && mine.ghost && !this.opts.bot) try { ghost = new Ghost(mine.ghost); } catch { ghost = null; }
    const toy = this.opts.toy ?? (toyOf(d.toy).stars <= this.save.stars ? d.toy : 'trike'); nextStage();
    try { const v = new RunView(this.engine, { stage: s, toy, livery: d.livery, wear: d.wear, marks: d.marks, rivals: s.school ? s.rivals : this.opts.rivals ?? (d.mode === 'ghost' ? 0 : s.rivals), lesson: o.lesson ?? 0, assist: d.set.assist, drift: d.set.drift, level: d.set.level, shake: d.set.shake, view: d.set.view, seed: o.seed ?? 1 + Math.floor(Math.random() * 1e6), ghost, ...this.opts.run }); v.onevent = (e) => this._event(e); await v.load((p) => this.screens.progress(p)); this.view = v; } catch (e) { console.error(e); this.busy = false; this._state('home'); this.screens.failed('The connection may have dropped. Your progress is safe.'); return; }
    this.rec = new Recorder(toy); this.hud.begin(this.view.run, { par: PAR[s.id] ?? { time: 0, points: 0 }, ghost, teach: s.school || mine.time ? -1 : s.n }); this.over = 0; this.slow = 1; this.heat = 0; this.loadMs = performance.now() - t0; this.view.warm(); this.view.cam.first = true; this.engine.cut = true; this.fresh = true; this.busy = false; this.screens.hide(); this._state('run'); navigator.wakeLock?.request('screen').then((w) => (this.lock = w), () => {});
  }
  again() { const { school } = this.view.run; if (!school) return this.start(this.view.run.stage.id); this.resume(); school.again(); }
  /** Driving school: the road stands still while the card is up. */
  _card(e) {
    if (this.opts.bot) return; const { run } = this.view, { school } = run, was = this.done; this.done = ''; this.slow = e.jump ? 0 : 1; if (e.jump) this.sound.quiet(); this._state('card'); this.hud.update(0); this.hud.hush();
    this.screens.lesson({ i: e.i, tries: e.tries, why: school.why, done: was, toy: run.me.toy, go: () => this._go(), skip: e.i < LESSONS.length - 1 && (() => { this._go(); school.skip(); }), list: () => { this._drop(); this._state('home'); this.screens.school(); } });
  }
  _go() { this.screens.hide(); this._state('run'); this.slow = 0.12; this.fresh = true; }
  pause() { if (this.state !== 'run' || this.over) return; this._state('pause'); this.sound.quiet(); this.screens.pause({ resume: () => this.resume(), again: () => this.again(), home: () => this.home(), school: this.view.run.school && { skip: this.view.run.school.i < LESSONS.length - 1 && (() => { this.resume(); this.view.run.school.skip(); }) } }); }
  resume() { this.screens.hide(); this._state('run'); this.fresh = true; }

  _event(e) {
    if (e.type === 'lesson') { this.hud.event(e); this._card(e); return; } if (e.type === 'passed') { const l = LESSONS[e.i]; this.done = l.name; if (!this.opts.bot) this.save.learn(l.id); }
    const { run } = this.view; this.hud.event(e); if (!this._far(e, run)) this.sound.event(e, run.score.mult); if (e.type === 'hit') this.input.rumble(Math.min(1, e.hard / 10), 200); else if (e.type === 'land') this.input.rumble(Math.min(0.8, e.thump / 12), 130); else if (e.type === 'exit' || e.type === 'flow') this.input.rumble(0.35, 160); else if (e.type === 'knock' && !e.by) this.input.rumble(0.4, 90); else if (e.type === 'strike' && (!e.by || !e.on)) this.input.rumble(e.on ? 0.5 : 0.9, e.on ? 110 : 240);
    if (e.type === 'finish' && run.school) { this.over = 0.001; this.sum = { school: true, home: () => this.home() }; } else if (e.type === 'finish') { if (!this.opts.bot) this.save.earn(run.purse); const s = run.stage, r = run.result, stars = starsOf(s, PAR[s.id], r), was = this.save.stars, shut = STAGES.filter((q) => !this.save.isOpen(q)), race = run.karts.length > 4, fresh = this.opts.bot ? { time: false, points: false } : this.save.record(s.id, { ...r, place: race ? r.place : 0 }, stars, this.rec.pack(r.time)), now = this.save.stars, opened = [...shut.filter((q) => this.save.isOpen(q)), ...TOYS.filter((q) => q.stars > was && q.stars <= now)].map((q) => q.name), key = behind(s), gate = race && key && shut.includes(key) ? { name: key.name, place: key.top.place, ok: r.place <= key.top.place } : null; this.over = 0.001; this.sum = { run, stars, fresh, par: PAR[s.id], opened, gate, again: () => this.again(), next: (id) => this.start(id), home: () => this.home() }; }
  }
  /** Knocks among the others: heard only when they happen close to you. */
  _far(e, run) { const who = e.type === 'bump' ? run.karts[e.a] : e.type === 'knock' ? run.karts[e.by] : e.type === 'strike' && e.on ? run.karts[e.by] : null; return !!who && who !== run.me && Math.abs(who.s - run.me.s) > 14; }
  frame(dt) {
    this.frames++; if (this.busy) return; if (this.garageView) { this.input.poll(); this.garageView.frame(dt); return; } if (!this.view) { this.input.poll(); return; }
    const { view, sound } = this, { run } = view; if (this.state === 'pause') { this.input.poll(); if (this.redraw || this.size !== this.engine.size) { this.redraw = false; view.frame(0); } this.size = this.engine.size; return; } if (this.fresh) { this.fresh = false; dt = Math.min(dt, 1 / 60); }
    if (this.state === 'card') { this.input.poll(); if (this.slow > 0) { this.slow = Math.max(0, this.slow - dt * 2.6); if (!this.slow) sound.quiet(); view.frame(dt * this.slow); } else if (this.redraw || this.size !== this.engine.size) { this.redraw = false; view.frame(0); } this.size = this.engine.size; return; } if (this.slow < 1) { this.slow = Math.min(1, this.slow + dt * 1.8); dt *= this.slow; } this.size = this.engine.size;
    if (this.state === 'run') { const inp = this.input.read(dt), old = run.inputs[0]; if (!this.opts.run?.bot) { inp.boost ||= old.boost; inp.kick ||= old.kick; view.frame(dt, inp); } else view.frame(dt); if (this.state === 'card') return; if (!run.me.done) while (this.rec.t <= run.time) this.rec.step(run); } else { this.input.poll(); view.frame(dt); }
    const sky = view.world.ctx; if (sky.thunder) { sound.thunder(sky.thunder); sky.thunder = 0; } this.hud.update(dt); this.heat += ((run.phase === 'go' ? Math.min(1, (run.score.mult - 1) / 5 + run.me.speed / 90) : 0.1) - this.heat) * Math.min(1, dt * 0.9); sound.drive(run.me, { covered: run.road.has(run.me.s, F_TUNNEL) ? 1 : 0 }); sound.tick(this.heat, run.stage.n, true);
    if (this.state === 'done') this.screens.refresh(); if (this.over) { this.over += dt; if (this.over > 2.3 && this.state === 'run') { this._state('done'); this.hud.end(); if (this.sum.school) this.screens.diploma(this.sum); else this.screens.results(this.sum); } }
  }
  /** Runs ahead without drawing (for tests and pictures). */
  skip(s) { const { run } = this.view; for (let i = 0; i < s * 120; i++) run.step(); run.log.length = 0; this.view.cam.first = true; this.engine.cut = true; }

  _key(c, e) {
    if (c === 'KeyF') { this.screens.toggleFull(); return; }
    if (this.state === 'run') { if (c === 'Escape' || c === 'KeyP') this.pause(); else if (c === 'KeyR' && !this.over) this.again(); else if (c === 'KeyC') this._camera(); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[c]; if (dir && this.screens.name) { if (e.target?.type === 'range' && dir[0]) return; e.preventDefault(); this.screens.move(...dir); } else if (c === 'Escape') this._back();
  }
  nextView() { const s = this.save.data.set; s.view = (s.view + 1) % VIEWS.length; this.save.write(); this.apply('view'); if (this.view) this.view.cam.first = true; }
  _camera() { this.nextView(); const s = this.save.data.set; this.hud.word(`Camera: ${VIEWS[s.view].name.toLowerCase()}`); }
  _back() { const n = this.screens.name; if (n === 'garage' || n === 'shop' || n === 'marks' || n === 'results') this.home(); else if (n && n !== 'home' && n !== 'loading') this.screens.back?.(); }
  _pad(i) {
    this.input._use('pad'); if (this.state === 'run') { if (i === 9) this.pause(); else if (i === 8 && !this.over) this.again(); else if (i === 2) this._camera(); return; }
    const dir = { 14: [-1, 0], 15: [1, 0], 12: [0, -1], 13: [0, 1], 22: [-1, 0], 23: [1, 0], 20: [0, -1], 21: [0, 1] }[i]; if (dir) this.screens.move(...dir); else if (i === 0) { const a = document.activeElement; if (this.screens.el.contains(a)) a.click(); else this.screens.move(0, 1); } else if (i === 1) this._back(); else if (i === 9 && this.state === 'pause') this.resume();
  }
}
