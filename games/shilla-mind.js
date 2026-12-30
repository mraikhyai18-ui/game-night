'use strict';
// How Shilla's computer divers judge things. A few hundred imaginary hands are played out against the shared cards, to see
// how good each usually turns out to be. Comparing those with the places somebody has taken shows what they may be holding,
// and so how likely it is that your own hand is the better one. A computer diver knows only its own cards and what
// everybody can see. The work is cut into small slices, so a slow server never makes the other games stutter.
const { value } = require('./card-hands');

const HANDS = 500;                 // imaginary hands
const RUNS = [48, 48, 24, 1];      // ways the rest of the shared cards could come that are tried out, in each round
const SPREAD = [0.2, 0.13, 0.09];  // how much can still change after the round
const TRUST = [0.3, 0.3, 0.3, 0.08]; // how far off a place may be from what the hand is really worth: in the last round people are precise

const clash = (a, b) => a.some((c) => b.includes(c));

class Mind {
  constructor(size, rng) {
    this.rng = rng;
    this.left = 0;
    this.live = Array.from({ length: HANDS }, () => ({ cards: this.some(size, []), s: [] }));
    this.own = new Map(); // seat -> the same for a real hand
  }
  some(n, not) { // n different cards, none of them in `not`
    const out = [];
    while (out.length < n) { const c = Math.floor(this.rng() * 52); if (!out.includes(c) && !not.includes(c)) out.push(c); }
    return out;
  }

  // a new round, or somebody's cards have changed
  begin(round, board, hands) {
    this.round = round; this.board = board; this.left = RUNS[round];
    this.live = this.live.filter((h) => !clash(h.cards, board));
    for (const { seat, cards } of hands) {
      const old = this.own.get(seat);
      this.own.set(seat, old && old.cards.join() === cards.join() ? old : { cards: [...cards], s: [] });
    }
    for (const h of [...this.live, ...this.own.values()]) { h.sum = 0; h.n = 0; }
  }
  get ready() { return this.left === 0; }
  work(slices = 3) { while (slices-- > 0 && this.left > 0) { this.run(); if (--this.left === 0) this.settle(); } }

  // the rest of the shared cards come one way: how does every hand do?
  run() {
    const more = this.some(5 - this.board.length, this.board), full = [...this.board, ...more];
    const all = new Float64Array(this.live.length); let n = 0;
    for (const h of [...this.live, ...this.own.values()]) h.v = clash(h.cards, more) ? -1 : value([...h.cards, ...full]);
    for (const h of this.live) if (h.v >= 0) all[n++] = h.v;
    const vals = all.subarray(0, n).sort();
    const below = (v) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (vals[m] < v) lo = m + 1; else hi = m; } return lo; };
    for (const h of [...this.live, ...this.own.values()]) if (h.v >= 0) { h.sum += (below(h.v) + below(h.v + 1)) / 2 / n; h.n++; }
  }
  settle() { for (const h of [...this.live, ...this.own.values()]) h.s[this.round] = h.n ? h.sum / h.n : 0.5; }

  // what somebody may be holding, going by the places they took (0: none, or hidden) and what else is known about them
  guess(places, count, not = [], fits = null) {
    return this.live.flatMap((h) => {
      if (clash(h.cards, not) || (fits && !fits(h.cards))) return [];
      let w = 1;
      places.forEach((place, r) => { if (place && h.s[r] !== undefined) w *= Math.exp(-(((h.s[r] - (place - 0.5) / count) / TRUST[r]) ** 2) / 2); });
      return [{ h, w }];
    });
  }
  // the chance that this seat's hand ends up better than somebody's
  beats(seat, places, count, fits) {
    const me = this.own.get(seat), r = this.round;
    let sum = 0, won = 0;
    for (const { h, w } of this.guess(places, count, me.cards, fits)) {
      sum += w;
      won += w * (r === 3 ? (me.v > h.v ? 1 : me.v === h.v ? 0.5 : 0) : 1 / (1 + Math.exp((h.s[r] - me.s[r]) / (SPREAD[r] * 0.6))));
    }
    return sum > 1e-9 ? won / sum : me.s[r];
  }
}

module.exports = { Mind };
