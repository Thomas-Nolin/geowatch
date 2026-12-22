// The match engine. Only the host runs it. It has no DOM and no networking:
// it takes player messages in and calls onChange() whenever the state moves on.
import { MAPS, FRAMES, SPOTS, mapById, crop, canCrop, frameSrc } from './data.js';
import { cleanAvatar } from './avatar.js';

export const MAX_PLAYERS = 4;
export const TIERS = [
  { id: 'bronze', name: 'Bronze', blurb: 'Full frame, plus the mode and the location.', zoom: 1, crop: .42, hint: 2 },
  { id: 'gold', name: 'Gold', blurb: 'Tighter frame. You only get the game mode.', zoom: 1.4, crop: .3, hint: 1, turn: 90 },
  { id: 'diamond', name: 'Diamond', blurb: 'Half the frame, any rotation, no hints.', zoom: 2, crop: .22, turn: 1 },
  { id: 'master', name: 'Master', blurb: 'A small piece of the frame, in greyscale.', zoom: 2.7, crop: .16, turn: 1, grey: true },
  { id: 'grandmaster', name: 'Grandmaster', blurb: 'A sliver, in greyscale. It vanishes after 6 seconds.', zoom: 3.5, crop: .115, turn: 1, grey: true, peek: 6 },
  { id: 'climb', name: 'The climb', blurb: 'Starts in Bronze and ends in Grandmaster.' },
];
export const DEFAULTS = { rounds: 5, time: 60, tier: 'gold', frames: 'mixed', maps: null, naming: true, speed: false, rush: true };
export const LIMITS = { rounds: [3, 5, 8, 10, 15], time: [15, 30, 45, 60, 90, 120], frames: ['mixed', 'street', 'drone'] };

const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = [...a]; for (let i = a.length; i-- > 1;) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14) || 'Agent';

export function cleanSettings(s, old = DEFAULTS) {
  const o = { ...old };
  for (const k of ['rounds', 'time', 'frames']) if (LIMITS[k].includes(s?.[k])) o[k] = s[k];
  if (TIERS.some(t => t.id === s?.tier)) o.tier = s.tier;
  for (const k of ['naming', 'speed', 'rush']) if (typeof s?.[k] === 'boolean') o[k] = s[k];
  if (Array.isArray(s?.maps)) { const l = s.maps.filter(id => mapById(id)); if (l.length) o.maps = l.length === MAPS.length ? null : l; }
  if (s?.maps === null) o.maps = null;
  return o;
}

/** Which maps can produce a frame with these settings. */
export function available(settings) {
  const pool = new Set(settings.maps ?? MAPS.map(m => m.id));
  const street = settings.frames === 'drone' ? [] : FRAMES.filter(f => pool.has(f.map) && (settings.naming || !f.nopin));
  const drone = settings.frames === 'street' ? [] : [...pool].filter(id => canCrop(mapById(id)) && SPOTS[id]?.length);
  return { street, drone, rounds: drone.length ? Infinity : street.length };
}

/** Distance as a share of the map's short side, measured to the edge of the accepted zone. */
export function distance(map, guess, pins, r) {
  const ax = Math.max(1, map.aspect || 1), ay = Math.max(1, 1 / (map.aspect || 1));
  return Math.max(0, Math.min(...pins.map(p => Math.hypot((guess.x - p[0]) * ax, (guess.y - p[1]) * ay))) - r);
}
export const MAP_POINTS = 1000, PIN_POINTS = 4000, NAME_POINTS = 2500, SPEED_POINTS = 500;
export const pinPoints = d => Math.round(PIN_POINTS * Math.exp(-d / .17));

export class Game {
  constructor(code, onChange) {
    this.code = code; this.onChange = onChange; this.players = []; this.settings = { ...DEFAULTS };
    this.phase = 'lobby'; this.n = 0; this.timers = new Set(); this.history = [];
  }
  // --- players
  join(token, name, avatar, host = false) {
    avatar = cleanAvatar(avatar);
    let p = this.players.find(p => p.token === token);
    if (p) { p.online = true; p.name = cleanName(name); p.avatar = avatar; }
    else {
      if (this.players.length >= MAX_PLAYERS) {
        const gone = this.players.findIndex(p => !p.online);
        if (gone < 0) return null;
        this.players.splice(gone, 1);
      }
      const seat = [0, 1, 2, 3].find(s => !this.players.some(p => p.seat === s));
      p = { id: Math.random().toString(36).slice(2, 10), token, seat, host, name: cleanName(name), avatar, online: true, ready: host, score: 0, guess: null, loaded: false };
      this.players.push(p);
      this.players.sort((a, b) => a.seat - b.seat);
    }
    this.onChange(); return p;
  }
  leave(id, forever = false) {
    const p = this.players.find(p => p.id === id); if (!p) return;
    if (forever || this.phase === 'lobby') this.players = this.players.filter(q => q !== p);
    else p.online = false;
    this.progress(); this.onChange();
  }
  handle(id, msg) {
    const p = this.players.find(p => p.id === id); if (!p || !msg) return;
    if (msg.t === 'profile') { p.name = cleanName(msg.name); p.avatar = cleanAvatar(msg.avatar); }
    else if (msg.t === 'ready') p.ready = p.host || !!msg.v;
    else if (msg.t === 'loaded' && msg.n === this.n) { p.loaded = true; this.progress(); }
    else if (msg.t === 'guess' && msg.n === this.n && this.phase === 'playing' && !p.guess) {
      if (msg.map != null && !mapById(msg.map)) return;
      const ok = Number.isFinite(msg.x) && Number.isFinite(msg.y);
      p.guess = { map: msg.map ?? null, x: ok ? clamp(msg.x, 0, 1) : null, y: ok ? clamp(msg.y, 0, 1) : null, left: Math.max(0, this.endsAt - Date.now()) };
      if (this.settings.rush && !this.closing && this.active().length > 1 && this.endsAt - Date.now() > 15000) this.setClock(15000);
      this.progress();
    } else return;
    this.onChange();
  }
  configure(s) { if (this.phase === 'lobby') { this.settings = cleanSettings(s, this.settings); this.onChange(); } }
  active() { return this.players.filter(p => p.online); }

  // --- flow
  after(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  clear() { this.timers.forEach(clearTimeout); this.timers.clear(); }
  start() {
    if (this.phase !== 'lobby' && this.phase !== 'final') return;
    this.deck = this.deal(); if (!this.deck.length) return;
    this.history = []; this.n = 0; this.players = this.players.filter(p => p.online);
    this.players.forEach(p => { p.score = 0; });
    this.next();
  }
  next() {
    if (this.phase === 'reveal' && this.n >= this.deck.length) { this.clear(); this.phase = 'final'; this.onChange(); return; }
    this.clear(); this.n++; this.phase = 'loading'; this.closing = false;
    this.players.forEach(p => { p.guess = null; p.loaded = false; });
    this.after(12000, () => this.play());       // don't let one slow connection hold everyone
    this.onChange();
  }
  play() {
    if (this.phase !== 'loading') return;
    this.clear(); this.phase = 'playing'; this.setClock(this.settings.time * 1000); this.onChange();
  }
  setClock(ms) {
    clearTimeout(this.clock); this.timers.delete(this.clock); this.endsAt = Date.now() + ms;
    // a short grace period lets unlocked pins arrive after the clock hits zero
    this.clock = this.after(ms + 1200, () => this.reveal());
  }
  progress() {
    const a = this.active(); if (!a.length) return;
    if (this.phase === 'loading' && a.every(p => p.loaded)) this.play();
    if (this.phase === 'playing' && !this.closing && a.every(p => p.guess)) { this.closing = true; this.after(700, () => this.reveal()); }
  }
  reveal() {
    if (this.phase !== 'playing') return;
    this.clear(); const c = this.deck[this.n - 1], map = mapById(c.map);
    const results = this.players.map(p => {
      const g = p.guess, hit = g?.map === c.map, pinned = hit && !c.nopin && g.x != null;
      const d = pinned ? distance(map, g, c.pins, c.r) : null;
      const r = { id: p.id, map: g?.map ?? null, x: g?.x ?? null, y: g?.y ?? null, d, base: !hit ? 0 : c.nopin ? NAME_POINTS : MAP_POINTS, pin: pinned ? pinPoints(d) : 0, speed: 0 };
      if (this.settings.speed && (c.nopin ? hit : r.pin > 1000)) r.speed = Math.round(SPEED_POINTS * clamp(g.left / (this.settings.time * 1000), 0, 1));
      r.total = r.base + r.pin + r.speed; p.score += r.total; return r;
    });
    this.result = { map: c.map, pins: c.pins, r: c.r, full: c.full, kind: c.kind, nopin: !!c.nopin, results };
    this.history.push({ map: c.map, max: (c.nopin ? NAME_POINTS : MAP_POINTS + PIN_POINTS) + (this.settings.speed ? SPEED_POINTS : 0), scores: Object.fromEntries(results.map(r => [r.id, r.total])) });
    this.phase = 'reveal'; this.endsAt = Date.now() + 20000;
    this.after(20000, () => this.next()); this.onChange();
  }
  toLobby() { this.clear(); this.phase = 'lobby'; this.players = this.players.filter(p => p.online); this.players.forEach(p => { p.ready = p.host; p.score = 0; }); this.onChange(); }

  // --- dealing frames
  deal() {
    const s = this.settings, { street, drone, rounds } = available(s), total = Math.min(s.rounds, rounds);
    const used = {}, left = shuffle(street), deck = [];
    for (let i = 0; i < total; i++) {
      const last = deck.at(-1)?.map;
      const cost = id => (used[id] || 0) * 2 + (id === last ? 1.5 : 0) + Math.random() * .5;
      const wantStreet = left.length && (!drone.length || Math.random() < .55);
      const tier = s.tier === 'climb' ? TIERS[total === 1 ? 0 : Math.round(i * 4 / (total - 1))] : TIERS.find(t => t.id === s.tier);
      if (wantStreet) {
        const f = left.map(f => [cost(f.map), f]).sort((a, b) => a[0] - b[0])[0][1];
        left.splice(left.indexOf(f), 1); deck.push(this.streetCard(f, tier));
      } else deck.push(this.droneCard(drone.map(id => [cost(id), id]).sort((a, b) => a[0] - b[0])[0][1], tier));
      used[deck.at(-1).map] = (used[deck.at(-1).map] || 0) + 1;
    }
    return deck;
  }
  hint(m, t) { return t.hint === 2 ? `${m.mode} · ${m.place}` : t.hint === 1 ? m.mode : ''; }
  streetCard(f, t) {
    const m = mapById(f.map), pick = () => +(.25 + Math.random() * .5).toFixed(3);
    return { map: f.map, kind: 'street', pins: f.pins, r: f.r, nopin: !!f.nopin, full: frameSrc(f.src, f.nopin ? 1600 : 1000), tier: t.id,
      view: { kind: 'street', nopin: !!f.nopin, url: frameSrc(f.src, t.zoom > 1.5 ? 2400 : 1600), zoom: t.zoom, ox: pick(), oy: pick(), rot: 0, grey: !!t.grey, peek: t.peek || 0, hint: this.hint(m, t), credit: f.credit || '' } };
  }
  droneCard(id, t) {
    const m = mapById(id), list = SPOTS[id], s = list[rnd(list.length)], ax = Math.max(1, m.aspect || 1), ay = Math.max(1, 1 / (m.aspect || 1));
    const k = m.drive ? 1 : 1.5, w = t.crop * k / ax / 2, h = t.crop * k / ay / 2;   // wiki overheads have fewer pixels, so crop wider
    const x = clamp(s[0] / 1000, w, 1 - w), y = clamp(s[1] / 1000, h, 1 - h);
    const rect = [x - w, y - h, x + w, y + h];
    return { map: id, kind: 'drone', pins: [[x, y]], r: .02, full: crop(m, rect, 700), tier: t.id,
      view: { kind: 'drone', url: crop(m, rect, 1400), zoom: 1, ox: .5, oy: .5, rot: !t.turn ? 0 : t.turn === 90 ? rnd(4) * 90 : rnd(360), grey: !!t.grey, peek: t.peek || 0, hint: this.hint(m, t), credit: m.drive ? 'StatBanana' : 'Overwatch Wiki' } };
  }

  /** What everyone is allowed to see right now. The answer is only included after the round. */
  snapshot() {
    const c = this.deck?.[this.n - 1], inRound = ['loading', 'playing', 'reveal'].includes(this.phase);
    return {
      code: this.code, phase: this.phase, settings: this.settings, n: this.n, total: this.deck?.length || 0,
      left: this.phase === 'playing' || this.phase === 'reveal' ? Math.max(0, this.endsAt - Date.now()) : null,
      players: this.players.map(p => ({ id: p.id, seat: p.seat, host: p.host, name: p.name, avatar: p.avatar, online: p.online, ready: p.ready, score: p.score, locked: !!p.guess, loaded: p.loaded })),
      view: inRound && c ? { ...c.view, tier: c.tier } : null,
      result: this.phase === 'reveal' ? this.result : null,
      history: this.phase === 'final' ? this.history : null,
    };
  }
}
