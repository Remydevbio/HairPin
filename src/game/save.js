import { openBefore } from '../data/unlock.js';
import { SHELVES, STICKERS, SPOTS, wareOf, stickerOf } from '../data/shop.js';
const KEY = 'hairpin-save-1';
/** Drift sensitivity of somebody who has not touched the setting. */
export const DRIFT = 0.25;
const FRESH = () => ({ v: 1, stages: {}, toy: 'trike', livery: 0, mode: 'race', seen: [], school: [], open: [], last: 'meadow', coins: 0, owned: [], wear: { hat: '', suit: '' }, marks: { number: 7, back: '', side: '', front: '' }, set: { quality: 'auto', assist: 0.25, view: 0, sound: 0.8, music: 0.5, shake: 1, stick: 1, drift: DRIFT, level: 1 } });
const GOODS = new Set([...SHELVES.flatMap((q) => q.goods), ...STICKERS].map((o) => o.key)), num = (x, lo, hi, d) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
/** Checks everything that comes from storage: a damaged or edited save must never break the game. */
export function clean(raw) {
  const s = FRESH(); if (!raw || typeof raw !== 'object') return s; const r = raw.set ?? {}; s.set = { quality: ['auto', 'low', 'medium', 'high'].includes(r.quality) ? r.quality : 'auto', assist: num(r.assist, 0, 0.6, 0.25), view: num(Math.round(r.view), 0, 3, 0), sound: num(r.sound, 0, 1, 0.8), music: num(r.music, 0, 1, 0.5), shake: num(r.shake, 0, 1, 1), stick: num(r.stick, 0.7, 1.4, 1), drift: num(r.drift, 0, 1, DRIFT), level: num(Math.round(r.level), 0, 2, 1) };
  for (const k of ['toy', 'last']) if (typeof raw[k] === 'string') s[k] = raw[k]; s.livery = num(Math.round(raw.livery), 0, 9, 0); s.coins = num(Math.floor(raw.coins), 0, 1e6, 0); s.mode = raw.mode === 'ghost' ? 'ghost' : 'race'; if (Array.isArray(raw.seen)) s.seen = raw.seen.filter((x) => typeof x === 'string').slice(0, 50); if (Array.isArray(raw.school)) s.school = [...new Set(raw.school.filter((x) => typeof x === 'string'))].slice(0, 50);
  if (Array.isArray(raw.owned)) s.owned = [...new Set(raw.owned.filter((k) => GOODS.has(k)))]; s.marks.number = num(Math.floor(raw.marks?.number), 0, 99, 7); for (const { id } of SPOTS) { const o = stickerOf(raw.marks?.[id]); if (o && (!o.price || s.owned.includes(o.key))) s.marks[id] = o.id; } for (const k in s.wear) { const o = wareOf(k, raw.wear?.[k]); if (o && s.owned.includes(o.key)) s.wear[k] = o.id; }
  if (raw.stages && typeof raw.stages === 'object') for (const [id, v] of Object.entries(raw.stages)) if (v && typeof v === 'object') { const g = v.ghost; s.stages[id] = { stars: [0, 1, 2].map((i) => !!v.stars?.[i]), time: num(v.time, 0, 3600, 0), points: num(v.points, 0, 1e9, 0), place: num(v.place, 0, 9, 0), ghost: g && typeof g.d === 'string' && typeof g.toy === 'string' ? { v: 1, toy: g.toy, time: num(g.time, 0, 3600, 0), d: g.d } : null }; }
  if (Array.isArray(raw.open)) s.open = raw.open.filter((x) => typeof x === 'string').slice(0, 100); else { s.open = openBefore(count(s)); for (const v of Object.values(s.stages)) v.place = 0; } return s; // older saves: four racers or none, so their places do not count
}
const count = (d) => Object.values(d.stages).reduce((n, s) => n + s.stars.filter(Boolean).length, 0);
export class Save {
  constructor(store) { try { this.store = store ?? globalThis.localStorage; this.data = clean(JSON.parse(this.store?.getItem(KEY) ?? 'null')); } catch { this.data = clean(null); } }
  write() { try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window or no room: play on without saving */ } }
  get stars() { return count(this.data); }
  /** Has the place that stage `s` asks for been reached? */
  placed(s) { const p = s.top && this.of(s.top.id).place; return !s.top || (p > 0 && p <= s.top.place); }
  isOpen(s) { return this.data.open.includes(s.id) || (this.stars >= s.need && this.placed(s)); }
  of(id) { return this.data.stages[id] ?? { stars: [false, false, false], time: 0, points: 0, place: 0, ghost: null }; }
  /** Keeps the best of everything. Returns what was improved. */
  record(id, result, stars, ghost) { const o = this.of(id), fresh = { stars: stars.map((s, i) => s && !o.stars[i]), time: !o.time || result.time < o.time, points: result.points > o.points }; this.data.stages[id] = { stars: o.stars.map((s, i) => s || stars[i]), time: fresh.time ? result.time : o.time, points: Math.max(o.points, result.points), place: o.place && result.place ? Math.min(o.place, result.place) : o.place || result.place || 0, ghost: fresh.time && ghost ? ghost : o.ghost }; this.write(); return fresh; }
  /** Coins of a finished run. */
  earn(n) { if (n > 0) { this.data.coins = Math.min(1e6, this.data.coins + Math.floor(n)); this.write(); } }
  /** Does this thing from the shop belong to the player? What costs nothing always does. */
  has(o) { return !o.price || this.data.owned.includes(o.key); }
  /** Pays for something. False if there are not enough coins. */
  pay(o) { if (!this.has(o)) { if (this.data.coins < o.price) return false; this.data.coins -= o.price; this.data.owned.push(o.key); this.write(); } return true; }
  /** Pays for something and puts it on. */
  buy(o) { return this.pay(o) && this.wear(o); }
  /** The race number, 0 to 99, and a sticker (or null) for a spot on the vehicle. */
  number(n) { this.data.marks.number = num(Math.floor(n), 0, 99, 7); this.write(); }
  stick(o, spot) { if (o && !this.has(o)) return false; this.data.marks[spot] = o?.id ?? ''; this.write(); return true; }
  wear(o) { if (!this.has(o)) return false; this.data.wear[o.kind] = o.id; this.write(); return true; }
  /** A lesson of the driving school is done. */
  learn(id) { if (!this.data.school.includes(id)) { this.data.school.push(id); this.write(); } }
  reset() { this.data = clean(null); this.write(); }
}
