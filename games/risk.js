'use strict';
// Risk, classic world-domination rules (as in Risk: Global Domination's "Classic" mode):
//  - 2-6 players, territories dealt at random, starting armies placed automatically
//  - each turn: reinforce (territories/3, min 3, + continent bonuses + card sets),
//    attack (up to 3 vs 2 dice, single roll or blitz), occupy, then one fortify move
//    along a chain of your own territories
//  - progressive card sets: 4, 6, 8, 10, 12, 15, then +5 each; +2 armies if you own a
//    territory shown on a traded card; 5+ cards forces a trade; eliminating a player takes
//    their cards (6+ forces trading straight away)
// Computer players fill empty seats, and take over anyone who leaves mid-game.

const MAP = require('../public/games/risk-map.js');
const { takesOver } = require('./away');

const START_ARMIES = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 };
const COLORS = ['#e63946', '#3a86ff', '#2ec4b6', '#ffbe0b', '#9b5de5', '#8d99ae'];
const CARD_TYPES = ['infantry', 'cavalry', 'artillery'];
const N = MAP.TERR.length;

const tradeValue = (k) => (k < 5 ? [4, 6, 8, 10, 12][k] : 15 + 5 * (k - 5));
function validSet(cards) {
  if (cards.length !== 3) return false;
  const wild = cards.filter((c) => c.type === 'wild').length;
  if (wild) return true;
  const types = new Set(cards.map((c) => c.type));
  return types.size === 1 || types.size === 3;
}
function findSets(hand) {
  const out = [];
  for (let a = 0; a < hand.length; a++) for (let b = a + 1; b < hand.length; b++) for (let c = b + 1; c < hand.length; c++) {
    if (validSet([hand[a], hand[b], hand[c]])) out.push([a, b, c]);
  }
  return out;
}

class Risk {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.botDelay = opts.botDelay ?? 0.7;
    this.n = 0;
    this.phase = 'lobby';
    this.log = [];
    this.dirty = true;
  }

  // ---------- helpers ----------
  member(seat) { return this.room.seats[seat] || null; }
  isAI(seat) { const m = this.member(seat); return !m || !!m.bot; }
  nameOf(seat) {
    const p = this.players[seat];
    const m = this.member(seat);
    if (m) return m.name;
    return `${p.name} (AI)`;
  }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  owned(seat) { const out = []; for (let t = 0; t < N; t++) if (this.terr[t].owner === seat) out.push(t); return out; }
  say(text, seat = -1) { this.log.push({ n: ++this.n, text, seat }); if (this.log.length > 60) this.log.shift(); }

  income(seat) {
    const own = this.owned(seat);
    let n = Math.max(3, Math.floor(own.length / 3));
    const bonuses = [];
    for (const c of MAP.CONTINENTS) {
      const ts = MAP.TERR.filter((t) => t.cont === c.id);
      if (ts.every((t) => this.terr[t.i].owner === seat)) { n += c.bonus; bonuses.push(c.name); }
    }
    return { n, bonuses, terr: own.length };
  }

  // ---------- setup ----------
  start() {
    const seats = [];
    this.room.seats.forEach((m, i) => { if (m) seats.push(i); });
    this.players = {};
    for (const s of seats) {
      const m = this.member(s);
      this.players[s] = { seat: s, name: m.name.replace(/^🤖\s*/, ''), color: COLORS[s % COLORS.length], alive: true, cards: [] };
    }
    this.order = this.shuffle(seats.slice());
    this.terr = MAP.TERR.map(() => ({ owner: -1, armies: 0 }));
    const deal = this.shuffle([...Array(N).keys()]);
    deal.forEach((t, k) => { this.terr[t].owner = this.order[k % this.order.length]; this.terr[t].armies = 1; });
    const total = START_ARMIES[this.order.length] || 20;
    for (const s of this.order) {
      const own = this.owned(s);
      for (let k = own.length; k < total; k++) this.terr[own[Math.floor(this.rng() * own.length)]].armies++;
    }
    this.deck = this.shuffle([...MAP.TERR.map((t) => ({ t: t.i, type: t.cards })), { t: -1, type: 'wild' }, { t: -1, type: 'wild' }]);
    this.discard = [];
    this.trades = 0;
    this.turnNo = 0;
    this.winner = -1;
    this.lastRoll = null;
    this.log = [];
    this.say(`Game on: ${this.order.length} players, ${total} armies each, placed automatically.`);
    this.cur = -1;
    this.nextTurn();
  }

  nextTurn() {
    let idx = this.order.indexOf(this.cur);
    for (let k = 0; k < this.order.length; k++) {
      idx = (idx + 1) % this.order.length;
      if (this.players[this.order[idx]].alive) break;
    }
    this.cur = this.order[idx];
    this.turnNo++;
    this.turnFor = 0; // seconds it has been this player's turn
    this.conquered = false;
    this.occupy = null;
    this.midTurnTrade = false;
    const inc = this.income(this.cur);
    this.remaining = inc.n;
    this.phase = 'reinforce';
    this.say(`${this.nameOf(this.cur)}: +${inc.n} armies (${inc.terr} territories${inc.bonuses.length ? ', ' + inc.bonuses.join(' + ') : ''}).`, this.cur);
    this.botWait = this.botDelay;
    this.dirty = true;
  }

  get mustTrade() {
    const p = this.players && this.players[this.cur];
    if (!p) return false;
    return this.midTurnTrade ? p.cards.length >= 5 : p.cards.length >= 5;
  }

  // ---------- actions (validated; used by humans and AI alike) ----------
  act(seat, m) {
    if (this.phase === 'lobby' || this.phase === 'over') return 'not in a game';
    if (seat !== this.cur) return 'not your turn';
    const T = this.terr, P = this.players[seat];
    switch (m.a) {
      case 'trade': {
        if (this.phase !== 'reinforce') return 'trade during reinforcement';
        const idx = Array.isArray(m.cards) ? [...new Set(m.cards.map(Number))] : [];
        if (idx.length !== 3 || idx.some((i) => !(i >= 0 && i < P.cards.length))) return 'pick 3 cards';
        const cards = idx.map((i) => P.cards[i]);
        if (!validSet(cards)) return 'not a valid set';
        const val = tradeValue(this.trades++);
        this.remaining += val;
        let bonusAt = -1;
        for (const c of cards) if (c.t >= 0 && T[c.t].owner === seat) { bonusAt = c.t; break; }
        if (bonusAt >= 0) T[bonusAt].armies += 2;
        P.cards = P.cards.filter((_, i) => !idx.includes(i));
        this.discard.push(...cards);
        this.say(`${this.nameOf(seat)} traded cards for ${val} armies${bonusAt >= 0 ? ` (+2 on ${MAP.NAMES[bonusAt]})` : ''}.`, seat);
        return null;
      }
      case 'place': {
        if (this.phase !== 'reinforce') return 'not placing now';
        if (this.mustTrade) return 'you have 5+ cards: trade a set first';
        const t = Number(m.terr), n = Math.floor(Number(m.n));
        if (!(t >= 0 && t < N) || T[t].owner !== seat) return 'place on your own territory';
        if (!(n >= 1)) return 'bad amount';
        const k = Math.min(n, this.remaining);
        T[t].armies += k;
        this.remaining -= k;
        if (this.remaining === 0) {
          this.phase = 'attack';
          if (this.midTurnTrade) this.midTurnTrade = false;
        }
        return null;
      }
      case 'attack': {
        if (this.phase !== 'attack') return 'not attacking now';
        const f = Number(m.from), t = Number(m.to);
        if (!(f >= 0 && f < N && t >= 0 && t < N)) return 'bad territory';
        if (T[f].owner !== seat) return 'attack from your own territory';
        if (T[t].owner === seat) return "can't attack yourself";
        if (!MAP.ADJ[f].includes(t)) return 'not adjacent';
        if (T[f].armies < 2) return 'need at least 2 armies to attack';
        const def = T[t].owner;
        const want = Math.max(1, Math.min(3, Math.floor(Number(m.dice) || 3)));
        const roll = { n: ++this.n, by: seat, from: f, to: t, def, a: [], d: [], aLoss: 0, dLoss: 0, rounds: 0, blitz: !!m.blitz, conquered: false };
        do {
          const ad = Math.min(want, T[f].armies - 1, 3);
          const dd = Math.min(2, T[t].armies);
          const a = Array.from({ length: ad }, () => 1 + Math.floor(this.rng() * 6)).sort((x, y) => y - x);
          const d = Array.from({ length: dd }, () => 1 + Math.floor(this.rng() * 6)).sort((x, y) => y - x);
          for (let i = 0; i < Math.min(ad, dd); i++) {
            if (a[i] > d[i]) { T[t].armies--; roll.dLoss++; } else { T[f].armies--; roll.aLoss++; }
          }
          roll.a = a; roll.d = d; roll.rounds++; roll.lastDice = ad;
        } while (m.blitz && T[t].armies > 0 && T[f].armies >= 2);
        this.lastRoll = roll;
        if (T[t].armies === 0) {
          roll.conquered = true;
          this.conquered = true;
          T[t].owner = seat;
          const min = Math.min(roll.lastDice, T[f].armies - 1), max = T[f].armies - 1;
          this.say(`${this.nameOf(seat)} conquered ${MAP.NAMES[t]} from ${this.nameOf(def)}${roll.blitz ? ` (blitz: lost ${roll.aLoss}, killed ${roll.dLoss})` : ''}.`, seat);
          this.afterConquest(seat, def);
          if (this.phase === 'over') { T[t].armies = max; T[f].armies -= max; return null; }
          if (min >= max) { T[t].armies = max; T[f].armies -= max; this.afterOccupy(seat); }
          else { this.occupy = { from: f, to: t, min, max }; this.phase = 'occupy'; }
        } else if (roll.blitz) {
          this.say(`${this.nameOf(seat)} blitzed ${MAP.NAMES[t]} and was stopped (lost ${roll.aLoss}, killed ${roll.dLoss}).`, seat);
        }
        return null;
      }
      case 'move': {
        if (this.phase !== 'occupy') return 'nothing to move';
        const o = this.occupy;
        const n = Math.max(o.min, Math.min(o.max, Math.floor(Number(m.n))));
        if (!Number.isFinite(n)) return 'bad amount';
        T[o.to].armies = n; T[o.from].armies -= n;
        this.occupy = null;
        this.afterOccupy(seat);
        return null;
      }
      case 'endAttack': {
        if (this.phase !== 'attack') return 'not attacking';
        this.phase = 'fortify';
        return null;
      }
      case 'fortify': {
        if (this.phase !== 'fortify') return 'not fortifying now';
        const f = Number(m.from), t = Number(m.to), n = Math.floor(Number(m.n));
        if (!(f >= 0 && f < N && t >= 0 && t < N) || f === t) return 'bad territory';
        if (T[f].owner !== seat || T[t].owner !== seat) return 'both must be yours';
        if (!this.connected(seat, f, t)) return 'they must be connected through your territories';
        if (!(n >= 1 && n <= T[f].armies - 1)) return 'you must leave 1 army behind';
        T[f].armies -= n; T[t].armies += n;
        this.say(`${this.nameOf(seat)} moved ${n} from ${MAP.NAMES[f]} to ${MAP.NAMES[t]}.`, seat);
        this.endTurn();
        return null;
      }
      case 'endTurn': {
        if (this.phase !== 'fortify' && this.phase !== 'attack') return 'finish placing first';
        this.endTurn();
        return null;
      }
    }
    return 'unknown action';
  }

  afterConquest(seat, def) {
    if (this.owned(def).length === 0) {
      const D = this.players[def];
      D.alive = false;
      const got = D.cards.length;
      this.players[seat].cards.push(...D.cards);
      D.cards = [];
      this.say(`${this.nameOf(def)} has been eliminated by ${this.nameOf(seat)}${got ? ` (took ${got} card${got > 1 ? 's' : ''})` : ''}.`, seat);
      if (this.owned(seat).length === N) {
        this.phase = 'over';
        this.winner = seat;
        this.say(`${this.nameOf(seat)} conquered the world!`, seat);
      }
    }
  }

  afterOccupy(seat) {
    // taking a player's cards can leave you with 6+: trade down right now, then keep attacking
    if (this.players[seat].cards.length >= 6) {
      this.phase = 'reinforce';
      this.remaining = 0;
      this.midTurnTrade = true;
      this.say(`${this.nameOf(seat)} must trade cards before continuing.`, seat);
    } else this.phase = 'attack';
  }

  endTurn() {
    if (this.conquered) {
      if (!this.deck.length) { this.deck = this.shuffle(this.discard); this.discard = []; }
      const c = this.deck.pop();
      if (c) this.players[this.cur].cards.push(c);
    }
    this.nextTurn();
  }

  connected(seat, f, t) {
    const seen = new Set([f]); const st = [f];
    while (st.length) {
      const a = st.pop();
      if (a === t) return true;
      for (const b of MAP.ADJ[a]) if (!seen.has(b) && this.terr[b].owner === seat) { seen.add(b); st.push(b); }
    }
    return false;
  }

  // ---------- room plumbing ----------
  seatsChanged() {
    if (this.phase === 'lobby' || this.phase === 'over') { this.dirty = true; return; }
    // anyone who left is now played by the computer; whoever takes their seat plays on
    for (const s of this.order) {
      const p = this.players[s];
      if (!p.alive) continue;
      const m = this.member(s);
      const ctrl = m ? (m.bot ? 'ai' : 'human:' + m.id) : 'ai';
      if (p.ctrl && p.ctrl !== ctrl) this.say(m && !m.bot ? `${m.name} took over ${p.name}'s armies.` : `${p.name} left; the computer takes over.`, s);
      p.ctrl = ctrl;
    }
    const humans = this.order.some((s) => !this.isAI(s));
    if (!humans) { this.phase = 'lobby'; }
    this.dirty = true;
  }

  message(c, m) {
    if (m.a === 'start') {
      if (c.id !== this.room.host) return;
      if (this.phase !== 'lobby' && this.phase !== 'over') return;
      const seated = this.room.seats.filter(Boolean).length;
      if (seated < 2) { this.room.toast(c, 'Need at least 2 players (add a computer player)'); return; }
      this.start();
      for (const s of this.order) this.players[s].ctrl = this.isAI(s) ? 'ai' : 'human:' + this.member(s).id;
      this.dirty = true;
      return;
    }
    if (c.seat < 0) return;
    const err = this.act(c.seat, m);
    if (err) this.room.toast(c, err[0].toUpperCase() + err.slice(1));
    this.dirty = true;
  }

  tick(dt) {
    if (this.phase === 'lobby' || this.phase === 'over' || !this.order) return;
    if (!this.isAI(this.cur)) {
      this.turnFor += dt;
      if (!takesOver(this.room, this.member(this.cur), this.turnFor)) return;
      if (this.saidAway !== this.turnNo) { this.saidAway = this.turnNo; this.say(`${this.nameOf(this.cur)} is away, so the computer plays this turn.`, this.cur); }
    }
    this.botWait -= dt;
    if (this.botWait > 0) return;
    this.botWait = this.botDelay;
    const before = this.n;
    this.botStep(this.cur);
    this.dirty = true;
    if (this.lastRoll && this.lastRoll.n > before) this.botWait = this.botDelay * 1.4; // let people see the dice
  }

  // ---------- computer player ----------
  botStep(seat) {
    const T = this.terr, P = this.players[seat];
    const enemiesOf = (t) => MAP.ADJ[t].filter((b) => T[b].owner !== seat);
    const contShare = (cid) => {
      const ts = MAP.TERR.filter((t) => t.cont === cid);
      return ts.filter((t) => T[t.i].owner === seat).length / ts.length;
    };
    const contBonus = Object.fromEntries(MAP.CONTINENTS.map((c) => [c.id, c.bonus]));
    // the continent worth fighting for: mostly ours, not complete, cheap to finish
    const focus = MAP.CONTINENTS.map((c) => ({ id: c.id, s: contShare(c.id) })).filter((c) => c.s < 1)
      .sort((a, b) => (b.s + contBonus[b.id] * 0.03) - (a.s + contBonus[a.id] * 0.03))[0];
    const focusId = focus ? focus.id : null;

    if (this.phase === 'reinforce') {
      const sets = findSets(P.cards);
      if (sets.length && (this.mustTrade || P.cards.length >= 4 || this.midTurnTrade || true)) {
        // prefer a set that includes a card for a territory we own (+2)
        sets.sort((a, b) => a.filter((i) => P.cards[i].t >= 0 && T[P.cards[i].t].owner === seat).length
          - b.filter((i) => P.cards[i].t >= 0 && T[P.cards[i].t].owner === seat).length).reverse();
        if (!this.act(seat, { a: 'trade', cards: sets[0] })) return;
      }
      if (this.remaining <= 0) { this.phase = 'attack'; return; }
      const border = this.owned(seat).filter((t) => enemiesOf(t).length);
      let best = border[0] ?? this.owned(seat)[0], bestScore = -Infinity;
      for (const t of border) {
        const weakest = Math.min(...enemiesOf(t).map((b) => T[b].armies));
        const threat = enemiesOf(t).reduce((s, b) => s + T[b].armies, 0);
        let sc = T[t].armies - weakest + (MAP.TERR[t].cont === focusId ? 6 : 0) + enemiesOf(t).filter((b) => MAP.TERR[b].cont === focusId).length * 3;
        sc += Math.min(threat, 10) * 0.15 + this.rng() * 0.5;
        if (sc > bestScore) { bestScore = sc; best = t; }
      }
      this.act(seat, { a: 'place', terr: best, n: this.remaining });
      return;
    }

    if (this.phase === 'occupy') {
      const o = this.occupy;
      const fromStillBorder = enemiesOf(o.from).length > 0;
      const toBorder = enemiesOf(o.to).length > 0;
      let n = o.max;
      if (fromStillBorder && toBorder) n = Math.max(o.min, Math.ceil(o.max * 0.6));
      else if (fromStillBorder && !toBorder) n = o.min;
      this.act(seat, { a: 'move', n });
      return;
    }

    if (this.phase === 'attack') {
      let best = null, bestScore = 0;
      for (const f of this.owned(seat)) {
        if (T[f].armies < 3) continue;
        for (const t of enemiesOf(f)) {
          const adv = (T[f].armies - 1) - T[t].armies;
          if (adv < 2 && !(T[f].armies >= 4 && T[t].armies === 1)) continue;
          let sc = adv + (MAP.TERR[t].cont === focusId ? 4 : 0);
          // finishing a continent or knocking out a weak player is worth a lot
          const contLeft = MAP.TERR.filter((x) => x.cont === MAP.TERR[t].cont && T[x.i].owner !== seat).length;
          if (contLeft === 1) sc += 6;
          if (this.owned(T[t].owner).length <= 2) sc += 5;
          // breaking someone else's continent bonus
          const cont = MAP.TERR[t].cont, defOwnsCont = MAP.TERR.filter((x) => x.cont === cont).every((x) => T[x.i].owner === T[t].owner);
          if (defOwnsCont) sc += 3;
          if (sc > bestScore) { bestScore = sc; best = [f, t]; }
        }
      }
      if (best) { this.act(seat, { a: 'attack', from: best[0], to: best[1], dice: 3, blitz: true }); return; }
      this.act(seat, { a: 'endAttack' });
      return;
    }

    if (this.phase === 'fortify') {
      // pull the biggest idle stack forward to the most threatened connected border
      const interior = this.owned(seat).filter((t) => !enemiesOf(t).length && T[t].armies > 1).sort((a, b) => T[b].armies - T[a].armies);
      for (const f of interior) {
        const targets = this.owned(seat).filter((t) => enemiesOf(t).length && this.connected(seat, f, t));
        if (!targets.length) continue;
        targets.sort((a, b) => enemiesOf(b).reduce((s, x) => s + T[x].armies, 0) - T[b].armies - (enemiesOf(a).reduce((s, x) => s + T[x].armies, 0) - T[a].armies));
        this.act(seat, { a: 'fortify', from: f, to: targets[0], n: T[f].armies - 1 });
        return;
      }
      this.act(seat, { a: 'endTurn' });
    }
  }

  view(c) {
    const meta = { cont: MAP.CONTINENTS };
    if (this.phase === 'lobby' || !this.order) return { phase: 'lobby', ...meta, log: this.log.slice(-20) };
    const seat = c && c.seat >= 0 ? c.seat : -1;
    const me = this.players[seat];
    return {
      ...meta,
      phase: this.phase,
      cur: this.cur,
      turnNo: this.turnNo,
      order: this.order,
      players: this.order.map((s) => {
        const p = this.players[s];
        const own = this.owned(s);
        return { seat: s, name: this.nameOf(s), color: p.color, alive: p.alive, ai: this.isAI(s), cards: p.cards.length,
          terr: own.length, armies: own.reduce((a, t) => a + this.terr[t].armies, 0), income: p.alive ? this.income(s).n : 0 };
      }),
      terr: this.terr.map((t) => [t.owner, t.armies]),
      remaining: this.remaining,
      mustTrade: this.phase === 'reinforce' && this.mustTrade,
      midTurnTrade: this.midTurnTrade,
      nextTrade: tradeValue(this.trades),
      myCards: me ? me.cards.map((k) => ({ t: k.t, type: k.type })) : [],
      mySets: me ? findSets(me.cards) : [],
      occupy: this.occupy,
      lastRoll: this.lastRoll,
      log: this.log.slice(-30),
      winner: this.winner,
      conquered: this.conquered,
    };
  }
}

module.exports = {
  meta: { id: 'risk', name: 'Risk', icon: '🌍', min: 2, max: 6, hostStart: true, bots: true, category: 'board',
    blurb: 'Classic world domination. Reinforce, attack, fortify. Computer players fill seats.' },
  create: (room, opts) => new Risk(room, opts),
  _test: { tradeValue, validSet, findSets, START_ARMIES, COLORS },
};
