'use strict';
// Shilla (شلّة, "the crew"): 3-8 pearl divers who win or lose together. Real playing cards, no betting and no bluffing.
//  - Every dive, each diver gets two cards of their own. The shared cards are turned over as the crew goes deeper: none
//    at first, then three, one and one. A hand is the best five out of your own two and the shared five.
//  - In each of the four rounds everyone takes a place on the rope, from 1 (the weakest hand) down to the deepest (the
//    strongest). You can take somebody's place from them, as often as you like. That's the only way to tell the others
//    anything: nobody says what they're holding. When everyone has a place and is happy, the crew goes deeper.
//  - After the fourth round the cards are shown from place 1 down. If no hand is weaker than the one before it, the crew
//    finds a pearl. If one is, a shark gets there first. Three pearls win the game, three sharks lose it.
//  - Harder levels add twists (after a pearl) and helpers (after a shark).
// Computer divers fill the crew up, and play on for anyone who leaves in the middle of a dive. They never peek.

const { moveOn, TAKEOVER } = require('./away');
const { value, best, kindOf, rankOf, isPicture, KINDS, NAMES, JACK } = require('./card-hands');
const { Mind } = require('./shilla-mind');

const MIN = 3, MAX = 8, GOAL = 3;
const OPEN = [0, 3, 4, 5];  // shared cards on the table in each round
const IDLE = 30;            // seconds before the host may carry on without someone
const AIR = 25;             // seconds per round when the crew is low on air
const AGREE = 45;           // seconds to agree on a guess
// What the computer divers weigh up, found by letting thousands of crews of them dive. Four of them get about three dives
// in four right, six of them three in five.
const GRAB = 0.08, STEP = 0.45;      // how much better a place has to be before they take it from someone, and once more every time they insist
const TIMES = [1, 1, 1, 4];          // how often they'll take a place from the same diver, in each round
const KEEP = 0.02, FAR = 0.2;        // staying put is worth a little; being far from where the hand belongs costs a little
const INSIST = 0.3;                  // how much they believe somebody who keeps taking a place

const TWISTS = {
  fog: { name: 'Fog', text: 'The places from earlier rounds are hidden.' },
  breath: { name: 'Short breath', text: 'No places after the fourth card: the fifth follows straight away.' },
  anchor: { name: 'Stuck anchor', text: 'In the first three rounds, whoever takes place 1 stays there.' },
  waves: { name: 'Big waves', text: 'If the first three shared cards include a Jack, Queen or King, whoever was at place 1 gets new cards.' },
  straight: { name: 'Straight down', text: 'No places before the first shared cards.' },
  air: { name: 'Low on air', text: `Only ${AIR} seconds per round. Anyone without a place then gets one that's left.` },
  knot: { name: 'Tight knot', text: 'In the first three rounds, whoever takes the deepest place stays there.' },
  calm: { name: 'Dead calm', text: 'If the first three shared cards have no Jack, Queen or King, whoever was deepest gets new cards.' },
  three: { name: 'Three cards', text: 'Everyone gets three cards instead of two.' },
  hand: { name: 'Name the hand', text: 'Before the deepest diver\'s cards are shown, the others agree on what kind of hand it is. Wrong means a shark.' },
  card: { name: 'Name a card', text: 'Before the deepest diver\'s cards are shown, the others agree on one card they must be holding. Wrong means a shark.' },
};
const CLASH = [['straight', 'waves'], ['straight', 'calm'], ['straight', 'breath'], ['waves', 'calm'], ['card', 'hand']]; // never both at once
const HELPERS = {
  whisper: { name: 'Whisper', text: 'One of you secretly shows one card to one other diver.' },
  shout: { name: 'Shout it out', text: 'One of you tells everyone what kind of hand they have so far.' },
  pictures: { name: 'Count the pictures', text: 'Everyone sees how many Jacks, Queens and Kings each diver holds.' },
  fresh: { name: 'Fresh card', text: 'One of you takes an extra card, then drops one.' },
  sum: { name: 'Add it up', text: 'Everyone\'s own cards are added up and shown. Pictures count 10, an Ace 11.' },
  pass: { name: 'Pass it on', text: 'Everyone passes one card to the next diver.' },
  ask: { name: 'How many?', text: 'One of you picks a value and shows how many of those they hold.' },
  jack: { name: 'Spare Jack', text: 'One of you trades a card for a spare Jack. It has no suit.' },
  mix: { name: 'Shake the bag', text: 'Remember your cards: they\'re about to be mixed up and dealt again.' },
  charm: { name: 'Lucky charm', text: 'One of you wins every tie against the same kind of hand.' },
};
const LEVELS = {
  easy: { sharks: 3 },
  normal: { sharks: 3, cards: true },          // a twist after every pearl, a helper after every shark
  hard: { sharks: 3, cards: true, always: 1 }, // and one twist that stays all game
  expert: { sharks: 2, always: 2 },            // two twists every dive, no helpers, and the second shark ends it
};

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const points = (c) => (rankOf(c) === 12 ? 11 : isPicture(c) ? 10 : rankOf(c) + 2);

class Shilla {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.pace = opts.pace ?? 1; // how long the computer divers and the showing of cards take (0: no time at all)
    this.phase = 'lobby';
    this.players = {};
    this.n = 0;     // counts what happens, so phones can tell news from a repeat
    this.games = 0;
    this.twistPile = Object.keys(TWISTS);   // in a gentle order the first time, shuffled after that
    this.helperPile = Object.keys(HELPERS);
    this.dirty = true;
  }

  // ---------- people ----------
  seated() { return this.room.seats.filter(Boolean); }
  member(seat) { return this.room.seats[seat] || null; }
  isAI(seat) { const m = this.member(seat); return !m || !!m.bot; }
  nameOf(p) { const m = this.member(p.seat); return m ? m.name : `${p.name} (AI)`; }
  list() { return Object.values(this.players); }
  control(seat) { return this.isAI(seat) ? 'ai' : `human:${this.member(seat).id}`; }

  // everyone who has a seat when a dive starts is in it. If that's too few, the computer stands in for people who left.
  crew() {
    const old = this.players, seats = this.room.seats.flatMap((m, s) => (m ? [s] : []));
    for (const s of Object.keys(old).map(Number)) if (seats.length < MIN && !seats.includes(s)) seats.push(s);
    this.players = {};
    for (const seat of seats.sort((a, b) => a - b)) {
      const m = this.member(seat);
      this.players[seat] = { seat, name: m ? m.name.replace(/^🤖\s*/, '') : old[seat].name, ctrl: this.control(seat), cards: [], places: [0, 0, 0, 0], ok: false, note: '', sees: [], had: null, charm: false, wait: 0, moves: 0 };
    }
  }

  // ---------- a dive ----------
  level() { return LEVELS[String((this.room.settings && this.room.settings.level) ?? 'easy')] || LEVELS.easy; }
  start() {
    this.rules = this.level();
    this.pearls = 0; this.sharks = 0;
    this.log = [];
    this.dive = 0;
    this.stay = []; // twists that stay on
    this.players = {};
    this.games++;
    this.deal();
  }
  drawFrom(pile, ok = () => true) {
    const i = this[pile].findIndex(ok), [id] = this[pile].splice(i, 1);
    this[pile].push(id);
    this.drawn = (this.drawn || 0) + 1;
    return id;
  }
  drawTwist() { return this.drawFrom('twistPile', (id) => !this.stay.includes(id) && !this.stay.some((x) => CLASH.some((c) => c.includes(x) && c.includes(id)))); }
  has(twist) { return this.twists.includes(twist); }

  deal() {
    this.dive++;
    this.crew();
    const { cards, always } = this.rules, good = this.log.at(-1);
    this.helper = null; this.offer = null; this.step = null;
    if (always === 2) { // two at a time: the older one makes way for a new one
      if (this.stay.length === 2) this.stay.shift();
      while (this.stay.length < 2) this.stay.push(this.drawTwist());
      this.twists = [...this.stay];
    } else {
      if (always === 1 && !this.stay.length) this.stay.push(this.drawTwist());
      this.twists = [...this.stay];
      if (cards && this.dive > 1 && good) this.twists.push(this.drawTwist());
      if (cards && this.dive > 1 && !good) this.helper = { id: this.drawFrom('helperPile'), used: false };
    }
    this.deck = shuffle(Array.from({ length: 52 }, (_, i) => i), this.rng);
    this.size = this.has('three') ? 3 : 2;
    for (const p of this.list()) p.cards = this.draw(this.size);
    this.table = this.draw(5);
    this.mind = new Mind(this.size, this.rng);
    this.round = this.has('straight') ? 1 : 0;
    this.shown = 0; this.order = []; this.guess = null; this.trouble = null;
    this.event('deal');
    if (this.helper && this.helper.id === 'mix') { this.phase = 'look'; this.age = 0; this.idle = false; for (const p of this.list()) p.wait = 0; } else this.beginRound();
  }
  draw(n) { return Array.from({ length: n }, () => this.deck.pop()); }
  event(kind, more = {}) { this.last = { n: ++this.n, kind, ...more }; this.dirty = true; }

  beginRound() {
    this.phase = 'round';
    this.board = this.table.slice(0, OPEN[this.round]);
    this.age = 0; this.idle = false; this.patience = 0;
    this.air = this.has('air') ? AIR : 0;
    this.took = new Map(); // 'a>b' -> how often a has taken b's place in this round, on the way down or up
    for (const p of this.list()) { p.ok = false; p.moves = 0; p.wait = this.pace * (2 + this.rng() * 3); }
    this.weigh();
    this.dirty = true;
  }
  weigh() { this.mind.begin(this.round, this.board, this.list().map((p) => ({ seat: p.seat, cards: p.cards }))); }

  nextRound() {
    if (this.round === 3) { this.show(); return; }
    this.round = this.round === 1 && this.has('breath') ? 3 : this.round + 1;
    if (this.round === 1) {
      const picture = this.table.slice(0, 3).some(isPicture);
      const place = this.has('waves') && picture ? 1 : this.has('calm') && !picture ? this.list().length : 0;
      const p = place && this.list().find((x) => x.places[0] === place);
      if (p) { this.newCards(p, this.draw(this.size)); this.event('new', { seat: p.seat }); }
    }
    this.beginRound();
  }
  newCards(p, cards) {
    p.cards = cards; p.note = '';
    for (const o of this.list()) o.sees = o.sees.filter((s) => s.seat !== p.seat); // what somebody saw of the old ones is out of date
  }

  // ---------- places on the rope ----------
  holder(place) { return this.list().find((p) => p.places[this.round] === place) || null; }
  everyone() { return this.list().every((p) => p.places[this.round]); } // has a place
  fixed(place) { return this.round < 3 && ((place === 1 && this.has('anchor')) || (place === this.list().length && this.has('knot'))); }
  take(p, place, back) { // back: off your own place again, into the boat
    const r = this.round, mine = p.places[r], from = this.holder(place);
    if (!Number.isInteger(place) || place < 1 || place > this.list().length) return 'There\'s no such place';
    if (from === p ? !back : back) return null; // a second tap on a slow connection: they have it already, or somebody else does by now
    if (mine && this.fixed(mine)) return `Place ${mine} is final in this round`;
    if (from === p) { p.places[r] = 0; this.event('back', { seat: p.seat, place }); } else {
      if (from && this.fixed(place)) return `${this.nameOf(from)} can't be moved from place ${place}`;
      if (from) { // taking a deeper place says "mine is better", a shallower one "yours is"
        const way = mine && mine < place ? 1 : mine ? -1 : 0, k = `${p.seat}>${from.seat}`;
        this.took.set(k, (this.took.get(k) || 0) + (way || 0.5));
        this.grabs = (this.grabs || 0) + 1;
        from.places[r] = 0; from.wait = this.pace * (1 + this.rng());
      }
      p.places[r] = place;
      this.event('take', { seat: p.seat, place, from: from ? from.seat : -1 });
    }
    this.unsettle();
    return null;
  }
  unsettle() { for (const p of this.list()) p.ok = false; this.age = 0; this.idle = false; }

  // ---------- helpers ----------
  // somebody would like to use the helper; it happens once everybody who's here agrees
  propose(p, m) {
    const h = this.helper, id = h && h.id;
    if (!h || h.used || id === 'mix') return 'There\'s no helper to use';
    if (this.offer) return `${this.nameOf(this.players[this.offer.seat])} has already asked`;
    const o = { seat: p.seat, yes: [] };
    if (id === 'whisper' || id === 'jack') { o.card = Number(m.card); if (!p.cards.includes(o.card)) return 'Pick one of your cards'; }
    if (id === 'whisper') { o.to = Number(m.to); if (!this.players[o.to] || o.to === p.seat) return 'Pick who may see it'; }
    if (id === 'ask') { o.rank = Number(m.rank); if (!(Number.isInteger(o.rank) && o.rank >= 0 && o.rank <= 12)) return 'Pick a value'; }
    this.offer = o;
    this.event('offer', { seat: p.seat });
    this.agreed();
    return null;
  }
  agreed() {
    const o = this.offer;
    if (o && this.list().every((p) => p.seat === o.seat || this.isAI(p.seat) || this.member(p.seat).awayFor || o.yes.includes(p.seat))) { this.offer = null; this.helper.used = true; this.helper.by = o.seat; this.use(o); }
  }
  use(o) {
    const p = this.players[o.seat], all = this.list();
    switch (this.helper.id) {
      case 'whisper': this.players[o.to].sees.push({ seat: p.seat, card: o.card }); this.helper.to = o.to; break;
      case 'shout': p.note = KINDS[kindOf(value([...p.cards, ...this.board]))]; break;
      case 'pictures': for (const x of all) { const k = x.cards.filter(isPicture).length; x.note = `${k || 'No'} picture${k === 1 ? '' : 's'}`; } break;
      case 'sum': for (const x of all) x.note = `Adds up to ${x.cards.reduce((a, c) => a + points(c), 0)}`; break;
      case 'ask': { const k = p.cards.filter((c) => rankOf(c) === o.rank).length, name = NAMES[o.rank]; p.note = `${k || 'No'} ${name}${k === 1 ? '' : 's'}`; break; }
      case 'fresh': p.cards.push(...this.draw(1)); this.step = { kind: 'fresh', seat: p.seat }; p.wait = this.pace; break;
      case 'pass': this.step = { kind: 'pass', picks: {} }; for (const x of all) x.wait = this.pace * (0.6 + this.rng()); break;
      case 'jack': p.cards.splice(p.cards.indexOf(o.card), 1, JACK); this.weigh(); break;
      case 'charm': p.charm = true; break;
    }
    this.event('helper', { seat: p.seat, id: this.helper.id });
    this.unsettle();
  }
  dropCard(p, card) { // the extra card is in: one of them goes
    if (!this.step || this.step.kind !== 'fresh' || this.step.seat !== p.seat) return null;
    const i = p.cards.indexOf(card);
    if (i < 0) return 'Pick one of your cards';
    p.cards.splice(i, 1);
    this.step = null;
    this.weigh();
    this.event('dropped', { seat: p.seat });
    this.unsettle();
    return null;
  }
  passCard(p, card) {
    if (!this.step || this.step.kind !== 'pass') return null;
    if (!p.cards.includes(card)) return 'Pick one of your cards';
    this.step.picks[p.seat] = card;
    this.dirty = true;
    const all = this.list();
    if (all.some((x) => this.step.picks[x.seat] === undefined)) return null;
    const { picks } = this.step;
    all.forEach((x, i) => {
      const next = all[(i + 1) % all.length], before = all[(i + all.length - 1) % all.length];
      x.cards.splice(x.cards.indexOf(picks[x.seat]), 1, picks[before.seat]);
      x.sees.push({ seat: next.seat, card: picks[x.seat] }); // you know what you gave away
      x.got = picks[before.seat];
    });
    this.step = null;
    this.weigh();
    this.event('passed');
    this.unsettle();
    return null;
  }
  mixCards() { // everybody has had a good look: into the bag and out again
    const all = this.list(), bag = shuffle(all.flatMap((p) => p.cards), this.rng);
    for (const p of all) { p.had = p.cards; p.cards = bag.splice(0, this.size); }
    this.helper.used = true;
    this.event('mixed');
    this.beginRound();
  }

  // ---------- showing the cards ----------
  score(p) { const v = value([...p.cards, ...this.table]); return p.charm ? v | 0xfffff : v; } // the lucky charm: best of its kind
  show() {
    this.phase = 'show';
    this.order = this.list().sort((a, b) => a.places[3] - b.places[3]);
    this.shown = 0;
    this.wait = this.pace * 1.6;
    this.event('show');
  }
  showNext() {
    const n = this.order.length;
    if (this.shown === n) { this.finish(); return; }
    if (this.shown === n - 1 && !this.guess && (this.has('card') || this.has('hand'))) {
      this.guess = { kind: this.has('card') ? 'card' : 'hand', seat: this.order[n - 1].seat, picks: {}, right: null };
      this.phase = 'guess'; this.age = 0; this.idle = false; this.patience = 0;
      for (const p of this.list()) p.wait = this.pace * (2 + this.rng() * 1.5);
      this.dirty = true;
      return;
    }
    this.shown++;
    this.wait = this.pace * (this.shown === n ? 2.4 : 2.1);
    this.event('shown', { seat: this.order[this.shown - 1].seat });
  }
  // what the others think the deepest diver holds. Once they all say the same, that's the crew's answer
  guessers() { return this.list().filter((p) => p.seat !== this.guess.seat); }
  leading() { // the answer most people have picked; people count for more than computers
    const votes = new Map();
    for (const p of this.guessers()) { const v = this.guess.picks[p.seat]; if (v !== undefined) votes.set(v, (votes.get(v) || 0) + (this.isAI(p.seat) ? 0.01 : 1)); }
    return [...votes].sort((a, b) => b[1] - a[1])[0];
  }
  lock(answer) {
    const p = this.players[this.guess.seat];
    this.guess.answer = answer;
    this.guess.right = this.guess.kind === 'card' ? p.cards.some((c) => rankOf(c) === answer) : kindOf(value([...p.cards, ...this.table])) === answer;
    this.phase = 'show';
    this.wait = this.pace * 1.2;
    this.dirty = true;
  }
  finish() {
    // the first diver whose hand is weaker than one that was shown before
    let top = this.order[0]; this.trouble = null;
    for (const p of this.order) {
      if (this.score(p) < this.score(top)) { this.trouble = { high: top.seat, low: p.seat }; break; }
      if (this.score(p) > this.score(top)) top = p;
    }
    const good = !this.trouble && !(this.guess && !this.guess.right);
    this.log.push(good);
    if (good) this.pearls++; else this.sharks++;
    for (const p of this.list()) { p.ok = false; p.wait = 0; p.played = this.nameOf(p); }
    this.age = 0; this.idle = false; this.patience = 0;
    this.phase = this.pearls >= GOAL || this.sharks >= this.rules.sharks ? 'over' : 'result';
    this.event(good ? 'pearl' : 'shark');
  }

  // ---------- who's still busy ----------
  owes(p) {
    switch (this.phase) {
      case 'look': case 'result': return !p.ok;
      case 'guess': return p.seat !== this.guess.seat && this.guess.picks[p.seat] === undefined;
      case 'round':
        if (this.step) return this.step.kind === 'fresh' ? this.step.seat === p.seat : this.step.picks[p.seat] === undefined;
        return !p.places[this.round] || (this.everyone() && !p.ok);
      default: return false;
    }
  }
  check() { // everybody's done? then on with it
    if (this.phase === 'guess') {
      const picks = this.guessers().map((p) => this.guess.picks[p.seat]);
      if (picks.every((x) => x !== undefined && x === picks[0])) this.lock(picks[0]);
      return;
    }
    if (!['look', 'round', 'result'].includes(this.phase) || this.step || this.list().some((p) => this.owes(p))) return;
    if (this.phase === 'look') this.mixCards();
    else if (this.phase === 'result') this.deal();
    else this.nextRound();
  }

  // ---------- computer divers ----------
  worst(p) { // the card a hand can best do without
    const keeps = p.cards.map((c, i) => ({ c, v: value([...p.cards.filter((_, k) => k !== i), ...this.board]) }));
    return keeps.sort((a, b) => b.v - a.v || rankOf(a.c) - rankOf(b.c))[0].c;
  }
  fits(p) { // what the helpers have told everybody about a diver, as a test for a hand they might have
    const known = this.list().filter((x) => x.note).length;
    if (!known || !p.note || !this.helper || !this.helper.used) return null;
    switch (this.helper.id) {
      case 'pictures': { const k = p.cards.filter(isPicture).length; return (h) => h.filter(isPicture).length === k; }
      case 'sum': { const s = p.cards.reduce((a, c) => a + points(c), 0); return (h) => Math.abs(h.reduce((a, c) => a + points(c), 0) - s) <= 1; }
      default: return null;
    }
  }
  seen(p) { return p.places.map((x, r) => (this.has('fog') && r !== this.round ? 0 : x)); } // the places everybody can look at
  // the chance that p's hand is better than o's. Somebody who keeps taking the deeper place probably means it.
  better(p, o) {
    const b = Math.min(0.995, Math.max(0.005, this.mind.beats(p.seat, this.seen(o), this.list().length, this.fits(o))));
    const says = (this.took.get(`${o.seat}>${p.seat}`) || 0) * INSIST;
    return 1 / (1 + ((1 - b) / b) * Math.exp(says));
  }
  // where this diver would like to be, or 0 to stay put
  wish(p, freeOnly) {
    const r = this.round, all = this.list(), n = all.length, mine = p.places[r];
    if (mine && this.fixed(mine)) return 0;
    const beat = new Map(all.filter((o) => o !== p).map((o) => [o, this.better(p, o)]));
    const expect = 1 + [...beat.values()].reduce((a, b) => a + b, 0);
    // how wrong a place would be: the chance of being the wrong way round with each of the others, and how far it is from
    // where the hand belongs
    const wrong = (place, bumped) => {
      let bad = 0;
      for (const [o, b] of beat) { const q = o === bumped ? mine : o.places[r]; if (q) bad += place > q ? 1 - b : b; }
      return bad + FAR * Math.abs(place - expect);
    };
    let to = 0, low = mine ? wrong(mine) - KEEP : Infinity;
    for (let place = 1; place <= n; place++) {
      const o = this.holder(place);
      if (o === p || (o && (freeOnly || this.fixed(place)))) continue;
      const again = o ? Math.abs(this.took.get(`${p.seat}>${o.seat}`) || 0) : 0; // insisting takes more and more confidence
      if (again >= TIMES[r]) continue;
      const w = wrong(place, o) + (o ? (this.isAI(o.seat) ? GRAB : GRAB + 0.12) + again * STEP : 0);
      if (w < low) { low = w; to = place; }
    }
    return to;
  }
  // the computer does what a seat still has to do (for a computer diver, or for someone who's away or was skipped)
  cover(p) {
    if (this.phase === 'guess') {
      const lead = this.leading();
      this.guess.picks[p.seat] = lead ? lead[0] : this.hunch();
    } else if (this.step) {
      if (this.step.kind === 'fresh') this.dropCard(p, this.worst(p)); else this.passCard(p, this.worst(p));
    } else if (this.phase === 'round' && !p.places[this.round]) {
      while (!this.mind.ready) this.mind.work(50);
      this.take(p, this.wish(p, true));
    } else p.ok = true;
    this.dirty = true;
  }
  hunch() { // the crew's best guess, from the places the deepest diver took
    const top = this.players[this.guess.seat], out = this.list().filter((p) => p !== top).flatMap((p) => p.cards).concat(this.table);
    const odds = new Map();
    for (const { h, w } of this.mind.guess(this.seen(top), this.list().length, out, this.fits(top))) {
      const keys = this.guess.kind === 'card' ? new Set(h.cards.map(rankOf)) : [kindOf(h.v)];
      for (const k of keys) odds.set(k, (odds.get(k) || 0) + w);
    }
    const all = [...odds].sort((a, b) => b[1] - a[1]);
    return all.length ? all[0][0] : this.guess.kind === 'card' ? 12 : 1;
  }
  think(p) {
    p.wait = this.pace * (0.9 + this.rng() * 1.2);
    if (this.phase === 'guess') { // people decide; the computer only does if there's nobody else
      const people = this.guessers().filter((x) => !this.isAI(x.seat)), lead = this.leading();
      if (!people.length || (lead && lead[1] >= 1)) { const v = lead ? lead[0] : this.hunch(); if (this.guess.picks[p.seat] !== v) { this.guess.picks[p.seat] = v; this.dirty = true; } }
      return;
    }
    if (this.phase !== 'round' || this.step) { if (this.owes(p)) this.cover(p); return; }
    if (this.offer || !this.mind.ready) { p.wait = this.pace * 0.4; return; }
    const to = p.moves < 20 ? this.wish(p) : p.places[this.round] ? 0 : this.wish(p, true);
    if (to) {
      p.moves++;
      this.take(p, to);
    } else if (this.everyone() && !p.ok) { p.ok = true; this.dirty = true; }
  }

  // ---------- room plumbing ----------
  seatsChanged() {
    this.dirty = true;
    if (this.phase === 'lobby' || this.phase === 'over') return;
    for (const p of this.list()) { // whoever left is played by the computer until the dive is over; whoever takes the seat plays on
      const c = this.control(p.seat);
      if (p.ctrl === c) continue;
      p.ctrl = c; p.wait = this.pace * 1.5; p.ok = false;
    }
    if (this.list().every((p) => p.ctrl === 'ai')) this.phase = 'lobby';
    else if (this.offer) { if (this.isAI(this.offer.seat)) this.offer = null; else this.agreed(); }
  }

  message(c, m) {
    this.dirty = true;
    const host = c.id === this.room.host, between = this.phase === 'lobby' || this.phase === 'over', p = this.players[c.seat];
    if (m.a === 'start') {
      if (!host || !between) return;
      if (this.seated().length < MIN) this.room.toast(c, `Need at least ${MIN} divers (add a computer player)`); else this.start();
    } else if (m.a === 'lobby') { if (host && this.phase === 'over') this.phase = 'lobby'; } else if (m.a === 'go') { // the host carries on without the ones who are still busy
      if (host && this.idle && !between) this.hurry(c.seat);
    } else if (!between && p) {
      const err = this.act(p, m);
      if (err) this.room.toast(c, err); else this.check();
    }
  }
  act(p, m) {
    switch (m.a) {
      case 'take': // (a tap that was meant for the round before arrives too late)
        return this.phase !== 'round' || (m.round !== undefined && m.round !== this.round) ? null : this.step ? 'One moment: cards are changing hands' : this.take(p, Number(m.place), m.back === true);
      case 'ok':
        if (this.phase === 'round' && (!this.everyone() || this.step || (m.n !== undefined && m.n !== this.n))) return null; // n: happy with what they saw, not with what has changed since
        if (['look', 'round', 'result'].includes(this.phase)) p.ok = m.on !== false;
        return null;
      case 'use': return this.phase === 'round' ? this.propose(p, m) : null;
      case 'agree':
        if (!this.offer || this.offer.seat === p.seat) { if (this.offer && m.yes === false) this.offer = null; return null; } // the asker may think again
        if (m.yes === false) { this.offer = null; this.event('no', { seat: p.seat }); return null; }
        if (!this.offer.yes.includes(p.seat)) this.offer.yes.push(p.seat);
        this.agreed();
        return null;
      case 'drop': return this.dropCard(p, Number(m.card));
      case 'pass': return this.passCard(p, Number(m.card));
      case 'guess': {
        const v = Number(m.v);
        if (this.phase !== 'guess' || p.seat === this.guess.seat || !(Number.isInteger(v) && v >= 0 && v <= (this.guess.kind === 'card' ? 12 : KINDS.length - 1))) return null;
        this.guess.picks[p.seat] = v;
        for (const x of this.list()) if (this.isAI(x.seat)) x.wait = Math.min(x.wait, this.pace * 0.5);
        return null;
      }
      default: return null;
    }
  }
  hurry(host) { // the computer does what the ones everybody's waiting for still have to do
    const late = this.list().filter((p) => p.seat !== host && this.owes(p));
    for (let k = 0; k < 3; k++) for (const p of late) if (this.owes(p)) this.cover(p);
    this.check();
  }

  tick(dt) {
    if (this.phase === 'lobby' || this.phase === 'over') return;
    this.age += dt;
    if (this.phase === 'show') { this.wait -= dt; if (this.wait <= 0) this.showNext(); return; }
    if (this.phase === 'round') {
      this.mind.work();
      if (this.air && !this.step && !this.offer) { // low on air: whoever has no place gets one that's left, and down they go
        this.air -= dt;
        if (this.air <= 0) {
          const free = shuffle(this.list().map((_, i) => i + 1).filter((n) => !this.holder(n)), this.rng);
          for (const p of this.list()) if (!p.places[this.round]) p.places[this.round] = free.pop();
          this.event('air');
          this.nextRound();
          return;
        }
      }
    }
    const phase = this.phase, round = this.round, dive = this.dive;
    for (const p of this.list()) {
      if (!this.isAI(p.seat)) continue;
      p.wait -= dt;
      if (p.wait <= 0) this.think(p);
      if (this.phase !== phase || this.round !== round || this.dive !== dive) return;
    }
    if (this.offer) this.agreed(); // (somebody who hadn't answered may have gone away)
    const busy = this.list().filter((p) => !this.isAI(p.seat) && this.owes(p));
    if (moveOn(this, busy.map((p) => this.member(p.seat)), dt, TAKEOVER)) for (const p of busy) if (this.owes(p)) this.cover(p);
    if (!this.idle && busy.length && this.age >= IDLE && !busy.every((p) => this.member(p.seat).awayFor)) { this.idle = true; this.dirty = true; }
    if (this.phase === 'guess' && this.age > AGREE * Math.max(this.pace, 0.01) && !busy.length) { this.lock(this.leading()[0]); return; } // they can't agree: most votes
    this.check();
  }

  // ---------- what everybody sees ----------
  view(c) {
    if (this.phase === 'lobby') return { phase: 'lobby' };
    const all = this.list(), me = c && !c.watchOnly && c.seat >= 0 ? this.players[c.seat] : null;
    const done = this.phase === 'result' || this.phase === 'over', open = done || this.phase === 'show' || this.phase === 'guess';
    const card = (id, table) => ({ id, ...table[id] });
    const v = {
      phase: this.phase, game: this.games, dive: this.dive, round: this.round,
      goal: GOAL, limit: this.rules.sharks, pearls: this.pearls, sharks: this.sharks, log: this.log,
      board: this.phase === 'look' ? [] : open ? this.table : this.board,
      skip: [this.has('straight') ? 0 : -1, this.has('breath') ? 2 : -1].filter((r) => r >= 0),
      players: all.map((p) => {
        const out = { seat: p.seat, name: done ? p.played : this.nameOf(p), ai: this.isAI(p.seat), places: done ? p.places : this.seen(p), ok: p.ok, note: p.note, charm: p.charm };
        const at = this.order.indexOf(p);
        if (open && at < this.shown) { const b = best([...p.cards, ...this.table]); Object.assign(out, { cards: p.cards, made: b.name, five: b.five, wrong: this.order.slice(0, at).some((o) => this.score(o) > this.score(p)) }); }
        return out;
      }),
      twists: this.twists.map((id) => card(id, TWISTS)),
      stay: this.rules.always === 1 ? this.stay : [],
      last: this.last, idle: this.idle, air: this.air > 0 ? Math.ceil(this.air) : 0,
    };
    if (this.phase === 'round') v.fixed = [1, all.length].filter((n) => this.fixed(n) && this.holder(n));
    if (this.helper) {
      const h = this.helper, o = this.offer;
      v.helper = { ...card(h.id, HELPERS), used: h.used, by: h.by, to: h.to };
      if (o) v.helper.offer = { seat: o.seat, to: o.to, rank: o.rank, yes: o.yes };
      if (this.step) v.helper.step = { kind: this.step.kind, seat: this.step.seat, done: this.step.picks ? Object.keys(this.step.picks).map(Number) : [] };
    }
    if (this.guess) v.guess = { kind: this.guess.kind, seat: this.guess.seat, picks: this.guess.picks, answer: this.guess.answer, right: this.guess.right };
    if (done) { v.good = this.log.at(-1); v.trouble = this.trouble; v.won = this.phase === 'over' ? this.pearls >= GOAL : undefined; }
    if (me) { // only ever your own cards, and what you were shown
      v.seat = me.seat;
      v.hand = me.cards;
      const b = best([...me.cards, ...v.board]);
      v.made = b.name; v.five = v.board.length ? b.five : [];
      v.sees = me.sees;
      if (me.had) v.had = me.had;
      if (this.step && this.step.kind === 'pass') v.passing = this.step.picks[me.seat];
    }
    return v;
  }
}

const choice = (v, label, long) => ({ v, label, long: long || label });
module.exports = {
  meta: { id: 'shilla', name: 'Shilla', icon: '🤿', min: MIN, max: MAX, hostStart: true, bots: true, coop: true, category: 'board', tv: true,
    settings: { level: { label: 'Level', def: 'easy', options: [choice('easy', 'Easy'), choice('normal', 'Normal'), choice('hard', 'Hard'), choice('expert', 'Expert')] } },
    blurb: 'One crew, no talking about your cards. Line up from weakest hand to strongest, and win or lose together.' },
  create: (room, opts) => new Shilla(room, opts),
  _test: { Shilla, TWISTS, HELPERS, CLASH, LEVELS, GOAL, IDLE, AIR },
};
