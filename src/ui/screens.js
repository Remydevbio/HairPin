import { h, svg, num, star, cup, planPath, tick, coin } from './dom.js';
import { full } from './full.js';
import { VERSION, renew } from './version.js';
import { STAGES, stageOf, behind } from '../data/stages.js';
import { LESSONS, SCHOOL, words } from '../data/school.js';
import { thumbsShow } from './thumbs.js';
import { TOYS, toyOf } from '../data/toys.js';
import { LIVERIES } from '../render/toy.js';
import { SHELVES, shelfOf } from '../data/shop.js';
import { VIEWS } from '../render/cam.js';
import { feelOf } from '../sim/kart.js';
import { clock, goalState } from '../data/goals.js';
import { PLACE } from './hud.js';
import { firsts } from '../data/unlock.js';
import PAR from '../data/par.json';
const pic = (id, small) => `${import.meta.env.BASE_URL}assets/shots/${id}${small ? '_s' : ''}.webp`;
const ware = (o) => `${import.meta.env.BASE_URL}assets/shop/${o.key}.webp`;
const logo = () => h('div.logo', { 'aria-label': 'Hairpin' }, h('span', 'Hairpin'), svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, svg('path', { d: 'M12 40V20a11 11 0 0 1 22 0v8', class: 'line' }), svg('path', { d: 'M34 39L26 27h16z', class: 'head' })));

/** Every menu. They only read the save and call back into the game. */
export class Screens {
  constructor(game) { this.game = game; this.el = h('div.screens'); this.name = null; }
  get save() { return this.game.save; }
  _show(name, ...kids) { this.name = name; this.el.className = `screens on ${name}`; this.el.replaceChildren(...kids.filter(Boolean)); this.el.scrollTop = 0; const f = this.el.querySelector('[data-first]'); if (f && this.game.input.device !== 'touch') f.focus({ preventScroll: true }); }
  hide() { this.name = null; this.el.className = 'screens'; this.el.replaceChildren(); }
  open(s) { return this.save.isOpen(s); }
  btn(label, fn, o = {}) { return h(`button${o.cls ? '.' + o.cls : ''}`, { type: 'button', 'data-first': o.first, disabled: o.disabled, 'aria-pressed': o.pressed === undefined ? undefined : String(o.pressed), 'aria-label': o.aria, onclick: () => { this.game.sound.wake(); this.game.sound.click(); fn(); } }, label); }

  /** Full screen button: `icon` for the corner of the stage menu, words elsewhere. */
  _full(icon) {
    if (full.installed) return false; const b = this.btn(icon ? [svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', {}))] : '', () => this.toggleFull(), { cls: icon ? 'full.icon' : 'full' }); this._fullText(b); return b;
  }
  _fullText(b) { const t = full.on ? 'Leave full screen' : 'Full screen', p = b.querySelector('path'); if (p) { p.setAttribute('d', full.on ? 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6' : 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6'); b.setAttribute('aria-label', t); b.title = `${t} (F)`; } else b.textContent = t; }
  async toggleFull() {
    if (full.can && (await full.toggle())) return; const { game } = this; if (game.state === 'run') return game.hud.word('No full screen here'); if (this.name === 'notice') return; const kids = [...this.el.childNodes], { name, back } = this;
    this._show('notice', h('section.sheet', h('h1', 'Full screen'), h('p', full.why()), h('div.go', this.btn('OK', () => this.back(), { cls: 'main', first: true })))); this.back = () => { this._show(name, ...kids); this.back = back; };
  }
  /** Keeps every button true when full screen ends by itself. */
  fullChanged() { for (const b of this.el.querySelectorAll('button.full')) this._fullText(b); }

  home(id = this.save.data.last) {
    const { save, game } = this, s = stageOf(id), free = this.open(s), key = behind(s); this.stage = s; const best = save.of(s.id), par = PAR[s.id], road = s.road(), plan = planPath(road), drop = Math.round(road.P[1] - road.P[road.n * 3 - 2]);
    const line = (i, text, mine) => h('li', star(best.stars[i]), h('span', text), mine && h('small', mine)), ghost = save.data.mode === 'ghost';
    const card = (q) => { const ok = this.open(q), b = save.of(q.id), c = h(`button.card${ok ? '' : '.shut'}`, { type: 'button', 'aria-label': ok ? q.name : `${q.name}, locked`, 'aria-current': q === s ? 'true' : undefined, onclick: () => { if (q === this.stage) return ok && game.start(q.id); game.sound.wake(); game.sound.click(); this.keep = this.strip.scrollLeft; this.home(q.id); } }, h('img', { src: pic(q.id, true), alt: '', loading: 'lazy', width: 240, height: 135 }), h('span.n', String(q.n + 1)), ok ? h('span.stars', b.stars.map((x) => star(x))) : h('span.lock', save.stars < q.need && [star(true), String(q.need)], !save.placed(q) && [cup(true), q.top.place === 1 ? 'Win' : `Top ${q.top.place}`])); return c; };
    const better = (q) => { const p = save.of(q).place; return p ? `best ${PLACE[p - 1]}` : ''; }, goto = !free && (!save.placed(s) && this.open(stageOf(s.top.id)) ? stageOf(s.top.id) : STAGES.find((q) => this.open(q) && !save.of(q.id).stars.every(Boolean)) ?? STAGES[0]);
    const strip = (this.strip = h('nav.strip', { 'aria-label': 'Stages' }, STAGES.map(card)));
    this._show('home', h('img.back', { src: pic(s.id), alt: '' }), h('header', logo(), h('div.tools', h('span.count', h('span', star(true), `${save.stars}/${STAGES.length * 3}`), h('span', coin(), num(save.data.coins))), this.btn(['Garage', h('span.name', ': ', h('b', toyOf(save.data.toy).name))], () => game.garage()), this.btn('Shop', () => game.garage('shop')), this.btn('School', () => this.school()), this.btn('Controls', () => this.controls(() => this.home())), this.btn('Settings', () => this.settings(() => this.home())), this._full(true))),
      h('main', h('section.about', h('div.km', h('span', 'Stage'), h('b', String(s.n + 1))), h('h1', s.name), h('p.where', `${s.place}, ${num(s.alt)} m. ${(road.length / 1000).toFixed(1)} km down, ${drop} m of drop.`), free ? h('ul.tasks', line(0, `Finish in ${clock(par.time)}`, best.time ? `best ${clock(best.time)}` : ''), line(1, `Score ${num(par.points)}`, best.points ? `best ${num(best.points)}` : ''), line(2, s.goal[2]), key && !this.open(key) && h('li.key', cup(save.placed(key)), h('span', `${firsts(key.top.place)} for ${key.name}`), h('small', ghost ? 'only against rivals' : better(s.id)))) : h('ul.tasks.shut', h('li', star(save.stars >= s.need), h('span', `Collect ${s.need} stars`), h('small', `you have ${save.stars}`)), s.top && h('li', cup(save.placed(s)), h('span', `${firsts(s.top.place)} on ${stageOf(s.top.id).name}`), h('small', better(s.top.id)))),
        !free ? h('div.go', this.btn(`Go to ${goto.name}`, () => { this.home(goto.id); }, { cls: 'main', first: true })) : h('div.go', this.btn('Drive', () => game.start(s.id), { cls: 'main', first: true }), !Object.keys(save.data.stages).length ? this.btn(save.data.school.length ? 'Driving school' : 'New here? Driving school', () => this.school()) : h('div.switch', { role: 'group', 'aria-label': 'Against' }, this.btn(`${s.rivals} rivals`, () => { save.data.mode = 'race'; save.write(); this.home(s.id); }, { pressed: !ghost }), this.btn('Own best', () => { save.data.mode = 'ghost'; save.write(); this.home(s.id); }, { pressed: ghost })))),
      h('figure.plan', { 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 100 100' }, svg('path', { d: plan.d, class: 'case' }), svg('path', { d: plan.d, class: 'way' }), svg('circle', { cx: plan.start[0], cy: plan.start[1], r: 2.6, class: 'from' }), svg('rect', { x: plan.end[0] - 2.3, y: plan.end[1] - 2.3, width: 4.6, height: 4.6, class: 'to' })))), strip);
    const cur = strip.children[s.n]; if (this.keep !== undefined) strip.scrollLeft = this.keep; this.keep = undefined; const l = cur.offsetLeft - strip.offsetLeft, w = strip.clientWidth; if (l < strip.scrollLeft + 20 || l + cur.offsetWidth > strip.scrollLeft + w - 20) strip.scrollLeft = l - w / 2 + cur.offsetWidth / 2;
    if (free) save.data.last = s.id; save.write();
  }

  loading(s) { this._show('loading', h('img.back', { src: pic(s.id), alt: '' }), h('div.load', h('h1', s.name), h('p', s.tip), h('div.bar', (this.bar = h('i'))))); }
  progress(p) { if (this.name === 'loading') this.bar.style.transform = `scaleX(${p})`; }

  garage(view) {
    const { save, game } = this, d = save.data, stat = (n, v) => h('div.stat', h('dt', n), h('dd', h('i', { style: `width:${Math.round(Math.min(1, Math.max(0.08, v)) * 100)}%` }))), cur = this.pick ?? toyOf(d.toy), ok = save.stars >= cur.stars;
    const list = h('nav.toys', { 'aria-label': 'Vehicles' }, TOYS.map((t) => h('button', { type: 'button', 'aria-current': t === cur ? 'true' : undefined, 'data-first': t === cur, onclick: () => { game.sound.click(); this.keep = list.scrollTop + list.scrollLeft; this.pick = t; if (save.stars >= t.stars) { d.toy = t.id; save.write(); } this.garage(view); } }, h('span', t.name), save.stars < t.stars ? h('small', star(true), String(t.stars)) : t.id === d.toy && h('small', 'in use'))));
    view.focus = null; this._show('garage', h('header', h('h2', 'Garage'), h('div.tools', this.btn('Shop', () => this.shop(view)), this.btn('Done', () => { this.pick = null; game.home(); }))), h('div.turn', { 'aria-hidden': 'true' }), list,
      h('section.spec', h('h1', cur.name), h('p', cur.note), h('p.stunt', 'Stunt: ', h('b', cur.stunt.name)), !ok && h('p.need', `Opens with ${cur.stars} stars. You have ${save.stars}.`), h('dl', stat('Top speed', (0.00262 - cur.drag) / 0.00098), stat('Grip', (cur.grip - 0.6) / 0.55), stat('Slide pull', (cur.drift - 0.82) / 0.32), stat('Quick tail', (cur.agility - 0.5) / 1.2), stat('Calm', (cur.steady - 0.55) / 0.72), stat('Weight', cur.weight / 2.4)), h('div.paint', { role: 'group', 'aria-label': 'Colours' }, LIVERIES.map(([a, b], i) => h('button', { type: 'button', 'aria-label': `Colours ${i + 1}`, 'aria-pressed': String(i === d.livery), style: `--a:${a};--b:${b}`, onclick: () => { d.livery = i; save.write(); game.sound.click(); this.garage(view); } })))));
    list.scrollTop = this.keep ?? 0; list.scrollLeft = this.keep ?? 0; this._turn(view); view.show(cur, d.livery, d.wear);
  }
  _turn(view) { const turn = this.el.querySelector('.turn'); let x = null; turn.addEventListener('pointerdown', (e) => { x = e.clientX; turn.setPointerCapture(e.pointerId); }); turn.addEventListener('pointermove', (e) => { if (x !== null) { view.drag(e.clientX - x); x = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) turn.addEventListener(n, () => (x = null)); }

  /** Everything can be tried on; only what is paid for stays on. */
  shop(view, kind = this.shelf ?? 'hat') {
    const { save, game } = this, d = save.data, shelf = shelfOf(kind), all = [shelf.own, ...shelf.goods], worn = all.find((o) => o.id === d.wear[kind]) ?? shelf.own, same = this.shelf === kind && this.name === 'shop', cur = (same && all.find((o) => o.id === this.trying)) || worn, mine = save.has(cur), short = cur.price - d.coins; this.shelf = kind; this.trying = cur.id;
    const at = same ? this.el.querySelector('.wares') : null, keep = at && [at.scrollLeft, at.scrollTop], again = (o) => { this.trying = o?.id ?? this.trying; this.shop(view, kind); };
    const take = () => { if (!save.buy(cur)) return; game.sound.event({ type: 'bought' }); view.cheer(); again(); };
    const list = h('nav.wares', { 'aria-label': shelf.name }, all.map((o) => h('button', { type: 'button', 'aria-current': o === cur ? 'true' : undefined, 'data-first': o === cur, onclick: () => { game.sound.wake(); game.sound.click(); if (save.has(o)) save.wear(o); again(o); } }, h('img', { src: ware(o), alt: '', width: 160, height: 160, loading: 'lazy' }), h('span', o.name), o === worn ? h('small.on', 'Worn') : save.has(o) ? h('small', 'Yours') : h('small.price', coin(), num(o.price)))));
    this._show('shop', h('header', h('h2', 'Shop'), h('div.tools', h('span.count', h('span', coin(), num(d.coins))), this.btn('Garage', () => this.garage(view)), this.btn('Done', () => game.home()))), h('div.turn', { 'aria-hidden': 'true' }), SHELVES.length > 1 && h('div.switch.shelves', { role: 'group', 'aria-label': 'Shelves' }, SHELVES.map((s) => this.btn(s.name, () => this.shop(view, s.kind), { pressed: s === shelf }))), list,
      h('section.spec', h('h1', cur.name), h('p', cur.note), !mine && short > 0 && h('p.need', `${num(short)} more coins and it is yours.`), h('div.go', mine ? h('p.worn', tick(), 'You are wearing this.') : this.btn(['Buy for ', coin(), num(cur.price)], take, { cls: 'main', disabled: short > 0 }))));
    if (keep) [list.scrollLeft, list.scrollTop] = keep; else { const c = list.querySelector('[aria-current]'); list.scrollTop = c.offsetTop - list.clientHeight / 2 + 60; list.scrollLeft = c.offsetLeft - list.clientWidth / 2 + 60; } view.focus = kind; this._turn(view); view.show(toyOf(d.toy), d.livery, { ...d.wear, [kind]: cur.id });
  }

  results(o) {
    const { run, stars, fresh, par, opened, gate } = o, r = run.result, s = run.stage, g = goalState(s.goal, r.stats, true), next = STAGES[s.n + 1], race = run.karts.length > 1, task = (i, text, got) => h(`li${stars[i] ? '.won' : ''}`, { style: `--i:${i}` }, star(stars[i]), h('span', text), h('b', got));
    const board = race && h('ol.board'); this.board = board && { el: board, run, seen: -1 }; this.refresh();
    this._show('results', h('section.sheet', h('h1', race ? `${PLACE[r.place - 1]} at ${s.name}` : s.name), h('ul.tasks', task(0, `Finish in ${clock(par.time)}`, [clock(r.time), fresh.time && h('em', 'best')]), task(1, `Score ${num(par.points)}`, [num(r.points), fresh.points && h('em', 'best')]), task(2, s.goal[2], s.goal[0] === 'nofall' ? (g.ok ? 'clean' : `${g.have} ${g.have === 1 ? 'hit' : 'hits'}`) : `${g.have}/${g.need}`), gate && h(`li.key${gate.ok ? '.won' : ''}`, { style: '--i:3' }, cup(gate.ok), h('span', `${firsts(gate.place)} for ${gate.name}`), h('b', PLACE[r.place - 1])), run.coins.length > 0 && h('li.got', { style: '--i:3' }, coin(), h('span', 'Coins'), h('b', `+${r.coins}`, h('small', `${num(this.save.data.coins)} in all`)))), board, opened.length > 0 && h('p.opened', `Now open: ${opened.join(', ')}`),
      h('div.go', next && this.open(next) ? this.btn(`Next: ${next.name}`, () => o.next(next.id), { cls: 'main', first: true }) : this.btn('Again', o.again, { cls: 'main', first: true }), next && this.open(next) && this.btn('Again', o.again), this.btn('Stages', o.home))));
  }

  /** The driving school: every lesson, and which ones are done. */
  school() {
    const { save, game } = this, done = save.data.school, at = LESSONS.findIndex((l) => !done.includes(l.id)), from = at < 0 ? 0 : at, go = (i) => game.start(SCHOOL.id, { lesson: i });
    this._show('school', h('img.back', { src: pic(SCHOOL.id), alt: '' }), h('section.sheet.wide', h('h1', 'Driving school'), h('p', 'One move at a time on a quiet hill, without a clock. The road waits while you read.'), h('ol.lessons', LESSONS.map((l, i) => h('li', this.btn([h('i', String(i + 1)), h('span', l.name), done.includes(l.id) && tick()], () => go(i), { cls: done.includes(l.id) ? 'done' : 'todo', aria: `Lesson ${i + 1}: ${l.name}${done.includes(l.id) ? ', done' : ''}` })))), h('div.go', this.btn(at < 0 ? 'Start again' : at ? `Go on: ${LESSONS[from].name}` : 'Start', () => go(from), { cls: 'main', first: true }), this.btn('Back', () => this.home())))); this.back = () => this.home();
  }
  /** One lesson, before it starts and after every third miss. */
  lesson({ i, tries, why, done, toy, go, skip, list }) {
    const l = LESSONS[i], { device } = this.game.input;
    this._show('lesson', h('section.sheet.card-of', h('p.no', done && h('span.ok', tick(), `${done} done`), h('span', `Lesson ${i + 1} of ${LESSONS.length}`)), h('div.what', h('h1', l.name), h('p.how', words(l.how, device)), tries && why ? h('p.why.bad', why) : h('p.why', typeof l.why === 'function' ? l.why(toy) : l.why)), thumbsShow(l.show, device), h('div.go', this.btn(tries ? 'Try again' : 'Go', go, { cls: 'main', first: true }), skip && this.btn('Skip', skip), this.btn('All lessons', list, { cls: 'quiet' })))); this.back = go;
  }
  diploma({ home }) {
    const { save } = this, open = LESSONS.filter((l) => !save.data.school.includes(l.id)); this._show('results', h('section.sheet', h('h1', open.length ? 'Down the hill' : 'You can drive'), h('p', open.length ? `${LESSONS.length - open.length} of ${LESSONS.length} lessons done. Still open: ${open.slice(0, 4).map((l) => l.name).join(', ')}${open.length > 4 ? ' and more' : ''}.` : `All ${LESSONS.length} lessons done. Now use them where it counts.`), h('div.go', open.length ? this.btn(`Go on: ${open[0].name}`, () => this.game.start(SCHOOL.id, { lesson: LESSONS.indexOf(open[0]) }), { cls: 'main', first: true }) : this.btn('To the stages', home, { cls: 'main', first: true }), this.btn('All lessons', () => { home(); this.school(); })))); this.back = home;
  }

  /** The others keep arriving while the results are up. */
  refresh() { const b = this.board; if (!b) return; const n = b.run.karts.filter((k) => k.done).length; if (n === b.seen) return; b.seen = n; b.el.replaceChildren(...b.run.karts.slice().sort((x, y) => x.place - y.place).map((k) => h(`li${k === b.run.me ? '.me' : ''}`, h('i', String(k.place)), h('span', k.name), h('small', k.toy.name), h('b', k.done ? clock(k.done) : 'on the way')))); }

  pause(o) { this._show('pause', h('section.sheet', h('h1', 'Paused'), h('div.stack', this.btn('Go on', o.resume, { cls: 'main', first: true }), this.btn(o.school ? 'Lesson from the start' : 'Start again', o.again), o.school?.skip && this.btn('Skip this lesson', o.school.skip), this._full(), this.btn(['Camera: ', h('b', VIEWS[this.save.data.set.view].name.toLowerCase())], () => { this.game.nextView(); this.pause(o); this.el.querySelector('.cam')?.focus({ preventScroll: true }); }, { cls: 'cam' }), this.btn('Controls', () => this.controls(() => this.pause(o))), this.btn('Settings', () => this.settings(() => this.pause(o))), this.btn('Leave to stages', o.home)))); this.back = o.resume; }

  settings(back) {
    const { game, save } = this, s = save.data.set, set = (k, v) => { s[k] = v; save.write(); game.apply(k); }, group = (name, k, opts, note) => h('div.field', h('span', name), h('div.switch', { role: 'group', 'aria-label': name }, opts.map(([v, t]) => this.btn(t, () => { set(k, v); this.settings(back); }, { pressed: s[k] === v }))), note && h('small', note)), slide = (name, k, lo, hi, st, say) => { const note = say && h('small', say(s[k])); return h('label.field', h('span', name), h('input', { type: 'range', min: lo, max: hi, step: st, value: s[k], oninput: (e) => { set(k, +e.target.value); if (note) note.textContent = say(s[k]); } }), note); };
    this._show('settings', h('section.sheet', h('h1', 'Settings'), slide('Drift sensitivity', 'drift', 0, 1, 0.05, (v) => `A full push swings the tail ${Math.round((feelOf(v).reach * 180) / Math.PI)}°. Lower is calmer.`), group('Steering help', 'assist', [[0, 'Off'], [0.25, 'Some'], [0.5, 'A lot']], 'Keeps a slide on the road while you leave the steering alone, and saves the slingshot for later when a bend is near.'), group('Rivals', 'level', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']], 'How fast the seven others are, from the next start.'), group('Picture', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'A change of picture quality shows fully from the next stage.'), group('Camera', 'view', [[3, 'Very close'], [2, 'Low'], [0, 'Close'], [1, 'Far']]), slide('Sound', 'sound', 0, 1, 0.05), slide('Music', 'music', 0, 1, 0.05), slide('Camera shake', 'shake', 0, 1, 0.1), slide('Stick size', 'stick', 0.7, 1.4, 0.05), this._version(), h('div.go', this.btn('Done', back, { cls: 'main', first: true }), this._full(), this.btn('Erase progress', () => this.erase(back), { cls: 'quiet' })))); this.back = back;
  }
  /** Version and "Reload game": installed on a phone, the game has no browser button for that. Leaving the settings meanwhile calls it off. */
  _version() {
    const say = `Gets the newest version. Your stars and times stay.${this.game.view ? ' The run you are in ends.' : ''}`, note = h('small', { role: 'status' }, say), b = this.btn('Reload game', async () => {
      b.disabled = true; b.textContent = 'Loading'; note.textContent = say;
      try { await renew((x) => { b.textContent = `Loading ${Math.floor(x * 100)}%`; }); if (b.isConnected) location.reload(); } catch { b.disabled = false; b.textContent = 'Reload game'; note.textContent = 'No connection to the game page. Nothing has changed, you can play on.'; }
    });
    return h('div.field.version', h('span', 'Version'), h('span', VERSION), b, note);
  }
  erase(back) { this._show('settings', h('section.sheet', h('h1', 'Erase progress?'), h('p', `This deletes ${this.save.stars} stars, ${num(this.save.data.coins)} coins, all best times and ghosts.`), h('div.go', this.btn('Keep it', () => this.settings(back), { cls: 'main', first: true }), this.btn('Erase', () => { this.save.reset(); this.settings(this.game.view ? back : () => this.home('meadow')); }, { cls: 'red' })))); this.back = () => this.settings(back); }

  controls(back) {
    const row = (a, t, p, k) => h('tr', h('th', { scope: 'row' }, a), h('td', t), h('td', p), h('td', k));
    this._show('controls', h('section.sheet.wide', h('h1', 'Controls'), h('p', 'The road does the pushing. The left stick points where you go, the right stick points the nose. Sticks appear wherever your thumbs land.'), h('div.scroll', h('table', h('thead', h('tr', ['', 'Touch', 'Gamepad', 'Keyboard'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', row('Steer', 'Left thumb, sideways', 'Left stick', 'A, D'), row('Lean forward', 'Left thumb up', 'Left stick up', 'W'), row('Push', 'Left thumb up, then a flick back', 'Left stick up, then a flick back', 'W, then tap S'), row('Brake', 'Left thumb down and hold', 'Left stick down, L2', 'S'), row('Drift', 'Right thumb sideways: further is more angle', 'Right stick', 'Left and right arrows, Shift for less'), row('Countersteer: straighten a slide', 'Left thumb against the slide', 'Left stick against it', 'A or D against it'), row('Foot out, in a slide', 'Left thumb down', 'Left stick down', 'S'), row('Hang off, in a slide', 'Left thumb up', 'Left stick up', 'W'), row('Stunt, on a straight', 'Right thumb straight up and hold', 'Right stick up', 'Up arrow'), row('Turn 180', 'Right thumb down and hold', 'Right stick down', 'Down arrow'), row('Spin 360', 'Draw a circle with the right thumb', 'Circle with the right stick', 'Q, E'), row('Boost', 'Tap the right side', 'A, R1, R2', 'Space'), row('Kick or punch', 'Tap the left side', 'B, L1', 'X'), row('Pause', 'Button at the top', 'Start', 'Esc, P'), row('Start again', 'In the pause menu', 'Select', 'R'), row('Camera', 'In the pause menu', 'X', 'C'), row('Full screen', 'In the stage and pause menus', 'In the same menus', 'F')))),
      h('h2', 'Getting faster'), h('ul.plain', h('li', 'The dial shows your angle. The yellow zone is what this bend wants at this speed.'), h('li', 'Hold the needle there and the slingshot loads. Let go when the road opens: three full bars push hardest. Close to the next bend the push stops and the rest goes into your boost bar.'), h('li', 'Two thumbs, one bend: the right one sets the angle, the left one the line. Steer against the slide to run straighter, with it to turn in harder.'), h('li', 'Always too much angle? Turn down the drift sensitivity in the settings.'), h('li', 'The right thumb moves the vehicle, the left thumb moves the rider. In a slide, a foot on the road turns tighter; all the way down it digs in and brakes. Hanging off leaves the bend faster but wider.'), h('li', 'In a 360, lean forward to curl up and spin faster, lean back to spin slower.'), h('li', 'On straights, push about once a second. Hurried pushes give nothing.'), h('li', 'A stunt pays more the longer you hold it, but you can hardly steer. Hit something and you fall off and lose the chain.'), h('li', 'Swing straight into the opposite slide for a switchback, and brush the yellow paint on the inside of bends.'), h('li', 'Points stay in the open chain until it ends. A hard knock loses it. A boost pays it out early.'), h('li', 'Kick a rival beside you: it cannot steer for a moment and loses about a quarter of its speed. Next to a wall it pays double. Later on some kick back: they lift a leg first, so brake or move away.'), h('li', 'Tap boost as the lamps turn green for a flying start.')), h('div.go', this.btn('Done', back, { cls: 'main', first: true })))); this.back = back;
  }
  failed(text) { this._show('settings', h('section.sheet', h('h1', 'This stage did not load'), h('p', text), h('div.go', this.btn('Back to stages', () => this.game.home(), { cls: 'main', first: true })))); }

  /** Arrow keys and gamepads walk from button to button. */
  move(dx, dy) {
    const all = [...this.el.querySelectorAll('button:not([disabled]),input')].filter((e) => e.offsetParent), cur = all.includes(document.activeElement) ? document.activeElement : null; if (!cur) { (this.el.querySelector('[data-first]') ?? all[0])?.focus(); return; } if (cur.type === 'range' && dx) { cur.value = +cur.value + dx * cur.step * 2; cur.dispatchEvent(new Event('input')); return; }
    const c = cur.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2; let best = null, bd = 1e9; for (const e of all) { if (e === cur) continue; const r = e.getBoundingClientRect(), ex = r.left + r.width / 2 - x, ey = r.top + r.height / 2 - y, along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 4) continue; const gap = dx ? Math.max(0, Math.abs(ey) - (r.height + c.height) / 2) : Math.max(0, Math.abs(ex) - (r.width + c.width) / 2), aside = dx ? Math.abs(ey) > Math.max(r.height, c.height) / 2 : Math.abs(ex) > Math.max(r.width, c.width) / 2, d = along + off * 0.4 + gap * 3 + (aside ? 90 : 0); if (d < bd) { bd = d; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  }
}
