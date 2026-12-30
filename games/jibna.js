'use strict';
// Jibna (جبنة, "cheese"): 2-4 cheesemakers round a table that turns. Everybody plays at the same time, each at the place
// in front of them; when all are done the table turns and everybody has the next place.
//  - You have three helpers, one each for soft, hard and blue cheese. In a turn you may make one cheese and fetch goods
//    once. The helper stays behind: for as long as the cheese has to age (1-3 turns), or one turn for every thing fetched.
//    The cheese stays where it is for good.
//  - Milk fills your vats: a full one is an extra cheese, without a helper. Fruit goes with some cheeses. Bricks build
//    the four improvements of your dairy. Orders are worth points once you make exactly that cheese.
//  - The game ends with the turn in which somebody makes their last cheese (15, or 10 in a short game). What the four
//    places are worth is in jibna-board.js.
// Computer players fill empty seats and take over from people who leave.

const { moveOn, TAKEOVER } = require('./away');
const { PLACES, TYPES, GOODS, ORDER, SOUQ, CAFE, KASHTA, makeBoard, SCORES, fruitScore, townState, shuffle, range } = require('./jibna-board');
const { plan } = require('./jibna-mind');

const MIN = 2, MAX = 4;
const IDLE = 45;        // seconds before the host may have the computer play for someone
const LAST_TURN = 40;   // no game goes on longer than this many turns
const COLORS = [{ name: 'Red', color: '#ff5d73' }, { name: 'Green', color: '#2fd08f' }, { name: 'Purple', color: '#b388ff' }, { name: 'Orange', color: '#ff9a3d' }];

// Four dairies, each good at something else. Vats: how much milk, and which cheese comes out. Improvements take two
// bricks each:
//  barn: once a turn a helper can fetch one of these there, and is back the next turn
//  cart: the first time you fetch these in a turn, you get one more
//  stall: every cheese you make at this place brings one of these
//  sign: at the end, a point for every one of these you have used
const DAIRIES = [
  { name: 'Milk farm', vats: [[2, 0, 1], [3, 1, 2], [3, 2, 2], [4, 0, 3]], ups: [[2, 'barn', 'milk'], [2, 'cart', 'milk'], [2, 'stall', 'orders', 'cafe'], [2, 'sign', 'milk']] },
  { name: 'Orchard', vats: [[2, 1, 1], [3, 2, 2], [3, 0, 2], [4, 1, 3]], ups: [[2, 'barn', 'fruit'], [2, 'cart', 'fruit'], [2, 'stall', 'milk', 'souq'], [2, 'sign', 'fruit']] },
  { name: 'Post office', vats: [[2, 2, 1], [3, 0, 2], [3, 1, 2], [4, 2, 3]], ups: [[2, 'barn', 'orders'], [2, 'cart', 'orders'], [2, 'stall', 'fruit', 'kashta'], [2, 'sign', 'orders']] },
  { name: 'Workshop', vats: [[2, 0, 1], [3, 1, 2], [3, 2, 2], [4, 1, 3]], ups: [[2, 'barn', 'bricks'], [2, 'cart', 'bricks'], [2, 'stall', 'milk', 'towns'], [2, 'sign', 'bricks']] },
];

const TABLES = { souq: SOUQ, cafe: CAFE, kashta: range(9).map(KASHTA), order: ORDER }; // so the phones can explain the points

class Jibna {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.pace = opts.pace ?? 1; // how long the computer takes (0: no time at all)
    this.phase = 'lobby';
    this.players = {};
    this.games = 0;
    this.n = 0;
    this.told = new Map(); // who has been sent the layout of the table, over which connection
    this.dirty = true;
  }

  // ---------- people ----------
  seated() { return this.room.seats.filter(Boolean); }
  member(seat) { return this.room.seats[seat] || null; }
  isAI(seat) { const m = this.member(seat); return !m || !!m.bot; }
  nameOf(p) { const m = this.member(p.seat); return this.phase === 'over' ? p.played : m ? m.name : `${p.name} (AI)`; }
  list() { return Object.values(this.players); }
  control(seat) { return this.isAI(seat) ? 'ai' : `human:${this.member(seat).id}`; }
  short() { return String((this.room.settings && this.room.settings.length) ?? 'full') === 'short'; }

  // ---------- setup ----------
  start() {
    const seats = this.room.seats.flatMap((m, s) => (m ? [s] : [])), n = seats.length;
    this.board = makeBoard(n, this.rng, this.short());
    this.cheese = {};  // space -> the seat whose cheese is on it
    this.spots = Object.fromEntries(PLACES.map((x) => [x, {}])); // where goods are fetched: place -> 1, 2 or 3 -> { seat, until }
    this.total = this.short() ? 10 : 15;
    const dairies = shuffle(range(4), this.rng), colors = shuffle(range(4), this.rng), from = Math.floor(this.rng() * 4);
    this.players = {};
    seats.forEach((seat, i) => {
      const m = this.member(seat), d = DAIRIES[dairies[i]];
      const p = this.players[seat] = {
        seat, name: m.name.replace(/^🤖\s*/, ''), color: colors[i], ctrl: this.control(seat),
        dairy: d.name, at: (from + (n === 2 ? i * 2 : i)) % 4, // two players sit opposite each other
        helpers: [0, 1, 2].map(() => null),     // null: ready. Otherwise { until, place, space | n | barn }
        left: this.total, goods: { milk: 0, fruit: 0, bricks: 0 }, used: { milk: 0, fruit: 0, bricks: 0, orders: 0 },
        orders: [], done: [], vats: d.vats.map(([milk, type, age]) => ({ milk, type, age, used: false })),
        ups: d.ups.map(([bricks, kind, good, place]) => ({ bricks, kind, good, place, built: false })),
      };
      // two of what the place behind you has, one of what's opposite: everybody starts differently
      this.gain(p, this.board.gives[PLACES[(p.at + 3) % 4]], 2); this.gain(p, this.board.gives[PLACES[(p.at + 2) % 4]], 1);
    });
    this.turn = -1; this.ending = false; this.games++; this.scores = null;
    this.phase = 'play';
    this.nextTurn();
  }
  placeOf(p, ahead = 0) { return PLACES[(p.at + this.turn + ahead + 400) % 4]; }
  gain(p, good, n) {
    if (good !== 'orders') { p.goods[good] += n; return; }
    for (let i = 0; i < n; i++) { // young cheese is asked for more often, and never twice the same order at a time if that can be helped
      let o;
      for (let k = 0; k < 6; k++) { o = { type: Math.floor(this.rng() * 3), age: [1, 1, 2, 2, 2, 3][Math.floor(this.rng() * 6)] }; if (!p.orders.some((x) => x.type === o.type && x.age === o.age)) break; }
      p.orders.push(o);
    }
  }
  has(p, kind, good) { return p.ups.find((u) => u.built && u.kind === kind && u.good === good); }

  // ---------- turns ----------
  nextTurn() {
    this.turn++;
    for (const place of PLACES) for (const n of [1, 2, 3]) if (this.spots[place][n] && this.spots[place][n].until <= this.turn) delete this.spots[place][n];
    for (const p of this.list()) {
      p.helpers = p.helpers.map((h) => (h && h.until > this.turn ? h : null));
      Object.assign(p, { made: false, fetched: false, barned: false, carted: false, fin: false, news: [], wait: this.pace * (1.2 + this.rng() * 1.6), todo: null });
      this.remember(p);
      if (!this.options(p).any) p.fin = true; // nothing to do but wait
    }
    this.age = 0; this.idle = false; this.patience = 0;
    this.event('turn');
    this.check();
  }
  event(kind, more = {}) { this.last = { n: ++this.n, kind, ...more }; this.dirty = true; }

  // Only one player has a place in front of them, so a turn can be taken back until it's finished. Orders that have been
  // turned over can't be put back, though.
  snapshot(p) {
    const place = this.placeOf(p), { undo, wait, todo, ctrl, name, fin, ...mine } = p;
    return JSON.stringify({ mine, cheese: this.board.spaces.filter((s) => s.place === place && this.cheese[s.id] !== undefined).map((s) => [s.id, this.cheese[s.id]]), spots: this.spots[place] });
  }
  remember(p) { p.undo = this.snapshot(p); }
  undo(p) {
    const place = this.placeOf(p), was = JSON.parse(p.undo);
    Object.assign(p, was.mine, { fin: false });
    for (const s of this.board.spaces) if (s.place === place) delete this.cheese[s.id];
    for (const [id, seat] of was.cheese) this.cheese[id] = seat;
    this.spots[place] = was.spots;
    this.ending = this.list().some((x) => !x.left); // it may have been their last cheese
    this.event('undo', { seat: p.seat });
  }

  moved(p) { return p.undo !== this.snapshot(p); } // has anything been done this turn that can be taken back?

  // ---------- what somebody can do now ----------
  free(p, space, type, age) { return space && space.place === this.placeOf(p) && this.cheese[space.id] === undefined && space.type === type && space.age === age && (!space.fruit || p.goods.fruit > 0); }
  options(p) {
    const here = this.board.spaces.filter((s) => s.place === this.placeOf(p) && this.cheese[s.id] === undefined && (!s.fruit || p.goods.fruit > 0));
    const ready = p.helpers.map((h, i) => (h ? -1 : i)).filter((i) => i >= 0);
    const make = !p.made && p.left > 0 ? here.filter((s) => ready.includes(s.type)).map((s) => s.id) : [];
    const vats = p.left > 0 ? p.vats.map((v) => (v.used || p.goods.milk < v.milk ? [] : here.filter((s) => s.type === v.type && s.age === v.age).map((s) => s.id))) : [[], [], [], []];
    const fetch = !p.fetched && ready.length ? [1, 2, 3].filter((n) => !this.spots[this.placeOf(p)][n]) : [];
    const barn = !p.barned && ready.length > 0 && p.ups.some((u) => u.kind === 'barn' && u.built);
    const build = p.ups.map((u) => !u.built && p.goods.bricks >= u.bricks);
    return { make, vats, fetch, barn, build, ready, any: make.length > 0 || vats.some((v) => v.length) || fetch.length > 0 || barn || build.some(Boolean) };
  }

  // ---------- moves ----------
  // everything a new cheese brings: it goes on the space, uses up fruit, delivers an order, and may bring goods
  put(p, s, from) {
    this.cheese[s.id] = p.seat; p.left--;
    if (s.fruit) { p.goods.fruit--; p.used.fruit++; }
    const i = p.orders.findIndex((o) => o.type === s.type && o.age === s.age);
    if (i >= 0) { p.done.push(...p.orders.splice(i, 1)); p.used.orders++; p.news.push({ kind: 'order', points: ORDER[s.age - 1] }); }
    const got = [];
    if (s.place === 'souq' && this.board.stalls[s.stall].gift) got.push(this.board.stalls[s.stall].gift);
    const st = p.ups.find((u) => u.built && u.kind === 'stall' && u.place === s.place);
    if (st) got.push(st.good);
    for (const g of got) { this.gain(p, g, 1); p.news.push({ kind: 'gift', good: g }); }
    if (!p.left) this.ending = true;
    if (got.includes('orders')) this.remember(p);
    this.event('made', { seat: p.seat, space: s.id, from });
  }
  act(p, m) {
    if (this.phase !== 'play') return 'No game is running';
    if (m.a === 'undo') { this.undo(p); return null; }
    if (m.a === 'more') { p.fin = false; this.dirty = true; return null; } // not done after all (the table hasn't turned yet)
    if (p.fin) return m.a === 'done' ? null : 'You\'re done for this turn';
    const o = this.options(p), place = this.placeOf(p);
    switch (m.a) {
      case 'make': {
        const s = this.board.spaces[Number(m.space)];
        if (!s || s.place !== place) return 'That place isn\'t in front of you';
        if (this.cheese[s.id] !== undefined) return 'There\'s cheese there already';
        if (p.made) return 'One cheese a turn (vats come on top)';
        if (p.helpers[s.type]) return `Your ${TYPES[s.type].toLowerCase()} cheese helper is back in ${this.back(p.helpers[s.type])}`;
        if (!o.make.includes(s.id)) return p.left ? 'That one needs fruit' : 'You\'ve made all your cheese';
        p.made = true;
        p.helpers[s.type] = { until: this.turn + s.age, place, space: s.id };
        this.put(p, s, 'helper');
        return null;
      }
      case 'vat': {
        const v = p.vats[Number(m.vat)], s = this.board.spaces[Number(m.space)];
        if (!v || v.used) return 'That vat is empty';
        if (p.goods.milk < v.milk) return `That vat takes ${v.milk} milk`;
        if (!s || !o.vats[Number(m.vat)].includes(s.id)) return 'It doesn\'t go there';
        v.used = true; p.goods.milk -= v.milk; p.used.milk += v.milk;
        this.put(p, s, 'vat');
        return null;
      }
      case 'fetch': {
        const n = Number(m.n), h = Number(m.helper), good = this.board.gives[place];
        if (p.fetched) return 'You can fetch goods once a turn';
        if (!o.fetch.includes(n)) return 'Somebody is there already';
        if (!o.ready.includes(h)) return 'That helper is still away';
        p.fetched = true;
        p.helpers[h] = { until: this.turn + n, place, n };
        this.spots[place][n] = { seat: p.seat, until: this.turn + n, helper: h };
        const more = this.has(p, 'cart', good) && !p.carted ? 1 : 0;
        if (more) p.carted = true;
        this.gain(p, good, n + more);
        p.news.push({ kind: 'fetch', good, n: n + more });
        if (good === 'orders') this.remember(p);
        this.event('fetched', { seat: p.seat, good, count: n + more });
        return null;
      }
      case 'barn': {
        const h = Number(m.helper), u = p.ups.find((x) => x.kind === 'barn');
        if (!u.built) return 'Build the barn first';
        if (p.barned) return 'The barn has room for one helper a turn';
        if (!o.ready.includes(h)) return 'That helper is still away';
        p.barned = true;
        p.helpers[h] = { until: this.turn + 1, barn: true };
        this.gain(p, u.good, 1);
        p.news.push({ kind: 'fetch', good: u.good, n: 1 });
        if (u.good === 'orders') this.remember(p);
        this.event('fetched', { seat: p.seat, good: u.good, count: 1 });
        return null;
      }
      case 'build': {
        const u = p.ups[Number(m.up)];
        if (!u || u.built) return 'That\'s built already';
        if (p.goods.bricks < u.bricks) return `That takes ${u.bricks} bricks`;
        u.built = true; p.goods.bricks -= u.bricks; p.used.bricks += u.bricks;
        this.event('built', { seat: p.seat, kind: u.kind });
        return null;
      }
      case 'done': p.fin = true; this.dirty = true; return null;
      default: return 'Unknown move';
    }
  }
  back(h) { const n = h.until - this.turn; return n === 1 ? 'the next turn' : `${n} turns`; }

  everyoneDone() { return this.list().every((p) => p.fin); }
  check() {
    if (this.phase !== 'play' || !this.everyoneDone()) return;
    if (this.ending || this.turn >= LAST_TURN) this.finish(); else this.nextTurn();
  }

  // ---------- points ----------
  // what everything is worth if the game ended now
  score(p) {
    const s = { };
    for (const place of PLACES) s[place] = SCORES[place](this.board, this.cheese, p.seat);
    s.fruit = fruitScore(this.board, this.cheese, p.seat);
    s.orders = { points: p.done.reduce((a, o) => a + ORDER[o.age - 1], 0), count: p.done.length };
    const sign = p.ups.find((u) => u.kind === 'sign');
    s.sign = { points: sign.built ? p.used[sign.good] : 0 };
    s.spare = { points: Math.floor((p.goods.milk + p.goods.fruit + p.goods.bricks + p.orders.length) / 2) };
    s.total = Object.values(s).reduce((a, x) => a + x.points, 0);
    return s;
  }
  // what a cheese on every free space would add right now: at the place itself, with fruit, and for an order
  extras(p) {
    const out = {}, now = Object.fromEntries(PLACES.map((x) => [x, SCORES[x](this.board, this.cheese, p.seat).points])), fruit = fruitScore(this.board, this.cheese, p.seat).points;
    for (const s of this.board.spaces) {
      if (this.cheese[s.id] !== undefined) continue;
      this.cheese[s.id] = p.seat;
      out[s.id] = [SCORES[s.place](this.board, this.cheese, p.seat).points - now[s.place], s.fruit ? fruitScore(this.board, this.cheese, p.seat).points - fruit : 0, p.orders.some((o) => o.type === s.type && o.age === s.age) ? ORDER[s.age - 1] : 0];
      delete this.cheese[s.id];
    }
    return out;
  }
  finish() {
    this.scores = Object.fromEntries(this.list().map((p) => [p.seat, this.score(p)]));
    for (const p of this.list()) p.played = this.member(p.seat) ? this.member(p.seat).name : `${p.name} (AI)`;
    // the most points; if that's level, whoever made more cheese; if that's level too, they share it
    const rank = this.list().map((p) => ({ seat: p.seat, total: this.scores[p.seat].total, made: this.total - p.left })).sort((a, b) => b.total - a.total || b.made - a.made);
    this.winners = rank.filter((x) => x.total === rank[0].total && x.made === rank[0].made).map((x) => x.seat);
    this.ranking = rank.map((x) => x.seat);
    this.phase = 'over';
    this.event('over');
  }

  // ---------- computer players ----------
  think(p) { // one step of the turn at a time, so there's something to see
    if (!p.todo) p.todo = plan(this, p, this.habits && this.habits[p.seat]);
    const m = p.todo.shift() || { a: 'done' };
    if (this.act(p, m)) { p.todo = []; this.act(p, { a: 'done' }); }
    p.wait = this.pace * (0.5 + this.rng() * 0.5);
  }
  cover(p) { for (let k = 0; k < 12 && !p.fin && this.phase === 'play'; k++) this.think(p); p.todo = null; }

  // ---------- room plumbing ----------
  seatsChanged() {
    this.dirty = true;
    if (this.phase !== 'play') return;
    for (const p of this.list()) { // whoever left is played by the computer; whoever takes the seat plays on
      const c = this.control(p.seat);
      if (p.ctrl === c) continue;
      p.ctrl = c; p.todo = null; p.wait = this.pace * 1.5;
    }
    if (this.list().every((p) => p.ctrl === 'ai')) this.phase = 'lobby';
  }
  message(c, m) {
    this.dirty = true;
    if (m.a === 'board') { this.told.delete(c); return; }
    const host = c.id === this.room.host, playing = this.phase === 'play', p = this.players[c.seat];
    if (m.a === 'start') {
      if (!host || playing) return;
      if (this.seated().length < MIN) this.room.toast(c, 'Need at least 2 players (add a computer player)'); else this.start();
    } else if (m.a === 'lobby') { if (host && this.phase === 'over') this.phase = 'lobby'; } else if (m.a === 'go') { // the host has the computer play for the ones who are holding things up
      if (host && playing && this.idle) { for (const x of this.list()) if (!x.fin && x.seat !== c.seat) this.cover(x); this.age = 0; this.idle = false; this.check(); }
    } else if (playing && p) {
      const err = this.act(p, m);
      if (err) this.room.toast(c, err); else this.check();
    }
  }
  tick(dt) {
    if (this.phase !== 'play') return;
    this.age += dt;
    const turn = this.turn;
    for (const p of this.list()) {
      if (p.fin || !this.isAI(p.seat)) continue;
      p.wait -= dt;
      if (p.wait <= 0) this.think(p);
    }
    const busy = this.list().filter((p) => !p.fin && !this.isAI(p.seat));
    if (moveOn(this, busy.map((p) => this.member(p.seat)), dt, TAKEOVER)) for (const p of busy) this.cover(p);
    if (!this.idle && busy.length && this.age >= IDLE && !busy.every((p) => this.member(p.seat).awayFor)) { this.idle = true; this.dirty = true; }
    if (this.turn === turn) this.check();
  }

  // ---------- what everybody sees: it's all on the table ----------
  view(c) {
    if (this.phase === 'lobby') return { phase: 'lobby' };
    const me = c && !c.watchOnly && c.seat >= 0 ? this.players[c.seat] : null, over = this.phase === 'over';
    const v = {
      phase: this.phase, game: this.games, turn: this.turn, total: this.total, ending: this.ending, idle: this.idle, last: this.last,
      cheese: this.cheese, spots: this.spots,
      players: this.list().map((p) => ({
        seat: p.seat, name: this.nameOf(p), ai: this.isAI(p.seat), color: COLORS[p.color].color, at: PLACES.indexOf(this.placeOf(p)), dairy: p.dairy, fin: p.fin, left: p.left,
        helpers: p.helpers, goods: p.goods, orders: p.orders, done: p.done, vats: p.vats, ups: p.ups, used: p.used, score: over ? this.scores[p.seat] : this.score(p),
      })),
      towns: this.board.towns.map((_, i) => { const t = townState(this.board, this.cheese, i); return { n: t.n, first: t.first }; }),
    };
    if (over) { v.winners = this.winners; v.ranking = this.ranking; }
    const was = c && this.told.get(c); // the table's layout never changes during a game, so it's only sent once (a phone that hasn't got it asks)
    if (!was || was.game !== this.games || was.conn !== c.conn) { v.board = this.board; v.tables = TABLES; if (c) this.told.set(c, { game: this.games, conn: c.conn }); }
    if (me) { v.seat = me.seat; if (!over) { const o = this.options(me); v.can = me.fin ? null : o; v.plus = this.extras(me); v.changed = me.undo !== undefined && !me.fin && this.moved(me); v.made = me.made; v.fetched = me.fetched; v.barned = me.barned; v.news = me.news; } }
    return v;
  }
}

const choice = (v, label, long) => ({ v, label, long: long || label });
module.exports = {
  meta: { id: 'jibna', name: 'Jibna', icon: '🧀', min: MIN, max: MAX, hostStart: true, bots: true, category: 'board', tv: true,
    settings: { length: { label: 'Game length', def: 'full', options: [choice('short', 'Short', 'Short: 10 cheeses each'), choice('full', 'Full', 'Full: 15 cheeses each')] } },
    blurb: 'Make cheese at four places on a turning table. Everyone plays at once; older cheese is worth more, but keeps your helper busy.' },
  create: (room, opts) => new Jibna(room, opts),
  _test: { Jibna, DAIRIES, COLORS, IDLE, GOODS },
};
